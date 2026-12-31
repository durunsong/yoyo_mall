import { audit } from '@/lib/server/admin-audit';
import type { Prisma } from '@prisma/client';
import { orderMessageTemplate } from '@/lib/email-templates';
import { directory } from '@/lib/i18n/publication';
import { resolveNotice } from './notice-copy';
import { prisma } from '@/lib/prisma';
import { sendEmail } from '@/lib/resend';

type Event = Parameters<typeof orderMessageTemplate>[2] & { id: string };

// Only the winning transaction writes the inbox entry. It doubles as the mail outbox.
export async function recordMessage(
  tx: Prisma.TransactionClient,
  orderId: string,
  event: Event,
) {
  const order = await tx.order.findUniqueOrThrow({
    where: { id: orderId },
    select: {
      orderNumber: true,
      userId: true,
      transactionLocale: true,
      user: { select: { profile: { select: { notificationLocale: true } } } },
    },
  });
  const settings = await tx.systemSettings.findUnique({
    where: { id: 'global' },
    select: { languageDirectory: true, defaultLanguage: true },
  });
  const notice = await resolveNotice(
    tx,
    directory(settings?.languageDirectory, settings?.defaultLanguage),
    order.user.profile?.notificationLocale ?? null,
    order.transactionLocale,
    order.orderNumber,
    event,
  );
  const category = {
    paid: 'PAYMENT_SUCCESS',
    shipped: 'ORDER_SHIPPED',
    progress: 'ORDER_SHIPPED',
    aftercare: 'CUSTOM_MESSAGE',
    refund: 'ORDER_REFUNDED',
  } as const;
  const id = `${event.kind}:${event.id}`;
  await tx.userNotification.create({
    data: {
      id,
      userId: order.userId,
      link: `/account/orders/${orderId}`,
      type: 'ORDER',
      category: category[event.kind],
      messageLocale: notice?.locale ?? null,
      title: notice?.title ?? 'Order update',
      message: notice?.message ?? `#${order.orderNumber}`,
      metadata: notice
        ? notice.skipped.length
          ? { unavailableTemplates: notice.skipped }
          : undefined
        : { reason: 'NO_APPROVED_TEMPLATE' },
      // Shipment.notification remains the single delivery lock for shipping.
      emailState: !notice
        ? 'BLOCKED'
        : event.kind === 'shipped'
          ? null
          : 'PENDING',
    },
  });
  return id;
}

export async function sendMessage(id: string) {
  const row = await prisma.userNotification.findUniqueOrThrow({
    where: { id },
    select: {
      emailState: true,
      title: true,
      message: true,
      user: { select: { email: true } },
    },
  });
  if (row.emailState === 'BLOCKED' || !row.user.email) return 'FAILED';
  const text = row.message;
  const result = await sendEmail({
    to: row.user.email,
    subject: row.title,
    text,
    html: `<p>${text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')}</p>`,
    idempotencyKey: id,
  }).catch(() => ({ success: false }));
  return result.success ? 'SENT' : 'FAILED';
}

// Never retry an ambiguous claim automatically. The admin can retry a definite failure,
// not another order, a delivered message, or an in-progress send.
export async function deliverMessage(
  orderId: string,
  id: string,
  retry = false,
  operator?: string,
) {
  const where = {
    id,
    link: `/account/orders/${orderId}`,
    emailState: { in: retry ? ['PENDING', 'FAILED'] : ['PENDING'] },
  };
  const take = (db: Prisma.TransactionClient) =>
    db.userNotification.updateMany({ where, data: { emailState: 'SENDING' } });
  const claim = operator
    ? await prisma.$transaction(async db => {
        const result = await take(db);
        if (result.count) await audit(db, operator, 'mail.retry', orderId, id);
        return result;
      })
    : await take(prisma);
  if (!claim.count) return null;
  const emailState = await sendMessage(id);
  await prisma.userNotification.update({ where: { id }, data: { emailState } });
  return emailState;
}
