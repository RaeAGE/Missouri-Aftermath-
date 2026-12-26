// The builder town.js is written with: places props, walls and their solids, on both halves at once.
// `sizes` holds each model's footprint, `parts` the lower ends of some ([from z, to z, height]); `swap(model, blue)` picks the team's own version of a piece.
export function createLayout(sizes, swap = (model) => model, parts = {}) {
  const PROPS = [];    // { model, x, y, z, yaw, team, site }
  const WALLS = [];    // { skin, x, y (underside), z, w, h, d, roof? }
  const SOLIDS = [];   // [minX, minY, minZ, maxX, maxY, maxZ], `spin` for one that stands at an angle, and `prop` for a model's
  const solid = (x, y, z, w, h, d, prop = false) => SOLIDS.push(Object.assign([x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2], { prop }));

  function put(model, x, z, { turn = 0, tilt = 0, y = 0, team = '', ghost = false, site = false } = {}) {
    PROPS.push({ model, x, y, z, yaw: turn * Math.PI / 2 + tilt, team, site: site ? (z > 0 ? 'blue' : 'red') : '' });
    if (ghost) return;
    const [w, h, d] = sizes[model], yaw = turn * Math.PI / 2 + tilt, c = Math.cos(yaw), s = Math.sin(yaw);
    for (const [z0, z1, top, wide = w] of parts[model] ?? [[-d / 2, d / 2, h]]) {
      const hw = wide / 2, mid = (z0 + z1) / 2, hd = (z1 - z0) / 2, px = x + mid * s, pz = z + mid * c;
      solid(px, y, pz, 2 * (Math.abs(c) * hw + Math.abs(s) * hd), top, 2 * (Math.abs(s) * hw + Math.abs(c) * hd), true);
      // Turned with the model: its middle, its angle and the box as it is before turning.
      if (tilt) SOLIDS.at(-1).spin = { x: px, z: pz, c, s, box: [-hw, y, -hd, hw, y + top, hd] };
    }
  }
  // One on each half, turned to match.
  function pair(model, x, z, o = {}) {
    const colour = o.team === 'own';
    put(swap(model, true), x, z, { ...o, team: colour ? 'blue' : '' });
    put(swap(model, false), x, -z, { ...o, turn: (o.turn || 0) + 2, team: colour ? 'red' : '' });
  }
  function wall(skin, x, z, w, d, h, y = 0, extra = {}) {
    WALLS.push({ skin, x, y, z, w, h, d, ...extra });
    solid(x, y, z, w, h, d);
    SOLIDS.at(-1).skin = skin;
  }
  const walls = (skin, x, z, w, d, h, y, extra) => { wall(skin, x, z, w, d, h, y, extra); wall(skin, x, -z, w, d, h, y, extra); };
  return { PROPS, WALLS, SOLIDS, solid, put, pair, wall, walls };
}
