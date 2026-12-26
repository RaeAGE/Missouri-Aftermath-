// The arena: the town's layout, plus what is worked out from it.
import { DECK, HALF_Z, HALL, LANES, MAP, RAMP, RAMP_OPEN, X0, X1 } from './bounds.js';
import { NO_COVER, PROPS, RETURN, SIZE, SOLIDS, START } from './town.js';

export { BACKDROP, DROPS, LOOK, PROPS, SITES, SOLIDS, SUPPLY, WALLS } from './town.js';
export { DECK, HALF_Z, HALL, LANES, MAP, RAMP, RAMP_OPEN, X0, X1 };

// Ramps, as steps for bullets and shoulders; feet use rampHeight(). The high end is open below, so
// you can walk in under it; the low end, too low to stand in, is boxed in where trim.js shows it.
for (let i = 0; i < 10; i++) {
  for (const s of [1, -1]) {
    const z = s * (RAMP.z1 - 0.5 - i), h = DECK.top * (i + 0.5) / 10, under = Math.abs(z) < RAMP_OPEN ? h - 0.3 : 0;
    SOLIDS.push(Object.assign([RAMP.x0, under, z - 0.5, RAMP.x1, h, z + 0.5], { step: true }));
    // The sides: a low concrete wall, and the handrail above it, which stops bodies but not bullets.
    for (const x of [RAMP.x0 + 0.08, RAMP.x1 - 0.08]) {
      SOLIDS.push([x - 0.08, h - 0.2, z - 0.5, x + 0.08, h + 0.58, z + 0.5]);
      SOLIDS.push(Object.assign([x - 0.08, h - 0.2, z - 0.5, x + 0.08, h + 1.02, z + 0.5], { bars: true }));
    }
  }
}
export function rampHeight(x, z) {
  const a = Math.abs(z);
  if (x < RAMP.x0 - 0.2 || x > RAMP.x1 + 0.1 || a < RAMP.z0 || a > RAMP.z1) return 0;
  return DECK.top * (RAMP.z1 - a) / (RAMP.z1 - RAMP.z0);
}

// Where each team starts a match, and every place anyone may come back in. match.js picks the safest.
const face = (x, z) => ({ x, z, yaw: z > 0 ? 0 : Math.PI });
export const SPAWNS = {
  blue: START.map(([x, z]) => face(x, z)), red: START.map(([x, z]) => face(x, -z)),
  all: RETURN.flatMap(([x, z]) => [face(x, z), face(x, -z)]),
};

// Cover worth hiding behind: anything on the ground that hides a crouching soldier.
export const COVER = PROPS.filter((p) => p.y < 0.2 && SIZE[p.model][1] >= 0.9 && !NO_COVER.includes(p.model)).map((p) => {
  const [w, h, d] = SIZE[p.model], turned = Math.round(p.yaw / (Math.PI / 2)) % 2 !== 0;
  const above = PROPS.find((q) => q.y > 0.2 && Math.hypot(q.x - p.x, q.z - p.z) < 0.5);
  return { x: p.x, z: p.z, w: turned ? d : w, d: turned ? w : d, h: above ? above.y + SIZE[above.model][1] : h };
}).filter((c) => c.h >= 1.3);

