import type { ReactNode } from 'react';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight } from 'lucide-react';

export function LedgerRow({
  orderId,
  orderNumber,
  kind,
  amount,
  newTab,
  children,
}: {
  orderId: string;
  orderNumber: string;
  kind: string;
  amount?: string;
  newTab?: boolean;
  children?: ReactNode;
}) {
  const Arrow = newTab ? ArrowUpRight : ArrowRight;
  return (
    <li>
      <Link
        href={`/admin/orders/${orderId}`}
        target={newTab ? '_blank' : undefined}
        rel={newTab ? 'noreferrer' : undefined}
        prefetch={false}
        className="record-link group text-sm sm:px-4"
      >
        <span className="min-w-0 flex-1 space-y-1">
          <span className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="text-muted-foreground text-xs">{kind}</span>
            <span className="font-medium tabular-nums group-hover:underline group-hover:underline-offset-4">
              {orderNumber}
            </span>
            {amount && (
              <span className="ms-auto font-medium tabular-nums">{amount}</span>
            )}
          </span>
          {children && (
            <span className="text-muted-foreground block text-xs leading-5">
              {children}
            </span>
          )}
        </span>
        <Arrow
          aria-hidden="true"
          className="text-muted-foreground group-hover:text-foreground size-4 shrink-0"
        />
      </Link>
    </li>
  );
}
