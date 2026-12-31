const assert = require('node:assert/strict');
const { fork } = require('node:child_process');
const { once } = require('node:events');
function worker(batch, mode) {
  return fork(__filename, [batch ?? '', mode ?? ''], {
    execArgv: ['--require', 'tsx/cjs'],
  });
}
async function run(batch, mode) {
  const child = worker(batch, mode);
  const [status] = await once(child, 'exit');
  assert.equal(status, 0);
}
module.exports = { worker, run };
if (require.main === module) {
  const { isolated } = require('../../src/lib/server/translation-providers');
  assert(isolated());
  const { claim, drain } = require('../../src/lib/server/translation-jobs');
  const { prisma } = require('../../src/lib/prisma');
  const batch = process.argv[2] || undefined,
    mode = process.argv[3];
  (async () => {
    if (mode === 'release-alt')
      process.env.YOYO_AUTO_RELEASE_IMAGE_ALT = 'en-US';
    if (mode === 'expand') {
      const {
        expandIntents,
      } = require('../../src/lib/server/translation-drafts');
      await expandIntents();
    } else if (mode === 'hold') {
      const task = await claim(batch);
      assert(task);
      process.send({ key: task.key });
      await new Promise(resolve => process.on('message', resolve));
    } else if (mode === 'loop') {
      for (let i = 0; i < 25; i++) if (!(await drain(10, batch))) break;
    } else await drain(10, batch);
  })()
    .catch(e => {
      console.error(e);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}
