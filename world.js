// Hakim Redjem — Interactive Personal Toulouse–Tokyo Midnight Dev Studio
// Combines 7 real CC0 Poly Haven photogrammetry GLTF props + 1K PBR walnut/plaster textures + HDRIs,
// interactive hakimOS ultrawide monitor, playable mini R-Type CRT, clickable architect lamp,
// physics Isaac D6 die, live-typing mechanical keyboard, Web Audio lo-fi rain cassette deck,
// rainy Tokyo skyline window with gliding train, and LIVE Cinéma PBR <-> Lo-fi Cyber style switcher!

import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RGBELoader } from "three/addons/loaders/RGBELoader.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import {
  createMonitorScreen,
  createRetroCrtScreen,
  createWallPosterTexture,
  createDigitalClockScreen,
  createIsaacPosterTexture,
  createPokemonPosterTexture,
  createLofiAudioEngine,
} from "./screens.js?v=7";
import {
  createRainWindowMaterial,
  createSteamMesh,
  createTokyoBackdrop,
  createIsaacD6,
} from "./shaders.js?v=4";

const PH_MODELS = {
  lamp:     "https://dl.polyhaven.org/file/ph-assets/Models/gltf/1k/desk_lamp_arm_01/desk_lamp_arm_01_1k.gltf",
  tv:       "https://dl.polyhaven.org/file/ph-assets/Models/gltf/1k/television_02/television_02_1k.gltf",
  cassette: "https://dl.polyhaven.org/file/ph-assets/Models/gltf/1k/cassette_player/cassette_player_1k.gltf",
  plant:    "https://dl.polyhaven.org/file/ph-assets/Models/gltf/1k/potted_plant_04/potted_plant_04_1k.gltf",
  tea:      "https://dl.polyhaven.org/file/ph-assets/Models/gltf/1k/tea_set_01/tea_set_01_1k.gltf",
};

const PH_TEXTURES = {
  walnutDiff:  "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/american_walnut_veneer/american_walnut_veneer_diff_1k.jpg",
  walnutNor:   "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/american_walnut_veneer/american_walnut_veneer_nor_gl_1k.jpg",
  walnutRough: "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/american_walnut_veneer/american_walnut_veneer_rough_1k.jpg",
  wallDiff:    "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/blue_plaster_wall/blue_plaster_wall_diff_1k.jpg",
  wallNor:     "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/blue_plaster_wall/blue_plaster_wall_nor_gl_1k.jpg",
  wallRough:   "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/blue_plaster_wall/blue_plaster_wall_rough_1k.jpg",
};

const HDRI_URLS = {
  dark:  "https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/shanghai_bund_1k.hdr",
  light: "https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/venice_sunset_1k.hdr",
};

const DESK_Y = 0.76;
const D6_PROJECTS = ["mydexpogo", "evascrim", "isaac", "hololens", "rtype", "arcade"];

// Clean 2-camera choreography: full studio overview & focused ultrawide computer (hakimOS)
const CAM_DESKTOP = {
  overview: { pos: new THREE.Vector3( 0.66, 1.46,  1.66), target: new THREE.Vector3(-0.06, 1.06, -0.18) },
  computer: { pos: new THREE.Vector3(-0.02, 1.09,  0.54), target: new THREE.Vector3(-0.02, 1.07, -0.28) },
};

const CAM_MOBILE = {
  overview: { pos: new THREE.Vector3( 0.62, 1.54,  2.15), target: new THREE.Vector3(-0.04, 0.82, -0.15) },
  computer: { pos: new THREE.Vector3(-0.02, 1.09,  0.88), target: new THREE.Vector3(-0.02, 0.98, -0.28) },
};

