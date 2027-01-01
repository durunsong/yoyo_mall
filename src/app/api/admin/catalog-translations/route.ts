import { missingIdentity } from '@/lib/i18n/review';
import { flushReleases } from '@/lib/server/translation-refresh';
import {
  catalogLanguages,
  catalogProtection,
  rememberCatalogEdit,
} from '@/lib/server/translation-protection';
import { validatedPolicy } from '@/lib/server/translation-memory';
import { localeCode } from '@/lib/i18n/publication';
import { requireTranslationLocale } from '@/lib/server/translation-locale';
import { tracked } from '@/lib/server/audit-route';
import { audit } from '@/lib/server/admin-audit';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/authz';
import { prisma } from '@/lib/prisma';
import { storefrontFields } from '@/lib/server/storefront-fields';
import { getSystemSettings } from '@/lib/server/system-settings';
import {
  editableFields,
  sourceRevision,
  indexTranslations,
  version,
} from '@/lib/server/catalog-content';
import { isLocale } from '@/lib/i18n/locale';
import { resolveField } from '@/lib/i18n/publication';

const target = z
  .object({
    kind: z.enum(['product', 'category']),
    id: z.string().min(1).max(128),
    locale: localeCode,
  })
  .strict();
const patch = z
  .object({
    revision: z.string().length(64),
    published: z.boolean(),
    changes: z
      .array(
        z
          .object({
            resource: z.string(),
            field: z.string(),
            text: z.string().trim().max(50000),
          })
          .strict(),
      )
      .min(1)
      .max(500),
  })
  .strict();
