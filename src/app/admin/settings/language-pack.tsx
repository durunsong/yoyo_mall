'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { validatePack } from '@/lib/i18n/language-pack';

type Snapshot = {
  versions: { id: string; createdAt: string }[];
  id?: string;
  live?: string;
  revision: number;
  fallback: string;
  report: ReturnType<typeof validatePack> | null;
};

export function LanguagePack({ code }: { code: string }) {
  const [data, setData] = useState<Snapshot>();
  const [template, setTemplate] =
    useState<Parameters<typeof validatePack>[0]>();
  const [draft, edit] = useState('');
  const [preview, check] = useState<ReturnType<typeof validatePack>>();
  async function prepare() {
    setBusy(true);
    try {
      const res = await fetch(path + '&template=1', { cache: 'no-store' });
      if (!res.ok) throw Error();
      const reference = await res.json();
      setTemplate(reference);
      edit(
        JSON.stringify(
          reference,
          (_, v) => (typeof v === 'string' ? '' : v),
          2,
        ),
      );
      check(undefined);
    } catch {
      setErrors(['无法读取基准键集，请重试。']);
    } finally {
      setBusy(false);
    }
  }
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const path = `/api/admin/settings/language-packs?locale=${encodeURIComponent(code)}`;
  async function load(
    action: 'read' | 'import' | 'publish',
    file?: File,
    id?: string,
  ) {
    setBusy(true);
    setErrors([]);
    try {
      if (file && file.size > 1024 * 1024) throw Error('文件超过 1 MB');
      const body = file
        ? { action, content: JSON.parse(await file.text()) }
        : action === 'publish'
          ? { action, id: data?.id, revision: data?.revision }
          : undefined;
      const response = await fetch(
        path + (id ? `&id=${encodeURIComponent(id)}` : ''),
        {
          method: body ? 'POST' : 'GET',
          cache: 'no-store',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        },
      );
      const result = await response.json();
      if (!response.ok) {
        setErrors(
          result.errors ?? [
            response.status === 409
              ? '版本已变化，请重新加载。'
              : '请先保存语言设置，检查文件格式和操作权限。',
          ],
        );
        return;
      }
      setData(result);
    } catch (error) {
      setErrors([
        error instanceof SyntaxError
          ? '文件不是有效的 JSON。'
          : file && file.size > 1024 * 1024
            ? '文件超过 1 MB。'
            : '请求失败，请重新加载。',
      ]);
    } finally {
      setBusy(false);
    }
  }
  const report = data?.report;
  return (
    <div className="grid min-w-0 gap-2 text-sm break-words">
      <Button
        className="justify-self-start"
        variant="outline"
        type="button"
        disabled={busy}
        onClick={() => load('read')}
      >
        管理语言包 {code}
      </Button>
      {data && (
        <>
          <p>当前版本：{data.live ?? '尚未发布'}</p>
          <a
            className="underline"
            href={path + '&template=1'}
            download={`${code}.json`}
          >
            下载英文模板
          </a>
          {!template ? (
            <Button
              type="button"
              variant="outline"
              className="justify-self-start"
              disabled={busy}
              onClick={prepare}
            >
              生成待补键集 {code}
            </Button>
          ) : (
            <>
              <label>
                候选语言包 {code}
                <textarea
                  rows={8}
                  className="block w-full rounded border p-2 font-mono"
                  value={draft}
                  onChange={e => {
                    edit(e.target.value);
                    check(undefined);
                  }}
                />
              </label>
              <Button
                type="button"
                disabled={busy}
                className="justify-self-start"
                onClick={() => {
                  try {
                    setErrors([]);
                    check(validatePack(template, JSON.parse(draft)));
                  } catch {
                    setErrors(['文件不是有效的 JSON。']);
                  }
                }}
              >
                校验并预览候选
              </Button>
              {preview && (
                <>
                  <p role="status">
                    候选覆盖 {preview.covered} / {preview.total} · 待修正{' '}
                    {preview.errors.length} · {preview.dictionaries.cart.empty}
                  </p>
                  <pre className="max-h-44 overflow-auto whitespace-pre-wrap">
                    {preview.errors.join('\n')}
                  </pre>
                  <Button
                    type="button"
                    className="justify-self-start"
                    disabled={busy || !!preview.errors.length}
                    onClick={() =>
                      load('import', new File([draft], code + '.json'))
                    }
                  >
                    保存候选版本
                  </Button>
                </>
              )}
            </>
          )}
          <label>
            导入语言包 {code}
            <input
              className="block w-full min-w-0"
              type="file"
              accept="application/json,.json"
              disabled={busy}
              onChange={e => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) void load('import', file);
              }}
            />
          </label>
          {!!data.versions.length && (
            <label>
              预览历史版本 {code}
              <select
                className="block max-w-full rounded border p-2"
                disabled={busy}
                value={data.id ?? ''}
                onChange={e => load('read', undefined, e.target.value)}
              >
                <option disabled value="">
                  选择版本
                </option>
                {data.versions.map(v => (
                  <option key={v.id} value={v.id}>
                    {v.createdAt} · {v.id}
                  </option>
                ))}
              </select>
            </label>
          )}
          {report && (
            <>
              <p role="status">
                覆盖 {report.covered} / {report.total} · 缺项{' '}
                {report.missing.length} · 回退 {data.fallback}
              </p>
              {!!report.missing.length && (
                <a
                  className="underline"
                  href={
                    'data:application/json;charset=utf-8,' +
                    encodeURIComponent(JSON.stringify(report.missing))
                  }
                  download={`${code}-missing.json`}
                >
                  导出缺项
                </a>
              )}
              <div className="rounded border p-3">
                <strong>预览 · {code}</strong>
                <p>{report.dictionaries.cart.empty}</p>
                <p>{report.dictionaries.checkout.result.login}</p>
                <details>
                  <summary>查看全部文案</summary>
                  <pre className="max-h-64 overflow-auto whitespace-pre-wrap">
                    {JSON.stringify(report.dictionaries, null, 2)}
                  </pre>
                </details>
              </div>
              <Button
                type="button"
                disabled={
                  busy ||
                  !!errors.length ||
                  data.live === data.id ||
                  !!report.errors.length
                }
                onClick={() => load('publish')}
              >
                发布所选版本 {code}
              </Button>
            </>
          )}
        </>
      )}
      {!!errors.length && (
        <div role="alert" className="text-destructive">
          <p>语言包未生效</p>
          {errors.map((message, index) => (
            <p key={index}>{message}</p>
          ))}
        </div>
      )}
    </div>
  );
}
