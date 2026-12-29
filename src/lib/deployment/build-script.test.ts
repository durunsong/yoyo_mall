import { execFileSync } from 'node:child_process';
import packageJson from '../../../package.json';

describe('deployment build scripts', () => {
  it('keeps the production build independent from database migrations', () => {
    expect(packageJson.scripts.build).toBe('prisma generate && next build');
    expect(packageJson.scripts['db:migrate:deploy']).toBe(
      'prisma migrate deploy',
    );
  });
});

function publicBuildEnv(env: Record<string, string>) {
  const script = `import config from './next.config.mjs';
    process.stdout.write(JSON.stringify(config.env));`;
  return JSON.parse(
    execFileSync(process.execPath, ['--input-type=module', '-e', script], {
      env: { NODE_ENV: 'production', ...env },
      encoding: 'utf8',
    }),
  );
}

it('passes the legacy Stripe publishable key to checkout without private credentials', () => {
  const env = publicBuildEnv({
    STRIPE_PUBLIC_KEY: 'pk_test_checkoutFixture',
    STRIPE_SECRET_KEY: 'sk_test_privateFixture',
    STRIPE_WEBHOOK_SECRET: 'whsec_webhookFixture',
  });
  expect(env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY).toBe(
    'pk_test_checkoutFixture',
  );
  expect(JSON.stringify(env)).not.toMatch(/privateFixture|webhookFixture/);
});

it('limits the live fallback to production and never overrides either existing public key', () => {
  const legacy = { STRIPE_PUBLIC_KEY: 'pk_live_checkoutFixture' };
  const key = 'NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY';
  expect(publicBuildEnv({ ...legacy, VERCEL_ENV: 'production' })[key]).toBe(
    legacy.STRIPE_PUBLIC_KEY,
  );
  for (const value of ['preview', 'development', '']) {
    expect(
      publicBuildEnv({ ...legacy, VERCEL_ENV: value })[key],
    ).toBeUndefined();
  }
  for (const name of [key, 'NEXT_PUBLIC_STRIPE_PUBLIC_KEY']) {
    const env = publicBuildEnv({
      STRIPE_PUBLIC_KEY: 'pk_test_checkoutFixture',
      [name]: 'pk_test_explicitFixture',
    });
    expect(env[key]).toBeUndefined(); // Leave native NEXT_PUBLIC_* resolution intact.
  }
});

it('does not bundle a missing, malformed, or misplaced private key', () => {
  for (const value of [
    '',
    'sk_test_privateFixture',
    'pk_test_bad value',
    'pk_test_',
  ]) {
    const env = publicBuildEnv({
      STRIPE_PUBLIC_KEY: value,
      VERCEL_ENV: 'production',
    });
    expect(env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY).toBeUndefined();
  }
});
