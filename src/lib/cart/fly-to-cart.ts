function cartTarget() {
  const toolbar = document.getElementById('toolbar-cart-target');
  if (toolbar && toolbar.getClientRects().length) return toolbar;
  return document.getElementById('header-cart-target');
}

export async function flyToCart(from: Element, imageUrl?: string) {
  if (typeof window === 'undefined' || !from) return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const target = cartTarget();
  if (!target) return;

  const start = from.getBoundingClientRect();
  const end = target.getBoundingClientRect();
  const flyer = document.createElement('div');
  flyer.dataset.flyToCart = 'true';
  flyer.setAttribute('aria-hidden', 'true');
  flyer.style.cssText = [
    'position:fixed',
    `left:${start.left}px`,
    `top:${start.top}px`,
    'width:40px',
    'height:40px',
    'border-radius:999px',
    'overflow:hidden',
    'pointer-events:none',
    'z-index:80',
    'box-shadow:0 8px 20px rgba(16,40,36,.18)',
    imageUrl
      ? `background:#fff center/cover no-repeat url("${imageUrl.replace(/"/g, '')}")`
      : 'background:#e11d48',
  ].join(';');
  document.body.appendChild(flyer);

  const dx = end.left + end.width / 2 - (start.left + 20);
  const dy = end.top + end.height / 2 - (start.top + 20);
  const lift = Math.min(140, Math.max(72, Math.abs(dx) * 0.25));

  try {
    if (typeof flyer.animate === 'function') {
      await flyer.animate(
        [
          { transform: 'translate(0,0) scale(1)', opacity: 1 },
          {
            transform: `translate(${dx * 0.45}px, ${dy * 0.35 - lift}px) scale(.72)`,
            opacity: 0.95,
          },
          { transform: `translate(${dx}px, ${dy}px) scale(.2)`, opacity: 0.15 },
        ],
        { duration: 800, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
      ).finished;
    } else {
      await new Promise(resolve => setTimeout(resolve, 800));
    }
  } finally {
    flyer.remove();
  }
}
