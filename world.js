// Hakim Redjem — Cinematic 3D Tokyo Diorama (Three.js + LittlestTokyo GLB + Poly Haven HDRI)
// Features: Hand-sculpted animated Tokyo diorama (CC-BY 4.0 Glen Fox), real HDRI IBL lighting,
// planar wet mirror reflection (Reflector) with rain ripples, selective emissive window bloom,
// moving tram headlight, atmospheric twilight sky shader, bokeh motes, rain & smooth OrbitControls.

import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { RGBELoader } from "three/addons/loaders/RGBELoader.js";
import { Reflector } from "three/addons/objects/Reflector.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

const MODEL_URL = "https://cdn.jsdelivr.net/gh/mrdoob/three.js@r170/examples/models/gltf/LittlestTokyo.glb";
const DRACO_PATH = "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/gltf/";
const HDRI_URLS = {
  dark:  "https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/shanghai_bund_1k.hdr",
  light: "https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/venice_sunset_1k.hdr",
};

const THEMES = {
  dark: {
    fogColor: 0x101425,
    fogDensity: 0.044,
    skyTop: 0x090c1a,
    skyMid: 0x1b2242,
    skyHorizon: 0x352544,
    starAlpha: 0.85,
    envIntensity: 0.72,
    exposure: 1.08,
    hemiSky: 0x7088eb,
    hemiGround: 0x13172b,
    hemiInt: 0.62,
    dirColor: 0xa4bcff,
    dirInt: 1.25,
    dirPos: [-6.5, 9.5, 6.0],
    shopWarmInt: 7.2,
    cornerCyanInt: 5.8,
    roofCoralInt: 4.4,
    rimWisteriaInt: 4.2,
    tramHeadInt: 4.8,
    interiorEmissive: 0xffd59e,
    interiorInt: 2.35,
    lampEmissive: 0xff925c,
    lampInt: 3.4,
    lampOpacity: 0.28,
    outlineColor: 0x121626,
    bloomStrength: 0.56,
    bloomRadius: 0.64,
    bloomThreshold: 0.70,
    mirrorDarken: 0x0c1020,
    mirrorOpacity: 0.44,
    rainOpacity: 0.30,
    motesOpacity: 0.88,
  },
  light: {
    fogColor: 0xdfe4f2,
    fogDensity: 0.022,
    skyTop: 0x6f96d4,
    skyMid: 0xc2d4ef,
    skyHorizon: 0xf7dfc9,
    starAlpha: 0.0,
    envIntensity: 1.12,
    exposure: 1.02,
    hemiSky: 0xf4f7ff,
    hemiGround: 0x8992b3,
    hemiInt: 1.15,
    dirColor: 0xffe6c7,
    dirInt: 2.5,
    dirPos: [7.5, 10.5, 6.5],
    shopWarmInt: 1.2,
    cornerCyanInt: 0.8,
    roofCoralInt: 0.5,
    rimWisteriaInt: 0.4,
    tramHeadInt: 0.6,
    interiorEmissive: 0xffdfba,
    interiorInt: 0.42,
    lampEmissive: 0xffb88c,
    lampInt: 0.35,
    lampOpacity: 0.05,
    outlineColor: 0x242a40,
    bloomStrength: 0.16,
    bloomRadius: 0.42,
    bloomThreshold: 0.90,
    mirrorDarken: 0xcbd3e6,
    mirrorOpacity: 0.68,
    rainOpacity: 0.09,
    motesOpacity: 0.22,
  },
};

// Interactive station anchors (in normalized model coords: centered at X=0, Z=0, base on Y=0, height ~4.4)
const STATIONS = [
  { id: "projects",   anchor: new THREE.Vector3(-0.35, 1.35,  1.65), color: 0xff6e54 }, // Glowing corner storefront
  { id: "experience", anchor: new THREE.Vector3( 1.95, 1.15,  1.10), color: 0xff9b6a }, // Animated Tokyo tram & street curve
  { id: "stack",      anchor: new THREE.Vector3(-0.15, 3.65,  0.35), color: 0x57c9ed }, // Rooftop workshop & mechanical tower
  { id: "contact",    anchor: new THREE.Vector3(-2.15, 2.05,  0.65), color: 0x7f93f5 }, // Side balcony & glowing streetlamp
];

