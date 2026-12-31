'use client';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/hooks/use-i18n';

type Config = {
  rules: { scope: string; mode: string; revision: number }[];
  canManage: boolean;
  providers: string[];
  isolated: boolean;
};
export function Services({ locale }: { locale: string }) {
  const zh = useI18n().locale === 'zh-CN';
  const [config, setConfig] = useState<Config>();
  const [busy, setBusy] = useState(false),
    [result, setResult] = useState('');
  const [scope, setScope] = useState('catalog'),
    [choice, setChoice] = useState<string>();
  const current = config?.rules.find(r => r.scope === scope);
  const strategy = choice ?? current?.mode ?? 'manual';
  async function load(action?: 'trial' | 'save') {
    setBusy(true);
    setResult('');
    try {
      const body =
        action === 'save'
          ? { action, scope, mode: strategy, revision: current?.revision ?? 0 }
          : { action, scope };
      const r = await fetch(
        '/api/admin/translations/services?locale=' + locale,
        action
          ? {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(body),
            }
          : { cache: 'no-store' },
      );
      const data = await r.json();
      if (!r.ok) {
        setResult(
          (zh
            ? '请核对配置、授权和服务回执：'
            : 'Check settings, authorization and receipt: ') + data.error,
        );
        return;
      }
      if (action === 'trial')
        setResult(
          `${data.provider} · ${data.units} ${zh ? '用量单位' : 'units'} · ${data.text}`,
        );
      else {
        setConfig(data);
        setChoice(undefined);
        if (action) setResult(zh ? '策略已保存' : 'Strategy saved');
      }
    } catch {
      setResult(
        zh
          ? '请求失败，请先检查回执。'
          : 'Request failed. Check the receipt first.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <details
      className="rounded-lg border p-3 text-sm"
      onToggle={e => {
        if (e.currentTarget.open && !config && !busy) void load();
      }}
    >
      <summary className="cursor-pointer font-semibold">
        {zh ? '翻译设置' : 'Translation services'} · {locale}
      </summary>
      {config && (
        <div className="space-y-3 pt-3">
          <p>
            {config.isolated
              ? zh
                ? '隔离测试替身，无外发'
                : 'Isolated simulator, no external calls'
              : config.providers.length
                ? zh
                  ? '已授权服务，试译将外发合成样本并可能计费'
                  : 'Authorized services. Trials send synthetic data and may incur charges.'
                : zh
                  ? '未授权外发，仅手工翻译'
                  : 'No external authorization. Manual only.'}
          </p>
          <p>
            {zh ? '可用服务' : 'Available services'}:{' '}
            {config.providers.join(', ') || '—'} ·{' '}
            {zh
              ? '均衡策略仅对营销及商品长文案精翻，每项只调用一次。'
              : 'Balanced refines marketing and product copy; one route per field.'}
          </p>
          <div className="flex flex-wrap items-end gap-2">
            <label>
              {zh ? '服务模块' : 'Service module'}
              <select
                className="block rounded border p-2"
                value={scope}
                disabled={busy}
                onChange={e => {
                  setScope(e.target.value);
                  setChoice(undefined);
                  setResult('');
                }}
              >
                <option value="catalog">{zh ? '商品目录' : 'Catalog'}</option>
                <option value="marketing">
                  {zh ? '营销内容' : 'Marketing'}
                </option>
              </select>
            </label>
            <label>
              {zh ? '翻译策略' : 'Translation strategy'}
              <select
                className="block rounded border p-2"
                value={strategy}
                disabled={busy || !config.canManage}
                onChange={e => setChoice(e.target.value)}
              >
                <option value="manual">
                  {zh ? '关闭外发 / 手工' : 'Off / manual'}
                </option>
                <option value="economy">
                  {zh ? '经济 · 快速翻译' : 'Economy · fast'}
                </option>
                <option value="balanced">{zh ? '均衡' : 'Balanced'}</option>
                <option value="refine">
                  {zh ? 'AI 精翻' : 'AI refinement'}
                </option>
              </select>
            </label>
            <Button
              disabled={busy || !config.canManage}
              onClick={() => load('save')}
            >
              {zh ? '保存策略' : 'Save strategy'}
            </Button>
            <Button
              variant="outline"
              disabled={
                busy ||
                !config.canManage ||
                strategy === 'manual' ||
                strategy !== current?.mode
              }
              onClick={() => load('trial')}
            >
              {zh ? '试译合成样本' : 'Translate synthetic sample'}
            </Button>
          </div>
        </div>
      )}
      <p role="status" className="break-words">
        {result}
      </p>
      <Button variant="ghost" disabled={busy} onClick={() => load()}>
        {zh ? '重载设置' : 'Reload services'}
      </Button>
    </details>
  );
}
