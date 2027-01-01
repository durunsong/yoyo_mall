// Prisma's pg adapter nests SQLSTATE under the driver cause instead of meta.code.
export function rawQueryCode(error: unknown) {
  if (
    !error ||
    typeof error !== 'object' ||
    !('code' in error) ||
    error.code !== 'P2010' ||
    !('meta' in error)
  )
    return;
  const meta = error.meta as {
    code?: string;
    driverAdapterError?: { cause?: { originalCode?: string } };
  } | null;
  return meta?.driverAdapterError?.cause?.originalCode ?? meta?.code;
}
