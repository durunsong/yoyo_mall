import { createPrisma } from '../prisma/client.cjs';
// Confirm one reviewed entity and its owned fields, never infer language from settings.
import { isLocale } from '../src/lib/i18n/locale';
import { editableFields, version } from '../src/lib/server/catalog-content';
const db = createPrisma();
async function run() {
  const [kind, id, locale, mode, ...extra] = process.argv.slice(2);
  if (
    (kind !== 'category' && kind !== 'product') ||
    !id ||
    !isLocale(locale) ||
    extra.length ||
    (mode && mode !== '--apply')
  )
    throw Error(
      'tsx scripts/confirm-catalog-source.ts product|category ID zh-CN|en-US [--apply]',
    );
  await db
    .$transaction(
      async tx => {
        const fields = await editableFields(tx, kind, id);
        const resources = [...new Set(fields.map(f => f.resource))];
        const rows = await tx.catalogTranslation.findMany({
          where: { resource: { in: resources } },
        });
        if (rows.some(row => row.source && row.locale !== locale))
          throw Error('已确认其他源语言，请人工核对');
        let count = 0;
        for (const { resource, field, original } of fields) {
          if (!original.trim()) continue;
          const existing = rows.find(
            r =>
              r.resource === resource &&
              r.field === field &&
              r.locale === locale,
          );
          const sourceVersion = version(original);
          if (
            existing &&
            (!existing.source || existing.sourceVersion === sourceVersion)
          )
            continue;
          count++;
          if (mode !== '--apply') continue;
          const identity = { resource, field, locale };
          const data = {
            text: original,
            source: true,
            published: true,
            sourceVersion,
          };
          if (existing)
            await tx.catalogTranslation.update({
              where: { resource_field_locale: identity },
              data,
            });
          else
            await tx.catalogTranslation.create({
              data: { ...identity, ...data },
            });
        }
        return count;
      },
      { isolationLevel: 'Serializable' },
    )
    .then(count =>
      console.log(JSON.stringify({ apply: mode === '--apply', count })),
    );
}
run()
  .catch(() => {
    console.error('无法确认源语言，请核对数据库、实体、语言及已有确认记录。');
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
