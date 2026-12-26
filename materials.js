// Shared surface shading: baked sky light and far sun shadows, the arena's textures, puddles.
// The real shadow map only covers the ground near the player; past that, assets/town/sun.webp takes over.
import * as THREE from 'three';
import { HALL, LOOK, MAP } from './arena.js';
import { recipes } from './skins.js';
import { onQuality, quality } from './quality.js';

const DIR = './assets/town/';
export const loading = new THREE.LoadingManager();
let allIn;
export const loaded = new Promise((done) => { allIn = done; });   // every arena file has arrived
loading.onLoad = () => allIn();
const pictures = new THREE.ImageLoader(loading);
export const REACH = { value: new THREE.Vector2(15, 20) };   // where it fades out, in metres from there
export const FOCUS = { value: new THREE.Vector3() };   // the middle of the real shadow map

// Each file becomes one texture, however many materials use it. Pictures larger than the graphics mode
// allows are shrunk on the way in. `channels` 1 or 2 stores only those, for masks and normal maps.
const shared = new Map();
export function texture(name, { colour = false, repeat = true, channels = /_n$/.test(name) ? 2 : 4 } = {}) {
  if (shared.has(name)) return shared.get(name);
  const t = new THREE.Texture();
  t.flipY = false;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  else { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }
  if (channels < 4) t.format = channels === 1 ? THREE.RedFormat : THREE.RGFormat;
  if (colour) t.colorSpace = THREE.SRGBColorSpace;
  t.userData = { url: `${name.startsWith('./') ? '' : DIR}${name}.webp`, repeat, side: 0, asked: 0 };
  shared.set(name, t);
  fetchPicture(t);
  return t;
}
function fetchPicture(t) {
  const { url, repeat } = t.userData, limit = (t.userData.asked = quality.texture);
  pictures.load(url, (picture) => {
    if (t.userData.asked !== limit) return;   // the mode changed again meanwhile
    t.dispose();
    t.userData.side = Math.max(picture.width, picture.height);
    t.image = repeat ? shrink(picture, limit) : picture;
    t.anisotropy = quality.anisotropy;   // keeps ground and walls sharp at a slant
    t.needsUpdate = true;
  });
}
function shrink(picture, limit) {
  const scale = limit / Math.max(picture.width, picture.height);
  if (scale >= 1) return picture;
  const c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = Math.round(picture.width * scale);
  c.height = Math.round(picture.height * scale);
  g.imageSmoothingQuality = 'high';
  g.drawImage(picture, 0, 0, c.width, c.height);
  return c;
}
onQuality(() => {
  for (const t of shared.values()) {
    const now = Math.min(t.userData.side, t.userData.asked), next = Math.min(t.userData.side, quality.texture);
    if (now !== next && t.userData.repeat) fetchPicture(t);
    else if (t.anisotropy !== quality.anisotropy && t.image) { t.anisotropy = quality.anisotropy; t.needsUpdate = true; }
  }
  for (const material of lits) {
    if (quality.lean) material.defines.LEAN = '';
    else delete material.defines.LEAN;
    material.needsUpdate = true;
  }
});
const sky = { value: texture(LOOK.light, { repeat: false }) }, sun = { value: texture(LOOK.sun, { repeat: false }) };
const lamps = { value: new THREE.Color(1, 0.82, 0.58).multiplyScalar(0.55) };

const f = (n) => n.toFixed(2);
const HELPERS = `#include <common>
  varying vec3 vSpot; varying vec3 vOut;
  uniform sampler2D uSky; uniform sampler2D uSun; uniform vec3 uLamps; uniform vec3 uFocus; uniform vec2 uReach;
  float grain(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
  float cloud(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(grain(i), grain(i + vec2(1, 0)), f.x), mix(grain(i + vec2(0, 1)), grain(i + vec2(1, 1)), f.x), f.y); }
  float inHall(vec3 p) { return step(${f(HALL.x0)}, p.x) * step(p.x, ${f(HALL.x1)}) * step(abs(p.z), ${f(HALL.z)}) * step(p.y, ${f(HALL.h)}); }
  vec2 onMap(vec2 p) { return (p - vec2(${f(MAP.x)}, ${f(MAP.z)})) / vec2(${f(MAP.w)}, ${f(MAP.d)}); }
  vec2 facing() { return vOut.xz / max(length(vOut), 0.001); }
  // 1 in sunlight, 0 in shade: baked at the ground, at chest height and at deck height.
  float farSun() {
    float away = smoothstep(uReach.x, uReach.y, distance(vSpot.xz, uFocus.xz));
    if (away <= 0.0) return 1.0;
    vec3 lit = textureLod(uSun, onMap(vSpot.xz + facing() * 0.25), 0.0).rgb;
    float shade = vSpot.y < 1.6 ? mix(lit.r, lit.g, clamp(vSpot.y / 1.6, 0.0, 1.0)) : mix(lit.g, lit.b, clamp((vSpot.y - 1.6) / 1.75, 0.0, 1.0));
    shade = mix(shade, 1.0, smoothstep(5.2, 6.4, vSpot.y) * (1.0 - inHall(vSpot)));
    vec2 edge = abs(onMap(vSpot.xz) - 0.5);
    shade = max(shade, step(0.5, max(edge.x, edge.y)));
    return mix(1.0, shade, away);
  }`;
