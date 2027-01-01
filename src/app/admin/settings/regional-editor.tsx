import type { Region } from '@/lib/regional';
import { Input } from '@/components/ui/input';
export function RegionalEditor({
  value: r,
  languages,
  change,
}: {
  value?: Region;
  languages: string[];
  change: (value?: Region) => void;
}) {
  const fields = [
    ['postalDigits', '邮编位数（0 沿用旧规则）'],
    ['split', '可选连字符位置（0 禁用）'],
    ['callingCode', '国际区号（不含 +）'],
    ['domesticMin', '国内号码最短位数'],
    ['domesticMax', '国内号码最长位数'],
  ] as const;
  return (
    <fieldset className="grid max-w-4xl min-w-0 gap-3 sm:grid-cols-2">
      <label className="sm:col-span-2">
        <input
          type="checkbox"
          checked={!!r}
          disabled={!languages.length && !r}
          onChange={e =>
            change(
              e.target.checked
                ? {
                    language: languages[0],
                    format: languages[0],
                    postalDigits: 0,
                    split: 0,
                    callingCode: '',
                    domesticMin: 7,
                    domesticMax: 15,
                  }
                : undefined,
            )
          }
        />{' '}
        配置地区规则
      </label>
      {r && (
        <>
          <label>
            市场默认语言
            <select
              value={r.language}
              className="block w-full max-w-md rounded border p-2"
              onChange={e => change({ ...r, language: e.target.value })}
            >
              {[...new Set([...languages, r.language])].map(l => (
                <option key={l}>{l}</option>
              ))}
            </select>
          </label>
          <label>
            金额与日期格式
            <Input
              className="max-w-48"
              value={r.format}
              onChange={e => change({ ...r, format: e.target.value })}
            />
          </label>
          {fields.map(([k, label]) => (
            <label key={k}>
              {label}
              <Input
                className="max-w-40"
                inputMode="numeric"
                type={k === 'callingCode' ? 'text' : 'number'}
                value={r[k]}
                onChange={e =>
                  change({
                    ...r,
                    [k]:
                      k === 'callingCode'
                        ? e.target.value
                        : Number(e.target.value),
                  })
                }
              />
            </label>
          ))}
          <label>
            <input
              type="checkbox"
              checked={!!r.trunk}
              onChange={e => change({ ...r, trunk: e.target.checked })}
            />{' '}
            国际号码省略一位国内前缀
          </label>
        </>
      )}
    </fieldset>
  );
}
