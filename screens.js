// Interactive 3D Canvas2D Screens (hakimOS Ultrawide + Retro CRT with playable mini R-Type)
// + Framed Toulouse–Tokyo Wall Poster + Procedural Web Audio Lo-fi Rain Synthesizer.

import * as THREE from "three";

const PROJECT_SUMMARIES = {
  mydexpogo: {
    title: "MyDexPoGo",
    tag: "RUST / WASM · ALPHAZERO",
    lines: [
      "$ cargo test --release engine::nash",
      "running 24 tests ... ok (0.14s)",
      "> Self-play 3v3: 5.2M games trained",
      "> Show 6 / Pick 3 Nash 20x20: solved",
      "> Prod: pogo.remynln.fr (K8s + ArgoCD)",
    ],
  },
  evascrim: {
    title: "EVA Scrim Manager",
    tag: "NODE · EXPRESS · MULTI-TENANT",
    lines: [
      "$ docker ps --filter name=eva-scrim",
      "eva-core   Up 42 days   *:443 -> 3000",
      "> Wildcard DNS: *.evascrim.com active",
      "> Tenants: 1 isolated MongoDB / arena",
      "> Discord bot + OAuth2 dashboard LIVE",
    ],
  },
  isaac: {
    title: "Isaac Rep+ Save Editor",
    tag: "BINARY DATAVIEW · CRC32",
    lines: [
      "$ isaac-codec verify persistentgamedata1.dat",
      "Header: ISAACNGSAVE10R  Size: 12,103 B",
      "Chunks: 12/12 parsed    CRC32: 0xF24D4FDF",
      "> 34 Post-It · 641 Secrets · 719 Items",
      "> Round-trip diff: 0 bytes changed",
    ],
  },
  hololens: {
    title: "Laval Game Jam (1er prix)",
    tag: "UNITY · C# · HOLOLENS 2",
    lines: [
      "$ mrtk-build --target hololens2 --48h",
      "> Gaze tracking + hand gestures OK",
      "> Voice spell casting latency < 45ms",
      "> Accessibility mode: controller-free",
      "> Result: 1st Prize @ Laval Virtual",
    ],
  },
  rtype: {
    title: "R-Type Engine",
    tag: "C++ · CUSTOM ECS · UDP",
    lines: [
      "$ ./r-type_server --port 4242 --players 4",
      "> ECS registry: 2,048 entities @ 60Hz",
      "> Raw UDP delta snapshots: 14ms RTT",
      "> Custom C++17 lockstep + SFML client",
    ],
  },
  arcade: {
    title: "Arcade (.so Hot-Swap)",
    tag: "C++ · DLOPEN · SFML/SDL2",
    lines: [
      "$ ./arcade ./lib/arcade_sfml.so",
      "> dlopen() loaded 3 graphics backends",
      "> Hot-swap SFML <-> SDL2 <-> ncurses",
      "> Zero-copy shared IGameModule ABI",
    ],
  },
  jobtracker: {
    title: "Job Tracker & AREA",
    tag: "ANGULAR · .NET · DOCKER",
    lines: [
      "$ docker compose up -d nginx api db",
      "> Angular 20 SPA + ASP.NET Core API",
      "> PostgreSQL + MongoDB containers UP",
      "> AREA triggers: Spotify, GitHub OK",
    ],
  },
};

