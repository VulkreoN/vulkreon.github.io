// Hakim Redjem — Interactive 3D Tokyo Portfolio Controller
// Syncs the full-screen Three.js diorama, raycast waypoints, slide-over drawers & classic CV mode.

import { createTokyoWorld } from "./world.js?v=12";

const DATA = {
  nav: {
    projects:   { fr: "Projets",        en: "Projects" },
    experience: { fr: "Parcours",       en: "Experience" },
    stack:      { fr: "Stack & Outils", en: "Stack & Tools" },
    stackShort: { fr: "Stack",          en: "Stack" },
    contact:    { fr: "Contact",        en: "Contact" },
    tools:      { fr: "Daily Tools",    en: "Daily Tools" },
    toolsShort: { fr: "Tools",          en: "Tools" },
    cvMode:     { fr: "Vue CV",         en: "CV View" },
    sceneMode:  { fr: "Vue 3D",         en: "3D View" },
  },
  desk: {
    lamp:  { fr: "Lampe", en: "Lamp" },
    audio: { fr: "Pluie", en: "Rain" },
  },
  hero: {
    role: {
      fr: "Développeur Full-Stack & IA · Toulouse · Dispo CDI",
      en: "Full-Stack & AI Developer · Toulouse · Open to full-time",
    },
    intro: {
      fr: "J'aime autant descendre en Rust/WASM ou C++ que livrer un produit web complet en prod. Formé à EPITECH (dont un an à Tokyo), passé par la R&D IA chez Medinbox et le dev C#/.NET chez BPCE-IT.",
      en: "Equally comfortable writing Rust/WASM or C++ engines and shipping full web products to production. EPITECH graduate (including a year in Tokyo), previously AI R&D at Medinbox and C#/.NET at BPCE-IT.",
    },
    cta_projects: { fr: "Ouvrir l'ordi", en: "Open desktop" },
    cta_cv:       { fr: "Télécharger le CV", en: "Download CV" },
  },
  projects: {
    title: { fr: "Projets", en: "Projects" },
    links: {
      visit: { fr: "Voir le site",   en: "Open live" },
      code:  { fr: "Code source",    en: "Source code" },
      video: { fr: "Démo vidéo",     en: "Video demo" },
      tool:  { fr: "Ouvrir l'outil", en: "Open tool" },
    },
    items: [
      {
        id: "mydexpogo",
        name: "MyDexPoGo",
        year: "2026",
        status: { fr: "En prod", en: "Live" },
        desc: {
          fr: "PWA Pokémon GO avec collections partagées en temps réel (SSE, Web Push) et arène PvP 1v1 / 3v3 contre une IA maison. Moteur de combat écrit en Rust sans dépendance, compilé en WebAssembly (Web Worker), entraîné en self-play AlphaZero (DUCT/PUCT) sur 5M+ combats 3v3 + solveur tournoi Show 6 / Pick 3 (Nash 20×20 sur 26M+ matchs).",
          en: "Pokémon GO PWA with real-time shared collections (SSE, Web Push) and a live 1v1 / 3v3 PvP arena against a custom AI. Zero-dependency Rust battle engine compiled to WebAssembly (Web Worker), trained via AlphaZero self-play (DUCT/PUCT) over 5M+ 3v3 battles + Show 6 / Pick 3 tournament solver (20×20 Nash over 26M+ games).",
        },
        spec: {
          fr: "React 19 PWA + Worker WASM (Rust) ↕ Hono / Drizzle / PostgreSQL 17 · Docker, Kubernetes, ArgoCD",
          en: "React 19 PWA + WASM Worker (Rust) ↕ Hono / Drizzle / PostgreSQL 17 · Docker, Kubernetes, ArgoCD",
        },
        tech: ["TypeScript", "React", "Hono", "PostgreSQL", "Rust", "WebAssembly", "Docker", "Kubernetes"],
        links: [
          { kind: "visit", href: "https://pogo.remynln.fr" },
          { kind: "code", href: "https://github.com/VulkreoN/pokedex-GO" },
        ],
      },
      {
        id: "evascrim",
        name: "EVA Scrim Manager",
        year: "2025 – 2026",
        status: { fr: "En prod", en: "Live" },
        desc: {
          fr: "Plateforme multi-tenant utilisée par les communautés des salles VR EVA France pour organiser leurs matchs : bot Discord (slash commands, annonces, rappels, auto-modération) + dashboard React et API Express derrière Discord OAuth2. Une seule instance Docker sert chaque salle via DNS wildcard avec sa base MongoDB isolée.",
          en: "Multi-tenant platform built for EVA France VR arena communities to run scrims: Discord bot (slash commands, announcements, reminders, moderation) plus a React dashboard and Express API behind Discord OAuth2. One Docker instance serves every arena via wildcard DNS with its own isolated MongoDB database.",
        },
        spec: {
          fr: "*.evascrim.com (DNS wildcard) → Instance unique Express + Discord.js → 1 MongoDB par salle",
          en: "*.evascrim.com (wildcard DNS) → Single Express + Discord.js instance → 1 isolated MongoDB per arena",
        },
        tech: ["TypeScript", "Node.js", "Express", "React", "MongoDB", "Discord.js", "OAuth2", "Docker"],
        links: [{ kind: "visit", href: "https://toulouse.evascrim.com" }],
      },
      {
        id: "isaac",
        name: "Isaac Rep+ Save Editor",
        year: "2026",
        status: { fr: "En ligne", en: "Online" },
        badgeTone: "is-cyan",
        desc: {
          fr: "Éditeur binaire lossless pour The Binding of Isaac: Repentance+ (ISAACNGSAVE10R et 09R) directement dans le navigateur. Parse et re-signe les 12 blocs + CRC32 Nicalis octet par octet, avec cohérence des boss, 34 Post-It, 641 secrets et 719 objets.",
          en: "Lossless binary editor for The Binding of Isaac: Repentance+ saves (ISAACNGSAVE10R and 09R) directly in the browser. Parses and re-signs all 12 chunks + Nicalis CRC32 byte-for-byte, with boss progression coherence, 34 Post-It notes, 641 secrets and 719 collectibles.",
        },
        spec: {
          fr: "DataView ES modules · 12 chunks + CRC32 Nicalis · Conversion 10R ↔ 09R · Zéro backend",
          en: "ES module DataView parser · 12 chunks + Nicalis CRC32 · 10R ↔ 09R conversion · Zero backend",
        },
        tech: ["JavaScript", "Binary DataView", "CRC32", "HTML / CSS"],
        links: [{ kind: "tool", href: "tools/isaac/", internal: true }],
      },
      {
        id: "hololens",
        name: "Laval Game Jam",
        year: "2022",
        status: { fr: "1ᵉʳ prix", en: "1st prize" },
        badgeTone: "is-wisteria",
        desc: {
          fr: "RPG en réalité mixte sur HoloLens 2 monté en 48h autour de l'accessibilité : les sorts se lancent au regard, aux gestes ou à la voix sans manette.",
          en: "Mixed-reality RPG for HoloLens 2 built in 48 hours around accessibility: cast spells using eye gaze, hand gestures, or voice with no controller.",
        },
        tech: ["Unity", "C#", "HoloLens 2", "MRTK"],
        links: [
          { kind: "code", href: "https://github.com/VulkreoN/Laval-Game-Jam" },
          { kind: "video", href: "https://youtu.be/0iO2uH7ddG0" },
        ],
      },
      {
        id: "rtype",
        name: "R-Type",
        year: "2022",
        desc: {
          fr: "Shoot'em up coopératif à 4 joueurs en C++ : moteur ECS codé de zéro et protocole réseau UDP maison.",
          en: "Four-player co-op shoot-em-up in C++ built on a custom ECS engine and raw UDP networking protocol.",
        },
        tech: ["C++", "ECS", "UDP", "SFML"],
        links: [{ kind: "code", href: "https://github.com/VulkreoN/R-Type" }],
      },
      {
        id: "arcade",
        name: "Arcade",
        year: "2021",
        desc: {
          fr: "Borne d'arcade logicielle en C++ où jeux et bibliothèques graphiques (SFML, SDL2, ncurses) sont chargés en .so et permutables à chaud via dlopen.",
          en: "Software arcade engine in C++ where games and graphics backends (SFML, SDL2, ncurses) are loaded dynamically as .so and swapped at runtime via dlopen.",
        },
        tech: ["C++", "dlopen", "SFML", "SDL2", "ncurses"],
        links: [{ kind: "code", href: "https://github.com/VulkreoN/Arcade-Epi" }],
      },
      {
        id: "jobtracker",
        name: "Job Tracker & AREA",
        year: "2023 – 2025",
        desc: {
          fr: "Deux applis web conteneurisées : suivi de candidatures en Angular 20 + API .NET / PostgreSQL derrière nginx, et AREA (EPITECH), moteur de triggers/actions entre services tiers (Spotify, GitHub…) en microservices TypeScript.",
          en: "Two containerised web apps: a job application tracker in Angular 20 + .NET / PostgreSQL behind nginx, and AREA (EPITECH), a microservices trigger/action engine linking APIs like Spotify and GitHub.",
        },
        tech: ["Angular", ".NET", "TypeScript", "PostgreSQL", "MongoDB", "Docker", "nginx"],
        links: [{ kind: "code", href: "https://github.com/VulkreoN/Area" }],
      },
    ],
  },
  experience: {
    title: { fr: "Parcours", en: "Experience" },
    xpHeading: { fr: "Expériences", en: "Work experience" },
    eduHeading: { fr: "Formation", en: "Education" },
    langHeading: { fr: "Langues & distinctions", en: "Languages & honours" },
    items: [
      {
        company: "Medinbox · Toulouse",
        period: { fr: "Avr – Août 2023", en: "Apr – Aug 2023" },
        role:   { fr: "Stagiaire R&D IA", en: "AI R&D Intern" },
        bullets: {
          fr: [
            "Pipeline Python (PyTorch + fine-tuning de Whisper) pour transcrire et indexer des vidéos médicales automatiquement.",
            "Interface web ASP.NET / Angular pour piloter le pipeline, service conteneurisé avec Docker.",
            "Intégration d'un chatbot métier dédié, présenté à l'ARCH Symposium 2024.",
          ],
          en: [
            "Built a Python pipeline (PyTorch + fine-tuned Whisper) to transcribe and index medical recordings automatically.",
            "Developed the ASP.NET / Angular web interface exposing the pipeline inside Docker.",
            "Integrated a domain-specific chatbot presented at the ARCH Symposium 2024.",
          ],
        },
        tech: ["Python", "PyTorch", "Whisper", "ASP.NET", "Angular", "Docker", "GitLab"],
      },
      {
        company: "ISEG · Toulouse",
        period: { fr: "Mars – Avr 2023", en: "Mar – Apr 2023" },
        role:   { fr: "Formateur développement web", en: "Web Development Instructor" },
        bullets: {
          fr: [
            "Encadrement d'étudiants pendant un code camp intensif (HTML, CSS, PHP, SQL) jusqu'à la mise en ligne de leur site e-commerce.",
          ],
          en: [
            "Guided students through an intensive HTML, CSS, PHP and SQL code camp through to launching their e-commerce site.",
          ],
        },
        tech: ["HTML", "CSS", "PHP", "SQL"],
      },
      {
        company: "BPCE-IT · Toulouse",
        period: { fr: "Juil – Déc 2021", en: "Jul – Dec 2021" },
        role:   { fr: "Stagiaire Full-Stack C# / .NET", en: "Full-Stack C# / .NET Intern" },
        bullets: {
          fr: [
            "Création en autonomie de « Power10 » (C# / .NET / WPF), utilisé chaque jour par le support IT N1 et N2.",
            "Connexion aux API ServiceNow, AirWatch, Active Directory et SharePoint, recueil du besoin direct et documentation.",
          ],
          en: [
            "Built “Power10” (C# / .NET / WPF) end-to-end on my own, used daily by level 1 and 2 IT support.",
            "Integrated ServiceNow, AirWatch, Active Directory and SharePoint APIs, gathered user needs and wrote the docs.",
          ],
        },
        tech: ["C#", ".NET", "WPF", "ServiceNow", "Active Directory", "SharePoint"],
      },
    ],
    education: [
      {
        school: "EPITECH Toulouse",
        period: "2020 – 2025",
        degree: { fr: "Bachelor obtenu + cycle ingénieur (5ᵉ année)", en: "Bachelor's degree + Master cycle (5th year)" },
        note:   { fr: "5 ans en mode projets : C, C++, systèmes et réseau, puis web, mobile et IA.", en: "5 years of project-based engineering: C, C++, systems and networking, then web, mobile and AI." },
      },
      {
        school: "Shibaura Institute of Technology · Tokyo",
        period: "2023 – 2024",
        degree: { fr: "Échange universitaire (1 an)", en: "University exchange (1 year)" },
        note:   { fr: "Cours d'ingénierie en anglais et vie sur place au Japon.", en: "Engineering coursework in English while living in Tokyo." },
      },
    ],
    langs: [
      { name: { fr: "Français", en: "French" },    level: { fr: "Natif", en: "Native" } },
      { name: { fr: "Anglais", en: "English" },    level: { fr: "Professionnel", en: "Professional" } },
      { name: { fr: "Espagnol", en: "Spanish" },   level: { fr: "B2", en: "B2" } },
      { name: { fr: "Japonais", en: "Japanese" },  level: { fr: "Conversationnel", en: "Conversational" } },
      { name: { fr: "CodinGame", en: "CodinGame" }, level: { fr: "Honneurs (6 langages)", en: "Honours (6 languages)" } },
    ],
  },
  stack: {
    title: { fr: "Stack & Outils", en: "Stack & Tools" },
    groups: [
      { cat: { fr: "Langages", en: "Languages" },          tone: "coral",    core: ["TypeScript", "C#", "Python", "Rust"],         more: ["JavaScript", "C++", "C", "Java", "WebAssembly", "SQL"] },
      { cat: { fr: "Backend & Data", en: "Backend & Data" }, tone: "wisteria", core: [".NET / ASP.NET", "Node.js", "Express", "Hono"], more: ["Drizzle ORM", "PostgreSQL", "MongoDB", "REST", "SSE", "OAuth2"] },
      { cat: { fr: "Frontend & 3D", en: "Frontend & 3D" }, tone: "cyan",     core: ["React", "Angular", "Three.js"],              more: ["Tailwind CSS", "PWA", "Web Workers", "HTML / CSS"] },
      { cat: { fr: "IA & Algo", en: "AI & Algorithms" },   tone: "coral",    core: ["PyTorch", "Whisper"],                        more: ["TensorFlow", "OpenCV", "MCTS / Self-play", "AlphaZero"] },
      { cat: { fr: "Infra & Tests", en: "Infra & Testing" }, tone: "wisteria", core: ["Docker", "Git", "CI/CD"],                  more: ["Kubernetes", "ArgoCD", "GitHub Actions", "Jenkins", "Azure", "AWS", "Vitest", "Playwright", "Jest", "Criterion"] },
    ],
    toolsTitle: { fr: "Boîte à outils navigateur", en: "Browser tools" },
    toolsDesc:  { fr: "18 utilitaires sans serveur que j'utilise au quotidien : PDF, OCR, SQLite, vidéo/audio, QR, Mermaid et l'éditeur de save Isaac Rep+.", en: "18 serverless browser utilities I use daily: PDF, OCR, SQLite, video/audio, QR, Mermaid, and the Isaac Rep+ save editor." },
    isaacBtn:   { fr: "Isaac Rep+ Save Editor", en: "Isaac Rep+ Save Editor" },
    allToolsBtn:{ fr: "Voir les 18 outils", en: "Browse all 18 tools" },
  },
  contact: {
    title: { fr: "Contact", en: "Contact" },
    note: {
      fr: "Disponible immédiatement pour un CDI en Full-Stack ou IA — Toulouse, full remote ou mobilité partout en France / étranger. Permis B véhiculé.",
      en: "Available immediately for a full-time Full-Stack or AI role — Toulouse, remote, or open to relocate anywhere.",
    },
  },
};

