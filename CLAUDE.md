Project Rules & Architecture Tech Stack & Targets
- Engine: Vanilla JavaScript (ES Modules) + Three.js (0.170.0 via importmap CDN).
- Build: Zero build tools, zero npm packages, zero bundlers. Must run natively via GitHub Pages.
- Platforms: Locked 60fps target on Xbox Series X (Microsoft Edge) and desktop browsers.
- Controls: Universal input centralized in controls.js supporting Xbox Gamepad API (primary, radial deadzone), and Keyboard/Mouse only. No touch controls.
Flexible File Structure (Grow as needed)
- Keep all JS modules flat at the repo root (next to controls.js and main.js)—do not create nested src/ folders unless explicitly asked.
- Keep code modular: split new systems into small, separate ES module files (under ~300 lines each) rather than bloating one file.
- Reuse existing helpers (scene, camera, controls, audio) instead of duplicating logic.
- Current Files (always list exact exports so files don't need to be re-read):
  - index.html — page shell, importmap (three, three/addons/), error capture, HUD containers (no exports)
  - styles.css — fullscreen layout, debug HUD (no exports)
  - controls.js — exports createControls(canvas) → { state, update(), endFrame(), setDeadzone(v) }; state: mode, moveX, moveY, lookX, lookY, lookDX, lookDY, A, B, X, Y, L3, LT, RT, LB, RB, R3, dpadUp, dpadDown, dpadLeft, dpadRight, jumpPressed, slideTap, reloadPressed, menuPressed, confirmPressed, toggleDebug, pad, lastButton
  - player.js — exports createPlayer({ collide }?) → { group, update(dt, input, cameraYaw, cameraPitch), reset(x, z, yaw), health, getState(), muzzle, ammo, hasFired(), setGun(gun), setUniform(team) }; collide(position) returns floor height; getState(): grounded, crouching, sprinting, aiming, speed, velY, crouchAmount, sliding, slideAmount, slideKick, stamina, winded
  - world.js — exports createWorld(scene) → { update(dt, focus), dispose(), collide(position), raycast(origin, dir, max, normal), spawns, nodes }; arena rendering, sky, fog, lights and collision; collide returns floor height
  - main.js — entry point: renderer, scene, camera, over-shoulder camera, tone mapping, debug HUD, 60fps loop (no exports)
  - weapon.js — exports HELD, createWeapon() → { root, muzzle, gun, hold: { y, z, short }, ammo: { mag, size, reserve, reloading, progress, seconds }, setGun(gun), refill(), update(dt, trigger, steady, stride, phase, time, reload) → fired }; loads assets/guns.glb
  - effects.js — exports createEffects(scene) → { tracer(from, to, hostile?), impact(point, normal, mark?), popup(point, head, amount), update(dt) }; pools
  - guns.js — exports KINDS, GUNS (40), damageAt(gun, distance, head) → per-pellet damage; every gun's stats, flash and sound names
  - flash.js — exports createFlash(parent) → { setGun(gun), fire(), update(dt) }; per-gun muzzle flash, smoke and light
  - sounds.js — exports createSounds() → { unlock(), shot(gun, distance?), reload(seconds), hit(head), wall(distance), footstep(volume), click() }; plays assets/sounds/*.mp3
  - menu.js — exports createMenu(root, { onChange, onStart, onTest, onMove }) → { pick: { team, gun }, show(), update(input, dt) → blocksGameInput, isOpen() }; main screen, saved to localStorage
  - settings.js — exports createSettings(root, onChange, onLeave) → { values: { look, ads, deadzone, mouse, invertY }, update(input, dt) → blocksGameInput }; menu overlay, saved to localStorage
  - soldier.js — exports UNIFORMS, createSoldier(weapon) → { group, contact, pose: { vx, vz, drop, lean, slide, air, raise, pitch, fall, hit }, animate(dt), flash(on), setUniform(team) }; rigged assets/soldier.glb shared by player and bot: clip blending, rifle hold, crouch/jump/slide posing
  - ik.js — exports rotateWorld(bone, q), setWorldQuaternion(bone, q), reach(upper, lower, end, target, pole); two-bone IK
  - bots.js — exports createBots(scene, world) → { raycast(origin, dir, max) → distance, damage(gun, distance) → { head, amount, killed } | null, update(dt, playerPos, crouchAmount, onShot(from, to, hitPlayer, hitWall, normal, distance), playerHealth), reset(), health, position, getSpeed(), weapon, setUniform(team) }; the single duel bot: body, hitboxes, pose, shooting
  - brain.js — exports createBrain(world, health) → { out: { state, sees, face, speed, crouch, shots, wait, strafe }, update(dt, pos, playerPos, chestHeight, ammo, playerHealth), reset(), burstPause() }, PATROL, ENGAGE, COVER, DOWN, PUSH; duel bot AI
  - cover.js — exports createCover(world) → { out: { x, z, peekX, peekZ, found }, find(pos, playerPos, reach, avoidX?, avoidZ?) → found }; cover and peek spots
  - nav.js — exports createNav(world) → { nodes, links, walkable(ax, az, bx, bz), nearest(x, z), route(x, z, goal, path) → count }; bot path finding
  - health.js — exports createHealth({ maxHp, regenDelay, regenRate }?) → { hp, maxHp, timeSinceDamage, regenerating, damage(amount) → eliminated, update(dt), reset() }; attach to every character
  - arena.js — exports HALF, SPAWNS, BOXES, NODES; mirrored arena layout data
  - textures.js — exports createTextures() → { floor, wall, wallBump, metal, ribs, wood, woodBump }; procedural canvas textures
  - hud.js — exports createHud({ onReload }?) → { health(health), stamina(playerState), ammo(ammo), spread(radius), gunName(name), score(you, bot, banner?), hurt(), marker(head), debug(now, input) }
  - (Add filename.js — exports ... whenever a new file is created)
60 FPS Performance & Game Quality Guardrails
- Renderer Caps: Clamp renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2)), set antialias: false and powerPreference: 'high-performance'. Use at most 1 shadow-casting directional light (1024x1024 shadow map max) and avoid heavy post-processing passes.
- Zero Loop Allocations: Reuse THREE.Vector3, THREE.Quaternion, THREE.Matrix4, and THREE.Box3 outside requestAnimationFrame loops—never instantiate objects inside per-frame updates.
- Instancing & Pooling: Use THREE.InstancedMesh for repeated world props/tiles and object-pool temporary effects (projectiles, particles, decals) with strict max caps.
- Zero External Assets: Never reference external image, audio, or model URLs that can 404 or violate CORS. Use procedural CanvasTexture, Three.js geometries, Web Audio API synthesis (unlocked on first user input), or local ./assets/ paths only.
- Built-in Debug Overlay: Maintain a toggleable lightweight HUD corner readout (FPS, active input mode, and window.onerror message capture) for console testing.
Security & Assets
- Never put any API keys, tokens, or live ElevenLabs/Meshy fetch calls in the client-side game code.
- Always generate static .mp3/.glb assets, commit them into the repo under /assets, and load them locally with Three.js.
- Before calling Meshy or ElevenLabs to generate any asset, always state the exact credit cost and wait for my explicit approval.
Bulletproof Token-Saving Rules
1. Single Atomic Commit to main: Batch all file creations and surgical edits for a prompt into one single commit directly on main—never make multiple commits per turn and never print code blocks or // BEFORE / // AFTER snippets in chat.
2. Read Only What You Edit, Never Guess: Only inspect the specific file(s) being modified (never scan or grep the entire repo). Never guess existing variable, property, or function names—check the exact target file or Current Files map first so edits never break the build.
3. Plan Major Features First: If a request touches 3+ files or introduces a new core system, output a 3–5 bullet plan first and wait for my approval before committing code.
4. Keep File Map Current: Whenever adding a file or changing its exports, update the Current Files list in CLAUDE.md inside that same single commit.
5. One-Sentence Replies: Reply with only a 1-sentence summary of what was committed—no code blocks, recaps, or filler unless I explicitly ask to inspect code.
