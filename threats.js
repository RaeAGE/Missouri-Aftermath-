// Shows where fire is coming from: a red arc around the crosshair and a glow at that edge of the
// screen for hits, a thin amber arc for near misses. They keep pointing at the spot as you turn.
const COUNT = 5, HIT = 2.4, MISS = 0.9;   // arcs at once, and seconds each lasts

const arc = (radius, half) => {
  const x = Math.sin(half) * radius, y = -Math.cos(half) * radius;
  return `M${-x} ${y}A${radius} ${radius} 0 0 1 ${x} ${y}`;
};

export function createThreats(root) {
  const marks = Array.from({ length: COUNT }, () => {
    const el = document.createElement('div');
    el.className = 'threat';
    el.innerHTML = `<i></i><svg viewBox="-100 -100 200 200"><path class="line" d="${arc(80, 0.36)}"/><path class="tip" d="M-7 -86L0 -97L7 -86Z"/></svg>`;
    root.append(el);
    return { el, arcs: el.lastChild, glow: el.firstChild, by: null, x: 0, z: 0, left: 0, life: 1, hit: false, power: 0, shown: false };
  });

  // `by` is who fired; the same shooter refreshes their own arc.
  function add(by, amount) {
    const hit = amount > 0;
    let mark = marks.find((m) => m.left > 0 && m.by === by);
    if (mark?.hit && !hit) { mark.x = by.position.x; mark.z = by.position.z; return; }   // a miss never hides a hit
    mark ??= marks.reduce((a, b) => (b.left < a.left ? b : a));
    const fresh = mark.by !== by || mark.left <= 0 || !mark.hit;
    mark.power = hit ? Math.min(1, (fresh ? 0.45 : mark.power) + amount / 60) : 0.9;
    mark.by = by;
    mark.hit = hit;
    mark.x = by.position.x;
    mark.z = by.position.z;
    mark.left = mark.life = hit ? HIT : MISS;
    mark.el.classList.toggle('miss', !hit);
  }

  function update(dt, position, yaw) {
    const sin = Math.sin(yaw), cos = Math.cos(yaw);
    for (let i = 0; i < COUNT; i++) {
      const m = marks[i];
      if (m.left <= 0) {
        if (m.shown) { m.el.style.opacity = 0; m.shown = false; }
        continue;
      }
      m.left -= dt;
      const dx = m.x - position.x, dz = m.z - position.z;
      const angle = Math.atan2(dx * cos - dz * sin, -dx * sin - dz * cos);   // clockwise from straight ahead
      m.el.style.transform = `rotate(${angle}rad)`;
      m.el.style.opacity = Math.max(0, Math.min(1, m.left / m.life * 2)) * (0.45 + 0.55 * m.power);
      m.arcs.style.strokeWidth = m.hit ? 4 + m.power * 6 : 5;
      m.glow.style.opacity = m.hit ? m.power : 0;
      m.shown = true;
    }
  }

  const clear = () => { for (let i = 0; i < COUNT; i++) marks[i].left = 0; };
  return { add, update, clear };
}