// ---------------------------------------------------------------------------

const $ = (sel, root = document) => root.querySelector(sel);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const loc = (v, l) => (v && typeof v === "object" && !Array.isArray(v) ? v[l] : v);
const byPath = (p) => p.split(".").reduce((o, k) => (o ? o[k] : undefined), DATA);

let lang = (() => {
  try {
    const saved = localStorage.getItem("lang");
    if (saved === "fr" || saved === "en") return saved;
  } catch {}
  return navigator.language && navigator.language.toLowerCase().startsWith("fr") ? "fr" : "en";
})();

let activeStation = "overview";
let activeProjectId = "mydexpogo";
let cvMode = false;
let world = null;

const currentTheme = () => (document.documentElement.dataset.theme === "light" ? "light" : "dark");

let toastTimer = null;
function showSceneToast(msg) {
  const el = $("#scene-toast");
  if (!el) return;
  el.textContent = msg;
  el.classList.add("is-show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("is-show"), 2200);
}

// ---------- Render Station Drawer Contents ----------
function renderProjectsHtml() {
  const P = DATA.projects;
  return `
    <div class="proj-list">
      ${P.items.map((p) => {
        const active = p.id === activeProjectId;
        const linksHtml = (p.links || []).map((l) => `
          <a href="${esc(l.href)}" ${l.internal ? "" : 'target="_blank" rel="noopener"'}>${esc(loc(P.links[l.kind], lang))}</a>
        `).join("");
        return `
          <article class="proj-item ${active ? "is-active" : ""}" data-proj-id="${esc(p.id)}">
            <button type="button" class="proj-trigger" aria-expanded="${active}" data-open-proj="${esc(p.id)}">
              <span class="proj-dot" aria-hidden="true"></span>
              <span class="proj-title-wrap">
                <span class="proj-name">${esc(p.name)}</span>
                ${p.status ? `<span class="proj-badge ${p.badgeTone || ""}">${esc(loc(p.status, lang))}</span>` : ""}
              </span>
              <span class="proj-year">${esc(p.year)}</span>
            </button>
            <div class="proj-panel">
              <p class="proj-desc">${esc(loc(p.desc, lang))}</p>
              ${p.spec ? `<div class="proj-spec">${esc(loc(p.spec, lang))}</div>` : ""}
              <div class="chip-row">${p.tech.map((g) => `<span class="chip">${esc(g)}</span>`).join("")}</div>
              ${linksHtml ? `<div class="link-row">${linksHtml}</div>` : ""}
            </div>
          </article>
        `;
      }).join("")}
    </div>
  `;
}

function renderExperienceHtml() {
  const E = DATA.experience;
  return `
    <div class="sub-heading">${esc(loc(E.xpHeading, lang))}</div>
    <div class="entry-list">
      ${E.items.map((x) => `
        <article class="entry">
          <div class="entry-top">
            <h3 class="entry-title">${esc(loc(x.role, lang))}</h3>
            <span class="entry-meta">${esc(loc(x.period, lang))}</span>
          </div>
          <div class="entry-org">${esc(x.company)}</div>
          <ul class="entry-bullets">${x.bullets[lang].map((b) => `<li>${esc(b)}</li>`).join("")}</ul>
          <div class="chip-row">${x.tech.map((g) => `<span class="chip">${esc(g)}</span>`).join("")}</div>
        </article>
      `).join("")}
    </div>

    <div class="sub-heading">${esc(loc(E.eduHeading, lang))}</div>
    <div class="entry-list">
      ${E.education.map((ed) => `
        <article class="entry">
          <div class="entry-top">
            <h3 class="entry-title">${esc(ed.school)}</h3>
            <span class="entry-meta">${esc(ed.period)}</span>
          </div>
          <div class="entry-org">${esc(loc(ed.degree, lang))}</div>
          <p class="proj-desc">${esc(loc(ed.note, lang))}</p>
        </article>
      `).join("")}
    </div>

    <div class="sub-heading">${esc(loc(E.langHeading, lang))}</div>
    <div class="langs-grid">
      ${E.langs.map((l) => `
        <div class="lang-box">
          <strong>${esc(loc(l.name, lang))}</strong>
          <span>${esc(loc(l.level, lang))}</span>
        </div>
      `).join("")}
    </div>
  `;
}

function renderStackHtml() {
  const S = DATA.stack;
  return `
    ${S.groups.map((g) => `
      <div class="stack-group">
        <div class="stack-cat">${esc(loc(g.cat, lang))}</div>
        <div class="chip-row">
          ${g.core.map((c) => `<span class="chip is-core-${g.tone}">${esc(c)}</span>`).join("")}
          ${g.more.map((c) => `<span class="chip">${esc(c)}</span>`).join("")}
        </div>
      </div>
    `).join("")}

    <div class="tools-callout">
      <strong>${esc(loc(S.toolsTitle, lang))}</strong>
      <p>${esc(loc(S.toolsDesc, lang))}</p>
      <div class="hero-actions" style="padding-top:2px">
        <a class="btn btn-primary" href="tools/isaac/">${esc(loc(S.isaacBtn, lang))}</a>
        <a class="btn btn-outline" href="tools/">${esc(loc(S.allToolsBtn, lang))}</a>
      </div>
    </div>
  `;
}

function renderContactHtml() {
  const cvHref = lang === "fr" ? "CV_Hakim_REDJEM_Fullstack_IA_FR.pdf" : "CV_Hakim_REDJEM_Fullstack_AI_EN.pdf";
  return `
    <p class="contact-note">${esc(loc(DATA.contact.note, lang))}</p>
    <a class="contact-mail" href="mailto:hakim.redjem@epitech.eu">hakim.redjem@epitech.eu</a>
    <div class="link-row">
      <a href="https://github.com/vulkreon" target="_blank" rel="noopener">GitHub</a>
      <a href="https://www.linkedin.com/in/hakim-redjem" target="_blank" rel="noopener">LinkedIn</a>
      <a href="tel:+33789589518">+33 7 89 58 95 18</a>
    </div>
    <div class="hero-actions">
      <a class="btn btn-primary" href="${cvHref}" download>${esc(loc(DATA.hero.cta_cv, lang))}</a>
      <a class="btn btn-outline" href="tools/">${esc(loc(DATA.nav.tools, lang))}</a>
    </div>
  `;
}

function renderDrawer() {
  const backdrop = $("#os-backdrop");
  const drawer = $("#station-drawer");
  if (activeStation === "overview" || cvMode) {
    backdrop.classList.remove("is-open");
    backdrop.setAttribute("aria-hidden", "true");
    drawer.classList.remove("is-open");
    document.body.classList.remove("has-drawer");
    return;
  }

  const titles = {
    projects: DATA.projects.title,
    experience: DATA.experience.title,
    stack: DATA.stack.title,
    contact: DATA.contact.title,
  };
  const paths = {
    projects: "hakimOS — ~/projects",
    experience: "hakimOS — ~/experience",
    stack: "hakimOS — ~/stack-tools",
    contact: "hakimOS — ~/contact",
  };
  $("#drawer-title").textContent = loc(titles[activeStation], lang);
  $("#os-path").textContent = paths[activeStation] || "hakimOS";

  const now = new Date();
  $("#os-clock").textContent = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

  const body = $("#drawer-body");
  if (activeStation === "projects") body.innerHTML = renderProjectsHtml();
  else if (activeStation === "experience") body.innerHTML = renderExperienceHtml();
  else if (activeStation === "stack") body.innerHTML = renderStackHtml();
  else if (activeStation === "contact") body.innerHTML = renderContactHtml();

  body.scrollTop = 0;
  backdrop.classList.add("is-open");
  backdrop.setAttribute("aria-hidden", "false");
  drawer.classList.add("is-open");
  document.body.classList.add("has-drawer");
}

function renderCvView() {
  const cvHref = lang === "fr" ? "CV_Hakim_REDJEM_Fullstack_IA_FR.pdf" : "CV_Hakim_REDJEM_Fullstack_AI_EN.pdf";
  $("#cv-sheet").innerHTML = `
    <section class="cv-header">
      <h1>Hakim Redjem</h1>
      <p class="hero-role">${esc(loc(DATA.hero.role, lang))}</p>
      <p class="contact-note">${esc(loc(DATA.hero.intro, lang))}</p>
      <div class="hero-actions">
        <a class="btn btn-primary" href="${cvHref}" download>${esc(loc(DATA.hero.cta_cv, lang))}</a>
        <a class="btn btn-outline" href="mailto:hakim.redjem@epitech.eu">hakim.redjem@epitech.eu</a>
        <a class="btn btn-outline" href="https://github.com/vulkreon" target="_blank" rel="noopener">GitHub</a>
        <a class="btn btn-outline" href="https://www.linkedin.com/in/hakim-redjem" target="_blank" rel="noopener">LinkedIn</a>
      </div>
    </section>

    <section class="cv-section">
      <h2>${esc(loc(DATA.projects.title, lang))}</h2>
      <div class="cv-grid-2">
        ${DATA.projects.items.map((p) => `
          <article class="cv-card">
            <div class="entry-top">
              <h3 class="entry-title">${esc(p.name)}</h3>
              <span class="entry-meta">${esc(p.year)}</span>
            </div>
            <p class="proj-desc">${esc(loc(p.desc, lang))}</p>
            <div class="chip-row">${p.tech.map((g) => `<span class="chip">${esc(g)}</span>`).join("")}</div>
            ${p.links?.length ? `<div class="link-row">${p.links.map((l) => `<a href="${esc(l.href)}" ${l.internal ? "" : 'target="_blank" rel="noopener"'}>${esc(loc(DATA.projects.links[l.kind], lang))}</a>`).join("")}</div>` : ""}
          </article>
        `).join("")}
      </div>
    </section>

    <section class="cv-section">
      <h2>${esc(loc(DATA.experience.title, lang))}</h2>
      ${renderExperienceHtml()}
    </section>

    <section class="cv-section">
      <h2>${esc(loc(DATA.stack.title, lang))}</h2>
      ${renderStackHtml()}
    </section>

    <section class="cv-section">
      <h2>${esc(loc(DATA.contact.title, lang))}</h2>
      ${renderContactHtml()}
    </section>
  `;
}

// ---------- Navigation & Mode State ----------
function updateNavActive() {
  document.querySelectorAll("[data-station]").forEach((el) => {
    const isActive = !cvMode && el.dataset.station === activeStation;
    if (el.classList.contains("nav-btn") || el.classList.contains("os-tab") || el.parentElement?.id === "mobile-dock") {
      el.classList.toggle("is-active", isActive);
      if (el.classList.contains("os-tab")) {
        if (isActive) el.setAttribute("aria-current", "page");
        else el.removeAttribute("aria-current");
      }
    }
  });
}

function syncOsClock() {
  const el = $("#os-clock");
  if (!el) return;
  const now = new Date();
  el.textContent = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
}
setInterval(() => {
  if (activeStation !== "overview" && !cvMode) syncOsClock();
}, 15000);

function syncThemeColorMeta() {
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", currentTheme() === "light" ? "#ECEEF4" : "#161926");
}

function openStation(station) {
  if (cvMode) setCvMode(false);
  const wasInComputer = activeStation !== "overview";
  const goingToComputer = station !== "overview";
  activeStation = station;
  // Smoothly zoom camera only when entering/leaving the computer — switching tabs inside hakimOS keeps camera steady!
  if (world && !(wasInComputer && goingToComputer)) {
    world.setStation(goingToComputer ? "computer" : "overview");
  }
  updateNavActive();
  renderDrawer();
}

function setCvMode(on) {
  cvMode = !!on;
  document.body.classList.toggle("is-cv-mode", cvMode);
  document.body.classList.toggle("is-3d-mode", !cvMode);
  $("#cv-view").hidden = !cvMode;
  $("#world-stage").hidden = cvMode;
  $("#hero-hud").hidden = cvMode;
  if (world) world.setPaused(cvMode);

  const btn = $("#btn-cv-mode");
  btn.textContent = loc(cvMode ? DATA.nav.sceneMode : DATA.nav.cvMode, lang);
  btn.classList.toggle("is-active", cvMode);

  if (cvMode) {
    renderCvView();
    window.scrollTo({ top: 0 });
  }
  updateNavActive();
  renderDrawer();
}

function renderAll() {
  document.documentElement.lang = lang;
  document.title = lang === "fr"
    ? "Hakim Redjem — Développeur Full-Stack & IA"
    : "Hakim Redjem — Full-Stack & AI Developer";
  const cvFile = lang === "fr" ? "CV_Hakim_REDJEM_Fullstack_IA_FR.pdf" : "CV_Hakim_REDJEM_Fullstack_AI_EN.pdf";
  $("#cv-link").href = cvFile;
  $("#os-cv-link").href = cvFile;

  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const v = byPath(el.dataset.i18n);
    if (v !== undefined) el.textContent = loc(v, lang);
  });

  document.querySelectorAll(".lang button").forEach((b) => {
    b.classList.toggle("is-active", b.dataset.lang === lang);
    b.setAttribute("aria-pressed", String(b.dataset.lang === lang));
  });

  $("#btn-cv-mode").textContent = loc(cvMode ? DATA.nav.sceneMode : DATA.nav.cvMode, lang);
  if (world) world.setLang(lang);
  updateNavActive();
  renderDrawer();
  if (cvMode) renderCvView();
}

