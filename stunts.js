// The slide and the jump: which clip plays, how strongly and at what moment. Shared by player and bots.
const DOWN = 0.24, UP = 0.36, FADE = 0.14;      // seconds to drop, to get up, and to melt back into running
const DROP = [0.05, 0.47], RISE = [0.12, 0.5];   // the parts of the clips used, in seconds
const TAKEOFF = 9.8, FALL = 11.5, LAND = 0.5;    // speeds up and down that count as a full jump; seconds to land
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);

export function createStunts() {
  // `clips`: weight and time of each. `slide`, `air` and `land` are the totals for each kind.
  const clip = () => ({ weight: 0, at: 0 });
  const clips = { slide: clip(), rise: clip(), jump: clip(), leap: clip(), land: clip() };
  const stunts = { clips, slide: 0, air: 0, land: 0, update, clear };
  let down = 0, up = 0, off = 0, landed = LAND, force = 0, fast = 0, sliding = false, rising = false;

  // `left`: seconds until the slide ends, if known, so getting up starts before it does.
  function update(dt, isSliding, left, grounded, velY, speed) {
    // Slide: drop onto the hip, hold, then spring up and out, a little past the slide's own end.
    if (isSliding && !sliding) { down = up = 0; rising = false; }
    if (sliding && !isSliding && !grounded) up = UP;   // jumped out of it
    if (isSliding) down += dt;
    if (sliding || isSliding) rising = !isSliding || left < UP - FADE;
    sliding = isSliding;
    if (rising) up = Math.min(UP, up + dt);
    const want = isSliding || (rising && up < UP - FADE) ? 1 : 0;
    stunts.slide += Math.max(-dt / FADE, Math.min(dt / 0.09, want - stunts.slide));
    if (!want && stunts.slide <= 0) rising = false;
    const swap = smooth(clamp01(up / 0.1));
    clips.slide.at = lerp(DROP[0], DROP[1], 1 - (1 - clamp01(down / DOWN)) ** 1.6);
    clips.rise.at = lerp(RISE[0], RISE[1], up / UP);

    // Jump: the pose follows the speed up and down, so any height or drop fits. A run leaps, a standstill hops.
    if (!grounded) {
      off += dt;
      if (off === dt) fast = clamp01((speed - 2.5) / 3);
      force = clamp01(-velY / FALL);
      landed = LAND;
    } else if (off > 0) {
      if (off > 0.2 && !isSliding) landed = 0;
      off = 0;
    }
    const aloft = !grounded && (velY > 0 || off > 0.08) ? 1 : 0;
    stunts.air += Math.max(-dt / 0.07, Math.min(dt / 0.07, aloft - stunts.air));
    const rise = clamp01(velY / TAKEOFF), fall = clamp01(-velY / FALL);
    if (!grounded) {
      clips.jump.at = velY > 0 ? lerp(0.45, 0.1, rise) : lerp(0.45, 1.05, fall);
      clips.leap.at = velY > 0 ? lerp(0.45, 0.1, rise) : 0.45 + fall * 0.4;
    }
    const tuck = fast * (1 - smooth(clamp01(fall * 1.7 - 0.45)));   // legs come back down to meet the ground
    // Landing: knees soak it up, much less when the run carries on.
    landed = Math.min(LAND, landed + dt);
    const run = clamp01((speed - 1) / 3), t = landed / LAND;
    clips.land.at = lerp(0.06, 0.8, t);
    stunts.land = landed < LAND ? force * lerp(1, 0.55, run) * (1 - smooth(clamp01(t * lerp(1.15, 2, run) - 0.15))) : 0;

    // The slide wins over the air, and the air over a landing.
    const slide = smooth(stunts.slide), air = smooth(stunts.air) * (1 - slide), land = stunts.land * (1 - slide) * (1 - air);
    clips.slide.weight = slide * (1 - swap);
    clips.rise.weight = slide * swap;
    clips.leap.weight = air * tuck;
    clips.jump.weight = air * (1 - tuck);
    clips.land.weight = land;
  }

  function clear() {
    stunts.slide = stunts.air = stunts.land = down = up = off = 0;
    landed = LAND;
    sliding = rising = false;
    for (const key in clips) clips[key].weight = 0;
  }
  return stunts;
}
