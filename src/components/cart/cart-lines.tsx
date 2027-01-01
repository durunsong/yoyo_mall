'use client';

import { toast } from 'sonner';
import { useShoppingRemoval } from '@/components/ui/removal-selection';
import { removeCartLines } from '@/lib/cart/sync';
import Image from 'next/image';
import Link from 'next/link';
import { Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { useCartLine, useCartStatus } from '@/components/cart/cart-sync';
import { Button } from '@/components/ui/button';
import { useStaticTranslations } from '@/hooks/use-i18n';
import { formatCurrency } from '@/lib/currency';
import { catalogPath } from '@/lib/i18n/locale';
import type { CartItem } from '@/types';

export function CartLines({ items, format, onNavigate, preview }: {
  items: CartItem[];
  format?: string;
  preview?: boolean;
  onNavigate?: () => void;
}) {
  const changeLine = useCartLine();
  const { t, locale } = useStaticTranslations('cart');

  const { t: common } = useStaticTranslations('common');
  const status = useCartStatus();
  const selection = useShoppingRemoval(items.map(item => item.id), {
    disabled: status !== 'ready',
    scope: JSON.stringify(items.map(item => item.quantity)),
    remove: async ids => {
      const selected = new Set(ids);
      await removeCartLines(items.filter(item => selected.has(item.id)));
      toast.success(common('removedSelection', { count: ids.length }));
    },
  });

  return <>
    {!preview && selection.bar}
    <ul className="divide-y">
      {items.map(item => {
        const path = catalogPath(locale, 'products', { id: item.productId });
        const href = item.variantId ? `${path}?variant=${encodeURIComponent(item.variantId)}` : path;
        return (
          <li key={item.id} className="relative flex min-h-30 flex-col justify-between gap-2 py-4 pl-24">
            <Link href={href} onClick={onNavigate} className="group pr-9 text-sm font-semibold [overflow-wrap:anywhere] hover:text-primary">
              <span className="absolute top-4 left-0 grid h-22 w-21 place-items-center overflow-hidden rounded-xl bg-muted">
                {item.image ? (
                  <Image src={item.image} alt="" fill sizes="84px" className="object-cover" />
                ) : <ShoppingBag aria-hidden className="size-5 text-muted-foreground" />}
              </span>
              {item.name}
            </Link>
            {!preview && (
              <label className="absolute top-5 left-1 grid size-8 cursor-pointer place-items-center rounded-lg bg-background/95 shadow-sm">
                {selection.box(item.id, item.name)}
              </label>
            )}
            <Button
              variant="ghost"
              size="icon"
              className="absolute top-2 -right-2 size-9 text-muted-foreground hover:text-destructive"
              aria-label={t('removeNamed', { name: item.name })}
              onClick={() => changeLine(item.id, 0)}
            >
              <Trash2 className="size-4" />
            </Button>
            {!!item.attributes?.length && (
              <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
                {item.attributes.map(attr => `${attr.name}: ${attr.value}`).join(', ')}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm tabular-nums">
              <div className="flex items-center rounded-xl border">
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8 rounded-l-xl"
                  aria-label={t('decrease')}
                  disabled={item.quantity <= 1}
                  onClick={() => changeLine(item.id, item.quantity - 1)}
                >
                  <Minus className="size-3.5" />
                </Button>
                <span className="min-w-6 text-center">{item.quantity}</span>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8 rounded-r-xl"
                  aria-label={t('increase')}
                  onClick={() => changeLine(item.id, item.quantity + 1)}
                >
                  <Plus className="size-3.5" />
                </Button>
              </div>
              <span className="ml-auto font-semibold [overflow-wrap:anywhere]">
                {item.currency ? formatCurrency(item.price * item.quantity, item.currency, {}, format) : t('guest.unavailable')}
              </span>
            </div>
          </li>
        );
      })}
    </ul>
  </>;
}
