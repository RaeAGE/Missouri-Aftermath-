// Keyboard and mouse bindings: which key does what, saved to localStorage. Read by controls.js, changed in keymenu.js.
const KEY = 'missouri-aftermath-keys';
export const ACTIONS = [
  ['forward', 'Move Forward', 'KeyW'], ['back', 'Move Back', 'KeyS'], ['left', 'Move Left', 'KeyA'], ['right', 'Move Right', 'KeyD'],
  ['sprint', 'Sprint', 'Shift'], ['jump', 'Jump', 'Space'], ['crouch', 'Crouch / Slide', 'KeyC'],
  ['fire', 'Fire', 'Mouse0'], ['aim', 'Aim', 'Mouse2'], ['reload', 'Reload / Plant / Defuse', 'KeyR'], ['swap', 'Swap Shoulder', 'KeyV'],
  ['grenade', 'Throw Grenade', 'KeyG'], ['tactical', 'Throw Flash / Smoke', 'KeyF'],
  ['menu', 'Settings', 'KeyP'], ['debug', 'FPS Readout', 'Backquote'],
];
const LABELS = {
  Mouse0: 'Left Mouse', Mouse1: 'Middle Mouse', Mouse2: 'Right Mouse', Mouse3: 'Mouse 4', Mouse4: 'Mouse 5', WheelUp: 'Wheel Up', WheelDown: 'Wheel Down',
  Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', CapsLock: 'Caps Lock',
};
// Left and right Shift, Ctrl and Alt count as one key.
export const codeOf = (code) => code.replace(/^(Shift|Control|Alt|Meta)(Left|Right)$/, '$1');
export const labelOf = (code) => LABELS[code] ?? code.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num ').replace(/^Arrow/, 'Arrow ').replace(/^Control$/, 'Ctrl');

const defaults = () => Object.fromEntries(ACTIONS.map(([id, , code]) => [id, code]));
export const binds = defaults();   // action → code
try {
  const saved = JSON.parse(localStorage.getItem(KEY)) || {};
  for (const [id] of ACTIONS) if (typeof saved[id] === 'string') binds[id] = saved[id];
  // An action added since the keys were saved must not land on one already in use.
  const used = (code, id) => ACTIONS.some(([other]) => other !== id && binds[other] === code);
  for (const [id] of ACTIONS) if (!saved[id] && used(binds[id], id)) binds[id] = ['KeyV', 'KeyX', 'KeyZ', 'KeyT', 'KeyB', 'KeyG', 'KeyH', 'KeyF', 'KeyQ', 'KeyE', 'KeyN', 'KeyM'].find((code) => !used(code, id)) ?? binds[id];
} catch { /* storage blocked or corrupt: keep defaults */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(binds)); } catch { /* not saved */ } };

// Gives an action a new key. If another action had that key, the two swap, so nothing is left without one.
export function rebind(id, code) {
  const taken = ACTIONS.find(([other]) => other !== id && binds[other] === code);
  if (taken) binds[taken[0]] = binds[id];
  binds[id] = code;
  save();
}
export function resetBinds() { Object.assign(binds, defaults()); save(); }

// While someone is choosing a key, the next press goes here instead of to the game.
let listener = null;
export function listen(callback) { listener = callback; }
export function heard(code) {
  if (!listener) return false;
  const tell = listener;
  listener = null;
  tell(code);
  return true;
}
