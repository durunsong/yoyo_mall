'use client';
import { ArrowRight } from 'lucide-react';
import { shoppingAllowed } from '@/lib/performance';
export function OfferLink({
  href,
  code,
  name,
}: {
  href: string;
  code: string;
  name: string;
}) {
  return (
    <a
      href={href}
      className="record-link text-sm font-medium"
      onClick={() => {
        try {
          if (shoppingAllowed()) sessionStorage.setItem('shopping-offer', code);
        } catch {
          /* Analytics cannot prevent navigation. */
        }
      }}
    >
      {name}
      <ArrowRight
        aria-hidden="true"
        className="text-muted-foreground size-4 shrink-0"
      />
    </a>
  );
}
