'use client';

import { ArrowUp } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';

export function AdminBackToTop({ label }: { label: string }) {
  const [progress, setProgress] = useState<number | null>(null);

  useEffect(() => {
    function update() {
      const top = window.scrollY;
      const range = document.documentElement.scrollHeight - window.innerHeight;
      setProgress(
        top > 300 && range > 0
          ? Math.min(100, Math.round((top / range) * 100))
          : null,
      );
    }

    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    // Lists and editors can change height without a window resize.
    const observer =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
    observer?.observe(document.body);
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
      observer?.disconnect();
    };
  }, []);

  if (progress === null) return null;
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label={label}
      className="group bg-card fixed right-[calc(4rem+env(safe-area-inset-right))] bottom-[calc(min(10rem,25dvh)+env(safe-area-inset-bottom))] z-30 size-12 rounded-full text-emerald-800 shadow-[0_4px_16px_rgba(15,23,42,0.14)] transition hover:bg-emerald-50 hover:text-emerald-900 focus-visible:ring-emerald-600 motion-safe:hover:-translate-y-0.5 motion-safe:active:scale-95 dark:text-emerald-300 dark:hover:bg-emerald-950 print:hidden"
      onClick={event => {
        event.currentTarget.closest('main')?.focus({ preventScroll: true });
        const reduced = window.matchMedia?.(
          '(prefers-reduced-motion: reduce)',
        ).matches;
        window.scrollTo({ top: 0, behavior: reduced ? 'instant' : 'smooth' });
      }}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 48 48"
        fill="none"
        strokeWidth="3"
        className="absolute inset-0 size-full -rotate-90"
      >
        <circle
          cx="24"
          cy="24"
          r="22"
          className="stroke-emerald-900/10 dark:stroke-emerald-100/20"
        />
        <circle
          cx="24"
          cy="24"
          r="22"
          pathLength="100"
          strokeDasharray="100"
          strokeDashoffset={100 - progress}
          strokeLinecap="round"
          className="stroke-emerald-600 dark:stroke-emerald-400"
        />
      </svg>
      <ArrowUp aria-hidden="true" className="size-[22px]" />
      <span
        aria-hidden="true"
        className="bg-foreground text-background pointer-events-none absolute right-full mr-2 rounded-md px-2.5 py-1.5 text-xs opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
      >
        {label}
      </span>
    </Button>
  );
}
