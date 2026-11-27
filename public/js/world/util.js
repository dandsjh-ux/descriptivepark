import * as THREE from 'three';

// ------------------------------------------------------------ math helpers
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const ease = t => t * t * (3 - 2 * t);
export const easeInOut = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
/** 0→1 window: rises over [a,b] */
export const win = (t, a, b) => clamp((t - a) / (b - a));

// deterministic RNG
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const rand = mulberry32(20240521);
export const rr = (a, b, r = rand) => a + (b - a) * r();
export const pick = (arr, r = rand) => arr[Math.floor(r() * arr.length)];

// 2D value noise (smooth) + fbm
const PERM = new Uint8Array(512);
{
  const r = mulberry32(1337);
  const p = [...Array(256).keys()];
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) PERM[i] = p[i & 255];
}
const grad = (h, x, y) => {
  const g = h & 7;
  const u = g < 4 ? x : y, v = g < 4 ? y : x;
  return ((g & 1) ? -u : u) + ((g & 2) ? -2 * v : 2 * v);
};
export function noise2(x, y) {
  const X = Math.floor(x) & 255, Y = Math.floor(y) & 255;
  x -= Math.floor(x); y -= Math.floor(y);
  const u = x * x * x * (x * (x * 6 - 15) + 10), v = y * y * y * (y * (y * 6 - 15) + 10);
  const A = PERM[X] + Y, B = PERM[X + 1] + Y;
  return lerp(
    lerp(grad(PERM[A], x, y), grad(PERM[B], x - 1, y), u),
    lerp(grad(PERM[A + 1], x, y - 1), grad(PERM[B + 1], x - 1, y - 1), u), v) * 0.3;
}
export function fbm(x, y, oct = 4) {
  let s = 0, a = 1, f = 1, n = 0;
  for (let i = 0; i < oct; i++) { s += a * noise2(x * f, y * f); n += a; a *= 0.5; f *= 2.03; }
  return s / n;
}

// ------------------------------------------------------------ canvas textures
export function canvasTex(w, h, draw, { repeat = false, srgb = true, mips = true } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  draw(ctx, w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = mips;
  t.anisotropy = 4;
  return t;
}

export function softDotTexture(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)', size = 64) {
  return canvasTex(size, size, (g, w) => {
    const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    gr.addColorStop(0, inner);
    gr.addColorStop(1, outer);
    g.fillStyle = gr;
    g.fillRect(0, 0, w, w);
  });
}

