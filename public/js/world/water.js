import * as THREE from 'three';
import { streamCurve, STREAM_HALF_W, POND, WATER_Y } from './layout.js';
import { globalUniforms, softDotTexture, rr } from './util.js';

/*
 * Stylised golden-hour water: sky-gradient reflection with fresnel, a sun glitter
 * path, flowing ripples (uv.x is distance along the flow) and soft transparent edges.
 */
export function waterMaterial({ flow = 0, deep = '#2f5a52', shallow = '#7c8a52', opacity = 0.86, scale = 1 } = {}) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: true,
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      uTime: globalUniforms.uTime,
      uSunDir: globalUniforms.uSunDir,
      uFlow: { value: flow },
      uScale: { value: scale },
      uDeep: { value: new THREE.Color(deep) },
      uShallow: { value: new THREE.Color(shallow) },
      uOpacity: { value: opacity },
      uRipples: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, -100, 0)) },
    },
    vertexShader: `
      #include <common>
      #include <fog_pars_vertex>
      varying vec3 vWPos; varying vec2 vUv;
      void main(){
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWPos = wp.xyz;
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      #include <common>
      #include <fog_pars_fragment>
      uniform float uTime; uniform vec3 uSunDir; uniform float uFlow; uniform float uScale;
      uniform vec3 uDeep; uniform vec3 uShallow; uniform float uOpacity;
      uniform vec4 uRipples[8];
      varying vec3 vWPos; varying vec2 vUv;
      float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
        return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
      float heightF(vec2 p){
        vec2 q = p * uScale;
        float t = uTime;
        vec2 fl = vec2(uFlow * t, 0.0);
        float h = 0.0;
        if (uFlow > 0.0) {
          // flowing stream: noise advected along uv.x
          vec2 s = vec2(vUv.x, vUv.y * 2.5);
          h += vn(s * vec2(1.3, 2.0) - fl * 1.2) * 0.6;
          h += vn(s * vec2(3.1, 4.5) - fl * 1.9) * 0.3;
          h += vn(s * vec2(7.0, 9.0) - fl * 2.6) * 0.15;
        } else {
          h += sin(q.x * 1.3 + t * 0.9) * 0.08 + sin(q.y * 1.7 - t * 0.7) * 0.08;
          h += vn(q * 1.5 + vec2(t * 0.15, t * 0.1)) * 0.35;
          h += vn(q * 4.0 - vec2(t * 0.25, -t * 0.2)) * 0.15;
        }
        // expanding ripple rings (stones, ducks, fish, drips)
        for (int i = 0; i < 8; i++) {
          vec4 r = uRipples[i];
          float age = uTime - r.z;
          if (age > 0.0 && age < 4.0) {
            float d = distance(p, r.xy);
            float rad = age * 1.25;
            float ring = exp(-pow((d - rad) * 3.5, 2.0)) * sin((d - rad) * 18.0);
            h += ring * r.w * (1.0 - age / 4.0) * 0.6;
          }
        }
        return h;
      }
      void main(){
        float e = 0.08;
        vec2 p = vWPos.xz;
        float h0 = heightF(p);
        float hx = heightF(p + vec2(e, 0.0));
        float hz = heightF(p + vec2(0.0, e));
        vec3 n = normalize(vec3((h0 - hx) / e * 0.22, 1.0, (h0 - hz) / e * 0.22));
        vec3 V = normalize(cameraPosition - vWPos);
        float fres = pow(1.0 - max(dot(n, V), 0.0), 4.0);
        vec3 R = reflect(-V, n);
        // golden sky gradient for reflection
        float up = clamp(R.y, 0.0, 1.0);
        vec3 skyLow = vec3(0.95, 0.62, 0.36);
        vec3 skyHigh = vec3(0.42, 0.55, 0.72);
        vec3 sky = mix(skyLow, skyHigh, pow(up, 0.55));
        float sunAmt = pow(max(dot(R, uSunDir), 0.0), 40.0);
        sky += vec3(1.0, 0.8, 0.5) * sunAmt * 1.5;
        // treeline reflections: darker band near horizon
        sky = mix(sky, vec3(0.16, 0.22, 0.1), smoothstep(0.3, 0.04, up) * 0.75);
        // body colour: shallow at the edges (uv.y near 0/1 for stream)
        float edge = uFlow > 0.0 ? 1.0 - abs(vUv.y - 0.5) * 2.0 : 1.0;
        vec3 body = mix(uShallow, uDeep, smoothstep(0.0, 0.8, edge));
        // sunlit water is warmer
        body *= vec3(1.08, 1.0, 0.88);
        vec3 col = mix(body, sky * 0.8, clamp(0.12 + fres * 0.68, 0.0, 1.0));
        // sun glitter: sparkly highlights
        float spec = pow(max(dot(R, uSunDir), 0.0), 220.0);
        float sparkle = step(0.82, vn(p * 12.0 + uTime * 1.3)) * pow(max(dot(R, uSunDir), 0.0), 18.0);
        col += vec3(1.0, 0.86, 0.6) * (spec * 6.0 + sparkle * 1.8);
        // foam flecks in the stream
        if (uFlow > 0.0) {
          float foam = smoothstep(0.78, 0.95, vn(vec2(vUv.x * 4.0 - uTime * uFlow * 2.2, vUv.y * 8.0))) * 0.35;
          col = mix(col, vec3(1.0, 0.95, 0.85), foam * (0.5 + 0.5 * (1.0 - edge)));
        }
        float a = uOpacity * mix(0.45, 1.0, smoothstep(0.0, 0.35, edge)) + fres * 0.3;
        gl_FragColor = vec4(col, clamp(a, 0.0, 1.0));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}

export function createStream() {
  // ribbon along the stream curve; uv.x = metres along the stream
  const len = streamCurve.getLength();
  const segs = Math.ceil(len / 0.8);
  const pos = [], uv = [], idx = [];
  const P = new THREE.Vector3(), T = new THREE.Vector3(), Nn = new THREE.Vector3();
  const across = 6;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    streamCurve.getPointAt(t, P);
    streamCurve.getTangentAt(t, T);
    Nn.set(-T.z, 0, T.x).normalize();
    const w = STREAM_HALF_W + 0.55 + Math.sin(t * 90) * 0.25;
    for (let j = 0; j <= across; j++) {
      const s = j / across;
      const off = (s - 0.5) * 2 * w;
      pos.push(P.x + Nn.x * off, WATER_Y, P.z + Nn.z * off);
      uv.push((t * len) / 6, s);
    }
  }
  for (let i = 0; i < segs; i++) for (let j = 0; j < across; j++) {
    const a = i * (across + 1) + j, b = a + across + 1;
    idx.push(a, a + 1, b, a + 1, b + 1, b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  const m = new THREE.Mesh(g, waterMaterial({ flow: 0.55, deep: '#1f3a30', shallow: '#6a6a40', opacity: 0.6 }));
  m.renderOrder = 2;
  return m;
}

export function createPond() {
  const geo = new THREE.CircleGeometry(1, 96);
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, waterMaterial({ flow: 0, deep: '#1d3a36', shallow: '#46502e', opacity: 0.88, scale: 0.8 }));
  m.scale.set(POND.rx + 1.6, 1, POND.rz + 1.6);
  m.rotation.y = -POND.rot;
  m.position.set(POND.x, WATER_Y, POND.z);
  m.renderOrder = 2;
  return m;
}

/** Fountain basin water (small disc / annulus) */
export function createBasinWater(radius, y, inner = 0) {
  const geo = inner > 0 ? new THREE.RingGeometry(inner, radius, 64, 2) : new THREE.CircleGeometry(radius, 64);
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, waterMaterial({ flow: 0, deep: '#3c6e6a', shallow: '#7aa59a', opacity: 0.82, scale: 2.6 }));
  m.position.y = y;
  m.renderOrder = 2;
  return m;
}

/** Manages ripple slots shared by a set of water materials. */
export class Ripples {
  constructor(materials) {
    this.materials = materials;
    this.i = 0;
  }
  add(x, z, strength = 1, time = globalUniforms.uTime.value) {
    for (const m of this.materials) {
      const slot = m.uniforms.uRipples.value[this.i % 8];
      slot.set(x, z, time, strength);
    }
    this.i++;
  }
}

/** Pool of little water droplets (splashes, fountain spray). */
export class Splashes {
  constructor(scene, max = 600) {
    this.max = max;
    this.geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.life = new Float32Array(max);
    this.floor = new Float32Array(max);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setDrawRange(0, max);
    const mat = new THREE.PointsMaterial({
      size: 0.07, map: softDotTexture('rgba(255,250,235,1)', 'rgba(255,240,210,0)'),
      color: '#fff1d6', transparent: true, depthWrite: false, opacity: 0.9, sizeAttenuation: true,
    });
    this.points = new THREE.Points(this.geo, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 3;
    scene.add(this.points);
    this.cursor = 0;
    for (let i = 0; i < max; i++) this.pos[i * 3 + 1] = -999;
  }
  emit(x, y, z, n = 12, speed = 1.6, up = 2.2, floorY = y) {
    for (let k = 0; k < n; k++) {
      const i = this.cursor++ % this.max;
      this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
      const a = Math.random() * Math.PI * 2, s = speed * (0.3 + Math.random() * 0.7);
      this.vel[i * 3] = Math.cos(a) * s;
      this.vel[i * 3 + 1] = up * (0.5 + Math.random() * 0.6);
      this.vel[i * 3 + 2] = Math.sin(a) * s;
      this.life[i] = 1.4;
      this.floor[i] = floorY;
    }
  }
  /** emit with explicit velocity */
  emitV(x, y, z, vx, vy, vz, floorY, spread = 0.2) {
    const i = this.cursor++ % this.max;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx + rr(-spread, spread); this.vel[i * 3 + 1] = vy + rr(-spread, spread); this.vel[i * 3 + 2] = vz + rr(-spread, spread);
    this.life[i] = 2.5;
    this.floor[i] = floorY;
  }
  update(dt) {
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      this.vel[i * 3 + 1] -= 9.8 * dt;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      if (this.pos[i * 3 + 1] < this.floor[i] || this.life[i] <= 0) {
        this.life[i] = 0;
        this.pos[i * 3 + 1] = -999;
      }
    }
    this.geo.attributes.position.needsUpdate = true;
  }
}