function fail(status: number, message: string): never {
  throw Object.assign(new Error(message), { status });
}
async function handle(request: Request, write: boolean) {
  try {
    const { user } = await requireAdmin();
    if (!(await storefrontFields()).catalogTranslations)
      fail(503, '请先完成商品译文表升级');
    const { kind, id, locale } = target.parse(
      Object.fromEntries(new URL(request.url).searchParams),
    );
    const payload = write ? patch.parse(await request.json()) : null;
    await requireTranslationLocale(locale);
    const settings = await getSystemSettings({ requireDirectory: true });
    const fallback = isLocale(
      settings.defaultLanguage,
      settings.availableLanguages,
    )
      ? settings.defaultLanguage
      : 'en-US';
    const refreshId = payload?.published
      ? version(['catalog', user.id, kind, id, locale, payload])
      : null;
    const data = await prisma.$transaction(
      async tx => {
        const fields = await editableFields(tx, kind, id);
        const resources = [...new Set(fields.map(f => f.resource))];
        const rows = await tx.catalogTranslation.findMany({
          where: { resource: { in: resources } },
          orderBy: [{ resource: 'asc' }, { field: 'asc' }, { locale: 'asc' }],
        });
        const languages = await catalogLanguages(tx);
        const language = languages.find(l => l.code === locale);
        if (!language) fail(409, '该语言已停用');
        const protection = await catalogProtection(tx, resources, locale);
        const revision = version([
          fields,
          rows,
          locale,
          language.source,
          protection,
        ]);
        if (payload) {
          if (
            refreshId &&
            (await tx.translationRefresh.findUnique({
              where: { id: refreshId },
            }))
          )
            return { saved: payload.changes.length };
          if (payload.revision !== revision)
            fail(409, '内容已变化，请重新打开译文');
          if (payload.published) {
            const live = rows
              .filter(t => t.locale === locale)
              .map(t => {
                const f = fields.find(
                  f => f.resource === t.resource && f.field === t.field,
                );
                return {
                  ...t,
                  status:
                    f &&
                    t.sourceVersion ===
                      sourceRevision(f.original, language.source)
                      ? 'published'
                      : 'stale',
                };
              });
            for (const resource of new Set(
              payload.changes.map(c => c.resource),
            )) {
              const selected = payload.changes.filter(
                c => c.resource === resource,
              );
              if (missingIdentity(resource, selected, live))
                fail(409, '请先补齐当前语言的名称或属性值');
            }
          }
          const allowed = new Map(
            fields.map(f => [JSON.stringify([f.resource, f.field]), f]),
          );
          for (const { resource, field, text } of payload.changes) {
            const key = JSON.stringify([resource, field]);
            const current = allowed.get(key);
            if (!current || (field !== 'description' && text.length > 500))
              fail(400, '无效字段、资源或长度');
            allowed.delete(key);
            const identity = { resource, field, locale };
            const before = rows.find(
              t =>
                t.resource === resource &&
                t.field === field &&
                t.locale === locale,
            );
            const sourceVersion = sourceRevision(
              current.original,
              language.source,
            );
            const work = await tx.translationWork.findUnique({
              where: { resource_field_locale: identity },
            });
            // Saving or clearing through the old editor must not discard the review state.
            if (work?.draft && (!payload.published || !text))
              fail(409, '请先处理已有候选稿');
            if (payload.published && text) {
              if (
                work?.draft &&
                (work.sourceVersion !== sourceVersion ||
                  work.state !== 'approved' ||
                  work.draft !== text ||
                  (work.locked && work.origin !== 'manual'))
              )
                fail(409, '请在翻译中心审核当前版本后发布');
              if (
                before?.text === text &&
                before.sourceVersion !== sourceVersion
              )
                fail(409, '原文已变化，请重新核对译文');
            }
            // Search aliases are operator-authored keywords, not translated source copy.
            if (
              text &&
              payload.published &&
              field !== 'aliases' &&
              current.original
            )
              await validatedPolicy(
                tx,
                {
                  ...identity,
                  original: current.original,
                  sourceLocale: language.source,
                },
                text,
              );
            await rememberCatalogEdit(
              tx,
              user.id,
              {
                ...identity,
                text,
                published: !!text && payload.published,
                sourceVersion,
              },
              before,
              'manual',
            );
            if (!text) {
              // Clearing the last managed name must not restore legacy bilingual indexing.
              if (field === 'name' && /^(product|category):/.test(resource)) {
                await tx.catalogTranslation.updateMany({
                  where: identity,
                  data: {
                    text: '',
                    published: false,
                    source: false,
                    sourceVersion,
                  },
                });
              } else {
                await tx.catalogTranslation.deleteMany({ where: identity });
              }
            } else {
              const values = {
                text,
                source: false,
                published: payload.published,
                sourceVersion,
              };
              await tx.catalogTranslation.upsert({
                where: { resource_field_locale: identity },
                create: { ...identity, ...values },
                update: values,
              });
            }
          }
          await audit(
            tx,
            user.id,
            `translation.${locale}.${payload.published ? 'publish' : 'save'}`,
            id,
            version([
              fields,
              await tx.catalogTranslation.findMany({
                where: { resource: { in: resources } },
                orderBy: [
                  { resource: 'asc' },
                  { field: 'asc' },
                  { locale: 'asc' },
                ],
              }),
            ]),
          );
          if (refreshId)
            await tx.translationRefresh.create({
              data: { id: refreshId, locale, resources },
            });
          return { saved: payload.changes.length };
        }
        const lookup = indexTranslations(rows);
        return {
          revision,
          languages: languages.map(l => ({
            code: l.code,
            displayName: l.displayName,
          })),
          fields: fields.map(f => {
            const translations = lookup(f);
            const row = translations[locale];
            const other = resolveField({
              ...f,
              translations: { ...translations, [locale]: undefined },
              target: locale,
              fallback,
              version: version(f.original),
            });
            return {
              resource: f.resource,
              field: f.field,
              label: f.label,
              context: f.context,
              original: f.original,
              text: row?.text ?? '',
              published: row?.published ?? false,
              source: row?.source ?? false,
              locked:
                protection.find(
                  t => t.resource === f.resource && t.field === f.field,
                )?.locked ?? Boolean(row?.text),
              stale:
                !!row &&
                row.sourceVersion !==
                  sourceRevision(f.original, language.source),
              fallback: other.value,
            };
          }),
        };
      },
      { isolationLevel: 'Serializable' },
    );
    if (refreshId) await flushReleases([refreshId]).catch(() => 1);
    return NextResponse.json(data, {
      headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof z.ZodError)
      return NextResponse.json(
        { error: '请检查语言和译文格式' },
        { status: 400 },
      );
    if (
      error instanceof Error &&
      'status' in error &&
      typeof error.status === 'number' &&
      [400, 401, 403, 404, 409, 503].includes(error.status)
    )
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    if (
      error instanceof Error &&
      'code' in error &&
      (error.code === 'P2034' || error.code === 'P2002')
    )
      return NextResponse.json(
        { error: '内容已变化，请重新打开译文' },
        { status: 409 },
      );
    return NextResponse.json(
      { error: '译文服务暂不可用，请重试' },
      { status: 503 },
    );
  }
}
export const GET = (request: Request) => handle(request, false);
export const PUT = tracked((request: Request) => handle(request, true), 'catalog', 'translations');
