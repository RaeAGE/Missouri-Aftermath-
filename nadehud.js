// The grenades you carry, the warning when one lands by you, and the white-out of a flashbang.
import { quality } from './quality.js';

const ICONS = [
  '<path d="M9 5h5l3-2 1 1.500-3 2.300A6.500 7.500 0 1 1 9 6.700Z"/>',
  '<path d="M8 8h8v13H8Zm1-4h5l3-1 .6 1.600L15 6.500V7H9Z"/><path d="M8 11.500h8v2H8Z" fill="#14100a"/>',
  '<path d="M7 8h10v3l-1.300 1v4L17 17v4H7v-4l1.300-1v-4L7 11Zm2-4h5l3-1 .6 1.600L15 6.500V7H9Z"/>',
];
const svg = (i) => `<svg viewBox="0 0 24 24">${ICONS[i]}</svg>`;

// `view` is the game's canvas: blurred and washed out while sight returns, except on phones.
export { svg as nadeIcon };
export function createNadeHud(root, screen, view) {
  const panel = document.createElement('div'), white = document.createElement('div'), burn = document.createElement('div');
  panel.id = 'nades'; white.id = 'blind'; burn.id = 'afterglow';
  root.append(panel);
  root.prepend(white, burn);
  // Two places: the frag, and whichever of the others was chosen.
  const cells = [0, 2].map((kind) => { const el = document.createElement('div'); el.innerHTML = `${svg(kind)}<b></b>`; panel.append(el); return { el, count: el.lastChild, shown: -1, kind }; });
  const warn = screen.add('mark nade', `${svg(0)}<span></span>`);
  screen.show(warn, false);
  let blind = 0, full = 1, lit = false;

  // `strength` 0 to 1: how badly you were caught by it.
  function dazzle(strength) { full = 0.9 + strength * 3.6; blind = Math.max(blind, full); }
  function update(dt, grenades, camera, width, height, you) {
    const { mine } = grenades;
    for (let i = 0; i < 2; i++) {
      const c = cells[i], n = i ? mine.extra : mine.frag, kind = i ? mine.kind : 0;
      if (c.kind !== kind) { c.kind = kind; c.el.firstChild.outerHTML = svg(kind); }
      if (c.shown !== n) { c.shown = n; c.count.textContent = n; c.el.classList.toggle('none', !n); }
    }
    const { danger } = grenades;
    if (danger && you.health.hp > 0) screen.pin(warn, danger.p.x, danger.p.y + 0.5, danger.p.z, camera, you.position, width, height, 'GRENADE'); else screen.show(warn, false);
    if (blind > 0 || lit) {
      blind = Math.max(0, blind - dt);
      lit = blind > 0;
      // Solid white at first, then it thins, leaving the burnt-in spot longest.
      const t = blind / full;
      white.style.opacity = Math.min(1, t * 1.9) ** 1.5;
      view.style.filter = lit && !quality.lean ? `blur(${(t * 9).toFixed(1)}px) brightness(${(1 + t * 0.9).toFixed(2)}) saturate(${(1 - t * 0.75).toFixed(2)})` : '';
      burn.style.opacity = lit ? Math.min(0.75, t * 2.6) : 0;
    }
  }
  return { update, dazzle, clear() { blind = 0; lit = true; }, blinded: () => blind };
}
