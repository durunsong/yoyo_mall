const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
module.exports = async function audit(
  prisma,
  page,
  email,
  order,
  id,
  login,
  localOnly,
) {
  const { request } = page.context();
  const user = await prisma.user.findUniqueOrThrow({ where: { email } });
  const base = new URL(page.url()).origin;
  const other = await page.context().browser().newContext({ baseURL: base });
  other.setDefaultTimeout(10000);
  await other.route('**/*', localOnly);
  const admin = await other.newPage();
  const address = await login(admin, other, true);
  const actor = await prisma.user.findUniqueOrThrow({
    where: { email: address },
  });
  const api = other.request;
  const role = (id, role) =>
    api.patch('/api/admin/users/' + id, { data: { role } });
  assert.equal((await role(actor.id, 'SUPER_ADMIN')).status(), 403);
  assert.equal((await role(user.id, 'CUSTOMER')).status(), 200);
  assert.equal(
    (await (await request.get('/api/auth/session')).json()).user.role,
    'CUSTOMER',
  );
  const rate = '/api/admin/exchange-rates';
  const payload = {
    base: 'USD',
    target: 'CNY',
    source: 'private fixture',
    revision: 0,
    rate: '7.20',
    adjustment: '0',
    precision: 2,
    rounding: 'HALF_UP',
    ending: null,
    reversible: true,
    startsAt: new Date(Date.now() - 60000).toISOString(),
    endsAt: new Date(Date.now() + 3600000).toISOString(),
  };
  await page.goto('/admin/settings');
  assert.equal(
    await page.getByRole('region', { name: '手动汇率' }).count(),
    0,
    'revoked menu',
  );
  assert.equal(
    (await request.put(rate, { data: payload })).status(),
    403,
    'revoked API',
  );
  assert.equal(await prisma.rateVersion.count(), 0);
  for (const [url, data] of [
    ['/api/admin/home-config/releases', { action: 'publish' }],
    ['/api/products/bulk', { action: 'export', productIds: [id] }],
    [`/api/admin/orders/${order.id}/refund`, { operationId: randomUUID() }],
  ])
    assert.equal((await request.post(url, { data })).status(), 403);
  assert.equal((await request.get('/api/admin/audit')).status(), 403);
  const put = data => api.put(rate, { data });
  await prisma.$executeRaw`ALTER TABLE admin_audit ADD CONSTRAINT reject_success CHECK (result <> 'SUCCEEDED') NOT VALID`;
  try {
    assert.equal((await put(payload)).status(), 503);
    assert.equal(await prisma.rateVersion.count(), 0);
    assert.equal((await role(user.id, 'ADMIN')).ok(), false);
    assert.equal(
      (await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).role,
      'CUSTOMER',
    );
  } finally {
    await prisma.$executeRaw`ALTER TABLE admin_audit DROP CONSTRAINT reject_success`;
  }
  assert.equal((await put(payload)).status(), 200);
  assert.equal((await put(payload)).status(), 200);
  assert.equal((await put({ ...payload, rate: '7.21' })).status(), 409);
  assert.equal(await prisma.rateVersion.count(), 1);
  const language = await api.put('/api/admin/settings', {
    data: { defaultLanguage: 'zh-CN', contactEmail: 'private@example.invalid' },
  });
  assert.equal(language.status(), 200);
  const old = await prisma.orderAction.create({
    data: {
      id: randomUUID(),
      orderId: order.id,
      operator: actor.id,
      action: 'PREPARE',
      reason: 'private address',
      result: 'PROCESSING',
    },
  });
  const events = async objectId => {
    const res = await api.get('/api/admin/audit', { params: { objectId } });
    assert.equal(res.status(), 200);
    const { events } = await res.json();
    assert(
      !/private|@|Shipping Test|payment|amount|USD 20|provider|password|address/i.test(
        JSON.stringify(events),
      ),
    );
    assert(
      events.every(e => e.objectId === objectId && e.createdAt && e.operator),
    );
    return events;
  };
  const rates = await events('CNY/USD');
  assert.deepEqual(rates.map(e => e.result).sort(), [
    'DENIED',
    'FAILED',
    'FAILED',
    'SUCCEEDED',
  ]);
  assert(rates.some(e => e.reason === 'CONFLICT'));
  assert.equal(
    rates.find(e => e.result === 'SUCCEEDED').version,
    (await prisma.rateVersion.findFirstOrThrow()).id,
  );
  assert((await events(user.id)).some(e => e.action === 'role.ADMIN.CUSTOMER'));
  assert(
    (await events('global')).some(e => e.action === 'languages' && e.version),
  );
  const actions = await events(order.id);
  assert(actions.some(e => e.version === old.id && e.result === 'PROCESSING'));
  assert(actions.some(e => e.action === 'refund' && e.result === 'PENDING'));
  assert(actions.some(e => e.action === 'refund' && e.result === 'DENIED'));
  const denied = await prisma.adminAudit.findMany({
    where: { operator: user.id, result: 'DENIED' },
  });
  for (const action of ['exchange-rates', 'home-release', 'refund', 'export'])
    assert(
      denied.some(e => e.action === action),
      action,
    );
  for (const [value, summary, button, width] of [
    ['zh-CN', '操作审计', '查询记录', 1280],
    ['en-US', 'Operation history', 'Find events', 390],
  ]) {
    await other.addCookies([
      { name: `locale-${actor.id}`, value, url: base },
      { name: 'locale', value, url: base },
    ]);
    await admin.setViewportSize({ width, height: 800 });
    await admin.goto('/admin/dashboard');
    await admin
      .locator('main a[href="/admin/orders?status=PENDING"]')
      .waitFor();
    if (width === 1280)
      await admin.locator('nav a[href="/admin/users"]').first().press('Enter');
    else await admin.goto('/admin/users');
    await admin.waitForURL('**/admin/users', { waitUntil: 'domcontentloaded' });
    await admin.locator('summary').first().waitFor();
    console.log(
      'Audit UI',
      await admin.locator('summary').allTextContents(),
      await admin.locator('html').getAttribute('lang'),
    );
    await admin.locator('summary').filter({ hasText: summary }).press('Enter');
    await admin.locator('input[name=objectId]').fill('CNY/USD');
    await admin.locator('input[name=operator]').fill(user.id);
    await admin
      .getByRole('button', { name: button, exact: true })
      .press('Enter');
    await admin.locator('details li').filter({ hasText: 'DENIED' }).waitFor();
    assert.equal(
      await admin
        .locator('details li')
        .filter({ hasText: 'SUCCEEDED' })
        .count(),
      0,
    );
  }
  await other.close();
  console.log(
    'C7: old session blocked; rate and role rollback, same version replay, private history, legacy order and pending refund, desktop/mobile keyboard OK',
  );
};
