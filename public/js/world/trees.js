import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { heightAt, isLawn, PARK_HALF, SPOTS } from './layout.js';
import { OAK, OAK_FEATURES, OAK_SPIN, SCENES } from './paths.js';
import {
  taperedTube, lumpify, paint, mulberry32, rr, canvasTex, globalUniforms, smoothstep, lerp,
} from './util.js';
import { sunDir } from './env.js';

// ------------------------------------------------------------ textures
export const barkTex = canvasTex(256, 512, (g, w, h) => {
  const r = mulberry32(5);
  g.fillStyle = '#6a5440'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 260; i++) {
    const x = r() * w, len = 40 + r() * 160, y = r() * h;
    g.strokeStyle = r() < 0.6 ? `rgba(40,30,22,${0.4 + r() * 0.4})` : `rgba(150,130,105,${0.3 + r() * 0.3})`;
    g.lineWidth = 1 + r() * 4;
    const a1 = rr(-8, 8, r), a2 = rr(-8, 8, r), a3 = rr(-6, 6, r);
    for (const oy of [-h, 0, h]) for (const ox of [-w, 0, w]) {
      g.beginPath(); g.moveTo(x + ox, y + oy);
      g.bezierCurveTo(x + ox + a1, y + oy + len * 0.3, x + ox + a2, y + oy + len * 0.6, x + ox + a3, y + oy + len);
      g.stroke();
    }
  }
  // moss patches
  for (let i = 0; i < 40; i++) {
    const x = r() * (w - 60) + 30, y = r() * (h - 60) + 30, rad = 6 + r() * 20;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, 'rgba(110,130,50,0.55)'); gr.addColorStop(1, 'rgba(110,130,50,0)');
    g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
}, { repeat: true });

function leafCardTexture(colors, { blossom = false } = {}) {
  return canvasTex(256, 256, (g, w) => {
    const r = mulberry32(blossom ? 11 : 3);
    g.clearRect(0, 0, w, w);
    const n = blossom ? 26 : 22;
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * w * 0.36;
      const x = w / 2 + Math.cos(a) * d, y = w / 2 + Math.sin(a) * d;
      g.save();
      g.translate(x, y);
      g.rotate(r() * Math.PI * 2);
      g.fillStyle = colors[Math.floor(r() * colors.length)];
      if (blossom) {
        // five-petal blossom
        for (let p = 0; p < 5; p++) {
          g.rotate((Math.PI * 2) / 5);
          g.beginPath(); g.ellipse(0, -9, 6, 9, 0, 0, Math.PI * 2); g.fill();
        }
        g.fillStyle = '#c2406a';
        g.beginPath(); g.arc(0, 0, 3, 0, Math.PI * 2); g.fill();
      } else {
        // lobed oak-ish leaf
        const L = 22 + r() * 14;
        g.beginPath();
        g.moveTo(0, -L);
        for (let s = 0; s <= 1; s += 0.2) {
          const yy = -L + s * L * 2, ww = Math.sin(s * Math.PI) * L * 0.42 * (1 + Math.sin(s * 20) * 0.18);
          g.lineTo(ww, yy);
        }
        for (let s = 1; s >= 0; s -= 0.2) {
          const yy = -L + s * L * 2, ww = Math.sin(s * Math.PI) * L * 0.42 * (1 + Math.sin(s * 20) * 0.18);
          g.lineTo(-ww, yy);
        }
        g.fill();
        g.strokeStyle = 'rgba(40,60,10,0.45)';
        g.lineWidth = 1.2;
        g.beginPath(); g.moveTo(0, -L); g.lineTo(0, L); g.stroke();
      }
      g.restore();
    }
  });
}
const oakLeafTex = leafCardTexture(['#6f9a2c', '#82ad34', '#5b8424', '#9bc044', '#4f7a22']);
const neutralLeafTex = leafCardTexture(['#f4f8ec', '#e2ead2', '#d0dcc0', '#ffffff', '#c4d2b0']);
const blossomTex = leafCardTexture(['#ffd3e0', '#ffc0d3', '#ffe6ee', '#f7a9c3', '#fff3f6'], { blossom: true });

