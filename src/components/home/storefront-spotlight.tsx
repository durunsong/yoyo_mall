'use client';
import { catalogPath } from '@/lib/i18n/locale';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { StorefrontImage } from '@/components/ui/storefront-image';
import { ArrowLeft, ArrowRight, ShoppingBag, Pause, Play } from 'lucide-react';
import { useStaticTranslations } from '@/hooks/use-i18n';
import { formatCatalogPrice } from '@/lib/currency';
import type { HomepageProduct } from '@/types/product';

interface SpotlightProps {
  products: HomepageProduct[];
  autoplaySeconds?: number;
  heroes?: {
    title?: string;
    image: string;
    href?: string;
    buttonText?: string;
  }[];
}

export function StorefrontSpotlight({
  products,
  heroes,
  autoplaySeconds = 0,
}: SpotlightProps) {
  const { t, locale } = useStaticTranslations('home');
  const [selected, setSelected] = useState(0);
  const [broken, setBroken] = useState<string>();
  const slideCount = heroes?.length || products.length;
  const index = selected < slideCount ? selected : 0;
  const hero = heroes?.[index];
  const canSwitch = slideCount > 1;
  const autoplay = !!hero && canSwitch && autoplaySeconds > 0;
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  useEffect(() => {
    if (!autoplay || paused || hovered) return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const timer = setInterval(() => {
      if (!document.hidden && !motion.matches)
        setSelected(i => (i + 1) % slideCount);
    }, autoplaySeconds * 1000);
    return () => clearInterval(timer);
  }, [autoplay, autoplaySeconds, paused, hovered, slideCount]);
  const product = products[hero ? 0 : index];
  const title = (hero ? hero.title : product?.name) || t('browse');
  const image = hero?.image ?? product?.image ?? product?.images?.[0]?.url;
  const href =
    hero?.href ?? catalogPath(locale, 'products', hero ? undefined : product);
  const buttonClass =
    'grid size-8 place-items-center rounded-full bg-black/55 transition-colors hover:bg-black/75 sm:size-10';

  return (
    <section
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={event => {
        if (autoplay && event.target.matches(':focus-visible')) setPaused(true);
      }}
      className="relative grid min-h-[196px] grid-cols-[52%_48%] overflow-hidden rounded-[17px] bg-[#073f35] text-white sm:min-h-[300px] lg:min-h-[354px]"
    >
      <div className="relative order-last grid min-w-0 place-items-center overflow-hidden bg-[#e8eeea] text-center text-emerald-950">
        {image && image !== broken ? (
          <StorefrontImage
            key={image}
            src={image}
            alt={title}
            fetchPriority="high"
            loading="eager"
            sizes="(min-width: 1280px) 584px, 48vw"
            ref={node => {
              // A failed SSR request may finish before React attaches onError.
              if (node?.complete && !node.naturalWidth) setBroken(image);
            }}
            onError={() => setBroken(image)}
            className={`motion-safe:animate-in motion-safe:fade-in motion-safe:duration-500 ${hero ? 'object-contain' : 'object-cover'}`}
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
      <div className="flex min-w-0 flex-col justify-center px-4 py-5 [overflow-wrap:anywhere] sm:p-[12%]">
        <div
          aria-live={autoplay && !paused ? 'off' : 'polite'}
          aria-atomic="true"
        >
          <h1 className="line-clamp-3 text-[22px] leading-tight font-semibold tracking-tight max-[355px]:text-lg sm:text-[34px] lg:text-[42px]">
            {title}
          </h1>
          {!hero && !product && (
            <p className="mt-2 text-xs text-white/80">{t('empty')}</p>
          )}
          {!hero && product?.shortDesc && (
            <p className="mt-2 line-clamp-2 text-xs text-white/85 sm:text-base">
              {product.shortDesc}
            </p>
          )}
          {!hero && product && (
            <p className="mt-1 text-xs text-white/90 tabular-nums sm:text-base">
              {formatCatalogPrice(product.price, product.currency, locale)}{' '}
              {product.originalPrice != null &&
                product.originalPrice > product.price && (
                  <del>
                    {formatCatalogPrice(
                      product.originalPrice,
                      product.currency,
                      locale,
                    )}
                  </del>
                )}
            </p>
          )}
          <Link
            href={href}
            className="group mt-3 inline-flex min-h-9 max-w-full items-center gap-2 rounded-full bg-[#d5fc94] px-3.5 py-2 text-[13px] font-semibold text-emerald-950 transition-colors hover:bg-white sm:mt-5 sm:px-5 sm:py-3 sm:text-base"
          >
            {hero?.buttonText || t('explore')}
            <ArrowRight
              aria-hidden
              className="size-4 shrink-0 motion-safe:transition-transform motion-safe:group-hover:translate-x-1"
            />
          </Link>
        </div>
        {canSwitch && (
          <div className="absolute right-2 bottom-2 z-10 flex items-center gap-1 sm:right-4 sm:bottom-4 sm:gap-2">
            {autoplay && (
              <button
                type="button"
                className={`${buttonClass} motion-reduce:hidden`}
                aria-label={t(paused ? 'playBanner' : 'pauseBanner')}
                onClick={() => setPaused(!paused)}
              >
                {paused ? (
                  <Play className="size-4" />
                ) : (
                  <Pause className="size-4" />
                )}
              </button>
            )}
            <button
              type="button"
              aria-label={t(hero ? 'previousBanner' : 'previousProduct')}
              className={buttonClass}
              onClick={() => setSelected((index + slideCount - 1) % slideCount)}
            >
              <ArrowLeft className="size-4" />
            </button>
            <button
              type="button"
              aria-label={t(hero ? 'nextBanner' : 'nextProduct')}
              className={buttonClass}
              onClick={() => setSelected((index + 1) % slideCount)}
            >
              <ArrowRight className="size-4" />
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