function makeSoftDotTexture() {
  const c = document.createElement("canvas");
  c.width = 64; c.height = 64;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.35, "rgba(255,255,255,0.55)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createTokyoWorld(canvas, {
  initialLang = "fr",
  onSelectStation = () => {},
  onInteract = () => {},
  onProjectChange = () => {},
  onLoadProgress = () => {},
  onLoadReady = () => {},
} = {}) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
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
  renderer.toneMappingExposure = 0.96;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b0e1d);
  // Subtle distant fog only — keeps the indoor desk crisp and rich with zero milky haze
  scene.fog = new THREE.FogExp2(0x0b0e1d, 0.018);

  const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 45);
  const initCam = (isMobile() && isPortrait()) ? CAM_MOBILE.overview : CAM_DESKTOP.overview;
  camera.position.copy(initCam.pos);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.enablePan = false;
  controls.minDistance = 0.80;
  controls.maxDistance = 2.35;
  controls.minAzimuthAngle = -0.42;
  controls.maxAzimuthAngle = 0.85;
  controls.minPolarAngle = 0.78;
  controls.maxPolarAngle = 1.46;
  controls.target.copy(initCam.target);
  controls.update();

  // ---------- Post-Processing (Selective HDR-Only Bloom: threshold > 1.0 prevents white glare!) ----------
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloomPass = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.28, 0.44, 1.08);
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());

  // ---------- Interactive Registry ----------
  const hitObjects = [];
  function tag(obj, action, station = null) {
    obj.traverse((c) => {
      if (c.isMesh) {
        c.userData.action = action;
        if (station) c.userData.station = station;
        hitObjects.push(c);
      }
    });
  }

  // ---------- 1. Poly Haven 1K PBR Material Textures ----------
  const texLoader = new THREE.TextureLoader();
  function loadPbrTex(url, isColor, rx = 1, ry = 1) {
    const t = texLoader.load(url, () => { if (reducedMotion) renderOnce(); });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
    if (isColor) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }

  const matWalnut = new THREE.MeshStandardMaterial({
    color: 0xd8c6b6,
    map: loadPbrTex(PH_TEXTURES.walnutDiff, true, 2.2, 1.0),
    normalMap: loadPbrTex(PH_TEXTURES.walnutNor, false, 2.2, 1.0),
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: loadPbrTex(PH_TEXTURES.walnutRough, false, 2.2, 1.0),
    roughness: 0.72,
    metalness: 0.04,
  });

  const matWall = new THREE.MeshStandardMaterial({
    color: 0x697696,
    map: loadPbrTex(PH_TEXTURES.wallDiff, true, 2.5, 1.6),
    normalMap: loadPbrTex(PH_TEXTURES.wallNor, false, 2.5, 1.6),
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughnessMap: loadPbrTex(PH_TEXTURES.wallRough, false, 2.5, 1.6),
    roughness: 0.88,
    metalness: 0.02,
  });

  const matFloor = new THREE.MeshStandardMaterial({
    color: 0x52453d,
    map: loadPbrTex(PH_TEXTURES.walnutDiff, true, 4.0, 4.0),
    roughness: 0.65,
    metalness: 0.06,
  });

  const matAnodized = new THREE.MeshStandardMaterial({ color: 0x1a1e2b, roughness: 0.34, metalness: 0.78 });
  const matDarkSteel = new THREE.MeshStandardMaterial({ color: 0x141722, roughness: 0.45, metalness: 0.62 });
  const matTrim = new THREE.MeshStandardMaterial({ color: 0x202536, roughness: 0.65, metalness: 0.25 });

  // ---------- 2. Architectural L-Corner Room & Rainy Tokyo Window ----------
  const room = new THREE.Group();
  scene.add(room);

  // Floor
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 5.4), matFloor);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0.4, 0, 0.6);
  floor.receiveShadow = true;
  room.add(floor);

  // Back wall (z = -0.60)
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.0, 0.08), matWall);
  backWall.position.set(1.35, 1.5, -0.64);
  backWall.receiveShadow = true;
  room.add(backWall);

  // Baseboard molding
  const baseBack = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.11, 0.025), matTrim);
  baseBack.position.set(1.35, 0.055, -0.59);
  room.add(baseBack);

  // Left wall (x = -1.36) built around panoramic window opening: z in [-0.28, +0.96], y in [0.88, 2.08]
  function wallPiece(h, d, y, z) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.12, h, d), matWall);
    m.position.set(-1.36, y, z);
    m.receiveShadow = true;
    room.add(m);
  }
  wallPiece(0.88, 4.4, 0.44, 0.85);   // Below window
  wallPiece(0.92, 4.4, 2.54, 0.85);   // Above window
  wallPiece(1.20, 0.64, 1.48, -0.60); // Back jamb
  wallPiece(1.20, 2.20, 1.48, 2.06);  // Front jamb

  // Deep aluminum Japanese sliding window frame + sill
  const winGroup = new THREE.Group();
  const sill = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.036, 1.32), matWalnut);
  sill.position.set(-1.33, 0.88, 0.34);
  sill.receiveShadow = true;
  winGroup.add(sill);
  // Frame bars + center mullion
  const fTop = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.045, 1.28), matDarkSteel);
  fTop.position.set(-1.35, 2.07, 0.34);
  const fL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.22, 0.045), matDarkSteel);
  fL.position.set(-1.35, 1.48, -0.28);
  const fR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.22, 0.045), matDarkSteel);
  fR.position.set(-1.35, 1.48, 0.96);
  const fMid = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.20, 0.032), matDarkSteel);
  fMid.position.set(-1.34, 1.48, 0.34);
  winGroup.add(fTop, fL, fR, fMid);

  // Custom GLSL Raindrops-on-Glass Window Pane!
  const rainWinMat = createRainWindowMaterial();
  const rainPane = new THREE.Mesh(new THREE.PlaneGeometry(1.24, 1.20), rainWinMat);
  rainPane.position.set(-1.34, 1.48, 0.34);
  rainPane.rotation.y = Math.PI / 2;
  winGroup.add(rainPane);
  room.add(winGroup);
  tag(winGroup, "station", "experience");

  // Living Tokyo Twilight Skyline & Gliding Elevated Train outside the window
  const tokyoBackdrop = createTokyoBackdrop();
  scene.add(tokyoBackdrop.group);

  // ---------- 3. Walnut Studio Desk & Floating Shelf + Neon Bias LED Strips ----------
  const deskGroup = new THREE.Group();
  scene.add(deskGroup);

  const tabletop = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.044, 0.86), matWalnut);
  tabletop.position.set(0, DESK_Y - 0.022, -0.09);
  tabletop.castShadow = true;
  tabletop.receiveShadow = true;
  deskGroup.add(tabletop);

  // Sleek steel A-frame/box legs
  [-0.96, 0.96].forEach((lx) => {
    const legF = new THREE.Mesh(new THREE.BoxGeometry(0.045, DESK_Y - 0.044, 0.045), matDarkSteel);
    legF.position.set(lx, (DESK_Y - 0.044) / 2, 0.25);
    const legB = new THREE.Mesh(new THREE.BoxGeometry(0.045, DESK_Y - 0.044, 0.045), matDarkSteel);
    legB.position.set(lx, (DESK_Y - 0.044) / 2, -0.44);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.04, 0.72), matDarkSteel);
    bar.position.set(lx, 0.06, -0.095);
    [legF, legB, bar].forEach((m) => { m.castShadow = true; deskGroup.add(m); });
  });

  // Stitched dark felt deskmat
  const deskMat = new THREE.Mesh(
    new THREE.BoxGeometry(0.96, 0.005, 0.42),
    new THREE.MeshStandardMaterial({ color: 0x181c28, roughness: 0.94, metalness: 0.02 })
  );
  deskMat.position.set(-0.02, DESK_Y + 0.0025, 0.07);
  deskMat.receiveShadow = true;
  deskGroup.add(deskMat);

  // Floating walnut wall shelf (y = 1.56)
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.036, 0.24), matWalnut);
  shelf.position.set(-0.14, 1.56, -0.48);
  shelf.castShadow = true;
  shelf.receiveShadow = true;
  room.add(shelf);

  // Small stylized dev book stack on right end of shelf (Rust / C++ / AI)
  const bookSpecs = [
    { col: 0xc94932, h: 0.19, t: 0.032, x: 0.16, rot: 0 },
    { col: 0x3a6fb5, h: 0.17, t: 0.028, x: 0.192, rot: 0 },
    { col: 0x2f3b5c, h: 0.18, t: 0.03, x: 0.23, rot: -0.14 },
  ];
  bookSpecs.forEach((b) => {
    const bm = new THREE.Mesh(
      new THREE.BoxGeometry(b.t, b.h, 0.145),
      new THREE.MeshStandardMaterial({ color: b.col, roughness: 0.72 })
    );
    bm.position.set(b.x, 1.578 + b.h / 2, -0.48);
    bm.rotation.z = b.rot;
    bm.castShadow = true;
    room.add(bm);
  });

  // LED Neon Accent Bars (subtle in Cinéma mode, vivid glowing coral/cyan/wisteria in Lo-fi mode!)
  const ledDeskMat = new THREE.MeshStandardMaterial({ color: 0x57c9ed, emissive: 0x57c9ed, emissiveIntensity: 0.35 });
  const ledDeskBar = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.014, 0.014), ledDeskMat);
  ledDeskBar.position.set(0, DESK_Y - 0.035, -0.525);
  deskGroup.add(ledDeskBar);

  const ledShelfMat = new THREE.MeshStandardMaterial({ color: 0xff6e54, emissive: 0xff6e54, emissiveIntensity: 0.35 });
  const ledShelfBar = new THREE.Mesh(new THREE.BoxGeometry(1.10, 0.012, 0.012), ledShelfMat);
  ledShelfBar.position.set(-0.14, 1.538, -0.56);
  room.add(ledShelfBar);

  // ---------- 4. Centerpiece 34" Ultrawide Dev Monitor ("hakimOS") ----------
  const monitorScreen = createMonitorScreen();
  monitorScreen.setLang(initialLang);
  const monitorGroup = new THREE.Group();
  monitorGroup.position.set(-0.02, DESK_Y, -0.28);
  scene.add(monitorGroup);

  // Brushed aluminum base + neck + slim bezel body
  const standBase = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.014, 0.18), matAnodized);
  standBase.position.set(0, 0.007, 0.01);
  const standNeck = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.28, 0.035), matAnodized);
  standNeck.position.set(0, 0.15, -0.05);
  const monitorChassis = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.39, 0.034), matAnodized);
  monitorChassis.position.set(0, 0.32, 0);
  monitorChassis.castShadow = true;
  monitorGroup.add(standBase, standNeck, monitorChassis);

  // Rear bias light strip behind monitor
  const monBiasMat = new THREE.MeshStandardMaterial({ color: 0x7f93f5, emissive: 0x7f93f5, emissiveIntensity: 0.45 });
  const monBiasBar = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.018, 0.01), monBiasMat);
  monBiasBar.position.set(0, 0.32, -0.022);
  monitorGroup.add(monBiasBar);

  // Active raycastable 3D OS Display surface (matte anti-glare coating -> crisp text, zero specular blob!)
  const monScreenMat = new THREE.MeshStandardMaterial({
    map: monitorScreen.texture,
    emissive: 0xffffff,
    emissiveMap: monitorScreen.texture,
    emissiveIntensity: 0.86,
    roughness: 0.85,
    metalness: 0.02,
  });
  const monScreenMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 0.355), monScreenMat);
  monScreenMesh.position.set(0, 0.32, 0.019);
  monScreenMesh.userData.action = "monitor";
  monScreenMesh.userData.station = "projects";
  monitorGroup.add(monScreenMesh);
  hitObjects.push(monScreenMesh);
  tag(monitorChassis, "station", "projects");

  // ---------- 5. Interactive 65% Mechanical Keyboard + Mouse ----------
  const kbGroup = new THREE.Group();
  kbGroup.position.set(-0.07, DESK_Y + 0.005, 0.09);
  kbGroup.rotation.x = 0.09;
  scene.add(kbGroup);

  const kbCase = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.022, 0.132), matAnodized);
  kbCase.position.y = 0.011;
  kbCase.castShadow = true;
  kbGroup.add(kbCase);

  // Underglow plate (lights up vividly in Lo-fi mode!)
  const kbGlowMat = new THREE.MeshStandardMaterial({ color: 0x57c9ed, emissive: 0x57c9ed, emissiveIntensity: 0.2 });
  const kbPlate = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.004, 0.114), kbGlowMat);
  kbPlate.position.y = 0.0225;
  kbGroup.add(kbPlate);

  // 5 rows of individually pressable keycaps!
  const keyMeshes = [];
  const keyGeo = new THREE.BoxGeometry(0.018, 0.011, 0.018);
  const keyMatDark = new THREE.MeshStandardMaterial({ color: 0x262c3d, roughness: 0.55 });
  const keyMatCoral = new THREE.MeshStandardMaterial({ color: 0xff6e54, roughness: 0.45 });
  const keyMatCyan = new THREE.MeshStandardMaterial({ color: 0x57c9ed, roughness: 0.45 });
  for (let row = 0; row < 5; row++) {
    const cols = row === 4 ? 10 : 14;
    for (let col = 0; col < cols; col++) {
      const isEsc = row === 0 && col === 0;
      const isEnter = row === 2 && col === 13;
      const isSpace = row === 4 && col === 4;
      const w = isSpace ? 0.095 : 0.018;
      const k = new THREE.Mesh(
        isSpace ? new THREE.BoxGeometry(w, 0.011, 0.018) : keyGeo,
        isEsc ? keyMatCoral : (isEnter ? keyMatCyan : keyMatDark)
      );
      const kx = -0.15 + (isSpace ? 0.135 : col * 0.023 + (row === 4 && col > 4 ? 0.075 : 0));
      const kz = -0.044 + row * 0.022;
      k.position.set(kx, 0.028, kz);
      k.userData.restY = 0.028;
      k.userData.press = 0;
      kbGroup.add(k);
      keyMeshes.push(k);
    }
  }
  tag(kbGroup, "keyboard");

  // Sculpted ergonomic wireless mouse
  const mouseMesh = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.027, 0.048, 6, 12),
    new THREE.MeshStandardMaterial({ color: 0x202535, roughness: 0.32, metalness: 0.25 })
  );
  mouseMesh.rotation.x = Math.PI / 2;
  mouseMesh.scale.set(1.0, 1.0, 0.52);
  mouseMesh.position.set(0.28, DESK_Y + 0.018, 0.11);
  mouseMesh.castShadow = true;
  scene.add(mouseMesh);

  // ---------- 6. Tempered-Glass Custom PC Tower (Right Desk -> Stack & Outils!) ----------
  const pcGroup = new THREE.Group();
  pcGroup.position.set(0.78, DESK_Y, -0.14);
  pcGroup.rotation.y = -0.52;
  scene.add(pcGroup);

  // Chassis frame (translucent tinted mesh front & glass side so RGB fans & GPU clearly shine!)
  const pcBack = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.46, 0.02), matAnodized);
  pcBack.position.set(0, 0.23, -0.21);
  const pcRight = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.46, 0.44), matAnodized);
  pcRight.position.set(0.115, 0.23, 0);
  const pcTop = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.02, 0.44), matAnodized);
  pcTop.position.set(0, 0.45, 0);
  const pcBot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.07, 0.44), matAnodized);
  pcBot.position.set(0, 0.035, 0);
  // Slim front vertical pillars framing translucent front mesh panel
  const pcFrontL = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.46, 0.022), matAnodized);
  pcFrontL.position.set(-0.105, 0.23, 0.21);
  const pcFrontR = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.46, 0.022), matAnodized);
  pcFrontR.position.set(0.105, 0.23, 0.21);
  const pcFrontGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(0.19, 0.39),
    new THREE.MeshPhysicalMaterial({
      color: 0x101626,
      roughness: 0.16,
      metalness: 0.15,
      transparent: true,
      opacity: 0.28,
      clearcoat: 0.8,
    })
  );
  pcFrontGlass.position.set(0, 0.25, 0.212);
  [pcBack, pcRight, pcTop, pcBot, pcFrontL, pcFrontR].forEach((m) => { m.castShadow = true; pcGroup.add(m); });
  pcGroup.add(pcFrontGlass);

  // Motherboard + GPU + AIO CPU waterblock ring inside PC
  const mobo = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.30, 0.28), matDarkSteel);
  mobo.position.set(0.08, 0.26, -0.04);
  const gpu = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.036, 0.26), matAnodized);
  gpu.position.set(0.01, 0.20, -0.02);
  const gpuLedMat = new THREE.MeshStandardMaterial({ color: 0xff6e54, emissive: 0xff6e54, emissiveIntensity: 1.4 });
  const gpuLed = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.01, 0.22), gpuLedMat);
  gpuLed.position.set(-0.048, 0.20, -0.02);
  const aioMat = new THREE.MeshStandardMaterial({ color: 0x57c9ed, emissive: 0x57c9ed, emissiveIntensity: 1.6 });
  const aioRing = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.006, 8, 24), aioMat);
  aioRing.position.set(0.06, 0.31, -0.04);
  aioRing.rotation.y = Math.PI / 2;
  pcGroup.add(mobo, gpu, gpuLed, aioRing);

  // 3 Spinning Illuminated Cooling Fans
  const pcFans = [];
  const fanRingMats = [];
  [0.14, 0.26, 0.38].forEach((fy, idx) => {
    const fCol = idx === 0 ? 0xff6e54 : (idx === 1 ? 0x7f93f5 : 0x57c9ed);
    const rMat = new THREE.MeshStandardMaterial({ color: fCol, emissive: fCol, emissiveIntensity: 1.25 });
    fanRingMats.push(rMat);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.006, 8, 20), rMat);
    ring.position.set(0.0, fy, 0.195);
    pcGroup.add(ring);

    const hub = new THREE.Group();
    hub.position.set(0.0, fy, 0.19);
    for (let b = 0; b < 5; b++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.014, 0.006), matDarkSteel);
      blade.rotation.z = (b * Math.PI * 2) / 5;
      hub.add(blade);
    }
    pcGroup.add(hub);
    pcFans.push(hub);
  });

  // Tinted reflective tempered glass side panel
  const glassSide = new THREE.Mesh(
    new THREE.PlaneGeometry(0.42, 0.42),
    new THREE.MeshPhysicalMaterial({
      color: 0x162036,
      roughness: 0.08,
      metalness: 0.1,
      transparent: true,
      opacity: 0.34,
      clearcoat: 1.0,
    })
  );
  glassSide.position.set(-0.116, 0.24, 0);
  glassSide.rotation.y = -Math.PI / 2;
  pcGroup.add(glassSide);
  tag(pcGroup, "station", "stack");

  // ---------- 7. Interactive Sculpted Isaac D6 Die on Desk Mat ----------
  const isaacD6 = createIsaacD6(new THREE.Vector3(-0.37, DESK_Y + 0.005, 0.16));
  scene.add(isaacD6.mesh);
  tag(isaacD6.mesh, "d6");

  // ---------- 8. Decorative Wall Art Gallery (Zelda TP, Toulouse–Tokyo, Isaac, Pokémon) + Wall-Mounted VR Headset ----------
  function makeFramedPoster(tex, w, h, x, y, z) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.036, h + 0.036, 0.022), matAnodized);
    frame.castShadow = true;
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshStandardMaterial({
        map: tex,
        emissive: 0xffffff,
        emissiveMap: tex,
        emissiveIntensity: 0.18,
        roughness: 0.45,
      })
    );
    face.position.z = 0.0125;
    g.add(frame, face);
    scene.add(g);
    return g;
  }

  // Left wall above CRT & VR mount: Official Legend of Zelda: Twilight Princess key art!
  const zeldaTpTex = texLoader.load("./assets/zelda-tp.jpg?v=1", () => { if (reducedMotion) renderOnce(); });
  zeldaTpTex.colorSpace = THREE.SRGBColorSpace;
  zeldaTpTex.anisotropy = 8;
  makeFramedPoster(zeldaTpTex, 0.36, 0.52, -1.03, 1.72, -0.585);

  // Right-center wall: Toulouse <-> Tokyo Print
  makeFramedPoster(createWallPosterTexture(), 0.42, 0.525, 0.78, 1.62, -0.585);

  // Far-right gallery stack: Isaac Rep+ & Pokémon / MyDexPoGo
  makeFramedPoster(createIsaacPosterTexture(), 0.31, 0.31, 1.24, 1.77, -0.585);
  makeFramedPoster(createPokemonPosterTexture(), 0.31, 0.31, 1.24, 1.38, -0.585);

  // Wall Display Ledge + Correctly Oriented Sculpted VR Headset (resting cleanly IN FRONT of the wall!)
  const vrMountGroup = new THREE.Group();
  vrMountGroup.position.set(-1.02, 1.20, -0.592);
  scene.add(vrMountGroup);

  // Sleek mini walnut & steel wall shelf holding the VR headset cleanly clear of the back wall
  const vrShelf = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.022, 0.26), matWalnut);
  vrShelf.position.set(0, 0, 0.13);
  vrShelf.castShadow = true;
  vrShelf.receiveShadow = true;
  const vrBracket = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.036, 0.016), matAnodized);
  vrBracket.position.set(0, -0.024, 0.008);
  vrMountGroup.add(vrShelf, vrBracket);

  // Anatomically oriented VR Headset resting squarely on the ledge:
  // Front glossy visor faces +Z (into the room), side arms extend along -Z, rear halo apex sits +3.5cm clear of back wall!
  const vrGroup = new THREE.Group();
  vrGroup.position.set(0, 0.056, 0.165);
  vrGroup.rotation.set(0, 0.22, 0);
  vrMountGroup.add(vrGroup);

  const vrShellMat = new THREE.MeshStandardMaterial({ color: 0x262d40, roughness: 0.34, metalness: 0.48 });
  const vrFoamMat = new THREE.MeshStandardMaterial({ color: 0x141720, roughness: 0.92 });
  const vrVisorMat = new THREE.MeshPhysicalMaterial({
    color: 0x090d18,
    roughness: 0.06,
    metalness: 0.25,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
  });
  // Main rounded visor body + smoked reflective front glass lens (+Z)
  const vrBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.076, 8, 16), vrShellMat);
  vrBody.rotation.z = Math.PI / 2;
  vrBody.scale.set(1.0, 1.0, 0.82);
  vrBody.position.set(0, 0, 0.025);
  vrBody.castShadow = true;

  const vrFaceGlass = new THREE.Mesh(new THREE.CapsuleGeometry(0.041, 0.072, 8, 16), vrVisorMat);
  vrFaceGlass.rotation.z = Math.PI / 2;
  vrFaceGlass.scale.set(1.0, 1.0, 0.38);
  vrFaceGlass.position.set(0, 0, 0.056);

  // Glowing cyan EVA / HoloLens status strip on front visor
  const vrLedMat = new THREE.MeshStandardMaterial({ color: 0x57c9ed, emissive: 0x57c9ed, emissiveIntensity: 1.6 });
  const vrLed = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.007, 0.006), vrLedMat);
  vrLed.position.set(0, 0.024, 0.072);

  // Cushioned face gasket right behind visor
  const vrGasket = new THREE.Mesh(new THREE.BoxGeometry(0.144, 0.076, 0.024), vrFoamMat);
  vrGasket.position.set(0, 0, -0.006);

  // Rigid left & right side temple arms extending straight back (-Z)
  [-0.076, 0.076].forEach((sx) => {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.020, 0.084), vrShellMat);
    arm.position.set(sx, 0.002, -0.022);
    arm.castShadow = true;
    vrGroup.add(arm);
  });

  // Curved rear headstrap arc joining the two arms cleanly toward -Z (rotation.x = -PI/2 maps +Y -> -Z!)
  const vrRearArc = new THREE.Mesh(new THREE.TorusGeometry(0.076, 0.011, 8, 24, Math.PI), vrShellMat);
  vrRearArc.rotation.x = -Math.PI / 2;
  vrRearArc.position.set(0, 0.002, -0.062);
  vrRearArc.castShadow = true;

  // Top comfort strap arching cleanly front-to-back
  const vrTopStrap = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.007, 0.125), vrFoamMat);
  vrTopStrap.position.set(0, 0.044, -0.032);

  vrGroup.add(vrBody, vrFaceGlass, vrLed, vrGasket, vrRearArc, vrTopStrap);

  // ---------- 8B. Live Glowing Digital LED Desk Clock (Replaces analog clock on floating shelf!) ----------
  const digitalClock = createDigitalClockScreen();
  const clockGroup = new THREE.Group();
  clockGroup.position.set(-0.07, 1.578, -0.455);
  clockGroup.rotation.y = -0.05;
  scene.add(clockGroup);

  // Sleek anodized chassis + walnut side cheeks + smoked glowing LED screen
  const clkBody = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.086, 0.056), matAnodized);
  clkBody.position.y = 0.043;
  clkBody.castShadow = true;
  const clkSideL = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.088, 0.058), matWalnut);
  clkSideL.position.set(-0.106, 0.044, 0);
  const clkSideR = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.088, 0.058), matWalnut);
  clkSideR.position.set(0.106, 0.044, 0);
  const clkFace = new THREE.Mesh(
    new THREE.PlaneGeometry(0.194, 0.072),
    new THREE.MeshStandardMaterial({
      map: digitalClock.texture,
      emissive: 0xffffff,
      emissiveMap: digitalClock.texture,
      emissiveIntensity: 0.95,
      roughness: 0.48,
      metalness: 0.05,
    })
  );
  clkFace.position.set(0, 0.044, 0.029);
  clockGroup.add(clkBody, clkSideL, clkSideR, clkFace);
  tag(clockGroup, "clock");

  // ---------- 9. Retro CRT TV Container (Live Playable Mini R-Type + Poly Haven television_02) ----------
  const crtScreen = createRetroCrtScreen();
  const crtGroup = new THREE.Group();
  crtGroup.position.set(-0.78, DESK_Y, -0.15);
  crtGroup.rotation.y = 0.42;
  scene.add(crtGroup);

  // Instant clean fallback shell (replaced automatically once Poly Haven television_02 loads!)
  const crtFallback = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.40, 0.34), matDarkSteel);
  crtFallback.position.set(0, 0.20, 0);
  crtFallback.castShadow = true;
  crtGroup.add(crtFallback);

  // Glowing live retro CRT phosphor glass tube (flush against centered television_02 front at z = +0.175!)
  const crtGlassMat = new THREE.MeshStandardMaterial({
    map: crtScreen.texture,
    emissive: 0xffffff,
    emissiveMap: crtScreen.texture,
    emissiveIntensity: 0.92,
    roughness: 0.68,
    metalness: 0.04,
  });
  const crtGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.292, 0.212), crtGlassMat);
  crtGlass.position.set(-0.006, 0.256, 0.178);
  crtGroup.add(crtGlass);
  tag(crtGroup, "crt");

  // ---------- 10. Real Poly Haven CC0 1K Sculpted Props (Remap relative texture URIs to /Models/jpg/1k/) ----------
  const loadingManager = new THREE.LoadingManager();
  loadingManager.setURLModifier((url) =>
    url.replace(/\/Models\/gltf\/1k\/([^/]+)\/textures\//, "/Models/jpg/1k/$1/")
  );
  const gltfLoader = new GLTFLoader(loadingManager);
  const springPopIns = [];
  let loadedCount = 0;
  const totalModels = Object.keys(PH_MODELS).length;

  function loadPolyProp(key, url, { pos, rotX = 0, rotY = 0, scale = 1, parent = scene, filterChild = null, groundY = true, localOffset = null, onLoaded = null }) {
    gltfLoader.load(
      url,
      (gltf) => {
        const root = gltf.scene;
        const holder = new THREE.Group();
        holder.position.copy(pos);
        holder.rotation.y = rotY;
        holder.scale.setScalar(0.001); // smooth spring pop-in!

        if (filterChild) {
          root.traverse((c) => {
            if (c !== root && c.parent === root && !filterChild(c.name)) {
              c.visible = false;
            }
          });
        }

        if (rotX) root.rotation.x = rotX;
        root.scale.setScalar(scale);
        root.updateMatrixWorld(true);

        // Compute bounds over visible meshes only
        const box = new THREE.Box3();
        root.traverse((c) => {
          if (c.isMesh && c.visible) {
            let vis = true;
            for (let p = c; p; p = p.parent) if (!p.visible) { vis = false; break; }
            if (vis) {
              box.expandByObject(c);
              c.castShadow = true;
              c.receiveShadow = true;
            }
          }
        });
        if (!box.isEmpty()) {
          const center = box.getCenter(new THREE.Vector3());
          if (localOffset) {
            root.position.set(localOffset.x * scale, localOffset.y * scale, localOffset.z * scale);
          } else {
            root.position.set(-center.x, groundY ? -box.min.y : 0, -center.z);
          }
        }

        holder.add(root);
        parent.add(holder);
        springPopIns.push({ obj: holder, t: 0 });
        if (onLoaded) onLoaded(holder, root);

        loadedCount++;
        onLoadProgress(Math.round((loadedCount / totalModels) * 100));
        if (loadedCount >= totalModels) onLoadReady();
        if (reducedMotion) {
          holder.scale.setScalar(1);
          renderOnce();
        }
      },
      undefined,
      () => {
        loadedCount++;
        onLoadProgress(Math.round((loadedCount / totalModels) * 100));
        if (loadedCount >= totalModels) onLoadReady();
      }
    );
  }

  // Architect clamp lamp PHYSICALLY CLAMPED onto the back edge of the walnut tabletop (y = DESK_Y, z = -0.52)!
  // Native model clamp sits at (x=0, y=0, z=+0.28) with under-desk screw hanging to y=-0.088.
  let lampBulbMat = null;
  let lampOn = true;
  loadPolyProp("lamp", PH_MODELS.lamp, {
    pos: new THREE.Vector3(-0.56, DESK_Y, -0.515),
    rotY: Math.PI + 0.16,
    scale: 0.80,
    localOffset: new THREE.Vector3(0.015, 0.0, -0.275),
    onLoaded: (holder, root) => {
      root.traverse((c) => {
        if (c.isMesh && c.material?.name === "desk_lamp_arm_01_light") {
          lampBulbMat = c.material;
          lampBulbMat.emissive = new THREE.Color(0xffbe74);
          lampBulbMat.emissiveIntensity = lampOn ? 2.4 : 0.0;
        }
      });
      tag(holder, "lamp");
    },
  });

  // Poly Haven television_02 replaces fallback shell around our live glowing CRT screen!
  loadPolyProp("tv", PH_MODELS.tv, {
    pos: new THREE.Vector3(0, 0, 0),
    parent: crtGroup,
    onLoaded: (holder) => {
      crtFallback.visible = false;
      tag(holder, "crt");
    },
  });

  // Poly Haven cassette_player lying flat & facing forward on the floating walnut shelf -> Web Audio lo-fi rain!
  const lofiAudio = createLofiAudioEngine();
  const audioLedMat = new THREE.MeshStandardMaterial({ color: 0x35405c, emissive: 0x000000, emissiveIntensity: 0 });
  const audioLed = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 8), audioLedMat);
  audioLed.position.set(-0.34, 1.615, -0.42);
  room.add(audioLed);

  loadPolyProp("cassette", PH_MODELS.cassette, {
    pos: new THREE.Vector3(-0.46, 1.578, -0.46),
    rotX: -Math.PI / 2,
    rotY: Math.PI / 2 + 0.14,
    scale: 1.05,
    onLoaded: (holder) => tag(holder, "audio"),
  });

  // Poly Haven potted_plant_04 on windowsill + clone on floating shelf
  loadPolyProp("plant", PH_MODELS.plant, {
    pos: new THREE.Vector3(-1.28, 0.898, 0.72),
    rotY: 0.6,
    scale: 0.92,
    onLoaded: (_holder, root) => {
      const shelfPlant = root.clone(true);
      const wrap = new THREE.Group();
      wrap.position.set(0.36, 1.578, -0.47);
      wrap.rotation.y = -0.7;
      wrap.scale.setScalar(0.82);
      wrap.add(shelfPlant);
      room.add(wrap);
    },
  });

  // Single Japanese ceramic cup from tea_set_01 (clean, zero sprawling dishes!) + delicate GLSL steam!
  const steam = createSteamMesh();
  steam.group.position.set(0.45, DESK_Y + 0.135, 0.14);
  scene.add(steam.group);

  loadPolyProp("tea", PH_MODELS.tea, {
    pos: new THREE.Vector3(0.45, DESK_Y, 0.14),
    rotY: -0.35,
    scale: 1.15,
    filterChild: (name) => name === "tea_set_01_cup_small_01",
  });

  // ---------- 11. Theatrical Lighting Rig (Supports BOTH Cinéma PBR & Lo-fi Cyber + Day/Night!) ----------
  const hemi = new THREE.HemisphereLight(0x6b82d6, 0x161926, 0.45);
  scene.add(hemi);

  // Cool rainy moonlight / morning daylight streaming in through the left Tokyo window!
  const windowLight = new THREE.DirectionalLight(0x7ea6ff, 1.35);
  windowLight.position.set(-3.2, 2.5, 1.1);
  windowLight.castShadow = true;
  const sRes = isMobile() ? 1024 : 2048;
  windowLight.shadow.mapSize.set(sRes, sRes);
  windowLight.shadow.camera.near = 0.5;
  windowLight.shadow.camera.far = 9;
  windowLight.shadow.camera.left = -2.2;
  windowLight.shadow.camera.right = 2.2;
  windowLight.shadow.camera.top = 2.2;
  windowLight.shadow.camera.bottom = -1.6;
  windowLight.shadow.bias = -0.0004;
  windowLight.shadow.normalBias = 0.02;
  scene.add(windowLight);

  // Warm tungsten Architect Desk Lamp SpotLight (aligned to the lamp at x=-0.46, z=-0.35!)
  const lampSpot = new THREE.SpotLight(0xffaa62, 3.2, 3.6, Math.PI * 0.36, 0.78, 1.7);
  lampSpot.position.set(-0.34, DESK_Y + 0.54, -0.18);
  lampSpot.target.position.set(-0.14, DESK_Y, 0.08);
  lampSpot.castShadow = true;
  lampSpot.shadow.mapSize.set(1024, 1024);
  lampSpot.shadow.bias = -0.0005;
  scene.add(lampSpot, lampSpot.target);

  // Tasteful cozy practical accent lights (calibrated so shadows stay rich & zero white blowout!)
  const screenGlowLight = new THREE.PointLight(0x5da8e8, 0.22, 1.6, 1.8);
  screenGlowLight.position.set(-0.02, DESK_Y + 0.44, -0.04);
  scene.add(screenGlowLight);

  const lofiDeskNeon = new THREE.PointLight(0x4cc4ec, 0.95, 2.0, 1.7);
  lofiDeskNeon.position.set(0.0, DESK_Y + 0.06, -0.48);
  scene.add(lofiDeskNeon);

  const lofiShelfNeon = new THREE.PointLight(0xff6b52, 0.9, 1.9, 1.7);
  lofiShelfNeon.position.set(-0.14, 1.48, -0.44);
  scene.add(lofiShelfNeon);

  const pcGlowLight = new THREE.PointLight(0x7f93f5, 0.95, 1.6, 1.7);
  pcGlowLight.position.set(0.74, DESK_Y + 0.25, -0.08);
  scene.add(pcGlowLight);

  // Floating subtle bokeh dust motes (visible mainly in Lo-fi night mode!)
  const moteCount = 46;
  const motePos = new Float32Array(moteCount * 3);
  const moteCol = new Float32Array(moteCount * 3);
  const moteMeta = [];
  const moteCols = [new THREE.Color(0xff7d5c), new THREE.Color(0x57c9ed), new THREE.Color(0x8e9fff)];
  for (let i = 0; i < moteCount; i++) {
    const x = -1.1 + Math.random() * 2.2;
    const y = 0.8 + Math.random() * 1.25;
    const z = -0.45 + Math.random() * 1.1;
    motePos[i * 3] = x; motePos[i * 3 + 1] = y; motePos[i * 3 + 2] = z;
    const c = moteCols[i % moteCols.length];
    moteCol[i * 3] = c.r; moteCol[i * 3 + 1] = c.g; moteCol[i * 3 + 2] = c.b;
    moteMeta.push({ x, y, z, ph: Math.random() * 6.28, sp: 0.35 + Math.random() * 0.45 });
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute("position", new THREE.BufferAttribute(motePos, 3));
  moteGeo.setAttribute("color", new THREE.BufferAttribute(moteCol, 3));
  const moteMat = new THREE.PointsMaterial({
    size: 0.024,
    map: makeSoftDotTexture(),
    vertexColors: true,
    transparent: true,
    opacity: 0.32,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  scene.add(new THREE.Points(moteGeo, moteMat));

  // ---------- 12. Real Poly Haven HDRI Loader ----------
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const rgbeLoader = new RGBELoader();
  const envCache = {};

  let activeTheme = "dark";
  let activeStyle = "lofi";

  function loadHdri(key) {
    if (envCache[key]) {
      scene.environment = envCache[key];
      return;
    }
    rgbeLoader.load(HDRI_URLS[key], (hdr) => {
      const rt = pmrem.fromEquirectangular(hdr);
      hdr.dispose();
      envCache[key] = rt.texture;
      scene.environment = rt.texture;
      if (reducedMotion) renderOnce();
    }, undefined, () => {});
  }

  // ---------- 13. Dedicated Rich, Moody Lo-fi Night Mood Controller (Zero White Blowout!) ----------
  function applyVisualMood() {
    scene.background.setHex(0x0b0e1d);
    scene.fog.color.setHex(0x0b0e1d);
    scene.fog.density = 0.018;
    scene.environmentIntensity = 0.36;
    renderer.toneMappingExposure = 0.96;

    // Deep velvety twilight plaster & warm darkened walnut
    matWall.color.setHex(0x4b547d);
    matWalnut.color.setHex(0xb89e8c);

    // Balanced moonlight + warm tungsten desk lamp
    hemi.color.setHex(0x4b5ca8);
    hemi.groundColor.setHex(0x101220);
    hemi.intensity = 0.36;

    windowLight.color.setHex(0x688ee8);
    windowLight.intensity = 0.95;

    lampSpot.intensity = lampOn ? 3.2 : 0;
    lampSpot.color.setHex(0xffaa62);
    if (lampBulbMat) lampBulbMat.emissiveIntensity = lampOn ? 2.4 : 0;

    // Controlled neon bias strips (just above bloom threshold 1.08 for soft, clean halation)
    ledDeskMat.emissiveIntensity = 1.55;
    ledShelfMat.emissiveIntensity = 1.60;
    monBiasMat.emissiveIntensity = 1.35;
    kbGlowMat.emissiveIntensity = 1.25;

    lofiDeskNeon.intensity = 0.95;
    lofiShelfNeon.intensity = 0.90;
    pcGlowLight.intensity = 0.95;
    fanRingMats.forEach((m, idx) => {
      m.color.setHex(idx === 0 ? 0xff6e54 : idx === 1 ? 0x7f93f5 : 0x57c9ed);
      m.emissive.copy(m.color);
      m.emissiveIntensity = 1.75;
    });

    // Selective HDR-only bloom (never washes out matte/porcelain/wood!)
    bloomPass.strength = 0.28;
    bloomPass.radius = 0.44;
    bloomPass.threshold = 1.08;

    rainWinMat.uniforms.uIntensity.value = 0.92;
    rainWinMat.uniforms.uTint.value.setHex(0x7d9be0);
    moteMat.opacity = 0.32;
    tokyoBackdrop.setMood(true, true);
    monitorScreen.setStyle("lofi");
    loadHdri("dark");
    if (reducedMotion) renderOnce();
  }

  // ---------- 14. Smooth Camera Fly-To (Overview / Computer / CRT) & Raycasting ----------
  let activeView = "overview"; // "overview" | "computer" | "crt"
  let isFlying = false;
  let flyElapsed = 0;
  let flyDuration = 0.72;
  const flyFromPos = new THREE.Vector3();
  const flyToPos = new THREE.Vector3();
  const flyFromTarget = new THREE.Vector3();
  const flyToTarget = new THREE.Vector3();

  function flyTo(viewKey, duration = 0.72) {
    const mapped = viewKey === "overview" ? "overview" : "computer";
    activeView = mapped;
    const bank = (isMobile() && isPortrait()) ? CAM_MOBILE : CAM_DESKTOP;
    const preset = bank[mapped];

    if (reducedMotion) {
      camera.position.copy(preset.pos);
      controls.target.copy(preset.target);
      controls.update();
    // Hard interior room bounds so camera can NEVER clip outside the left wall (x = -1.36) or back wall (z = -0.60)
    camera.position.x = Math.max(-1.08, Math.min(1.85, camera.position.x));
    camera.position.y = Math.max(0.86, Math.min(2.15, camera.position.y));
    camera.position.z = Math.max(-0.18, Math.min(2.35, camera.position.z));
    camera.lookAt(controls.target);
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

  controls.addEventListener("start", () => { isFlying = false; });

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let downX = 0, downY = 0, dragMoved = false;

  function rayHit(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    ndc.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    ndc.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(hitObjects, false);
    return hits.length ? hits[0] : null;
  }

  canvas.addEventListener("pointerdown", (e) => {
    downX = e.clientX; downY = e.clientY; dragMoved = false;
  });

  canvas.addEventListener("pointermove", (e) => {
    if (e.buttons > 0 && Math.hypot(e.clientX - downX, e.clientY - downY) > 6) dragMoved = true;
    if (e.buttons > 0) { canvas.style.cursor = "grabbing"; return; }

    const hit = rayHit(e.clientX, e.clientY);
    if (hit && hit.object === monScreenMesh && hit.uv) {
      const tileId = monitorScreen.hitTestUV(hit.uv.x, hit.uv.y);
      monitorScreen.setHover(tileId);
    } else {
      monitorScreen.setHover(null);
    }
    canvas.style.cursor = hit ? "pointer" : "grab";
  });

  canvas.addEventListener("pointerup", (e) => {
    if (dragMoved) { canvas.style.cursor = "grab"; return; }
    const hit = rayHit(e.clientX, e.clientY);
    if (!hit) {
      if (activeView !== "overview") {
        flyTo("overview");
        onSelectStation("overview");
      }
      return;
    }

    const { action, station, projectId } = hit.object.userData;

    if (action === "clock") {
      const z = digitalClock.toggleZone();
      onInteract({ type: "clock", zone: z });
      return;
    }
    if (action === "project" && projectId) {
      monitorScreen.setProject(projectId);
      crtScreen.setProject(projectId);
      onProjectChange(projectId);
      flyTo("computer");
      onSelectStation("projects");
      return;
    }
    if (action === "monitor") {
      const tileId = hit.uv ? monitorScreen.hitTestUV(hit.uv.x, hit.uv.y) : null;
      const targetTab = tileId || "projects";
      flyTo("computer");
      onSelectStation(targetTab);
      return;
    }
    if (action === "lamp") {
      lampOn = !lampOn;
      monitorScreen.setLamp(lampOn);
      applyVisualMood();
      onInteract({ type: "lamp", on: lampOn });
      return;
    }
    if (action === "d6") {
      // Tactile silent roll — no popup! Updates active project on both 3D screens.
      const face = isaacD6.roll();
      const projId = D6_PROJECTS[(face - 1) % D6_PROJECTS.length];
      monitorScreen.setProject(projId);
      crtScreen.setProject(projId);
      onProjectChange(projId);
      return;
    }
    if (action === "audio") {
      const playing = lofiAudio.toggle();
      monitorScreen.setAudio(playing);
      audioLedMat.color.setHex(playing ? 0x57c9ed : 0x35405c);
      audioLedMat.emissive.setHex(playing ? 0x57c9ed : 0x000000);
      audioLedMat.emissiveIntensity = playing ? 2.2 : 0;
      onInteract({ type: "audio", on: playing });
      return;
    }
    if (action === "crt") {
      // Clicking the retro CRT opens hakimOS on Projects
      flyTo("computer");
      onSelectStation("projects");
      return;
    }
    if (action === "keyboard") {
      const snippet = "cargo run --release";
      [...snippet].forEach((ch, idx) => {
        setTimeout(() => {
          monitorScreen.pushKey(ch);
          pressRandomKey();
        }, idx * 45);
      });
      onInteract({ type: "keyboard" });
      return;
    }
    // Clicking any themed landmark (window / PC / poster) smoothly focuses the computer opened on that tab!
    if (station) {
      flyTo("computer");
      onSelectStation(station);
    }
  });

  function pressRandomKey(seed = -1) {
    if (!keyMeshes.length) return;
    const idx = seed >= 0 ? seed % keyMeshes.length : Math.floor(Math.random() * keyMeshes.length);
    keyMeshes[idx].userData.press = 1.0;
  }

  // Real physical keyboard drives the 3D mechanical keycaps + hakimOS terminal (only when viewing the 3D desk!)
  window.addEventListener("keydown", (e) => {
    if (paused || document.body.classList.contains("has-drawer")) return;
    if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return;
    if (!e.metaKey && !e.ctrlKey && !e.altKey) {
      if (e.key === "Backspace" || e.key === "Enter" || e.key.length === 1) {
        monitorScreen.pushKey(e.key);
        pressRandomKey(e.key.charCodeAt(0));
      }
    }
  });

  // ---------- 15. Resize, Waypoints & Animation Loop ----------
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
    camera.fov = aspect < 0.85 ? Math.min(58, Math.round(40 / Math.pow(aspect, 0.36))) : 40;
    camera.updateProjectionMatrix();

    const nowMobile = isMobile() && isPortrait();
    if (nowMobile !== lastMobileLayout) {
      lastMobileLayout = nowMobile;
      flyTo(activeView, 0.4);
    }
    if (reducedMotion) renderOnce();
  }
  window.addEventListener("resize", resize);

  const clock = new THREE.Clock();
  let lastScreenDraw = 0;
  let lastClockDraw = 0;

  function renderOnce() {
    controls.update();
    // Hard interior room bounds so camera can NEVER clip outside the left wall (x = -1.36) or back wall (z = -0.60)
    camera.position.x = Math.max(-1.08, Math.min(1.85, camera.position.x));
    camera.position.y = Math.max(0.86, Math.min(2.15, camera.position.y));
    camera.position.z = Math.max(-0.18, Math.min(2.35, camera.position.z));
    camera.lookAt(controls.target);
    monitorScreen.tick(clock.elapsedTime);
    crtScreen.tick(clock.elapsedTime);
    digitalClock.tick(clock.elapsedTime);
    composer.render();
  }

  let paused = false;
  function animate() {
    requestAnimationFrame(animate);
    if (paused || document.hidden) return;
    const dt = Math.min(0.05, clock.getDelta());
    const t = clock.elapsedTime;

    // Smooth pop-in for progressively loaded Poly Haven props
    for (let i = springPopIns.length - 1; i >= 0; i--) {
      const p = springPopIns[i];
      p.t = Math.min(1, p.t + dt * 3.2);
      const s = 1 - Math.pow(1 - p.t, 3);
      p.obj.scale.setScalar(Math.max(0.001, s));
      if (p.t >= 1) springPopIns.splice(i, 1);
    }

    // Camera fly-to glide
    if (isFlying) {
      flyElapsed += dt;
      const p = Math.min(1, flyElapsed / flyDuration);
      const ease = 1 - Math.pow(1 - p, 3);
      camera.position.lerpVectors(flyFromPos, flyToPos, ease);
      controls.target.lerpVectors(flyFromTarget, flyToTarget, ease);
      if (p >= 1) isFlying = false;
    }
    controls.update();
    // Hard interior room bounds so camera can NEVER clip outside the left wall (x = -1.36) or back wall (z = -0.60)
    camera.position.x = Math.max(-1.08, Math.min(1.85, camera.position.x));
    camera.position.y = Math.max(0.86, Math.min(2.15, camera.position.y));
    camera.position.z = Math.max(-0.18, Math.min(2.35, camera.position.z));
    camera.lookAt(controls.target);

    // Update shaders & living backdrop
    rainWinMat.uniforms.uTime.value = t;
    steam.material.uniforms.uTime.value = t;
    tokyoBackdrop.update(t, dt);
    isaacD6.update(dt);

    // Spinning PC fans
    pcFans.forEach((f, idx) => { f.rotation.z += dt * (7.5 + idx * 1.2); });

    // Live digital LED clock on shelf (updates twice/sec for crisp blinking colon & live seconds!)
    if (t - lastClockDraw >= 0.45) {
      lastClockDraw = t;
      digitalClock.tick(t);
    }

    // Spring-return depressed mechanical keycaps
    for (const k of keyMeshes) {
      if (k.userData.press > 0.001) {
        k.userData.press = Math.max(0, k.userData.press - dt * 6.5);
        k.position.y = k.userData.restY - k.userData.press * 0.0045;
      }
    }

    // Drifting twilight bokeh motes
    const mArr = moteGeo.attributes.position.array;
    for (let i = 0; i < moteCount; i++) {
      const m = moteMeta[i];
      mArr[i * 3 + 0] = m.x + Math.sin(t * m.sp + m.ph) * 0.06;
      mArr[i * 3 + 1] = m.y + Math.cos(t * m.sp * 0.8 + m.ph) * 0.05;
    }
    moteGeo.attributes.position.needsUpdate = true;

    // Refresh live screens (~18fps — crisp retro animations, tiny CPU cost)
    if (t - lastScreenDraw >= 0.055) {
      lastScreenDraw = t;
      monitorScreen.tick(t);
      crtScreen.tick(t);
    }

    composer.render();
  }

  applyVisualMood();
  resize();
  if (reducedMotion) renderOnce();
  else animate();

  return {
    setStation: (st) => flyTo(st),
    setLang: (l) => {
      monitorScreen.setLang(l);
      if (reducedMotion) renderOnce();
    },
    setProjectScreen: (id) => {
      monitorScreen.setProject(id);
      crtScreen.setProject(id);
      if (reducedMotion) renderOnce();
    },
    toggleLamp: () => {
      lampOn = !lampOn;
      monitorScreen.setLamp(lampOn);
      applyVisualMood();
      return lampOn;
    },
    toggleAudio: () => {
      const playing = lofiAudio.toggle();
      monitorScreen.setAudio(playing);
      audioLedMat.color.setHex(playing ? 0x57c9ed : 0x35405c);
      audioLedMat.emissive.setHex(playing ? 0x57c9ed : 0x000000);
      audioLedMat.emissiveIntensity = playing ? 2.2 : 0;
      return playing;
    },
    setPaused: (v) => { paused = !!v; },
    getStation: () => activeView,
  };
}
