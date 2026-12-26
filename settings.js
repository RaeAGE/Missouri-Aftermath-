// Settings menu: D-pad / arrows to select and adjust, saved to localStorage.
import { createKeyMenu } from './keymenu.js';
import { DETECTED, MODES, setQuality } from './quality.js';

const KEY = 'missouri-aftermath-settings';
const RETICLES = [['circle', 'Circle'], ['broken', 'Broken Circle'], ['plus', 'Plus']];   // drawn in styles.css
const COLOURS = [['White', '255 255 255'], ['Red', '255 45 45'], ['Cyan', '40 235 255'], ['Green', '70 255 90'], ['Pink', '255 95 205']];
const DEFAULTS = { graphics: DETECTED, reticle: 0, colour: 0, look: 1, lookY: 1, ads: 0.55, deadzone: 0.15, mouse: 1, invertY: 0 };
const times = (v) => `${v.toFixed(2)}×`;
const ROWS = [
  { key: 'graphics', name: 'Graphics', min: 0, max: 2, step: 1, format: (v) => MODES[v].name },
  { key: 'reticle', name: 'Reticle Style', min: 0, max: 2, step: 1, format: (v) => RETICLES[v][1] },
  { key: 'colour', name: 'Reticle Color', min: 0, max: COLOURS.length - 1, step: 1, format: (v) => COLOURS[v][0] },
  { key: 'look', name: 'Controller Horizontal', min: 0.3, max: 2.5, step: 0.1, format: times },
  { key: 'lookY', name: 'Controller Vertical', min: 0.3, max: 2.5, step: 0.1, format: times },
  { key: 'ads', name: 'ADS Multiplier', min: 0.2, max: 1.2, step: 0.05, format: times },
  { key: 'deadzone', name: 'Radial Deadzone', min: 0.05, max: 0.4, step: 0.01, format: (v) => `${Math.round(v * 100)}%` },
  { key: 'mouse', name: 'Mouse Sensitivity', min: 0.2, max: 3, step: 0.1, format: times },
  { key: 'invertY', name: 'Invert Y', min: 0, max: 1, step: 1, format: (v) => (v ? 'On' : 'Off') },
  ...(/Xbox|iPhone|iPad|Android/i.test(navigator.userAgent) ? [] : [{ name: 'Keyboard & Mouse Keys', keys: true }]),
  { name: 'Reset to Defaults' },
  { name: 'Change Team / Gun', leave: true },
];
const REPEAT_DELAY = 0.4, REPEAT = 0.1;

export function createSettings(root, onChange, onLeave) {
  const values = { ...DEFAULTS };
  const clamp = (row, v) => Math.round(Math.min(row.max, Math.max(row.min, v)) * 100) / 100;
  try {
    const saved = JSON.parse(localStorage.getItem(KEY)) || {};
    if (!Number.isFinite(saved.lookY)) saved.lookY = saved.look;   // saved when one setting covered both
    for (const row of ROWS) if (row.key && Number.isFinite(saved[row.key])) values[row.key] = clamp(row, saved[row.key]);
  } catch { /* storage blocked or corrupt: keep defaults */ }

  const add = (parent, className, text = '') => {
    const el = document.createElement('div');
    el.className = className;
    el.textContent = text;
    parent.appendChild(el);
    return el;
  };
  add(root, 'settings-title', 'SETTINGS');
  const rows = ROWS.map((row) => {
    const el = add(root, 'settings-row');
    add(el, 'settings-name', row.name);
    const side = add(el, 'settings-value');
    if (row.key === 'reticle' || row.key === 'colour') side.innerHTML = '<span class="sample"><i></i></span>';
    const value = document.createElement('span');
    side.appendChild(value);
    return { el, value };
  });
  add(root, 'settings-help', 'D-Pad select / adjust · A reset · B or Menu close (keys: arrows, Enter, P) · Graphics changes when you close this');

  const keyMenu = createKeyMenu(root);
  let open = false, waitRelease = false, selected = 0, held = 0, wait = 0;

  function render() {
    for (let i = 0; i < ROWS.length; i++) {
      rows[i].el.classList.toggle('selected', i === selected);
      if (ROWS[i].key) rows[i].value.textContent = `‹ ${ROWS[i].format(values[ROWS[i].key])} ›`;
    }
  }

  function changed() {
    try { localStorage.setItem(KEY, JSON.stringify(values)); } catch { /* not saved */ }
    onChange(values);
    dress();
    render();
  }

  function dress() {
    RETICLES.forEach(([id], i) => document.body.classList.toggle(`reticle-${id}`, i === values.reticle));
    document.body.style.setProperty('--reticle', COLOURS[values.colour][1]);
  }

  // A new graphics mode is only applied here, so flicking through them costs nothing.
  function close() {
    open = false;
    root.classList.remove('open');
    keyMenu.close();
    setQuality(values.graphics);
  }

  // Returns true while game input should be ignored.
  function update(input, dt) {
    if (input.menuPressed) {
      if (open) close();
      else { open = true; root.classList.add('open'); document.exitPointerLock?.(); held = 0; render(); }
    } else if (open && !keyMenu.isOpen() && input.B) {
      close();
    }
    if (open) waitRelease = true;
    // Stay blocked after closing until B is let go, so it can't also toggle crouch.
    else if (waitRelease && !input.B) waitRelease = false;
    if (!open) return waitRelease;

    const dir = input.dpadUp ? 1 : input.dpadDown ? 2 : input.dpadLeft ? 3 : input.dpadRight ? 4 : 0;
    let step = 0;
    if (dir !== held) { held = dir; wait = REPEAT_DELAY; step = dir; }
    else if (dir && (wait -= dt) <= 0) { wait = REPEAT; step = dir; }

    if (keyMenu.isOpen()) { keyMenu.update(step, input.confirmPressed, input.pad && input.B); return true; }
    const row = ROWS[selected];
    if (step === 1 || step === 2) {
      selected = (selected + (step === 1 ? ROWS.length - 1 : 1)) % ROWS.length;
      render();
    } else if (step && row.key) {
      const next = clamp(row, values[row.key] + (step === 4 ? row.step : -row.step));
      if (next !== values[row.key]) { values[row.key] = next; changed(); }
    }
    if (input.confirmPressed && row.keys) keyMenu.show();
    else if (input.confirmPressed && row.leave) {
      close();
      waitRelease = false;
      onLeave();
    } else if (input.confirmPressed && !ROWS[selected].key) { Object.assign(values, DEFAULTS); changed(); }
    return true;
  }

  onChange(values);
  dress();
  render();
  return { values, update };
}
