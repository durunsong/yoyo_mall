import { auth } from '@/lib/auth';

export function isAdmin(role?: string | null): boolean {
  return role === 'ADMIN' || role === 'SUPER_ADMIN';
}

export async function requireAdmin() {
  const session = await auth();
  if (!session?.user) {
    throw Object.assign(new Error('UNAUTHORIZED'), { status: 401 });
  }
  if (!isAdmin(session.user.role)) {
    throw Object.assign(new Error('FORBIDDEN'), { status: 403 });
  }
  return session;
}


