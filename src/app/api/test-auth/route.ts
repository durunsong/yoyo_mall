import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';

export async function GET() {
  if (process.env.NODE_ENV !== 'development') return new NextResponse(null, { status: 404 });
  const session = await auth();
  return NextResponse.json({ success: true, debug: { hasSession: !!session?.user } });
}
