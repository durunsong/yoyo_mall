import { requireAdmin } from '@/lib/authz';
import { history } from '@/lib/server/admin-audit';
export async function GET(request: Request) {
  try {
    await requireAdmin();
    const params = new URL(request.url).searchParams;
    const input = (key: string) => params.get(key)?.trim() || undefined;
    return Response.json(
      { events: await history(input('objectId'), input('operator')) },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (e) {
    const status =
      e instanceof Error && 'status' in e && typeof e.status === 'number'
        ? e.status
        : 503;
    return Response.json({ error: 'UNAVAILABLE' }, { status });
  }
}
