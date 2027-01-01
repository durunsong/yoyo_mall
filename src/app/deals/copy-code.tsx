'use client';

import { useState } from 'react';
import { useStaticTranslations } from '@/hooks/use-i18n';

export function CopyCode({ code }: { code: string }) {
  const { t } = useStaticTranslations('home');
  const [label, setLabel] = useState('copyCode');
  return (
    <button
      type="button"
      className="shrink-0 rounded-full bg-[#ad3f25] px-3.5 py-2.5 text-xs font-medium text-white hover:bg-[#8b311d]"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(code);
          setLabel('copied');
        } catch {
          setLabel('copyManually');
        }
      }}
    >
      <span aria-live="polite">{t(label)}</span>
    </button>
  );
}