// ------------------------------------------------------------ foliage material (sway + sun warmth)
function foliageMaterial(opts = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, ...opts });
  m.onBeforeCompile = shader => {
    shader.uniforms.uTime = globalUniforms.uTime;
    shader.uniforms.uWind = globalUniforms.uWind;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime; uniform float uWind; attribute float sway;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        {
          vec3 wp = (modelMatrix * vec4(position,1.0)).xyz;
          float s = sway * uWind;
          transformed.x += (sin(uTime*1.1 + wp.z*0.15 + wp.y*0.2) * 0.12 + sin(uTime*2.7 + wp.x*0.6)*0.03) * s;
          transformed.z += (cos(uTime*0.9 + wp.x*0.15) * 0.08) * s;
          transformed.y += sin(uTime*2.1 + wp.x*0.5 + wp.z*0.5) * 0.03 * s;
        }`);
  };
  m.customProgramCacheKey = () => 'foliage' + (opts.map ? 'map' : '');
  return m;
}

function addSway(geo, base, top) {
  const p = geo.attributes.position;
  const arr = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) arr[i] = smoothstep(base, top, p.getY(i));
  geo.setAttribute('sway', new THREE.BufferAttribute(arr, 1));
  return geo;
}

/** Bake warm sunlit / cool shade tones into canopy vertex colours. */
function shadeCanopy(geo, base, center, r) {
  const c0 = new THREE.Color(base);
  const warm = new THREE.Color('#e7c35a');
  const cool = new THREE.Color('#2f4a2a');
  const p = geo.attributes.position, n = geo.attributes.normal;
  const col = new Float32Array(p.count * 3);
  const N = new THREE.Vector3(), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    N.fromBufferAttribute(n, i);
    const sunny = Math.max(0, N.dot(sunDir));
    const up = (p.getY(i) - center.y) / r;
    c.copy(c0).lerp(cool, smoothstep(0.3, -1, up) * 0.45).lerp(warm, sunny * 0.32);
    const j = 1 + (r * 7.13 + i * 0.37) % 0.12 - 0.06;
    col[i * 3] = c.r * j; col[i * 3 + 1] = c.g * j; col[i * 3 + 2] = c.b * j;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
}

// ------------------------------------------------------------ generic trees
function trunkGeo(x, y, z, height, r0, r1, lean, r, color = '#5a4532') {
  const pts = [];
  for (let i = 0; i <= 4; i++) {
    const t = i / 4;
    pts.push(new THREE.Vector3(x + lean.x * t * t * height + rr(-0.15, 0.15, r) * t, y - 0.3 + t * height, z + lean.z * t * t * height + rr(-0.15, 0.15, r) * t));
  }
  const g = taperedTube(new THREE.CatmullRomCurve3(pts), r0, r1, 8, 8);
  return paint(g, color, 0.1, r);
}

function branchGeos(top, count, len, r, rBase, color) {
  const out = [];
  const tips = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + rr(-0.4, 0.4, r);
    const up = rr(0.35, 0.9, r);
    const L = len * rr(0.7, 1.1, r);
    const start = top.clone().add(new THREE.Vector3(0, -rr(0.3, 1.6, r), 0));
    const end = start.clone().add(new THREE.Vector3(Math.cos(a) * L, up * L, Math.sin(a) * L));
    const mid = start.clone().lerp(end, 0.5).add(new THREE.Vector3(0, L * 0.12, 0));
    out.push(paint(taperedTube(new THREE.CatmullRomCurve3([start, mid, end]), rBase, rBase * 0.3, 6, 6), color, 0.1, r));
    tips.push(end);
  }
  return { geos: out, tips };
}

const blobLog = [];
function canopyBlob(center, radius, color, r, detail = 2) {
  let g = new THREE.IcosahedronGeometry(radius, detail);
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  g = mergeVertices(g);
  const sy = rr(0.72, 0.9, r);
  g.scale(1, sy, 1);
  blobLog.push({ c: center.clone(), r: radius, sy, color });
  lumpify(g, radius * 0.16, 0.9 / radius * 2.2, r() * 100);
  g.translate(center.x, center.y, center.z);
  shadeCanopy(g, color, center, radius);
  addSway(g, center.y - radius, center.y + radius);
  return g.toNonIndexed();
}

/** Scatter alpha-tested leaf (or blossom) cards over the canopy blobs: soft, fuzzy silhouettes. */
function leafCards(blobs, tex, perArea, r, { blossom = false } = {}) {
  const geo = new THREE.PlaneGeometry(1, 1);
  const m = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.85 });
  m.onBeforeCompile = shader => {
    shader.uniforms.uTime = globalUniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          transformed.xy += vec2(sin(uTime*1.5 + ip.x*0.7 + ip.y), cos(uTime*1.2 + ip.z*0.7)) * 0.05; }`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += diffuseColor.rgb * vec3(0.16, 0.12, 0.02);`);
  };
  m.customProgramCacheKey = () => 'leafcards' + blossom;
  let total = 0;
  const counts = blobs.map(b => { const n = Math.ceil(perArea * b.r * b.r); total += n; return n; });
  const inst = new THREE.InstancedMesh(geo, m, total);
  const d = new THREE.Object3D(), out = new THREE.Vector3(), col = new THREE.Color(), base = new THREE.Color();
  let k = 0;
  blobs.forEach((b, bi) => {
    base.set(b.color);
    for (let i = 0; i < counts[bi]; i++) {
      out.set(rr(-1, 1, r), rr(-0.55, 1, r), rr(-1, 1, r)).normalize();
      const d0 = b.r * rr(0.82, 1.08, r);
      d.position.set(b.c.x + out.x * d0, b.c.y + out.y * d0 * b.sy, b.c.z + out.z * d0);
      d.lookAt(d.position.x + out.x, d.position.y + out.y, d.position.z + out.z);
      d.rotateZ(r() * Math.PI * 2);
      d.rotateX(rr(-0.6, 0.6, r));
      d.scale.setScalar(rr(0.9, 1.5, r) * (blossom ? 1.1 : 1));
      d.updateMatrix();
      inst.setMatrixAt(k, d.matrix);
      const sun = Math.max(0, out.dot(sunDir));
      col.copy(base).multiplyScalar(blossom ? 1.0 : 1.15).lerp(new THREE.Color(blossom ? '#fff4f6' : '#e8c860'), sun * (blossom ? 0.3 : 0.28));
      if (out.y < -0.2) col.multiplyScalar(0.75);
      inst.setColorAt(k, col);
      k++;
    }
  });
  inst.receiveShadow = true;
  inst.computeBoundingSphere();
  return inst;
}

const SPECIES = {
  oak: { h: [5, 7], r0: 0.36, canopy: ['#4f7d26', '#5c8a2a', '#466f22'], blobs: [5, 8], blobR: [2.2, 3.2], spread: 2.6, trunk: '#5a4532' },
  lime: { h: [6, 8.5], r0: 0.3, canopy: ['#6a9a30', '#73a334', '#5f8f2b'], blobs: [4, 6], blobR: [2.0, 2.8], spread: 1.8, trunk: '#5e4a38' },
  cherry: { h: [3, 4], r0: 0.24, canopy: ['#f6bfd0', '#f9cfdc', '#efb0c6'], blobs: [5, 7], blobR: [1.6, 2.3], spread: 2.4, trunk: '#4a3328' },
  birch: { h: [6, 8], r0: 0.16, canopy: ['#8bbd3e', '#9bc84a', '#7aae36'], blobs: [3, 5], blobR: [1.3, 1.9], spread: 1.2, trunk: '#e8e2d4' },
};

function buildTree(species, x, z, r, scale = 1) {
  const S = SPECIES[species];
  const y = heightAt(x, z);
  const H = rr(S.h[0], S.h[1], r) * scale;
  const lean = new THREE.Vector3(rr(-0.08, 0.08, r), 0, rr(-0.08, 0.08, r));
  const wood = [trunkGeo(x, y, z, H, S.r0 * scale, S.r0 * 0.45 * scale, lean, r, S.trunk)];
  if (species === 'birch') {
    // dark birch markings via vertex colours
    const g = wood[0], p = g.attributes.position, c = g.attributes.color;
    for (let i = 0; i < p.count; i++) if (Math.sin(p.getY(i) * 7.3 + p.getX(i) * 13) > 0.82) c.setXYZ(i, 0.12, 0.1, 0.09);
  }
  const top = new THREE.Vector3(x + lean.x * H, y + H, z + lean.z * H);
  const nb = species === 'cherry' ? 5 : 4;
  const br = branchGeos(top, nb, S.spread * scale, r, S.r0 * 0.5 * scale, S.trunk);
  wood.push(...br.geos);
  const leaves = [];
  const nBlobs = Math.floor(rr(S.blobs[0], S.blobs[1], r));
  for (let i = 0; i < nBlobs; i++) {
    const tip = br.tips[i % br.tips.length];
    const c = tip.clone().add(new THREE.Vector3(rr(-1, 1, r), rr(-0.2, 1.4, r), rr(-1, 1, r)).multiplyScalar(scale));
    const col = S.canopy[Math.floor(r() * S.canopy.length)];
    leaves.push(canopyBlob(c, rr(S.blobR[0], S.blobR[1], r) * scale, col, r));
  }
  leaves.push(canopyBlob(top.clone().add(new THREE.Vector3(0, S.blobR[1] * 0.6 * scale, 0)), S.blobR[1] * 1.05 * scale, S.canopy[0], r));
  return { wood, leaves, top, H };
}

/**
 * Scatter trees around the park. Hand-placed avenues + random groves.
 * Returns meshes plus metadata (for falling petals etc.)
 */
export function createTrees(quality = 1) {
  const r = mulberry32(42);
  blobLog.length = 0;
  const blossomSpots = [];
  // trees are merged per 48 m chunk so whole chunks can be frustum-culled (also in the shadow pass)
  const chunks = new Map();
  const place = (species, x, z, scale = 1) => {
    const key = `${Math.floor(x / 48)},${Math.floor(z / 48)}`;
    if (!chunks.has(key)) chunks.set(key, { wood: [], leaves: [], blobs: [] });
    const ch = chunks.get(key);
    const b0 = blobLog.length;
    const t = buildTree(species, x, z, r, scale);
    ch.wood.push(...t.wood);
    ch.leaves.push(...t.leaves);
    ch.blobs.push(...blobLog.slice(b0));
    if (species === 'cherry') blossomSpots.push(t.top);
  };

  // cherry blossom avenue at the entrance
  for (let z = 92; z <= 124; z += 8) {
    place('cherry', -6.5, z + rr(-0.6, 0.6, r), rr(1.1, 1.3, r));
    place('cherry', 6.5, z + rr(-0.6, 0.6, r), rr(1.1, 1.3, r));
  }
  // ring of limes framing the plaza
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.3;
    const x = Math.cos(a) * 27, z = 76 + Math.sin(a) * 27;
    if (z > 95 && Math.abs(x) < 12) continue;
    if (isLawn(x, z, 1.5)) place(i % 3 === 0 ? 'cherry' : 'lime', x, z, rr(0.9, 1.15, r));
  }
  // birches along the stream
  for (let i = 0; i < 14; i++) {
    const x = rr(-70, 40, r), z = rr(-48, -14, r);
    if (isLawn(x, z, 2.5) && Math.hypot(x + 20, z + 31) > 9 && Math.hypot(x - OAK.x, z - OAK.z) > 22) place('birch', x, z, rr(0.9, 1.2, r));
  }
  // glade ring: a clearing enclosed by trees
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2 + rr(-0.1, 0.1, r);
    if (a > 1.1 && a < 2.2) continue; // southern opening where the camera enters
    const d = rr(31, 40, r);
    const x = SPOTS.glade.x + Math.cos(a) * d, z = SPOTS.glade.z + Math.sin(a) * d;
    if (isLawn(x, z, 1.5)) place(r() < 0.25 ? 'birch' : r() < 0.5 ? 'lime' : 'oak', x, z, rr(0.9, 1.3, r));
  }
  // general groves
  let tries = 0, placed = 0;
  const target = Math.floor(95 * quality);
  while (placed < target && tries++ < 3000) {
    const x = rr(-PARK_HALF + 6, PARK_HALF - 6, r), z = rr(-PARK_HALF + 6, PARK_HALF - 6, r);
    if (!isLawn(x, z, 3.5)) continue;
    // keep scene focal areas and camera corridors open
    if (Math.hypot(x, z - 76) < 30) continue;
    if (Math.hypot(x - OAK.x, z - OAK.z) < 26) continue;
    if (Math.hypot(x - SPOTS.glade.x, z - SPOTS.glade.z) < 36) continue;
    if (Math.hypot(x - 72, z - 24) < 32) continue;
    if (Math.hypot(x + 20, z + 31) < 16) continue;
    if (Math.abs(x) < 14 && z > 80) continue;
    if (x > 96 && Math.abs(z - 30) < 10) continue;
    if (nearCameraPath(x, z, 9)) continue;
    // cluster: prefer spots near existing trees
    const species = r() < 0.45 ? 'oak' : r() < 0.7 ? 'lime' : r() < 0.85 ? 'birch' : 'cherry';
    place(species, x, z, rr(0.85, 1.35, r));
    placed++;
  }

  const group = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  const leafMat = foliageMaterial();
  const isPink = b => SPECIES.cherry.canopy.includes(b.color);
  for (const ch of chunks.values()) {
    const woodMesh = new THREE.Mesh(mergeGeometries(ch.wood.map(g => { g.deleteAttribute('uv'); return g; })), woodMat);
    woodMesh.castShadow = woodMesh.receiveShadow = true;
    const leafMesh = new THREE.Mesh(mergeGeometries(ch.leaves.map(g => { if (g.attributes.uv) g.deleteAttribute('uv'); return g; })), leafMat);
    leafMesh.castShadow = leafMesh.receiveShadow = true;
    group.add(woodMesh, leafMesh);
    const green = ch.blobs.filter(b => !isPink(b)), pink = ch.blobs.filter(isPink);
    if (green.length) group.add(leafCards(green, neutralLeafTex, 2.6 * quality + 1.4, r));
    if (pink.length) group.add(leafCards(pink, blossomTex, 11, r, { blossom: true }));
  }
  group.add(createWillows(r));
  group.add(createTreeline());
  return { group, blossomSpots };
}

const pathSamples = [];
for (const s of SCENES) for (let t = 0; t <= 1; t += 0.01) pathSamples.push(s.pos.at(t));
function nearCameraPath(x, z, d) {
  for (const p of pathSamples) if ((p.x - x) ** 2 + (p.z - z) ** 2 < d * d) return true;
  return false;
}

// ------------------------------------------------------------ weeping willows by the pond
function createWillows(r) {
  const g = new THREE.Group();
  const spots = [[52, 30], [88, 40], [60, 8]];
  const strandTex = canvasTex(64, 256, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    for (let i = 0; i < 9; i++) {
      const x = 6 + i * 6.5;
      for (let y = 0; y < h; y += 7) {
        c.fillStyle = ['#8fb43c', '#a3c44c', '#7aa034', '#b4cf5c'][(i + y) % 4];
        c.beginPath(); c.ellipse(x + Math.sin(y * 0.05 + i) * 2, y, 2.2, 5, 0.3, 0, Math.PI * 2); c.fill();
      }
    }
  });
  const strandMat = new THREE.MeshStandardMaterial({ map: strandTex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9 });
  strandMat.onBeforeCompile = shader => {
    shader.uniforms.uTime = globalUniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          float hang = 1.0 - uv.y;
          transformed.x += sin(uTime*1.3 + ip.x*0.7 + ip.z*0.3) * 0.25 * hang * hang;
          transformed.z += cos(uTime*1.1 + ip.z*0.5) * 0.15 * hang * hang; }`);
  };
  const strandGeo = new THREE.PlaneGeometry(0.9, 5, 1, 6);
  strandGeo.translate(0, -2.5, 0);
  const total = spots.length * 260;
  const inst = new THREE.InstancedMesh(strandGeo, strandMat, total);
  inst.castShadow = true;
  const dummy = new THREE.Object3D();
  let k = 0;
  const wood = [], domes = [];
  for (const [x, z] of spots) {
    const y = heightAt(x, z);
    const H = 6.5;
    wood.push(trunkGeo(x, y, z, H, 0.45, 0.25, new THREE.Vector3(0.05, 0, -0.05), r, '#55432f'));
    const br = branchGeos(new THREE.Vector3(x, y + H, z), 6, 3.2, r, 0.18, '#55432f');
    wood.push(...br.geos);
    domes.push(canopyBlob(new THREE.Vector3(x, y + H + 1.2, z), 3.6, '#86ac3a', r, 2));
    for (let i = 0; i < 260; i++) {
      const a = r() * Math.PI * 2, d = 1.5 + Math.sqrt(r()) * 4.2;
      const top = y + H + 2.6 - (d / 5.7) ** 2 * 3.0;
      dummy.position.set(x + Math.cos(a) * d, top, z + Math.sin(a) * d);
      dummy.rotation.set(0, a + rr(-0.5, 0.5, r), 0);
      dummy.scale.set(1, rr(0.65, 1.15, r) * (top - y) / 5.6, 1);
      dummy.updateMatrix();
      inst.setMatrixAt(k++, dummy.matrix);
    }
  }
  g.add(inst);
  const wm = new THREE.Mesh(mergeGeometries(wood.map(x => { x.deleteAttribute('uv'); return x; })), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
  wm.castShadow = true;
  const dm = new THREE.Mesh(mergeGeometries(domes.map(x => { if (x.attributes.uv) x.deleteAttribute('uv'); return x; })), foliageMaterial());
  dm.castShadow = true;
  g.add(wm, dm);
  return g;
}