// ============================================================================
// 1. LIVE INTERACTIVE ULTRA-WIDE MONITOR ("hakimOS") WITH RAYCAST UV HITBOXES
// ============================================================================
export function createMonitorScreen() {
  const W = 1024;
  const H = 450;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;

  let activeProject = "mydexpogo";
  let lang = "fr";
  let styleMode = "lofi"; // Dedicated Lo-fi Night aesthetic
  let hoveredIcon = null;
  let typedBuffer = "";
  let lampOn = true;
  let audioOn = false;

  // Clickable OS dock tiles on the left column of the ultrawide screen (normalized UV boxes!)
  const tiles = [
    { id: "projects",   label: { fr: "Projets",  en: "Projects" },   sub: { fr: "06 apps",          en: "06 apps" },         color: "#FF6E54", x: 34, y: 74,  w: 196, h: 66 },
    { id: "experience", label: { fr: "Parcours", en: "Experience" }, sub: { fr: "Toulouse / Tokyo", en: "Toulouse / Tokyo" }, color: "#F5A962", x: 34, y: 152, w: 196, h: 66 },
    { id: "stack",      label: { fr: "Stack",    en: "Stack" },      sub: { fr: "Rust · .NET · IA", en: "Rust · .NET · AI" }, color: "#57C9ED", x: 34, y: 230, w: 196, h: 66 },
    { id: "contact",    label: { fr: "Contact",  en: "Contact" },    sub: { fr: "Dispo CDI",        en: "Open to CDI" },     color: "#7F93F5", x: 34, y: 308, w: 196, h: 66 },
  ];

  function hitTestUV(u, v) {
    const px = u * W;
    const py = (1 - v) * H;
    for (const tile of tiles) {
      if (px >= tile.x && px <= tile.x + tile.w && py >= tile.y && py <= tile.y + tile.h) {
        return tile.id;
      }
    }
    return null;
  }

  function pushKey(ch) {
    if (ch === "Backspace") {
      typedBuffer = typedBuffer.slice(0, -1);
      return;
    }
    if (ch === "Enter") {
      typedBuffer = "";
      return;
    }
    if (ch.length === 1) {
      typedBuffer = (typedBuffer + ch).slice(-34);
    }
  }

  function draw(t) {
    const isLofi = styleMode === "lofi";

    // Wallpaper gradient backdrop
    const bg = ctx.createLinearGradient(0, 0, W, H);
    if (isLofi) {
      bg.addColorStop(0, "#12152E");
      bg.addColorStop(0.55, "#1E2248");
      bg.addColorStop(1, "#2E1C36");
    } else {
      bg.addColorStop(0, "#101420");
      bg.addColorStop(1, "#181E2E");
    }
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle architectural grid
    ctx.strokeStyle = isLofi ? "rgba(127, 147, 245, 0.08)" : "rgba(140, 160, 200, 0.05)";
    ctx.lineWidth = 1;
    for (let gx = 0; gx < W; gx += 32) {
      ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke();
    }
    for (let gy = 0; gy < H; gy += 32) {
      ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke();
    }

    // Top OS bar
    ctx.fillStyle = "rgba(10, 12, 22, 0.85)";
    ctx.fillRect(0, 0, W, 44);
    ctx.fillStyle = "#FF6E54";
    ctx.fillRect(18, 16, 12, 12);
    ctx.fillStyle = "#F2EFE9";
    ctx.font = "bold 17px monospace";
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillText("hakimOS // toulouse-tokyo", 40, 23);

    // Right status telemetry + real clock
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, "0");
    const mm = String(now.getMinutes()).padStart(2, "0");
    const ss = String(now.getSeconds()).padStart(2, "0");
    ctx.textAlign = "right";
    ctx.fillStyle = "#9BA8CE";
    ctx.font = "14px monospace";
    ctx.fillText(
      `LAMP:${lampOn ? "ON" : "OFF"}   AUDIO:${audioOn ? "LO-FI" : "MUTE"}   ${hh}:${mm}:${ss}`,
      W - 20,
      23
    );

    // Left interactive app tiles
    ctx.textAlign = "left";
    for (const tile of tiles) {
      const isHov = hoveredIcon === tile.id;
      ctx.fillStyle = isHov ? "rgba(255, 255, 255, 0.13)" : "rgba(22, 27, 46, 0.88)";
      ctx.fillRect(tile.x, tile.y, tile.w, tile.h);
      ctx.strokeStyle = isHov ? tile.color : "rgba(120, 138, 190, 0.32)";
      ctx.lineWidth = isHov ? 2.5 : 1.2;
      ctx.strokeRect(tile.x, tile.y, tile.w, tile.h);

      // Left swatch bar
      ctx.fillStyle = tile.color;
      ctx.fillRect(tile.x + 12, tile.y + 18, 8, 30);

      ctx.fillStyle = "#F2EFE9";
      ctx.font = "bold 19px sans-serif";
      ctx.fillText(tile.label[lang] || tile.label.fr, tile.x + 30, tile.y + 26);

      ctx.fillStyle = "#9BA8CE";
      ctx.font = "13px monospace";
      ctx.fillText(tile.sub[lang] || tile.sub.fr, tile.x + 30, tile.y + 47);
    }

    // Center-Right Terminal Window (live project output + live keyboard echo!)
    const tx = 256, ty = 74, tw = 734, th = 316;
    ctx.fillStyle = "rgba(11, 14, 26, 0.94)";
    ctx.fillRect(tx, ty, tw, th);
    ctx.strokeStyle = isLofi ? "rgba(87, 201, 237, 0.45)" : "rgba(120, 138, 190, 0.35)";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(tx, ty, tw, th);

    // Terminal title bar
    ctx.fillStyle = "rgba(30, 36, 62, 0.95)";
    ctx.fillRect(tx, ty, tw, 34);
    ["#FF6E54", "#F5C85B", "#57C9ED"].forEach((c, idx) => {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(tx + 18 + idx * 18, ty + 17, 5, 0, Math.PI * 2);
      ctx.fill();
    });

    const proj = PROJECT_SUMMARIES[activeProject] || PROJECT_SUMMARIES.mydexpogo;
    ctx.fillStyle = "#D4DCF2";
    ctx.font = "bold 14px monospace";
    ctx.fillText(`zsh — ~/hakim/${activeProject}   [${proj.tag}]`, tx + 78, ty + 18);

    // Terminal lines
    ctx.font = "16px monospace";
    proj.lines.forEach((line, idx) => {
      ctx.fillStyle = idx === 0 ? "#57C9ED" : (line.startsWith(">") ? "#F2EFE9" : "#97E2A8");
      ctx.fillText(line, tx + 22, ty + 66 + idx * 34);
    });

    // Live user-typed prompt line!
    const promptY = ty + 258;
    ctx.fillStyle = "#FF6E54";
    ctx.fillText("hakim@tokyo", tx + 22, promptY);
    ctx.fillStyle = "#9BA8CE";
    ctx.fillText(":~$ ", tx + 134, promptY);
    ctx.fillStyle = "#F2EFE9";
    const shown = typedBuffer || "type on your keyboard or click D6...";
    ctx.fillStyle = typedBuffer ? "#F2EFE9" : "rgba(155, 168, 206, 0.52)";
    ctx.fillText(shown, tx + 174, promptY);

    // Blinking cursor
    if (Math.floor(t * 2.2) % 2 === 0) {
      const cw = ctx.measureText(typedBuffer ? shown : "").width;
      ctx.fillStyle = "#57C9ED";
      ctx.fillRect(tx + 176 + cw, promptY - 10, 10, 20);
    }

    // Mini activity waveform bar at bottom of screen
    const barY = H - 36;
    ctx.fillStyle = "rgba(14, 18, 34, 0.9)";
    ctx.fillRect(0, barY, W, 36);
    for (let i = 0; i < 36; i++) {
      const h = 4 + Math.abs(Math.sin(t * 3.1 + i * 0.45)) * (audioOn ? 18 : 8);
      ctx.fillStyle = i % 3 === 0 ? "#FF6E54" : (i % 3 === 1 ? "#57C9ED" : "#7F93F5");
      ctx.fillRect(34 + i * 8, barY + 26 - h, 5, h);
    }
    ctx.textAlign = "right";
    ctx.fillStyle = "#8F9ABE";
    ctx.font = "13px monospace";
    ctx.fillText(
      lang === "fr"
        ? "CLIQUEZ L'ÉCRAN · TAPEZ AU CLAVIER · LANCEZ LE D6 · HORLOGE"
        : "CLICK SCREEN · TYPE KEYS · ROLL D6 · CLICK CLOCK",
      W - 24,
      barY + 18
    );

    texture.needsUpdate = true;
  }

  draw(0);
  return {
    texture,
    hitTestUV,
    pushKey,
    setProject(id) { if (PROJECT_SUMMARIES[id]) activeProject = id; },
    setLang(l) { lang = l === "en" ? "en" : "fr"; },
    setStyle(s) { styleMode = s; },
    setHover(id) { hoveredIcon = id; },
    setLamp(on) { lampOn = on; },
    setAudio(on) { audioOn = on; },
    tick: draw,
  };
}

