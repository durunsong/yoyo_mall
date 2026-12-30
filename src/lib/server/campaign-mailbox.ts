import { DEFAULT_FROM, resend } from '../resend';
export function testMailbox() {
  if (process.env.YOYO_MAIL_TEST !== '1') return false;
  const db = new URL(process.env.DATABASE_URL!);
  return db.hostname === '127.0.0.1' && db.pathname === '/yoyo_mail_test';
}
export const mailOrigin = 'http://127.0.0.1:35028';
const inbox = 'http://127.0.0.1:35085/';
export async function checkReceipt(key: string) {
  if (!testMailbox()) return false;
  try {
    return (
      (
        await fetch(inbox + key, {
          cache: 'no-store',
          redirect: 'error',
          signal: AbortSignal.timeout(1500),
        })
      ).status === 200
    );
  } catch {
    return false;
  }
}
export async function deliver(
  key: string,
  message: { to: string; subject: string; html: string; text: string },
) {
  try {
    if (testMailbox()) {
      const result = await fetch(inbox + key, {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(1200),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(message),
      });
      return result.ok ? 'SENT' : result.status === 422 ? 'FAILED' : 'UNKNOWN';
    }
    if (!resend) return 'FAILED';
    const result = await resend.emails.send(
      { from: DEFAULT_FROM, ...message },
      { idempotencyKey: key },
    );
    if (result.data?.id) return 'SENT';
    // Only a definitive rejection may be retried. Never record provider-supplied payloads.
    if (
      result.error &&
      [
        'validation_error',
        'invalid_parameter',
        'missing_required_field',
      ].includes(result.error.name)
    )
      return 'FAILED';
    return 'UNKNOWN';
  } catch {
    return 'UNKNOWN';
  }
}