// ------------------------------------------------------------ distant treeline (outside the fence)
function createTreeline() {
  const r = mulberry32(77);
  // one "distant tree" = trunk + three soft blobs, vertex-coloured (trunk dark, crown white for tinting)
  const parts = [];
  const trunk = new THREE.CylinderGeometry(0.06, 0.09, 0.5, 6);
  trunk.translate(0, 0.25, 0);
  parts.push(paint(trunk, '#3a2c20'));
  for (const [x, y, z, rad] of [[0, 0.75, 0, 0.42], [0.22, 0.62, 0.1, 0.3], [-0.2, 0.6, -0.08, 0.32], [0.02, 1.0, 0.02, 0.28]]) {
    let b = new THREE.IcosahedronGeometry(rad, 1);
    b.deleteAttribute('normal'); b.deleteAttribute('uv');
    b = mergeVertices(b);
    lumpify(b, rad * 0.18, 3.2, x * 10 + z);
    b.translate(x, y, z);
    parts.push(paint(b, '#ffffff'));
  }
  const geo = mergeGeometries(parts.map(p => { if (p.attributes.uv) p.deleteAttribute('uv'); return p.index ? p.toNonIndexed() : p; }));
  const mat = new THREE.MeshStandardMaterial({ roughness: 1, vertexColors: true });
  const count = 640;
  const inst = new THREE.InstancedMesh(geo, mat, count);
  const dummy = new THREE.Object3D(), c = new THREE.Color();
  let k = 0, guard = 0;
  while (k < count && guard++ < 20000) {
    const a = r() * Math.PI * 2;
    const d = 142 + Math.pow(r(), 0.7) * 70;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    // keep the street & houses beyond the east gate clear, and the south gate approach
    if (x > 128 && x < 200 && Math.abs(z - 30) < 70) continue;
    if (z > 128 && z < 175 && Math.abs(x) < 26) continue;
    const s = rr(9, 17, r);
    dummy.position.set(x, -0.4, z);
    dummy.scale.set(s * rr(0.8, 1.2, r), s * rr(0.8, 1.25, r), s * rr(0.8, 1.2, r));
    dummy.rotation.set(0, r() * 6, 0);
    dummy.updateMatrix();
    inst.setMatrixAt(k, dummy.matrix);
    c.setHSL(rr(0.2, 0.3, r), rr(0.35, 0.55, r), rr(0.2, 0.3, r));
    inst.setColorAt(k, c);
    k++;
  }
  inst.count = k;
  inst.computeBoundingSphere();
  return inst;
}

