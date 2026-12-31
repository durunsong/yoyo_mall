import { handlers } from '@/lib/auth-server';
import type { NextRequest } from 'next/server';

async function withPrivateSession(
  request: NextRequest,
  run: typeof handlers.GET,
) {
  const response = await run(request);
  const headers = new Headers(response.headers);
  headers.set('Cache-Control', 'private, no-store');
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export function GET(request: NextRequest) {
  return withPrivateSession(request, handlers.GET);
}

export function POST(request: NextRequest) {
  return withPrivateSession(request, handlers.POST);
}
