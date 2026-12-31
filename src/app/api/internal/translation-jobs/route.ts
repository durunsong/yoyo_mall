import { flushReleases } from '@/lib/server/translation-refresh';
import { timingSafeEqual } from 'node:crypto';
import { drain } from '@/lib/server/translation-jobs';
export const maxDuration = 30;
export async function POST(request: Request) {
  const secret = process.env.YOYO_TRANSLATION_TRIGGER;
  const actual = Buffer.from(request.headers.get('authorization') ?? '');
  const expected = Buffer.from('Bearer ' + secret);
  if (
    !secret ||
    secret.length < 32 ||
    actual.length !== expected.length ||
    !timingSafeEqual(actual, expected)
  )
    return new Response(null, { status: 401 });
  return Response.json({
    processed: await drain(),
    pending: await flushReleases(),
  });
}
