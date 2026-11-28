import * as THREE from 'three';
import { fbm, smoothstep, lerp, clamp } from './util.js';

/*
 * Park layout (metres, Y up). Visitors enter from the south gate (z = +130) and
 * loop anticlockwise: fountain → great oak → stream → wildflower glade → duck pond
 * → east gate onto the street.
 */
export const PARK_HALF = 130;          // fence line
export const WORLD_HALF = 210;         // terrain extent

export const SPOTS = {
  southGate: new THREE.Vector3(0, 0, 130),
  fountain: new THREE.Vector3(0, 0, 76),
  oak: new THREE.Vector3(-50, 0, 22),
  stream: new THREE.Vector3(-20, 0, -31),
  bridge: new THREE.Vector3(-4, 0, -28.5),
  glade: new THREE.Vector3(30, 0, -82),
  pond: new THREE.Vector3(72, 0, 24),
  eastGate: new THREE.Vector3(130, 0, 30),
};

export const PLAZA_R = 15;
export const POND = { x: 72, z: 24, rx: 21, rz: 15, rot: 0.25 };
export const WATER_Y = -0.42;

// stream runs west → east and feeds the pond
export const STREAM_PTS = [
  [-215, -62], [-170, -55], [-120, -50], [-80, -41], [-52, -35], [-32, -30], [-18, -30.5],
  [-4, -28.5], [12, -24], [28, -18], [42, -6], [53, 5], [58, 12],
].map(([x, z]) => new THREE.Vector3(x, 0, z));
export const streamCurve = new THREE.CatmullRomCurve3(STREAM_PTS, false, 'centripetal');
export const STREAM_HALF_W = 1.9;

