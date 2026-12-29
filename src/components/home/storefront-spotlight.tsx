'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, Asterisk, ShoppingBag } from 'lucide-react';
import { useStaticTranslations } from '@/hooks/use-i18n';
import { formatCurrency } from '@/lib/currency';
import type { HomepageProduct } from '@/types/product';

interface SpotlightProps {
  products: HomepageProduct[];
  hero?: { title?: string; image?: string; href?: string };
}

export function StorefrontSpotlight({ products, hero }: SpotlightProps) {
  const { t } = useStaticTranslations('home');
  const [selected, setSelected] = useState(0);
  const [broken, setBroken] = useState<string>();
  const index = !hero && products[selected] ? selected : 0;
  const canSwitch = !hero && products.length > 1;
  const product = products[index];
  const title = hero?.title || product?.name || t('browse');
  const image = hero?.image ?? product?.image ?? product?.images?.[0]?.url;
  const href =
    hero?.href ?? (!hero && product ? `/products/${product.id}` : '/products');
  const buttonClass =
    'grid size-10 place-items-center rounded-full border border-white/35 transition-colors hover:bg-white/15 active:bg-white/25';

  return (
    <section className="isolate grid overflow-hidden rounded-3xl bg-[#103b34] text-white md:grid-cols-[46%_54%]">
      <div className="relative grid min-h-44 place-items-center overflow-hidden bg-[#e8eeea] text-emerald-950 md:order-last md:min-h-[clamp(20rem,32vw,30rem)]">
        {image && image !== broken ? (
          <img
            key={image}
            src={image}
            alt={title}
            fetchPriority="high"
            ref={node => {
              // A failed SSR request may finish before React attaches onError.
              if (node?.complete && !node.naturalWidth) setBroken(image);
            }}
            onError={() => setBroken(image)}
            className={`motion-safe:animate-in motion-safe:fade-in relative aspect-[16/10] w-full motion-safe:duration-500 md:absolute md:inset-0 md:h-full ${hero ? 'object-contain' : 'object-cover'}`}
          />
        ) : (
          <div
            role="img"
            aria-label={title}
            className="flex flex-col items-center gap-4 text-sm"
          >
            <ShoppingBag className="size-16 stroke-1" aria-hidden />
            {image && t('imageUnavailable')}
          </div>
        )}
      </div>
      <div
        className={`relative flex min-w-0 flex-col overflow-hidden p-6 sm:p-9 md:p-6 lg:p-[clamp(1.5rem,3.5vw,4rem)] ${canSwitch ? 'min-h-[18.25rem] md:min-h-0' : ''}`}
      >
        <div
          aria-hidden
          className="pointer-events-none absolute -right-36 -bottom-60 -z-10 size-[26rem] rounded-full border border-white/10 shadow-[0_0_0_30px_#ffffff06,0_0_0_60px_#ffffff05,0_0_0_90px_#ffffff04]"
        />
        <div className="flex items-center gap-2 text-xs font-semibold tracking-[0.14em] text-[#d5fc94] uppercase">
          <Asterisk aria-hidden className="size-6 stroke-[2.5]" />
          Yobuy <span className="h-px w-7 bg-current opacity-60" />{' '}
          {t('spotlight')}
        </div>
        <div
          aria-live="polite"
          aria-atomic="true"
          className="my-auto pt-5 pb-6 lg:py-8"
        >
          <h1
            className={`font-semibold tracking-tight text-balance [overflow-wrap:anywhere] ${title.length > 32 ? 'text-2xl leading-tight lg:text-4xl' : 'text-3xl leading-[1.12] md:text-[clamp(2rem,3.8vw,4rem)]'}`}
          >
            {title}
          </h1>
          {!product && <p className="mt-4 text-white/80">{t('empty')}</p>}
          {!hero && product?.shortDesc && (
            <p className="mt-3 line-clamp-2 text-sm leading-relaxed [overflow-wrap:anywhere] text-white/80 lg:text-base">
              {product.shortDesc}
            </p>
          )}
          <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-3 lg:gap-x-5">
            <Link
              href={href}
              className="group inline-flex min-h-12 items-center gap-3 rounded-full bg-[#d5fc94] px-5 py-3 text-sm font-semibold text-emerald-950 transition-colors hover:bg-white lg:gap-5 lg:px-6"
            >
              {t('explore')}
              <ArrowRight
                aria-hidden
                className="size-4 transition-transform group-hover:translate-x-1"
              />
            </Link>
            {!hero && product && (
              <strong className="text-xl font-medium [overflow-wrap:anywhere] tabular-nums">
                {formatCurrency(product.price, product.currency)}
              </strong>
            )}
          </div>
        </div>
        {canSwitch && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label={t('previousProduct')}
              className={buttonClass}
              onClick={() =>
                setSelected((index + products.length - 1) % products.length)
              }
            >
              <ArrowLeft className="size-4" />
            </button>
            <button
              type="button"
              aria-label={t('nextProduct')}
              className={buttonClass}
              onClick={() => setSelected((index + 1) % products.length)}
            >
              <ArrowRight className="size-4" />
            </button>
            <div
              aria-hidden
              className="ml-3 flex flex-1 items-center gap-3 text-xs font-medium tabular-nums"
            >
              {String(index + 1).padStart(2, '0')}
              <span className="h-px max-w-28 flex-1 bg-white/25">
                <span
                  className="block h-full bg-[#d5fc94] transition-[width]"
                  style={{ width: `${(100 * (index + 1)) / products.length}%` }}
                />
              </span>
              <span className="text-white/70">
                {String(products.length).padStart(2, '0')}
              </span>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
