Satchel Run (repo name: Missouri-Aftermath-, localStorage keys keep the old prefix)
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
  - index.html — page shell, error capture, HUD containers, and the list of JS files with the BUILD number (no exports). Every commit that changes a .js or .css file must change BUILD, and every new JS file must be added to `files`; a replaced asset needs a new file name
  - styles.css — fullscreen layout, debug HUD (no exports)
  - controls.js — keyboard and mouse go through binds.js; exports createControls(canvas) → { state, update(), endFrame(), setDeadzone(v) }; state: mode, moveX, moveY, lookX, lookY, lookDX, lookDY, A, B, X, Y, L3, LT, RT, LB, RB, R3, dpadUp, dpadDown, dpadLeft, dpadRight, jumpPressed, slideTap, reloadPressed, swapPressed (right stick click / V: change shoulders), use (held X / reload key: plant, defuse), menuPressed, confirmPressed, toggleDebug, pad, lastButton
  - player.js — exports createPlayer({ collide }?) → { group, update(dt, input, cameraYaw, cameraPitch), reset(x, z, yaw), health, getState(), muzzle, ammo, hasFired(), resupply(), setGun(gun), setUniform(team), soldier }; collide(position) returns floor height; getState(): grounded, crouching, sprinting, aiming, speed, velY, crouchAmount, sliding, slideAmount, slideKick, stamina, winded, left (gun on the left shoulder), shoulder (0 right to 1 left), peek (leaning, set by peek.js)
  - world.js — exports createWorld(scene, renderer) → { prepare(camera, focus), burn(site, on), collide(position), raycast(origin, dir, max, normal, body?) (true shapes for bullets and sight; `body` for plain boxes that stop people), spawns, nodes, ready }; call prepare once a frame after everything has moved and before drawing: matrices, props, shadows; models, ground, collision; collide returns floor height; ready resolves when every asset is in
  - walls.js — exports createWalls(root); draws every WALLS box and trim.js's extras, merged per material
  - trim.js — exports SKIN { wall skin: [material, metres per repeat] }, dress(block, root); blast walls, razor wire, overpass, factory openings, broken tops, house shells outside the walls
  - sky.js — exports createSky(scene, renderer) → { sun, toSun, ready }; sky photo, the sun light, hall lamps, sunbeams
  - graphics.js — exports createGraphics(canvas, camera, scene) → { renderer, pace(gap), warm(), draw() }; renderer, dynamic resolution, spread-out uploads, one restart after a lost WebGL context; draw() goes through post.js in Ultra
  - materials.js — exports loading (LoadingManager), loaded (promise), FOCUS, REACH, texture(name, { colour, repeat, channels }?) (shrinks to the mode's limit; *_n files are stored as two channels), lit(material, kind: 'street' (asphalt breaking up into userData.under) | 'paint' ?), material(name); shared shading with baked sky light and far sun shadows. If the layout changes, nodes.js and assets/town/light.webp and sun.webp must be re-baked
  - markings.js — exports createMarkings(anisotropy, pixelsPerMetre?) → texture; road lines, tank tracks, scorch marks and bomb-site paint
  - skins.js — exports recipes({ surface, lit, glow, texture }) → { name: () => material }; every arena material by the names used in kit.glb.gz and trim.js
  - smoke.js — exports createSmoke(scene); smoke columns beyond the walls, one draw call
  - nodes.js — exports NODES [{ x, z, y }]; generated bot path nodes for town.js, the last six on the deck
  - match.js — exports GOALS { bomb, tdm }, createMatch(scene, world, player, on) → { score, team, mode, you, over, wait (seconds until the main screen, once over), bomb (set by main.js), everyone, start(team, visible?, mode?), round(), update(dt, crouch), raycast(origin, dir, max), damage(gun, distance), hurt(fighter, amount, team), win(team), nearestEnemy() }; 5v5 in bomb mode or team deathmatch: targets, damage, respawns, score. `on`: shot(…, wall, atYou), playerHurt(by, amount), playerDown, kill, score, over, restart; respawns pick the safest of SPAWNS.all, and favour the side with the bomb
  - main.js — entry point: renderer, scene, camera, over-shoulder camera, tone mapping, debug HUD, 60fps loop (no exports)
  - weapon.js — exports HELD, createWeapon(mine?) → { root, muzzle, gun, hold: { y, z, short }, ammo: { mag, size, reserve, full, reloading, progress, seconds }, setGun(gun), refill() (everything), resupply() (spare ammo), update(dt, trigger, steady, stride, phase, time, reload) → fired }; loads assets/guns.glb
  - effects.js — exports createEffects(scene) → { tracer(from, to, hostile?), impact(point, normal, mark?), popup(point, head, amount), update(dt) }; pools
  - guns.js — exports KINDS, GUNS (40), damageAt(gun, distance, head) → per-pellet damage; every gun's stats, spare ammo (`mags`, `spare`), flash and sound names
  - flash.js — exports createFlash(parent, lamp?) → { setGun(gun), fire(), update(dt) }; per-gun muzzle flash, smoke and light
  - sounds.js — exports createSounds() → { unlock(), blocked(), shot(gun, distance?, side?), reload(seconds), hit(head), wall(distance), footstep(volume, side?), click(), place(name, volume, distance, side), fly(volume, side) (helicopter loop) }; plays assets/sounds/*.mp3
  - menu.js — exports createMenu(root, { onChange, onStart, onTest, onMove }) → { pick: { team, gun, mode }, show(), update(input, dt) → blocksGameInput, isOpen() }; main screen, saved to localStorage
  - settings.js — exports createSettings(root, onChange, onLeave) → { values: { graphics, reticle, colour, look, lookY, ads, deadzone, mouse, invertY }, update(input, dt) → blocksGameInput }; menu overlay, saved to localStorage; the reticle style is a `reticle-*` class on the body and the colour its --reticle variable, drawn in styles.css
  - soldier.js — exports createSoldier(weapon, look?, side?) → { group, contact, pose: { vx, vz, drop, lean, slide, air, raise, pitch, fall, hit, side (0 right to 1 left shoulder), peek }, animate(dt, near?), flash(on), setUniform(team) (swaps to that side's model), act { drop, lean, reach, at } (left-hand work), back(position, rotation) (where a pack sits) }; shared by player and bots: move blending, gun hold, braced aim, crouch/jump/slide posing
  - emblems.js — exports SIDES [[id, name, badge svg]]: blue is the Coalition, red the Insurgency
  - rig.js — exports basis(fingers, thumb, out?), createRig(team, look) → { model, near, far, material, bones, mixer, actions, fists, saved, reach }; loads assets/soldiers/ (Microsoft Rocketbox, MIT): four outfits a side, near and far models, moves idle, walk, jog, run, back, left, right, hit, death
  - ik.js — exports rotateWorld(bone, q), setWorldQuaternion(bone, q), reach(upper, lower, end, target, pole); two-bone IK
  - bots.js — exports createBot(scene, world, { nav, cover }, side, look?) → { raycast(origin, dir, max) → distance, damage(gun, distance) → { head, amount, killed } | null, hurt(amount) → killed, update(dt, foe { position, crouch, health }, onShot(from, to, hitFoe, hitWall, normal, distance), detail?, near?), reset(x, z, lane), setVisible(on), health, position, getSpeed(), getCrouch(), muzzle, weapon, setUniform(team), soldier, assign(x, z, y, urgent, hold, near) }; one bot: body, hitboxes, pose, shooting
  - brain.js — exports createBrain(world, health, nav, cover, side) → { out: { state, sees, face, speed, crouch, shots, wait, strafe }, update(dt, pos, foePos, chestHeight, ammo, foeHealth), reset(x, z, lane), retarget(), burstPause(), assign(…) }, PATROL, ENGAGE, COVER, DOWN, PUSH; bot AI: lanes, deck, cover, flanks
  - cover.js — exports createCover(world) → { out: { x, z, peekX, peekZ, found }, find(pos, playerPos, reach, avoidX?, avoidZ?) → found }; cover and peek spots
  - nav.js — exports createNav(world) → { nodes, links, walkable(ax, az, bx, bz, floor?), nearest(x, z, y?), route(x, z, y, goal, path) → count }; bot path finding, with ramps and the deck
  - health.js — exports createHealth({ maxHp, regenDelay, regenRate }?) → { hp, maxHp, timeSinceDamage, regenerating, damage(amount) → eliminated, update(dt), reset() }; attach to every character
  - bounds.js — exports X0, X1, HALF_Z, MAP { x, z, w, d }, HALL (factory), DECK (overpass), RAMP, RAMP_OPEN, LANES; fixed measurements
  - layout.js — exports createLayout(sizes, swap?, parts?) → { PROPS, WALLS, SOLIDS, solid, put, pair, wall, walls }; places pieces on both halves at once; a solid at an angle carries `spin`, its own frame, which world.js collides and traces in
  - town.js — exports SIZE, PROPS, WALLS, SOLIDS, SITES { blue, red }, SUPPLY [{ x, z }] (ammo points), DROPS, START, RETURN, NO_COVER, BACKDROP, LOOK (files, fog, sunlight); the layout of Misery, the only map
  - ruins.js — exports RUBBLE, buildRuins(layout); the brick houses you can enter
  - arena.js — exports everything from bounds.js, plus PROPS, WALLS, SOLIDS (flags: step = ramp tread, bars = handrail that stops bodies but not bullets), SITES, SUPPLY, DROPS, LOOK, BACKDROP, SPAWNS { blue, red, all }, COVER, rampHeight(x, z)
  - hud.js — exports createHud({ onReload }?) → { health(health), stamina(playerState), ammo(ammo), spread(radius), gunName(name), score(team, enemy), banner(text), feed(by, victim, gun, head), hurt(), marker(head), debug(now, input) }
  - threats.js — exports createThreats(root) → { add(by { position }, amount), update(dt, position, yaw), clear() }; arcs around the crosshair pointing at whoever is shooting you (red hit, amber near miss)
  - quality.js — exports MODES (Performance, High, Ultra), DETECTED, quality (the live values), setQuality(index), onQuality(listener); graphics modes and device detection. The mode changes when the settings menu closes
  - props.js — exports createProps(root, list) → { ready, casters, cull(camera), burn(site, on), outOfSight(position, eye), raycast(origin, dir, best, normal) }; all models from assets/town/kit.glb.gz (gzipped, unpacked in the browser) and supply.glb, with per-copy culling and three detail levels (name, name_lod1, name_lod2 share vertices)
  - shapes.js — exports createShapes() → { add(geometries, items), raycast(origin, dir, best, normal) }; exact ray tests against the models, through a box tree per model
  - shadows.js — exports movers (meshes that move and cast shadows; push new ones here), createShadows(renderer, sun, toSun, still) → { render(focus) }; still shadows are cached, movers drawn on top each frame
  - post.js — exports createPost(renderer, scene, camera) → { render(), setSize(w, h), dispose() }; Ultra only: ambient occlusion and glow
  - legs.js — exports createLegs(world, nav, out) → { goal, moved, scraped, goTo, move, follow, settle, reset, lastLeg() }; bot movement, used by brain.js
  - contact.js — exports shade(); the dark patch under feet
  - bomb.js — the mode called "Return to Sender" on the main screen (id `bomb`); exports PLANT, DEFUSE, FUSE (seconds), createBomb(scene, world, match, on) → { phase, carrier, owner, worker, progress, left, at, seenAt, heli, ready, start(), stop(), update(dt, using, camera) → holds the player still, downed(fighter), canWork(fighter) }; bomb mode rules. phase: off, fly, fall, loose, carried, planted, over. Best of 5: three explosions win
  - squad.js — exports createSquad(world, match) → { direct(bomb) }; what each team's bots do about the bomb
  - helicopter.js — exports createHelicopter(scene) → { group, call(x, z), update(dt) → true when the bag drops, stop(), flying(), hovering(), door(), drop, ready }
  - backpack.js — exports SWING, createBackpack(scene) → { bag, state, release, lie, toss, swing, ride, plant, work, rise, update, show, detail, hide, wear, ready }; the bomb bag, its parachute and the soldier's pick-up, wearing and planting moves
  - explosion.js — exports createExplosion(scene) → { blast(x, y, z), puff(x, y, z, options, must?), update(dt, eye), clear() }; pooled fire, smoke, wreckage, scorch
  - bombhud.js — exports createBombHud(root) → { update(bomb, match, camera, width, height, pad), add, show, pin (markers for others to use) }; markers, timer, prompt
  - supply.js — exports createSupply(bombHud, on) → { progress, nearest, update(dt, player, camera, width, height, free), hide() }; ammo points: marker, prompt and refill
  - peek.js — exports createPeek(world) → { update(dt, player, forward, right, aiming), seen }; leans the player out at a corner when the gun would be blocked; bots aim at `seen`
  - binds.js — exports ACTIONS, binds { action: code }, codeOf, labelOf, rebind(id, code), resetBinds(), listen(callback), heard(code); keyboard and mouse bindings, saved to localStorage
  - keymenu.js — exports createKeyMenu(root) → { show(), close(), update(step, press, back), isOpen() }; the remapping page in settings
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
