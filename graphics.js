// The renderer and its safety net: uploads spread out behind the loading screen, resolution that
// drops when frames are slow, and one restart if the graphics chip gives up.
import * as THREE from 'three';
import { onQuality, quality } from './quality.js';

const KEY = 'missouri-aftermath-restarted';
const restarted = () => { try { return sessionStorage.getItem(KEY) === '1'; } catch { return true; } };

export function createGraphics(canvas, camera, scene) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;

  // A lost context leaves a blank white canvas. Start over once; if it happens again, say so.
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    if (restarted()) { document.getElementById('hud-error').textContent = 'Graphics stopped: this device ran out of graphics memory. Close other tabs or apps and reload.'; return; }
    try { sessionStorage.setItem(KEY, '1'); } catch { return; }
    location.reload();
  });

  let post = null;   // Ultra's extra passes
  let sharpness = 1, slow = 0, counted = 0;
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setPixelRatio(quality.ratio(w, h, window.devicePixelRatio) * sharpness);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    post?.setSize(w, h);
  }
  async function setup() {
    sharpness = 1;
    if (!quality.effects) { post?.dispose(); post = null; }
    else if (!post) {
      const { createPost } = await import('./post.js');
      if (quality.effects) post ??= createPost(renderer, scene, camera);
    }
    resize();
  }
  addEventListener('resize', resize);
  resize();
  const begun = setup();
  onQuality(setup);
  const draw = () => (post ? post.render() : renderer.render(scene, camera));

  // Resolution steps down a notch when the frame rate keeps missing 60, never up again mid-session.
  function pace(gap) {
    if (gap > 200) return;   // a pause, not a slow frame
    counted++;
    if (gap > 20) slow++;
    if (counted < 120) return;
    if (slow > 30 && sharpness > quality.floor) { sharpness -= 0.05; resize(); }
    counted = slow = 0;
  }

  // Shaders first, then a few textures a frame, so no single frame has to do everything.
  async function warm() {
    await begun;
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
  return { renderer, pace, warm, draw };
}
