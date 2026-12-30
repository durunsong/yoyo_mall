import { prisma } from '@/lib/prisma';
import { forSale } from './product-operations';
import { catalogPath, type Locale } from '@/lib/i18n/locale';

export type Kind = 'products' | 'categories';
export async function resolveCatalogPath(
  kind: Kind,
  segment: string,
  locale: Locale,
  country?: string,
) {
  const match = await prisma.catalogPath.findUnique({
    where: { kind_segment: { kind, segment } },
  });
  if (!match) return null;
  const id = match.resource;
  const select = { id: true, slug: true };
  const row =
    kind === 'products'
      ? await prisma.product.findUnique({
          where: { id, ...forSale(country), category: { isActive: true } },
          select,
        })
      : await prisma.category.findUnique({
          where: { id, isActive: true },
          select,
        });
  if (!row) return null;
  return { ...row, path: catalogPath(locale, kind, row) };
}

export function catalogWriteError(error: unknown) {
  if (!(error instanceof Error)) return;
  if ('status' in error && (error.status === 401 || error.status === 403))
    return Response.json(
      { success: false, error: error.message },
      { status: error.status },
    );
  if ('code' in error && error.code === 'P2002')
    return Response.json(
      { success: false, error: 'SLUG_EXISTS', message: 'URL 标识已使用' },
      { status: 409 },
    );
}
