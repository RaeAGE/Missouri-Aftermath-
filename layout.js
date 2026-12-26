// The builder town.js is written with: places props, walls and their solids, on both halves at once.
// `sizes` holds each model's footprint; `swap(model, blue)` picks the team's own version of a piece.
export function createLayout(sizes, swap = (model) => model) {
  const PROPS = [];    // { model, x, y, z, yaw, team, site }
  const WALLS = [];    // { skin, x, y (underside), z, w, h, d, roof? }
  const SOLIDS = [];   // [minX, minY, minZ, maxX, maxY, maxZ]
  const solid = (x, y, z, w, h, d) => SOLIDS.push([x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2]);

  function put(model, x, z, { turn = 0, tilt = 0, y = 0, team = '', ghost = false, site = false } = {}) {
    PROPS.push({ model, x, y, z, yaw: turn * Math.PI / 2 + tilt, team, site: site ? (z > 0 ? 'blue' : 'red') : '' });
    if (ghost) return;
    const [w, h, d] = sizes[model];
    solid(x, y, z, turn % 2 ? d : w, h, turn % 2 ? w : d);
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
  }
  const walls = (skin, x, z, w, d, h, y, extra) => { wall(skin, x, z, w, d, h, y, extra); wall(skin, x, -z, w, d, h, y, extra); };
  return { PROPS, WALLS, SOLIDS, solid, put, pair, wall, walls };
}
