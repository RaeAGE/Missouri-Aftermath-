// What you need to know about the bomb: a compass to it and to the base that matters, the timer, the prompt and progress.
// Also the compass for supply.js, and markers over things in the world for nadehud.js.
import * as THREE from 'three';
import { SITES } from './arena.js';
import { binds, labelOf } from './binds.js';

const other = (team) => (team === 'blue' ? 'red' : 'blue');
const ICON = '<svg viewBox="0 0 24 24"><path d="M8 5V3.6Q8 2 9.6 2h4.8Q16 2 16 3.6V5q3 .8 3 4v10q0 3-3 3H8q-3 0-3-3V9q0-3.200 3-4Zm2-1v.8h4V4ZM8 12v5h8v-5Z"/></svg>';

export function createBombHud(root) {
  const add = (className, html = '') => { const el = document.createElement('div'); el.className = className; el.innerHTML = html; root.append(el); return el; };
  // The way to the bomb and to the base that matters: icons sliding along a line under the score, so nothing covers the view.
  const strip = add('compass', '<u></u>'), spots = [`${ICON}<span></span>`, '<b></b><span></span>'].map((html) => { const el = document.createElement('div'); el.innerHTML = html; strip.append(el); return el; });
  const [bagSpot, siteSpot] = spots, HALF = 1.05;   // radians from the middle of the line to its end
  const timer = add('fuse'), prompt = add('prompt', '<p></p><i><b></b></i>');
  const scores = document.getElementById('score');
  scores.insertBefore(timer, scores.lastElementChild);
  const words = prompt.querySelector('p'), bar = prompt.querySelector('b');
  const spot = new THREE.Vector3(), shown = new Map(), turns = new Map();
  // The page is only touched when something changed.
  const set = (el, key, value) => { const id = shown.get(el) ?? shown.set(el, {}).get(el); if (id[key] === value) return false; id[key] = value; return true; };
  const show = (el, on) => { if (set(el, 'on', on)) el.style.display = on ? '' : 'none'; };
  for (const el of [strip, bagSpot, siteSpot, timer, prompt]) show(el, false);

  // Pins `el` over a place in the world, held at the edge of the screen when that is out of view.
  function pin(el, x, y, z, camera, from, width, height, label) {
    spot.set(x, y, z);
    const metres = Math.round(Math.hypot(x - from.x, z - from.z));
    spot.applyMatrix4(camera.matrixWorldInverse);
    const behind = spot.z > 0;
    spot.applyMatrix4(camera.projectionMatrix);
    let sx = spot.x, sy = spot.y;
    if (behind) { sx = -sx; sy = -1; }
    const over = Math.max(Math.abs(sx) / 0.9, Math.abs(sy) / 0.76, behind ? 1 : 0);
    if (over > 1 || behind) { const k = Math.max(Math.abs(sx) / 0.9, Math.abs(sy) / 0.76, 0.001); sx /= k; sy /= k; }
    el.style.transform = `translate(${((sx + 1) / 2 * width).toFixed(1)}px, ${((1 - sy) / 2 * height).toFixed(1)}px) translate(-50%, -50%)`;
    const text = label ? `${label} ${metres} m` : `${metres} m`;
    if (set(el, 'text', text)) el.lastChild.textContent = text;
    show(el, true);
  }

  // Moves an icon along the line to where its place lies; at an end means keep turning that way.
  function aim(el, tone, x, z, camera, from) {
    const metres = Math.round(Math.hypot(x - from.x, z - from.z));
    spot.set(x, from.y, z).applyMatrix4(camera.matrixWorldInverse);
    const turn = Math.max(-1, Math.min(1, Math.atan2(spot.x, -spot.z) / HALF));
    el.style.left = `${(50 + turn * 46).toFixed(1)}%`;
    turns.set(el, turn);
    if (set(el, 'tone', tone)) el.className = tone;
    if (set(el, 'text', metres)) el.lastChild.textContent = metres;
    show(el, true);
  }

  // Another icon on the compass, for supply.js. It drops to a second row when a bomb icon is in the same place.
  let bombOn = false, guideOn = false;
  function guide(icon, tone) {
    const el = document.createElement('div');
    el.innerHTML = `${icon}<span></span>`;
    strip.append(el);
    show(el, false);
    const flip = (on) => { guideOn = on; show(el, on); show(strip, bombOn || on); };
    return {
      point(x, z, camera, from) {
        aim(el, tone, x, z, camera, from);
        const crowded = spots.some((s) => shown.get(s).on && Math.abs(turns.get(s) - turns.get(el)) < 0.36);
        if (set(el, 'row', crowded)) el.style.top = crowded ? '28px' : '';
        flip(true);
      },
      hide() { flip(false); },
    };
  }

  function update(bomb, match, camera, width, height, pad) {
    const { you } = match, { phase, carrier, at } = bomb, live = phase !== 'off' && phase !== 'over' && you.health.hp > 0;
    const mine = carrier === you, ours = carrier && carrier.team === you.team;
    if (!live || mine) show(bagSpot, false);
    else {
      const p = carrier && !ours ? bomb.seenAt : at;
      aim(bagSpot, phase === 'planted' ? (bomb.owner === you.team ? 'ours' : 'hot') : carrier ? (ours ? 'ours' : 'theirs') : 'free', p.x, p.z, camera, you.position);
    }
    const goal = live && carrier ? (ours ? SITES[other(you.team)] : SITES[you.team]) : null;
    if (goal) aim(siteSpot, ours ? 'attack' : 'defend', goal.x, goal.z, camera, you.position);
    else show(siteSpot, false);
    bombOn = live && (!mine || !!goal);
    show(strip, bombOn || guideOn);

    show(timer, phase === 'planted');
    if (phase === 'planted' && set(timer, 'text', Math.ceil(bomb.left))) {
      timer.textContent = `0:${String(Math.max(0, Math.ceil(bomb.left))).padStart(2, '0')}`;
      timer.classList.toggle('low', bomb.left < 10);
    }
    const job = live ? bomb.canWork(you) : '', working = bomb.worker === you, key = pad ? 'X' : labelOf(binds.reload).toUpperCase();
    const enemyWork = live && phase === 'planted' && bomb.owner === you.team && bomb.worker;
    show(prompt, !!job || !!enemyWork);
    if (job || enemyWork) {
      const text = enemyWork ? 'THEY ARE DEFUSING' : working ? (job === 'plant' ? 'PLANTING' : 'DEFUSING') : `HOLD ${key} TO ${job.toUpperCase()}`;
      if (set(words, 'text', text)) words.textContent = text;
      bar.style.transform = `scaleX(${working || enemyWork ? bomb.progress.toFixed(3) : 0})`;
    }
  }
  return { update, add, show, pin, guide };
}
