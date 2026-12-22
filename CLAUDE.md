# Project Rules & Architecture

## Tech Stack & Targets
- **Engine:** Vanilla JavaScript (ES Modules) + Three.js (`0.170.0` via `importmap` CDN).
- **Build:** Zero build tools, zero npm packages, zero bundlers. Must run natively via GitHub Pages.
- **Platforms:** Locked 60fps target on Xbox Series X (Microsoft Edge), iPhone/Android mobile, and desktop browsers.
- **Controls:** Universal input centralized in `controls.js` supporting Xbox Gamepad API (primary, radial deadzone), Keyboard/Mouse, and Mobile Touch (auto-hidden when gamepad is active).

## Flexible File Structure (Grow as needed)
- Keep code modular: split new systems into small, separate ES module files (under ~300 lines each) rather than bloating one file.
- Before creating a new file, check existing files so you reuse shared helpers (input, scene, audio, loop) instead of duplicating them.
- **Current Files:**
  - *(Add a 1-line bullet here whenever a new file is created)*

## 60 FPS Performance & Engine Guardrails
- **Renderer Caps:** Clamp `renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))`, set `antialias: false` and `powerPreference: 'high-performance'`. Use at most 1 shadow-casting directional light (`1024x1024` shadow map max) and avoid expensive post-processing passes.
- **Zero Loop Allocations:** Reuse `THREE.Vector3`, `THREE.Quaternion`, `THREE.Matrix4`, and `THREE.Box3` outside `requestAnimationFrame` loops—never instantiate objects inside per-frame updates.
- **Instancing & Pooling:** Use `THREE.InstancedMesh` for repeated world props/tiles and object-pool temporary effects (projectiles, particles, decals) with strict max caps.
- **Zero External Assets:** Never reference external image, audio, or model URLs that can 404 or violate CORS. Use procedural `CanvasTexture`, Three.js geometries, Web Audio API synthesis (unlocked on first user input), or local `./assets/` paths only.
- **Built-in Debug Overlay:** Maintain a toggleable lightweight HUD corner readout (`FPS`, active input mode, and `window.onerror` message capture) for console/mobile testing.

## Strict Output Rules (Save tokens)
1. **Commit directly to `main`:** When creating or editing files, apply surgical edits and commit them directly to the `main` branch via GitHub rather than printing full files or `// BEFORE` / `// AFTER` blocks in chat.
2. **Only read files I attach or mention.** Never scan or grep the entire repo unless I explicitly ask you to hunt a bug.
3. **Plan multi-file changes first:** If a task touches 3+ files or adds a major feature, reply with a 3–5 bullet plan first and wait for my approval before committing code.
4. **Update File List:** Whenever you add a new file, update the `Current Files` list above in the same commit.
5. **No fluff:** Reply with only a 1-sentence summary of what you committed—no code blocks or long explanations unless I ask to see the code.