// Camera fly-to presets:
// Desktop presets offset `target` slightly right of the focal corner so the 490px right drawer leaves the subject framed cleanly.
const CAM_PRESETS = {
  overview:   { pos: new THREE.Vector3(4.9,  3.2,  7.4),  target: new THREE.Vector3(0.0,  2.05, 0.0) },
  projects:   { pos: new THREE.Vector3(0.95, 1.75, 5.25), target: new THREE.Vector3(0.55, 1.45, 0.95) },
  experience: { pos: new THREE.Vector3(5.35, 1.85, 3.65), target: new THREE.Vector3(1.55, 1.25, 0.35) },
  stack:      { pos: new THREE.Vector3(3.15, 4.95, 4.65), target: new THREE.Vector3(0.85, 3.35, 0.15) },
  contact:    { pos: new THREE.Vector3(-5.15, 2.55, 4.05), target: new THREE.Vector3(-1.35, 2.05, 0.85) },
};

const CAM_PRESETS_MOBILE = {
  // Lower target.y pushes the diorama into the upper 55% of portrait screens, above the hero HUD & dock.
  overview:   { pos: new THREE.Vector3(6.6,  4.1,  10.6), target: new THREE.Vector3(0.0,  1.05, 0.0) },
  // Station targets sit lower so the focal corner stays clearly visible in the top window above the bottom sheet.
  projects:   { pos: new THREE.Vector3(0.15, 1.85, 6.8),  target: new THREE.Vector3(-0.25, 0.25, 1.2) },
  experience: { pos: new THREE.Vector3(6.6,  2.1,  5.0),  target: new THREE.Vector3(1.8,   0.1,  0.85) },
  stack:      { pos: new THREE.Vector3(3.6,  5.35, 6.2),  target: new THREE.Vector3(-0.1,  2.25, 0.25) },
  contact:    { pos: new THREE.Vector3(-6.4, 2.75, 5.4),  target: new THREE.Vector3(-2.0,  0.85, 0.6) },
};

