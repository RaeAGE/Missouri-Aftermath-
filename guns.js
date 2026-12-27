// Every gun and its numbers. Distances are metres, spreads are degrees, damage is a whole shot's.
// `unit` is metres per unit of the model, `sink` how far it sits down into the hand.
// `mags` is how many spare magazines are carried; `spare` is that in rounds.
// Models: "Ultimate Gun Pack" by Quaternius, CC0 (assets/guns.glb; `model` is the name in it).
export const KINDS = {
  rifle: {
    label: 'RIFLES', damage: 28, head: 70, far: 20, near: 25, fade: 45, hip: 2.5, ads: 0.5, rate: 8, mag: 30, mags: 3, reload: 1.6,
    pellets: 1, zoom: 15, kick: 1, unit: 0.145, hold: [0.5, 1.45], sound: ['ar1', 'ar2'],
    flash: { style: 'star', points: 4, size: 0.24, length: 0.34, time: 0.05, tint: 0xffe2a0 },
  },
  bullpup: {
    label: 'BULLPUPS', damage: 26, head: 65, far: 20, near: 30, fade: 50, hip: 2.2, ads: 0.6, rate: 8.6, mag: 28, mags: 3, reload: 1.9,
    pellets: 1, zoom: 18, kick: 0.85, unit: 0.14, wing: true, hold: [0.35, 1.45], sound: ['bullpup1', 'bullpup2'],
    flash: { style: 'cross', points: 4, size: 0.22, length: 0.3, time: 0.045, tint: 0xffd9b0 },
  },
  smg: {
    label: 'SMGS', damage: 20, head: 40, far: 11, near: 12, fade: 28, hip: 3, ads: 1.4, rate: 13, mag: 35, mags: 4, reload: 1.4,
    pellets: 1, zoom: 11, kick: 0.6, unit: 0.14, hold: [0.45, 1.15], sound: ['smg1', 'smg2'],
    flash: { style: 'puff', points: 6, size: 0.17, length: 0.2, time: 0.035, tint: 0xffc56e },
  },
  shotgun: {
    label: 'SHOTGUNS', damage: 99, head: 130, far: 18, near: 7, fade: 18, hip: 5, ads: 3.5, rate: 1, mag: 6, mags: 3, reload: 2.4,
    pellets: 9, zoom: 9, kick: 2.6, unit: 0.145, stock: true, hold: [0.12, 1.95], sound: ['shotgun1', 'shotgun2'], after: 'shotgun_rack',
    flash: { style: 'blast', points: 13, size: 0.46, length: 0.6, time: 0.085, tint: 0xffb04d, smoke: 1 },
  },
  sniper: {
    label: 'SNIPERS', damage: 90, head: 200, far: 90, near: 100, fade: 120, hip: 7, ads: 0, rate: 0.8, mag: 5, mags: 3, reload: 2.6,
    pellets: 1, zoom: 40, kick: 3, unit: 0.14, stock: true, hold: [0.12, 1.45], sound: ['sniper1', 'sniper2'], after: 'rifle_bolt',
    flash: { style: 'flare', points: 2, size: 0.52, length: 0.85, time: 0.09, tint: 0xffd49a, smoke: 0.8 },
  },
  pistol: {
    label: 'PISTOLS', damage: 34, head: 75, far: 22, near: 15, fade: 30, hip: 2, ads: 0.8, rate: 4, mag: 12, mags: 4, reload: 1.2,
    pellets: 1, zoom: 10, kick: 1.1, unit: 0.132, sink: 0.13, hold: [-0.28, 0.3], short: true, sound: ['pistol1', 'pistol2'],
    flash: { style: 'puff', points: 5, size: 0.18, length: 0.2, time: 0.05, tint: 0xffd27a },
  },
  revolver: {
    label: 'REVOLVERS', damage: 55, head: 120, far: 36, near: 18, fade: 38, hip: 2.6, ads: 0.5, rate: 2, mag: 6, mags: 4, reload: 2.1,
    pellets: 1, zoom: 13, kick: 2, unit: 0.138, sink: 0.04, hold: [-0.25, 0.3], short: true, sound: ['revolver1'],
    flash: { style: 'ring', points: 8, size: 0.32, length: 0.36, time: 0.07, tint: 0xffa64a, smoke: 0.5 },
  },
};

