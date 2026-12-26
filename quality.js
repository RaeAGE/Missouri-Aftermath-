// The three graphics modes, and which one a device starts with. The choice itself is a row in settings.js.
const KEY = 'missouri-aftermath-settings';

// ratio: pixels drawn per screen point. floor: how far resolution may drop when frames are slow.
// texture: longest side of any picture. lean: cheaper shadow edges and ground. detail: metres at which
// props swap to their lighter models, and soldiers to theirs. shadow: map size, half width, fade (metres).
export const MODES = [
  {
    name: 'Performance', texture: 1024, anisotropy: 4, lean: true, floor: 0.75, detail: [12, 34], soldier: 13, effects: false,
    shadow: { size: 1024, reach: 22, fade: [15, 20] },
    ratio: (w, h, screen) => Math.min(screen, 2, Math.sqrt(1.3e6 / (w * h))),
  },
  {
    name: 'High', texture: 2048, anisotropy: 16, lean: false, floor: 0.86, detail: [24, 60], soldier: 24, effects: false,
    shadow: { size: 1024, reach: 22, fade: [15, 20] },
    ratio: (w, h, screen) => Math.min(screen, 2),
  },
  {
    name: 'Ultra', texture: 4096, anisotropy: 16, lean: false, floor: 0.9, detail: [70, 200], soldier: 80, effects: true,
    shadow: { size: 4096, reach: 44, fade: [34, 42] },
    ratio: (w, h, screen) => Math.min(3, Math.max(screen, Math.min(1.5, Math.sqrt(8.3e6 / (w * h))))),
  },
];

// Phones and tablets start on Performance, computers with a top graphics card on Ultra, the rest on High.
function detect() {
  const agent = navigator.userAgent;
  if (/iPhone|iPad|iPod|Android/i.test(agent) || (/Macintosh/.test(agent) && navigator.maxTouchPoints > 1)) return 0;
  if (/Xbox/i.test(agent)) return 1;
  try {
    const gl = document.createElement('canvas').getContext('webgl'), info = gl.getExtension('WEBGL_debug_renderer_info');
    const card = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '';
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    if (/RTX\s*(40[789]0|50[789]0)|RX\s*(7[89]\d0|90[67]0)|Apple M\d+ (Max|Ultra)/i.test(card)) return 2;
  } catch { /* no graphics information: stay with the middle mode */ }
  return 1;
}
export const DETECTED = detect();

let current = DETECTED;
try {
  const saved = JSON.parse(localStorage.getItem(KEY))?.graphics;
  if (MODES[saved]) current = saved;
} catch { /* storage blocked: use the detected mode */ }

// The mode in use; its values change in place.
export const quality = { ...MODES[current] };
const listeners = [];
export const onQuality = (listener) => { listeners.push(listener); };
export function setQuality(mode) {
  if (mode === current || !MODES[mode]) return;
  current = mode;
  Object.assign(quality, MODES[mode]);
  for (const listener of listeners) listener();
}
