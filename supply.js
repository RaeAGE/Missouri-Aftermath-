// Ammo points: stand at one to fill up on spare ammo. Only the player runs out; bots look after themselves.
import { SUPPLY } from './arena.js';

const NEAR = 1.75, TIME = 1.2, SHOW = 14;   // metres to reach one, seconds to fill up, metres it is pointed out from
const ICON = '<svg viewBox="0 0 24 24"><path d="M4 21V9.500Q4 6 6 3q2 3 2 6.500V21ZM10 21V9.500Q10 6 12 3q2 3 2 6.500V21ZM16 21V9.500Q16 6 18 3q2 3 2 6.500V21Z"/></svg>';

// `screen` is bombhud.js, whose markers and prompt this borrows. `on(at)` is told when a refill is done.
export function createSupply(screen, on) {
  const mark = screen.add('mark supply', `${ICON}<span></span>`), prompt = screen.add('prompt', '<p>GETTING AMMO</p><i><b></b></i>'), bar = prompt.querySelector('b');
  screen.show(mark, false);
  screen.show(prompt, false);
  const supply = { progress: 0, nearest: SUPPLY[0], update, hide };

  function hide() { supply.progress = 0; screen.show(mark, false); screen.show(prompt, false); }

  function update(dt, player, camera, width, height, free, more) {
    const { ammo, health, group: { position } } = player, short = ammo.reserve < ammo.full || more;
    if (health.hp <= 0 || !free || !short) { hide(); return; }
    let best = Infinity;
    for (let i = 0; i < SUPPLY.length; i++) {
      const s = SUPPLY[i], d = Math.hypot(s.x - position.x, s.z - position.z);
      if (d < best) { best = d; supply.nearest = s; }
    }
    const here = best < NEAR && position.y < 1.2, { x, z } = supply.nearest;
    supply.progress = here ? supply.progress + dt / TIME : 0;
    if (supply.progress >= 1) { player.resupply(); hide(); on(supply.nearest); return; }
    screen.show(prompt, here);
    if (here) bar.style.transform = `scaleX(${supply.progress.toFixed(3)})`;
    // Pointed out when you are close to one, or down to your last magazine.
    if (!here && (best < SHOW || ammo.reserve <= ammo.size && ammo.reserve < ammo.full)) screen.pin(mark, x, 1.35, z, camera, position, width, height, 'AMMO');
    else screen.show(mark, false);
  }
  return supply;
}
