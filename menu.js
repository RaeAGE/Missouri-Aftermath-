// Main screen: pick a colour and a gun, read its numbers, start. Works with pad, keyboard and mouse.
import { nadeIcon } from './nadehud.js';
import { SIDES } from './emblems.js';
import { GUNS, KINDS } from './guns.js';

const KEY = 'missouri-aftermath-loadout';
const MODES = [['bomb', 'RETURN TO SENDER'], ['tdm', 'TEAM DEATHMATCH']];
const ORDER = Object.keys(KINDS), TOP = 60;   // metres across the damage chart
const REPEAT_DELAY = 0.35, REPEAT = 0.12;
const metres = (v) => `${v} m`, degrees = (v) => `${v.toFixed(1)}°`;

// Name, text, and how full the bar is (longer is always better).
const STATS = [
  ['Damage, body', (g) => `${g.damage}`, (g) => g.damage / 126],
  ['Damage, head', (g) => `${g.head}`, (g) => g.head / 250],
  ['Full damage to', (g) => (g.far === g.damage ? 'Any range' : metres(g.near)), (g) => (g.far === g.damage ? 1 : g.near / 40)],
  ['Long-range damage', (g) => (g.far === g.damage ? `${g.far}` : `${g.far} past ${metres(g.fade)}`), (g) => g.far / 100],
  ['Hip accuracy', (g) => `${degrees(g.hip)} spread`, (g) => 1 - g.hip / 10],
  ['ADS accuracy', (g) => (g.ads ? `${degrees(g.ads)} spread` : 'Pinpoint'), (g) => 1 - g.ads / 7],
  ['Fire rate', (g) => `${g.rate} / sec`, (g) => g.rate / 15.5],
  ['Ammo, loaded / spare', (g) => `${g.mag} / ${g.spare}`, (g) => g.mag / 35],
  ['Reload', (g) => `${g.reload} sec`, (g) => 1 - (g.reload - 0.8) / 3],
];

// Everyone carries one grenade and two of these.
const GEAR = [['flash', '2 FLASHBANGS', 2], ['smoke', '2 SMOKES', 1]];

