// The two sides' names and badges, drawn as pictures the menu can tint: `currentColor` is the main colour.
const star = (x, y, r) => `<path d="M${Array.from({ length: 10 }, (_, i) => {
  const a = -Math.PI / 2 + i * Math.PI / 5, d = i % 2 ? r * 0.42 : r;
  return `${(x + Math.cos(a) * d).toFixed(1)} ${(y + Math.sin(a) * d).toFixed(1)}`;
}).join('L')}Z"/>`;
const mirror = (part) => `${part}<g transform="matrix(-1 0 0 1 120 0)">${part}</g>`;

// Coalition: a winged shield with a star over chevrons.
const wing = '<path d="M34 40 4 26c1 9 5 15 12 19l-8-1c3 8 8 12 15 14l-7 1c4 6 9 9 16 10l-5 2c3 4 6 6 10 7Z"/>';
const coalition = `<g fill="currentColor">${mirror(wing)}<path d="M60 12 88 21v32c0 24-11 41-28 53C43 94 32 77 32 53V21Z"/></g>
  <path d="M60 19 82 26v27c0 20-8 34-22 45C46 87 38 73 38 53V26Z" fill="#0d1826"/>
  <g fill="#f2efe6">${star(60, 45, 15)}</g>
  <g fill="none" stroke="currentColor" stroke-width="5"><path d="M44 68 60 60 76 68"/><path d="M47 79 60 72 73 79"/></g>`;

// Insurgency: a masked head over two crossed rifles, inside a ring that has been broken by hand.
const gun = `<path d="M-66-5h9l3-2h16v3h16l2-4h24v2h26v-4l3-3 2 0v7h27v4H35v2H8v3H4C5 11 8 18 13 25L4 29C-2 21-5 12-6 3h-7l-5 13h-8l3-13-14 1-29 10Z"/>`;
const rifles = `<g transform="translate(60 58) rotate(-42)">${gun}</g><g transform="translate(60 58) rotate(42) scale(-1 1)">${gun}</g>`;
const ring = '<path d="M24 26A48 48 0 0 1 46 11M74 11a48 48 0 0 1 22 15M108 48a48 48 0 0 1-2 24M80 102a48 48 0 0 1-40 0M14 72a48 48 0 0 1-2-24" fill="none" stroke="currentColor" stroke-width="5"/>';
const hood = 'M60 15c-20 0-30 14-30 34 0 12 3 19 5 26 2 9 0 14-5 20 9 7 19 10 30 10s21-3 30-10c-5-6-7-11-5-20 2-7 5-14 5-26 0-20-10-34-30-34Z';
const insurgency = `${ring}<g fill="currentColor">${rifles}</g><g transform="translate(60 57) scale(0.76) translate(-60 -60)">
  <path d="${hood}" fill="#14100e" stroke="#14100e" stroke-width="12"/><path d="${hood}" fill="#241b18" stroke="currentColor" stroke-width="5" stroke-linejoin="round"/>
  <path d="M35 42 58 49h4l23-7c1 10-2 19-10 20l-15-3-15 3c-8-1-11-10-10-20Z" fill="currentColor"/>
  <path d="M37 45 57 52c0 5-13 7-17 2-2-2-3-5-3-9ZM83 45 63 52c0 5 13 7 17 2 2-2 3-5 3-9Z" fill="#f2efe6"/>
  <path d="M35 40 58 48v4L36 46ZM85 40 62 48v4l22-6Z" fill="#14100e"/><circle cx="50" cy="52" r="2.9" fill="#14100e"/><circle cx="70" cy="52" r="2.9" fill="#14100e"/>
  <path d="M42 82c12 6 24 6 36 0M45 91c10 5 20 5 30 0" stroke="currentColor" stroke-width="3" fill="none" opacity="0.65"/></g>`;

const badge = (inside) => `<svg viewBox="0 0 120 112" aria-hidden="true">${inside}</svg>`;
export const SIDES = [['blue', 'COALITION', badge(coalition)], ['red', 'INSURGENCY', badge(insurgency)]];
