import type { Region } from '@/lib/regional';
import { Input } from '@/components/ui/input';
export function RegionalEditor({
  value: r,
  languages,
  change,
  t,
}: {
  value?: Region;
  languages: string[];
  change: (value?: Region) => void;
  t: (zh: string, en: string) => string;
}) {
  const fields = [
    [
      'postalDigits',
      '邮编位数（0 沿用旧规则）',
      'Postal digits (0 for legacy)',
    ],
    [
      'split',
      '可选连字符位置（0 禁用）',
      'Optional hyphen after (0 to disable)',
    ],
    ['callingCode', '国际区号（不含 +）', 'Calling code without +'],
    ['domesticMin', '国内号码最短位数', 'Minimum national digits'],
    ['domesticMax', '国内号码最长位数', 'Maximum national digits'],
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
        {t('配置地区规则', 'Configure regional rules')}
      </label>
      {r && (
        <>
          <label>
            {t('市场默认语言', 'Default market language')}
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
            {t('金额与日期格式', 'Money and date format')}
            <Input
              className="max-w-48"
              value={r.format}
              onChange={e => change({ ...r, format: e.target.value })}
            />
          </label>
          {fields.map(([k, zh, en]) => (
            <label key={k}>
              {t(zh, en)}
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
            {t(
              '国际号码省略一位国内前缀',
              'Omit one trunk digit internationally',
            )}
          </label>
        </>
      )}
    </fieldset>
  );
}
