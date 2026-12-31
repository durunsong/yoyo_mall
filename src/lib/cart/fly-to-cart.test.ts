/** @jest-environment jsdom */

import { flyToCart, flyToWishlist } from './fly-to-cart';

function rect(x: number, y: number, w = 40, h = 40): DOMRect {
  return {
    x,
    y,
    width: w,
    height: h,
    top: y,
    left: x,
    right: x + w,
    bottom: y + h,
    toJSON() {
      return {};
    },
  } as DOMRect;
}

it('launches a flyer from the add button toward the cart target', async () => {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
  document.body.innerHTML = `
    <button id="from">Add</button>
    <button id="header-cart-target">Cart</button>
  `;
  const from = document.getElementById('from')!;
  const cart = document.getElementById('header-cart-target')!;
  from.getBoundingClientRect = () => rect(20, 400);
  cart.getBoundingClientRect = () => rect(300, 20);

  let finish: () => void = () => {};
  let duration: number | undefined;
  HTMLElement.prototype.animate = ((
    _keyframes: Keyframe[] | PropertyIndexedKeyframes | null,
    options?: number | KeyframeAnimationOptions,
  ) => {
    duration =
      typeof options === 'number'
        ? options
        : typeof options?.duration === 'number'
          ? options.duration
          : undefined;
    return {
      finished: new Promise<void>(resolve => {
        finish = resolve;
      }),
    };
  }) as unknown as typeof HTMLElement.prototype.animate;

  const done = flyToCart(from, 'https://example.com/p.jpg');
  const flyer = document.querySelector('[data-fly-to-cart]') as HTMLElement;
  expect(flyer).toBeTruthy();
  expect(flyer.style.left).toBe('18px');
  expect(flyer.style.top).toBe('398px');
  expect(duration).toBe(1000);
  finish();
  await done;
  expect(document.querySelector('[data-fly-to-cart]')).toBeNull();
});

it('prefers the floating toolbar cart when it is on screen', async () => {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
  document.body.innerHTML = `
    <button id="from">Add</button>
    <button id="header-cart-target">Header</button>
    <button id="toolbar-cart-target">Toolbar</button>
  `;
  const from = document.getElementById('from')!;
  const header = document.getElementById('header-cart-target')!;
  const toolbar = document.getElementById('toolbar-cart-target')!;
  from.getBoundingClientRect = () => rect(20, 400);
  header.getBoundingClientRect = () => rect(300, 20);
  toolbar.getBoundingClientRect = () => rect(900, 200);
  toolbar.getClientRects = () =>
    [{ width: 40, height: 40 }] as unknown as DOMRectList;

  let finish: () => void = () => {};
  HTMLElement.prototype.animate = (() => ({
    finished: new Promise<void>(resolve => {
      finish = resolve;
    }),
  })) as unknown as typeof HTMLElement.prototype.animate;

  const done = flyToCart(from);
  const flyer = document.querySelector('[data-fly-to-cart]') as HTMLElement;
  expect(flyer).toBeTruthy();
  finish();
  await done;
});

it('launches a flyer from the wishlist button toward the wishlist target', async () => {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
  document.body.innerHTML = `
    <button id="from">Wish</button>
    <button id="header-wishlist-target">Wishlist</button>
  `;
  const from = document.getElementById('from')!;
  const wishlist = document.getElementById('header-wishlist-target')!;
  from.getBoundingClientRect = () => rect(20, 400);
  wishlist.getBoundingClientRect = () => rect(280, 20);

  let finish: () => void = () => {};
  let duration: number | undefined;
  HTMLElement.prototype.animate = ((
    _keyframes: Keyframe[] | PropertyIndexedKeyframes | null,
    options?: number | KeyframeAnimationOptions,
  ) => {
    duration =
      typeof options === 'number'
        ? options
        : typeof options?.duration === 'number'
          ? options.duration
          : undefined;
    return {
      finished: new Promise<void>(resolve => {
        finish = resolve;
      }),
    };
  }) as unknown as typeof HTMLElement.prototype.animate;

  const done = flyToWishlist(from, 'https://example.com/p.jpg');
  const flyer = document.querySelector('[data-fly-to-wishlist]') as HTMLElement;
  expect(flyer).toBeTruthy();
  expect(flyer.style.left).toBe('18px');
  expect(flyer.style.top).toBe('398px');
  expect(duration).toBe(1000);
  finish();
  await done;
  expect(document.querySelector('[data-fly-to-wishlist]')).toBeNull();
});

it('prefers the floating toolbar wishlist when it is on screen', async () => {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
  document.body.innerHTML = `
    <button id="from">Wish</button>
    <button id="header-wishlist-target">Header</button>
    <button id="toolbar-wishlist-target">Toolbar</button>
  `;
  const from = document.getElementById('from')!;
  const header = document.getElementById('header-wishlist-target')!;
  const toolbar = document.getElementById('toolbar-wishlist-target')!;
  from.getBoundingClientRect = () => rect(20, 400);
  header.getBoundingClientRect = () => rect(280, 20);
  toolbar.getBoundingClientRect = () => rect(900, 260);
  toolbar.getClientRects = () =>
    [{ width: 40, height: 40 }] as unknown as DOMRectList;

  let finish: () => void = () => {};
  let endX: number | undefined;
  HTMLElement.prototype.animate = ((
    keyframes: Keyframe[] | PropertyIndexedKeyframes | null,
  ) => {
    const frames = Array.isArray(keyframes) ? keyframes : [];
    const last = frames[frames.length - 1] as Keyframe | undefined;
    const transform = typeof last?.transform === 'string' ? last.transform : '';
    const match = /translate\(([-\d.]+)px/.exec(transform);
    endX = match ? Number(match[1]) : undefined;
    return {
      finished: new Promise<void>(resolve => {
        finish = resolve;
      }),
    };
  }) as unknown as typeof HTMLElement.prototype.animate;

  const done = flyToWishlist(from);
  expect(endX).toBe(900 + 20 - (20 + 20));
  finish();
  await done;
});

it('skips the flight when the user prefers reduced motion', async () => {
  window.matchMedia = ((query: string) => ({
    matches: query.includes('prefers-reduced-motion'),
    media: query,
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
  document.body.innerHTML =
    '<button id="from">Add</button><button id="header-cart-target">Cart</button>';
  await flyToCart(document.getElementById('from')!);
  expect(document.querySelector('[data-fly-to-cart]')).toBeNull();
});