// ------------------------------------------------------------ geometry helpers
/** Tube whose radius tapers from r0 to r1 along a curve. */
export function taperedTube(curve, r0, r1, tubular = 12, radial = 7, closeEnd = true) {
  const frames = curve.computeFrenetFrames(tubular, false);
  const pos = [], nor = [], uv = [], idx = [];
  const P = new THREE.Vector3(), N = new THREE.Vector3();
  for (let i = 0; i <= tubular; i++) {
    const t = i / tubular;
    curve.getPointAt(t, P);
    const r = lerp(r0, r1, Math.pow(t, 0.9));
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      const s = Math.sin(a), c = -Math.cos(a);
      N.set(0, 0, 0).addScaledVector(frames.normals[i], c).addScaledVector(frames.binormals[i], s).normalize();
      pos.push(P.x + r * N.x, P.y + r * N.y, P.z + r * N.z);
      nor.push(N.x, N.y, N.z);
      uv.push(j / radial, t * 4);
    }
  }
  for (let i = 0; i < tubular; i++) for (let j = 0; j < radial; j++) {
    const a = i * (radial + 1) + j, b = (i + 1) * (radial + 1) + j;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  if (closeEnd) {
    curve.getPointAt(1, P);
    const ci = pos.length / 3;
    const T = curve.getTangentAt(1);
    pos.push(P.x + T.x * r1, P.y + T.y * r1, P.z + T.z * r1); nor.push(T.x, T.y, T.z); uv.push(0.5, 4);
    const base = tubular * (radial + 1);
    for (let j = 0; j < radial; j++) idx.push(base + j, ci, base + j + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** Displace vertices of a geometry with noise along normals (organic blobs/rocks). */
export function lumpify(geo, amount = 0.2, freq = 1.5, seed = 0) {
  const p = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = noise2(v.x * freq + seed, v.z * freq + v.y * 0.7 * freq + seed * 3.1);
    const len = v.length() || 1;
    v.multiplyScalar(1 + (n * amount) / len * 2.2);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Bake a solid vertex colour into a geometry (for merged meshes). */
export function paint(geo, color, jitter = 0, r = rand) {
  const c = new THREE.Color(color);
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const j = jitter ? 1 + (r() - 0.5) * jitter : 1;
    arr[i * 3] = c.r * j; arr[i * 3 + 1] = c.g * j; arr[i * 3 + 2] = c.b * j;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

/** Gradient vertex colour along local Y. */
export function paintY(geo, c0, c1, y0, y1) {
  const a = new THREE.Color(c0), b = new THREE.Color(c1), c = new THREE.Color();
  const p = geo.attributes.position;
  const arr = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    c.copy(a).lerp(b, smoothstep(y0, y1, p.getY(i)));
    arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

export function mesh(geo, mat, { cast = true, receive = true } = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = cast; m.receiveShadow = receive;
  return m;
}

const matCache = new Map();
/** Shared standard material by colour/roughness key. */
export function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (matCache.has(key)) return matCache.get(key);
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, ...opts });
  matCache.set(key, m);
  return m;
}

/** Shared uniforms that every animated shader reads. */
export const globalUniforms = {
  uTime: { value: 0 },
  uWind: { value: 1 },          // overall wind strength
  uGust: { value: 0 },          // extra gust strength (glade)
  uSunDir: { value: new THREE.Vector3(-0.8, 0.16, 0.5).normalize() },
};

/** Inject world-space wind sway into a standard material (for grass, flowers, foliage). */
export function addWind(material, { amount = 0.25, stiff = 2, mode = 'instanced', flutter = 0 } = {}) {
  const prev = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    if (prev) prev.call(material, shader, renderer);
    shader.uniforms.uTime = globalUniforms.uTime;
    shader.uniforms.uWind = globalUniforms.uWind;
    shader.uniforms.uGust = globalUniforms.uGust;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        uniform float uTime; uniform float uWind; uniform float uGust;
        vec2 windAt(vec3 wp, float h){
          float wave = sin(dot(wp.xz, vec2(0.11,0.07)) - uTime*1.6);
          float gust = smoothstep(0.2,1.0, sin(dot(wp.xz, vec2(0.045,0.03)) - uTime*0.9)*0.5+0.5);
          float s = (0.35 + 0.25*wave + gust*(0.4 + uGust*1.6)) * uWind;
          float j = sin(uTime*4.3 + wp.x*1.7 + wp.z*1.3)*0.12*(1.0+uGust);
          return vec2(0.82, 0.55) * (s + j) * h;
        }`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        {
          ${mode === 'instanced'
            ? `vec3 ipos = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
               mat3 im = mat3(instanceMatrix);
               float sc2 = dot(im[0], im[0]);`
            : `vec3 ipos = (modelMatrix * vec4(position,1.0)).xyz; mat3 im = mat3(modelMatrix); float sc2 = dot(im[0], im[0]);`}
          float hh = max(position.y, 0.0);
          float bend = pow(hh, ${stiff.toFixed(1)}) * ${amount.toFixed(3)};
          vec2 w = windAt(ipos, bend);
          vec3 wl = transpose(im) * vec3(w.x, 0.0, w.y) / sc2;
          transformed += wl;
          transformed.y -= length(wl) * 0.25 * step(0.001, hh);
          ${flutter ? `transformed += normal * sin(uTime*7.0 + ipos.x*3.0 + position.y*5.0) * ${flutter.toFixed(3)};` : ''}
        }`);
  };
  material.customProgramCacheKey = () => 'wind' + mode + amount + stiff + flutter;
  return material;
}

/**
 * Merge all static meshes inside a group into one mesh per material (fewer draw calls).
 * Sprites, points and anything flagged userData.keep stay as they are.
 */
export function bakeGroup(group) {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const byMat = new Map();
  const remove = [];
  group.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || o.userData.keep || o === group) return;
    if (Array.isArray(o.material)) return;
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    const key = o.material;
    if (!byMat.has(key)) byMat.set(key, { geos: [], cast: false, receive: false });
    const e = byMat.get(key);
    e.geos.push(g); e.cast ||= o.castShadow; e.receive ||= o.receiveShadow;
    remove.push(o);
  });
  for (const o of remove) o.parent.remove(o);
  for (const [m, e] of byMat) {
    const merged = mergeGeometriesLite(e.geos);
    const mm = new THREE.Mesh(merged, m);
    mm.castShadow = e.cast; mm.receiveShadow = e.receive || true;
    group.add(mm);
  }
  return group;
}
function mergeGeometriesLite(geos) {
  let n = 0;
  for (const g of geos) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  let o = 0;
  for (const g of geos) {
    pos.set(g.attributes.position.array, o * 3);
    nor.set(g.attributes.normal.array, o * 3);
    uv.set(g.attributes.uv.array, o * 2);
    o += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.computeBoundingSphere();
  return out;
}

/** Turn off shadow casting for everything in a group (tiny critters aren't worth a shadow draw). */
export function noShadows(obj) {
  obj.traverse(o => { o.castShadow = false; });
  return obj;
}
