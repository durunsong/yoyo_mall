import Link from 'next/link';
import { requireAdmin } from '@/lib/authz';
import { translationLocales } from '@/lib/server/translation-locale';
import { Backfill } from './backfill';
import { moduleKind } from '@/lib/i18n/backfill';
import Translations from './center';

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ backfill?: string; kind?: string }>;
}) {
  await requireAdmin();
  const languages = await translationLocales();
  const { backfill, kind } = await searchParams;
  const selected = moduleKind.safeParse(kind);
  if (backfill && languages.some(l => l.code === backfill) && selected.success)
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold">翻译中心</h1>
        <Backfill
          key={backfill + kind}
          locale={backfill}
          kind={selected.data}
        />
        <Link className="underline" href="/admin/translations">
          查看任务和审核候选
        </Link>
      </div>
    );
  return <Translations languages={languages} />;
}
