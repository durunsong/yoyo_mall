import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { isAdmin } from '@/lib/admin-access';

// The signed claim is a ceiling, not proof of current authorization.
export async function currentRole(id: string, claim: string) {
  if (!id || !isAdmin(claim)) return 'CUSTOMER';
  const account = await prisma.user.findUnique({
    where: { id },
    select: { role: true },
  });
  if (!isAdmin(account?.role)) return 'CUSTOMER';
  return account?.role === 'SUPER_ADMIN' && claim === account.role
    ? claim
    : 'ADMIN';
}

type DB = Prisma.TransactionClient;
export async function audit(
  db: DB,
  operator: string,
  action: string,
  objectId: string,
  version: string | number,
  result: 'SUCCEEDED' | 'PENDING' | 'FAILED' = 'SUCCEEDED',
  reason?: string,
) {
  // A concurrent revocation must either precede the write or wait for its commit.
  const [user] = await db.$queryRaw<
    { role: string }[]
  >`SELECT role FROM users WHERE id=${operator} FOR SHARE`;
  if (!isAdmin(user?.role))
    throw Object.assign(new Error('FORBIDDEN'), { status: 403 });
  await db.adminAudit.create({
    data: {
      operator,
      action,
      objectId,
      version: String(version),
      result,
      reason,
    },
  });
  return user.role;
}

// Do not log raw paths, query strings, bodies, provider errors or user-supplied reasons.
const resources = [
  'email',
  'audiences',
  'promotions',
  'translations',
  'settings',
  'exchange-rates',
  'market-prices',
  'reporting-rates',
  'landed-cost',
  'shipping-lanes',
  'sales-markets',
  'home-config',
  'store-pages',
  'users',
  'orders',
  'campaign-copy',
  'search-prompts',
  'service-releases',
  'catalog-translations',
  'home-banners',
];
export async function rejected(
  request: Request,
  operator: string,
  status: number,
) {
  const path = new URL(request.url).pathname;
  const [, , , resource, id, command] = path
    .replace(/^\/api\/orders\//, '/api/admin/orders/')
    .split('/');
  let action =
    path === '/api/products/bulk'
      ? 'bulk'
      : resources.includes(resource)
        ? resource
        : null;
  if (resource === 'orders' && command === 'refund') action = 'refund';
  if (resource === 'home-config' && id === 'releases') action = 'home-release';
  if (!action || !['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method))
    return;
  let objectId =
    ['orders', 'users'].includes(resource) && /^c[a-z0-9]{24}$/.test(id)
      ? id
      : resource === 'settings'
        ? 'global'
        : action;
  const size = Number(request.headers.get('content-length'));
  if (
    size > 0 &&
    size <= 65536 &&
    !request.bodyUsed &&
    request.headers.get('content-type')?.startsWith('application/json')
  ) {
    const body = await request
      .clone()
      .json()
      .catch(() => null);
    if (
      action === 'exchange-rates' &&
      [body?.base, body?.target].every(
        s => typeof s === 'string' && /^[A-Z]{3}$/.test(s),
      )
    )
      objectId = [body.base, body.target].sort().join('/');
    if (action === 'bulk' && body?.action === 'export') action = 'export';
    const ref =
      action === 'export'
        ? body.productIds?.[0]
        : action === 'market-prices'
          ? body?.productId
          : body?.id;
    if (
      [
        'home-release',
        'export',
        'market-prices',
        'shipping-lanes',
        'sales-markets',
        'store-pages',
      ].includes(action) &&
      typeof ref === 'string' &&
      /^c[a-z0-9]{24}$/.test(ref)
    )
      objectId = ref;
  }
  const denied = status === 401 || status === 403;
  const reason = denied
    ? 'FORBIDDEN'
    : status === 409
      ? 'CONFLICT'
      : status === 404
        ? 'NOT_FOUND'
        : status >= 500
          ? 'UNAVAILABLE'
          : 'INVALID_INPUT';
  await prisma.adminAudit.create({
    data: {
      operator,
      objectId,
      action,
      reason,
      result: denied ? 'DENIED' : 'FAILED',
    },
  });
}

export async function history(objectId?: string, operator?: string) {
  const limits = { take: 100, orderBy: { createdAt: 'desc' as const } };
  const [events, orders, refunds] = await Promise.all([
    prisma.adminAudit.findMany({
      ...limits,
      where: { objectId, operator },
      select: {
        operator: true,
        objectId: true,
        action: true,
        result: true,
        version: true,
        reason: true,
        createdAt: true,
      },
    }),
    prisma.orderAction.findMany({
      ...limits,
      where: { orderId: objectId, operator },
      select: {
        orderId: true,
        operator: true,
        id: true,
        action: true,
        result: true,
        createdAt: true,
      },
    }),
    prisma.refundOperation.findMany({
      ...limits,
      where: { requestedBy: operator, payment: { orderId: objectId } },
      select: {
        payment: { select: { orderId: true } },
        requestedBy: true,
        id: true,
        state: true,
        createdAt: true,
      },
    }),
  ]);
  // RefundOperation is authoritative even if the audit store was offline at webhook time.
  const existing = new Set([...refunds, ...orders].map(r => r.id));
  return [
    ...events.filter(
      e =>
        !e.version ||
        !['refund', 'order'].includes(e.action) ||
        !existing.has(e.version),
    ),
    ...orders.map(({ orderId, operator, id, action, result, createdAt }) => ({
      objectId: orderId,
      operator,
      version: id,
      action: ['SHIP', 'PREPARE', 'DELIVER'].includes(action)
        ? action
        : 'order',
      result,
      reason: null,
      createdAt,
    })),
    ...refunds.map(({ payment, requestedBy, id, state, createdAt }) => ({
      objectId: payment.orderId,
      operator: requestedBy,
      version: id,
      action: 'refund',
      result: state,
      reason: state === 'FAILED' ? 'REFUND_FAILED' : null,
      createdAt,
    })),
  ]
    .sort((a, b) => +b.createdAt - +a.createdAt)
    .slice(0, 100);
}
