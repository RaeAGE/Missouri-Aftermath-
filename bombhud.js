// Markers over things in the world, and what you need to know about the bomb: a marker on it and on the base that matters, the timer, the prompt and progress.
import * as THREE from 'three';
import { SITES } from './arena.js';
import { binds, labelOf } from './binds.js';

const other = (team) => (team === 'blue' ? 'red' : 'blue');
const ICON = '<svg viewBox="0 0 24 24"><path d="M8 5V3.6Q8 2 9.6 2h4.8Q16 2 16 3.6V5q3 .8 3 4v10q0 3-3 3H8q-3 0-3-3V9q0-3.200 3-4Zm2-1v.8h4V4ZM8 12v5h8v-5Z"/></svg>';

export function createBombHud(root) {
  const add = (className, html = '') => { const el = document.createElement('div'); el.className = className; el.innerHTML = html; root.append(el); return el; };
  const bagMark = add('mark bag', `${ICON}<span></span>`), siteMark = add('mark site', '<b>&#10005;</b><span></span>');
  const timer = add('fuse'), prompt = add('prompt', '<p></p><i><b></b></i>');
  const words = prompt.querySelector('p'), bar = prompt.querySelector('b');
  const spot = new THREE.Vector3(), shown = new Map();
  // The page is only touched when something changed.
  const set = (el, key, value) => { const id = shown.get(el) ?? shown.set(el, {}).get(el); if (id[key] === value) return false; id[key] = value; return true; };
  const show = (el, on) => { if (set(el, 'on', on)) el.style.display = on ? '' : 'none'; };
  for (const el of [bagMark, siteMark, timer, prompt]) show(el, false);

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

  function update(bomb, match, camera, width, height, pad) {
    const { you } = match, { phase, carrier, at } = bomb, live = phase !== 'off' && phase !== 'over' && you.health.hp > 0;
    const mine = carrier === you, ours = carrier && carrier.team === you.team;
    if (!live || mine) show(bagMark, false);
    else {
      const p = carrier && !ours ? bomb.seenAt : at, planted = phase === 'planted';
      const tone = planted ? 'hot' : carrier ? (ours ? 'ours' : 'theirs') : 'free';
      if (set(bagMark, 'tone', tone)) bagMark.className = `mark bag ${tone}`;
      pin(bagMark, p.x, p.y + (carrier ? 2.7 : 1.3), p.z, camera, you.position, width, height, planted ? (bomb.owner === you.team ? 'DEFEND' : 'DEFUSE') : carrier && !ours ? 'LAST SEEN' : phase === 'fly' ? 'DROP' : '');
    }
    const goal = live && carrier ? (ours ? SITES[other(you.team)] : SITES[you.team]) : null;
    if (goal) {
      if (set(siteMark, 'tone', ours)) siteMark.className = `mark site ${ours ? 'attack' : 'defend'}`;
      pin(siteMark, goal.x, 2.2, goal.z, camera, you.position, width, height, ours ? 'PLANT' : 'DEFEND');
    } else show(siteMark, false);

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
  return { update, add, show, pin };
}
