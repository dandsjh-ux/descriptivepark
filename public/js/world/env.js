import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { Lensflare, LensflareElement } from 'three/addons/objects/Lensflare.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { canvasTex, globalUniforms, rand, rr } from './util.js';

// Sun: low in the west-north-west, ~9° above the horizon → long warm shadows.
// The sky's sun sits a little lower than the light so the horizon glows orange.
export const SUN_ELEVATION = 9;
export const SKY_SUN_ELEVATION = 2.6;
export const SUN_AZIMUTH = 242; // degrees, measured like three's Sky example
export const sunDir = new THREE.Vector3().setFromSphericalCoords(
  1, THREE.MathUtils.degToRad(90 - SUN_ELEVATION), THREE.MathUtils.degToRad(SUN_AZIMUTH));
export const skySunDir = new THREE.Vector3().setFromSphericalCoords(
  1, THREE.MathUtils.degToRad(90 - SKY_SUN_ELEVATION), THREE.MathUtils.degToRad(SUN_AZIMUTH));
globalUniforms.uSunDir.value.copy(sunDir);

export const FOG_COLOR = new THREE.Color('#f2c28e');

export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  return renderer;
}

export function createSkyAndLights(scene, renderer) {
  // --- physical sky
  const sky = new Sky();
  sky.scale.setScalar(4500);
  const u = sky.material.uniforms;
  u.turbidity.value = 9;
  u.rayleigh.value = 3.4;
  u.mieCoefficient.value = 0.0055;
  u.mieDirectionalG.value = 0.88;
  u.sunPosition.value.copy(skySunDir).multiplyScalar(400);
  scene.add(sky);

  // environment lighting baked from the sky
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const skyCopy = new Sky();
  skyCopy.scale.setScalar(4500);
  for (const k of Object.keys(u)) skyCopy.material.uniforms[k].value = u[k].value;
  envScene.add(skyCopy);
  // warm ground bounce in env
  const groundBounce = new THREE.Mesh(new THREE.SphereGeometry(100, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#5d6b2f', side: THREE.BackSide }));
  envScene.add(groundBounce);
  const envRT = pmrem.fromScene(envScene, 0.02);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.55;
  pmrem.dispose();

  scene.fog = new THREE.FogExp2(FOG_COLOR, 0.0034);

  // --- lights
  const hemi = new THREE.HemisphereLight('#ffd7a8', '#55692c', 0.55);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight('#ffb468', 3.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -55; sc.right = 55; sc.top = 55; sc.bottom = -55;
  sc.near = 1; sc.far = 420;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.05;
  sun.shadow.radius = 3;
  scene.add(sun, sun.target);

  // soft cool fill from the opposite side, so shadow sides aren't dead
  const fill = new THREE.DirectionalLight('#9fb6ff', 0.35);
  fill.position.set(-sunDir.x, 0.6, -sunDir.z).multiplyScalar(100);
  scene.add(fill);

  // --- lens flare locked to the sun
  const flareTex = canvasTex(256, 256, (g, w) => {
    const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    gr.addColorStop(0, 'rgba(255,250,235,1)');
    gr.addColorStop(0.12, 'rgba(255,226,170,0.9)');
    gr.addColorStop(0.35, 'rgba(255,170,90,0.25)');
    gr.addColorStop(1, 'rgba(255,140,60,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, w);
  });
  const ringTex = canvasTex(128, 128, (g, w) => {
    const gr = g.createRadialGradient(w / 2, w / 2, w * 0.3, w / 2, w / 2, w / 2);
    gr.addColorStop(0, 'rgba(255,200,140,0)');
    gr.addColorStop(0.7, 'rgba(255,210,150,0.35)');
    gr.addColorStop(1, 'rgba(255,200,140,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, w);
  });
  const hexTex = canvasTex(64, 64, (g, w) => {
    g.fillStyle = 'rgba(255,225,180,0.5)';
    g.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      g.lineTo(w / 2 + Math.cos(a) * w * 0.45, w / 2 + Math.sin(a) * w * 0.45);
    }
    g.fill();
  });
  const flareLight = new THREE.PointLight('#ffffff', 0, 0);
  flareLight.position.copy(skySunDir).multiplyScalar(2000);
  const lf = new Lensflare();
  lf.addElement(new LensflareElement(flareTex, 700, 0, new THREE.Color('#ffd9a0')));
  lf.addElement(new LensflareElement(ringTex, 220, 0.25, new THREE.Color('#ffc890')));
  lf.addElement(new LensflareElement(hexTex, 60, 0.55, new THREE.Color('#ffb38a')));
  lf.addElement(new LensflareElement(hexTex, 90, 0.7, new THREE.Color('#c8e0a0')));
  lf.addElement(new LensflareElement(hexTex, 40, 0.85, new THREE.Color('#ffd0b0')));
  lf.addElement(new LensflareElement(ringTex, 140, 1.0, new THREE.Color('#ffb070')));
  flareLight.add(lf);
  scene.add(flareLight);

  // --- clouds: soft billboards lit gold underneath
  const clouds = createClouds();
  scene.add(clouds);

  return { sky, sun, hemi, fill, flareLight, clouds, lensflare: lf };
}

function createClouds() {
  const group = new THREE.Group();
  const tex = canvasTex(256, 128, (g, w, h) => {
    for (let i = 0; i < 26; i++) {
      const x = w * (0.18 + Math.random() * 0.64), y = h * (0.35 + Math.random() * 0.35);
      const r = 18 + Math.random() * 34;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      const top = y < h * 0.5;
      gr.addColorStop(0, top ? 'rgba(255,240,225,0.55)' : 'rgba(255,200,160,0.5)');
      gr.addColorStop(1, 'rgba(255,220,200,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
    }
  });
  for (let i = 0; i < 14; i++) {
    const m = new THREE.SpriteMaterial({ map: tex, color: new THREE.Color().setHSL(0.06 + rand() * 0.03, 0.7, 0.78), transparent: true, depthWrite: false, fog: false, opacity: rr(0.5, 0.85) });
    const s = new THREE.Sprite(m);
    const a = rr(0, Math.PI * 2), d = rr(900, 1500);
    s.position.set(Math.cos(a) * d, rr(160, 330), Math.sin(a) * d);
    s.scale.set(rr(420, 760), rr(110, 180), 1);
    s.userData.drift = rr(0.4, 1.2);
    group.add(s);
  }
  return group;
}

// ------------------------------------------------------------ post FX
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVignette: { value: 0.9 },
    uFade: { value: 0 },
    uFadeColor: { value: new THREE.Color('#fff2dc') },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime; uniform float uVignette; uniform float uFade; uniform vec3 uFadeColor;
    varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      // warm golden grade: lift shadows slightly toward amber, keep highlights creamy
      vec3 col = c.rgb;
      float l = dot(col, vec3(0.299,0.587,0.114));
      col = mix(col, col * vec3(1.07, 0.98, 0.86), 0.6);
      col += vec3(0.03, 0.014, 0.0) * (1.0 - l);
      // golden haze toward the top of frame where the sky is
      col = mix(col, col * vec3(1.06, 0.95, 0.82) + vec3(0.03, 0.015, 0.0), smoothstep(0.35, 1.0, vUv.y) * 0.5);
      // vignette
      vec2 q = vUv - 0.5;
      float v = smoothstep(0.85, 0.2, length(q * vec2(1.1, 1.0)));
      col *= mix(1.0, v, uVignette * 0.55);
      // film grain
      col += (hash(vUv * 1024.0 + uTime) - 0.5) * 0.018;
      col = mix(col, uFadeColor, uFade);
      gl_FragColor = vec4(col, c.a);
    }`,
};

export function createPost(renderer, scene, camera) {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.32, 0.55, 0.86);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const grade = new ShaderPass(GradeShader);
  composer.addPass(grade);
  return { composer, bloom, grade };
}
