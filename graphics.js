// The renderer and its safety net: a pixel budget, uploads spread out behind the loading screen,
// resolution that drops when frames are slow, and a restart in low quality if the graphics chip gives up.
import * as THREE from 'three';

const KEY = 'missouri-aftermath-low';
const read = () => { try { return sessionStorage.getItem(KEY) === '1'; } catch { return false; } };
export const LOW = read();
const BUDGET = LOW ? 1280 * 720 : 1920 * 1080 * 1.25;   // most pixels ever drawn, whatever the screen

export function createGraphics(canvas, camera) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = !LOW;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;

  // A lost context leaves a blank white canvas. Start over once, lighter; if that fails too, say so.
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    if (LOW) { document.getElementById('hud-error').textContent = 'Graphics stopped: this device ran out of graphics memory. Close other tabs or apps and reload.'; return; }
    try { sessionStorage.setItem(KEY, '1'); } catch { return; }
    location.reload();
  });

  let sharpness = 1, slow = 0, counted = 0;
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2, Math.sqrt(BUDGET / (w * h))) * sharpness);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);
  resize();

  // Resolution steps down a notch when the frame rate keeps missing 60, never up again mid-session.
  function pace(gap) {
    if (gap > 200) return;   // a pause, not a slow frame
    counted++;
    if (gap > 20) slow++;
    if (counted < 120) return;
    if (slow > 30 && sharpness > 0.55) { sharpness -= 0.12; resize(); }
    counted = slow = 0;
  }

  // Shaders first, then a few textures a frame, so no single frame has to do everything.
  async function warm(scene) {
    await renderer.compileAsync(scene, camera);
    const textures = new Set();
    scene.traverse((o) => [o.material].flat().forEach((m) => { if (m) for (const key in m) if (m[key]?.isTexture) textures.add(m[key]); }));
    let n = 0;
    for (const t of textures) {
      if (!t.image) continue;
      renderer.initTexture(t);
      if (++n % 3 === 0) await new Promise((next) => requestAnimationFrame(next));
    }
  }
  return { renderer, pace, warm };
}
