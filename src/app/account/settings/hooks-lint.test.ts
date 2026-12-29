/** @jest-environment node */
import { spawnSync } from 'node:child_process';

function check(source: string) {
  return spawnSync('pnpm', ['exec', 'eslint', '--stdin', '--stdin-filename', 'src/app/account/settings/sample.tsx', '--no-fix'], {
    input: `import { useState } from 'react'; export function View({ ready }: { ready: boolean }) { ${source} return null; }`,
    encoding: 'utf8',
  });
}

it('rejects conditional hooks without rewriting the source', () => {
  const invalid = check('if (ready) useState(1);');
  expect(invalid.stdout).toContain('react-hooks/rules-of-hooks');
  expect(invalid.status).toBe(1);
  expect(check('useState(1); if (!ready) return null;').status).toBe(0);
}, 30000);
