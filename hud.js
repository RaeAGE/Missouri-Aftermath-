// On-screen readouts: health, hit flash and marker, ammo, team score, kill feed and the debug panel.
import { quality } from './quality.js';
const $ = (id) => document.getElementById(id);

export function createHud({ onReload } = {}) {
  const healthEl = $('health'), healthBar = $('health-bar'), healthText = $('health-text');
  const hurtEl = $('hurt'), markerEl = $('marker');
  const ammoEl = $('ammo'), magEl = $('ammo-mag'), reserveEl = $('ammo-reserve'), statusEl = $('ammo-status');
  const youEl = $('score-you'), botEl = $('score-bot'), bannerEl = $('banner');
  let shownHp = -1, shownRegen = false, shownMag = -1, shownReserve = -1, shownReload = false, shownStamina = -1, shownWinded = false;
  const ringEl = $('spread'), gunEl = $('ammo-gun');
  let shownSpread = -1;
  const staminaEl = $('stamina'), staminaBar = $('stamina-bar');

  // Restarts a CSS animation; only called on hits.
  function flash(el, className) {
    el.className = '';
    void el.offsetWidth;
    el.className = className;
  }

  // The page is touched only when something changes.
  function health({ hp, maxHp, regenerating }) {
    const whole = Math.ceil(hp);
    if (regenerating !== shownRegen) {
      shownRegen = regenerating;
      healthEl.classList.toggle('regen', regenerating);
    }
    if (whole === shownHp) return;
    shownHp = whole;
    healthText.textContent = whole;
    healthBar.style.transform = `scaleX(${whole / maxHp})`;
    healthEl.classList.toggle('mid', whole <= 60 && whole > 30);
    healthEl.classList.toggle('low', whole <= 30);
  }

  function stamina({ stamina: value, winded }) {
    const whole = Math.round(value);
    if (winded !== shownWinded) {
      shownWinded = winded;
      staminaEl.classList.toggle('winded', winded);
    }
    if (whole === shownStamina) return;
    shownStamina = whole;
    staminaBar.style.transform = `scaleX(${whole / 100})`;
  }

  function ammo({ mag, size, reserve, reloading, seconds }) {
    if (mag !== shownMag || reserve !== shownReserve) {
      shownMag = mag;
      shownReserve = reserve;
      magEl.textContent = mag;
      reserveEl.textContent = `/ ${reserve}`;
      ammoEl.classList.toggle('low', mag <= size * 0.2);
      ammoEl.classList.toggle('last', reserve <= size);
      ammoEl.classList.toggle('dry', !mag && !reserve);
      statusEl.textContent = !mag && !reserve ? 'OUT OF AMMO' : 'RELOADING';
    }
    if (reloading !== shownReload) {
      shownReload = reloading;
      ammoEl.classList.toggle('reloading', reloading);
      if (reloading) {
        ammoEl.style.setProperty('--reload', `${seconds}s`);
        onReload?.(seconds, Math.min(size - mag, reserve));
      }
    }
  }

  // The marks show where the next shot can land: `radius` in pixels. They never close up over the dot.
  function spread(radius) {
    const whole = Math.max(8, Math.round(radius));
    if (whole === shownSpread) return;
    shownSpread = whole;
    ringEl.style.width = ringEl.style.height = `${whole * 2}px`;
  }

  function gunName(name) { gunEl.textContent = name; }

  function score(team, enemy) {
    youEl.textContent = team;
    botEl.textContent = enemy;
  }
  let shownBanner = '';
  function banner(text) { if (text !== shownBanner) bannerEl.textContent = shownBanner = text; }

  // Kill feed: the last four, each gone after five seconds.
  const feedEl = $('feed');
  function feed(by, victim, gun, head) {
    const line = document.createElement('div'), name = (f) => {
      const el = document.createElement('span');
      el.className = f.team;
      el.textContent = f.name;
      return el;
    };
    line.append(name(by), ` ${gun.name}${head ? ' (head)' : ''} `, name(victim));
    if (!by.bot || !victim.bot) line.className = 'mine';
    feedEl.append(line);
    while (feedEl.children.length > 4) feedEl.firstChild.remove();
    setTimeout(() => line.remove(), 5000);
  }

  // Debug panel
  const debugEl = $('debug'), fpsEl = $('hud-fps'), inputEl = $('hud-input'), buttonsEl = $('hud-buttons');
  debugEl.addEventListener('click', () => debugEl.classList.toggle('collapsed'));
  let frames = 0, hudTime = performance.now();
  const SHOWN = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'L3', 'R3', 'dpadUp', 'dpadDown', 'dpadLeft', 'dpadRight'];
  let seen = 0;   // bitmask, so a quick tap between refreshes still shows

  function debug(now, input) {
    if (input.toggleDebug) debugEl.classList.toggle('collapsed');
    frames++;
    for (let i = 0; i < SHOWN.length; i++) if (input[SHOWN[i]]) seen |= 1 << i;
    if (now - hudTime < 250) return;
    fpsEl.textContent = `FPS ${Math.round((frames * 1000) / (now - hudTime))} · ${quality.name}`;
    inputEl.textContent = `Input: ${input.mode}`;
    const names = SHOWN.filter((_, i) => seen & (1 << i)).join(' ').replace(/dpad/g, 'D-');
    seen = 0;
    const pad = input.pad;
    if (pad) {
      const pressed = pad.buttons.map((b, i) => (b.pressed || b.value > 0.5 ? i : -1)).filter((i) => i >= 0);
      buttonsEl.textContent = `Buttons: ${names || '-'} | Axes ${pad.axes.map((a, i) => `${i}:${a.toFixed(2)}`).join(' ')} | Pressed: ${pressed.join(',') || '-'} | Last: ${input.lastButton < 0 ? '-' : input.lastButton} | ${pad.mapping || 'non-standard'}`;
    } else {
      buttonsEl.textContent = `Buttons: ${names || '-'} | No gamepad detected (press any button)`;
    }
    frames = 0; hudTime = now;
  }

  return {
    health, stamina, ammo, score, banner, feed, spread, gunName, debug,
    hurt: () => flash(hurtEl, 'on'),
    marker: (head) => flash(markerEl, head ? 'head' : 'body'),
  };
}
