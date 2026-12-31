// One invocation per scheduler tick. No URL override or automatic retries:
// a lost response does not imply the provider rejected the batch.
const trigger = process.env.YOYO_TRANSLATION_TRIGGER;
if (!trigger || !/^[!-~]{32,}$/.test(trigger)) {
  console.error('Translation trigger not configured');
  process.exitCode = 1;
} else {
  try {
    const response = await fetch(
      'https://yoyo-mall.vercel.app/api/internal/translation-jobs',
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${trigger}` },
        redirect: 'error',
        signal: AbortSignal.timeout(35000),
      },
    );
    if (response.status !== 200) throw new Error();
    const { processed, pending } = await response.json();
    if (
      !Number.isInteger(processed) ||
      processed < 0 ||
      processed > 10 ||
      !Number.isInteger(pending) ||
      pending < 0 ||
      pending > 30
    )
      throw new Error();
    console.log(`processed=${processed} pending=${pending}`);
    if (pending) process.exitCode = 1;
  } catch {
    console.error(
      'Translation tick failed; inspect server state before retrying',
    );
    process.exitCode = 1;
  }
}
