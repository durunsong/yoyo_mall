import { AdminLayout } from '@/components/admin/admin-layout';

import { auth } from '@/lib/auth';
import { isAdmin } from '@/lib/admin-access';
import { notFound } from 'next/navigation';

export const metadata = { title: '管理后台' };

export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  const role = session?.user?.role;
  if (!role || !isAdmin(role)) notFound();
  return <AdminLayout role={role}>{children}</AdminLayout>;
}