// ============================================================================
// 2. RETRO CRT TV SCREEN — LIVE ANIMATED PROJECT VISUALS
// ============================================================================
export function createRetroCrtScreen() {
  const W = 320;
  const H = 240;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = false;

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;

  let activeProject = "mydexpogo";

  function draw(t) {
    ctx.fillStyle = "#0B1022";
    ctx.fillRect(0, 0, W, H);

    // Header bar
    ctx.fillStyle = "#1D264A";
    ctx.fillRect(0, 0, W, 28);
    ctx.fillStyle = "#FF6E54";
    ctx.fillRect(10, 9, 10, 10);
    ctx.fillStyle = "#F2EFE9";
    ctx.font = "bold 12px monospace";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";

    const label = (PROJECT_SUMMARIES[activeProject]?.title || "CRT").toUpperCase();
    ctx.fillText(`CH-02 // ${label}`, 28, 14);

    if (activeProject === "isaac") {
      ctx.fillStyle = "#57C9ED";
      ctx.font = "12px monospace";
      ctx.fillText("49 53 41 41 43 4E 47 53", 16, 56);
      ctx.fillText("41 56 45 31 30 52 00 00", 16, 76);
      ctx.fillStyle = "#A7B7FF";
      ctx.fillText("CRC32: 0xF24D4FDF  [OK]", 16, 102);

      const heart = ["0110110", "1111111", "1111111", "0111110", "0011100", "0001000"];
      ctx.fillStyle = "#FF6E54";
      heart.forEach((row, ry) => {
        [...row].forEach((ch, rx) => {
          if (ch === "1") ctx.fillRect(236 + rx * 9, 52 + ry * 9, 7, 7);
        });
      });
      for (let i = 0; i < 4; i++) {
        const bw = 95 + (Math.sin(t * 2.2 + i) * 0.5 + 0.5) * 170;
        ctx.fillStyle = i === 3 ? "#FF6E54" : "#7F93F5";
        ctx.fillRect(16, 134 + i * 20, bw, 10);
      }
    } else if (activeProject === "evascrim") {
      const xs = [58, 160, 262];
      ctx.strokeStyle = "#57C9ED";
      ctx.lineWidth = 2;
      xs.forEach((nx) => {
        ctx.beginPath(); ctx.moveTo(nx, 72); ctx.lineTo(160, 128); ctx.lineTo(nx, 182); ctx.stroke();
        ctx.fillStyle = "#7F93F5"; ctx.fillRect(nx - 28, 56, 56, 20);
        ctx.fillStyle = "#57C9ED"; ctx.fillRect(nx - 24, 174, 48, 20);
      });
      const p = Math.sin(t * 4) * 3;
      ctx.fillStyle = "#FF6E54";
      ctx.fillRect(114 - p, 114, 92 + p * 2, 28);
      ctx.fillStyle = "#121526";
      ctx.font = "bold 12px monospace";
      ctx.textAlign = "center";
      ctx.fillText("*.EVASCRIM", 160, 128);
    } else if (activeProject === "hololens") {
      // HoloLens 2 Mixed-Reality: rotating projected holographic prism + eye-gaze reticle + spell rings
      const cx = 160, cy = 122;
      const r = 46;
      // Pulsing spatial scan rings
      for (let i = 0; i < 3; i++) {
        const pr = 22 + ((t * 36 + i * 28) % 84);
        ctx.strokeStyle = `rgba(87, 201, 237, ${(1 - pr / 106) * 0.55})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(cx, cy, pr, 0, Math.PI * 2); ctx.stroke();
      }
      // Rotating wireframe octahedron projected to 2D
      const verts = [[0, -1, 0], [0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]];
      const edges = [[0,2],[0,3],[0,4],[0,5],[1,2],[1,3],[1,4],[1,5],[2,4],[4,3],[3,5],[5,2]];
      const ca = Math.cos(t * 1.4), sa = Math.sin(t * 1.4);
      const cb = Math.cos(0.45), sb = Math.sin(0.45);
      const pts = verts.map(([x, y, z]) => {
        const x1 = x * ca - z * sa;
        const z1 = x * sa + z * ca;
        const y2 = y * cb - z1 * sb;
        return [cx + x1 * r, cy + y2 * r];
      });
      ctx.strokeStyle = "#57C9ED";
      ctx.lineWidth = 2;
      edges.forEach(([a, b]) => {
        ctx.beginPath(); ctx.moveTo(pts[a][0], pts[a][1]); ctx.lineTo(pts[b][0], pts[b][1]); ctx.stroke();
      });
      // Animated eye-gaze tracking crosshair
      const gx = cx + Math.sin(t * 1.9) * 34;
      const gy = cy + Math.cos(t * 1.3) * 18;
      ctx.strokeStyle = "#FF6E54";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(gx, gy, 10, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = "#FF6E54";
      ctx.fillRect(gx - 2, gy - 2, 4, 4);

      ctx.fillStyle = "#A7B7FF";
      ctx.font = "11px monospace";
      ctx.fillText("HOLOLENS 2 // GAZE & GESTURE", 20, H - 14);
    } else if (activeProject === "rtype") {
      // Classic R-Type 4-player shoot'em up starfield + ship + laser bolts + enemy drone
      ctx.fillStyle = "#5B6BA8";
      for (let i = 0; i < 20; i++) {
        const sx = (W - ((t * 64 + i * 47) % W)) | 0;
        const sy = 36 + ((i * 31) % (H - 46));
        ctx.fillRect(sx, sy, 3, 2);
      }
      const py = 128 + Math.sin(t * 2.6) * 26;
      ctx.fillStyle = "#F2EFE9";
      ctx.fillRect(42, py - 8, 26, 16);
      ctx.fillStyle = "#FF6E54";
      ctx.fillRect(62, py - 4, 12, 8);
      ctx.fillStyle = "#57C9ED";
      for (let b = 0; b < 3; b++) {
        const bx = 82 + ((t * 150 + b * 74) % 210);
        ctx.fillRect(bx, py - 2, 16, 4);
      }
      const ey = 120 + Math.cos(t * 2.1) * 32;
      ctx.fillStyle = "#FF6E54";
      ctx.fillRect(256, ey - 10, 20, 20);
      ctx.fillStyle = "#F5C85B";
      ctx.fillRect(260, ey - 4, 8, 8);

      ctx.fillStyle = "#A7B7FF";
      ctx.font = "11px monospace";
      ctx.fillText("C++ ECS // UDP 60HZ", 20, H - 14);
    } else if (activeProject === "arcade") {
      // Hot-swap graphics library showcase: cycles live between SFML -> SDL2 -> ncurses ASCII!
      const libIdx = Math.floor(t / 1.5) % 3;
      const libs = ["arcade_sfml.so", "arcade_sdl2.so", "arcade_ncurses.so"];
      const headX = 56 + ((t * 72) % 208);

      // Active backend badge
      libs.forEach((name, idx) => {
        const active = idx === libIdx;
        ctx.fillStyle = active ? "#FF6E54" : "#1C2442";
        ctx.fillRect(16 + idx * 98, 42, 92, 22);
        ctx.fillStyle = active ? "#121526" : "#8F9ABE";
        ctx.font = "bold 10px monospace";
        ctx.fillText(name.replace("arcade_", ""), 22 + idx * 98, 53);
      });

      if (libIdx === 2) {
        // ncurses pure green ASCII terminal mode!
        ctx.fillStyle = "#4EE08A";
        ctx.font = "bold 14px monospace";
        ctx.fillText("######################", 28, 96);
        ctx.fillText("#  o o o @    *      #", 28, 126);
        ctx.fillText("#      dlopen()      #", 28, 156);
        ctx.fillText("######################", 28, 186);
      } else {
        // SFML (smooth cyan/coral snake) vs SDL2 (chunky pixel retro blocks)
        ctx.strokeStyle = libIdx === 0 ? "#57C9ED" : "#7F93F5";
        ctx.lineWidth = 2;
        ctx.strokeRect(24, 82, 272, 112);
        for (let s = 0; s < 5; s++) {
          const sx = Math.max(32, headX - s * 18);
          const sy = 136 + Math.sin(t * 4 - s * 0.5) * 16;
          ctx.fillStyle = s === 0 ? "#FF6E54" : (libIdx === 0 ? "#57C9ED" : "#F5C85B");
          ctx.fillRect(sx, sy, libIdx === 0 ? 14 : 16, libIdx === 0 ? 14 : 16);
        }
        ctx.fillStyle = "#F2EFE9";
        ctx.fillRect(256, 130, 10, 10);
      }

      ctx.fillStyle = "#A7B7FF";
      ctx.font = "11px monospace";
      ctx.fillText("DLOPEN // .SO HOT-SWAP", 20, H - 14);
    } else if (activeProject === "jobtracker") {
      // Docker microservices flow: Angular -> .NET API -> Postgres
      const boxes = [
        { x: 24, label: "ANGULAR", col: "#FF6E54" },
        { x: 124, label: ".NET API", col: "#7F93F5" },
        { x: 224, label: "POSTGRES", col: "#57C9ED" },
      ];
      ctx.strokeStyle = "#3E4E8C";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(96, 118); ctx.lineTo(224, 118); ctx.stroke();
      // Flowing packet dot
      const px = 96 + ((t * 90) % 128);
      ctx.fillStyle = "#57C9ED";
      ctx.fillRect(px - 4, 114, 8, 8);
      boxes.forEach((b) => {
        ctx.fillStyle = "#18203B";
        ctx.fillRect(b.x, 92, 72, 52);
        ctx.strokeStyle = b.col;
        ctx.lineWidth = 2;
        ctx.strokeRect(b.x, 92, 72, 52);
        ctx.fillStyle = b.col;
        ctx.fillRect(b.x, 92, 72, 8);
        ctx.fillStyle = "#F2EFE9";
        ctx.font = "bold 10px monospace";
        ctx.fillText(b.label, b.x + 8, 122);
      });
      ctx.fillStyle = "#A7B7FF";
      ctx.font = "11px monospace";
      ctx.fillText("ANGULAR · .NET // DOCKER", 20, H - 14);
    } else {
      // Default / MyDexPoGo Nash payoff matrix
      for (let r = 0; r < 6; r++) {
        for (let c = 0; c < 10; c++) {
          const v = 0.5 + 0.5 * Math.sin(t * 2.3 + r * 0.8 + c * 0.55);
          ctx.fillStyle = v > 0.78 ? "#FF6E54" : (v > 0.45 ? "#57C9ED" : "#344482");
          ctx.fillRect(20 + c * 28, 46 + r * 26, 23, 21);
        }
      }
      ctx.fillStyle = "#A7B7FF";
      ctx.font = "11px monospace";
      ctx.fillText("RUST WASM // NASH 20x20", 20, H - 14);
    }

    // Phosphor scanlines
    ctx.fillStyle = "rgba(0, 0, 0, 0.24)";
    for (let y = 0; y < H; y += 4) ctx.fillRect(0, y, W, 1);

    texture.needsUpdate = true;
  }

  draw(0);
  return {
    texture,
    setProject(id) { activeProject = id || "mydexpogo"; },
    tick: draw,
  };
}

// ============================================================================
// 3. FRAMED WALL POSTER TEXTURE (Toulouse <-> Tokyo Contact Board)
// ============================================================================
export function createWallPosterTexture() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 640;
  const ctx = c.getContext("2d");

  ctx.fillStyle = "#171C30";
  ctx.fillRect(0, 0, 512, 640);

  // Outer graphic frame border
  ctx.strokeStyle = "#3E4A73";
  ctx.lineWidth = 6;
  ctx.strokeRect(24, 24, 464, 592);

  // Sun/moon coral vermilion disc (graphic Japanese print nod)
  const g = ctx.createRadialGradient(256, 210, 12, 256, 210, 130);
  g.addColorStop(0, "#FF856B");
  g.addColorStop(0.75, "#FF6E54");
  g.addColorStop(1, "rgba(255,110,84,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(256, 210, 125, 0, Math.PI * 2);
  ctx.fill();

  // Stylized Tokyo Tower silhouette in front of coral disc
  ctx.fillStyle = "#161A2C";
  ctx.beginPath();
  ctx.moveTo(256, 102);
  ctx.lineTo(270, 224);
  ctx.lineTo(318, 340);
  ctx.lineTo(286, 340);
  ctx.lineTo(264, 286);
  ctx.lineTo(248, 286);
  ctx.lineTo(226, 340);
  ctx.lineTo(194, 340);
  ctx.lineTo(242, 224);
  ctx.closePath();
  ctx.fill();

  // Typography
  ctx.fillStyle = "#F2EFE9";
  ctx.font = "bold 44px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("TOULOUSE ↔ TOKYO", 256, 420);

  ctx.fillStyle = "#57C9ED";
  ctx.font = "bold 24px monospace";
  ctx.fillText("HAKIM REDJEM · FULL-STACK & IA", 256, 468);

  ctx.fillStyle = "#A7B7FF";
  ctx.font = "22px monospace";
  ctx.fillText("hakim.redjem@epitech.eu", 256, 526);

  ctx.fillStyle = "#FF6E54";
  ctx.fillRect(184, 558, 144, 32);
  ctx.fillStyle = "#161926";
  ctx.font = "bold 18px monospace";
  ctx.fillText("DISPO CDI", 256, 580);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ============================================================================
// 3B. LIVE DIGITAL LED DESK CLOCK (Toulouse Local <-> Tokyo JST on click!)
// ============================================================================
export function createDigitalClockScreen() {
  const W = 384;
  const H = 148;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;

  let zone = "local"; // "local" (Toulouse) | "tokyo" (JST UTC+9)

  function draw(t) {
    // Deep smoked LED glass backdrop
    ctx.fillStyle = "#0A0C16";
    ctx.fillRect(0, 0, W, H);

    // Subtle unlit ghost segments grid feel
    ctx.strokeStyle = "rgba(255, 110, 84, 0.08)";
    ctx.lineWidth = 2;
    ctx.strokeRect(8, 8, W - 16, H - 16);

    const now = new Date();
    let hh, mm, ss, label, sub;
    if (zone === "tokyo") {
      const tyo = new Date(now.getTime() + (now.getTimezoneOffset() + 540) * 60000);
      hh = String(tyo.getHours()).padStart(2, "0");
      mm = String(tyo.getMinutes()).padStart(2, "0");
      ss = String(tyo.getSeconds()).padStart(2, "0");
      label = "TOKYO · JST";
      sub = "UTC+9";
    } else {
      hh = String(now.getHours()).padStart(2, "0");
      mm = String(now.getMinutes()).padStart(2, "0");
      ss = String(now.getSeconds()).padStart(2, "0");
      label = "TOULOUSE";
      sub = "LOCAL";
    }

    const blink = Math.floor(t * 2) % 2 === 0;
    const colon = blink ? ":" : " ";

    // Glowing coral-amber digital readout
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#FF8466";
    ctx.font = "bold 74px monospace";
    ctx.fillText(`${hh}${colon}${mm}`, 28, 66);

    // Seconds badge in cyan
    ctx.fillStyle = "#6AD4F5";
    ctx.font = "bold 30px monospace";
    ctx.fillText(ss, 294, 52);

    // Bottom zone bar
    ctx.fillStyle = "#9BA8CE";
    ctx.font = "bold 17px monospace";
    ctx.fillText(label, 30, 122);
    ctx.textAlign = "right";
    ctx.fillStyle = zone === "tokyo" ? "#FF8466" : "#6AD4F5";
    ctx.fillText(sub, W - 26, 122);

    texture.needsUpdate = true;
  }

  draw(0);
  return {
    texture,
    toggleZone() {
      zone = zone === "local" ? "tokyo" : "local";
      draw(performance.now() / 1000);
      return zone;
    },
    getZone: () => zone,
    tick: draw,
  };
}

// ============================================================================
// 3C. FRAMED GAME ART POSTERS (Isaac Repentance+, Pokémon / MyDexPoGo)
// ============================================================================
export function createIsaacPosterTexture() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext("2d");

  // Warm parchment-noir basement print
  ctx.fillStyle = "#1B161A";
  ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = "#8C3034";
  ctx.lineWidth = 8;
  ctx.strokeRect(22, 22, 468, 468);

  // Parchment arch
  ctx.fillStyle = "#2A2024";
  ctx.beginPath();
  ctx.arc(256, 220, 148, Math.PI, 0);
  ctx.lineTo(404, 372);
  ctx.lineTo(108, 372);
  ctx.closePath();
  ctx.fill();

  // Iconic red pixel heart
  const heart = [
    "0110110",
    "1111111",
    "1111111",
    "0111110",
    "0011100",
    "0001000",
  ];
  const cell = 28;
  const ox = 256 - (7 * cell) / 2;
  const oy = 132;
  heart.forEach((row, ry) => {
    [...row].forEach((ch, rx) => {
      if (ch === "1") {
        ctx.fillStyle = (rx === 1 && ry === 1) ? "#FF9C90" : "#D92B32";
        ctx.fillRect(ox + rx * cell, oy + ry * cell, cell - 3, cell - 3);
      }
    });
  });

  // Caption
  ctx.textAlign = "center";
  ctx.fillStyle = "#F2E9DC";
  ctx.font = "bold 36px monospace";
  ctx.fillText("ISAAC REP+", 256, 412);
  ctx.fillStyle = "#FF7868";
  ctx.font = "19px monospace";
  ctx.fillText("DEAD GOD · 10R EDITOR", 256, 450);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createPokemonPosterTexture() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext("2d");

  ctx.fillStyle = "#12172A";
  ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = "#3E528C";
  ctx.lineWidth = 8;
  ctx.strokeRect(22, 22, 468, 468);

  // Graphic Pokéball eclipse
  const cx = 256, cy = 220, R = 118;
  // Upper coral crimson half
  ctx.fillStyle = "#FF5E4A";
  ctx.beginPath(); ctx.arc(cx, cy, R, Math.PI, 0); ctx.closePath(); ctx.fill();
  // Lower frosted moonlight half
  ctx.fillStyle = "#DCE5F7";
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI); ctx.closePath(); ctx.fill();
  // Dark center band
  ctx.fillStyle = "#12172A";
  ctx.fillRect(cx - R - 4, cy - 13, (R + 4) * 2, 26);
  // Center cyan-lit button
  ctx.beginPath(); ctx.arc(cx, cy, 34, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#57C9ED";
  ctx.beginPath(); ctx.arc(cx, cy, 20, 0, Math.PI * 2); ctx.fill();

  ctx.textAlign = "center";
  ctx.fillStyle = "#F2EFE9";
  ctx.font = "bold 36px monospace";
  ctx.fillText("MYDEXPOGO", 256, 412);
  ctx.fillStyle = "#57C9ED";
  ctx.font = "19px monospace";
  ctx.fillText("RUST WASM · NASH 20x20", 256, 450);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ============================================================================
// 4. PROCEDURAL WEB AUDIO LO-FI TOKYO RAIN AMBIANCE (Zero MP3 deps!)
// ============================================================================
export function createLofiAudioEngine() {
  let ctx = null;
  let master = null;
  let running = false;
  let chordTimer = null;

  const chords = [
    [220.0, 261.63, 329.63, 392.0], // Am7
    [174.61, 220.0, 261.63, 329.63], // Fmaj7
    [196.0, 246.94, 293.66, 349.23], // G6
    [164.81, 196.0, 246.94, 293.66], // Em7
  ];
  let chordIdx = 0;

  function playChord() {
    if (!ctx || !running) return;
    const notes = chords[chordIdx++ % chords.length];
    const now = ctx.currentTime;
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now + i * 0.04);
      gain.gain.exponentialRampToValueAtTime(0.022, now + 0.6 + i * 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 4.4);
      osc.connect(gain);
      gain.connect(master);
      osc.start(now + i * 0.04);
      osc.stop(now + 4.5);
    });
  }

  function start() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;
    if (!ctx) {
      ctx = new AudioCtx();
      master = ctx.createGain();
      master.gain.value = 0.001;
      master.connect(ctx.destination);

      // Soft filtered pink-noise rain loop
      const bufSize = ctx.sampleRate * 3;
      const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < bufSize; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + w * 0.029;
        b1 = 0.985 * b1 + w * 0.032;
        b2 = 0.950 * b2 + w * 0.048;
        data[i] = (b0 + b1 + b2 + w * 0.04) * 0.45;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      noise.loop = true;
      const lpf = ctx.createBiquadFilter();
      lpf.type = "lowpass";
      lpf.frequency.value = 1150;
      const rainGain = ctx.createGain();
      rainGain.gain.value = 0.24;
      noise.connect(lpf);
      lpf.connect(rainGain);
      rainGain.connect(master);
      noise.start();
    }
    if (ctx.state === "suspended") ctx.resume();
    running = true;
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.linearRampToValueAtTime(0.75, ctx.currentTime + 0.6);
    playChord();
    clearInterval(chordTimer);
    chordTimer = setInterval(playChord, 4600);
    return true;
  }

  function stop() {
    running = false;
    clearInterval(chordTimer);
    if (ctx && master) {
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.linearRampToValueAtTime(0.0001, ctx.currentTime + 0.35);
    }
    return false;
  }

  return {
    toggle: () => (running ? stop() : start()),
    isPlaying: () => running,
  };
}
