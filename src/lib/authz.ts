import { auth } from '@/lib/auth';

import { isAdmin } from './admin-access';
export { isAdmin };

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


