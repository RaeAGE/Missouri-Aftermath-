// Universal input: Xbox gamepad (primary) and keyboard/mouse, whose keys come from binds.js.
// Gamepad and keyboard/mouse are merged every frame; `mode` is only a label for the HUD.
import { ACTIONS, binds, codeOf, heard } from './binds.js';

const CURVE = 1.6;          // >1 gives finer control near the centre
const DOUBLE_TAP = 250;     // ms
const BUTTONS = {
  A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, VIEW: 8, MENU: 9, L3: 10, R3: 11,
  dpadUp: 12, dpadDown: 13, dpadLeft: 14, dpadRight: 15,
};
// Digital inputs that map one-to-one from a pad button (triggers are analogue).
const DIGITAL = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'L3', 'R3', 'dpadUp', 'dpadDown', 'dpadLeft', 'dpadRight'];

export function createControls(canvas) {
  const state = {
    mode: 'keyboard/mouse',
    moveX: 0, moveY: 0,       // -1..1, +Y is forward
    lookX: 0, lookY: 0,       // stick rate, -1..1
    lookDX: 0, lookDY: 0,     // mouse pixels since last endFrame()
    A: false, B: false, X: false, Y: false, LT: 0, RT: 0,
    LB: false, RB: false, L3: false, R3: false,
    dpadUp: false, dpadDown: false, dpadLeft: false, dpadRight: false,
    jumpPressed: false,       // true for one frame per A / Space press
    slideTap: false,          // true for one frame on a quick double-tap of B / C
    reloadPressed: false,     // true for one frame per X / R press
    swapPressed: false,       // true for one frame per right stick click / V press
    nade: false, nadePressed: false,   // RB / G: hold to aim a grenade, let go to throw
    tac: false, tacPressed: false,     // LB / F: the same for a flashbang or smoke
    use: false,               // held X / R: plant or defuse
    menuPressed: false,       // true for one frame per Menu / Start or P press
    confirmPressed: false,    // true for one frame per A or Enter press
    toggleDebug: false,
    pad: null,                // active Gamepad, for the debug readout
    lastButton: -1,
  };
  const keys = Object.create(null);     // code → held
  const tapped = Object.create(null);   // action → pressed since the last frame, so quick taps and the wheel count
  const press = (code) => {
    keys[code] = true;
    for (const [id] of ACTIONS) if (binds[id] === code) tapped[id] = true;
    state.mode = 'keyboard/mouse';
  };
  const held = (id) => !!(keys[binds[id]] || tapped[id]);
  const moveStick = { x: 0, y: 0 };
  const lookStick = { x: 0, y: 0 };
  const centred = [false, false];   // fallback axes 4/5 seen at rest (triggers rest at -1)
  let hatSeenAtRest = false;
  let bWasDown = false, lastBTap = -Infinity, reloadWasDown = false, swapWasDown = false;
  let deadzone = 0.15, menuWasDown = false, enterQueued = false;
  let activeIndex = -1, aWasDown = false, viewWasDown = false;

  // Xbox Edge: hand the gamepad to the page instead of the browser's virtual cursor. Until the first
  // press it arrives as key events, because only those let the browser play sound.
  const emulates = 'gamepadInputEmulation' in navigator;
  if (emulates) {
    navigator.gamepadInputEmulation = navigator.userActivation?.hasBeenActive ? 'gamepad' : 'keyboard';
    const handOver = () => { navigator.gamepadInputEmulation = 'gamepad'; };
    addEventListener('keyup', handOver, { once: true });
    addEventListener('pointerup', handOver, { once: true });
  }

  addEventListener('keydown', (e) => {
    // Some Xbox builds also send gamepad buttons as key events.
    if ((e.key && e.key.startsWith('Gamepad')) || (e.keyCode >= 195 && e.keyCode <= 218)) { e.preventDefault(); return; }
    const code = codeOf(e.code);
    if (heard(code)) { e.preventDefault(); return; }
    // Bound keys must not scroll, tab away or open browser menus; browser shortcuts still work.
    if (code === 'Space' || code.startsWith('Arrow') || (!e.ctrlKey && !e.metaKey && ACTIONS.some(([id]) => binds[id] === code))) e.preventDefault();
    if (e.repeat) return;
    if (code === 'Enter') enterQueued = true;
    press(code);
  });
  addEventListener('keyup', (e) => { keys[codeOf(e.code)] = false; });
  addEventListener('blur', () => {
    for (const k in keys) keys[k] = false;
    for (const k in tapped) tapped[k] = false;
    enterQueued = false;
  });

  addEventListener('mousedown', (e) => {
    if (heard(`Mouse${e.button}`)) { e.preventDefault(); return; }
    if (e.target !== canvas) return;
    e.preventDefault();
    press(`Mouse${e.button}`);
    if (document.pointerLockElement !== canvas) {
      try { canvas.requestPointerLock()?.catch?.(() => {}); } catch { /* unsupported */ }
    }
  });
  addEventListener('mouseup', (e) => { keys[`Mouse${e.button}`] = false; if (e.button > 2) e.preventDefault(); });
  addEventListener('wheel', (e) => {
    const code = e.deltaY < 0 ? 'WheelUp' : 'WheelDown';
    if (heard(code) || document.pointerLockElement !== canvas) return;
    press(code);
    keys[code] = false;   // a notch, not something held
  }, { passive: true });
  addEventListener('mousemove', (e) => {
    if (document.pointerLockElement !== canvas && !keys.Mouse0 && !keys.Mouse2) return;
    if (!e.movementX && !e.movementY) return;
    state.mode = 'keyboard/mouse';
    state.lookDX += e.movementX; state.lookDY += e.movementY;
  });
  addEventListener('contextmenu', (e) => e.preventDefault());

  // Radial deadzone, rescaled so output starts at 0, then a response curve.
  function shape(out, x, y) {
    const len = Math.hypot(x, y);
    if (len < deadzone) { out.x = out.y = 0; return; }
    const scaled = Math.pow(Math.min((len - deadzone) / (1 - deadzone), 1), CURVE) / len;
    out.x = x * scaled; out.y = y * scaled;
  }

  const down = (pad, i) => !!pad.buttons[i] && (pad.buttons[i].pressed || pad.buttons[i].value > 0.5);
  const value = (pad, i) => (pad.buttons[i] ? pad.buttons[i].value : 0);

  // POV hat on axes[9]: -1 is up, then clockwise in steps of 2/7; rest is outside -1..1.
  // Trusted only after that rest value is seen, so an ordinary axis at 0 can't press anything.
  function readHat(pad) {
    const v = pad.axes.length > 9 ? pad.axes[9] : NaN;
    if (Math.abs(v) > 1.1) hatSeenAtRest = true;
    return hatSeenAtRest && Math.abs(v) <= 1.05 ? Math.round((v + 1) * 3.5) % 8 : -1;
  }

  function hasInput(pad) {
    for (let i = 0; i < pad.buttons.length; i++) if (down(pad, i)) return true;
    if (readHat(pad) >= 0) return true;
    return Math.hypot(pad.axes[0] || 0, pad.axes[1] || 0) > deadzone ||
      Math.hypot(pad.axes[2] || 0, pad.axes[3] || 0) > deadzone;
  }

  // Fresh snapshot each frame: prefer the pad being used, else keep the last one.
  function readPad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let first = null, previous = null;
    for (let i = 0; i < pads.length; i++) {
      const pad = pads[i];
      if (!pad || !pad.connected) continue;
      if (hasInput(pad)) { activeIndex = pad.index; return pad; }
      if (pad.index === activeIndex) previous = pad;
      first = first || pad;
    }
    return previous || first;
  }

  function readSticks(pad) {
    shape(moveStick, pad.axes[0] || 0, pad.axes[1] || 0);
    shape(lookStick, pad.axes[2] || 0, pad.axes[3] || 0);
    const x = pad.axes[4] || 0, y = pad.axes[5] || 0;
    if (Math.abs(x) < deadzone) centred[0] = true;
    if (Math.abs(y) < deadzone) centred[1] = true;
    if (!lookStick.x && !lookStick.y) shape(lookStick, centred[0] ? x : 0, centred[1] ? y : 0);
  }

  const axis = (pos, neg) => (held(pos) ? 1 : 0) - (held(neg) ? 1 : 0);

  function update() {
    const pad = readPad();
    state.pad = pad;

    const x = axis('right', 'left');
    const y = axis('forward', 'back');
    const len = Math.hypot(x, y) || 1;
    state.moveX = x / len; state.moveY = y / len;
    state.lookX = state.lookY = 0;
    state.A = held('jump'); state.B = held('crouch'); state.X = state.Y = false;
    state.LB = !!keys.KeyQ; state.RB = !!keys.KeyE; state.R3 = held('swap');
    state.L3 = held('sprint');
    state.dpadUp = !!keys.ArrowUp; state.dpadDown = !!keys.ArrowDown;
    state.dpadLeft = !!keys.ArrowLeft; state.dpadRight = !!keys.ArrowRight;
    state.LT = held('aim') ? 1 : 0; state.RT = held('fire') ? 1 : 0;

    let padA = false, viewDown = false, menuDown = false;
    if (pad) {
      if (hasInput(pad)) state.mode = 'gamepad';
      readSticks(pad);
      if (moveStick.x || moveStick.y) { state.moveX = moveStick.x; state.moveY = -moveStick.y; }
      state.lookX = lookStick.x; state.lookY = lookStick.y;
      for (let i = 0; i < pad.buttons.length; i++) if (down(pad, i)) state.lastButton = i;
      padA = down(pad, BUTTONS.A);
      viewDown = down(pad, BUTTONS.VIEW);
      menuDown = down(pad, BUTTONS.MENU);
      for (let i = 0; i < DIGITAL.length; i++) {
        const name = DIGITAL[i];
        state[name] = state[name] || down(pad, BUTTONS[name]);
      }
      const hat = readHat(pad);
      if (hat >= 0) {
        state.dpadUp = state.dpadUp || hat === 7 || hat <= 1;
        state.dpadRight = state.dpadRight || (hat >= 1 && hat <= 3);
        state.dpadDown = state.dpadDown || (hat >= 3 && hat <= 5);
        state.dpadLeft = state.dpadLeft || hat >= 5;
      }
      state.LT = Math.max(state.LT, value(pad, BUTTONS.LT));
      state.RT = Math.max(state.RT, value(pad, BUTTONS.RT));
    }
    state.jumpPressed = !!tapped.jump || (padA && !aWasDown);
    state.confirmPressed = enterQueued || (padA && !aWasDown);
    enterQueued = false;
    aWasDown = padA;
    state.menuPressed = !!tapped.menu || (menuDown && !menuWasDown);
    menuWasDown = menuDown;

    const now = performance.now();
    state.slideTap = false;
    if (state.B && !bWasDown) {
      state.slideTap = now - lastBTap < DOUBLE_TAP;
      lastBTap = state.slideTap ? -Infinity : now;
    }
    bWasDown = state.B;
    const reloadDown = state.X || held('reload');
    state.reloadPressed = reloadDown && !reloadWasDown;
    reloadWasDown = state.use = reloadDown;
    state.swapPressed = state.R3 && !swapWasDown;
    swapWasDown = state.R3;
    const nade = held('grenade') || (!!pad && down(pad, BUTTONS.RB)), tac = held('tactical') || (!!pad && down(pad, BUTTONS.LB));
    state.nadePressed = nade && !state.nade;
    state.nade = nade;
    state.tacPressed = tac && !state.tac;
    state.tac = tac;
    if (tapped.debug || (viewDown && !viewWasDown)) state.toggleDebug = true;
    viewWasDown = viewDown;
    for (const id in tapped) tapped[id] = false;
  }

  function endFrame() { state.lookDX = state.lookDY = 0; state.toggleDebug = false; }

  const setDeadzone = (v) => { deadzone = v; };

  return { state, update, endFrame, setDeadzone };
}