// ---------- Events ----------
document.addEventListener("click", (e) => {
  const projBtn = e.target.closest("[data-open-proj]");
  if (projBtn) {
    activeProjectId = projBtn.dataset.openProj;
    if (world) world.setProjectScreen(activeProjectId);
    $("#drawer-body").innerHTML = renderProjectsHtml();
    return;
  }

  const stBtn = e.target.closest("[data-station]");
  if (stBtn) {
    openStation(stBtn.dataset.station);
    return;
  }
});

// Sync 3D monitor & CRT preview on hover over projects in drawer
document.addEventListener("pointerenter", (e) => {
  if (e.pointerType !== "mouse") return;
  const item = e.target.closest?.(".proj-item");
  if (item && world) world.setProjectScreen(item.dataset.projId);
}, true);

// Minimal room controls (Desk Lamp & Lo-fi Rain Audio)
$("#btn-lamp").addEventListener("click", () => {
  if (!world) return;
  const on = world.toggleLamp();
  $("#btn-lamp").classList.toggle("is-on", on);
  $("#btn-lamp").setAttribute("aria-pressed", String(on));
  showSceneToast(on ? (lang === "fr" ? "Lampe allumée" : "Desk lamp ON") : (lang === "fr" ? "Lampe éteinte" : "Desk lamp OFF"));
});
$("#btn-lamp").classList.add("is-on");
$("#btn-lamp").setAttribute("aria-pressed", "true");
$("#btn-audio").setAttribute("aria-pressed", "false");

