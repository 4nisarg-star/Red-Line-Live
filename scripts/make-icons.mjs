// Generates the PWA icon set from code so the brand mark stays editable.
// Run with: npm run icons
import sharp from 'sharp';
import { writeFileSync } from 'node:fs';

const BG = '#0a0b0d';
const RED = '#e8344e';
const DEEP = '#c60c30';
const INK = '#f3f0ea';

/** A vertical track with a station ring. `scale` shrinks the artwork for maskable safe zones. */
const mark = (scale = 1) => `
  <g transform="translate(256 256) scale(${scale}) translate(-256 -256)">
    <rect x="224" y="52" width="64" height="408" rx="32" fill="${DEEP}"/>
    <rect x="224" y="52" width="64" height="408" rx="32" fill="url(#g)"/>
    <circle cx="256" cy="256" r="104" fill="${INK}" stroke="${RED}" stroke-width="46"/>
  </g>`;

const svg = (scale, rounded) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${RED}"/><stop offset="1" stop-color="${DEEP}"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.3" cy="0" r="1">
      <stop offset="0" stop-color="${RED}" stop-opacity="0.35"/><stop offset="1" stop-color="${RED}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="512" height="512" rx="${rounded ? 112 : 0}" fill="${BG}"/>
  <rect width="512" height="512" rx="${rounded ? 112 : 0}" fill="url(#glow)"/>
  ${mark(scale)}
</svg>`;

writeFileSync('public/icon.svg', svg(1, true));

const render = (markup, size, file) => sharp(Buffer.from(markup)).resize(size, size).png().toFile(`public/${file}`);

await Promise.all([
  render(svg(1, false), 192, 'pwa-192.png'),
  render(svg(1, false), 512, 'pwa-512.png'),
  render(svg(0.72, false), 512, 'pwa-512-maskable.png'),
  render(svg(1, false), 180, 'apple-touch-icon.png'),
]);

console.log('Icons written to public/');
