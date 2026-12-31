import { isLocale } from '@/lib/i18n/locale';

const privateRoots = new Set([
  'account',
  'checkout',
  'cart',
  'payment',
  'orders',
  'wishlist',
]);

export function canonicalPrivatePath(pathname: string) {
  const parts = pathname.split('/');
  if (parts.length < 3 || !isLocale(parts[1]) || !privateRoots.has(parts[2]))
    return null;
  return '/' + parts.slice(2).join('/');
}
