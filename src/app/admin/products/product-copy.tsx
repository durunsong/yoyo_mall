'use client';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';

type Copy = {
  revision: number;
  original: string;
  name: string;
  shortDesc: string;
  description: string;
};
export function ProductCopy({ id }: { id: string }) {
  const [copy, setCopy] = useState<Copy>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function load(save = false) {
    setBusy(true);
    try {
      const res = await fetch(
        '/api/admin/translations/product-copy?id=' + encodeURIComponent(id),
        save
          ? {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(copy),
            }
          : { cache: 'no-store' },
      );
      if (!res.ok) throw Error();
      setCopy(await res.json());
      setMessage(save ? '原文草稿已保存，线上内容未变。' : '');
    } catch {
      setMessage('未能读取或保存草稿，请核对线上原文和最新版本。');
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="space-y-2 rounded border p-3 text-sm">
      {copy ? (
        <>
          <p>在售文案草稿 · 仅保存下列三项，不改变线上内容或库存。</p>
          {(['name', 'shortDesc', 'description'] as const).map((key, i) => (
            <label className="block" key={key}>
              {['草稿名称', '草稿卖点', '草稿详情'][i]}
              <Textarea
                disabled={busy}
                value={copy[key]}
                onChange={e => {
                  setCopy({ ...copy, [key]: e.target.value });
                  setMessage('');
                }}
              />
            </label>
          ))}
          <Button type="button" disabled={busy} onClick={() => load(true)}>
            保存草稿
          </Button>
        </>
      ) : (
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() => load()}
        >
          编辑在售文案草稿
        </Button>
      )}
      <p role="status">{message}</p>
    </section>
  );
}
