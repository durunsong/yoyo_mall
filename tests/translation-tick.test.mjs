import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

const secret = 'synthetic-only'.repeat(3);
function run(code, token = secret) {
  const result = spawnSync(process.execPath, ['--input-type=module'], {
    input: `globalThis.fetch = async (url, opts) => {
      console.log('request', url, opts.method, opts.redirect,
        opts.headers.Authorization === 'Bearer ' + process.env.YOYO_TRANSLATION_TRIGGER,
        !!opts.signal, opts.body === undefined);
      ${code}
    };
    await import('./scripts/translation-tick.mjs');`,
    env: { YOYO_TRANSLATION_TRIGGER: token },
    encoding: 'utf8',
    timeout: 5000,
  });
  assert.ok(!result.stderr.includes(secret) && !result.stdout.includes(secret));
  return result;
}

test('missing, short or multiline credentials fail before sending', () => {
  for (const token of ['', 'short', secret + '\n']) {
    const result = run('throw new Error()', token);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /trigger not configured/);
  }
});
test('one authenticated, bounded POST; only counters logged', () => {
  const result = run(
    `return Response.json({processed:10,pending:0,internal:'${secret}'})`,
  );
  assert.equal(result.status, 0, result.stderr);
  assert.equal(
    result.stdout,
    'request https://yoyo-mall.vercel.app/api/internal/translation-jobs POST error true true true\nprocessed=10 pending=0\n',
  );
});
for (const code of [
  `throw new Error(process.env.YOYO_TRANSLATION_TRIGGER)`,
  `return new Response(process.env.YOYO_TRANSLATION_TRIGGER, {status:401})`,
  `return new Response(null, {status:302})`,
  `return Response.json({processed:11,pending:0})`,
  `return Response.json({processed:0,pending:1})`,
  `return Response.json({processed:0})`,
  `return new Response('invalid')`,
]) {
  test(`no replay on failures: ${code}`, () => {
    const result = run(code);
    assert.equal(result.status, 1);
    assert.equal(result.stdout.match(/request /g)?.length, 1);
  });
}
