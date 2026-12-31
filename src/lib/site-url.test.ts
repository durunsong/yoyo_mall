import { authRedirect, siteOrigin } from './site-url';

const keys = [
  'NEXT_PUBLIC_APP_URL',
  'NEXT_PUBLIC_BASE_URL',
  'VERCEL',
  'VERCEL_ENV',
  'VERCEL_URL',
  'VERCEL_PROJECT_PRODUCTION_URL',
] as const;

const original = Object.fromEntries(keys.map(key => [key, process.env[key]]));

function setEnv(values: Partial<Record<(typeof keys)[number], string | undefined>>) {
  for (const key of keys) {
    const value = values[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}

describe('siteOrigin', () => {
  afterEach(() => {
    for (const key of keys) {
      const value = original[key];
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  it('uses the Vercel production host when the public app URL is still localhost', () => {
    setEnv({
      NEXT_PUBLIC_APP_URL: 'http://localhost:3000',
      NEXT_PUBLIC_BASE_URL: undefined,
      VERCEL: '1',
      VERCEL_ENV: 'production',
      VERCEL_URL: 'yoyo-mall-git-demo.vercel.app',
      VERCEL_PROJECT_PRODUCTION_URL: 'yoyo-mall.vercel.app',
    });

    expect(siteOrigin()).toBe('https://yoyo-mall.vercel.app');
  });

  it('keeps an explicit public https origin', () => {
    setEnv({
      NEXT_PUBLIC_APP_URL: 'https://shop.example.com',
      VERCEL: '1',
      VERCEL_ENV: 'production',
      VERCEL_PROJECT_PRODUCTION_URL: 'yoyo-mall.vercel.app',
    });

    expect(siteOrigin()).toBe('https://shop.example.com');
  });
});

describe('authRedirect', () => {
  afterEach(() => {
    for (const key of keys) {
      const value = original[key];
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  it('rewrites a localhost Auth.js callback onto the deployed origin', () => {
    setEnv({
      NEXT_PUBLIC_APP_URL: 'http://localhost:3000',
      VERCEL: '1',
      VERCEL_ENV: 'production',
      VERCEL_PROJECT_PRODUCTION_URL: 'yoyo-mall.vercel.app',
    });

    expect(authRedirect('http://localhost:3000/', 'http://localhost:3000')).toBe(
      'https://yoyo-mall.vercel.app/',
    );
    expect(authRedirect('/zh-CN', 'http://localhost:3000')).toBe(
      'https://yoyo-mall.vercel.app/zh-CN',
    );
  });
});
