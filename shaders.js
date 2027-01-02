// Custom GLSL Shaders & Interactive Personal Props for Hakim's Toulouse–Tokyo Dev Studio
// 1. Raindrops-on-Glass Window Shader (refractive trailing streaks + city bokeh)
// 2. Rising Japanese Tea Steam Shader
// 3. Living Tokyo Twilight Skyline & Gliding Illuminated Train outside the window
// 4. Sculpted Red Isaac D6 Die with 6-face engraved pips & real rigid-body bounce physics

import * as THREE from "three";

// ============================================================================
// 1. CUSTOM GLSL RAINDROPS-ON-GLASS WINDOW SHADER
// ============================================================================
export function createRainWindowMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 1.0 },
      uTint: { value: new THREE.Color(0x88b4ff) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uIntensity;
      uniform vec3 uTint;
      varying vec2 vUv;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      // Layer of delicate glassy rain droplets + thin vertical condensation trails
      float rainLayer(vec2 uv, float t, vec2 grid) {
        vec2 st = uv * grid;
        vec2 id = floor(st);
        float n = hash21(id);
        st.y += t * (0.22 + n * 0.18);
        id = floor(st);
        n = hash21(id);

        vec2 gv = fract(st) - 0.5;
        float tDrop = t * 1.15 + n * 6.2831;
        float y = -sin(tDrop + sin(tDrop + sin(tDrop) * 0.5)) * 0.36;
        float x = (n - 0.5) * 0.52 + sin(uv.y * 24.0 + n * 9.0) * 0.05;

        vec2 dropPos = (gv - vec2(x, y)) * vec2(1.0, (grid.y / grid.x) * 1.35);
        float drop = smoothstep(0.085, 0.025, length(dropPos));

        // Razor-thin glossy micro-trail behind sliding drop
        float trailX = smoothstep(0.032, 0.008, abs(gv.x - x));
        float trailY = smoothstep(y, y + 0.42, gv.y) * smoothstep(0.5, 0.02, gv.y);
        float trail = trailX * trailY * 0.34;

        return max(drop, trail);
      }

      void main() {
        float t = uTime * 0.78;
        float r1 = rainLayer(vUv, t, vec2(22.0, 10.5));
        float r2 = rainLayer(vUv + vec2(0.37, 0.19), t * 1.2, vec2(34.0, 16.0));
        float drops = clamp(r1 + r2 * 0.65, 0.0, 1.0);

        // Subtle glass sheen + delicate condensation near bottom sill
        float mist = smoothstep(0.22, 0.0, vUv.y) * 0.11;
        float alpha = (0.06 + mist + drops * 0.34) * uIntensity;

        vec3 col = mix(uTint * 0.45, vec3(0.82, 0.90, 1.0), drops * 0.78);
        gl_FragColor = vec4(col, clamp(alpha, 0.03, 0.48));
      }
    `,
  });
}

// ============================================================================
// 2. CUSTOM GLSL RISING TEA STEAM SHADER
// ============================================================================
export function createSteamMesh() {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0.16 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        float sway = sin(vUv.y * 7.5 - uTime * 2.1) * 0.18 + sin(vUv.y * 13.0 - uTime * 3.2) * 0.06;
        float wisp = exp(-pow((vUv.x - 0.5 - sway) * 5.6, 2.0));
        float fade = smoothstep(0.0, 0.18, vUv.y) * smoothstep(1.0, 0.15, vUv.y);
        float a = wisp * fade * uOpacity;
        gl_FragColor = vec4(0.85, 0.90, 1.0, a);
      }
    `,
  });
  const group = new THREE.Group();
  const p1 = new THREE.Mesh(new THREE.PlaneGeometry(0.075, 0.17), mat);
  const p2 = new THREE.Mesh(new THREE.PlaneGeometry(0.075, 0.17), mat);
  p2.rotation.y = Math.PI / 2;
  group.add(p1, p2);
  return { group, material: mat };
}

