/** @jest-environment node */
import { revalidateTag, unstable_cache } from 'next/cache';
import { publicRead, invalidatePublic } from './public-cache';
jest.mock('next/cache', () => ({
  unstable_cache: jest.fn(fn => fn),
  revalidateTag: jest.fn(),
}));
test('public cache uses bounded tagged reads and blocking expiry after writes', async () => {
  const old = process.env.NEXT_RUNTIME;
  process.env.NEXT_RUNTIME = 'nodejs';
  try {
    const read = publicRead(
      'sample',
      ['catalog'],
      async (locale: string) => locale,
    );
    expect(await read('ja-JP')).toBe('ja-JP');
    expect(unstable_cache).toHaveBeenCalledWith(
      expect.any(Function),
      ['sample'],
      { tags: ['store:catalog'], revalidate: 30 },
    );
    invalidatePublic('catalog');
    expect(revalidateTag).toHaveBeenCalledWith('store:catalog', { expire: 0 });
    const log = jest.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      jest.mocked(revalidateTag).mockImplementationOnce(() => {
        throw Error('offline');
      });
      expect(invalidatePublic('catalog', 'services')).toBe(false);
      expect(revalidateTag).toHaveBeenCalledWith('store:services', {
        expire: 0,
      });
    } finally {
      log.mockRestore();
    }
  } finally {
    if (old === undefined) delete process.env.NEXT_RUNTIME;
    else process.env.NEXT_RUNTIME = old;
  }
});
