import { invalidatePublic, type PublicTag } from '@/lib/server/public-cache';
import { auth } from '@/lib/auth';
import { rejected } from './admin-audit';

// Success belongs in the domain transaction. Rejections survive its rollback.
export function tracked<R extends Request, A extends unknown[]>(
  handle: (request: R, ...args: A) => Promise<Response>,
  ...tags: PublicTag[]
) {
  return async (request: R, ...args: A) => {
    const size = Number(request.headers.get('content-length'));
    const reference = size > 0 && size <= 65536 ? request.clone() : request;
    let response: Response;
    try {
      response = await handle(request, ...args);
    } catch {
      response = Response.json({ error: 'UNAVAILABLE' }, { status: 503 });
    }
    if (response.ok && tags.length) invalidatePublic(...tags);
    if (!response.ok) {
      try {
        const actor = (await auth())?.user?.id;
        if (actor) await rejected(reference, actor, response.status);
      } catch {
        return Response.json({ error: 'UNAVAILABLE' }, { status: 503 });
      }
    }
    return response;
  };
}
