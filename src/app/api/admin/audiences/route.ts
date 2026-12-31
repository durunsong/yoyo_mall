import { directory } from '@/lib/i18n/publication';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { requireAdmin } from '@/lib/authz';
import { prisma } from '@/lib/prisma';
import { audit } from '@/lib/server/admin-audit';
import { tracked } from '@/lib/server/audit-route';
import { audience, traits, groupFilter } from '@/lib/server/audiences';
const revision = z.number().int().nonnegative();
const command = z.discriminatedUnion('action', [
  z
    .object({
      action: z.literal('profile'),
      userId: z.string().min(1),
      revision,
      traits,
    })
    .strict(),
  z
    .object({
      action: z.literal('save'),
      name: z.string().trim().min(1).max(80),
      id: z.string().min(1).optional(),
      revision,
      filter: groupFilter,
    })
    .strict(),
  z.object({ action: z.literal('preview'), filter: groupFilter }).strict(),
]);
const reply = (body: unknown, status = 200) =>
  Response.json(body, {
    status,
    headers: { 'Cache-Control': 'private, no-store' },
  });
const reject = (status: number) =>
  reply({ error: status === 409 ? 'STALE' : 'UNAVAILABLE' }, status);
async function handle(request: Request) {
  try {
    const { user } = await requireAdmin();
    const languages = directory(
      (
        await prisma.systemSettings.findUnique({
          where: { id: 'global' },
          select: { languageDirectory: true },
        })
      )?.languageDirectory,
    ).available;
    if (request.method === 'GET') {
      const userId = new URL(request.url).searchParams.get('userId');
      const markets = await prisma.marketConfig.findMany({
        where: { salesEnabled: true },
        select: { countryCode: true },
        orderBy: { countryCode: 'asc' },
      });
      const countries = markets.map(m => m.countryCode);
      if (userId) {
        const member = await prisma.user.findFirst({
          where: { id: userId, role: 'CUSTOMER' },
          select: { marketing: true },
        });
        return member
          ? reply({ countries, languages, profile: member.marketing })
          : reject(404);
      }
      return reply({
        countries,
        languages,
        groups: await prisma.audienceGroup.findMany({
          orderBy: { name: 'asc' },
        }),
      });
    }
    const parsed = command.safeParse(await request.json());
    if (!parsed.success) return reject(400);
    const c = parsed.data;
    const language = c.action === 'profile' ? c.traits.locale : c.filter.locale;
    if (language && !languages.includes(language)) return reject(409);
    return await prisma.$transaction(
      async db => {
        const country =
          c.action === 'profile' ? c.traits.country : c.filter.country;
        if (
          country &&
          !(await db.marketConfig.count({
            where: { countryCode: country, salesEnabled: true },
          }))
        )
          return reject(409);
        if (c.action === 'profile') {
          if (
            !(await db.user.count({
              where: { id: c.userId, role: 'CUSTOMER' },
            }))
          )
            return reject(404);
          const saved =
            c.revision === 0
              ? await db.marketingProfile.create({
                  data: { userId: c.userId, ...c.traits },
                })
              : await db.marketingProfile.update({
                  where: { userId: c.userId, revision: c.revision },
                  data: { ...c.traits, revision: { increment: 1 } },
                });
          await audit(
            db,
            user.id,
            'audience-profile',
            c.userId,
            saved.revision,
          );
          return reply({ profile: saved });
        }
        if (c.action === 'save') {
          if (!!c.id !== c.revision > 0) return reject(409);
          const data = { name: c.name, filter: c.filter };
          const group = c.id
            ? await db.audienceGroup.update({
                where: { id: c.id, revision: c.revision },
                data: { ...data, revision: { increment: 1 } },
              })
            : await db.audienceGroup.create({ data });
          await audit(db, user.id, 'audience-save', group.id, group.revision);
          return reply({ group });
        }
        const result = await audience(db, c.filter);
        await audit(
          db,
          user.id,
          'audience-preview',
          'selection',
          `${result.members}/${result.recipients.length}`,
        );
        return reply({
          members: result.members,
          total: result.recipients.length,
          emails: result.recipients.slice(0, 100).map(p => p.email),
        });
      },
      { isolationLevel: 'Serializable' },
    );
  } catch (e) {
    if (e instanceof SyntaxError) return reject(400);
    if (
      e instanceof Error &&
      'status' in e &&
      (e.status === 403 || e.status === 401)
    )
      return reject(e.status);
    if (
      e instanceof Prisma.PrismaClientKnownRequestError &&
      ['P2034', 'P2002', 'P2025'].includes(e.code)
    )
      return reject(409);
    return reject(503);
  }
}
export const GET = handle;
export const POST = tracked(handle);
