// The fjord valley the mail plane flies: an analytic heightfield (no assets) with a lake,
// a river bend, pine forest, a lakeside village and a dirt strip, plus the route furniture
// (mail rings, parcel drop zone, runway) the missions point at. World units are metres:
// x east, z north, y altitude above the lake.

export const LAKE = { x: -430, z: 1500, rx: 470, rz: 1250 };
export const VILLAGE = { x: 430, z: 3450, radius: 300 };
export const RUNWAY = { x: -60, z0: 3980, z1: 4720, width: 48, headingDeg: 0, altitude: 26 };
export const DROP_ZONE = { x: 430, z: 3450, radius: 150 };

// The mail-ring run: a climbing, turning line up the valley so throttle and bank discipline
// both matter. Each ring faces back down the route toward the previous one.
export const MAIL_RINGS = [
  { x: -40, y: 300, z: -520, radius: 62 },
  { x: 150, y: 360, z: 260, radius: 58 },
  { x: -190, y: 430, z: 1050, radius: 56 },
  { x: 60, y: 520, z: 1850, radius: 54 },
  { x: 300, y: 470, z: 2580, radius: 52 },
  { x: 430, y: 390, z: 3180, radius: 50 },
];

const clamp01 = (v) => Math.min(1, Math.max(0, v));
export const smoothstep = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;

// Deterministic value noise so the valley, forest and screenshots are the same every load.
function hashGrid(ix, iz) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
export function valueNoise(x, z, scale) {
  const gx = x / scale, gz = z / scale;
  const ix = Math.floor(gx), iz = Math.floor(gz);
  const fx = gx - ix, fz = gz - iz;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  return lerp(
    lerp(hashGrid(ix, iz), hashGrid(ix + 1, iz), sx),
    lerp(hashGrid(ix, iz + 1), hashGrid(ix + 1, iz + 1), sx), sz);
}

/** Where the valley floor bends at a given northing. */
export function valleyCentreX(z) { return 300 * Math.sin(z * 0.00032 + 0.6); }

/** How strongly a point is inside the lake ellipse (1 at the middle, 0 outside). */
/** Centreline of the river winding down the valley floor. */
export function riverCentreX(z) { return valleyCentreX(z) + 190 * Math.sin(z * 0.0011 + 2.0); }

export function lakeFactor(x, z) {
  const dx = (x - LAKE.x) / LAKE.rx, dz = (z - LAKE.z) / LAKE.rz;
  return 1 - smoothstep(0.72, 1.0, Math.sqrt(dx * dx + dz * dz));
}

function runwayFactor(x, z) {
  const across = 1 - smoothstep(RUNWAY.width * 1.5, RUNWAY.width * 3.2, Math.abs(x - RUNWAY.x));
  const along = smoothstep(RUNWAY.z0 - 260, RUNWAY.z0 + 60, z) * (1 - smoothstep(RUNWAY.z1 - 60, RUNWAY.z1 + 260, z));
  return across * along;
}
function villageFactor(x, z) {
  const d = Math.hypot(x - VILLAGE.x, z - VILLAGE.z);
  return 1 - smoothstep(VILLAGE.radius * 0.55, VILLAGE.radius, d);
}

/** Terrain height in metres at a world point. */
export function terrainHeight(x, z) {
  const fromCentre = Math.abs(x - valleyCentreX(z));
  const wall = Math.pow(smoothstep(520, 1650, fromCentre), 1.55);
  const ridges = 0.62 + 0.38 * valueNoise(x, z, 620);
  const crags = valueNoise(x, z, 210) * 130 * wall;
  const floor = 30 + 26 * valueNoise(x, z, 480) + 34 * smoothstep(300, 620, fromCentre);
  let h = floor + wall * 1020 * ridges + crags;
  // A shoulder closing the valley far north, so the strip sits in a bowl.
  h += smoothstep(5600, 7600, z) * 620 * (0.5 + 0.5 * valueNoise(x, z, 700));
  h = lerp(h, -3, lakeFactor(x, z));
  h = lerp(h, 32, villageFactor(x, z) * 0.92);
  h = lerp(h, RUNWAY.altitude, runwayFactor(x, z));
  return h;
}

/** Surface kind at a point, for colouring and for crash/landing judgement. */
export function surfaceKind(x, z, h) {
  if (runwayFactor(x, z) > 0.86 && Math.abs(x - RUNWAY.x) < RUNWAY.width / 2 && z > RUNWAY.z0 && z < RUNWAY.z1) return 'runway';
  if (h < 2.5 && lakeFactor(x, z) > 0.35) return 'water';
  if (h > 580) return 'snow';
  if (valueNoise(x + 9000, z - 4000, 240) > 0.42 && h > 33 && h < 540) return 'forest';
  if (h > 400) return 'rock';
  if (h < 12) return 'shore';
  return 'meadow';
}

/** Pine trees: deterministic scatter on forest ground, returned near a centre point. */
export function pinesNear(cx, cz, radius) {
  const trees = [];
  const cell = 46;
  const x0 = Math.floor((cx - radius) / cell), x1 = Math.floor((cx + radius) / cell);
  const z0 = Math.floor((cz - radius) / cell), z1 = Math.floor((cz + radius) / cell);
  for (let ix = x0; ix <= x1; ix += 1) {
    for (let iz = z0; iz <= z1; iz += 1) {
      const r = hashGrid(ix * 3 + 11, iz * 5 - 7);
      if (r < 0.28) continue;
      const x = ix * cell + hashGrid(ix, iz) * cell;
      const z = iz * cell + hashGrid(iz, ix + 31) * cell;
      const h = terrainHeight(x, z);
      if (h < 33 || h > 520) continue;
      if (surfaceKind(x, z, h) !== 'forest') continue;
      if (Math.hypot(x - cx, z - cz) > radius) continue;
      trees.push({ x, z, h, size: 16 + r * 15, tone: hashGrid(ix + 77, iz - 3) });
    }
  }
  return trees;
}

/** Village houses with lit dawn windows, laid out on two shore lanes. */
export function villageHouses() {
  const houses = [];
  for (let i = 0; i < 22; i += 1) {
    const lane = i % 2;
    const along = Math.floor(i / 2);
    const x = VILLAGE.x - 150 + lane * 190 + (hashGrid(i, 4) - 0.5) * 46;
    const z = VILLAGE.z - 210 + along * 42 + (hashGrid(9, i) - 0.5) * 22;
    houses.push({
      x, z, h: terrainHeight(x, z),
      w: 17 + hashGrid(i, 21) * 12, d: 15 + hashGrid(33, i) * 10,
      roof: 6 + hashGrid(i, 55) * 4, wallTone: hashGrid(i, 71),
      lit: hashGrid(i, 97) > 0.3,
    });
  }
  return houses;
}

/** Clouds drifting over the valley, seeded once. */
export function dawnClouds() {
  const clouds = [];
  for (let i = 0; i < 26; i += 1) {
    clouds.push({
      x: (hashGrid(i, 201) - 0.5) * 5200,
      y: 760 + hashGrid(203, i) * 520,
      z: -2600 + hashGrid(i, 207) * 9800,
      size: 260 + hashGrid(211, i) * 420,
      tone: hashGrid(i, 223),
    });
  }
  return clouds;
}