$("#btn-audio").addEventListener("click", () => {
  if (!world) return;
  const playing = world.toggleAudio();
  $("#btn-audio").classList.toggle("is-on", playing);
  $("#btn-audio").setAttribute("aria-pressed", String(playing));
  showSceneToast(playing ? (lang === "fr" ? "Ambiance pluie Lo-fi ON" : "Lo-fi rain ambiance ON") : (lang === "fr" ? "Audio coupé" : "Audio muted"));
});

$("#btn-home").addEventListener("click", () => {
  if (cvMode) setCvMode(false);
  openStation("overview");
});

$("#btn-drawer-close").addEventListener("click", () => openStation("overview"));
$("#os-backdrop").addEventListener("click", (e) => {
  if (e.target === $("#os-backdrop")) openStation("overview");
});
$("#btn-cv-mode").addEventListener("click", () => setCvMode(!cvMode));

// Mobile bottom-sheet swipe-down to close cleanly
(() => {
  const head = $("#drawer-head");
  const drawer = $("#station-drawer");
  if (!head || !drawer) return;
  let startY = null;
  head.addEventListener("touchstart", (e) => {
    if (e.touches.length === 1) startY = e.touches[0].clientY;
  }, { passive: true });
  head.addEventListener("touchend", (e) => {
    if (startY === null) return;
    const dy = (e.changedTouches[0]?.clientY ?? startY) - startY;
    startY = null;
    if (dy > 48 && activeStation !== "overview") openStation("overview");
  }, { passive: true });
})();

