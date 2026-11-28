import * as THREE from 'three';
import {
  WORLD_HALF, PARK_HALF, PATHS, PATH_HALF_W, streamCurve, STREAM_HALF_W, POND, PLAZA_R, SPOTS,
  heightAt, distStream, distPath, pondDist, isLawn, distToTrack, FOOTBALL_SPOT,
} from './layout.js';
import { canvasTex, mulberry32, rr, addWind, globalUniforms, smoothstep, fbm } from './util.js';

const TEX = 2048;
const PX = TEX / (WORLD_HALF * 2); // pixels per metre
const toPx = (x, z) => [(x + WORLD_HALF) * PX, (z + WORLD_HALF) * PX];

function paintGround(g) {
  const r = mulberry32(99);
  // base lawn
  g.fillStyle = '#5f8a2e';
  g.fillRect(0, 0, TEX, TEX);
  // large-scale tonal variation
  for (let i = 0; i < 2600; i++) {
    const x = r() * TEX, y = r() * TEX, rad = 8 + r() * 60;
    const hue = 78 + r() * 26, sat = 40 + r() * 25, lit = 26 + r() * 16;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, `hsla(${hue},${sat}%,${lit}%,0.22)`);
    gr.addColorStop(1, `hsla(${hue},${sat}%,${lit}%,0)`);
    g.fillStyle = gr;
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  // fine speckle (clover, dry blades)
  for (let i = 0; i < 90000; i++) {
    const x = r() * TEX, y = r() * TEX;
    const k = r();
    g.fillStyle = k < 0.5 ? `rgba(40,70,20,${0.25 + r() * 0.2})` : k < 0.85 ? `rgba(140,170,60,${0.2 + r() * 0.2})` : `rgba(190,170,90,0.25)`;
    g.fillRect(x, y, 1 + r() * 1.5, 1 + r() * 1.5);
  }
  // wildflower glade: warmer, brighter meadow with dots of colour
  {
    const [cx, cy] = toPx(SPOTS.glade.x, SPOTS.glade.z);
    const rad = 30 * PX;
    const gr = g.createRadialGradient(cx, cy, 0, cx, cy, rad);
    gr.addColorStop(0, 'rgba(150,170,60,0.55)');
    gr.addColorStop(1, 'rgba(150,170,60,0)');
    g.fillStyle = gr;
    g.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
    const cols = ['#f6f1e0', '#ffd84a', '#e8463a', '#a77de0', '#ffffff', '#f7a1c4'];
    for (let i = 0; i < 9000; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * rad;
      g.fillStyle = cols[Math.floor(r() * cols.length)];
      g.globalAlpha = 0.65;
      g.fillRect(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 1.3, 1.3);
    }
    g.globalAlpha = 1;
  }
  // daisies & buttercups sprinkled everywhere on the lawn
  for (let i = 0; i < 26000; i++) {
    const x = r() * TEX, y = r() * TEX;
    g.fillStyle = r() < 0.6 ? 'rgba(255,255,240,0.8)' : 'rgba(255,215,60,0.8)';
    g.fillRect(x, y, 1, 1);
  }

  const strokeCurve = (curve, width, style, dash) => {
    const pts = curve.getSpacedPoints(Math.ceil(curve.getLength() / 1.5));
    g.beginPath();
    pts.forEach((p, i) => {
      const [x, y] = toPx(p.x, p.z);
      i ? g.lineTo(x, y) : g.moveTo(x, y);
    });
    g.lineWidth = width * PX;
    g.strokeStyle = style;
    g.lineCap = 'round'; g.lineJoin = 'round';
    if (dash) g.setLineDash(dash); else g.setLineDash([]);
    g.stroke();
  };

  // stream bed: mud bank → pebbly bed
  strokeCurve(streamCurve, (STREAM_HALF_W + 2.8) * 2, 'rgba(92,84,46,0.55)');
  strokeCurve(streamCurve, (STREAM_HALF_W + 1.2) * 2, '#6b5a3a');
  strokeCurve(streamCurve, STREAM_HALF_W * 2, '#7d6b4b');
  // pebbles
  {
    const pts = streamCurve.getSpacedPoints(1400);
    for (const p of pts) {
      for (let k = 0; k < 6; k++) {
        const [x, y] = toPx(p.x + rr(-2.2, 2.2, r), p.z + rr(-2.2, 2.2, r));
        const l = 45 + r() * 30;
        g.fillStyle = `hsl(${30 + r() * 20},${10 + r() * 15}%,${l}%)`;
        g.beginPath(); g.ellipse(x, y, 0.5 + r() * 1.2, 0.4 + r(), r() * 3, 0, Math.PI * 2); g.fill();
      }
    }
  }
  // pond: muddy rim and darker bed
  {
    const [cx, cy] = toPx(POND.x, POND.z);
    g.save();
    g.translate(cx, cy);
    g.rotate(POND.rot);
    g.fillStyle = 'rgba(96,90,50,0.6)';
    g.beginPath(); g.ellipse(0, 0, (POND.rx + 4) * PX, (POND.rz + 4) * PX, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#6e5e3e';
    g.beginPath(); g.ellipse(0, 0, (POND.rx + 1.2) * PX, (POND.rz + 1.2) * PX, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#4e4630';
    g.beginPath(); g.ellipse(0, 0, (POND.rx - 4) * PX, (POND.rz - 4) * PX, 0, 0, Math.PI * 2); g.fill();
    g.restore();
  }
  // footpaths: worn grass edge, gravel, centre wear
  for (const c of PATHS) strokeCurve(c, PATH_HALF_W * 2 + 1.4, 'rgba(120,112,60,0.55)');
  for (const c of PATHS) strokeCurve(c, PATH_HALF_W * 2, '#c2a77a');
  for (const c of PATHS) strokeCurve(c, PATH_HALF_W * 1.0, 'rgba(214,190,148,0.6)');
  // gravel speckle on paths
  for (const c of PATHS) {
    const pts = c.getSpacedPoints(Math.ceil(c.getLength() * 2));
    for (const p of pts) {
      for (let k = 0; k < 7; k++) {
        const [x, y] = toPx(p.x + rr(-1.6, 1.6, r), p.z + rr(-1.6, 1.6, r));
        g.fillStyle = r() < 0.5 ? 'rgba(150,125,90,0.6)' : 'rgba(235,215,180,0.6)';
        g.fillRect(x, y, 1, 1);
      }
    }
  }
  // fountain plaza: sandstone paving in concentric rings
  {
    const [cx, cy] = toPx(SPOTS.fountain.x, SPOTS.fountain.z);
    g.fillStyle = '#cdb48c';
    g.beginPath(); g.arc(cx, cy, PLAZA_R * PX, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(120,96,66,0.55)';
    g.lineWidth = 0.6;
    for (let ring = 1.2; ring < PLAZA_R; ring += 1.1) {
      g.beginPath(); g.arc(cx, cy, ring * PX, 0, Math.PI * 2); g.stroke();
      const n = Math.floor((ring * Math.PI * 2) / 1.2);
      const off = r() * 6;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + off;
        g.beginPath();
        g.moveTo(cx + Math.cos(a) * ring * PX, cy + Math.sin(a) * ring * PX);
        g.lineTo(cx + Math.cos(a) * (ring + 1.1) * PX, cy + Math.sin(a) * (ring + 1.1) * PX);
        g.stroke();
        // tile tone variation
        g.fillStyle = `rgba(${150 + r() * 70},${120 + r() * 60},${80 + r() * 50},0.18)`;
        g.beginPath();
        g.arc(cx + Math.cos(a + 0.1) * (ring + 0.55) * PX, cy + Math.sin(a + 0.1) * (ring + 0.55) * PX, 2.2, 0, Math.PI * 2);
        g.fill();
      }
    }
    // border kerb
    g.strokeStyle = '#8f7a5a'; g.lineWidth = 0.5 * PX;
    g.beginPath(); g.arc(cx, cy, PLAZA_R * PX, 0, Math.PI * 2); g.stroke();
    // flower bed soil rings around plaza
    g.fillStyle = '#4a3523';
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      g.beginPath();
      g.ellipse(cx + Math.cos(a) * (PLAZA_R + 3.4) * PX, cy + Math.sin(a) * (PLAZA_R + 3.4) * PX, 4.4 * PX, 1.8 * PX, a + Math.PI / 2, 0, Math.PI * 2);
      g.fill();
    }
  }
  // street outside east gate + pavement
  {
    const [x0, y0] = toPx(131, -WORLD_HALF);
    g.fillStyle = '#9c9285'; g.fillRect(x0, y0, 5 * PX, TEX);
    g.fillStyle = '#4f4c4a'; g.fillRect(x0 + 5 * PX, y0, 9 * PX, TEX);
    g.fillStyle = '#e8e0c8';
    for (let z = -WORLD_HALF; z < WORLD_HALF; z += 6) {
      const [lx, ly] = toPx(140.4, z);
      g.fillRect(lx, ly, 0.25 * PX, 3 * PX);
    }
    g.fillStyle = '#9c9285'; g.fillRect(x0 + 14 * PX, y0, 4 * PX, TEX);
    // and outside the south gate
    const [sx, sy] = toPx(-WORLD_HALF, 131);
    g.fillStyle = '#9c9285'; g.fillRect(sx, sy, TEX, 5 * PX);
    g.fillStyle = '#4f4c4a'; g.fillRect(sx, sy + 5 * PX, TEX, 9 * PX);
  }
}

/** Adds world-space detail noise + subtle macro variation to a standard material. */
function addGroundDetail(material) {
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWPos = (modelMatrix*vec4(transformed,1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWPos;
        float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
        float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
          return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        {
          float n = vnoise(vWPos.xz*3.1)*0.5 + vnoise(vWPos.xz*9.0)*0.3 + vnoise(vWPos.xz*0.6)*0.6;
          diffuseColor.rgb *= 0.78 + n*0.32;
        }`);
  };
  material.customProgramCacheKey = () => 'grounddetail';
}

export function createTerrain() {
  const group = new THREE.Group();
  const SEG = 300;
  const geo = new THREE.PlaneGeometry(WORLD_HALF * 2, WORLD_HALF * 2, SEG, SEG);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    pos.setY(i, heightAt(pos.getX(i), pos.getZ(i)));
  }
  geo.computeVertexNormals();
  // uv: plane uvs flipped in v when rotated; map canvas y → +z
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (pos.getX(i) + WORLD_HALF) / (WORLD_HALF * 2), 1 - (pos.getZ(i) + WORLD_HALF) / (WORLD_HALF * 2));
  }
  const map = canvasTex(TEX, TEX, paintGround);
  map.flipY = true;
  map.anisotropy = 8;
  const material = new THREE.MeshStandardMaterial({ map, roughness: 0.95, metalness: 0 });
  addGroundDetail(material);
  const ground = new THREE.Mesh(geo, material);
  ground.receiveShadow = true;
  group.add(ground);

  // far ground ring to the horizon
  const far = new THREE.Mesh(
    new THREE.RingGeometry(WORLD_HALF - 2, 3000, 64, 1).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: '#4d6b2a', roughness: 1 }));
  far.position.y = -0.3;
  far.receiveShadow = true;
  group.add(far);

  return group;
}

// ------------------------------------------------------------ grass
function bladeGeometry() {
  // 4-segment tapered blade, slight curve; uv.y = height factor
  const g = new THREE.BufferGeometry();
  const segs = 3, pos = [], uv = [], nor = [], idx = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const w = 0.03 * (1 - t * 0.92);
    const bend = t * t * 0.12;
    pos.push(-w, t, bend, w, t, bend);
    uv.push(0, t, 1, t);
    nor.push(0, 0.6, 0.8, 0, 0.6, 0.8);
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

/**
 * Patches of grass are concentrated where the camera floats (each scene) so we spend
 * the budget where students look.
 */
export function createGrass(quality = 1) {
  const zones = [
    { x: 0, z: 76, r: 34, n: 30000, h: [0.16, 0.3] },       // fountain lawns
    { x: 0, z: 110, r: 22, n: 11000, h: [0.16, 0.3] },      // entrance avenue
    { x: -50, z: 22, r: 30, n: 22000, h: [0.2, 0.42] },     // oak
    { x: -18, z: -30, r: 26, n: 22000, h: [0.25, 0.55] },   // stream banks
    { x: 30, z: -82, r: 32, n: 48000, h: [0.3, 0.65] },     // glade long grass
    { x: 76, z: 24, r: 36, n: 26000, h: [0.2, 0.45] },      // pond
    { x: 110, z: 30, r: 22, n: 8000, h: [0.18, 0.34] },     // to the gate
  ];
  const r = mulberry32(7);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const geo = bladeGeometry();
  const material = new THREE.MeshStandardMaterial({ roughness: 0.75, side: THREE.DoubleSide, vertexColors: false });
  // gradient: dark base → sunlit golden tip
  material.onBeforeCompile = shader => {
    shader.uniforms.uTime = globalUniforms.uTime;
    shader.uniforms.uWind = globalUniforms.uWind;
    shader.uniforms.uGust = globalUniforms.uGust;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        uniform float uTime; uniform float uWind; uniform float uGust; varying float vH;
        vec2 windAt(vec3 wp){
          float wave = sin(dot(wp.xz, vec2(0.11,0.07)) - uTime*1.6);
          float gust = smoothstep(0.15,1.0, sin(dot(wp.xz, vec2(0.05,0.035)) - uTime*1.1)*0.5+0.5);
          float s = (0.25 + 0.2*wave + gust*(0.25 + uGust*1.4)) * uWind;
          float j = sin(uTime*4.3 + wp.x*1.7 + wp.z*1.3)*0.08*(1.0+uGust*1.5);
          return vec2(0.82, 0.55) * (s + j);
        }`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vH = uv.y;
        {
          vec3 ipos = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          mat3 im = mat3(instanceMatrix);
          float bh = max(length(im[1]), 0.05);
          vec2 w = windAt(ipos) * uv.y * uv.y * 0.6 * bh;
          vec3 wl = transpose(im) * vec3(w.x, 0.0, w.y);
          wl.y /= bh * bh;
          transformed += wl;
          transformed.y -= length(w) * 0.35 * uv.y / bh;
        }`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vH;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb *= mix(0.35, 1.15, vH);
        diffuseColor.rgb += vec3(0.16, 0.12, 0.0) * pow(vH, 3.0);`);
  };
  material.customProgramCacheKey = () => 'grassblade';

  // one InstancedMesh per zone so zones out of view (or far away) can be skipped entirely
  const group = new THREE.Group();
  for (const zone of zones) {
    const n = Math.floor(zone.n * quality);
    const inst = new THREE.InstancedMesh(geo, material, n);
    inst.receiveShadow = true;
    inst.castShadow = false;
    let k = 0, tries = 0;
    while (k < n && tries++ < n * 4) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * zone.r;
      const x = zone.x + Math.cos(a) * d, z = zone.z + Math.sin(a) * d;
      // softer edges: thin out toward the zone rim
      if (r() < smoothstep(zone.r * 0.6, zone.r, d)) continue;
      const nearWater = distStream(x, z) < STREAM_HALF_W + 1.6 || pondDist(x, z) < 1.6;
      if (!isLawn(x, z, -0.4) && !(nearWater && distStream(x, z) > STREAM_HALF_W + 0.3 && pondDist(x, z) > 0.3)) continue;
      const y = heightAt(x, z);
      let hgt = rr(zone.h[0], zone.h[1], r);
      if (nearWater) hgt *= 1.5;
      const patch = fbm(x * 0.15, z * 0.15, 2);
      hgt *= 0.75 + patch * 0.9 + 0.25;
      // trodden track where the fox and rabbit run
      if (zone.n > 40000) {
        hgt *= 0.35 + 0.65 * smoothstep(0.8, 2.6, distToTrack(x, z));
        hgt *= 0.3 + 0.7 * smoothstep(0.3, 1.4, Math.hypot(x - FOOTBALL_SPOT.x, z - FOOTBALL_SPOT.z));
      }
      dummy.position.set(x, y - 0.02, z);
      dummy.rotation.set(rr(-0.15, 0.15, r), r() * Math.PI * 2, rr(-0.15, 0.15, r));
      dummy.scale.set(1, hgt, 1);
      dummy.updateMatrix();
      inst.setMatrixAt(k, dummy.matrix);
      const hue = 0.21 + rr(-0.035, 0.03, r) + patch * 0.03;
      color.setHSL(hue, rr(0.45, 0.65, r), rr(0.28, 0.42, r));
      if (r() < 0.06) color.setHSL(0.13, 0.45, 0.5); // dry straw blade
      inst.setColorAt(k, color);
      k++;
    }
    inst.count = k;
    inst.userData.fullCount = k;
    inst.userData.lod = 75; // metres beyond the zone edge before it is hidden
    inst.instanceMatrix.needsUpdate = true;
    inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
    group.add(inst);
  }
  return group;
}