const AMBIENT = `#include <aomap_fragment>
  vec2 at = vSpot.xz + facing() * 0.35;
  vec2 open = textureLod(uSky, onMap(at), 0.0).rg;
  vec3 air = vec3(at.x, vSpot.y - 0.05, at.y);
  float indoors = inHall(air);
  float bright = mix(mix(open.r, open.g, clamp(vSpot.y / 1.6, 0.0, 1.0)), 1.0, smoothstep(1.6, 4.2, vSpot.y));
  bright = max(mix(bright, min(open.r, 0.4) * 0.55 + 0.04, indoors), 0.3);
  reflectedLight.indirectDiffuse *= bright;
  reflectedLight.indirectSpecular *= bright;
  reflectedLight.indirectDiffuse += indoors * uLamps * diffuseColor.rgb * (0.35 + 0.65 * open.r) * (0.75 + 0.25 * vOut.y / max(length(vOut), 0.001));`;
// The sun reaches past the shadow map with the baked shade; lights that add nothing here are skipped.
const SUNLIT = THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );',
  `getDirectionalLightInfo( directionalLight, directLight );
    directLight.color *= farSun();
    directLight.visible = directLight.color.r > 0.0 && distance(vSpot.xz, uFocus.xz) < uReach.y;`)
  .replaceAll('RE_Direct( directLight, geometryPosition', 'if ( directLight.color.r > 0.0 ) RE_Direct( directLight, geometryPosition');
// LEAN: shadow edges from four samples instead of nine.
const SOFT = THREE.ShaderChunk.shadowmap_pars_fragment.replace('float getShadow( sampler2D shadowMap', `float fourTaps( sampler2D map, vec2 size, vec3 at ) {
    vec2 spot = at.xy * size - 0.5, f = fract(spot), uv = (floor(spot) + 0.5) / size, px = 1.0 / size;
    return mix(mix(texture2DCompare(map, uv, at.z), texture2DCompare(map, uv + vec2(px.x, 0.0), at.z), f.x),
      mix(texture2DCompare(map, uv + vec2(0.0, px.y), at.z), texture2DCompare(map, uv + px, at.z), f.x), f.y);
  }
  float getShadow( sampler2D shadowMap`).replace('#if defined( SHADOWMAP_TYPE_PCF )', '#ifdef LEAN\n\t\t\tshadow = fourTaps(shadowMap, shadowMapSize, shadowCoord.xyz);\n\t\t#elif defined( SHADOWMAP_TYPE_PCF )');
// Normal maps are stored as two channels; the third follows from them.
const BUMPS = THREE.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;', 'mapN.z = sqrt(max(0.0, 1.0 - dot(mapN.xy, mapN.xy)));\n\tmapN.xy *= normalScale;');

