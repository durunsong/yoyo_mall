'use client';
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
      className="underline"
      onClick={() => {
        try {
          if (shoppingAllowed()) sessionStorage.setItem('shopping-offer', code);
        } catch {
          /* Analytics cannot prevent navigation. */
        }
      }}
    >
      {name}
    </a>
  );
}
