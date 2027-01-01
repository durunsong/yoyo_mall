import { createLucideIcon } from 'lucide-react';

// Lucide 1 removed brand icons. Keep the icon keys used by saved footer and share settings.
export const Facebook = createLucideIcon('Facebook', [
  [
    'path',
    { d: 'M14 22v-9h3l.5-4H14V7q0-2 2-2h2V2h-3q-5 0-5 5v2H7v4h3v9Z', key: 'f' },
  ],
]);
export const Twitter = createLucideIcon('Twitter', [
  ['path', { d: 'M3 3h5l13 18h-5L3 3Zm0 18 7.5-8.5M14 9l6-6', key: 'x' }],
]);
export const Instagram = createLucideIcon('Instagram', [
  ['rect', { x: 2, y: 2, width: 20, height: 20, rx: 6, key: 'frame' }],
  ['circle', { cx: 12, cy: 12, r: 4, key: 'lens' }],
  ['circle', { cx: 17.5, cy: 6.5, r: 0.5, key: 'flash' }],
]);
export const Youtube = createLucideIcon('Youtube', [
  ['rect', { x: 2, y: 5, width: 20, height: 14, rx: 4, key: 'frame' }],
  ['path', { d: 'm10 9 5 3-5 3Z', key: 'play' }],
]);
