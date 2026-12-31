import { prisma } from '@/lib/prisma';
import { directory } from '@/lib/i18n/publication';

// A registered draft can be edited manually before it is open to customers.
export async function translationLocales() {
  const settings = await prisma.systemSettings.findUnique({
    where: { id: 'global' },
    select: { languageDirectory: true },
  });
  return directory(settings?.languageDirectory).editable.map(
    ({ code, displayName }) => ({ code, displayName }),
  );
}

export async function requireTranslationLocale(code: string) {
  if (!(await translationLocales()).some(e => e.code === code))
    throw Object.assign(new Error('LANGUAGE'), { status: 400 });
}
