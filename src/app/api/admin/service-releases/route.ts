import { tracked } from '@/lib/server/audit-route';
import { audit } from '@/lib/server/admin-audit';
import { z } from 'zod';
import { requireAdmin } from '@/lib/authz';
import prisma from '@/lib/prisma';
import {
  isAgreement,
  completeRelease,
  maxAgreementBytes,
} from '@/lib/agreements';
import { releaseDraft, cleanAgreement } from '@/lib/server/agreements';
import { editableTopics } from '@/lib/navigation/support';

import { localeCode } from '@/lib/i18n/publication';
import { isLocale } from '@/lib/i18n/locale';
import { serviceLanguages } from '@/lib/server/service-copy';
import { version as hash } from '@/lib/server/catalog-content';
import type { Prisma } from '@prisma/client';
import {
  servicePublication,
  sourceBinding,
  intact,
  usable,
} from '@/lib/server/store-service';
import { storeScope as scope } from '@/lib/server/service-releases';

const key = z
  .object({ locale: localeCode, slug: z.enum(editableTopics) })
  .strict();
const version = z.number().int().nonnegative();
const source = z.string().trim().min(1).max(240);
const commands = z.discriminatedUnion('action', [
  key.extend({
    action: z.literal('save'),
    revision: version,
    binding: z.string().max(100).optional(),
    paragraphs: z.array(z.string().trim().min(1).max(maxAgreementBytes)).max(3),
  }),
  key.extend({ action: z.literal('approve'), revision: version, source }),
  key.extend({ action: z.literal('withdraw'), revision: version }),
  z
    .object({
      action: z.literal('verify'),
      id: z.string().min(1).max(160),
      updatedAt: z.string().datetime(),
      source,
    })
    .strict(),
]);
const conflict = () =>
  Response.json({ error: '资料已更改，请重新加载后核对' }, { status: 409 });