const AK = { sound: ['ak1', 'ak2'] };
const LIST = [
  ['rifle', 'AssaultRifle_2', 'Longhorn', { ...AK, damage: 32, head: 80, far: 23, rate: 7, hip: 2.8, ads: 0.7, kick: 1.25, back: 1.6 }],
  ['rifle', 'AssaultRifle_1', 'Backroad', { ...AK, damage: 27, head: 64, far: 17, near: 18, fade: 36, rate: 9, hip: 2.3, ads: 1, mag: 25, reload: 1.4, back: 0.19 }],
  ['rifle', 'AssaultRifle_3', 'Sawtooth', { ...AK, damage: 31, head: 76, far: 20, near: 20, fade: 38, rate: 7.5, hip: 2.4, ads: 1.1, kick: 1.3, back: 0.18 }],
  ['rifle', 'AssaultRifle_4', 'Foldout', { ...AK, damage: 30, head: 75, far: 21, rate: 7.5, hip: 2.6, ads: 0.8, reload: 1.5, back: 1.67 }],
  ['rifle', 'AssaultRifle_5', 'Nightfall', { ...AK, damage: 33, head: 82, far: 24, rate: 6.7, hip: 3, ads: 0.6, near: 28, kick: 1.3, back: 1.6 }],
  ['rifle', 'AssaultRifle2_1', 'Patriot', { back: 1.56 }],
  ['rifle', 'AssaultRifle2_2', 'Ranger', { damage: 27, head: 68, rate: 8.5, near: 23, hip: 2.4, ads: 0.6, back: 1.56 }],
  ['rifle', 'AssaultRifle2_3', 'Outrider', { damage: 26, head: 62, far: 18, near: 21, fade: 40, rate: 9.2, hip: 2.1, ads: 1, back: 0.28 }],
  ['rifle', 'AssaultRifle2_4', 'Stubby', { damage: 24, head: 56, far: 15, near: 16, fade: 32, rate: 10.5, hip: 2.2, ads: 1.1, reload: 1.35, hold: [0.5, 1.15], back: 1.05 }],
  ['bullpup', 'Bullpup_1', 'Gateway', { damage: 28, head: 72, far: 23, near: 36, fade: 58, rate: 7.5, hip: 2.7, ads: 0.35, unit: 0.125, hold: [0.2, 1.5], back: 2.53 }],
  ['bullpup', 'Bullpup_2', 'Ozark', { hold: [0.2, 1.7], back: 1.04 }],
  ['bullpup', 'Bullpup_3', 'Boxcar', { damage: 24, head: 58, far: 18, near: 27, rate: 9.6, mag: 34, ads: 0.8, back: 1.63 }],
  ['smg', 'SubmachineGun_1', 'Hornet', { rate: 14.5, damage: 18, head: 36, far: 10, near: 10, hip: 2.6, ads: 1.7, mag: 30, back: 0.5 }],
  ['smg', 'SubmachineGun_2', 'Copperhead', { back: 1.8 }],
  ['smg', 'SubmachineGun_3', 'Rattler', { damage: 21, head: 42, rate: 12, near: 14, fade: 31, ads: 1.1, hold: [-0.1, 1.4], back: 1.88 }],
  ['smg', 'SubmachineGun_4', 'Wasp', { damage: 17, head: 34, far: 9, rate: 15.5, near: 9, fade: 24, hip: 2.5, ads: 1.9, mag: 32, reload: 1.2, back: 0.37 }],
  ['smg', 'SubmachineGun_5', 'Riverboat', { damage: 23, head: 46, far: 14, rate: 10.5, near: 17, fade: 35, hip: 3.3, ads: 0.9, hold: [0.45, 1.6], back: 1.79 }],
  ['shotgun', 'Shotgun_1', 'Bluff', { back: 1.41 }],
  ['shotgun', 'Shotgun_2', 'Homestead', { damage: 108, head: 144, near: 8, fade: 20, hip: 4.6, ads: 3, rate: 0.85, mag: 5, hold: [0.12, 1.75], back: 1.43 }],
  ['shotgun', 'Shotgun_3', 'Duckblind', { damage: 90, head: 117, near: 8, fade: 21, hip: 4.4, ads: 2.8, mag: 7, hold: [0.12, 1.75], back: 1.48 }],
  ['shotgun', 'Shotgun_4', 'Old Faithful', { damage: 90, head: 126, near: 9, fade: 23, hip: 4.2, ads: 2.4, rate: 0.9, mag: 5, hold: [0.12, 1.5], back: 1.52 }],
  ['shotgun', 'Shotgun_SawedOff', 'Doubletap', { damage: 126, head: 162, far: 9, near: 5, fade: 13, hip: 7, ads: 6, rate: 2.2, mag: 2, mags: 7, reload: 1.9, kick: 3.4, hold: [0.25, 1.5], sound: ['sawed1'], after: null, back: 0.4 }],
  ['shotgun', 'Shotgun_ShortStock', 'Breacher', { damage: 99, far: 12, near: 6, fade: 15, hip: 5.8, ads: 4.8, rate: 1.25, hold: [0.12, 2.05], back: 0.42 }],
  ['sniper', 'SniperRifle_1', 'Timberline', { back: 2.04 }],
  ['sniper', 'SniperRifle_2', 'Whisper', { damage: 80, head: 180, far: 80, rate: 1, mag: 7, hip: 6.5, back: 1.87 }],
  ['sniper', 'SniperRifle_3', 'Arch', { damage: 95, head: 210, far: 95, rate: 0.7, hip: 7.5, back: 1.93 }],
  ['sniper', 'SniperRifle_4', 'Meadowlark', { damage: 70, head: 160, far: 70, rate: 1.4, mag: 8, hip: 5.5, ads: 0.1, reload: 2.2, back: 1.38 }],
  ['sniper', 'SniperRifle_5', 'Thunderhead', { damage: 100, head: 250, far: 100, rate: 0.55, mag: 4, hip: 9, reload: 3.2, kick: 4, unit: 0.12, stock: false, wing: true, hold: [0.3, 1.5], back: 2.36 }],
  ['sniper', 'SniperRifle_6', 'Deerstand', { damage: 85, head: 190, far: 85, rate: 0.9, hip: 6, back: 1.96 }],
  ['pistol', 'Pistol_1', 'Sidekick', {}],
  ['pistol', 'Pistol_2', 'Showboat', { damage: 38, head: 84, far: 24, rate: 3.5, mag: 9 }],
  ['pistol', 'Pistol_3', 'Sundown', { unit: 0.125, damage: 42, head: 92, far: 27, rate: 3, mag: 8, near: 18, hip: 2.4, kick: 1.5 }],
  ['pistol', 'Pistol_4', 'Longmag', { unit: 0.12, sink: 0.38, damage: 26, head: 58, far: 16, rate: 6, mag: 20, hip: 2.4, ads: 1.1 }],
  ['pistol', 'Pistol_5', 'Pocket', { damage: 30, head: 66, far: 18, near: 12, fade: 25, rate: 5, mag: 14, hip: 1.7, ads: 1, reload: 1 }],
  ['pistol', 'Pistol_6', 'Marksman', { damage: 36, head: 90, far: 28, near: 24, fade: 40, rate: 3.2, mag: 10, hip: 2.6, ads: 0.3 }],
  ['revolver', 'Revolver_1', 'Marshal', {}],
  ['revolver', 'Revolver_2', 'Riverboss', { damage: 60, head: 135, far: 40, rate: 1.7, kick: 2.3 }],
  ['revolver', 'Revolver_3', 'Judgment', { damage: 65, head: 150, far: 44, rate: 1.5, near: 21, ads: 0.4, hip: 3, kick: 2.6 }],
  ['revolver', 'Revolver_4', 'Snubnose', { damage: 48, head: 100, far: 26, rate: 2.7, near: 10, fade: 25, hip: 2, ads: 1, reload: 1.8 }],
  ['revolver', 'Revolver_5', 'Drifter', { damage: 50, head: 115, far: 36, rate: 2.3, near: 20, fade: 42, ads: 0.35 }],
];

export const GUNS = LIST.map(([kind, model, name, own], id) => {
  const gun = { ...KINDS[kind], ...own, kind, model, name, id };
  return Object.assign(gun, { spare: gun.mag * gun.mags });
});

// 1 at close range, sliding down to far/damage once the shot has faded.
function strength(gun, distance) {
  const t = Math.min(1, Math.max(0, (distance - gun.near) / (gun.fade - gun.near)));
  return 1 + (gun.far / gun.damage - 1) * t;
}

// Damage of one pellet at a distance.
export function damageAt(gun, distance, head) {
  return (head ? gun.head : gun.damage) / gun.pellets * strength(gun, distance);
}
