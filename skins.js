// Misery's materials, by the names used in assets/town/kit2.glb and trim.js. Pictures are in assets/town/.
import * as THREE from 'three';

export function recipes({ surface, lit, glow, texture }) {
  // `file` names the surface pictures; `paint` a different colour picture; most of these are not metal.
  const skin = (file, { paint = file, ...rest } = {}) => surface(file, { paint, metal: 0, ...rest });
  const painted = (color, extra) => skin('paint', { paint: 'steelpaint', metal: 0.15, color, ...extra });
  const box = (color) => skin('box', { metal: 0.12, color });
  // Vehicles carry their own colours, dirt and shade in the mesh; the pictures add only the grain.
  const baked = (file, { rough = 1, ...rest }) => { const m = skin(file, rest); m.vertexColors = true; m.roughness = rough; return m; };
  const plain = (name) => () => skin(name);
  return {
    // Vehicles and army paint.
    camo: () => skin('paint', { paint: 'camo', metal: 0.1 }), olive: () => painted(0x6c6c48), canvas: () => skin('sack', { color: 0x8f8d62 }), paint: () => painted(0x5f5e48),
    hull: () => baked('paint', { paint: 'steelpaint', lift: 3.1, rough: 1.5 }), tarp: () => baked('sack', { color: 0x9cacff, lift: 13 }), char: () => baked('rust', { lift: 2.4 }),
    pane: () => lit(new THREE.MeshPhysicalMaterial({ color: 0x090d0e, roughness: 0.2, metalness: 0, specularIntensity: 0.3 })),
    gunmetal: () => painted(0x2c2b29, { metal: 0.4 }), rubber: () => skin('tyre', { color: 0x9a948a }), track: () => skin('rust', { metal: 0.4, color: 0x5d564e }), burnt: () => skin('rust', { color: 0x57483e }),
    glassy: () => lit(new THREE.MeshStandardMaterial({ color: 0x0d1416, roughness: 0.12, metalness: 0.5 })),
    // Containers.
    ctrBlue: () => box(0x5f86ad), ctrRed: () => box(0xa8503e), ctrArmy: () => box(0x8c8c66), ctrBlueF: () => painted(0x3d5f86), ctrRedF: () => painted(0x87402f), ctrArmyF: () => painted(0x68684a),
    // Buildings and ground.
    brick: () => skin('brick', { color: 0xb5a79c }), brickold: () => skin('brickold', { color: 0xb8aca2 }), concrete: plain('wall'), ruin: () => skin('wall', { color: 0x8f877c }), plaster: plain('plaster'), rubble: () => skin('rubble', { color: 0xa9a8a4 }), dirt: plain('dirt'), hesco: plain('hesco'), sack: plain('sack'),
    tin: () => skin('tin', { metal: 0.35, color: 0xa8a096 }), rust: () => skin('rust', { metal: 0.3, color: 0xb09a86 }), steel: () => skin('rust', { metal: 0.35, color: 0x77695c }), plank: () => skin('crate', { color: 0xb8a994 }), hallFloor: () => skin('floor', { color: 0xb9b2a6 }),
    hollow: () => lit(new THREE.MeshStandardMaterial({ color: 0x0b0a09, roughness: 1 })),
    bandBlue: () => painted(0x1c4f8f), bandRed: () => painted(0x92301f), stripes: () => painted(0xc18c1e),
    ...Object.fromEntries(['crate', 'ammo', 'jerry', 'jersey', 'jersey2', 'drumRed', 'drum2', 'gen', 'comp', 'utility', 'lamps', 'covered', 'tyre', 'bin', 'aircon', 'cement', 'fuel', 'can'].map((n) => [n, () => skin(n, { metal: 1 })])),
    glowWarm: () => glow(0xffd9a0, 2.4),
    // The street: cracked asphalt giving way to mud, blended in the shader (materials.js, kind 'street').
    street: () => {
      const t = (n, o) => texture(n, o);
      const m = new THREE.MeshStandardMaterial({ map: t('road_a', { colour: true }), normalMap: t('road_n'), roughnessMap: t('road_o') });
      m.normalScale.set(1, -1);
      m.userData.under = [t('mud_a', { colour: true }), t('mud_n')];
      return lit(m, 'street');
    },
  };
}
