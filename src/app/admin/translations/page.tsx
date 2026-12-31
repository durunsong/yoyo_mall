import { requireAdmin } from '@/lib/authz';
import { translationLocales } from '@/lib/server/translation-locale';
import Translations from './center';

export default async function Page() {
  await requireAdmin();
  return <Translations languages={await translationLocales()} />;
}