function failure(e: unknown) {
  if (e instanceof SyntaxError || e instanceof z.ZodError)
    return Response.json(
      { error: '请检查语种、正文和审批来源' },
      { status: 400 },
    );
  if (e && typeof e === 'object') {
    if ('status' in e && e.status === 400)
      return Response.json({ error: '语言不可编辑' }, { status: 400 });
    if ('status' in e && (e.status === 401 || e.status === 403))
      return Response.json({ error: '无权访问' }, { status: e.status });
    if (
      'code' in e &&
      (e.code === 'P2034' || e.code === 'P2025' || e.code === 'P2002')
    )
      return conflict();
  }
  return Response.json(
    { error: '服务资料暂时不可用，请重试' },
    { status: 503 },
  );
}
async function snapshot(
  db: Prisma.TransactionClient,
  locale: string,
  slug: (typeof editableTopics)[number],
) {
  const languages = await serviceLanguages(db);
  const target = languages.find(l => l.code === locale);
  if (!target && !isLocale(locale))
    throw Object.assign(Error('LANGUAGE'), { status: 400 });
  const records = await db.serviceRelease.findMany({ where: { scope, slug } });
  const { policies } = servicePublication(
    [],
    undefined,
    records,
    scope,
    languages,
  );
  const from = target?.source;
  const base = isLocale(locale)
    ? undefined
    : sourceBinding(
        records,
        scope,
        from,
        slug,
        from ? policies[from]?.[slug] : undefined,
      );
  const row = records.find(r => r.locale === locale);
  return { languages, base, row, published: policies[locale]?.[slug] ?? [] };
}
export async function GET(request: Request) {
  try {
    await requireAdmin();
    const { locale, slug } = key.parse(
      Object.fromEntries(new URL(request.url).searchParams),
    );
    const { languages, base, row, published } = await snapshot(
      prisma,
      locale,
      slug,
    );
    const work = base
      ? await prisma.translationWork.findMany({
          where: {
            locale,
            resource: `policy:${scope}:${slug}`,
            state: { not: 'rejected' },
          },
        })
      : [];
    const candidate = base?.lines.map(
      (line, i) =>
        work.find(
          w =>
            w.field === String(i) &&
            w.sourceVersion === hash([base.from, base.revision, line]),
        )?.draft ?? '',
    );
    return Response.json(
      {
        scope,
        languages: languages.map(l => l.code).filter(c => !isLocale(c)),
        binding: base ? `${base.from}:${base.revision}` : undefined,
        original: base?.lines,
        candidate:
          candidate && isAgreement(slug)
            ? releaseDraft(slug, candidate)
            : candidate,
        outdated:
          !isLocale(locale) &&
          (!base ||
            row?.draftFrom !== base.from ||
            row.draftRevision !== base.revision),
        revision: row?.revision ?? 0,
        paragraphs:
          row && isAgreement(slug)
            ? releaseDraft(slug, row.draft)
            : (row?.draft ?? published),
        published,
        source: row?.source,
        publishedVersion: row?.publishedVersion,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (e) {
    return failure(e);
  }
}
// Preview converted markup without persisting a file or a draft.
export async function POST(request: Request) {
  try {
    await requireAdmin();
    const { html } = z
      .object({ html: z.string().min(1).max(maxAgreementBytes) })
      .strict()
      .parse(await request.json());
    const body = cleanAgreement('<article>' + html + '</article>');
    if (!body || Buffer.byteLength(body) > maxAgreementBytes)
      return Response.json(
        { error: '文档为空或转换后超过 3 MB' },
        { status: 400 },
      );
    return Response.json(
      { body },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (e) {
    return failure(e);
  }
}
async function handlePUT(request: Request) {
  try {
    const { user } = await requireAdmin();
    const command = commands.parse(await request.json());
    return await prisma.$transaction(
      async db => {
        if (command.action === 'verify') {
          const { id, updatedAt, source } = command;
          const contact = await db.footerContact.findUnique({ where: { id } });
          if (!contact || contact.updatedAt.toISOString() !== updatedAt)
            return conflict();
          if (!contact.isActive || !usable(contact))
            return Response.json({ error: '联系资料不可用' }, { status: 400 });
          const ref = { scope, locale: 'und', slug: `contact:${id}` };
          const where = { scope_locale_slug: ref };
          const prior = await db.serviceRelease.findUnique({ where });
          const revision = (prior?.revision ?? 0) + 1;
          const data = {
            revision,
            publishedVersion: revision,
            source,
            approved: [updatedAt],
          };
          if (prior)
            await db.serviceRelease.update({
              where: { ...where, revision: prior.revision },
              data,
            });
          else await db.serviceRelease.create({ data: { ...ref, ...data } });
          await audit(db, user.id, 'service.verify', contact.id, revision);
          return Response.json({ revision });
        }
        const { slug, locale, revision, action } = command;
        const ref = { scope, locale, slug };
        const dynamic = !isLocale(locale);
        const base = dynamic
          ? (await snapshot(db, locale, slug)).base
          : undefined;
        const where = { scope_locale_slug: ref, revision };
        if (action === 'save') {
          if (
            isAgreement(slug) &&
            Buffer.byteLength(command.paragraphs.join('')) > maxAgreementBytes
          )
            return Response.json(
              { error: '协议正文超过 3 MB，请压缩图片或缩短正文' },
              { status: 400 },
            );
          const draft = releaseDraft(slug, command.paragraphs);
          if (!completeRelease(slug, draft))
            return Response.json(
              { error: '请检查正文是否完整或超出长度限制' },
              { status: 400 },
            );
          if (
            dynamic &&
            (!base || command.binding !== `${base.from}:${base.revision}`)
          )
            return conflict();
          if (base && !intact(base.lines, draft))
            return Response.json(
              { error: '请保留原文结构、数字和链接' },
              { status: 400 },
            );
          const saved = {
            draft,
            draftFrom: base?.from,
            draftRevision: base?.revision,
          };
          if (!revision)
            await db.serviceRelease.create({ data: { ...ref, ...saved } });
          else
            await db.serviceRelease.update({
              where,
              data: { ...saved, revision: { increment: 1 } },
            });
        } else if (action === 'approve') {
          // Only approve the stored draft the operator reviewed, never request-provided paragraphs.
          const current = await db.serviceRelease.findUnique({ where });
          const approved = current && releaseDraft(slug, current.draft);
          if (
            !approved ||
            !completeRelease(slug, approved) ||
            (dynamic &&
              (!base ||
                current.draftFrom !== base.from ||
                current.draftRevision !== base.revision ||
                !intact(base.lines, approved)))
          )
            return conflict();
          await db.serviceRelease.update({
            where,
            data: {
              approved,
              approvedFrom: base?.from,
              approvedRevision: base?.revision,
              source: command.source,
              publishedVersion: revision,
              revision: { increment: 1 },
            },
          });
        } else {
          const data = {
            approved: [],
            source: '',
            publishedVersion: 0,
            approvedFrom: null,
            approvedRevision: null,
            draftFrom: null,
            draftRevision: null,
          };
          if (!revision)
            await db.serviceRelease.create({ data: { ...ref, ...data } });
          else
            await db.serviceRelease.update({
              where,
              data: { ...data, revision: { increment: 1 } },
            });
        }
        await audit(
          db,
          user.id,
          `service.${action}`,
          `${locale}:${slug}`,
          revision + 1,
        );
        return Response.json({ revision: revision + 1 });
      },
      { isolationLevel: 'Serializable' },
    );
  } catch (e) {
    return failure(e);
  }
}
export const PUT = tracked(handlePUT, 'services');
