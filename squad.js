// What each team's bots do about the bomb: fetch, carry, escort, hunt, guard and defuse. Run a few times a second.
import { SITES } from './arena.js';

const other = (team) => (team === 'blue' ? 'red' : 'blue');

export function createSquad(world, match) {
  const nodes = world.nodes.filter((n) => n.y === 0);
  const flat = (a, x, z) => Math.hypot(a.x - x, a.z - z);
  const ranked = [];

  // A path node `near` to `far` metres from a point; the same bot keeps the same one while the point stays put.
  function post(f, x, z, near, far, turn = 0) {
    let count = 0;
    for (const n of nodes) { const d = flat(n, x, z); if (d >= near && d <= far) count++; }
    if (!count) return null;
    let pick = (f.slot * 7 + f.deaths * 3 + turn + 1) % count;
    for (const n of nodes) { const d = flat(n, x, z); if (d >= near && d <= far && pick-- === 0) return n; }
    return null;
  }
  const guard = (f, x, z, near, far, turn) => { const n = post(f, x, z, near, far, turn); if (n) f.bot.assign(n.x, n.z, 0); };

  // The living bots of a team, nearest to a point first.
  function nearest(team, x, z) {
    ranked.length = 0;
    for (const f of match.everyone[team]) if (f.bot && f.health.hp > 0) { f.away = flat(f.position, x, z); ranked.push(f); }
    return ranked.sort((a, b) => a.away - b.away);
  }

  function direct(bomb) {
    const { phase, carrier, at } = bomb;
    for (const team of ['blue', 'red']) {
      const theirs = SITES[other(team)], ours = SITES[team];
      if (phase === 'fly' || phase === 'fall' || phase === 'loose') {
        const mine = nearest(team, at.x, at.z), mate = team === match.you.team && match.you.health.hp > 0 && flat(match.you.position, at.x, at.z) < 9;
        mine.forEach((f, i) => {
          if (phase === 'loose' && i < (mate ? 1 : 2)) f.bot.assign(at.x, at.z, at.y, true, false, 0.3);
          else if (i < 4) guard(f, at.x, at.z, 4, 13);
          else guard(f, ours.x, ours.z, 5, 16);
        });
      } else if (phase === 'carried' && carrier.team === team) {
        nearest(team, carrier.position.x, carrier.position.z).forEach((f, i) => {
          if (f === carrier) { f.bot.assign(theirs.x, theirs.z, 0, true, bomb.busy, 1.6); return; }
          // Two go ahead of the carrier, the rest take the site first.
          if (i < 3) { const k = Math.min(1, 9 / (flat(theirs, carrier.position.x, carrier.position.z) + 1)); guard(f, carrier.position.x + (theirs.x - carrier.position.x) * k, carrier.position.z + (theirs.z - carrier.position.z) * k, 0, 8); }
          else guard(f, theirs.x, theirs.z, 4, 13);
        });
      } else if (phase === 'carried') {
        const mine = nearest(team, ours.x, ours.z);
        mine.forEach((f, i) => { if (i < 2) guard(f, ours.x, ours.z, 5, 14); else guard(f, bomb.seenAt.x, bomb.seenAt.z, 0, 9, bomb.pings); });
      } else if (phase === 'planted' && bomb.owner === team) {
        // Guards watch from cover, and rush in the moment someone is on the bomb.
        nearest(team, at.x, at.z).forEach((f, i) => { if (bomb.worker && i < 3) f.bot.assign(at.x, at.z, 0, true, false, 3); else guard(f, at.x, at.z, 5, 13); });
      }
      else if (phase === 'planted') {
        const mine = nearest(team, at.x, at.z);
        mine.forEach((f, i) => {
          if (f === bomb.worker) f.bot.assign(at.x, at.z, 0, true, true, 1.5);
          else if (i < 2) f.bot.assign(at.x, at.z, 0, true, false, 1.1);
          else guard(f, at.x, at.z, 3, 10);
        });
      } else for (const f of match.everyone[team]) f.bot?.assign();
    }
  }
  return { direct };
}