document.querySelectorAll(".lang button").forEach((b) => {
  b.addEventListener("click", () => {
    lang = b.dataset.lang;
    try { localStorage.setItem("lang", lang); } catch {}
    renderAll();
  });
});

$("#theme-toggle").addEventListener("click", () => {
  const next = currentTheme() === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem("theme", next); } catch {}
  syncThemeColorMeta();
});

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !cvMode && activeStation !== "overview") {
    openStation("overview");
  }
});

// ---------- Boot ----------
document.body.classList.add("is-3d-mode");
syncThemeColorMeta();
renderAll();

const canvas = $("#world-canvas");
const loaderEl = $("#world-loader");
const loaderFill = $("#loader-fill");

world = canvas ? createTokyoWorld(canvas, {
  initialLang: lang,
  onSelectStation: (st) => {
    activeStation = st;
    updateNavActive();
    renderDrawer();
  },
  onProjectChange: (projId) => {
    activeProjectId = projId;
  },
  onInteract: (ev) => {
    if (ev.type === "lamp") {
      $("#btn-lamp").classList.toggle("is-on", ev.on);
      $("#btn-lamp").setAttribute("aria-pressed", String(ev.on));
      showSceneToast(ev.on ? (lang === "fr" ? "Lampe allumée" : "Desk lamp ON") : (lang === "fr" ? "Lampe éteinte" : "Desk lamp OFF"));
    } else if (ev.type === "audio") {
      $("#btn-audio").classList.toggle("is-on", ev.on);
      $("#btn-audio").setAttribute("aria-pressed", String(ev.on));
      showSceneToast(ev.on ? (lang === "fr" ? "Ambiance pluie Lo-fi ON" : "Lo-fi rain ambiance ON") : (lang === "fr" ? "Audio coupé" : "Audio muted"));
    } else if (ev.type === "clock") {
      showSceneToast(ev.zone === "tokyo" ? "Horloge : Tokyo (JST UTC+9)" : (lang === "fr" ? "Horloge : Heure locale" : "Clock: Local time"));
    } else if (ev.type === "keyboard") {
      showSceneToast("hakimOS $ cargo run --release");
    }
  },
  onLoadProgress: (pct) => {
    if (loaderFill) loaderFill.style.width = `${pct}%`;
  },
  onLoadReady: () => {
    if (loaderFill) loaderFill.style.width = "100%";
    if (loaderEl) loaderEl.classList.add("is-done");
  },
}) : null;

// Automatic graceful fallback to Classic CV view if WebGL is unavailable
if (!world) {
  if (loaderEl) loaderEl.classList.add("is-done");
  setCvMode(true);
}
