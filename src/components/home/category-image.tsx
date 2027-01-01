'use client';

import { useState } from 'react';
import { Package } from 'lucide-react';
import { StorefrontImage } from '@/components/ui/storefront-image';

export function CategoryImage({
  src,
  small = false,
}: {
  src?: string | null;
  small?: boolean;
}) {
  const [broken, setBroken] = useState<string>();
  return (
    <span
      className={`bg-muted text-primary relative grid shrink-0 place-items-center overflow-hidden ${small ? 'size-[54px] rounded-full max-[355px]:size-11 sm:size-20' : 'aspect-[1.11] w-full rounded-xl lg:aspect-square'}`}
    >
      {src && src !== broken ? (
        <StorefrontImage
          src={src}
          alt=""
          sizes={
            small
              ? '80px'
              : '(min-width: 1024px) 200px, (min-width: 640px) 20vw, 33vw'
          }
          className="object-cover motion-safe:transition-transform motion-safe:group-hover:scale-[1.03]"
          onError={() => setBroken(src)}
          ref={node => {
            if (node?.complete && !node.naturalWidth) setBroken(src);
          }}
        />
      ) : (
        <Package aria-hidden className="size-1/3 stroke-[1.4]" />
      )}
    </span>
  );
}
