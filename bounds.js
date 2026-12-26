// The arena's fixed measurements, shared by its layout, bots, light and cameras.
export const X0 = -46, X1 = 30, HALF_Z = 60;   // west wall, east wall, and the end walls
export const MAP = { x: -47, z: -61, w: 78, d: 122 };   // what the ground, its paint and the baked light cover
export const HALL = { x0: 11, x1: 29.6, z: 17, h: 6.2 };   // the big building in the east
export const DECK = { x0: -9.6, x1: 11, z: 2, top: 3.3 };   // the overpass
export const RAMP = { x0: -9.6, x1: -7.2, z0: 2, z1: 12 };
export const RAMP_OPEN = 5;   // metres from the middle where the space under a ramp closes
export const LANES = [-19, 0, 20, -38];   // lane centres for the bots' plans, west to east: street, overpass, building, far west
