Project Rules & Architecture Tech Stack & Targets
- Engine: Vanilla JavaScript (ES Modules) + Three.js (0.170.0 via importmap CDN).
- Build: Zero build tools, zero npm packages, zero bundlers. Must run natively via GitHub Pages.
- Platforms: Locked 60fps target on Xbox Series X (Microsoft Edge, High mode), desktop browsers and iPhone 17 Pro Max (Safari with a controller, Performance mode).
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
  - world.js — exports createWorld(scene, renderer) → { prepare(camera, focus), collide(position), raycast(origin, dir, max, normal, glass?), spawns, nodes, ready }; call prepare once a frame after everything has moved and before drawing: matrices, props, shadows; train windows stop raycasts only when `glass` is true; freight models, ground, collision; collide returns floor height; ready resolves when every asset is in
  - walls.js — exports createWalls(root); walls, hall, deck, ramps, trim and light strips, merged per material
  - sky.js — exports createSky(scene, renderer) → { sun, toSun, ready }; sky photo, the sun light, hall lamps, sunbeams
  - graphics.js — exports createGraphics(canvas, camera, scene) → { renderer, pace(gap), warm(), draw() }; renderer, dynamic resolution, spread-out uploads, one restart after a lost WebGL context; draw() goes through post.js in Ultra
  - materials.js — exports loading (LoadingManager), loaded (promise), FOCUS, REACH, texture(name, { colour, repeat, channels }?) (shrinks to the mode's limit; *_n files are stored as two channels), lit(material, kind: true (ground) | 'paint' ?), material(name); shared shading with baked sky light and far sun shadows. If arena.js changes, assets/arena/light.webp and sun.webp must be re-baked
  - markings.js — exports createMarkings(anisotropy, pixelsPerMetre?) → texture; painted lines, arrows and hazard boxes on the yard
  - nodes.js — exports NODES [{ x, z, y }]; generated bot path nodes for arena.js, the last six on the deck
  - match.js — exports GOAL, createMatch(scene, world, player, on) → { score, team, you, over, everyone, start(team, visible?), update(dt, crouch), raycast(origin, dir, max), damage(gun, distance), nearestEnemy() }; 5v5 team deathmatch: targets, damage, respawns. `on`: shot, shot(…, wall, atYou), playerHurt(by, amount), playerDown, kill, score, over, restart; respawns pick the safest of SPAWNS.all
  - main.js — entry point: renderer, scene, camera, over-shoulder camera, tone mapping, debug HUD, 60fps loop (no exports)
  - weapon.js — exports HELD, createWeapon(lamp?) → { root, muzzle, gun, hold: { y, z, short }, ammo: { mag, size, reserve, reloading, progress, seconds }, setGun(gun), refill(), update(dt, trigger, steady, stride, phase, time, reload) → fired }; loads assets/guns.glb
  - effects.js — exports createEffects(scene) → { tracer(from, to, hostile?), impact(point, normal, mark?), popup(point, head, amount), update(dt) }; pools
  - guns.js — exports KINDS, GUNS (40), damageAt(gun, distance, head) → per-pellet damage; every gun's stats, flash and sound names
  - flash.js — exports createFlash(parent, lamp?) → { setGun(gun), fire(), update(dt) }; per-gun muzzle flash, smoke and light
  - sounds.js — exports createSounds() → { unlock(), blocked(), shot(gun, distance?, side?), reload(seconds), hit(head), wall(distance), footstep(volume, side?), click() }; plays assets/sounds/*.mp3
  - menu.js — exports createMenu(root, { onChange, onStart, onTest, onMove }) → { pick: { team, gun }, show(), update(input, dt) → blocksGameInput, isOpen() }; main screen, saved to localStorage
  - settings.js — exports createSettings(root, onChange, onLeave) → { values: { graphics, look, lookY, ads, deadzone, mouse, invertY }, update(input, dt) → blocksGameInput }; menu overlay, saved to localStorage
  - soldier.js — exports createSoldier(weapon, look?) → { group, contact, pose: { vx, vz, drop, lean, slide, air, raise, pitch, fall, hit }, animate(dt, near?), flash(on), setUniform(team) }; shared by player and bots: move blending, gun hold, braced aim, crouch/jump/slide posing
  - rig.js — exports LOOKS (4), UNIFORMS, basis(fingers, thumb, out?), createRig(look) → { model, near, far, material, tint, bones, mixer, actions, fists, saved, reach }; loads assets/soldiers/ (Microsoft Rocketbox, MIT): near and far models, team colour by mask, moves idle, walk, jog, run, back, left, right, hit, death
  - ik.js — exports rotateWorld(bone, q), setWorldQuaternion(bone, q), reach(upper, lower, end, target, pole); two-bone IK
  - bots.js — exports createBot(scene, world, { nav, cover }, side, look?) → { raycast(origin, dir, max) → distance, damage(gun, distance) → { head, amount, killed } | null, hurt(amount) → killed, update(dt, foe { position, crouch, health }, onShot(from, to, hitFoe, hitWall, normal, distance), detail?, near?), reset(x, z, lane), setVisible(on), health, position, getSpeed(), getCrouch(), muzzle, weapon, setUniform(team) }; one bot: body, hitboxes, pose, shooting
  - brain.js — exports createBrain(world, health, nav, cover, side) → { out: { state, sees, face, speed, crouch, shots, wait, strafe }, update(dt, pos, foePos, chestHeight, ammo, foeHealth), reset(x, z, lane), retarget(), burstPause() }, PATROL, ENGAGE, COVER, DOWN, PUSH; bot AI: lanes, deck, cover, flanks
  - cover.js — exports createCover(world) → { out: { x, z, peekX, peekZ, found }, find(pos, playerPos, reach, avoidX?, avoidZ?) → found }; cover and peek spots
  - nav.js — exports createNav(world) → { nodes, links, walkable(ax, az, bx, bz, floor?), nearest(x, z, y?), route(x, z, y, goal, path) → count }; bot path finding, with ramps and the deck
  - health.js — exports createHealth({ maxHp, regenDelay, regenRate }?) → { hp, maxHp, timeSinceDamage, regenerating, damage(amount) → eliminated, update(dt), reset() }; attach to every character
  - arena.js — exports X0, X1, HALF_Z, MAP { x, z, w, d }, HALL, DECK, RAMP, RAMP_OPEN, TANKS, PROPS, WALLS, SOLIDS, SPAWNS { blue, red, all }, LANES, COVER, rampHeight(x, z); mirrored Freight Yard layout data
  - hud.js — exports createHud({ onReload }?) → { health(health), stamina(playerState), ammo(ammo), spread(radius), gunName(name), score(team, enemy), banner(text), feed(by, victim, gun, head), hurt(), marker(head), debug(now, input) }
  - threats.js — exports createThreats(root) → { add(by { position }, amount), update(dt, position, yaw), clear() }; arcs around the crosshair pointing at whoever is shooting you (red hit, amber near miss)
  - train.js — exports CARS [{ z, s }], trainSolids(), trainFloor(x, z) → floor height, furnish(block); the four walk-in train cars: collision, floors, interiors (solids may carry flags glass, over, floor)
  - quality.js — exports MODES (Performance, High, Ultra), DETECTED, quality (the live values), setQuality(index), onQuality(listener); graphics modes and device detection. The mode changes when the settings menu closes
  - props.js — exports createProps(root, list) → { ready, casters, cull(camera), outOfSight(position, eye) }; all freight from kit.glb, with per-copy culling and three detail levels (name, name_lod1, name_lod2 share vertices)
  - shadows.js — exports movers (meshes that move and cast shadows; push new ones here), createShadows(renderer, sun, toSun, still) → { render(focus) }; still shadows are cached, movers drawn on top each frame
  - post.js — exports createPost(renderer, scene, camera) → { render(), setSize(w, h), dispose() }; Ultra only: ambient occlusion and glow
  - (Add filename.js — exports ... whenever a new file is created)
60 FPS Performance & Game Quality Guardrails
- Renderer Caps: Clamp renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2)), set antialias: true and powerPreference: 'high-performance'. Use at most 1 shadow-casting directional light (1024x1024 shadow map max) and avoid heavy post-processing passes. Exception: Ultra mode only (top-end PCs) may go past the pixel ratio, shadow size and post-processing caps, as set in quality.js.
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