function makeGlowSpriteTexture() {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.28, "rgba(255,255,255,0.65)");
  g.addColorStop(0.65, "rgba(255,255,255,0.14)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createTokyoWorld(canvas, {
  initialTheme = "dark",
  onSelectStation = () => {},
  onHoverStation = () => {},
  onWaypointsFrame = () => {},
  onLoadProgress = () => {},
  onLoadReady = () => {},
  onLoadError = () => {},
} = {}) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: "high-performance",
    });
  } catch {
    return null;
  }

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isMobile = () => window.innerWidth <= 860;
  const isPortrait = () => window.innerHeight > window.innerWidth;

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile() ? 1.5 : 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = THEMES.dark.exposure;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(THEMES.dark.fogColor, THEMES.dark.fogDensity);

  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 120);
  const startPreset = (isMobile() && isPortrait()) ? CAM_PRESETS_MOBILE.overview : CAM_PRESETS.overview;
  camera.position.copy(startPreset.pos).multiplyScalar(1.2); // subtle cinematic intro glide-in

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.055;
  controls.enablePan = false;
  controls.minDistance = 4.0;
  controls.maxDistance = 16.5;
  controls.minPolarAngle = 0.25;
  controls.maxPolarAngle = Math.PI * 0.482; // stay cleanly above the wet mirror surface
  controls.target.copy(startPreset.target);
  controls.update();

  // ---------- Post-Processing (Selective Bloom + ACES Output) ----------
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(1, 1),
    THEMES.dark.bloomStrength,
    THEMES.dark.bloomRadius,
    THEMES.dark.bloomThreshold
  );
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());

  // ---------- 1. Filmic Gradient Sky Dome Shader + Stars ----------
  const skyUniforms = {
    uTop:      { value: new THREE.Color(THEMES.dark.skyTop) },
    uMid:      { value: new THREE.Color(THEMES.dark.skyMid) },
    uHorizon:  { value: new THREE.Color(THEMES.dark.skyHorizon) },
    uFog:      { value: new THREE.Color(THEMES.dark.fogColor) },
    uStar:     { value: THEMES.dark.starAlpha },
    uTime:     { value: 0 },
  };
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: skyUniforms,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uTop;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      uniform vec3 uFog;
      uniform float uStar;
      uniform float uTime;
      varying vec3 vDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      void main() {
        float h = clamp(vDir.y, 0.0, 1.0);
        // Seamless blend from floor fog at horizon -> glowing city haze band -> dusk mid -> zenith
        vec3 col = mix(uFog, uHorizon, smoothstep(0.0, 0.08, h));
        col = mix(col, uMid, smoothstep(0.07, 0.30, h));
        col = mix(col, uTop, smoothstep(0.26, 0.85, h));

        // Subtle twinkling night stars in upper dome
        if (uStar > 0.01 && h > 0.16) {
          vec2 uv = floor(vec2(atan(vDir.x, vDir.z), asin(h)) * 90.0);
          float r = hash(uv);
          if (r > 0.994) {
            float tw = 0.55 + 0.45 * sin(uTime * 1.8 + r * 62.0);
            col += vec3(0.85, 0.9, 1.0) * tw * uStar * smoothstep(0.16, 0.42, h) * 0.8;
          }
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(58, 32, 20), skyMat);
  scene.add(skyDome);

  // ---------- 2. Studio Lighting Rig ----------
  const hemi = new THREE.HemisphereLight(THEMES.dark.hemiSky, THEMES.dark.hemiGround, THEMES.dark.hemiInt);
  scene.add(hemi);

  const dirLight = new THREE.DirectionalLight(THEMES.dark.dirColor, THEMES.dark.dirInt);
  dirLight.position.set(...THEMES.dark.dirPos);
  dirLight.castShadow = true;
  const shadowRes = isMobile() ? 1024 : 2048;
  dirLight.shadow.mapSize.set(shadowRes, shadowRes);
  dirLight.shadow.camera.near = 1.5;
  dirLight.shadow.camera.far = 26;
  const sd = 5.4;
  dirLight.shadow.camera.left = -sd;
  dirLight.shadow.camera.right = sd;
  dirLight.shadow.camera.top = sd;
  dirLight.shadow.camera.bottom = -sd;
  dirLight.shadow.bias = -0.0004;
  dirLight.shadow.normalBias = 0.032;
  scene.add(dirLight);

  // Diegetic practical lights sculpting warm Tokyo storefront amber vs cool electric cyan & wisteria rim
  const shopWarmLight = new THREE.PointLight(0xff8e4f, THEMES.dark.shopWarmInt, 7.5, 1.65);
  shopWarmLight.position.set(-0.25, 1.2, 2.25);
  scene.add(shopWarmLight);

  const cornerCyanLight = new THREE.PointLight(0x4dd2ff, THEMES.dark.cornerCyanInt, 7.5, 1.65);
  cornerCyanLight.position.set(2.55, 1.55, 1.95);
  scene.add(cornerCyanLight);

  const roofCoralLight = new THREE.PointLight(0xff6b54, THEMES.dark.roofCoralInt, 6.8, 1.7);
  roofCoralLight.position.set(-1.35, 3.85, 1.25);
  scene.add(roofCoralLight);

  const rimWisteriaLight = new THREE.PointLight(0x7f93f5, THEMES.dark.rimWisteriaInt, 9.0, 1.6);
  rimWisteriaLight.position.set(-3.1, 2.75, -2.4);
  scene.add(rimWisteriaLight);

  // Dynamic tram headlight (re-parented to the animated tram mesh once GLB loads!)
  const tramHeadLight = new THREE.PointLight(0xffd28a, THEMES.dark.tramHeadInt, 5.5, 1.75);
  tramHeadLight.position.set(0, 0.7, 0);
  scene.add(tramHeadLight);

  // ---------- 3. Real-Time Planar Wet Mirror Floor (Reflector) + Radial Fog Glaze + Ripples ----------
  const mirrorGeo = new THREE.CircleGeometry(13, 64);
  const mirrorCap = isMobile() ? 512 : 1024;
  const mirror = new Reflector(mirrorGeo, {
    clipBias: 0.004,
    textureWidth: Math.min(mirrorCap, Math.floor(window.innerWidth * 0.75)),
    textureHeight: Math.min(mirrorCap, Math.floor(window.innerHeight * 0.75)),
    color: 0x9aa8cc,
  });
  mirror.rotation.x = -Math.PI / 2;
  mirror.position.y = -0.012;
  scene.add(mirror);

  // Custom wet-asphalt radial glaze on top of Reflector:
  // lets the crisp Tokyo building + moving tram reflection shine in the wet puddles around the diorama,
  // adds subtle animated raindrop ripple highlights, and smoothly fades to the fog horizon with zero hard edge!
  const floorUniforms = {
    uColor:   { value: new THREE.Color(THEMES.dark.mirrorDarken) },
    uFog:     { value: new THREE.Color(THEMES.dark.fogColor) },
    uOpacity: { value: THEMES.dark.mirrorOpacity },
    uRipple:  { value: 0.35 },
    uTime:    { value: 0 },
  };
  const floorOverlay = new THREE.Mesh(
    new THREE.CircleGeometry(42, 64),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: floorUniforms,
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform vec3 uFog;
        uniform float uOpacity;
        uniform float uRipple;
        uniform float uTime;
        varying vec3 vWorldPos;

        float rippleRing(vec2 p, vec2 center, float phase) {
          float t = fract(uTime * 0.55 + phase);
          float d = length(p - center);
          float radius = 0.12 + t * 0.85;
          float ring = smoothstep(0.055, 0.0, abs(d - radius));
          return ring * (1.0 - t) * (1.0 - t);
        }

        void main() {
          vec2 p = vWorldPos.xz;
          float dist = length(p);

          // Glossy wet asphalt puddle transparency near diorama -> opaque mist further out
          float puddleNoise = 0.5 + 0.5 * sin(p.x * 1.15 + sin(p.y * 0.9)) * cos(p.y * 1.05);
          float centerAlpha = mix(uOpacity, uOpacity + 0.24, puddleNoise);
          float edgeFade = smoothstep(3.8, 11.2, dist);
          float alpha = mix(centerAlpha, 1.0, edgeFade);

          // Subtle shadow ring right under diorama footprint
          float contactShadow = smoothstep(3.2, 1.6, dist) * 0.32;
          vec3 col = mix(uColor, uFog, smoothstep(5.0, 14.5, dist));
          col *= (1.0 - contactShadow);

          // Animated raindrop ripple rings in surrounding wet street
          float rip = 0.0;
          rip += rippleRing(p, vec2( 2.6,  2.8), 0.12);
          rip += rippleRing(p, vec2(-2.2,  3.1), 0.48);
          rip += rippleRing(p, vec2( 3.6, -1.2), 0.77);
          rip += rippleRing(p, vec2(-3.2, -1.8), 0.31);
          rip += rippleRing(p, vec2( 0.4,  3.7), 0.63);
          rip += rippleRing(p, vec2(-0.9, -3.5), 0.91);
          col += vec3(0.55, 0.72, 1.0) * rip * uRipple * (1.0 - edgeFade);

          gl_FragColor = vec4(col, alpha);
        }
      `,
    })
  );
  floorOverlay.rotation.x = -Math.PI / 2;
  floorOverlay.position.y = -0.004;
  scene.add(floorOverlay);

  // Subtle shadow-receiving plane directly beneath the diorama so cast shadows ground it
  const shadowCatcher = new THREE.Mesh(
    new THREE.CircleGeometry(10, 48),
    new THREE.ShadowMaterial({ opacity: 0.38 })
  );
  shadowCatcher.rotation.x = -Math.PI / 2;
  shadowCatcher.position.y = 0.002;
  shadowCatcher.receiveShadow = true;
  scene.add(shadowCatcher);

  // ---------- 4. Atmospheric Rain Streaks & Glowing Bokeh Motes ----------
  const rainCount = 260;
  const rainPositions = new Float32Array(rainCount * 6);
  const rainSpeeds = new Float32Array(rainCount);
  for (let i = 0; i < rainCount; i++) {
    const x = (Math.random() - 0.5) * 16;
    const y = Math.random() * 10;
    const z = (Math.random() - 0.5) * 16;
    rainPositions[i * 6 + 0] = x;
    rainPositions[i * 6 + 1] = y;
    rainPositions[i * 6 + 2] = z;
    rainPositions[i * 6 + 3] = x - 0.06;
    rainPositions[i * 6 + 4] = y - 0.42;
    rainPositions[i * 6 + 5] = z;
    rainSpeeds[i] = 8.5 + Math.random() * 5.0;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute("position", new THREE.BufferAttribute(rainPositions, 3));
  const rainMat = new THREE.LineBasicMaterial({
    color: 0xa4bcff,
    transparent: true,
    opacity: THEMES.dark.rainOpacity,
    depthWrite: false,
  });
  const rainLines = new THREE.LineSegments(rainGeo, rainMat);
  scene.add(rainLines);

  // Soft glowing twilight fireflies / bokeh motes drifting around the diorama
  const moteCount = 72;
  const motePos = new Float32Array(moteCount * 3);
  const moteCol = new Float32Array(moteCount * 3);
  const moteMeta = [];
  const palette = [new THREE.Color(0xff7d5c), new THREE.Color(0x63d6ff), new THREE.Color(0x94a6ff), new THREE.Color(0xffd28c)];
  for (let i = 0; i < moteCount; i++) {
    const ang = Math.random() * Math.PI * 2;
    const rad = 2.4 + Math.random() * 4.8;
    const y = 0.35 + Math.random() * 5.2;
    motePos[i * 3 + 0] = Math.cos(ang) * rad;
    motePos[i * 3 + 1] = y;
    motePos[i * 3 + 2] = Math.sin(ang) * rad;
    const c = palette[i % palette.length];
    moteCol[i * 3 + 0] = c.r;
    moteCol[i * 3 + 1] = c.g;
    moteCol[i * 3 + 2] = c.b;
    moteMeta.push({ ang, rad, y, speed: 0.08 + Math.random() * 0.16, bob: Math.random() * Math.PI * 2 });
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute("position", new THREE.BufferAttribute(motePos, 3));
  moteGeo.setAttribute("color", new THREE.BufferAttribute(moteCol, 3));
  const moteMat = new THREE.PointsMaterial({
    size: 0.19,
    map: makeGlowSpriteTexture(),
    vertexColors: true,
    transparent: true,
    opacity: THEMES.dark.motesOpacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  scene.add(motes);

  // ---------- 5. Subtle Glowing 3D Beacon Rings & Raycast Hit Targets ----------
  const hitTargets = [];
  const beaconVisuals = new Map();
  const beaconGroup = new THREE.Group();
  scene.add(beaconGroup);

  STATIONS.forEach((st) => {
    // Invisible generous click hit-sphere
    const hitMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.62, 12, 10),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitMesh.position.copy(st.anchor);
    hitMesh.userData.station = st.id;
    beaconGroup.add(hitMesh);
    hitTargets.push(hitMesh);

    // Subtle crisp pulsing core dot + soft halo ring
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 12, 10),
      new THREE.MeshBasicMaterial({ color: st.color })
    );
    core.position.copy(st.anchor);
    beaconGroup.add(core);
    beaconVisuals.set(st.id, core);
  });

  // ---------- 6. Real HDRI Environment Map Loader (PMREMGenerator) ----------
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const rgbeLoader = new RGBELoader();
  const envCache = {};
  let activeTheme = initialTheme === "light" ? "light" : "dark";

  function loadHdri(themeKey) {
    if (envCache[themeKey]) {
      if (activeTheme === themeKey) scene.environment = envCache[themeKey];
      return;
    }
    rgbeLoader.load(
      HDRI_URLS[themeKey],
      (hdrTex) => {
        const envRT = pmrem.fromEquirectangular(hdrTex);
        hdrTex.dispose();
        envCache[themeKey] = envRT.texture;
        if (activeTheme === themeKey) {
          scene.environment = envRT.texture;
          if (reducedMotion) renderOnce();
        }
      },
      undefined,
      () => { /* Non-fatal if HDRI CDN is slow; local lighting rig still lights scene cleanly */ }
    );
  }

  // ---------- 7. Load Hand-Sculpted Animated LittlestTokyo.glb (Draco) ----------
  let mixer = null;
  let dioramaRoot = null;
  let tramNode = null;
  const interiorMats = [];
  const lampMats = [];
  const outlineMats = [];

  const dracoLoader = new DRACOLoader();
  dracoLoader.setDecoderPath(DRACO_PATH);
  const gltfLoader = new GLTFLoader();
  gltfLoader.setDRACOLoader(dracoLoader);

  function applyMaterialMood(themeKey) {
    const cfg = THEMES[themeKey];
    interiorMats.forEach((m) => {
      m.emissive.setHex(cfg.interiorEmissive);
      m.emissiveIntensity = cfg.interiorInt;
      m.needsUpdate = true;
    });
    lampMats.forEach((m) => {
      m.emissive.setHex(cfg.lampEmissive);
      m.emissiveIntensity = cfg.lampInt;
      m.opacity = cfg.lampOpacity;
      m.needsUpdate = true;
    });
    outlineMats.forEach((m) => {
      m.color.setHex(cfg.outlineColor);
    });
  }

  gltfLoader.load(
    MODEL_URL,
    (gltf) => {
      const model = gltf.scene;
      model.scale.set(0.01, 0.01, 0.01);
      model.updateMatrixWorld(true);

      // Auto-center X/Z and ground base flush on Y = 0
      const box = new THREE.Box3().setFromObject(model);
      const center = box.getCenter(new THREE.Vector3());
      model.position.set(-center.x, -box.min.y, -center.z);
      model.updateMatrixWorld(true);

      model.traverse((obj) => {
        if (obj.name === "Object675") tramNode = obj;
        if (!obj.isMesh) return;
        const mat = obj.material;
        const name = (mat?.name || "").toLowerCase();
        const isOutline = name.includes("outline");
        const isLamp = name.includes("5518");
        const isInterior = name.includes("interior");

        obj.castShadow = !isOutline && !isLamp && !mat?.transparent;
        obj.receiveShadow = !isOutline && !isLamp;

        if (mat) {
          if (isInterior) interiorMats.push(mat);
          else if (isLamp) lampMats.push(mat);
          else if (isOutline) outlineMats.push(mat);
          else if (name.includes("metal") || name.includes("glass")) {
            mat.envMapIntensity = 1.45;
          }
        }
      });

      dioramaRoot = model;
      scene.add(model);

      // Play all 96 animation channels (moving Tokyo tram, flapping birds, cat, swaying wires!)
      if (gltf.animations && gltf.animations.length) {
        mixer = new THREE.AnimationMixer(model);
        const action = mixer.clipAction(gltf.animations[0]);
        action.play();
        if (reducedMotion) {
          mixer.update(1.2); // settle on an expressive mid-frame
        }
      }

      applyMaterialMood(activeTheme);
      // Smoothly glide camera in from intro distance to overview framing
      flyTo("overview", 1.15);
      onLoadReady();
      if (reducedMotion) renderOnce();
    },
    (xhr) => {
      const total = xhr.total || 4135000;
      onLoadProgress(Math.min(99, Math.round((xhr.loaded / total) * 100)));
    },
    (err) => {
      onLoadError(err);
    }
  );

  // ---------- 8. Smooth Camera Fly-To & Raycasting ----------
  let activeStation = "overview";
  let isFlying = false;
  let flyElapsed = 0;
  let flyDuration = 0.85;
  const flyFromPos = new THREE.Vector3();
  const flyToPos = new THREE.Vector3();
  const flyFromTarget = new THREE.Vector3();
  const flyToTarget = new THREE.Vector3();

  function flyTo(station, duration = 0.85) {
    activeStation = station in CAM_PRESETS ? station : "overview";
    const bank = (isMobile() && isPortrait()) ? CAM_PRESETS_MOBILE : CAM_PRESETS;
    const preset = bank[activeStation];

    if (reducedMotion) {
      camera.position.copy(preset.pos);
      controls.target.copy(preset.target);
      controls.update();
      isFlying = false;
      renderOnce();
      return;
    }

    flyFromPos.copy(camera.position);
    flyToPos.copy(preset.pos);
    flyFromTarget.copy(controls.target);
    flyToTarget.copy(preset.target);
    flyElapsed = 0;
    flyDuration = duration;
    isFlying = true;
  }

  // Stop camera glide immediately if the user manually orbits/zooms
  controls.addEventListener("start", () => { isFlying = false; });

  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  let hoveredStation = null;
  let downX = 0, downY = 0;
  let dragMoved = false;

  function pickStation(clientX, clientY, allowBuildingFallback = false) {
    const rect = canvas.getBoundingClientRect();
    pointerNdc.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    pointerNdc.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, camera);

    const beaconHits = raycaster.intersectObjects(hitTargets, false);
    if (beaconHits.length) return beaconHits[0].object.userData.station;

    if (allowBuildingFallback && dioramaRoot) {
      const buildingHits = raycaster.intersectObject(dioramaRoot, true);
      if (buildingHits.length) {
        const pt = buildingHits[0].point;
        let bestId = "projects";
        let bestDist = Infinity;
        for (const st of STATIONS) {
          const d = pt.distanceTo(st.anchor);
          if (d < bestDist) { bestDist = d; bestId = st.id; }
        }
        return bestId;
      }
    }
    return null;
  }

  canvas.addEventListener("pointerdown", (e) => {
    downX = e.clientX;
    downY = e.clientY;
    dragMoved = false;
  });

  canvas.addEventListener("pointermove", (e) => {
    if (e.buttons > 0 && Math.hypot(e.clientX - downX, e.clientY - downY) > 6) {
      dragMoved = true;
    }
    if (e.buttons > 0) {
      canvas.style.cursor = "grabbing";
      return;
    }
    const hit = pickStation(e.clientX, e.clientY, false);
    if (hit !== hoveredStation) {
      hoveredStation = hit;
      onHoverStation(hit);
    }
    canvas.style.cursor = hit ? "pointer" : "grab";
  });

  canvas.addEventListener("pointerup", (e) => {
    if (dragMoved) {
      canvas.style.cursor = hoveredStation ? "pointer" : "grab";
      return;
    }
    const hit = pickStation(e.clientX, e.clientY, true);
    if (hit) {
      flyTo(hit);
      onSelectStation(hit);
    } else if (activeStation !== "overview") {
      flyTo("overview");
      onSelectStation("overview");
    }
  });

  // ---------- 9. Theme Switching (Tokyo Rain Twilight <-> Golden Hour Day) ----------
  function applyTheme(themeKey) {
    activeTheme = themeKey === "light" ? "light" : "dark";
    const cfg = THEMES[activeTheme];

    scene.fog.color.setHex(cfg.fogColor);
    scene.fog.density = cfg.fogDensity;
    scene.environmentIntensity = cfg.envIntensity;
    renderer.toneMappingExposure = cfg.exposure;

    skyUniforms.uTop.value.setHex(cfg.skyTop);
    skyUniforms.uMid.value.setHex(cfg.skyMid);
    skyUniforms.uHorizon.value.setHex(cfg.skyHorizon);
    skyUniforms.uFog.value.setHex(cfg.fogColor);
    skyUniforms.uStar.value = cfg.starAlpha;

    hemi.color.setHex(cfg.hemiSky);
    hemi.groundColor.setHex(cfg.hemiGround);
    hemi.intensity = cfg.hemiInt;
    dirLight.color.setHex(cfg.dirColor);
    dirLight.intensity = cfg.dirInt;
    dirLight.position.set(...cfg.dirPos);

    shopWarmLight.intensity = cfg.shopWarmInt;
    cornerCyanLight.intensity = cfg.cornerCyanInt;
    roofCoralLight.intensity = cfg.roofCoralInt;
    rimWisteriaLight.intensity = cfg.rimWisteriaInt;
    tramHeadLight.intensity = cfg.tramHeadInt;

    bloomPass.strength = cfg.bloomStrength;
    bloomPass.radius = cfg.bloomRadius;
    bloomPass.threshold = cfg.bloomThreshold;

    floorUniforms.uColor.value.setHex(cfg.mirrorDarken);
    floorUniforms.uFog.value.setHex(cfg.fogColor);
    floorUniforms.uOpacity.value = cfg.mirrorOpacity;
    floorUniforms.uRipple.value = activeTheme === "dark" ? 0.42 : 0.14;

    rainMat.opacity = cfg.rainOpacity;
    moteMat.opacity = cfg.motesOpacity;

    applyMaterialMood(activeTheme);
    loadHdri(activeTheme);
    if (reducedMotion) renderOnce();
  }

  // ---------- 10. Resize, Waypoint Projection & Animation Loop ----------
  let lastMobileLayout = isMobile() && isPortrait();
  function resize() {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    const aspect = w / h;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile() ? 1.5 : 2));
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    bloomPass.resolution.set(w, h);
    camera.aspect = aspect;
    // Widen FOV gracefully on portrait screens so the full diorama stays cleanly framed horizontally
    camera.fov = aspect < 0.85 ? Math.min(54, Math.round(38 / Math.pow(aspect, 0.34))) : 38;
    camera.updateProjectionMatrix();

    const nowMobileLayout = isMobile() && isPortrait();
    if (nowMobileLayout !== lastMobileLayout) {
      lastMobileLayout = nowMobileLayout;
      flyTo(activeStation, 0.4);
    }
    if (reducedMotion) renderOnce();
  }
  window.addEventListener("resize", resize);

  const projVec = new THREE.Vector3();
  const tramWorldPos = new THREE.Vector3();
  const clock = new THREE.Clock();

  function emitWaypoints() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (isMobile()) return; // Mobile uses the dedicated bottom dock + direct tap on the 3D scene
    const list = STATIONS.map((st) => {
      projVec.copy(st.anchor).project(camera);
      const rawX = (projVec.x * 0.5 + 0.5) * w;
      const rawY = (-projVec.y * 0.5 + 0.5) * h;
      return {
        id: st.id,
        x: Math.max(76, Math.min(w - 76, rawX)),
        y: Math.max(76, Math.min(h - 76, rawY)),
        visible: projVec.z < 1 && projVec.z > -1,
      };
    });
    onWaypointsFrame(list);
  }

  function renderOnce() {
    controls.update();
    composer.render();
    emitWaypoints();
  }

  let paused = false;
  function animate() {
    requestAnimationFrame(animate);
    if (paused || document.hidden) return;
    const dt = Math.min(0.05, clock.getDelta());
    const t = clock.elapsedTime;

    // Update GLTF keyframe animation (moving Tokyo tram, flapping birds, swaying wires)
    if (mixer) mixer.update(dt);

    // Track moving tram headlight in real time!
    if (tramNode) {
      tramNode.getWorldPosition(tramWorldPos);
      tramHeadLight.position.set(tramWorldPos.x, tramWorldPos.y + 0.45, tramWorldPos.z + 0.45);
    }

    // Eased camera fly-to transition
    if (isFlying) {
      flyElapsed += dt;
      const p = Math.min(1, flyElapsed / flyDuration);
      const ease = 1 - Math.pow(1 - p, 3);
      camera.position.lerpVectors(flyFromPos, flyToPos, ease);
      controls.target.lerpVectors(flyFromTarget, flyToTarget, ease);
      if (p >= 1) isFlying = false;
    }

    controls.update();

    // Subtle living light breathing on storefront warm glow
    const themeCfg = THEMES[activeTheme];
    shopWarmLight.intensity = themeCfg.shopWarmInt * (0.94 + Math.sin(t * 2.4) * 0.06);

    // Shader time updates
    skyUniforms.uTime.value = t;
    floorUniforms.uTime.value = t;

    // Falling rain streaks
    const rArr = rainGeo.attributes.position.array;
    for (let i = 0; i < rainCount; i++) {
      const dy = rainSpeeds[i] * dt;
      rArr[i * 6 + 1] -= dy;
      rArr[i * 6 + 4] -= dy;
      if (rArr[i * 6 + 1] < 0) {
        const y = 8.5 + Math.random() * 2.5;
        const x = (Math.random() - 0.5) * 16;
        const z = (Math.random() - 0.5) * 16;
        rArr[i * 6 + 0] = x;
        rArr[i * 6 + 1] = y;
        rArr[i * 6 + 2] = z;
        rArr[i * 6 + 3] = x - 0.06;
        rArr[i * 6 + 4] = y - 0.42;
        rArr[i * 6 + 5] = z;
      }
    }
    rainGeo.attributes.position.needsUpdate = true;

    // Floating twilight bokeh motes
    const mArr = moteGeo.attributes.position.array;
    for (let i = 0; i < moteCount; i++) {
      const m = moteMeta[i];
      m.ang += m.speed * dt;
      mArr[i * 3 + 0] = Math.cos(m.ang) * m.rad;
      mArr[i * 3 + 1] = m.y + Math.sin(t * 1.1 + m.bob) * 0.25;
      mArr[i * 3 + 2] = Math.sin(m.ang) * m.rad;
    }
    moteGeo.attributes.position.needsUpdate = true;

    // Subtle beacon pulse
    for (const [id, mesh] of beaconVisuals.entries()) {
      const s = id === hoveredStation ? 1.55 : 0.9 + Math.sin(t * 3.0) * 0.16;
      mesh.scale.setScalar(s);
    }

    composer.render();
    emitWaypoints();
  }

  applyTheme(activeTheme);
  resize();
  if (reducedMotion) renderOnce();
  else animate();

  return {
    setStation: (st) => flyTo(st),
    setTheme: applyTheme,
    setPaused: (v) => { paused = !!v; },
    getStation: () => activeStation,
  };
}
