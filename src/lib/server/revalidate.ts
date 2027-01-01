import { invalidatePublic } from '@/lib/server/public-cache';
import { revalidatePath } from 'next/cache';

const PRODUCT_PATHS = ['/products'];

export async function revalidateProductPages() {
  invalidatePublic('catalog');
  await Promise.all(
    PRODUCT_PATHS.map(async (path) => {
      try {
        revalidatePath(path);
      } catch (error) {
        console.error(`[revalidate] Failed for ${path}`, error);
      }
    }),
  );
}

export async function revalidateHome() {
  invalidatePublic('home');
  for (const path of ['/en-US', '/zh-CN', '/ja-JP']) {
    try {
      revalidatePath(path);
    } catch {
      console.warn('[revalidate] Failed to expire', path);
    }
  }
}