// ============================================================================
// 3. LIVING TOKYO TWILIGHT SKYLINE + ANIMATED ELEVATED TRAIN OUTSIDE WINDOW
// ============================================================================
function makeBuildingFacadeTex(seed, lofiAccent) {
  const c = document.createElement("canvas");
  c.width = 96;
  c.height = 192;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#121626";
  ctx.fillRect(0, 0, 96, 192);

  for (let row = 0; row < 15; row++) {
    for (let col = 0; col < 5; col++) {
      const h = (row * 19 + col * 37 + seed * 11) % 23;
      const x = 10 + col * 16;
      const y = 12 + row * 12;
      if (h < 6) {
        ctx.fillStyle = h === 0 ? "#FF7C5E" : (h === 1 ? "#63D6FF" : (h === 2 && lofiAccent ? "#9EABFF" : "#FFE0A8"));
        ctx.fillRect(x, y, 10, 6);
      } else {
        ctx.fillStyle = "#0B0E1A";
        ctx.fillRect(x, y, 10, 6);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  return tex;
}

function makeNeonSignTex(text, bgHex, textHex) {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 192;
  const ctx = c.getContext("2d");
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 64, 192);
  ctx.strokeStyle = "#FFFFFF";
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 56, 184);
  ctx.fillStyle = textHex;
  ctx.font = "bold 30px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  [...text].forEach((ch, idx) => ctx.fillText(ch, 32, 38 + idx * 42));
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createTokyoBackdrop() {
  const root = new THREE.Group();
  // Positioned outside the left wall window (x < -1.45), facing +X into Hakim's room!
  const skyUniforms = {
    uTop:     { value: new THREE.Color(0x090d1e) },
    uHorizon: { value: new THREE.Color(0x2d2444) },
  };
  const skyPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 9),
    new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      fog: false,
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `
        uniform vec3 uTop; uniform vec3 uHorizon; varying vec2 vUv;
        void main(){
          vec3 col = mix(uHorizon, uTop, smoothstep(0.15, 0.85, vUv.y));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
  );
  skyPlane.position.set(-7.6, 2.2, 0.3);
  skyPlane.rotation.y = Math.PI / 2;
  root.add(skyPlane);

  // Parallax Tokyo towers
  const neonMats = [];
  const towers = [
    { x: -3.8, z: -1.4, w: 0.9, h: 3.4, d: 1.1, seed: 1 },
    { x: -4.4, z: -0.2, w: 1.0, h: 4.1, d: 1.2, seed: 2 },
    { x: -4.1, z:  1.1, w: 0.9, h: 3.6, d: 1.1, seed: 3 },
    { x: -3.7, z:  2.3, w: 0.8, h: 3.1, d: 1.0, seed: 4 },
    { x: -5.8, z: -0.8, w: 1.2, h: 5.2, d: 1.4, seed: 5 },
    { x: -6.1, z:  0.9, w: 1.3, h: 4.8, d: 1.5, seed: 6 },
    { x: -5.5, z:  2.6, w: 1.1, h: 4.0, d: 1.3, seed: 7 },
  ];
  towers.forEach((b) => {
    const tex = makeBuildingFacadeTex(b.seed, true);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      emissive: 0xffffff,
      emissiveMap: tex,
      emissiveIntensity: 0.95,
      roughness: 0.9,
    });
    neonMats.push(mat);
    const m = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), mat);
    m.position.set(b.x, b.h / 2 - 0.6, b.z);
    root.add(m);
  });

  // Glowing vertical Tokyo neon signs facing the window
  [
    { x: -3.3, y: 1.85, z: -0.65, text: "東京", bg: "#FF5A42", fg: "#FFF5EE" },
    { x: -3.5, y: 1.55, z:  1.55, text: "開発", bg: "#32B8E6", fg: "#0E1A2E" },
  ].forEach((s) => {
    const t = makeNeonSignTex(s.text, s.bg, s.fg);
    const sm = new THREE.MeshBasicMaterial({ map: t });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.82), sm);
    mesh.position.set(s.x, s.y, s.z);
    mesh.rotation.y = Math.PI / 2;
    root.add(mesh);
  });

  // Distant Tokyo Tower silhouette + blinking red aviation beacon
  const towerGroup = new THREE.Group();
  towerGroup.position.set(-6.5, 0.2, 0.15);
  const ttMat = new THREE.MeshStandardMaterial({
    color: 0xff5a3c,
    emissive: 0xff5a3c,
    emissiveIntensity: 1.35,
    roughness: 0.6,
  });
  const baseCone = new THREE.Mesh(new THREE.ConeGeometry(0.28, 2.2, 4), ttMat);
  baseCone.position.y = 1.1;
  towerGroup.add(baseCone);
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.035, 1.0, 6), ttMat);
  spire.position.y = 2.6;
  towerGroup.add(spire);
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff4030 });
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), beaconMat);
  beacon.position.y = 3.12;
  towerGroup.add(beacon);
  root.add(towerGroup);

  // Elevated viaduct + animated illuminated Tokyo Yamanote/Shinkansen train gliding past!
  const rail = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.14, 12),
    new THREE.MeshStandardMaterial({ color: 0x1a1f32, roughness: 0.85 })
  );
  rail.position.set(-2.95, 1.02, 0.4);
  root.add(rail);

  const trainGroup = new THREE.Group();
  trainGroup.position.set(-2.85, 1.18, -4.5);
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xd8e2f5, roughness: 0.35, metalness: 0.4 });
  const winMat = new THREE.MeshBasicMaterial({ color: 0xffe4a3 });
  const stripeMat = new THREE.MeshBasicMaterial({ color: 0x57c9ed });
  for (let car = 0; car < 4; car++) {
    const cz = car * 0.78;
    const carBody = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.72), bodyMat);
    carBody.position.z = cz;
    trainGroup.add(carBody);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.03, 0.72), stripeMat);
    stripe.position.set(0, -0.04, cz);
    trainGroup.add(stripe);
    for (let w = 0; w < 4; w++) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.195, 0.08, 0.11), winMat);
      win.position.set(0, 0.03, cz - 0.22 + w * 0.15);
      trainGroup.add(win);
    }
  }
  root.add(trainGroup);

  // Exterior falling rain streaks visible outside the glass
  const rCount = 90;
  const rPos = new Float32Array(rCount * 6);
  for (let i = 0; i < rCount; i++) {
    const rx = -1.7 - Math.random() * 1.4;
    const ry = 0.6 + Math.random() * 2.4;
    const rz = -0.8 + Math.random() * 2.4;
    rPos[i * 6 + 0] = rx; rPos[i * 6 + 1] = ry; rPos[i * 6 + 2] = rz;
    rPos[i * 6 + 3] = rx; rPos[i * 6 + 4] = ry - 0.18; rPos[i * 6 + 5] = rz - 0.03;
  }
  const rGeo = new THREE.BufferGeometry();
  rGeo.setAttribute("position", new THREE.BufferAttribute(rPos, 3));
  const rMat = new THREE.LineBasicMaterial({ color: 0x9ec0ff, transparent: true, opacity: 0.42 });
  root.add(new THREE.LineSegments(rGeo, rMat));

  function update(t, dt) {
    // Glide elevated train smoothly from -5.5 -> +5.5 every ~11s
    const z = ((t * 1.15) % 12.5) - 6.2;
    trainGroup.position.z = z;

    // Blinking Tokyo Tower aviation light
    beacon.visible = Math.sin(t * 3.2) > 0.15;

    // Exterior rain drop movement
    const arr = rGeo.attributes.position.array;
    for (let i = 0; i < rCount; i++) {
      const dy = 3.2 * dt;
      arr[i * 6 + 1] -= dy;
      arr[i * 6 + 4] -= dy;
      if (arr[i * 6 + 1] < 0.4) {
        const ny = 2.6 + Math.random() * 0.6;
        arr[i * 6 + 1] = ny;
        arr[i * 6 + 4] = ny - 0.18;
      }
    }
    rGeo.attributes.position.needsUpdate = true;
  }

  function setMood(isDark, isLofi) {
    skyUniforms.uTop.value.setHex(isDark ? (isLofi ? 0x0b0e24 : 0x090d1a) : 0x5c8ad6);
    skyUniforms.uHorizon.value.setHex(isDark ? (isLofi ? 0x3b2250 : 0x26243d) : 0xf4d8c0);
    const em = isDark ? (isLofi ? 1.45 : 0.95) : 0.2;
    neonMats.forEach((m) => { m.emissiveIntensity = em; });
    ttMat.emissiveIntensity = isDark ? (isLofi ? 1.9 : 1.25) : 0.15;
    rMat.opacity = isDark ? 0.42 : 0.16;
  }

  return { group: root, update, setMood };
}

// ============================================================================
// 4. SCULPTED RED ISAAC D6 DIE WITH REAL PHYSICS BOUNCE & 6-FACE PIPS
// ============================================================================
function makeDieFaceTexture(val) {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d");

  // Deep Binding of Isaac crimson enamel
  ctx.fillStyle = "#B81D24";
  ctx.fillRect(0, 0, 128, 128);
  // Subtle darker beveled edge vignette
  ctx.strokeStyle = "#7D1016";
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 118, 118);

  const pips = {
    1: [[64, 64]],
    2: [[36, 36], [92, 92]],
    3: [[36, 36], [64, 64], [92, 92]],
    4: [[36, 36], [92, 36], [36, 92], [92, 92]],
    5: [[36, 36], [92, 36], [64, 64], [36, 92], [92, 92]],
    6: [[36, 32], [92, 32], [36, 64], [92, 64], [36, 96], [92, 96]],
  }[val];

  pips.forEach(([x, y]) => {
    ctx.fillStyle = "#59090D";
    ctx.beginPath(); ctx.arc(x, y + 2, 11.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#FAF5EC";
    ctx.beginPath(); ctx.arc(x, y, 10.5, 0, Math.PI * 2); ctx.fill();
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Target Euler rotations so face `val` points straight UP (+Y)
// BoxGeometry face order: [+X(1), -X(6), +Y(2), -Y(5), +Z(3), -Z(4)]
const FACE_UP_EULER = {
  1: new THREE.Euler(0, 0, Math.PI / 2),
  2: new THREE.Euler(0, 0, 0),
  3: new THREE.Euler(-Math.PI / 2, 0, 0),
  4: new THREE.Euler(Math.PI / 2, 0, 0),
  5: new THREE.Euler(Math.PI, 0, 0),
  6: new THREE.Euler(0, 0, -Math.PI / 2),
};

export function createIsaacD6(restPos) {
  const size = 0.052;
  const order = [1, 6, 2, 5, 3, 4];
  const mats = order.map((n) => new THREE.MeshStandardMaterial({
    map: makeDieFaceTexture(n),
    roughness: 0.24,
    metalness: 0.08,
    emissive: 0x3a0508,
    emissiveIntensity: 0.35,
  }));
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), mats);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.position.copy(restPos);
  mesh.position.y += size / 2;
  mesh.rotation.set(0, 0.42, 0);

  const floorY = restPos.y + size / 2;
  let rolling = false;
  let vy = 0;
  let spinX = 0, spinY = 0, spinZ = 0;
  let targetQuat = new THREE.Quaternion();
  let settling = false;
  let lastFace = 2;

  function roll() {
    // Guarantee the D6 never lands on the same face twice in a row
    const pool = [1, 2, 3, 4, 5, 6].filter((f) => f !== lastFace);
    const face = pool[Math.floor(Math.random() * pool.length)];
    lastFace = face;
    rolling = true;
    settling = false;
    vy = 1.65;
    spinX = 11 + Math.random() * 7;
    spinY = 9 + Math.random() * 8;
    spinZ = 10 + Math.random() * 7;
    const e = FACE_UP_EULER[face].clone();
    const yaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (Math.random() - 0.5) * 1.1);
    targetQuat.setFromEuler(e).premultiply(yaw);
    return face;
  }

  function update(dt) {
    if (!rolling && !settling) return;
    if (rolling) {
      vy -= 7.8 * dt;
      mesh.position.y += vy * dt;
      mesh.rotation.x += spinX * dt;
      mesh.rotation.y += spinY * dt;
      mesh.rotation.z += spinZ * dt;
      if (mesh.position.y <= floorY) {
        mesh.position.y = floorY;
        if (Math.abs(vy) > 0.38) {
          vy = -vy * 0.42;
          spinX *= 0.45;
          spinY *= 0.45;
          spinZ *= 0.45;
        } else {
          rolling = false;
          settling = true;
        }
      }
    } else if (settling) {
      mesh.quaternion.slerp(targetQuat, Math.min(1, dt * 14));
      if (mesh.quaternion.angleTo(targetQuat) < 0.015) {
        mesh.quaternion.copy(targetQuat);
        settling = false;
      }
    }
  }

  return { mesh, roll, update, getFace: () => lastFace };
}