export function createMenu(root, { onChange, onStart, onTest, onMove }) {
  const pick = { team: 'blue', gun: GUNS[5], mode: 'bomb', gear: 'flash' };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY)) || {};
    if (SIDES.some(([id]) => id === saved.team)) pick.team = saved.team;
    if (MODES.some(([id]) => id === saved.mode)) pick.mode = saved.mode;
    if (GEAR.some(([id]) => id === saved.gear)) pick.gear = saved.gear;
    pick.gun = GUNS.find((g) => g.model === saved.gun) || pick.gun;
  } catch { /* storage blocked or corrupt: keep defaults */ }

  const add = (parent, tag, className, text = '') => {
    const el = document.createElement(tag);
    if (className) el.className = className;
    el.textContent = text;
    parent.appendChild(el);
    return el;
  };
  const button = (parent, className, text, action) => {
    const el = add(parent, 'button', className, text);
    el.tabIndex = -1;   // the pad and arrow keys do the moving, not browser focus
    el.addEventListener('click', action);
    return el;
  };

  add(root, 'h1', '', 'SATCHEL RUN');
  const rows = [];
  const row = (name) => {
    const el = add(root, 'div', `menu-row menu-${name}`);
    rows.push(el);
    return el;
  };
  const modeRow = row('modes');
  const modes = MODES.map(([id, label]) => button(modeRow, '', label, () => { row0(0); choose(pick.team, pick.gun, id); }));
  const teamRow = row('teams');
  const teams = SIDES.map(([id, label, badge], i) => {
    if (i) add(teamRow, 'b', 'versus', 'VS');
    const el = button(teamRow, `team-${id}`, '', () => { row0(1); choose(id, pick.gun); });
    el.innerHTML = badge;
    add(el, 'span', '', label);
    return el;
  });
  const gearRow = row('gear');
  const gears = GEAR.map(([id, label, icon]) => { const el = button(gearRow, '', '', () => { row0(2); choose(pick.team, pick.gun, pick.mode, id); }); el.innerHTML = nadeIcon(icon); add(el, 'span', '', label); return el; });
  const kindRow = row('kinds');
  const kinds = ORDER.map((kind) => button(kindRow, '', KINDS[kind].label, () => { row0(3); choose(pick.team, firstOf(kind)); }));
  const gunRow = row('guns');
  const cards = GUNS.map((gun) => button(gunRow, '', gun.name, () => { row0(4); choose(pick.team, gun); }));

  const panel = add(root, 'div', 'menu-stats');
  const lines = STATS.map(([name]) => {
    const line = add(panel, 'div', 'stat');
    add(line, 'span', '', name);
    const bar = add(add(line, 'i', ''), 'b', '');
    return { value: add(line, 'em', ''), bar };
  });
  const chart = add(root, 'div', 'menu-chart');
  chart.innerHTML = `<div>DAMAGE BY DISTANCE <small></small></div>
    <svg viewBox="0 0 300 64" preserveAspectRatio="none"><path class="area"/><path class="line"/></svg>
    <p><span>0 m</span><span>20 m</span><span>40 m</span><span>60 m</span></p>`;
  const area = chart.querySelector('.area'), curve = chart.querySelector('.line'), shots = chart.querySelector('small');

  const startRow = row('start');
  button(startRow, '', 'START', () => start());
  add(root, 'div', 'menu-help', 'D-Pad or left stick: choose · LB / RB: gun type · X: test fire · A: start  (keys: arrows, Q / E, R, Enter)');

  let open = false, blocked = false, selected = 0, held = 0, wait = 0, sideHeld = false, shownAt = -1e4;
  const firstOf = (kind) => GUNS.find((g) => g.kind === kind);
  const siblings = () => GUNS.filter((g) => g.kind === pick.gun.kind);

  function row0(index) { selected = index; }

  function render() {
    const { gun, team } = pick;
    rows.forEach((el, i) => el.classList.toggle('selected', i === selected));
    GEAR.forEach(([id], i) => gears[i].classList.toggle('on', id === pick.gear));
    MODES.forEach(([id], i) => modes[i].classList.toggle('on', id === pick.mode));
    SIDES.forEach(([id], i) => teams[i].classList.toggle('on', id === team));
    ORDER.forEach((kind, i) => kinds[i].classList.toggle('on', kind === gun.kind));
    GUNS.forEach((g, i) => {
      cards[i].hidden = g.kind !== gun.kind;
      cards[i].classList.toggle('on', g === gun);
    });
    STATS.forEach(([, text, fill], i) => {
      lines[i].value.textContent = text(gun);
      lines[i].bar.style.transform = `scaleX(${Math.min(1, Math.max(0.03, fill(gun)))})`;
    });
    const x = (m) => Math.min(300, m / TOP * 300), y = (d) => 62 - d / gun.damage * 50;
    const path = `M0 ${y(gun.damage)} L${x(gun.near)} ${y(gun.damage)} L${x(gun.fade)} ${y(gun.far)} L300 ${y(gun.far)}`;
    curve.setAttribute('d', path);
    area.setAttribute('d', `${path} L300 64 L0 64 Z`);
    const need = Math.ceil(100 / gun.damage), far = Math.ceil(100 / gun.far);
    shots.textContent = need === far ? `${need} body ${need > 1 ? 'shots' : 'shot'} to win` : `${need} body ${need > 1 ? 'shots' : 'shot'} close, ${far} far`;
  }

  function choose(team, gun, mode = pick.mode, gear = pick.gear) {
    const changed = team !== pick.team || gun !== pick.gun || mode !== pick.mode || gear !== pick.gear;
    pick.gear = gear;
    pick.mode = mode;
    pick.team = team;
    pick.gun = gun;
    render();
    if (!changed) return;
    try { localStorage.setItem(KEY, JSON.stringify({ team, gun: gun.model, mode, gear })); } catch { /* not saved */ }
    onMove?.();
    onChange(pick);
  }

  const cycle = (list, item, by) => list[(list.indexOf(item) + by + list.length) % list.length];
  const nextKind = (by) => choose(pick.team, firstOf(cycle(ORDER, pick.gun.kind, by)));

  function show() {
    open = blocked = true;
    shownAt = performance.now();
    held = 5;   // ignore whatever is already pressed
    root.classList.add('open');
    document.body.classList.add('in-menu');
    document.exitPointerLock?.();
    render();
    onChange(pick);
  }

  function start() {
    if (performance.now() - shownAt < 700) return;   // a jump or shot as the match ended is not a start
    open = false;
    root.classList.remove('open');
    document.body.classList.remove('in-menu');
    onStart(pick);
  }

  // Returns true while game input should be ignored.
  function update(input, dt) {
    if (!open) {
      // Stay blocked until the start press is let go, so it can't also jump or shoot.
      if (blocked && !input.A && input.RT < 0.1) blocked = false;
      return blocked;
    }
    const { moveX: x, moveY: y } = input;
    const dir = input.dpadUp || y > 0.6 ? 1 : input.dpadDown || y < -0.6 ? 2 : input.dpadLeft || x < -0.6 ? 3 : input.dpadRight || x > 0.6 ? 4 : 0;
    let step = 0;
    if (held === 5) { if (!dir) held = 0; }
    else if (dir !== held) { held = dir; wait = REPEAT_DELAY; step = dir; }
    else if (dir && (wait -= dt) <= 0) { wait = REPEAT; step = dir; }

    if (step === 1 || step === 2) {
      selected = (selected + (step === 1 ? rows.length - 1 : 1)) % rows.length;
      onMove?.();
      render();
      rows[selected].scrollIntoView({ block: 'nearest' });
    } else if (step) {
      const by = step === 4 ? 1 : -1;
      if (selected === 0) choose(pick.team, pick.gun, pick.mode === 'bomb' ? 'tdm' : 'bomb');
      else if (selected === 1) choose(pick.team === 'blue' ? 'red' : 'blue', pick.gun);
      else if (selected === 2) choose(pick.team, pick.gun, pick.mode, pick.gear === 'flash' ? 'smoke' : 'flash');
      else if (selected === 3) nextKind(by);
      else if (selected === 4) choose(pick.team, cycle(siblings(), pick.gun, by));
    }
    const side = input.LB || input.RB;
    if (side && !sideHeld) nextKind(input.RB ? 1 : -1);
    sideHeld = side;
    if (input.reloadPressed) onTest();
    if (input.confirmPressed) start();
    return true;
  }

  return { pick, show, update, isOpen: () => open };
}
