// Universal input: Xbox gamepad (primary), keyboard/mouse, touch.
const DEADZONE = 0.15;
const CURVE = 1.6;          // >1 gives finer control near the centre
const STICK_RADIUS = 60;
const BUTTONS = { A: 0, B: 1, X: 2, Y: 3, LT: 6, RT: 7, VIEW: 8, L3: 10 };

export function createControls(canvas) {
  const state = {
    mode: 'keyboard/mouse',
    moveX: 0, moveY: 0,       // -1..1, +Y is forward
    lookX: 0, lookY: 0,       // stick rate, -1..1
    lookDX: 0, lookDY: 0,     // mouse pixels since last endFrame()
    A: false, B: false, X: false, Y: false, L3: false, LT: 0, RT: 0,
    toggleDebug: false,
  };
  const keys = Object.create(null);
  const mouse = { left: false, right: false };
  const sticks = [
    { el: document.getElementById('stick-move'), id: null, x: 0, y: 0, cx: 0, cy: 0 },
    { el: document.getElementById('stick-look'), id: null, x: 0, y: 0, cx: 0, cy: 0 },
  ];
  const touchRoot = document.getElementById('touch');
  const jumpBtn = document.getElementById('btn-jump');
  const padStick = { x: 0, y: 0 };
  let touchJump = false, viewWasDown = false;

  // Xbox Edge: hand the gamepad to the page instead of the browser's virtual cursor.
  if ('gamepadInputEmulation' in navigator) navigator.gamepadInputEmulation = 'gamepad';

  function setMode(mode) {
    if (state.mode === mode) return;
    state.mode = mode;
    touchRoot.hidden = mode !== 'touch';
    if (mode !== 'touch') { sticks.forEach(resetStick); touchJump = false; }
  }
  if (matchMedia('(pointer: coarse)').matches) setMode('touch');

  addEventListener('keydown', (e) => {
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    if (e.code === 'Backquote' && !e.repeat) state.toggleDebug = true;
    keys[e.code] = true;
    setMode('keyboard/mouse');
  });
  addEventListener('keyup', (e) => { keys[e.code] = false; });
  addEventListener('blur', () => {
    for (const k in keys) keys[k] = false;
    mouse.left = mouse.right = touchJump = false;
    sticks.forEach(resetStick);
  });

  function resetStick(s) {
    s.id = null; s.x = s.y = 0;
    s.el.firstElementChild.style.transform = '';
  }
  function moveStick(s, e) {
    let dx = e.clientX - s.cx, dy = e.clientY - s.cy;
    const len = Math.hypot(dx, dy);
    if (len > STICK_RADIUS) { dx *= STICK_RADIUS / len; dy *= STICK_RADIUS / len; }
    s.x = dx / STICK_RADIUS; s.y = dy / STICK_RADIUS;
    s.el.firstElementChild.style.transform = `translate(${dx}px, ${dy}px)`;
  }

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (e.pointerType === 'touch') {
      setMode('touch');
      // Left half drives movement, right half drives the camera.
      const s = sticks[e.clientX < innerWidth / 2 ? 0 : 1];
      if (s.id !== null) return;
      const r = s.el.getBoundingClientRect();
      s.id = e.pointerId; s.cx = r.left + r.width / 2; s.cy = r.top + r.height / 2;
      moveStick(s, e);
    } else {
      setMode('keyboard/mouse');
      if (e.button === 0) mouse.left = true;
      if (e.button === 2) mouse.right = true;
      try { canvas.requestPointerLock()?.catch?.(() => {}); } catch { /* unsupported */ }
    }
  });
  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') {
      for (const s of sticks) if (s.id === e.pointerId) moveStick(s, e);
    } else if (document.pointerLockElement === canvas || mouse.left || mouse.right) {
      setMode('keyboard/mouse');
      state.lookDX += e.movementX; state.lookDY += e.movementY;
    }
  });
  function release(e) {
    if (e.pointerType !== 'touch') {
      if (e.button === 0) mouse.left = false;
      if (e.button === 2) mouse.right = false;
      return;
    }
    for (const s of sticks) if (s.id === e.pointerId) resetStick(s);
  }
  addEventListener('pointerup', release);
  addEventListener('pointercancel', release);
  jumpBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); touchJump = true; });
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) jumpBtn.addEventListener(type, () => { touchJump = false; });
  for (const type of ['contextmenu', 'gesturestart', 'dblclick', 'touchmove']) {
    document.addEventListener(type, (e) => e.preventDefault(), { passive: false });
  }

  // Radial deadzone, rescaled so output starts at 0, then a response curve.
  function shapeStick(x, y) {
    const len = Math.hypot(x, y);
    if (len < DEADZONE) { padStick.x = padStick.y = 0; return padStick; }
    const scaled = Math.pow(Math.min((len - DEADZONE) / (1 - DEADZONE), 1), CURVE) / len;
    padStick.x = x * scaled; padStick.y = y * scaled;
    return padStick;
  }

  function firstPad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (let i = 0; i < pads.length; i++) if (pads[i] && pads[i].connected) return pads[i];
    return null;
  }
  const down = (pad, i) => !!pad.buttons[i] && (pad.buttons[i].pressed || pad.buttons[i].value > 0.5);
  const value = (pad, i) => (pad.buttons[i] ? pad.buttons[i].value : 0);
  const padActive = (pad) =>
    Math.hypot(pad.axes[0] || 0, pad.axes[1] || 0) > DEADZONE ||
    Math.hypot(pad.axes[2] || 0, pad.axes[3] || 0) > DEADZONE ||
    pad.buttons.some((b) => b.pressed || b.value > 0.2);

  addEventListener('gamepadconnected', () => setMode('gamepad'));
  addEventListener('gamepaddisconnected', () => {
    if (!firstPad()) setMode(matchMedia('(pointer: coarse)').matches ? 'touch' : 'keyboard/mouse');
  });

  const axis = (pos, alt, neg, alt2) => (keys[pos] || keys[alt] ? 1 : 0) - (keys[neg] || keys[alt2] ? 1 : 0);

  function update() {
    const pad = firstPad();
    if (pad && padActive(pad)) setMode('gamepad');

    state.moveX = state.moveY = state.lookX = state.lookY = 0;
    state.A = state.B = state.X = state.Y = state.L3 = false;
    state.LT = state.RT = 0;

    const viewDown = !!pad && down(pad, BUTTONS.VIEW);
    if (viewDown && !viewWasDown) state.toggleDebug = true;
    viewWasDown = viewDown;

    if (state.mode === 'gamepad' && pad) {
      let s = shapeStick(pad.axes[0] || 0, pad.axes[1] || 0);
      state.moveX = s.x; state.moveY = -s.y;
      s = shapeStick(pad.axes[2] || 0, pad.axes[3] || 0);
      state.lookX = s.x; state.lookY = s.y;
      state.A = down(pad, BUTTONS.A); state.B = down(pad, BUTTONS.B);
      state.X = down(pad, BUTTONS.X); state.Y = down(pad, BUTTONS.Y);
      state.L3 = down(pad, BUTTONS.L3);
      state.LT = value(pad, BUTTONS.LT); state.RT = value(pad, BUTTONS.RT);
    } else if (state.mode === 'touch') {
      state.moveX = sticks[0].x; state.moveY = -sticks[0].y;
      state.lookX = sticks[1].x; state.lookY = sticks[1].y;
      state.A = touchJump;
    } else {
      const x = axis('KeyD', 'ArrowRight', 'KeyA', 'ArrowLeft');
      const y = axis('KeyW', 'ArrowUp', 'KeyS', 'ArrowDown');
      const len = Math.hypot(x, y) || 1;
      state.moveX = x / len; state.moveY = y / len;
      state.A = !!keys.Space; state.B = !!keys.KeyC; state.X = !!keys.KeyE; state.Y = !!keys.KeyQ;
      state.L3 = !!(keys.ShiftLeft || keys.ShiftRight);
      state.LT = mouse.right ? 1 : 0; state.RT = mouse.left ? 1 : 0;
    }
  }

  function endFrame() { state.lookDX = state.lookDY = 0; state.toggleDebug = false; }

  return { state, update, endFrame };
}
