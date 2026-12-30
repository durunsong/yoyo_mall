'use client';
import Link from 'next/link';
import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { StorefrontImage } from '@/components/ui/storefront-image';
import type { Feature } from '@/lib/home-feature';

const treatments = {
  'promo-banner': 'bg-emerald-950 text-emerald-50 sm:py-12',
  'brand-showcase': 'border-y border-current/15 sm:px-0',
  'content-cards': 'rounded-2xl bg-amber-50 text-stone-900',
};
export function HomeFeature({
  type,
  config,
}: {
  type: keyof typeof treatments;
  config: Feature;
}) {
  const { linkUrl, imageUrl, title, description, buttonText } = config;
  const [failed, setFailed] = useState<string>();
  return (
    <Link
      href={linkUrl}
      className={`group mt-8 flex flex-col items-center gap-5 px-5 py-6 focus-visible:outline-2 focus-visible:outline-offset-4 sm:flex-row sm:gap-10 sm:px-9 ${treatments[type]}`}
    >
      {imageUrl && failed !== imageUrl && (
        <div
          className={`relative aspect-[2/1] w-full shrink-0 sm:w-2/5 ${type === 'brand-showcase' ? 'sm:order-last' : ''}`}
        >
          <StorefrontImage
            src={imageUrl}
            alt=""
            sizes="(min-width: 640px) 40vw, 100vw"
            className={
              type === 'brand-showcase'
                ? 'object-contain'
                : 'rounded-lg object-cover'
            }
            ref={node => {
              if (node?.complete && !node.naturalWidth) setFailed(imageUrl);
            }}
            onError={() => setFailed(imageUrl)}
          />
        </div>
      )}
      <div className="w-full min-w-0 [overflow-wrap:anywhere]">
        <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          {title}
        </h2>
        {description && (
          <p className="mt-2 max-w-prose text-sm leading-relaxed opacity-85">
            {description}
          </p>
        )}
        <div className="mt-4 flex items-center gap-2 text-sm font-medium group-hover:underline">
          {buttonText}
          <ArrowRight aria-hidden className="size-4" />
        </div>
      </div>
    </Link>
  );
}
