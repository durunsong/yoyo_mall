'use client';
import { usePageRead } from '@/components/admin/page-refresh';
import { LoadingRegion } from '@/components/ui/skeleton';
import {
  AudienceSkeleton,
  FormFields,
} from '@/components/admin/admin-skeleton';
import { useContext, useState, useEffect, type FormEvent } from 'react';
import { StorefrontContext } from '@/hooks/use-i18n';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import type { Filter } from '@/lib/server/audiences';
const endpoint = '/api/admin/audiences';
type Group = { id: string; name: string; revision: number; filter: Filter };
type Profile = {
  tags: string[];
  revision: number;
  locale: string | null;
  country: string | null;
};
type Options = {
  countries: string[];
  languages: string[];
  groups?: Group[];
  profile?: Profile | null;
};
function useText() {
  const { locale } = useContext(StorefrontContext);
  return (zh: string, en: string) => (locale === 'zh-CN' ? zh : en);
}
export function CustomerTags({
  userId,
  email,
}: {
  userId: string;
  email: string;
}) {
  const text = useText();
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          {text('分组标签', 'Audience tags')}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>{email}</DialogTitle>
        <DialogDescription>
          {text(
            '仅维护明确的营销偏好，不修改订阅或订单通知。',
            'Explicit marketing preferences only. Does not change consent or order notifications.',
          )}
        </DialogDescription>
        <AudienceEditor userId={userId} />
      </DialogContent>
    </Dialog>
  );
}
export function AudienceEditor({ userId }: { userId?: string }) {
  const text = useText();
  const [options, setOptions] = useState<Options>();
  const [group, choose] = useState<Group>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [preview, show] = useState<{
    members: number;
    total: number;
    emails: string[];
  }>();
  const [attempt, retry] = useState(0);
  const profile = options?.profile;
  const latest = options?.groups?.find(g => g.id === group?.id);
  const changed = group && group.revision !== latest?.revision;
  const track = usePageRead();
  useEffect(() => {
    const cancel = new AbortController();
    const read = fetch(
      endpoint + (userId ? '?userId=' + encodeURIComponent(userId) : ''),
      {
        signal: cancel.signal,
      },
    )
      .then(async r => {
        if (!r.ok) throw Error();
        const data = await r.json();
        if (!Array.isArray(data?.countries)) throw Error();
        if (!cancel.signal.aborted) {
          setMessage(value => (value === 'error' ? '' : value));
          setOptions({
            countries: data.countries,
            languages: data.languages ?? ['zh-CN', 'en-US'],
            groups: Array.isArray(data.groups) ? data.groups : [],
            profile: data.profile ?? null,
          });
        }
      })
      .catch(() => {
        if (!cancel.signal.aborted) setMessage('error');
      });
    track(read);
    return () => cancel.abort();
  }, [userId, attempt, track]);
  const clear = () => {
    show(undefined);
    setMessage('');
  };
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || changed) return;
    const form = new FormData(event.currentTarget);
    const read = (name: string) => String(form.get(name) ?? '').trim();
    const action = userId
      ? 'profile'
      : (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') ===
          'save'
        ? 'save'
        : 'preview';
    const country = read('country'),
      locale = read('locale'),
      tag = read('tag');
    const filter = {
      country: country || undefined,
      locale: locale || undefined,
      tag: tag || undefined,
    };
    const body = userId
      ? {
          action,
          userId,
          revision: profile?.revision ?? 0,
          traits: {
            country: country || null,
            locale: locale || null,
            tags: tag
              .split(/[,，]/)
              .map(t => t.trim())
              .filter(Boolean),
          },
        }
      : {
          action,
          filter,
          ...(action === 'save'
            ? {
                id: group?.id,
                revision: group?.revision ?? 0,
                name: read('name'),
              }
            : {}),
        };
    clear();
    setBusy(true);
    try {
      const r = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await r.json();
      if (!r.ok) {
        setMessage(r.status === 409 ? 'stale' : 'error');
        return;
      }
      if (action === 'preview') show(data);
      else {
        if (data.group) {
          setOptions(
            o =>
              o && {
                ...o,
                groups: [
                  data.group,
                  ...(o.groups ?? []).filter(g => g.id !== data.group.id),
                ],
              },
          );
          choose(data.group);
        } else setOptions(o => o && { ...o, profile: data.profile });
        setMessage('saved');
      }
    } catch {
      setMessage('error');
    } finally {
      setBusy(false);
    }
  }
  if (!options)
    return message ? (
      <Button
        type="button"
        onClick={() => {
          clear();
          retry(n => n + 1);
        }}
      >
        {text('重试', 'Retry')}
      </Button>
    ) : (
      <LoadingRegion>
        {userId ? (
          <FormFields
            count={3}
            className="grid max-w-4xl gap-3 sm:grid-cols-2"
          />
        ) : (
          <AudienceSkeleton />
        )}
      </LoadingRegion>
    );
  const country = profile?.country ?? group?.filter.country ?? '';
  return (
    <section className={userId ? '' : 'space-y-3 rounded-lg border p-4'}>
      {!userId && (
        <>
          <h2 className="text-lg font-semibold">
            {text('客户分组与订阅受众', 'Customer groups and consent')}
          </h2>
          <p>
            {text(
              '按会员标签和明确偏好筛选。只保存条件，不授予订阅许可；发送前重新核验。',
              'Only filters are saved. Membership does not grant consent. Subscription status is checked again before sending.',
            )}
          </p>
          <label>
            {text('已保存分组', 'Saved groups')}
            <select
              className="ml-2 rounded border p-2"
              disabled={busy}
              value={group?.id ?? ''}
              onChange={e => {
                choose(options.groups?.find(g => g.id === e.target.value));
                clear();
              }}
            >
              <option value="">{text('新建分组', 'New group')}</option>
              {options.groups?.map(g => (
                <option value={g.id} key={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </label>
        </>
      )}
      {changed && (
        <p role="alert">
          {text(
            '分组已变化，请核对后再保存。',
            'Group changed. Review before saving.',
          )}
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              choose(latest);
              clear();
            }}
          >
            {text('载入最新版', 'Load latest')}
          </Button>
        </p>
      )}
      <form
        key={`${userId ?? group?.id}:${profile?.revision ?? group?.revision}`}
        onSubmit={submit}
        onChange={clear}
      >
        <fieldset
          disabled={busy || changed}
          className="mt-3 grid max-w-4xl gap-3 sm:grid-cols-2 [&_select]:block [&_select]:w-full [&_select]:rounded [&_select]:border [&_select]:p-2"
        >
          {!userId && (
            <label>
              {text('分组名称', 'Group name')}
              <Input name="name" maxLength={80} defaultValue={group?.name} />
            </label>
          )}
          <label>
            {userId
              ? text('客户标签（逗号分隔）', 'Tags (comma separated)')
              : text('匹配标签', 'Match tag')}
            <Input
              name="tag"
              defaultValue={profile?.tags.join(', ') ?? group?.filter.tag}
            />
          </label>
          <label>
            {text('营销市场', 'Marketing market')}
            <select name="country" defaultValue={country}>
              <option value="">—</option>
              {country && !options.countries.includes(country) && (
                <option value={country}>
                  {country} · {text('停用', 'Disabled')}
                </option>
              )}
              {options.countries.map(c => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label>
            {text('营销语言', 'Marketing language')}
            <select
              name="locale"
              defaultValue={profile?.locale ?? group?.filter.locale ?? ''}
            >
              <option value="">—</option>
              {options.languages.map(l => (
                <option key={l}>{l}</option>
              ))}
            </select>
          </label>
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            {!userId && (
              <Button variant="outline" type="submit" value="preview">
                {text('预览受众', 'Preview audience')}
              </Button>
            )}
            <Button type="submit" value="save">
              {userId
                ? text('保存标签', 'Save tags')
                : text('保存分组', 'Save group')}
            </Button>
          </div>
        </fieldset>
      </form>
      <div role="status">
        {message === 'saved'
          ? text('已保存', 'Saved')
          : message === 'stale'
            ? text(
                '版本或市场已变更，请刷新。',
                'Version or market changed. Reload.',
              )
            : message
              ? text(
                  '请检查名称与条件，至少选择一项。',
                  'Check the name and include at least one filter.',
                )
              : null}
        {preview && (
          <>
            <p>
              {text('匹配会员', 'Members')}: {preview.members} ·{' '}
              {text('可触达', 'Reachable')}: {preview.total}
            </p>
            <details>
              <summary>
                {text(
                  '已验证地址（前 100 个）',
                  'Verified addresses (first 100)',
                )}
              </summary>
              <ul className="max-h-64 divide-y overflow-y-auto text-sm">
                {preview.emails.map(email => (
                  <li className="py-2 [overflow-wrap:anywhere]" key={email}>
                    {email}
                  </li>
                ))}
              </ul>
            </details>
          </>
        )}
      </div>
    </section>
  );
}
