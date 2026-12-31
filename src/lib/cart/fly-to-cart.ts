const FLY_DURATION_MS = 1000;
const FLY_EASING = 'cubic-bezier(0.33, 0.12, 0.2, 1)';
const FLYER_SIZE = 44;

function visibleTarget(toolbarId: string, headerId: string) {
  const toolbar = document.getElementById(toolbarId);
  if (toolbar && toolbar.getClientRects().length) return toolbar;
  return document.getElementById(headerId);
}

function cartTarget() {
  return visibleTarget('toolbar-cart-target', 'header-cart-target');
}

function wishlistTarget() {
  return visibleTarget('toolbar-wishlist-target', 'header-wishlist-target');
}

function pulseTarget(target: HTMLElement) {
  if (typeof target.animate !== 'function') return;
  target.animate(
    [
      { transform: 'scale(1)' },
      { transform: 'scale(1.14)' },
      { transform: 'scale(1)' },
    ],
    { duration: 240, easing: 'ease-out' },
  );
}

async function flyTo(
  from: Element,
  target: HTMLElement | null,
  imageUrl: string | undefined,
  datasetKey: 'flyToCart' | 'flyToWishlist',
) {
  if (typeof window === 'undefined' || !from) return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  if (!target) return;

  const start = from.getBoundingClientRect();
  const end = target.getBoundingClientRect();
  const flyer = document.createElement('div');
  flyer.dataset[datasetKey] = 'true';
  flyer.setAttribute('aria-hidden', 'true');
  flyer.style.cssText = [
    'position:fixed',
    `left:${start.left + start.width / 2 - FLYER_SIZE / 2}px`,
    `top:${start.top + start.height / 2 - FLYER_SIZE / 2}px`,
    `width:${FLYER_SIZE}px`,
    `height:${FLYER_SIZE}px`,
    'border-radius:999px',
    'overflow:hidden',
    'pointer-events:none',
    'z-index:80',
    'box-shadow:0 10px 24px rgba(16,40,36,.22)',
    imageUrl
      ? `background:#fff center/cover no-repeat url("${imageUrl.replace(/"/g, '')}")`
      : 'background:#e11d48',
  ].join(';');
  document.body.appendChild(flyer);

  const dx = end.left + end.width / 2 - (start.left + start.width / 2);
  const dy = end.top + end.height / 2 - (start.top + start.height / 2);
  const lift = Math.min(168, Math.max(88, Math.abs(dx) * 0.28));

  try {
    if (typeof flyer.animate === 'function') {
      await flyer.animate(
        [
          { transform: 'translate(0,0) scale(1)', opacity: 1, offset: 0 },
          {
            transform: `translate(${dx * 0.22}px, ${dy * 0.1 - lift * 0.82}px) scale(.94)`,
            opacity: 1,
            offset: 0.28,
          },
          {
            transform: `translate(${dx * 0.5}px, ${dy * 0.28 - lift}px) scale(.8)`,
            opacity: 1,
            offset: 0.52,
          },
          {
            transform: `translate(${dx * 0.78}px, ${dy * 0.7 - lift * 0.26}px) scale(.52)`,
            opacity: 0.9,
            offset: 0.78,
          },
          {
            transform: `translate(${dx}px, ${dy}px) scale(.22)`,
            opacity: 0.18,
            offset: 1,
          },
        ],
        { duration: FLY_DURATION_MS, easing: FLY_EASING },
      ).finished;
      pulseTarget(target);
    } else {
      await new Promise(resolve => setTimeout(resolve, FLY_DURATION_MS));
    }
  } finally {
    flyer.remove();
  }
}

export async function flyToCart(from: Element, imageUrl?: string) {
  await flyTo(from, cartTarget(), imageUrl, 'flyToCart');
}

export async function flyToWishlist(from: Element, imageUrl?: string) {
  await flyTo(from, wishlistTarget(), imageUrl, 'flyToWishlist');
}