// ------------------------------------------------------------ the Great Oak
/**
 * A huge, characterful oak the camera spirals up through. Limbs and leaf clusters
 * are tested against the camera path so the float never clips through wood.
 */
export function createGreatOak() {
  const r = mulberry32(2024);
  const group = new THREE.Group();
  const { x: ox, z: oz } = OAK;
  const baseY = heightAt(ox, oz);
  const cam = [];
  for (let t = 0; t <= 1; t += 0.004) cam.push(SCENES[1].pos.at(t));
  // keep sight-lines from the camera to each feature free of limbs and leaves
  const featurePos = (f, rad, dy = 0) => new THREE.Vector3(ox + Math.cos(f.a + 0.18) * rad, f.y + dy, oz + Math.sin(f.a + 0.18) * rad);
  for (const [key, f] of Object.entries(OAK_FEATURES)) {
    const target = key === 'kite' ? featurePos(f, 8.5, 0.6) : featurePos(f, key === 'nest' ? 2.8 : 2.6, -0.3);
    for (let du = -0.14; du <= 0.07; du += 0.035) {
      const cp = SCENES[1].pos.at(OAK_SPIN.t0 + (OAK_SPIN.t1 - OAK_SPIN.t0) * (f.u + du));
      for (let k = 0.12; k <= (key === 'kite' ? 0.8 : 0.7); k += 0.08) cam.push(cp.clone().lerp(target, k));
    }
  }
  const clearance = (p, d) => {
    for (const c of cam) if (c.distanceToSquared(p) < d * d) return false;
    return true;
  };
  const curveClear = (curve, rad) => {
    for (let i = 0; i <= 24; i++) if (!clearance(curve.getPointAt(i / 24), rad + 1.35)) return false;
    return true;
  };

  const barkMat = new THREE.MeshStandardMaterial({ map: barkTex, bumpMap: barkTex, bumpScale: 2.5, roughness: 1, color: '#d8ccc0' });
  const woodGeos = [];

  // trunk: thick, slightly twisted, with a flare
  const trunkPts = [];
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    trunkPts.push(new THREE.Vector3(ox + Math.sin(t * 2.2) * 0.35, baseY - 0.6 + t * 11.5, oz + Math.cos(t * 1.7) * 0.3 - 0.3));
  }
  const trunkCurve = new THREE.CatmullRomCurve3(trunkPts);
  const trunk = taperedTube(trunkCurve, 1.75, 0.85, 20, 18);
  // flare the base & make it gnarly
  {
    const p = trunk.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const dy = v.y - baseY;
      const dx = v.x - ox, dz = v.z - oz;
      const ang = Math.atan2(dz, dx);
      const flare = 1 + Math.max(0, 1.6 - dy) * 0.35 * (0.6 + 0.4 * Math.sin(ang * 5));
      const gn = 1 + Math.sin(ang * 7 + dy * 0.8) * 0.05 + Math.sin(ang * 3 - dy * 0.4) * 0.05;
      p.setXYZ(i, ox + dx * flare * gn, v.y, oz + dz * flare * gn);
    }
    trunk.computeVertexNormals();
  }
  woodGeos.push(trunk);
  // roots
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + rr(-0.2, 0.2, r);
    const L = rr(3, 5.5, r);
    const pts = [
      new THREE.Vector3(ox + Math.cos(a) * 1.0, baseY + 0.9, oz + Math.sin(a) * 1.0),
      new THREE.Vector3(ox + Math.cos(a) * 2.0, baseY + 0.15, oz + Math.sin(a) * 2.0),
      new THREE.Vector3(ox + Math.cos(a + 0.1) * L, heightAt(ox + Math.cos(a) * L, oz + Math.sin(a) * L) - 0.15, oz + Math.sin(a + 0.1) * L),
    ];
    woodGeos.push(taperedTube(new THREE.CatmullRomCurve3(pts), 0.55, 0.08, 10, 8));
  }

  // limbs: candidates in a radial pattern, kept only if clear of the camera
  const tips = [];
  const trunkAt = y => trunkCurve.getPointAt(THREE.MathUtils.clamp((y - baseY + 0.6) / 11.5, 0, 1));
  const addLimb = (a, y, len, rise, rad, depth) => {
    const s = trunkAt(y);
    const pts = [s.clone()];
    const segs = 4;
    let cur = s.clone();
    for (let i = 1; i <= segs; i++) {
      const t = i / segs;
      const aa = a + Math.sin(t * 3 + a) * 0.18;
      const rr2 = len * t;
      cur = new THREE.Vector3(s.x + Math.cos(aa) * rr2, s.y + rise * Math.pow(t, 0.8) + Math.sin(t * 5) * 0.4, s.z + Math.sin(aa) * rr2);
      pts.push(cur);
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    if (!curveClear(curve, rad)) return null;
    woodGeos.push(taperedTube(curve, rad, rad * 0.3, 14, 9));
    // sub branches
    for (let k = 0; k < depth; k++) {
      const t = rr(0.45, 0.95, r);
      const p0 = curve.getPointAt(t);
      const sa = a + rr(-1.1, 1.1, r);
      const sl = len * rr(0.3, 0.5, r);
      const p1 = p0.clone().add(new THREE.Vector3(Math.cos(sa) * sl, rr(0.8, 3, r), Math.sin(sa) * sl));
      const pm = p0.clone().lerp(p1, 0.5).add(new THREE.Vector3(0, rr(-0.4, 0.6, r), 0));
      const sc = new THREE.CatmullRomCurve3([p0, pm, p1]);
      if (curveClear(sc, rad * 0.35)) {
        woodGeos.push(taperedTube(sc, rad * 0.38, rad * 0.08, 8, 6));
        tips.push(p1);
      }
    }
    tips.push(cur);
    return curve;
  };
  let limbs = 0;
  for (let i = 0; i < 90 && limbs < 16; i++) {
    const a = r() * Math.PI * 2;
    const y = baseY + rr(6.5, 12.5, r);
    const len = rr(8, 13, r);
    const c = addLimb(a, y, len, rr(4, 9, r), rr(0.42, 0.7, r), 4);
    if (c) limbs++;
  }
  // crown leaders
  for (let i = 0; i < 40; i++) {
    const a = r() * Math.PI * 2;
    if (addLimb(a, baseY + 11, rr(4, 7, r), rr(9, 13, r), 0.55, 3)) if (++limbs > 21) break;
  }

  // feature perches -----------------------------------------------------
  // squirrel stub: short broken limb
  const sqP = featurePos(OAK_FEATURES.squirrel, 2.6, -0.35);
  {
    const a = OAK_FEATURES.squirrel.a + 0.18;
    const s = new THREE.Vector3(ox + Math.cos(a) * 0.6, sqP.y - 0.25, oz + Math.sin(a) * 0.6);
    const e = new THREE.Vector3(ox + Math.cos(a) * 3.1, sqP.y - 0.05, oz + Math.sin(a) * 3.1);
    woodGeos.push(taperedTube(new THREE.CatmullRomCurve3([s, s.clone().lerp(e, 0.5).add(new THREE.Vector3(0, 0.1, 0)), e]), 0.32, 0.2, 8, 8));
  }
  // nest branch: a limb passing right under the nest, with a fork either side as a cradle
  const nestP = featurePos(OAK_FEATURES.nest, 2.8, -0.45);
  {
    const a = OAK_FEATURES.nest.a + 0.18;
    const P = (ang, rad, y) => new THREE.Vector3(ox + Math.cos(ang) * rad, y, oz + Math.sin(ang) * rad);
    const main = new THREE.CatmullRomCurve3([P(a, 0.5, nestP.y - 0.75), P(a, 1.8, nestP.y - 0.32), P(a, 2.8, nestP.y - 0.2), P(a + 0.05, 4.2, nestP.y + 0.25)]);
    woodGeos.push(taperedTube(main, 0.3, 0.09, 14, 9));
    for (const da of [-0.22, 0.22]) {
      const f = new THREE.CatmullRomCurve3([P(a, 2.2, nestP.y - 0.25), P(a + da * 0.7, 2.9, nestP.y + 0.05), P(a + da, 3.9, nestP.y + 0.6)]);
      woodGeos.push(taperedTube(f, 0.1, 0.03, 8, 6));
    }
  }
  // kite branch: stays low while it crosses the camera's spiral, then sweeps up and out
  const kiteP = featurePos(OAK_FEATURES.kite, 8.5, 0.6);
  {
    const a = OAK_FEATURES.kite.a + 0.18;
    const P = (ang, rad, y) => new THREE.Vector3(ox + Math.cos(ang) * rad, y, oz + Math.sin(ang) * rad);
    const y0 = baseY + 11.2;
    const c = new THREE.CatmullRomCurve3([
      P(a - 0.05, 0.4, y0), P(a - 0.08, 3.6, y0 + 0.5), P(a - 0.06, 6.4, y0 + 1.6),
      P(a, 8.6, kiteP.y - 0.15), P(a + 0.05, 10.6, kiteP.y + 0.9),
    ]);
    woodGeos.push(taperedTube(c, 0.4, 0.07, 18, 8));
  }

  // merge wood
  const woodMesh = new THREE.Mesh(mergeGeometries(woodGeos), barkMat);
  woodMesh.castShadow = woodMesh.receiveShadow = true;
  group.add(woodMesh);

  // leaf clusters as alpha-tested cards ---------------------------------
  const cardGeo = new THREE.PlaneGeometry(1.5, 1.5);
  cardGeo.setAttribute('sway', new THREE.BufferAttribute(new Float32Array(4).fill(1), 1));
  const leafMat = new THREE.MeshStandardMaterial({ map: oakLeafTex, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.85 });
  leafMat.onBeforeCompile = shader => {
    shader.uniforms.uTime = globalUniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          transformed.xy += vec2(sin(uTime*1.7 + ip.x*0.9 + ip.y), cos(uTime*1.3 + ip.z*0.8)) * 0.06; }`)
      .replace('#include <defaultnormal_vertex>', `#include <defaultnormal_vertex>`);
    // soft translucency: leaves glow when lit from behind
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += diffuseColor.rgb * vec3(0.20, 0.16, 0.02);`);
  };
  const clusters = [];
  for (const tip of tips) {
    const n = 2 + Math.floor(r() * 2);
    for (let i = 0; i < n; i++) {
      const c = tip.clone().add(new THREE.Vector3(rr(-1.8, 1.8, r), rr(-0.5, 1.8, r), rr(-1.8, 1.8, r)));
      const rad = rr(1.8, 3.0, r);
      if (clearance(c, rad + 0.6)) clusters.push({ c, rad });
    }
  }
  // fill the crown so floating up feels like being inside a leafy dome
  for (let i = 0; i < 170; i++) {
    const a = r() * Math.PI * 2, d = rr(6, 14.5, r);
    const yMax = 26 - (d / 14.5) ** 2 * 9;
    const c = new THREE.Vector3(ox + Math.cos(a) * d, baseY + rr(11.5, yMax, r), oz + Math.sin(a) * d);
    const rad = rr(1.7, 2.8, r);
    if (clearance(c, rad + 0.7)) clusters.push({ c, rad });
  }
  // crown cap
  for (let i = 0; i < 6; i++) {
    const a = r() * Math.PI * 2, d = rr(0, 5, r);
    const c = new THREE.Vector3(ox + Math.cos(a) * d, baseY + rr(23, 26, r), oz + Math.sin(a) * d);
    if (clearance(c, 3.6)) clusters.push({ c, rad: rr(2.6, 3.4, r) });
  }
  const perCluster = 64;
  const leafInst = new THREE.InstancedMesh(cardGeo, leafMat, clusters.length * perCluster);
  leafInst.castShadow = true;
  leafInst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  const out = new THREE.Vector3(), col = new THREE.Color();
  let k = 0;
  for (const { c, rad } of clusters) {
    for (let i = 0; i < perCluster; i++) {
      out.set(rr(-1, 1, r), rr(-0.7, 1, r), rr(-1, 1, r)).normalize();
      const d = rad * Math.pow(r(), 0.4);
      dummy.position.copy(c).addScaledVector(out, d);
      if (!clearance(dummy.position, 0.95)) continue;
      dummy.lookAt(dummy.position.clone().add(out));
      dummy.rotateZ(r() * Math.PI * 2);
      dummy.rotateX(rr(-0.5, 0.5, r));
      dummy.scale.setScalar(rr(0.75, 1.25, r));
      dummy.updateMatrix();
      leafInst.setMatrixAt(k, dummy.matrix);
      const sun = Math.max(0, out.dot(sunDir));
      col.setHSL(rr(0.21, 0.26, r), rr(0.5, 0.7, r), 0.42 + sun * 0.15 + (dummy.position.y - baseY) * 0.006);
      leafInst.setColorAt(k, col);
      k++;
    }
  }
  leafInst.count = k;
  group.add(leafInst);

  // light shafts through the canopy
  const shaftTex = canvasTex(64, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, 0);
    gr.addColorStop(0, 'rgba(255,220,150,0)');
    gr.addColorStop(0.5, 'rgba(255,220,150,1)');
    gr.addColorStop(1, 'rgba(255,220,150,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    const vg = g.createLinearGradient(0, 0, 0, h);
    vg.addColorStop(0, 'rgba(0,0,0,1)'); vg.addColorStop(0.15, 'rgba(0,0,0,0)');
    vg.addColorStop(0.75, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,1)');
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = vg; g.fillRect(0, 0, w, h);
  });
  const shafts = new THREE.Group();
  for (let i = 0; i < 9; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(rr(0.8, 2, r), 26),
      new THREE.MeshBasicMaterial({ map: shaftTex, transparent: true, opacity: rr(0.05, 0.12, r), blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    const a = r() * Math.PI * 2, d = rr(2, 9, r);
    m.position.set(ox + Math.cos(a) * d, baseY + rr(8, 14, r), oz + Math.sin(a) * d);
    // align long axis with the sun direction
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), sunDir);
    m.rotateY(r() * Math.PI);
    m.userData.base = m.material.opacity;
    m.userData.phase = r() * 10;
    shafts.add(m);
  }
  group.add(shafts);

  return { group, shafts, perches: { squirrel: sqP, nest: nestP, kite: kiteP }, baseY };
}

/** Falling cherry petals + blossom cards on the cherry trees */
export function createPetals(spots, count = 500) {
  const geo = new THREE.PlaneGeometry(0.07, 0.05);
  const m = new THREE.MeshStandardMaterial({ color: '#ffc6d6', side: THREE.DoubleSide, roughness: 0.6, emissive: '#5a2030', emissiveIntensity: 0.25 });
  const inst = new THREE.InstancedMesh(geo, m, count);
  inst.frustumCulled = false;
  const data = [];
  const r = mulberry32(8);
  for (let i = 0; i < count; i++) {
    const s = spots[Math.floor(r() * spots.length)];
    data.push({ s, x: s.x + rr(-3, 3, r), y: s.y + rr(-3, 2, r), z: s.z + rr(-3, 3, r), ph: r() * 10, sp: rr(0.25, 0.5, r) });
  }
  const dummy = new THREE.Object3D();
  const update = (dt, time) => {
    for (let i = 0; i < count; i++) {
      const p = data[i];
      p.y -= p.sp * dt;
      p.x += (0.6 + Math.sin(time * 0.7 + p.ph) * 0.5) * dt;
      p.z += Math.cos(time * 0.9 + p.ph) * 0.3 * dt;
      const gy = heightAt(p.x, p.z) + 0.02;
      if (p.y < gy) {
        p.x = p.s.x + rr(-3, 3, r); p.y = p.s.y + rr(-1, 2, r); p.z = p.s.z + rr(-3, 3, r);
      }
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(time * 2 + p.ph, time * 1.3 + p.ph * 2, p.ph);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
  };
  return { mesh: inst, update };
}

export { blossomTex, oakLeafTex };