// footpaths (XZ). Each is a list of points; drawn into the ground texture and flattened.
export const PATHS = [
  // entrance avenue
  [[0, 150], [0, 130], [0, 110], [0, 92]],
  // plaza → oak → bridge → glade
  [[-10, 64], [-22, 55], [-34, 46], [-40, 36], [-38, 14], [-28, 0], [-15, -16], [-6, -26], [-2, -32], [4, -46], [14, -58]],
  // skirting the glade, on towards the pond
  [[14, -58], [28, -60], [42, -60], [56, -50], [64, -38], [80, -18], [90, 0], [92, 14]],
  // pond loop
  [[92, 14], [96, 28], [90, 42], [72, 44], [54, 40], [48, 26], [54, 12], [70, 6], [86, 8], [92, 14]],
  // pond → east gate
  [[96, 28], [110, 30], [130, 30], [160, 30]],
  // plaza → pond
  [[11, 66], [26, 56], [42, 46], [54, 40]],
  // plaza → west lawn
  [[-11, 86], [-30, 91], [-60, 85], [-95, 64]],
].map(list => new THREE.CatmullRomCurve3(list.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal'));
export const PATH_HALF_W = 1.6;

// ------------------------------------------------------------ distance grids
// 1 m grid over the world storing distance (up to MAXD) to stream centre line and to paths.
const RES = 1;
const N = Math.round((WORLD_HALF * 2) / RES) + 1;
const MAXD = 14;
function makeField(curves, stepLen = 0.5) {
  const f = new Float32Array(N * N).fill(MAXD);
  const p = new THREE.Vector3();
  for (const c of curves) {
    const len = c.getLength();
    const steps = Math.ceil(len / stepLen);
    for (let s = 0; s <= steps; s++) {
      c.getPointAt(s / steps, p);
      const gx = (p.x + WORLD_HALF) / RES, gz = (p.z + WORLD_HALF) / RES;
      const r = MAXD / RES;
      const x0 = Math.max(0, Math.floor(gx - r)), x1 = Math.min(N - 1, Math.ceil(gx + r));
      const z0 = Math.max(0, Math.floor(gz - r)), z1 = Math.min(N - 1, Math.ceil(gz + r));
      for (let z = z0; z <= z1; z++) {
        for (let x = x0; x <= x1; x++) {
          const dx = x * RES - WORLD_HALF - p.x, dz = z * RES - WORLD_HALF - p.z;
          const d = Math.sqrt(dx * dx + dz * dz);
          const i = z * N + x;
          if (d < f[i]) f[i] = d;
        }
      }
    }
  }
  return f;
}
function sample(f, x, z) {
  const gx = clamp((x + WORLD_HALF) / RES, 0, N - 1.001), gz = clamp((z + WORLD_HALF) / RES, 0, N - 1.001);
  const x0 = Math.floor(gx), z0 = Math.floor(gz), tx = gx - x0, tz = gz - z0;
  const i = z0 * N + x0;
  return lerp(lerp(f[i], f[i + 1], tx), lerp(f[i + N], f[i + N + 1], tx), tz);
}
const streamField = makeField([streamCurve], 0.4);
const pathField = makeField(PATHS, 0.6);
export const distStream = (x, z) => sample(streamField, x, z);
export const distPath = (x, z) => sample(pathField, x, z);

/** Signed-ish distance outside the pond ellipse (negative inside, roughly metres). */
export function pondDist(x, z) {
  const c = Math.cos(-POND.rot), s = Math.sin(-POND.rot);
  const dx = x - POND.x, dz = z - POND.z;
  const lx = dx * c - dz * s, lz = dx * s + dz * c;
  const k = Math.sqrt((lx / POND.rx) ** 2 + (lz / POND.rz) ** 2);
  return (k - 1) * Math.min(POND.rx, POND.rz);
}

// ------------------------------------------------------------ height
export function heightAt(x, z) {
  let h = fbm(x * 0.018, z * 0.018, 3) * 2.2 + fbm(x * 0.09 + 7, z * 0.09, 2) * 0.35;
  // gentle rolling knoll behind the oak and banks around the glade
  h += 1.6 * Math.exp(-((x + 72) ** 2 + (z - 10) ** 2) / 900);
  h += 1.2 * Math.exp(-((x - 30) ** 2 + (z + 104) ** 2) / 500);
  h += 0.9 * Math.exp(-((x - 58) ** 2 + (z + 96) ** 2) / 300);
  // raised berms near the perimeter frame the park
  const edge = Math.max(Math.abs(x), Math.abs(z));
  h += smoothstep(112, 128, edge) * 1.2 - smoothstep(132, 150, edge) * 1.0;
  // flatten the fountain plaza
  const dPlaza = Math.hypot(x - 0, z - 76);
  h = lerp(0.05, h, smoothstep(PLAZA_R - 1, PLAZA_R + 8, dPlaza));
  // paths sit flat-ish
  const dp = distPath(x, z);
  h = lerp(h * 0.4, h, smoothstep(PATH_HALF_W, PATH_HALF_W + 4, dp));
  // street beyond the east gate is flat
  if (x > 126) h = lerp(h, 0, smoothstep(126, 132, x));
  // stream channel
  const ds = distStream(x, z);
  const bank = 1 - smoothstep(STREAM_HALF_W - 0.6, STREAM_HALF_W + 3.2, ds);
  h = lerp(h, Math.min(h, -1.15 + ds * 0.12), bank);
  // pond bowl
  const pd = pondDist(x, z);
  if (pd < 6) {
    const k = 1 - smoothstep(-1, 6, pd);
    const bottom = -1.6 + smoothstep(-14, -1, pd) * 0.9;
    h = lerp(h, Math.min(h, bottom), k);
  }
  return h;
}

/** True if a spot is open lawn (not water, path, plaza). */
export function isLawn(x, z, margin = 0.8) {
  if (distStream(x, z) < STREAM_HALF_W + 1.0 + margin) return false;
  if (pondDist(x, z) < 1.2 + margin) return false;
  if (distPath(x, z) < PATH_HALF_W + margin) return false;
  if (Math.hypot(x, z - 76) < PLAZA_R + margin) return false;
  if (Math.abs(x) > PARK_HALF - 1 || Math.abs(z) > PARK_HALF - 1) return false;
  return true;
}

export const groundY = (x, z) => heightAt(x, z);

// the fox's stalk and the rabbit's escape: a trodden animal track through the meadow
export const GLADE_TRACK = [[6, -84.2], [19.4, -85.7], [24.2, -86.2], [26.6, -90.6], [24.3, -95.2], [28.6, -100.3], [27, -107]];
export function distToTrack(x, z, pts = GLADE_TRACK) {
  let best = Infinity;
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i];
    const dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}

// a stray football left in the wildflower glade (grass is flattened around it)
export const FOOTBALL_SPOT = new THREE.Vector3(18.4, 0, -81.4);