// Gives a MeshStandardMaterial the arena's light. `kind` true adds fine concrete grain and puddles in
// the open; 'street' also breaks it up into the pictures in userData.under; 'paint' redraws the edges of painted lines crisply at any distance.
const lits = [];
export function lit(material, kind = false) {
  lits.push(material);
  if (quality.lean) material.defines.LEAN = '';
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uSky: sky, uSun: sun, uLamps: lamps, uFocus: FOCUS, uReach: REACH });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSpot; varying vec3 vOut;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 spot = vec4(transformed, 1.0); vec3 outward = objectNormal;
        #ifdef USE_INSTANCING
          spot = instanceMatrix * spot; outward = mat3(instanceMatrix) * outward;
        #endif
        vSpot = (modelMatrix * spot).xyz; vOut = mat3(modelMatrix) * outward;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', HELPERS)
      .replace('#include <shadowmap_pars_fragment>', SOFT)
      .replace('#include <normal_fragment_maps>', BUMPS).replace('#include <lights_fragment_begin>', SUNLIT).replace('#include <aomap_fragment>', AMBIENT);
    if (kind === 'paint') {
      s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        float ink = texture2D(map, vMapUv).a, soft = max(fwidth(ink) * 0.75, 0.02);
        diffuseColor.a = max(min(ink, 0.38), 0.88 * smoothstep(0.5 - soft, 0.5 + soft, ink));
        if (diffuseColor.a < 0.006) discard;   // bare ground: skip lighting it a second time`);
      return;
    }
    if (!kind) return;
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        float broad = cloud(vSpot.xz * 0.16) * 0.6 + cloud(vSpot.xz * 0.43 + 7.0) * 0.3 + cloud(vSpot.xz * 1.7) * 0.1;
        float outside = 1.0 - inHall(vSpot), puddle = smoothstep(0.68, 0.74, broad) * outside, damp = smoothstep(0.50, 0.66, broad) * outside;
        diffuseColor.rgb *= (0.84 + 0.32 * cloud(vSpot.xz * 0.09 + 20.0)) * (1.0 - 0.42 * damp);
        // Grit and hairline speckle, fading out before it could shimmer.
        float close = 1.0 - smoothstep(4.0, 14.0, length(vViewPosition));
        #ifndef LEAN
        if (close > 0.0) diffuseColor.rgb *= 1.0 + close * outside * (cloud(vSpot.xz * 38.0) * 0.6 + cloud(vSpot.xz * 95.0) * 0.4 - 0.5) * 0.55;
        #endif`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor * (1.0 - 0.3 * damp), 0.045, puddle);`)
      .replace(BUMPS, `vec3 flatNormal = normal;
        ${BUMPS}
        normal = normalize(mix(normal, flatNormal, puddle));`);
    if (kind === 'street') {
      s.fragmentShader = s.fragmentShader.replace('indirectSpecular *= bright;', 'indirectSpecular *= bright * 0.3;');   // wet, not white, under a pale sky
      const [under, bumps] = material.userData.under;
      Object.assign(s.uniforms, { uUnder: { value: under }, uUnderN: { value: bumps } });
      s.fragmentShader = s.fragmentShader.replace('#include <map_pars_fragment>', '#include <map_pars_fragment>\nuniform sampler2D uUnder; uniform sampler2D uUnderN; float gMud;')
        .replace('#include <map_fragment>', `#include <map_fragment>
          float edge = cloud(vSpot.xz * 0.11 + 40.0) * 0.62 + cloud(vSpot.xz * 0.5 + 9.0) * 0.26 + cloud(vSpot.xz * 2.3) * 0.12 + 0.16 * smoothstep(-29.0, -34.0, vSpot.x);
          vec4 soil = texture2D(uUnder, vMapUv * 1.3);
          gMud = smoothstep(0.53, 0.60, edge + (soil.g - 0.3) * 0.22);
          diffuseColor.rgb = mix(diffuseColor.rgb, soil.rgb, gMud);`)
        .replace(BUMPS, BUMPS.replace('texture2D( normalMap, vNormalMapUv )', 'mix(texture2D( normalMap, vNormalMapUv ), texture2D( uUnderN, vMapUv * 1.3 ), gMud)'));
    }
  };
  material.customProgramCacheKey = () => (kind ? `lit ${kind}` : 'lit');
  return material;
}

// A textured material, by the name its files start with. `lift` brightens metals painted very dark.
function surface(name, { paint = name, metal = 1, color = 0xffffff, lift = 1 } = {}) {
  const orm = texture(`${name}_o`);
  const material = new THREE.MeshStandardMaterial({
    map: texture(`${paint}_a`, { colour: true }), normalMap: texture(`${name}_n`), roughnessMap: orm, metalnessMap: orm,
    roughness: 1, metalness: metal, color,
  });
  material.color.multiplyScalar(lift);
  material.normalScale.set(1, -1);   // these textures are stored top-down
  return lit(material);
}
const glow = (colour, power) => new THREE.MeshBasicMaterial({ color: new THREE.Color(colour).multiplyScalar(power) });

const RECIPES = recipes({ surface, lit, glow, texture });
const made = {};
export const material = (name) => (made[name] ??= (RECIPES[name] ?? (() => surface(name)))());
