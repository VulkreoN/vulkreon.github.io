import {
  CHARACTERS, MARKS, POSTIT_ORDER, STAT_GROUPS, DONATION_MILESTONES, GREED_MILESTONES,
  MINIBOSSES, LEVELS, CUTSCENES, STAGE_IDS, UNUSED_ITEM_IDS, ACHIEVEMENTS, ITEMS, ITEM_UNLOCK_ACH,
  CHALLENGES, ENTITIES, BOSSES, SPECIAL_SEEDS, CHAR_UPGRADES, ROUTE_UNLOCKS
} from "./data.js?v=3";
import {
  parseSave, serializeSave, cloneSave, createFreshSave, convertSaveVersion,
  applyDeadGodPreset, applyAllCharactersPreset, applyMaxMachinesPreset, syncMachineMilestones,
  applySpecialUnlock, applyCharacterUnlock, applyAllRoutesPreset,
  applyMarkWithCoherence, getMarkPathNames, getMarkRewardsForChar,
  applyCutsceneWithCoherence, applyBossEncounterWithCoherence, applyChallengeWithCoherence,
  getSaveRank, computeHumanDiff,
  getMarkCounterIndex, decodeMark, bestiaryKey, decodeBestiaryKey,
  countByteDiffs, hex32, exportSaveSnapshot, importSaveSnapshot
} from "./codec.js?v=3";
import { UI_ICONS } from "./icons.js?v=3";
import {
  spriteImg, achievementSpriteRel, itemSpriteRel, characterSpriteRel,
  markSpriteRel, challengeSpriteRel, entitySpriteRel, bossSpriteRel,
  minibossSpriteRel, installSpriteFallback
} from "./sprites.js?v=3";
import {
  getLang, setLang, t, fmtBytes,
  statGroupTitle, statLabel, donationReward, greedReward,
  levelLabel, cutsceneLabel, stageIdLabel, upgradeText, routeText,
  markFloor, chunkLabel, getSavePaths
} from "./i18n.js?v=3";

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// ---------- Application State ----------
const state = {
  model: null,
  originalModel: null,
  serialized: null,
  dirtySinceExport: false,
  undoStack: [],
  redoStack: [],
  activeView: "overview",
  // Special Unlocks view state
  coherentUnlocks: true,
  unlockCharTab: "all",      // "all" | "regular" | "tainted"
  // Post-It view state
  postitMode: "sheet",       // "sheet" | "matrix"
  charFilter: "regular",     // "regular" | "tainted"
  matrixFilter: "all",       // "all" | "regular" | "tainted"
  selectedChar: 0,
  selectedMark: 0,
  brush: "cycle",            // "cycle" | "hard" | "online_hard" | "normal" | "online_normal" | "clear"
  // List filters & pagination
  achQuery: "", achStatus: "all", achDlc: "all", achPage: 1,
  itemQuery: "", itemStatus: "all", itemDlc: "all", itemPage: 1, itemViewMode: "grid", itemHoverId: null,
  chQuery: "", chStatus: "all",
  statQuery: "", showRawCounters: false, rawCounterQuery: "", rawNonZeroOnly: true,
  bestQuery: "", bestFilter: "all", bestSort: "id", bestPage: 1,
  bossQuery: "",
  seedQuery: "", seedFilter: "valid",
  // Quick Jump state
  qsQuery: "", qsIdx: 0,
};

// ---------- Helpers ----------
let toastTimer;
function showToast(msg) {
  const el = $("#toast");
  el.textContent = msg;
  el.classList.add("is-show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("is-show"), 2300);
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

async function copyText(text, label = t("copiedToast")) {
  try {
    await navigator.clipboard.writeText(text);
    showToast(label);
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
    showToast(label);
  }
}

function clampU32(val, max = 0xFFFFFFFF) {
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(max, Math.floor(n)) >>> 0;
}

function clampS32(val) {
  const n = Number(val);
  if (!Number.isFinite(n)) return 0;
  return (Math.max(-2147483648, Math.min(2147483647, Math.trunc(n)))) >>> 0;
}

function toSigned32(u) {
  return u | 0;
}

// ---------- State Mutation + Undo/Redo ----------
function recomputeSerialized() {
  if (!state.model) return;
  state.serialized = serializeSave(state.model);
}

function commit(mutator, toastMsg = null) {
  if (!state.model) return;
  state.undoStack.push(cloneSave(state.model));
  if (state.undoStack.length > 40) state.undoStack.shift();
  state.redoStack = [];
  mutator(state.model);
  state.dirtySinceExport = true;
  recomputeSerialized();
  updateChrome();
  renderActiveView();
  if (toastMsg) showToast(toastMsg);
}

function undo() {
  if (!state.undoStack.length) return;
  state.redoStack.push(cloneSave(state.model));
  state.model = state.undoStack.pop();
  state.dirtySinceExport = true;
  recomputeSerialized();
  updateChrome();
  renderActiveView();
  showToast(t("toastUndo"));
}

function redo() {
  if (!state.redoStack.length) return;
  state.undoStack.push(cloneSave(state.model));
  state.model = state.redoStack.pop();
  state.dirtySinceExport = true;
  recomputeSerialized();
  updateChrome();
  renderActiveView();
  showToast(t("toastRedo"));
}

function loadModel(model, announce = null) {
  state.model = model;
  state.originalModel = cloneSave(model);
  state.dirtySinceExport = false;
  state.undoStack = [];
  state.redoStack = [];
  recomputeSerialized();

  const slotMatch = model.filename.match(/persistentgamedata([123])/i);
  if (slotMatch) $("#export-slot").value = slotMatch[1];

  $("#landing-view").hidden = true;
  $("#workspace-view").hidden = false;
  $("#save-status-bar").hidden = false;
  $("#editor-controls").hidden = false;
  $("#load-error").hidden = true;

  updateChrome();
  renderActiveView();
  if (announce) showToast(announce);
}

async function handleIncomingFile(file) {
  const errEl = $("#load-error");
  errEl.hidden = true;
  try {
    if (file.name.toLowerCase().endsWith(".json")) {
      const txt = await file.text();
      const model = importSaveSnapshot(txt);
      loadModel(model, t("toastJsonLoaded", { file: model.filename }));
      return;
    }
    const buf = await file.arrayBuffer();
    const model = parseSave(new Uint8Array(buf), file.name);
    loadModel(
      model,
      t("toastSaveLoaded", {
        file: file.name,
        ver: model.isRepPlus ? "Repentance+" : "Repentance",
        crc: model.checksumValid ? t("toastCrcValid") : t("toastCrcFixed"),
      })
    );
  } catch (err) {
    errEl.textContent = err?.message || t("toastReadErr");
    errEl.hidden = false;
    showToast(t("toastReadErrShort"));
  }
}

function getExportFilename() {
  const slot = $("#export-slot").value || "1";
  const prefix = state.model.isRepPlus ? "rep+persistentgamedata" : "rep_persistentgamedata";
  return `${prefix}${slot}.dat`;
}

function exportCurrentSave() {
  if (!state.model) return;
  recomputeSerialized();
  state.dirtySinceExport = false;
  const fname = getExportFilename();
  const blob = new Blob([state.serialized.bytes], { type: "application/octet-stream" });
  downloadBlob(blob, fname);
  showToast(t("toastExported", { file: fname, crc: hex32(state.serialized.checksum) }));
}

// ---------- Progress Summary Computations ----------
function computeSummary(model) {
  const c1 = model.chunks.get(1).values;
  const maxAch = model.isRepPlus ? Math.min(641, c1.length - 1) : Math.min(637, c1.length - 1);
  let achDone = 0;
  for (let i = 1; i <= maxAch; i++) if (c1[i]) achDone++;

  const c2 = model.chunks.get(2).values;
  let marksDone = 0, marksHard = 0, marksOnline = 0;
  for (let c = 0; c < 34; c++) {
    for (let m = 0; m < 12; m++) {
      const idx = getMarkCounterIndex(c, m);
      const d = decodeMark(c2[idx] || 0);
      if (d.raw > 0) marksDone++;
      if (d.soloHard || d.onlineHard) marksHard++;
      if (d.onlineNormal || d.onlineHard) marksOnline++;
    }
  }

  const c4 = model.chunks.get(4).values;
  let itemsDone = 0;
  for (const [id] of ITEMS) if (c4[id]) itemsDone++;

  const c7 = model.chunks.get(7).values;
  let chDone = 0;
  for (let i = 1; i <= 45; i++) if (c7[i]) chDone++;

  const encMap = model.chunks.get(11).subMaps[1];
  let bestSeen = 0;
  for (const [id, variant] of ENTITIES) {
    if ((encMap.get(bestiaryKey(id, variant)) || 0) > 0) bestSeen++;
  }

  return {
    achDone, maxAch,
    marksDone, marksHard, marksOnline, marksTotal: 34 * 12,
    itemsDone, itemsTotal: ITEMS.length,
    chDone, chTotal: CHALLENGES.length,
    bestSeen, bestTotal: ENTITIES.length,
  };
}

// ---------- Static Bilingual Hydration & Theme Button ----------
function updateThemeButton() {
  const isBasement = document.documentElement.dataset.theme === "basement";
  const btn = $("#theme-toggle");
  btn.innerHTML = isBasement ? UI_ICONS.sun : UI_ICONS.moon;
  btn.title = t("themeToggleTitle");
  btn.setAttribute("aria-label", t("themeToggleTitle"));
}

function applyStaticTranslations() {
  document.documentElement.lang = getLang();
  document.title = t("pageTitle");

  $$("[data-i18n]").forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });

  $("#crumb-nav").setAttribute("aria-label", t("crumbAria"));
  $("#brand-link").title = t("backToPortfolio");
  $("#lang-switch").setAttribute("aria-label", t("langToggleAria"));
  $("#rail-nav").setAttribute("aria-label", t("navAria"));
  $("#dropzone").setAttribute("aria-label", t("dropzoneAria"));
  $("#save-slots-row").setAttribute("aria-label", t("saveSlotsAria"));
  $("#export-slot").setAttribute("aria-label", t("exportSlotAria"));

  $$("#lang-switch .lang-btn").forEach((b) => {
    const active = b.dataset.setLang === getLang();
    b.classList.toggle("is-active", active);
    b.setAttribute("aria-pressed", String(active));
  });

  $$("#export-slot option").forEach((opt) => {
    opt.textContent = t("slotLabel", { n: opt.value });
  });

  const qsBtn = $("#btn-quick-search");
  if (qsBtn) {
    qsBtn.innerHTML = `${UI_ICONS.search}<span class="kbd-hint">⌘K</span>`;
    qsBtn.title = t("qsBtnTitle");
    qsBtn.setAttribute("aria-label", t("qsBtnTitle"));
  }

  $("#btn-undo").innerHTML = `${UI_ICONS.undo}<span>${esc(t("undo"))}</span>`;
  $("#btn-undo").title = t("undoTitle");
  $("#btn-undo").setAttribute("aria-label", t("undoAria"));
  $("#btn-redo").innerHTML = `${UI_ICONS.redo}<span>${esc(t("redo"))}</span>`;
  $("#btn-redo").title = t("redoTitle");
  $("#btn-redo").setAttribute("aria-label", t("redoAria"));
  $("#btn-export").innerHTML = `${UI_ICONS.download}<span>${esc(t("exportBtn"))}</span>`;
  $("#btn-export").title = t("exportTitle");

  $("#preset-deadgod").innerHTML = `${spriteImg(achievementSpriteRel(637), "Dead God", "sprite sprite-mini", true)}<span>${esc(t("presetDeadGod"))}</span>`;
  $("#preset-chars").innerHTML = `${spriteImg(characterSpriteRel(0), "Isaac", "sprite sprite-mini", true)}<span>${esc(t("presetChars"))}</span>`;
  $("#preset-machines").innerHTML = `${spriteImg(itemSpriteRel(18), "Dollar", "sprite sprite-mini", true)}<span>${esc(t("presetMachines"))}</span>`;
  $("#preset-json-export").innerHTML = `${UI_ICONS.download}<span>${esc(t("presetJsonExport"))}</span>`;

  updateThemeButton();

  // Save Paths panel
  $("#save-paths").innerHTML = getSavePaths().map((p) => `
    <div class="path-item">
      <div class="path-item-top">
        <span>${esc(p.label)}</span>
        <button type="button" class="btn btn-sm btn-ghost" data-copy-path="${esc(p.path)}" title="${esc(t("copyPathTitle"))}">${UI_ICONS.copy} ${esc(t("copyBtn"))}</button>
      </div>
      <code>${esc(p.path)}</code>
    </div>
  `).join("");

  if (state.model) {
    updateChrome();
    renderActiveView();
  }
}

// ---------- Chrome & Rail Updates ----------
const NAV_ITEMS = [
  { id: "overview",     key: "navOverview",     sprite: itemSpriteRel(18) },
  { id: "unlocks",      key: "navUnlocks",      sprite: itemSpriteRel(105) },
  { id: "postit",       key: "navPostIt",       sprite: markSpriteRel(0, "hard") },
  { id: "achievements", key: "navAchievements", sprite: achievementSpriteRel(637) },
  { id: "items",        key: "navItems",        sprite: itemSpriteRel(118) },
  { id: "challenges",   key: "navChallenges",   sprite: itemSpriteRel(114) },
  { id: "stats",        key: "navStats",        sprite: itemSpriteRel(232) },
  { id: "bestiary",     key: "navBestiary",     sprite: itemSpriteRel(123) },
  { id: "world",        key: "navWorld",        sprite: itemSpriteRel(327) },
  { id: "binary",       key: "navBinary",       sprite: itemSpriteRel(258) },
];

function updateChrome() {
  if (!state.model) return;
  const s = computeSummary(state.model);
  const diffs = countByteDiffs(state.model.originalBytes, state.serialized.bytes);

  $("#top-filename").textContent = state.model.filename;
  const verEl = $("#top-version");
  verEl.textContent = state.model.isRepPlus ? "REPENTANCE+" : "REPENTANCE";
  verEl.className = `stamp-tag ${state.model.isRepPlus ? "is-online" : "is-gold"}`;

  const crcEl = $("#top-crc");
  crcEl.innerHTML = `${UI_ICONS.shield} ${esc(t("crcOkBadge"))}`;
  crcEl.title = `${state.model.checksumValid ? t("crcTooltipOk") : t("crcTooltipFixed")} (${hex32(state.serialized.checksum)})`;

  const diffEl = $("#top-diffs");
  if (diffs > 0) {
    diffEl.hidden = false;
    diffEl.textContent = diffs === 1 ? t("diffsOne", { n: diffs }) : t("diffsMany", { n: diffs });
    diffEl.title = t("diffBtnTitle");
  } else {
    diffEl.hidden = true;
  }

  $("#btn-undo").disabled = state.undoStack.length === 0;
  $("#btn-redo").disabled = state.redoStack.length === 0;

  const c1 = state.model.chunks.get(1).values;
  const charsDone = CHARACTERS.filter((ch) => ch.unlockAch === null || !!c1[ch.unlockAch]).length;

  const counts = {
    overview: `${Math.round((s.achDone / s.maxAch) * 100)}%`,
    unlocks: `${charsDone}/34`,
    postit: `${s.marksDone}/${s.marksTotal}`,
    achievements: `${s.achDone}/${s.maxAch}`,
    items: `${s.itemsDone}/${s.itemsTotal}`,
    challenges: `${s.chDone}/${s.chTotal}`,
    stats: `${state.model.chunks.get(2).count}`,
    bestiary: `${s.bestSeen}/${s.bestTotal}`,
    world: "26",
    binary: `${state.model.chunks.size}`,
  };

  $("#rail-nav").innerHTML = NAV_ITEMS.map((item) => {
    const label = t(item.key);
    const active = state.activeView === item.id;
    return `
      <button type="button" class="rail-btn ${active ? "is-active" : ""}" data-nav="${item.id}" ${active ? 'aria-current="page"' : ""}>
        <span class="rail-btn-l">
          <span class="rail-pointer" aria-hidden="true">▶</span>
          ${spriteImg(item.sprite, "", "sprite rail-sprite", true)}
          <span>${esc(label)}</span>
        </span>
        <span class="rail-count">${esc(counts[item.id])}</span>
      </button>
    `;
  }).join("");

  $("#preset-convert").innerHTML = `${UI_ICONS.swap}<span>${esc(state.model.isRepPlus ? t("presetConvertToRep") : t("presetConvertToRepPlus"))}</span>`;
}

function switchView(viewId) {
  state.activeView = viewId;
  $$(".view-pane").forEach((p) => p.classList.toggle("is-active", p.dataset.view === viewId));
  $$(".rail-btn").forEach((b) => {
    const active = b.dataset.nav === viewId;
    b.classList.toggle("is-active", active);
    if (active) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  });
  renderActiveView();
}

function renderActiveView() {
  if (!state.model) return;
  switch (state.activeView) {
    case "overview":     renderOverview(); break;
    case "unlocks":      renderUnlocks(); break;
    case "postit":       renderPostIt(); break;
    case "achievements": renderAchievements(); break;
    case "items":        renderItems(); break;
    case "challenges":   renderChallenges(); break;
    case "stats":        renderStats(); break;
    case "bestiary":     renderBestiary(); break;
    case "world":        renderWorld(); break;
    case "binary":       renderBinary(); break;
  }
}

// =====================================================================
// VIEW 1: OVERVIEW ("STATS") & DONATION / GREED MACHINES
// =====================================================================
function renderOverview() {
  const m = state.model;
  const c2 = m.chunks.get(2).values;
  const s = computeSummary(m);
  const shopCoins = c2[20] || 0;
  const greedCoins = c2[115] || 0;
  const pct = (a, b) => (b ? Math.min(100, Math.round((a / b) * 100)) : 0);

  const keyStats = [
    { idx: 21,  label: statLabel({ idx: 21, label: "Eden Tokens" }) },
    { idx: 22,  label: statLabel({ idx: 22, label: "Win Streak" }), signed: true },
    { idx: 23,  label: statLabel({ idx: 23, label: "Best Streak" }) },
    { idx: 10,  label: statLabel({ idx: 10, label: "Deaths (morts)" }) },
    { idx: 1,   label: statLabel({ idx: 1, label: "Mom's Heart / It Lives" }) },
    { idx: 114, label: statLabel({ idx: 114, label: "Eden's Blessings (prochaine run)" }) },
  ];

  const rank = getSaveRank(m);
  const rankTitle = getLang() === "fr" ? rank.labelFr : rank.labelEn;
  const c8 = m.chunks.get(8).values;
  let endingsMissing = 0;
  for (let i = 3; i <= 26 && i < c8.length; i++) if (!c8[i]) endingsMissing++;
  const secretsMissing = s.maxAch - s.achDone;
  const itemsMissing = s.itemsTotal - s.itemsDone;
  const chMissing = s.chTotal - s.chDone;

  $("#pane-overview").innerHTML = `
    <div class="view-head">
      <div>
        <h2>${esc(t("ovTitle"))}</h2>
        <p>${esc(t("ovSub", { ver: m.versionLabel, size: fmtBytes(state.serialized.bytes.length), chunks: m.chunks.size }))}</p>
      </div>
      <div class="filter-chips">
        ${m.isRepPlus ? `<span class="stamp-tag is-online">${UI_ICONS.globe} ${esc(t("ovOnlineMarks", { n: s.marksOnline }))}</span>` : ""}
        <div class="brush-group" title="${esc(t("piCoherentTip"))}">
          <span style="font-size:12px;font-weight:700;color:var(--ink-2)">${esc(t("ovCoherentLabel"))}</span>
          <div class="seg-switch" style="width:auto" role="group" aria-label="${esc(t("ulModeAria"))}">
            <button type="button" class="seg-btn ${state.coherentUnlocks ? "is-active" : ""}" aria-pressed="${state.coherentUnlocks}" data-coherent-mode="1">${esc(t("piCoherentOn"))}</button>
            <button type="button" class="seg-btn ${!state.coherentUnlocks ? "is-active" : ""}" aria-pressed="${!state.coherentUnlocks}" data-coherent-mode="0">${esc(t("piCoherentOff"))}</button>
          </div>
        </div>
      </div>
    </div>

    <div class="rank-banner ${rank.isDeadGod ? "is-deadgod" : ""}">
      <div class="rank-id">
        ${spriteImg(rank.spriteRel, rankTitle, "sprite rank-portrait", true)}
        <div class="rank-copy">
          <strong class="rank-title">${esc(rankTitle)}</strong>
          <span class="rank-sub">${esc(t("ovRankLabel"))}</span>
        </div>
      </div>
      <div class="missing-chips">
        ${rank.isDeadGod && secretsMissing === 0 && itemsMissing === 0 && chMissing === 0 && endingsMissing === 0 ? `
          <span class="stamp-tag is-gold">${esc(t("ovDeadGodDone"))}</span>
        ` : `
          ${secretsMissing > 0 ? `<button type="button" class="missing-chip tnum" data-jump-missing="secrets">${esc(t("ovMissingSecrets", { n: secretsMissing }))} →</button>` : ""}
          ${itemsMissing > 0 ? `<button type="button" class="missing-chip tnum" data-jump-missing="items">${esc(t("ovMissingItems", { n: itemsMissing }))} →</button>` : ""}
          ${chMissing > 0 ? `<button type="button" class="missing-chip tnum" data-jump-missing="challenges">${esc(t("ovMissingChallenges", { n: chMissing }))} →</button>` : ""}
          ${endingsMissing > 0 ? `<button type="button" class="missing-chip tnum" data-jump-missing="endings">${esc(t("ovMissingEndings", { n: endingsMissing }))} →</button>` : ""}
        `}
      </div>
    </div>

    <div class="progress-strip">
      <button type="button" class="prog-cell" data-jump="achievements">
        <div class="prog-cell-top"><span>${esc(t("ovSecrets"))}</span><span class="tnum">${pct(s.achDone, s.maxAch)}%</span></div>
        <div class="prog-cell-val">${s.achDone}<small>/${s.maxAch}</small></div>
        <div class="meter is-gold"><i style="width:${pct(s.achDone, s.maxAch)}%"></i></div>
      </button>
      <button type="button" class="prog-cell" data-jump="postit">
        <div class="prog-cell-top"><span>${esc(t("ovMarks"))}</span><span class="tnum">${esc(t("ovMarksHard", { n: s.marksHard }))}</span></div>
        <div class="prog-cell-val">${s.marksDone}<small>/${s.marksTotal}</small></div>
        <div class="meter"><i style="width:${pct(s.marksDone, s.marksTotal)}%"></i></div>
      </button>
      <button type="button" class="prog-cell" data-jump="items">
        <div class="prog-cell-top"><span>${esc(t("ovStuff"))}</span><span class="tnum">${pct(s.itemsDone, s.itemsTotal)}%</span></div>
        <div class="prog-cell-val">${s.itemsDone}<small>/${s.itemsTotal}</small></div>
        <div class="meter is-ok"><i style="width:${pct(s.itemsDone, s.itemsTotal)}%"></i></div>
      </button>
      <button type="button" class="prog-cell" data-jump="challenges">
        <div class="prog-cell-top"><span>${esc(t("ovChallenges"))}</span><span class="tnum">${pct(s.chDone, s.chTotal)}%</span></div>
        <div class="prog-cell-val">${s.chDone}<small>/${s.chTotal}</small></div>
        <div class="meter is-gold"><i style="width:${pct(s.chDone, s.chTotal)}%"></i></div>
      </button>
      <button type="button" class="prog-cell" data-jump="bestiary">
        <div class="prog-cell-top"><span>${esc(t("ovBestiary"))}</span><span class="tnum">${pct(s.bestSeen, s.bestTotal)}%</span></div>
        <div class="prog-cell-val">${s.bestSeen}<small>/${s.bestTotal}</small></div>
        <div class="meter is-online"><i style="width:${pct(s.bestSeen, s.bestTotal)}%"></i></div>
      </button>
    </div>

    <div class="grid-2">
      <div class="machine-box">
        <div class="panel-head">
          <h3 class="panel-title">${spriteImg(itemSpriteRel(74), "", "sprite sprite-char-sm", true)} ${esc(t("ovShopMachine"))}</h3>
          <button type="button" class="btn btn-sm btn-gold" data-set-counter="20" data-set-val="999">${esc(t("ovSet999"))}</button>
        </div>
        <div class="machine-display">
          <div class="machine-digits" id="shop-digits">${String(shopCoins).padStart(3, "0")}</div>
          <input type="number" class="input input-num" min="0" max="999" value="${shopCoins}" data-counter-input="20" data-max="999" aria-label="${esc(t("ovShopAria"))}" />
        </div>
        <input type="range" class="machine-range" min="0" max="999" value="${Math.min(999, shopCoins)}" data-counter-range="20" data-digits="#shop-digits" aria-label="${esc(t("ovShopSliderAria"))}" />
        <div class="milestone-row">
          ${DONATION_MILESTONES.map((ms) => `
            <button type="button" class="milestone-chip tnum ${shopCoins >= ms.coins ? "is-reached" : ""}" data-set-counter="20" data-set-val="${ms.coins}" title="${esc(t("ovMilestoneTitle", { n: ms.coins }))}">
              ${ms.coins} · ${esc(donationReward(ms))}
            </button>
          `).join("")}
        </div>
      </div>

      <div class="machine-box">
        <div class="panel-head">
          <h3 class="panel-title">${spriteImg(itemSpriteRel(18), "", "sprite sprite-char-sm", true)} ${esc(t("ovGreedMachine"))}</h3>
          <button type="button" class="btn btn-sm btn-gold" data-set-counter="115" data-set-val="999">${esc(t("ovSet999"))}</button>
        </div>
        <div class="machine-display">
          <div class="machine-digits" id="greed-digits">${String(greedCoins).padStart(3, "0")}</div>
          <input type="number" class="input input-num" min="0" max="1000" value="${greedCoins}" data-counter-input="115" data-max="1000" aria-label="${esc(t("ovGreedAria"))}" />
        </div>
        <input type="range" class="machine-range" min="0" max="1000" value="${Math.min(1000, greedCoins)}" data-counter-range="115" data-digits="#greed-digits" aria-label="${esc(t("ovGreedSliderAria"))}" />
        <div class="milestone-row">
          ${GREED_MILESTONES.map((ms) => `
            <button type="button" class="milestone-chip tnum ${greedCoins >= ms.coins ? "is-reached" : ""}" data-set-counter="115" data-set-val="${ms.coins}" title="${esc(t("ovMilestoneTitle", { n: ms.coins }))}">
              ${ms.coins} · ${esc(greedReward(ms))}
            </button>
          `).join("")}
        </div>
      </div>
    </div>

    <div class="panel">
      <div class="panel-head">
        <h3 class="panel-title">${esc(t("ovKeyCounters"))}</h3>
        <button type="button" class="btn btn-sm" data-jump="stats">${esc(t("ovSeeAllCounters", { n: c2.length }))} →</button>
      </div>
      <div class="stat-group-grid">
        ${keyStats.map((st) => `
          <div class="stat-row">
            <label for="ov-stat-${st.idx}">${esc(st.label)}</label>
            <input id="ov-stat-${st.idx}" type="number" class="input input-num" value="${st.signed ? toSigned32(c2[st.idx] || 0) : (c2[st.idx] || 0)}" data-counter-input="${st.idx}" ${st.signed ? 'data-signed="1"' : 'min="0"'} />
          </div>
        `).join("")}
      </div>
    </div>

    <div class="panel">
      <div class="panel-head">
        <h3 class="panel-title">${spriteImg(achievementSpriteRel(637), "", "sprite sprite-char-sm", true)} ${esc(t("ovPresetsTitle"))}</h3>
      </div>
      <div class="filter-chips">
        <button type="button" class="btn btn-sm btn-gold" data-preset="deadgod-full">${esc(t("ovPresetDeadGodFull"))}</button>
        <button type="button" class="btn btn-sm" data-preset="deadgod-solo">${esc(t("ovPresetDeadGodSolo"))}</button>
        <button type="button" class="btn btn-sm" data-preset="deadgod-keepstats">${esc(t("ovPresetKeepStats"))}</button>
        <button type="button" class="btn btn-sm" data-preset="all-chars">${esc(t("ovPresetAllChars"))}</button>
        <button type="button" class="btn btn-sm btn-gold" data-jump="unlocks">${esc(t("ovPresetStartItems"))} →</button>
        <button type="button" class="btn btn-sm" data-preset="all-challenges">${esc(t("ovPresetAllChallenges"))}</button>
        ${m.isRepPlus ? `<button type="button" class="btn btn-sm btn-online" data-preset="online-unlock">${esc(t("ovPresetOnline"))}</button>` : ""}
        <button type="button" class="btn btn-sm" data-preset="reset-fresh" data-needs-confirm="${esc(t("ovPresetReset"))}">${esc(t("ovPresetReset"))}</button>
      </div>
    </div>
  `;
}

// =====================================================================
// VIEW 1B: SPECIAL UNLOCKS (STARTING ITEMS, 34 CHARACTERS & ROUTES)
// =====================================================================
function renderUnlocks() {
  const m = state.model;
  const c1 = m.chunks.get(1).values;
  const coherent = state.coherentUnlocks;

  const upgDone = CHAR_UPGRADES.filter((u) => !!c1[u.achId]).length;
  const regDone = CHARACTERS.filter((c) => !c.tainted && (c.unlockAch === null || !!c1[c.unlockAch])).length;
  const tntDone = CHARACTERS.filter((c) => c.tainted && !!c1[c.unlockAch]).length;
  const routes = ROUTE_UNLOCKS.filter((r) => !r.repPlusOnly || m.isRepPlus);
  const routeDone = routes.filter((r) => !!c1[r.achId]).length;

  const shownChars = CHARACTERS.filter((c) => {
    if (state.unlockCharTab === "regular") return !c.tainted;
    if (state.unlockCharTab === "tainted") return c.tainted;
    return true;
  });

  $("#pane-unlocks").innerHTML = `
    <div class="view-head">
      <div>
        <h2>${esc(t("ulTitle"))}</h2>
        <p>${esc(t("ulSub"))}</p>
      </div>
    </div>

    <div class="sync-mode-bar">
      <div class="sync-mode-copy">
        <strong>${esc(coherent ? t("ulModeTitleOn") : t("ulModeTitleOff"))}</strong>
        <span>${esc(coherent ? t("ulModeDescOn") : t("ulModeDescOff"))}</span>
      </div>
      <div class="seg-switch" style="width:auto" role="group" aria-label="${esc(t("ulModeAria"))}">
        <button type="button" class="seg-btn ${coherent ? "is-active" : ""}" aria-pressed="${coherent}" data-coherent-mode="1">${esc(t("ulModeBtnOn"))}</button>
        <button type="button" class="seg-btn ${!coherent ? "is-active" : ""}" aria-pressed="${!coherent}" data-coherent-mode="0">${esc(t("ulModeBtnOff"))}</button>
      </div>
    </div>

    <div class="panel">
      <div class="panel-head">
        <h3 class="panel-title">${spriteImg(itemSpriteRel(105), "", "sprite sprite-char-sm", true)} ${esc(t("ulUpgradesTitle", { done: upgDone, total: CHAR_UPGRADES.length }))}</h3>
        <div class="filter-chips">
          <button type="button" class="btn btn-sm btn-gold" data-all-upgrades="1">${esc(t("ulUnlockAll10"))}</button>
          <button type="button" class="btn btn-sm" data-all-upgrades="0">${esc(t("ulLockAll"))}</button>
        </div>
      </div>

      <div class="catalog-grid">
        ${CHAR_UPGRADES.map((u) => {
          const ch = CHARACTERS[u.charId];
          const ut = upgradeText(u);
          const on = !!c1[u.achId];
          return `
            <button type="button" class="unlock-card ${on ? "is-on" : ""}" aria-pressed="${on}" data-toggle-upgrade="${u.id}">
              <span class="unlock-sprite-stack">
                ${spriteImg(achievementSpriteRel(u.achId), ut.title, "sprite sprite-ach", true)}
                ${spriteImg(characterSpriteRel(u.charId), ch.name, "sprite sprite-char-corner", true)}
              </span>
              <span class="row-body">
                <span class="row-title-line">
                  <span class="row-name">${esc(ch.name)} → ${esc(ut.title)}</span>
                  <span class="row-id">#${u.achId}</span>
                </span>
                <span class="row-desc">${esc(ut.desc)}</span>
                <span class="unlock-prereq">${coherent ? esc(ut.summary) : esc(t("ulFlagOnlyHint", { id: u.achId }))}</span>
              </span>
            </button>
          `;
        }).join("")}
      </div>
    </div>

    <div class="panel">
      <div class="panel-head">
        <h3 class="panel-title">${spriteImg(characterSpriteRel(0), "", "sprite sprite-char-sm", true)} ${esc(t("ulCharsTitle", { reg: regDone, tnt: tntDone }))}</h3>
        <div class="filter-chips">
          <button type="button" class="btn btn-sm btn-primary" data-unlock-chars-group="all">${esc(t("ulUnlockAll34"))}</button>
          <button type="button" class="btn btn-sm" data-unlock-chars-group="regular">${esc(t("ulRegular17"))}</button>
          <button type="button" class="btn btn-sm btn-online" data-unlock-chars-group="tainted">${esc(t("ulTainted17"))}</button>
          <button type="button" class="btn btn-sm" data-unlock-chars-group="lock-all">${esc(t("ulLockAll"))}</button>
        </div>
      </div>

      <div class="filter-chips">
        <button type="button" class="chip ${state.unlockCharTab === "all" ? "is-active" : ""}" data-unlock-char-tab="all">${esc(t("ulTabAll"))}</button>
        <button type="button" class="chip ${state.unlockCharTab === "regular" ? "is-active" : ""}" data-unlock-char-tab="regular">${esc(t("ulTabRegular"))}</button>
        <button type="button" class="chip ${state.unlockCharTab === "tainted" ? "is-active" : ""}" data-unlock-char-tab="tainted">${esc(t("ulTabTainted"))}</button>
      </div>

      <div class="catalog-grid is-compact">
        ${shownChars.map((ch) => {
          const unlocked = ch.unlockAch === null ? true : !!c1[ch.unlockAch];
          const upgs = CHAR_UPGRADES.filter((u) => u.charId === ch.id);
          return `
            <div class="char-unlock-card ${unlocked ? "is-on" : ""}">
              <div class="char-unlock-head">
                <span class="char-unlock-main">
                  ${spriteImg(characterSpriteRel(ch.id), ch.name, "sprite sprite-char")}
                  <span>${esc(ch.name)}</span>
                </span>
                ${ch.unlockAch === null
                  ? `<span class="stamp-tag is-ok">${esc(t("ulDefaultBadge"))}</span>`
                  : `<button type="button" class="btn btn-sm ${unlocked ? "" : "btn-gold"}" data-smart-char="${ch.id}">
                      ${unlocked ? esc(t("ulUnlockedBadge", { id: ch.unlockAch })) : esc(t("ulUnlockBtn"))}
                    </button>`
                }
              </div>
              ${ch.title ? `<span class="char-sub">${esc(ch.title)}${coherent && ch.tainted ? esc(t("ulTaintedPrereqHint")) : ""}</span>` : ""}
              ${upgs.length ? `
                <div class="char-upgrade-pills">
                  ${upgs.map((u) => {
                    const ut = upgradeText(u);
                    const uOn = !!c1[u.achId];
                    return `
                      <button type="button" class="upg-pill ${uOn ? "is-on" : ""}" aria-pressed="${uOn}" data-toggle-upgrade="${u.id}" title="${esc(ut.desc)}">
                        ${spriteImg(achievementSpriteRel(u.achId), ut.title, "sprite sprite-mini")}
                        <span>${esc(ut.title)}</span>
                      </button>
                    `;
                  }).join("")}
                </div>
              ` : ""}
            </div>
          `;
        }).join("")}
      </div>
    </div>

    <div class="panel">
      <div class="panel-head">
        <h3 class="panel-title">${spriteImg(itemSpriteRel(327), "", "sprite sprite-char-sm", true)} ${esc(t("ulRoutesTitle", { done: routeDone, total: routes.length }))}</h3>
        <div class="filter-chips">
          <button type="button" class="btn btn-sm btn-primary" data-all-routes="1">${esc(t("ulUnlockAllRoutes"))}</button>
        </div>
      </div>

      <div class="catalog-grid">
        ${routes.map((rt) => {
          const rtxt = routeText(rt);
          const on = !!c1[rt.achId];
          return `
            <button type="button" class="unlock-card ${on ? "is-on" : ""}" aria-pressed="${on}" data-toggle-route="${rt.id}">
              ${spriteImg(achievementSpriteRel(rt.achId), rtxt.title, "sprite sprite-ach")}
              <span class="row-body">
                <span class="row-title-line">
                  <span class="row-name">${esc(rtxt.title)}</span>
                  <span class="row-id">#${rt.achId}</span>
                </span>
                <span class="row-desc">${esc(rtxt.desc)}</span>
                <span class="unlock-prereq">${coherent ? esc(rtxt.summary) : esc(t("ulFlagOnlyHint", { id: rt.achId }))}</span>
              </span>
            </button>
          `;
        }).join("")}
      </div>
    </div>
  `;
}

// =====================================================================
// VIEW 2: POST-IT NOTE & 34 CHARACTERS COMPLETION MARKS
// =====================================================================
function getMarkSpriteMode(decoded) {
  if (decoded.onlineHard) return "online_hard";
  if (decoded.soloHard) return "hard";
  if (decoded.onlineNormal) return "online_normal";
  return "normal";
}

function getMarkVisualState(decoded) {
  if (decoded.raw === 0) return "none";
  if (decoded.soloHard || decoded.onlineHard) return "hard";
  if (decoded.soloNormal) return "normal";
  if (decoded.onlineNormal) return "online";
  return "none";
}

function markStatusLabel(dec, markId = -1) {
  if (dec.raw === 0) return t("piNotBeaten");
  if (markId === 7) {
    if (dec.onlineHard) return "Online Greedier";
    if (dec.soloHard) return "Greedier Mode";
    if (dec.onlineNormal) return "Online Greed";
    return "Greed Mode";
  }
  if (dec.onlineHard) return "Online Hard";
  if (dec.soloHard) return "Hard";
  if (dec.onlineNormal) return "Online Normal";
  return "Normal";
}

function getMatrixLevel(decoded) {
  if (decoded.raw === 0) return "none";
  if (decoded.onlineHard) return "online-hard";
  if (decoded.onlineNormal) return "online-normal";
  if (decoded.soloHard) return "hard";
  return "normal";
}

function applyBrushValue(currentRaw, brush, isRepPlus) {
  if (brush === "clear") return 0;
  if (brush === "normal") return 1;
  if (brush === "hard") return isRepPlus ? 3 : 2;
  if (brush === "online_normal") return isRepPlus ? 5 : 1;
  if (brush === "online_hard") return isRepPlus ? 15 : 2;
  if (currentRaw === 0) return 1;
  if (currentRaw === 1) return isRepPlus ? 3 : 2;
  if (isRepPlus && (currentRaw === 2 || currentRaw === 3 || currentRaw === 5)) return 15;
  return 0;
}

function countCharMarks(c2, charId) {
  let done = 0, hard = 0, online = 0;
  for (let m = 0; m < 12; m++) {
    const d = decodeMark(c2[getMarkCounterIndex(charId, m)] || 0);
    if (d.raw > 0) done++;
    if (d.soloHard || d.onlineHard) hard++;
    if (d.onlineNormal || d.onlineHard) online++;
  }
  return { done, hard, online };
}

function renderPostIt() {
  const prevCharScroll = $("#pane-postit .char-list")?.scrollTop || 0;
  const prevMatTop = $("#pane-postit .matrix-wrap")?.scrollTop || 0;
  const prevMatLeft = $("#pane-postit .matrix-wrap")?.scrollLeft || 0;

  const m = state.model;
  const c1 = m.chunks.get(1).values;
  const c2 = m.chunks.get(2).values;
  const isRepPlus = m.isRepPlus;

  const brushes = [
    { id: "cycle",         label: t("piBrushCycle"),                                    dot: "var(--gold)" },
    { id: "hard",          label: isRepPlus ? t("piBrushHardRepPlus") : t("piBrushHardRep"), dot: "var(--accent)" },
    ...(isRepPlus ? [
      { id: "online_hard",   label: t("piBrushOnlineHard"),   dot: "var(--online)" },
      { id: "online_normal", label: t("piBrushOnlineNormal"), dot: "var(--online-mid)" },
    ] : []),
    { id: "normal",        label: t("piBrushNormal"),       dot: "var(--ink-2)" },
    { id: "clear",         label: t("piBrushClear"),        dot: "var(--line-strong)" },
  ];

  let bodyHtml = "";

  if (state.postitMode === "sheet") {
    const ch = CHARACTERS[state.selectedChar];
    const isUnlocked = ch.unlockAch === null ? true : !!c1[ch.unlockAch];
    const visibleChars = CHARACTERS.filter((c) => (state.charFilter === "tainted" ? c.tainted : !c.tainted));

    const delIdx = getMarkCounterIndex(ch.id, 9);
    const delDec = decodeMark(c2[delIdx] || 0);
    const delClass = (delDec.soloHard || delDec.onlineHard)
      ? "delirium-hard"
      : (delDec.raw > 0 ? "delirium-normal" : "");

    const selMarkObj = MARKS[state.selectedMark];
    const selCounterIdx = getMarkCounterIndex(ch.id, state.selectedMark);
    const selRaw = c2[selCounterIdx] || 0;
    const selDec = decodeMark(selRaw);
    const greedCoins = c2[ch.greedIdx] || 0;

    bodyHtml = `
      <div class="postit-layout">
        <div class="char-roster">
          <div class="seg-switch" role="tablist">
            <button type="button" class="seg-btn ${state.charFilter === "regular" ? "is-active" : ""}" data-char-filter="regular">${esc(t("ulTabRegular"))}</button>
            <button type="button" class="seg-btn ${state.charFilter === "tainted" ? "is-active" : ""}" data-char-filter="tainted">${esc(t("ulTabTainted"))}</button>
          </div>
          <div class="char-list">
            ${visibleChars.map((c) => {
              const cnt = countCharMarks(c2, c.id);
              const unlocked = c.unlockAch === null ? true : !!c1[c.unlockAch];
              const badgeCls = cnt.online === 12 ? "is-online" : (cnt.hard === 12 ? "is-full" : "");
              return `
                <button type="button" class="char-row ${c.id === state.selectedChar ? "is-selected" : ""}" data-select-char="${c.id}">
                  <span class="char-row-l">
                    ${spriteImg(characterSpriteRel(c.id), c.name, "sprite sprite-char-sm", true)}
                    <span style="display:grid;min-width:0">
                      <span class="char-name">${esc(c.name)}</span>
                      <span class="char-sub">${unlocked ? (c.title ? esc(c.title) : esc(t("piUnlocked"))) : esc(t("piLocked"))}</span>
                    </span>
                  </span>
                  <span class="char-badge ${badgeCls}">${cnt.done}/12</span>
                </button>
              `;
            }).join("")}
          </div>
        </div>

        <div class="postit-stage">
          <div class="char-detail-head">
            <div class="char-detail-title">
              ${spriteImg(characterSpriteRel(ch.id), ch.name, "sprite sprite-char-lg", true)}
              <h3>${esc(ch.name)}${ch.title ? ` <span style="font-family:var(--font-body);font-weight:600;font-size:14px;color:var(--ink-3)">— ${esc(ch.title)}</span>` : ""}</h3>
              ${ch.unlockAch !== null ? `
                <button type="button" class="btn btn-sm ${isUnlocked ? "" : "btn-gold"}" data-smart-char="${ch.id}">
                  ${isUnlocked ? esc(t("piUnlockedAch", { id: ch.unlockAch })) : esc(t("piLockedUnlock"))}
                </button>
              ` : `<span class="stamp-tag is-ok">${esc(t("piUnlockedByDefault"))}</span>`}
            </div>
            <div class="filter-chips">
              <button type="button" class="btn btn-sm btn-primary" data-fill-char="${ch.id}" data-fill-val="${isRepPlus ? 3 : 2}">${esc(t("piFillHard"))}</button>
              ${isRepPlus ? `<button type="button" class="btn btn-sm btn-online" data-fill-char="${ch.id}" data-fill-val="15">${esc(t("piFillOnlineHard"))}</button>` : ""}
              <button type="button" class="btn btn-sm" data-fill-char="${ch.id}" data-fill-val="1">${esc(t("piFillNormal"))}</button>
              <button type="button" class="btn btn-sm" data-fill-char="${ch.id}" data-fill-val="0">${esc(t("piClear"))}</button>
            </div>
          </div>

          <div class="postit-stage-grid">
            <div class="postit-note ${delClass}">
              <div class="postit-grid">
                ${POSTIT_ORDER.slice(0, 9).map((mId) => {
                  const mk = MARKS[mId];
                  const raw = c2[getMarkCounterIndex(ch.id, mId)] || 0;
                  const dec = decodeMark(raw);
                  const st = getMarkVisualState(dec);
                  const spMode = getMarkSpriteMode(dec);
                  const hasOnline = dec.onlineNormal || dec.onlineHard;
                  const fl = markFloor(mk);
                  return `
                    <button type="button"
                      class="stamp-btn ${state.selectedMark === mId ? "is-focused" : ""}"
                      aria-pressed="${raw > 0}"
                      aria-label="${esc(mk.name)} (${esc(fl)}) — ${raw > 0 ? esc(t("piBeaten")) : esc(t("piUnbeaten"))}"
                      data-stamp-char="${ch.id}"
                      data-stamp-mark="${mId}"
                      data-state="${st}"
                      title="${esc(mk.name)} (${esc(fl)}) — ${esc(markStatusLabel(dec, mId))}">
                      ${spriteImg(markSpriteRel(mId, spMode), mk.name, "sprite sprite-mark", true)}
                      ${hasOnline ? `<span class="stamp-online-pip ${dec.onlineHard ? "is-hard" : ""}" title="${esc(t("piOnlinePipTitle"))}">O</span>` : ""}
                    </button>
                  `;
                }).join("")}
              </div>

              <div class="postit-grid-rep">
                ${POSTIT_ORDER.slice(9).map((mId) => {
                  const mk = MARKS[mId];
                  const raw = c2[getMarkCounterIndex(ch.id, mId)] || 0;
                  const dec = decodeMark(raw);
                  const st = getMarkVisualState(dec);
                  const spMode = getMarkSpriteMode(dec);
                  const hasOnline = dec.onlineNormal || dec.onlineHard;
                  const fl = markFloor(mk);
                  return `
                    <button type="button"
                      class="stamp-btn ${state.selectedMark === mId ? "is-focused" : ""}"
                      aria-pressed="${raw > 0}"
                      aria-label="${esc(mk.name)} (${esc(fl)}) — ${raw > 0 ? esc(t("piBeaten")) : esc(t("piUnbeaten"))}"
                      data-stamp-char="${ch.id}"
                      data-stamp-mark="${mId}"
                      data-state="${st}"
                      title="${esc(mk.name)} (${esc(fl)}) — ${esc(markStatusLabel(dec, mId))}">
                      ${spriteImg(markSpriteRel(mId, spMode), mk.name, "sprite sprite-mark", true)}
                      ${hasOnline ? `<span class="stamp-online-pip ${dec.onlineHard ? "is-hard" : ""}" title="${esc(t("piOnlinePipTitle"))}">O</span>` : ""}
                    </button>
                  `;
                }).join("")}
              </div>

              <div class="postit-delirium-bar">
                <button type="button"
                  class="delirium-pill ${(delDec.soloHard || delDec.onlineHard) ? "is-hard" : ""}"
                  data-state="${getMarkVisualState(delDec)}"
                  data-stamp-char="${ch.id}"
                  data-stamp-mark="9"
                  title="${esc(t("piDeliriumTitle"))}">
                  <span style="display:inline-flex;align-items:center;gap:7px">
                    ${spriteImg(markSpriteRel(9, getMarkSpriteMode(delDec)), "Delirium", "sprite sprite-mark-delirium", true)}
                    <span>${esc(t("piDeliriumLabel"))}</span>
                  </span>
                  <span class="mono tnum" style="font-size:11.5px">
                    ${delDec.raw === 0 ? esc(t("piNotBeaten")) : (delDec.onlineHard ? "Online Hard" : delDec.soloHard ? "Hard" : delDec.onlineNormal ? "Online Normal" : "Normal")}
                  </span>
                </button>
              </div>
            </div>

            <div class="mark-inspector">
              <div class="bit-inspector-box">
                <div class="panel-head">
                  <strong style="font-family:var(--font-isaac);font-size:22px">${esc(selMarkObj.name)}</strong>
                  <span class="stamp-tag ${selDec.onlineHard || selDec.onlineNormal ? "is-online" : selDec.soloHard ? "is-accent" : selDec.raw > 0 ? "is-ok" : ""}">${esc(markStatusLabel(selDec, state.selectedMark))}</span>
                </div>
                <p style="font-size:13px;color:var(--ink-2)">
                  ${state.selectedMark === 7
                    ? esc(t("piGreedFloorHelp"))
                    : esc(t("piMarkFloorHelp", { floor: markFloor(selMarkObj) }))}
                </p>
                ${state.coherentUnlocks ? `
                  <div class="unlock-prereq" style="margin-top:-2px">
                    ${esc(t("piRoutePath", { path: getMarkPathNames(m, ch.id, state.selectedMark, selRaw || 1).join(" → ") }))}
                  </div>
                ` : ""}
                <div class="bit-grid">
                  <button type="button" class="bit-toggle ${selDec.soloNormal ? "is-on" : ""}" aria-pressed="${selDec.soloNormal}" data-toggle-bit="1" data-bit-char="${ch.id}" data-bit-mark="${state.selectedMark}">
                    <span>${esc(state.selectedMark === 7 ? t("piModeSoloGreed") : "Solo Normal")}</span><span class="bit-check">${selDec.soloNormal ? UI_ICONS.check : "—"}</span>
                  </button>
                  <button type="button" class="bit-toggle ${selDec.soloHard ? "is-on" : ""}" aria-pressed="${selDec.soloHard}" data-toggle-bit="2" data-bit-char="${ch.id}" data-bit-mark="${state.selectedMark}">
                    <span>${esc(state.selectedMark === 7 ? t("piModeSoloGreedier") : "Solo Hard")}</span><span class="bit-check">${selDec.soloHard ? UI_ICONS.check : "—"}</span>
                  </button>
                  ${isRepPlus ? `
                    <button type="button" class="bit-toggle is-online ${selDec.onlineNormal ? "is-on" : ""}" aria-pressed="${selDec.onlineNormal}" data-toggle-bit="4" data-bit-char="${ch.id}" data-bit-mark="${state.selectedMark}">
                      <span>${esc(state.selectedMark === 7 ? t("piModeOnlineGreed") : "Online Normal")}</span><span class="bit-check">${selDec.onlineNormal ? UI_ICONS.check : "—"}</span>
                    </button>
                    <button type="button" class="bit-toggle is-online ${selDec.onlineHard ? "is-on" : ""}" aria-pressed="${selDec.onlineHard}" data-toggle-bit="8" data-bit-char="${ch.id}" data-bit-mark="${state.selectedMark}">
                      <span>${esc(state.selectedMark === 7 ? t("piModeOnlineGreedier") : "Online Hard")}</span><span class="bit-check">${selDec.onlineHard ? UI_ICONS.check : "—"}</span>
                    </button>
                  ` : ""}
                </div>
              </div>

              ${(() => {
                const { direct, capstone } = getMarkRewardsForChar(ch.id, state.selectedMark);
                if (!direct.length && !capstone) return "";
                const hardCount = countCharMarks(c2, ch.id).hard;
                const renderRewardRow = (rw, condLabel) => {
                  const unlocked = !!c1[rw.achId];
                  return `
                    <button type="button" class="reward-row ${unlocked ? "is-on" : ""}" data-jump-secret="${rw.achId}" title="${esc(t("piRewardInspect"))}">
                      <span class="reward-row-l">
                        ${spriteImg(achievementSpriteRel(rw.achId), rw.name, "sprite sprite-ach", true)}
                        <span class="reward-meta">
                          <span class="reward-name">${esc(rw.name)}</span>
                          ${condLabel ? `<span class="reward-cond">${esc(condLabel)}</span>` : ""}
                        </span>
                      </span>
                      <span class="stamp-tag ${unlocked ? "is-ok" : ""}">${esc(unlocked ? t("piUnlocked") : t("piLocked"))}</span>
                    </button>
                  `;
                };
                return `
                  <div class="bit-inspector-box">
                    <div class="panel-head">
                      <strong style="font-size:13.5px">${esc(t("piRewardsTitle", { name: selMarkObj.name }))}</strong>
                    </div>
                    <div class="reward-list">
                      ${direct.map((rw) => {
                        let cond = "";
                        if (rw.groupedMarks) {
                          cond = t("piRewardGroup", { marks: rw.groupedMarks.map((id) => MARKS[id].short).join(" + ") });
                        } else if (state.selectedMark === 7) {
                          cond = rw.hardOnly ? t("piRewardGreedier") : t("piRewardGreed");
                        } else if (rw.hardOnly) {
                          cond = t("piRewardHardOnly");
                        }
                        return renderRewardRow(rw, cond);
                      }).join("")}
                      ${capstone ? renderRewardRow(capstone, t("piRewardAll12", { done: hardCount })) : ""}
                    </div>
                  </div>
                `;
              })()}

              <div class="stat-row">
                <label for="char-greed-coins">${esc(t("piGreedCoinsChar", { name: ch.name }))}</label>
                <input id="char-greed-coins" type="number" min="0" max="999999" class="input input-num" value="${greedCoins}" data-counter-input="${ch.greedIdx}" />
              </div>

              ${(() => {
                const charUpgs = CHAR_UPGRADES.filter((u) => u.charId === ch.id);
                if (!charUpgs.length) return "";
                return `
                  <div class="bit-inspector-box">
                    <div class="panel-head">
                      <strong style="font-size:13.5px">${esc(t("piCharStartItems", { name: ch.name }))}</strong>
                      <span class="stamp-tag is-gold">${esc(state.coherentUnlocks ? t("piSyncOn") : t("piSyncOff"))}</span>
                    </div>
                    <div class="filter-chips">
                      ${charUpgs.map((u) => {
                        const ut = upgradeText(u);
                        const uOn = !!c1[u.achId];
                        return `
                          <button type="button" class="upg-pill ${uOn ? "is-on" : ""}" aria-pressed="${uOn}" data-toggle-upgrade="${u.id}" title="${esc(ut.summary)}">
                            ${spriteImg(achievementSpriteRel(u.achId), ut.title, "sprite sprite-mini", true)}
                            <span>${esc(ut.title)}</span>
                          </button>
                        `;
                      }).join("")}
                    </div>
                  </div>
                `;
              })()}
            </div>
          </div>
        </div>
      </div>
    `;
  } else {
    const rows = CHARACTERS.filter((c) => {
      if (state.matrixFilter === "regular") return !c.tainted;
      if (state.matrixFilter === "tainted") return c.tainted;
      return true;
    });

    bodyHtml = `
      <div class="toolbar">
        <div class="filter-chips">
          <button type="button" class="chip ${state.matrixFilter === "all" ? "is-active" : ""}" data-matrix-filter="all">${esc(t("piMatrixAll"))}</button>
          <button type="button" class="chip ${state.matrixFilter === "regular" ? "is-active" : ""}" data-matrix-filter="regular">${esc(t("ulTabRegular"))}</button>
          <button type="button" class="chip ${state.matrixFilter === "tainted" ? "is-active" : ""}" data-matrix-filter="tainted">${esc(t("ulTabTainted"))}</button>
        </div>
        <div class="filter-chips">
          <button type="button" class="btn btn-sm btn-primary" data-fill-all-chars="${isRepPlus ? 3 : 2}">${esc(t("piMatrixFillHard"))}</button>
          ${isRepPlus ? `<button type="button" class="btn btn-sm btn-online" data-fill-all-chars="15">${esc(t("piMatrixFillOnline"))}</button>` : ""}
          <button type="button" class="btn btn-sm" data-fill-all-chars="0">${esc(t("piMatrixClear"))}</button>
        </div>
      </div>

      <div class="matrix-wrap">
        <table class="matrix-table">
          <thead>
            <tr>
              <th>${esc(t("piMatrixColChar"))}</th>
              ${MARKS.map((mk) => `
                <th>
                  <button type="button" class="matrix-col-btn" data-fill-col="${mk.id}" title="${esc(t("piMatrixColTip", { mark: mk.name }))}">
                    ${spriteImg(markSpriteRel(mk.id, "hard"), mk.name, "sprite sprite-mark-col", true)}
                    <span>${esc(mk.short)}</span>
                  </button>
                </th>
              `).join("")}
              <th>${esc(t("piMatrixColRow"))}</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map((ch) => `
              <tr>
                <td>
                  <button type="button" style="display:inline-flex;align-items:center;gap:7px;font-weight:700" data-open-char-sheet="${ch.id}" title="${esc(t("piMatrixOpenSheet", { name: ch.name }))}">
                    ${spriteImg(characterSpriteRel(ch.id), ch.name, "sprite sprite-char-sm")}
                    <span>${esc(ch.name)}</span>
                  </button>
                </td>
                ${MARKS.map((mk) => {
                  const raw = c2[getMarkCounterIndex(ch.id, mk.id)] || 0;
                  const dec = decodeMark(raw);
                  return `
                    <td>
                      <button type="button" class="matrix-cell-btn"
                        data-lvl="${getMatrixLevel(dec)}"
                        data-matrix-char="${ch.id}"
                        data-matrix-mark="${mk.id}"
                        title="${esc(ch.name)} — ${esc(mk.name)} (${esc(markStatusLabel(dec, mk.id))})">
                        ${spriteImg(markSpriteRel(mk.id, getMarkSpriteMode(dec)), mk.name, "sprite sprite-mark-cell")}
                      </button>
                    </td>
                  `;
                }).join("")}
                <td>
                  <button type="button" class="btn btn-sm" style="padding:3px 8px;font-size:11.5px" data-fill-row="${ch.id}">${esc(t("piMatrixFillRow"))}</button>
                </td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  $("#pane-postit").innerHTML = `
    <div class="view-head">
      <div>
        <h2>${esc(t("piTitle"))}</h2>
        <p>${esc(t("piSub"))}</p>
      </div>
      <div class="seg-switch" style="width:auto">
        <button type="button" class="seg-btn ${state.postitMode === "sheet" ? "is-active" : ""}" data-postit-mode="sheet">${esc(t("piModeSheet"))}</button>
        <button type="button" class="seg-btn ${state.postitMode === "matrix" ? "is-active" : ""}" data-postit-mode="matrix">${esc(t("piModeMatrix"))}</button>
      </div>
    </div>

    <div class="postit-toolbar">
      <div class="brush-group" role="group" aria-label="${esc(t("piBrushAria"))}">
        <span style="font-size:12.5px;font-weight:700;color:var(--ink-2);margin-right:4px">${esc(t("piBrushLabel"))}</span>
        ${brushes.map((b) => `
          <button type="button" class="brush-btn ${state.brush === b.id ? "is-active" : ""}" aria-pressed="${state.brush === b.id}" data-brush="${b.id}">
            <span class="dot" style="background:${b.dot}"></span>
            <span>${esc(b.label)}</span>
          </button>
        `).join("")}
      </div>
      <div class="brush-group" title="${esc(t("piCoherentTip"))}">
        <span style="font-size:12px;font-weight:700;color:var(--ink-2)">${esc(t("piCoherentLabel"))}</span>
        <div class="seg-switch" style="width:auto" role="group" aria-label="${esc(t("ulModeAria"))}">
          <button type="button" class="seg-btn ${state.coherentUnlocks ? "is-active" : ""}" aria-pressed="${state.coherentUnlocks}" data-coherent-mode="1">${esc(t("piCoherentOn"))}</button>
          <button type="button" class="seg-btn ${!state.coherentUnlocks ? "is-active" : ""}" aria-pressed="${!state.coherentUnlocks}" data-coherent-mode="0">${esc(t("piCoherentOff"))}</button>
        </div>
      </div>
    </div>

    ${bodyHtml}
  `;

  const nextCharList = $("#pane-postit .char-list");
  if (nextCharList) nextCharList.scrollTop = prevCharScroll;
  const nextMat = $("#pane-postit .matrix-wrap");
  if (nextMat) {
    nextMat.scrollTop = prevMatTop;
    nextMat.scrollLeft = prevMatLeft;
  }
}

// =====================================================================
// VIEW 3: SECRETS / ACHIEVEMENTS (641)
// =====================================================================
function getFilteredAchievements() {
  const c1 = state.model.chunks.get(1).values;
  const maxAch = state.model.isRepPlus ? Math.min(641, c1.length - 1) : Math.min(637, c1.length - 1);
  const q = state.achQuery.trim().toLowerCase();
  return ACHIEVEMENTS.filter(([id, name, ig, ul, dlc]) => {
    if (id > maxAch) return false;
    const on = !!c1[id];
    if (state.achStatus === "unlocked" && !on) return false;
    if (state.achStatus === "locked" && on) return false;
    if (state.achDlc !== "all" && dlc !== state.achDlc) return false;
    if (q) {
      const hay = `${id} ${name} ${ig} ${ul} ${dlc}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function renderAchievementsListHtml() {
  const c1 = state.model.chunks.get(1).values;
  const filtered = getFilteredAchievements();
  const perPage = 90;
  const totalPages = Math.max(1, Math.ceil(filtered.length / perPage));
  state.achPage = Math.min(state.achPage, totalPages);
  const slice = filtered.slice((state.achPage - 1) * perPage, state.achPage * perPage);

  return `
    <div class="catalog-grid">
      ${slice.map(([id, name, ig, ul, dlc]) => {
        const on = !!c1[id];
        const desc = ul || ig || "";
        return `
          <button type="button" class="toggle-row ${on ? "is-on" : ""} ${dlc === "Repentance+" ? "is-repplus" : ""}" aria-pressed="${on}" data-toggle-ach="${id}">
            ${spriteImg(achievementSpriteRel(id), name, "sprite sprite-ach")}
            <span class="row-body">
              <span class="row-title-line">
                <span class="row-name">${esc(name)}</span>
                <span class="row-id">#${id}</span>
              </span>
              ${desc ? `<span class="row-desc">${esc(desc)}</span>` : ""}
              <span class="row-meta"><span class="dlc-tag" data-dlc="${esc(dlc)}">${esc(dlc)}</span></span>
            </span>
          </button>
        `;
      }).join("") || `
        <div class="empty-state">
          <span>${esc(t("achEmpty"))}</span>
          <button type="button" class="btn btn-sm" data-reset-filter="ach">${esc(t("resetFilters"))}</button>
        </div>
      `}
    </div>
    ${renderPager("ach", state.achPage, totalPages, filtered.length)}
  `;
}

function patchAchievementsResults() {
  const filtered = getFilteredAchievements();
  const cntEl = $("#ach-count-label");
  if (cntEl) cntEl.textContent = t("achCount", { n: filtered.length });
  const bulkBtn = $("#ach-bulk-btn");
  if (bulkBtn) bulkBtn.textContent = t("achUnlockFilter", { n: filtered.length });
  const area = $("#ach-results-area");
  if (area) area.innerHTML = renderAchievementsListHtml();
}

function renderAchievements() {
  const filtered = getFilteredAchievements();
  const dlcs = ["all", "Rebirth", "Afterbirth", "AB+", "Booster", "Repentance", ...(state.model.isRepPlus ? ["Repentance+"] : [])];

  $("#pane-achievements").innerHTML = `
    <div class="view-head">
      <div>
        <h2>${esc(t("achTitle"))}</h2>
        <p class="tnum" id="ach-count-label">${esc(t("achCount", { n: filtered.length }))}</p>
      </div>
      <div class="filter-chips">
        <button type="button" class="btn btn-sm btn-primary" id="ach-bulk-btn" data-ach-bulk="1">${esc(t("achUnlockFilter", { n: filtered.length }))}</button>
        <button type="button" class="btn btn-sm" data-ach-bulk="0">${esc(t("achLockFilter"))}</button>
      </div>
    </div>

    <div class="toolbar">
      <div class="search-wrap">
        ${UI_ICONS.search}
        <input type="search" class="input" id="ach-search" aria-label="${esc(t("achSearchAria"))}" placeholder="${esc(t("achSearchPh"))}" value="${esc(state.achQuery)}" />
      </div>
      <div class="filter-chips">
        ${[["all", t("achFilterAll")], ["unlocked", t("achFilterUnlocked")], ["locked", t("achFilterLocked")]].map(([id, lbl]) => `
          <button type="button" class="chip ${state.achStatus === id ? "is-active" : ""}" aria-pressed="${state.achStatus === id}" data-ach-status="${id}">${esc(lbl)}</button>
        `).join("")}
      </div>
      <div class="filter-chips">
        ${dlcs.map((d) => `
          <button type="button" class="chip ${state.achDlc === d ? "is-active" : ""}" aria-pressed="${state.achDlc === d}" data-ach-dlc="${d}">${esc(d === "all" ? t("achAllDlc") : d)}</button>
        `).join("")}
      </div>
    </div>

    <div id="ach-results-area">${renderAchievementsListHtml()}</div>
  `;
}

// =====================================================================
// VIEW 4: MY STUFF / COLLECTIBLES (719 — Found vs Unlocked-Not-Found vs Locked)
// =====================================================================
function getItemUnlockState(model, itemId) {
  const c1 = model.chunks.get(1).values;
  const c4 = model.chunks.get(4).values;
  const seen = !!c4[itemId];
  const achId = ITEM_UNLOCK_ACH[itemId] || null;
  const unlocked = achId === null || !!c1[achId];
  const ach = achId ? ACHIEVEMENTS[achId - 1] : null;
  const kind = seen ? "seen" : (unlocked ? "unseen" : "locked");
  return { seen, unlocked, achId, ach, kind };
}

function getItemCounts(model) {
  let seen = 0, unseen = 0, locked = 0;
  for (const [id] of ITEMS) {
    const k = getItemUnlockState(model, id).kind;
    if (k === "seen") seen++;
    else if (k === "unseen") unseen++;
    else locked++;
  }
  return { total: ITEMS.length, seen, unseen, locked };
}

function getFilteredItems() {
  const q = state.itemQuery.trim().toLowerCase();
  return ITEMS.filter(([id, name, desc, dlc]) => {
    const st = getItemUnlockState(state.model, id);
    if (state.itemStatus === "seen" && st.kind !== "seen") return false;
    if (state.itemStatus === "unseen" && st.kind !== "unseen") return false;
    if (state.itemStatus === "locked" && st.kind !== "locked") return false;
    if (state.itemDlc !== "all" && dlc !== state.itemDlc) return false;
    if (q) {
      const achStr = st.ach ? `#${st.achId} ${st.ach[1]} ${st.ach[3] || ""}` : "";
      const hay = `${id} ${name} ${desc} ${dlc} ${achStr}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function renderStuffHoverHtml(itemId) {
  const it = itemId ? ITEM_BY_ID.get(itemId) : null;
  if (!it || !state.model) {
    return `
      <span>${esc(t("itemGridHint"))}</span>
      <span class="stuff-legend">
        <span class="legend-dot is-found">${esc(t("itemLegendFound"))}</span>
        <span class="legend-dot is-unseen">${esc(t("itemLegendUnseen"))}</span>
        <span class="legend-dot is-locked">${esc(t("itemLegendLocked"))}</span>
      </span>
    `;
  }
  const [id, name, desc, dlc] = it;
  const st = getItemUnlockState(state.model, id);
  const badgeCls = st.seen ? (st.unlocked ? "is-ok" : "is-gold") : (st.unlocked ? "is-gold" : "is-accent");
  const badgeTxt = st.seen
    ? (st.unlocked ? t("itemStateFound") : t("itemStateFoundLocked", { id: st.achId }))
    : (st.unlocked ? t("itemStateUnseen") : t("itemStateLocked", { id: st.achId }));
  const cond = !st.unlocked && st.ach ? (st.ach[3] || st.ach[2] || "") : "";
  return `
    <span class="stuff-hover-copy">
      <strong style="color:var(--ink)">#${id} ${esc(name)}</strong>
      ${cond ? `<span class="stuff-hover-cond">— ${esc(cond)}</span>` : (desc ? `<span class="stuff-hover-cond">— ${esc(desc)}</span>` : "")}
    </span>
    <span class="filter-chips" style="flex:0 0 auto">
      <span class="dlc-tag" data-dlc="${esc(dlc)}">${esc(dlc)}</span>
      <span class="stamp-tag ${badgeCls}">${esc(badgeTxt)}</span>
      ${!st.unlocked && st.achId ? `<button type="button" class="btn btn-sm" data-unlock-item-secret="${st.achId}">${esc(t("itemUnlockSecretBtn", { id: st.achId }))}</button>` : ""}
    </span>
  `;
}

function renderItemsListHtml() {
  const filtered = getFilteredItems();

  if (state.itemViewMode === "grid") {
    if (!filtered.length) {
      return `
        <div class="empty-state">
          <span>${esc(t("itemEmpty"))}</span>
          <button type="button" class="btn btn-sm" data-reset-filter="item">${esc(t("resetFilters"))}</button>
        </div>
      `;
    }
    return `
      <div class="stuff-hover-bar" id="stuff-hover-bar">
        ${renderStuffHoverHtml(state.itemHoverId)}
      </div>
      <div class="stuff-grid">
        ${filtered.map(([id, name, desc, dlc]) => {
          const st = getItemUnlockState(state.model, id);
          const cls = st.seen ? "is-on" : (st.unlocked ? "is-unseen" : "is-locked");
          const stLbl = st.seen
            ? (st.unlocked ? t("itemStateFound") : t("itemStateFoundLocked", { id: st.achId }))
            : (st.unlocked ? t("itemStateUnseen") : t("itemStateLocked", { id: st.achId }));
          return `
            <button type="button" class="stuff-tile ${cls}"
              aria-pressed="${st.seen}"
              aria-label="#${id} ${esc(name)} (${esc(stLbl)})"
              data-toggle-item="${id}"
              data-item-hover="${id}"
              title="#${id} ${esc(name)} · ${esc(stLbl)}${desc ? ` — ${esc(desc)}` : ""} (${esc(dlc)})">
              ${spriteImg(itemSpriteRel(id), name, "sprite sprite-stuff")}
              ${!st.unlocked ? `<span class="stuff-lock-pip" aria-hidden="true">${UI_ICONS.lock}</span>` : ""}
            </button>
          `;
        }).join("")}
      </div>
    `;
  }

  const perPage = 108;
  const totalPages = Math.max(1, Math.ceil(filtered.length / perPage));
  state.itemPage = Math.min(state.itemPage, totalPages);
  const slice = filtered.slice((state.itemPage - 1) * perPage, state.itemPage * perPage);

  return `
    <div class="catalog-grid">
      ${slice.map(([id, name, desc, dlc]) => {
        const st = getItemUnlockState(state.model, id);
        const cls = st.seen ? "is-on" : (st.unlocked ? "is-unseen" : "is-locked");
        const badgeCls = st.seen ? (st.unlocked ? "is-ok" : "is-gold") : (st.unlocked ? "is-gold" : "is-accent");
        const badgeTxt = st.seen
          ? (st.unlocked ? t("itemStateFound") : t("itemStateFoundLocked", { id: st.achId }))
          : (st.unlocked ? t("itemStateUnseen") : t("itemStateLocked", { id: st.achId }));
        const unlockLine = !st.unlocked && st.ach ? (st.ach[3] || st.ach[2] || "") : "";
        return `
          <div class="item-list-card ${cls}">
            <button type="button" class="toggle-row ${cls}" aria-pressed="${st.seen}" data-toggle-item="${id}">
              ${spriteImg(itemSpriteRel(id), name, "sprite sprite-item")}
              <span class="row-body">
                <span class="row-title-line">
                  <span class="row-name">${esc(name)}</span>
                  <span class="row-id">#${id}</span>
                </span>
                ${desc ? `<span class="row-desc">${esc(desc)}</span>` : ""}
                ${unlockLine ? `<span class="row-unlock-hint">${UI_ICONS.lock} ${esc(unlockLine)}</span>` : ""}
                <span class="row-meta">
                  <span class="stamp-tag ${badgeCls}">${esc(badgeTxt)}</span>
                  <span class="dlc-tag" data-dlc="${esc(dlc)}">${esc(dlc)}</span>
                </span>
              </span>
            </button>
            ${!st.unlocked && st.achId ? `
              <div class="item-card-foot">
                <button type="button" class="btn btn-sm" data-unlock-item-secret="${st.achId}">${esc(t("itemUnlockSecretBtn", { id: st.achId }))}</button>
                <button type="button" class="btn btn-sm btn-ghost" data-jump-secret="${st.achId}">${esc(t("piRewardInspect"))}</button>
              </div>
            ` : ""}
          </div>
        `;
      }).join("") || `
        <div class="empty-state">
          <span>${esc(t("itemEmpty"))}</span>
          <button type="button" class="btn btn-sm" data-reset-filter="item">${esc(t("resetFilters"))}</button>
        </div>
      `}
    </div>
    ${renderPager("item", state.itemPage, totalPages, filtered.length)}
  `;
}

function patchItemsResults() {
  const filtered = getFilteredItems();
  const cnts = getItemCounts(state.model);
  const cntEl = $("#item-count-label");
  if (cntEl) cntEl.textContent = t("itemCount", { n: filtered.length, seen: cnts.seen, unseen: cnts.unseen, locked: cnts.locked });
  const bulkBtn = $("#item-bulk-btn");
  if (bulkBtn) bulkBtn.textContent = t("itemMarkFilter", { n: filtered.length });
  const area = $("#item-results-area");
  if (area) area.innerHTML = renderItemsListHtml();
}

function renderItems() {
  const filtered = getFilteredItems();
  const cnts = getItemCounts(state.model);
  const dlcs = ["all", "Rebirth", "Afterbirth", "AB+", "Booster", "Repentance"];

  $("#pane-items").innerHTML = `
    <div class="view-head">
      <div>
        <h2>${esc(t("itemTitle"))}</h2>
        <p class="tnum" id="item-count-label">${esc(t("itemCount", { n: filtered.length, seen: cnts.seen, unseen: cnts.unseen, locked: cnts.locked }))}</p>
      </div>
      <div class="filter-chips">
        <div class="seg-switch" style="width:auto" role="group">
          <button type="button" class="seg-btn ${state.itemViewMode === "grid" ? "is-active" : ""}" aria-pressed="${state.itemViewMode === "grid"}" data-item-view="grid">${esc(t("itemViewGrid"))}</button>
          <button type="button" class="seg-btn ${state.itemViewMode === "list" ? "is-active" : ""}" aria-pressed="${state.itemViewMode === "list"}" data-item-view="list">${esc(t("itemViewList"))}</button>
        </div>
        <button type="button" class="btn btn-sm btn-primary" id="item-bulk-btn" data-item-bulk="1">${esc(t("itemMarkFilter", { n: filtered.length }))}</button>
        <button type="button" class="btn btn-sm" data-item-bulk="0">${esc(t("itemClearFilter"))}</button>
      </div>
    </div>

    <div class="toolbar">
      <div class="search-wrap">
        ${UI_ICONS.search}
        <input type="search" class="input" id="item-search" aria-label="${esc(t("itemSearchAria"))}" placeholder="${esc(t("itemSearchPh"))}" value="${esc(state.itemQuery)}" />
      </div>
      <div class="filter-chips">
        ${[
          ["all", t("itemFilterAll", { n: cnts.total })],
          ["seen", t("itemFilterSeen", { n: cnts.seen })],
          ["unseen", t("itemFilterUnseen", { n: cnts.unseen })],
          ["locked", t("itemFilterLocked", { n: cnts.locked })],
        ].map(([id, lbl]) => `
          <button type="button" class="chip ${state.itemStatus === id ? "is-active" : ""}" aria-pressed="${state.itemStatus === id}" data-item-status="${id}">${esc(lbl)}</button>
        `).join("")}
      </div>
      <div class="filter-chips">
        ${dlcs.map((d) => `
          <button type="button" class="chip ${state.itemDlc === d ? "is-active" : ""}" aria-pressed="${state.itemDlc === d}" data-item-dlc="${d}">${esc(d === "all" ? t("achAllDlc") : d)}</button>
        `).join("")}
      </div>
    </div>

    <div id="item-results-area">${renderItemsListHtml()}</div>
  `;
}

// =====================================================================
// VIEW 5: CHALLENGES (45)
// =====================================================================
function renderChallengesListHtml() {
  const c7 = state.model.chunks.get(7).values;
  const q = state.chQuery.trim().toLowerCase();
  const filtered = CHALLENGES.filter(([id, name, reward, dlc]) => {
    const on = !!c7[id];
    if (state.chStatus === "done" && !on) return false;
    if (state.chStatus === "todo" && on) return false;
    if (q && !`${id} ${name} ${reward} ${dlc}`.toLowerCase().includes(q)) return false;
    return true;
  });

  return filtered.map(([id, name, reward, dlc]) => {
    const on = !!c7[id];
    return `
      <button type="button" class="toggle-row ${on ? "is-on" : ""}" aria-pressed="${on}" data-toggle-ch="${id}">
        ${spriteImg(challengeSpriteRel(id), reward, "sprite sprite-ach")}
        <span class="row-body">
          <span class="row-title-line">
            <span class="row-name">${esc(name)}</span>
            <span class="row-id">#${id}</span>
          </span>
          <span class="row-desc">${esc(t("chReward", { r: reward }))}</span>
          <span class="row-meta"><span class="dlc-tag" data-dlc="${esc(dlc)}">${esc(dlc)}</span></span>
        </span>
      </button>
    `;
  }).join("") || `
    <div class="empty-state">
      <span>${esc(t("chEmpty"))}</span>
      <button type="button" class="btn btn-sm" data-reset-filter="ch">${esc(t("resetFilters"))}</button>
    </div>
  `;
}

function renderChallenges() {
  $("#pane-challenges").innerHTML = `
    <div class="view-head">
      <div>
        <h2>${esc(t("chTitle"))}</h2>
        <p>${esc(t("chSub"))}</p>
      </div>
      <div class="filter-chips">
        <div class="brush-group">
          <span style="font-size:12px;font-weight:700;color:var(--ink-2)">${esc(t("chSyncLabel"))}</span>
          <div class="seg-switch" style="width:auto" role="group" aria-label="${esc(t("ulModeAria"))}">
            <button type="button" class="seg-btn ${state.coherentUnlocks ? "is-active" : ""}" aria-pressed="${state.coherentUnlocks}" data-coherent-mode="1">${esc(t("piCoherentOn"))}</button>
            <button type="button" class="seg-btn ${!state.coherentUnlocks ? "is-active" : ""}" aria-pressed="${!state.coherentUnlocks}" data-coherent-mode="0">${esc(t("piCoherentOff"))}</button>
          </div>
        </div>
        <button type="button" class="btn btn-sm btn-primary" data-ch-bulk="1">${esc(t("chCompleteAll"))}</button>
        <button type="button" class="btn btn-sm" data-ch-bulk="0">${esc(t("chResetAll"))}</button>
      </div>
    </div>

    <div class="toolbar">
      <div class="search-wrap">
        ${UI_ICONS.search}
        <input type="search" class="input" id="ch-search" aria-label="${esc(t("chSearchAria"))}" placeholder="${esc(t("chSearchPh"))}" value="${esc(state.chQuery)}" />
      </div>
      <div class="filter-chips">
        ${[["all", t("chFilterAll")], ["done", t("chFilterDone")], ["todo", t("chFilterTodo")]].map(([id, lbl]) => `
          <button type="button" class="chip ${state.chStatus === id ? "is-active" : ""}" aria-pressed="${state.chStatus === id}" data-ch-status="${id}">${esc(lbl)}</button>
        `).join("")}
      </div>
    </div>

    <div class="catalog-grid" id="ch-results-area">${renderChallengesListHtml()}</div>
  `;
}

// =====================================================================
// VIEW 6: EVENT COUNTERS, ONLINE SINS & RAW TABLE
// =====================================================================
function renderStatsGroupsHtml() {
  const m = state.model;
  const c2 = m.chunks.get(2).values;
  const q = state.statQuery.trim().toLowerCase();

  const groupsHtml = STAT_GROUPS
    .filter((g) => !g.repPlusOnly || m.isRepPlus)
    .map((g) => {
      const items = g.stats.filter((st) => {
        if (st.idx >= c2.length) return false;
        if (st.repPlusOnly && !m.isRepPlus) return false;
        const lbl = statLabel(st);
        if (q && !`${lbl} ${st.label} ${st.idx}`.toLowerCase().includes(q)) return false;
        return true;
      });
      if (!items.length) return "";
      const isSins = g.id === "online_sins";
      return `
        <div class="panel">
          <div class="panel-head">
            <h3 class="panel-title">${esc(statGroupTitle(g))}</h3>
            ${isSins ? `
              <div class="filter-chips">
                <button type="button" class="btn btn-sm btn-online" data-sins-set="1">${esc(t("stSinsSet1"))}</button>
                <button type="button" class="btn btn-sm" data-sins-set="69">${esc(t("stSinsSet69"))}</button>
                <button type="button" class="btn btn-sm" data-sins-set="0">${esc(t("stSinsZero"))}</button>
              </div>
            ` : ""}
          </div>
          <div class="stat-group-grid">
            ${items.map((st) => {
              const val = st.signed ? toSigned32(c2[st.idx]) : c2[st.idx];
              return `
                <div class="stat-row">
                  <label for="st-${st.idx}">${esc(statLabel(st))}</label>
                  <input id="st-${st.idx}" type="number" class="input input-num"
                    value="${val}"
                    data-counter-input="${st.idx}"
                    ${st.signed ? 'data-signed="1"' : 'min="0"'}
                    ${st.max ? `max="${st.max}"` : ""} />
                </div>
              `;
            }).join("")}
          </div>
        </div>
      `;
    }).join("");

  const greedChars = CHARACTERS.filter((ch) => !q || `greed ${ch.name} ${ch.greedIdx}`.toLowerCase().includes(q));
  const greedHtml = greedChars.length ? `
    <div class="panel">
      <div class="panel-head">
        <h3 class="panel-title">${esc(t("stGreedCharTitle"))}</h3>
        <button type="button" class="btn btn-sm" data-zero-greed-chars="1">${esc(t("stGreedZero"))}</button>
      </div>
      <div class="stat-group-grid">
        ${greedChars.map((ch) => `
          <div class="stat-row">
            <label for="gc-${ch.id}" style="display:inline-flex;align-items:center;gap:7px">
              ${spriteImg(characterSpriteRel(ch.id), ch.name, "sprite sprite-char-sm")}
              <span>${esc(ch.name)}</span>
            </label>
            <input id="gc-${ch.id}" type="number" min="0" class="input input-num" value="${c2[ch.greedIdx] || 0}" data-counter-input="${ch.greedIdx}" />
          </div>
        `).join("")}
      </div>
    </div>
  ` : "";

  return (groupsHtml + greedHtml) || `
    <div class="empty-state">
      <span>${esc(t("stEmpty"))}</span>
      <button type="button" class="btn btn-sm" data-reset-filter="stat">${esc(t("resetFilters"))}</button>
    </div>
  `;
}

function renderRawCountersTableHtml() {
  const c2 = state.model.chunks.get(2).values;
  const rq = state.rawCounterQuery.trim().toLowerCase();
  const rows = [];
  for (let i = 0; i < c2.length; i++) {
    if (state.rawNonZeroOnly && c2[i] === 0) continue;
    if (rq && !`${i} 0x${(i * 4).toString(16)} ${c2[i]}`.toLowerCase().includes(rq)) continue;
    rows.push(i);
  }
  const btn = $("#toggle-raw-nonzero");
  if (btn) btn.textContent = t("stRawNonZero", { n: rows.length });
  return `
    <table class="data-table">
      <thead><tr><th>${esc(t("stRawColIdx"))}</th><th>${esc(t("stRawColOff"))}</th><th class="num-col">${esc(t("stRawColVal"))}</th><th class="num-col">${esc(t("stRawColHex"))}</th></tr></thead>
      <tbody>
        ${rows.map((i) => `
          <tr>
            <td class="mono tnum">#${i}</td>
            <td class="mono tnum">0x${(i * 4).toString(16).toUpperCase().padStart(3, "0")}</td>
            <td class="num-col"><input type="number" min="0" class="bestiary-input" style="width:110px" value="${c2[i]}" data-counter-input="${i}" aria-label="${esc(t("stRawInputAria", { id: i }))}" /></td>
            <td class="num-col mono" style="color:var(--ink-3)">0x${(c2[i] >>> 0).toString(16).toUpperCase()}</td>
          </tr>
        `).join("") || `<tr><td colspan="4" style="text-align:center;color:var(--ink-3);padding:18px">${esc(t("stRawEmpty"))}</td></tr>`}
      </tbody>
    </table>
  `;
}

function renderStats() {
  const c2 = state.model.chunks.get(2).values;
  let rawHtml = "";
  if (state.showRawCounters) {
    rawHtml = `
      <div class="toolbar">
        <div class="search-wrap">
          ${UI_ICONS.search}
          <input type="search" class="input" id="raw-counter-search" aria-label="${esc(t("stRawSearchAria"))}" placeholder="${esc(t("stRawSearchPh", { max: c2.length - 1 }))}" value="${esc(state.rawCounterQuery)}" />
        </div>
        <button type="button" class="chip ${state.rawNonZeroOnly ? "is-active" : ""}" aria-pressed="${state.rawNonZeroOnly}" id="toggle-raw-nonzero">${esc(t("stRawNonZero", { n: "" }))}</button>
      </div>
      <div class="data-table-wrap" style="max-height:380px" id="raw-counters-table">${renderRawCountersTableHtml()}</div>
    `;
  }

  $("#pane-stats").innerHTML = `
    <div class="view-head">
      <div>
        <h2>${esc(t("stTitle"))}</h2>
        <p>${esc(t("stSub", { n: c2.length }))}</p>
      </div>
      <div class="search-wrap" style="max-width:300px">
        ${UI_ICONS.search}
        <input type="search" class="input" id="stat-search" aria-label="${esc(t("stSearchAria"))}" placeholder="${esc(t("stSearchPh"))}" value="${esc(state.statQuery)}" />
      </div>
    </div>

    <div id="stat-results-area" style="display:grid;gap:16px">${renderStatsGroupsHtml()}</div>

    <div class="panel">
      <div class="panel-head">
        <h3 class="panel-title">${esc(t("stRawTitle", { n: c2.length }))}</h3>
        <button type="button" class="btn btn-sm" id="toggle-raw-counters" aria-expanded="${state.showRawCounters}">${esc(state.showRawCounters ? t("stRawHide") : t("stRawShow"))}</button>
      </div>
      ${rawHtml}
    </div>
  `;
}

// =====================================================================
// VIEW 7: BESTIARY (CHUNK 11 — ALL 499 KNOWN + UNKNOWN ENTITIES)
// =====================================================================
function buildBestiaryRows() {
  const subs = state.model.chunks.get(11).subMaps;
  const rows = [];
  const seenKeys = new Set();

  for (const [id, variant, name, isBoss] of ENTITIES) {
    const key = bestiaryKey(id, variant);
    seenKeys.add(key);
    rows.push({
      key, id, variant, subtype: 0, name, isBoss: !!isBoss, unknown: false,
      enc: subs[1].get(key) || 0,
      kills: subs[2].get(key) || 0,
      hits: subs[3].get(key) || 0,
      deaths: subs[4].get(key) || 0,
    });
  }

  const allUnknownKeys = new Set();
  for (const subId of [1, 2, 3, 4]) {
    for (const key of subs[subId].keys()) {
      if (!seenKeys.has(key)) allUnknownKeys.add(key);
    }
  }
  for (const key of allUnknownKeys) {
    const { id, variant, subtype } = decodeBestiaryKey(key);
    const sig = `${id}.${variant}${subtype ? `.${subtype}` : ""}`;
    rows.push({
      key, id, variant, subtype,
      name: t("bestUnknownName", { sig }),
      isBoss: false, unknown: true,
      enc: subs[1].get(key) || 0,
      kills: subs[2].get(key) || 0,
      hits: subs[3].get(key) || 0,
      deaths: subs[4].get(key) || 0,
    });
  }

  const q = state.bestQuery.trim().toLowerCase();
  let filtered = rows.filter((r) => {
    if (state.bestFilter === "boss" && !r.isBoss) return false;
    if (state.bestFilter === "seen" && r.enc === 0 && r.kills === 0) return false;
    if (state.bestFilter === "unseen" && (r.enc > 0 || r.kills > 0)) return false;
    if (state.bestFilter === "unknown" && !r.unknown) return false;
    if (q) {
      const hay = `${r.name} ${r.id} ${r.id}.${r.variant}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (state.bestSort === "kills") filtered.sort((a, b) => b.kills - a.kills || a.id - b.id);
  else if (state.bestSort === "enc") filtered.sort((a, b) => b.enc - a.enc || a.id - b.id);
  else if (state.bestSort === "deaths") filtered.sort((a, b) => b.deaths - a.deaths || a.id - b.id);
  else if (state.bestSort === "hits") filtered.sort((a, b) => b.hits - a.hits || a.id - b.id);
  else if (state.bestSort === "name") filtered.sort((a, b) => a.name.localeCompare(b.name));
  else filtered.sort((a, b) => a.id - b.id || a.variant - b.variant);

  return { filtered, unknownCount: allUnknownKeys.size };
}

function bestiarySummaryText(filteredLen, unknownCount) {
  let s = t("bestCount", { n: filteredLen });
  if (unknownCount) {
    s += t("bestCustomSuffix", { n: unknownCount, word: unknownCount > 1 ? t("bestEntryWordN") : t("bestEntryWord1") });
  }
  return s;
}

function renderBestiaryTableHtml() {
  const { filtered } = buildBestiaryRows();
  const perPage = 60;
  const totalPages = Math.max(1, Math.ceil(filtered.length / perPage));
  state.bestPage = Math.min(state.bestPage, totalPages);
  const slice = filtered.slice((state.bestPage - 1) * perPage, state.bestPage * perPage);

  return `
    <div class="data-table-wrap">
      <table class="data-table">
        <thead>
          <tr>
            <th>${esc(t("bestColId"))}</th>
            <th>${esc(t("bestColCreature"))}</th>
            <th class="num-col">${esc(t("bestColEnc"))}</th>
            <th class="num-col">${esc(t("bestColKills"))}</th>
            <th class="num-col">${esc(t("bestColHits"))}</th>
            <th class="num-col">${esc(t("bestColDeaths"))}</th>
          </tr>
        </thead>
        <tbody>
          ${slice.map((r) => `
            <tr>
              <td class="mono tnum" style="color:var(--ink-3)">${r.id}.${r.variant}</td>
              <td>
                <span class="bestiary-creature">
                  ${!r.unknown ? spriteImg(entitySpriteRel(r.name), r.name, "sprite sprite-enemy") : ""}
                  <span>
                    <span style="font-weight:700">${esc(r.name)}</span>
                    ${r.isBoss ? `<span class="dlc-tag" data-dlc="Repentance" style="margin-left:6px">${esc(t("bestBossTag"))}</span>` : ""}
                    ${r.unknown ? `<span class="dlc-tag" data-dlc="Repentance+" style="margin-left:6px">${esc(t("bestCustomTag"))}</span>` : ""}
                  </span>
                </span>
              </td>
              <td class="num-col"><input type="number" min="0" class="bestiary-input" value="${r.enc}" data-best-key="${r.key}" data-best-sub="1" aria-label="${esc(t("bestColEnc"))} ${esc(r.name)}" /></td>
              <td class="num-col"><input type="number" min="0" class="bestiary-input" value="${r.kills}" data-best-key="${r.key}" data-best-sub="2" aria-label="${esc(t("bestColKills"))} ${esc(r.name)}" /></td>
              <td class="num-col"><input type="number" min="0" class="bestiary-input" value="${r.hits}" data-best-key="${r.key}" data-best-sub="3" aria-label="${esc(t("bestColHits"))} ${esc(r.name)}" /></td>
              <td class="num-col"><input type="number" min="0" class="bestiary-input" value="${r.deaths}" data-best-key="${r.key}" data-best-sub="4" aria-label="${esc(t("bestColDeaths"))} ${esc(r.name)}" /></td>
            </tr>
          `).join("") || `
            <tr><td colspan="6" style="padding:24px;text-align:center">
              <div style="display:grid;justify-items:center;gap:8px;color:var(--ink-2)">
                <span>${esc(t("bestEmpty"))}</span>
                <button type="button" class="btn btn-sm" data-reset-filter="best">${esc(t("resetFilters"))}</button>
              </div>
            </td></tr>
          `}
        </tbody>
      </table>
    </div>
    ${renderPager("best", state.bestPage, totalPages, filtered.length)}
  `;
}

function patchBestiaryResults() {
  const { filtered, unknownCount } = buildBestiaryRows();
  const cntEl = $("#best-count-label");
  if (cntEl) cntEl.textContent = bestiarySummaryText(filtered.length, unknownCount);
  const area = $("#best-results-area");
  if (area) area.innerHTML = renderBestiaryTableHtml();
}

function renderBestiary() {
  const prevScroll = $("#pane-bestiary .data-table-wrap")?.scrollTop || 0;
  const { filtered, unknownCount } = buildBestiaryRows();

  $("#pane-bestiary").innerHTML = `
    <div class="view-head">
      <div>
        <h2>${esc(t("bestTitle"))}</h2>
        <p class="tnum" id="best-count-label">${esc(bestiarySummaryText(filtered.length, unknownCount))}</p>
      </div>
      <div class="filter-chips">
        <button type="button" class="btn btn-sm btn-primary" data-best-bulk="encounter-all">${esc(t("bestEncounterAll"))}</button>
        <button type="button" class="btn btn-sm" data-best-bulk="clear-deaths">${esc(t("bestClearDeaths"))}</button>
      </div>
    </div>

    <div class="toolbar">
      <div class="search-wrap">
        ${UI_ICONS.search}
        <input type="search" class="input" id="best-search" aria-label="${esc(t("bestSearchAria"))}" placeholder="${esc(t("bestSearchPh"))}" value="${esc(state.bestQuery)}" />
      </div>
      <div class="filter-chips">
        ${[
          ["all", t("bestFilterAll")],
          ["boss", t("bestFilterBoss")],
          ["seen", t("bestFilterSeen")],
          ["unseen", t("bestFilterUnseen")],
          ...(unknownCount ? [["unknown", t("bestFilterUnknown", { n: unknownCount })]] : []),
        ].map(([id, lbl]) => `
          <button type="button" class="chip ${state.bestFilter === id ? "is-active" : ""}" aria-pressed="${state.bestFilter === id}" data-best-filter="${id}">${esc(lbl)}</button>
        `).join("")}
      </div>
      <select class="slot-select" id="best-sort" aria-label="${esc(t("bestSortAria"))}">
        <option value="id" ${state.bestSort === "id" ? "selected" : ""}>${esc(t("bestSortId"))}</option>
        <option value="kills" ${state.bestSort === "kills" ? "selected" : ""}>${esc(t("bestSortKills"))}</option>
        <option value="enc" ${state.bestSort === "enc" ? "selected" : ""}>${esc(t("bestSortEnc"))}</option>
        <option value="deaths" ${state.bestSort === "deaths" ? "selected" : ""}>${esc(t("bestSortDeaths"))}</option>
        <option value="hits" ${state.bestSort === "hits" ? "selected" : ""}>${esc(t("bestSortHits"))}</option>
        <option value="name" ${state.bestSort === "name" ? "selected" : ""}>${esc(t("bestSortName"))}</option>
      </select>
    </div>

    <div id="best-results-area">${renderBestiaryTableHtml()}</div>

    <div class="panel">
      <div class="panel-head"><h3 class="panel-title">${esc(t("bestAddTitle"))}</h3></div>
      <div class="toolbar">
        <div class="filter-chips">
          <input type="number" min="1" max="4095" class="input input-num" id="add-best-id" aria-label="${esc(t("bestAddTypeAria"))}" placeholder="${esc(t("bestAddTypePh"))}" style="width:125px" />
          <input type="number" min="0" max="4095" class="input input-num" id="add-best-var" aria-label="${esc(t("bestAddVarAria"))}" placeholder="${esc(t("bestAddVarPh"))}" value="0" style="width:115px" />
          <input type="number" min="1" class="input input-num" id="add-best-enc" aria-label="${esc(t("bestAddEncAria"))}" placeholder="${esc(t("bestAddEncPh"))}" value="1" style="width:115px" />
          <button type="button" class="btn btn-sm btn-primary" id="btn-add-bestiary">${UI_ICONS.plus} ${esc(t("bestAddBtn"))}</button>
        </div>
      </div>
    </div>
  `;

  const nextWrap = $("#pane-bestiary .data-table-wrap");
  if (nextWrap) nextWrap.scrollTop = prevScroll;
}

// =====================================================================
// VIEW 8: ENDINGS (27), BOSSES (103), 7 SINS (7), LEVEL COUNTERS (14)
// =====================================================================
function renderBossesGridHtml() {
  const c6 = state.model.chunks.get(6).values;
  const bq = state.bossQuery.trim().toLowerCase();
  const filteredBosses = BOSSES.filter(([id, name]) => !bq || `${id} ${name}`.toLowerCase().includes(bq));
  return filteredBosses.map(([id, name]) => {
    const sp = bossSpriteRel(id);
    const on = !!c6[id];
    return `
      <button type="button" class="toggle-row ${on ? "is-on" : ""}" aria-pressed="${on}" data-toggle-byte="6:${id}">
        ${sp ? spriteImg(sp, name, "sprite sprite-enemy") : `<span class="check-box">${UI_ICONS.check}</span>`}
        <span class="row-body">
          <span class="row-title-line"><span class="row-name">${esc(name)}</span><span class="row-id">#${id}</span></span>
        </span>
      </button>
    `;
  }).join("") || `
    <div class="empty-state">
      <span>${esc(t("wdBossEmpty"))}</span>
      <button type="button" class="btn btn-sm" data-reset-filter="boss">${esc(t("resetFilters"))}</button>
    </div>
  `;
}

function renderWorld() {
  const c3 = state.model.chunks.get(3).values;
  const c5 = state.model.chunks.get(5).values;
  const c8 = state.model.chunks.get(8).values;

  $("#pane-world").innerHTML = `
    <div class="view-head">
      <div>
        <h2>${esc(t("wdTitle"))}</h2>
        <p>${esc(t("wdSub"))}</p>
      </div>
      <div class="brush-group" title="${esc(t("piCoherentTip"))}">
        <span style="font-size:12px;font-weight:700;color:var(--ink-2)">${esc(t("piCoherentLabel"))}</span>
        <div class="seg-switch" style="width:auto" role="group" aria-label="${esc(t("ulModeAria"))}">
          <button type="button" class="seg-btn ${state.coherentUnlocks ? "is-active" : ""}" aria-pressed="${state.coherentUnlocks}" data-coherent-mode="1">${esc(t("piCoherentOn"))}</button>
          <button type="button" class="seg-btn ${!state.coherentUnlocks ? "is-active" : ""}" aria-pressed="${!state.coherentUnlocks}" data-coherent-mode="0">${esc(t("piCoherentOff"))}</button>
        </div>
      </div>
    </div>

    <div class="grid-2">
      <div class="panel">
        <div class="panel-head">
          <h3 class="panel-title">${esc(t("wdCutscenesTitle"))}</h3>
          <div class="filter-chips">
            <button type="button" class="btn btn-sm btn-primary" data-cutscenes-all="1">${esc(t("wdUnlockAllEndings"))}</button>
            <button type="button" class="btn btn-sm" data-cutscenes-all="0">${esc(t("wdZeroAllEndings"))}</button>
          </div>
        </div>
        <div style="display:grid;gap:7px;max-height:560px;overflow-y:auto;padding-right:4px">
          ${CUTSCENES.map((name, idx) => {
            const val = c8[idx] || 0;
            const seen = val > 0;
            return `
              <div class="stat-row" style="${seen ? "border-color:var(--ok)" : ""}">
                <div style="display:inline-flex;align-items:center;gap:7px;min-width:0">
                  <button type="button" class="btn btn-sm ${seen ? "" : "btn-gold"}" style="padding:2px 7px;font-size:11px;flex:0 0 auto" data-toggle-cutscene="${idx}" aria-pressed="${seen}" title="${esc(t("wdToggleSeenTitle"))}">
                    ${esc(seen ? t("wdSeen") : t("wdUnseen"))}
                  </button>
                  <label for="cut-${idx}"><span class="mono" style="color:var(--ink-3);margin-right:5px">#${idx}</span>${esc(cutsceneLabel(idx, name))}</label>
                </div>
                <input id="cut-${idx}" type="number" min="0" class="input input-num" value="${val}" data-chunk32="8:${idx}" />
              </div>
            `;
          }).join("")}
        </div>
      </div>

      <div class="panel">
        <div class="panel-head"><h3 class="panel-title">${esc(t("wdFloorsTitle"))}</h3></div>
        <div style="display:grid;gap:7px">
          ${LEVELS.map((name, idx) => `
            <div class="stat-row">
              <label for="lvl-${idx}"><span class="mono" style="color:var(--ink-3);margin-right:6px">#${idx}</span>${esc(levelLabel(idx, name))}</label>
              <input id="lvl-${idx}" type="number" min="0" class="input input-num" value="${c3[idx] || 0}" data-chunk32="3:${idx}" />
            </div>
          `).join("")}
        </div>
      </div>
    </div>

    <div class="panel">
      <div class="panel-head">
        <h3 class="panel-title">${esc(t("wdSinsTitle"))}</h3>
        <div class="filter-chips">
          <button type="button" class="btn btn-sm btn-primary" data-chunk-fill="5" data-val="1">${esc(t("wdCheckAll"))}</button>
          <button type="button" class="btn btn-sm" data-chunk-fill="5" data-val="0">${esc(t("wdUncheckAll"))}</button>
        </div>
      </div>
      <div class="catalog-grid is-compact">
        ${MINIBOSSES.map((name, idx) => `
          <button type="button" class="toggle-row ${c5[idx] ? "is-on" : ""}" aria-pressed="${!!c5[idx]}" data-toggle-byte="5:${idx}">
            ${spriteImg(minibossSpriteRel(name), name, "sprite sprite-enemy")}
            <span class="row-body">
              <span class="row-title-line"><span class="row-name">${esc(name)}</span><span class="row-id">#${idx}</span></span>
            </span>
          </button>
        `).join("")}
      </div>
    </div>

    <div class="panel">
      <div class="panel-head">
        <h3 class="panel-title">${esc(t("wdBossesTitle"))}</h3>
        <div class="filter-chips">
          <div class="search-wrap" style="max-width:240px">
            ${UI_ICONS.search}
            <input type="search" class="input" id="boss-search" aria-label="${esc(t("wdBossSearchAria"))}" placeholder="${esc(t("wdBossSearchPh"))}" value="${esc(state.bossQuery)}" />
          </div>
          <button type="button" class="btn btn-sm btn-primary" data-chunk-fill="6" data-val="1">${esc(t("wdCheckAll"))}</button>
          <button type="button" class="btn btn-sm" data-chunk-fill="6" data-val="0">${esc(t("wdUncheckAll"))}</button>
        </div>
      </div>
      <div class="catalog-grid is-compact" id="boss-results-area">${renderBossesGridHtml()}</div>
    </div>
  `;
}

// =====================================================================
// VIEW 9: EASTER EGGS, SETTINGS, CHUNK 12 & BINARY / CRC INSPECTOR
// =====================================================================
function renderSeedsGridHtml() {
  const c10 = state.model.chunks.get(10).values;
  const q = state.seedQuery.trim().toLowerCase();
  const filteredSeeds = SPECIAL_SEEDS.filter(([id, code, title, desc, safe, valid]) => {
    if (id >= c10.length) return false;
    if (state.seedFilter === "valid" && !valid) return false;
    if (state.seedFilter === "unlocked" && !c10[id]) return false;
    if (state.seedFilter === "safe" && (!valid || !safe)) return false;
    if (q && !`${id} ${code} ${title} ${desc}`.toLowerCase().includes(q)) return false;
    return true;
  });

  return filteredSeeds.map(([id, code, title, desc, safe]) => {
    const on = !!c10[id];
    return `
      <button type="button" class="toggle-row ${on ? "is-on" : ""}" aria-pressed="${on}" data-toggle-byte="10:${id}">
        <span class="check-box">${UI_ICONS.check}</span>
        <span class="row-body">
          <span class="row-title-line">
            <span class="row-name mono">${esc(code)}</span>
            <span class="row-id">#${id}</span>
          </span>
          <span class="row-desc"><strong>${esc(title)}</strong>${desc ? ` — ${esc(desc)}` : ""}</span>
          <span class="row-meta">
            <span class="dlc-tag" data-dlc="${safe ? "Afterbirth" : "Repentance"}">${esc(safe ? t("binSeedTagSafe") : t("binSeedTagBlocks"))}</span>
          </span>
        </span>
      </button>
    `;
  }).join("") || `
    <div class="empty-state">
      <span>${esc(t("binSeedEmpty"))}</span>
      <button type="button" class="btn btn-sm" data-reset-filter="seed">${esc(t("resetFilters"))}</button>
    </div>
  `;
}

function renderBinary() {
  const m = state.model;
  const c9 = m.chunks.get(9).values;
  const c12 = m.chunks.get(12)?.values || null;

  const trailingU32 = m.trailingBytes.length === 4
    ? new DataView(m.trailingBytes.buffer, m.trailingBytes.byteOffset, 4).getUint32(0, true)
    : null;

  $("#pane-binary").innerHTML = `
    <div class="view-head">
      <div>
        <h2>${esc(t("binTitle"))}</h2>
        <p>${esc(t("binSub"))}</p>
      </div>
    </div>

    <div class="panel">
      <div class="panel-head">
        <h3 class="panel-title">${spriteImg(itemSpriteRel(258), "", "sprite sprite-char-sm", true)} ${esc(t("binSeedsTitle"))}</h3>
        <div class="filter-chips">
          <button type="button" class="btn btn-sm btn-primary" data-seeds-bulk="1">${esc(t("binSeedsUnlock"))}</button>
          <button type="button" class="btn btn-sm" data-seeds-bulk="0">${esc(t("binSeedsLock"))}</button>
        </div>
      </div>

      <div class="toolbar">
        <div class="search-wrap">
          ${UI_ICONS.search}
          <input type="search" class="input" id="seed-search" aria-label="${esc(t("binSeedSearchAria"))}" placeholder="${esc(t("binSeedSearchPh"))}" value="${esc(state.seedQuery)}" />
        </div>
        <div class="filter-chips">
          ${[
            ["valid", t("binSeedValid")],
            ["unlocked", t("binSeedUnlocked")],
            ["safe", t("binSeedSafe")],
            ["all", t("binSeedAll")],
          ].map(([id, lbl]) => `
            <button type="button" class="chip ${state.seedFilter === id ? "is-active" : ""}" aria-pressed="${state.seedFilter === id}" data-seed-filter="${id}">${esc(lbl)}</button>
          `).join("")}
        </div>
      </div>

      <div class="catalog-grid" id="seed-results-area">${renderSeedsGridHtml()}</div>
    </div>

    <div class="grid-2">
      <div class="panel">
        <div class="panel-head"><h3 class="panel-title">${esc(t("binSettingsTitle"))}</h3></div>
        <div style="display:grid;gap:8px">
          ${[...c9].map((v, idx) => `
            <div class="stat-row">
              <label for="set9-${idx}">GameSetting #${idx} (uint32)</label>
              <input id="set9-${idx}" type="number" min="0" class="input input-num" value="${v}" data-chunk32="9:${idx}" />
            </div>
          `).join("")}
          <div class="stat-row">
            <label for="hdr-res">${esc(t("binHeaderReserved"))}</label>
            <input id="hdr-res" type="number" min="0" class="input input-num" value="${m.headerReserved}" data-header-reserved="1" />
          </div>
          ${trailingU32 !== null ? `
            <div class="stat-row">
              <label for="trail-u32">${esc(t("binTrailingFooter"))}</label>
              <input id="trail-u32" type="number" min="0" class="input input-num" value="${trailingU32}" data-trailing-u32="1" />
            </div>
          ` : ""}
        </div>
      </div>

      ${c12 ? `
        <div class="panel">
          <div class="panel-head">
            <h3 class="panel-title">${esc(t("binChunk12Title"))}</h3>
            <div class="filter-chips">
              <button type="button" class="btn btn-sm btn-online" data-chunk-fill="12" data-val="1">${esc(t("binSetAll1"))}</button>
              <button type="button" class="btn btn-sm" data-chunk-fill="12" data-val="0">${esc(t("binSetAll0"))}</button>
            </div>
          </div>
          <div class="flag-grid-37">
            ${[...c12].map((v, idx) => {
              const sname = stageIdLabel(STAGE_IDS[idx] || `#${idx}`);
              return `
                <button type="button" class="flag-cell ${v ? "is-on" : ""}" aria-pressed="${!!v}" data-toggle-byte="12:${idx}" title="#${idx} — ${esc(sname)}">
                  <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(sname)}</span><span>${v}</span>
                </button>
              `;
            }).join("")}
          </div>
        </div>
      ` : `
        <div class="panel">
          <h3 class="panel-title">${esc(t("binChunk12MissingTitle"))}</h3>
          <p style="font-size:13.5px;color:var(--ink-2)">${esc(t("binChunk12MissingDesc"))}</p>
          <div><button type="button" class="btn btn-sm btn-online" data-action="convert">${esc(t("binConvertToRepPlus"))}</button></div>
        </div>
      `}
    </div>

    <div class="panel">
      <div class="panel-head">
        <h3 class="panel-title">${UI_ICONS.binary} ${esc(t("binMapTitle"))}</h3>
        <div class="filter-chips">
          <button type="button" class="btn btn-sm" data-action="json-export">${esc(t("binExportJson"))}</button>
          <button type="button" class="btn btn-sm" data-action="revert-original" data-needs-confirm="${esc(t("binRevertAll"))}">${esc(t("binRevertAll"))}</button>
        </div>
      </div>

      <div class="stat-group-grid">
        <div class="stat-row"><span>${esc(t("binMagic"))}</span><code class="mono">${esc(m.magic.trim())}</code></div>
        <div class="stat-row"><span>${esc(t("binTotalSize"))}</span><code class="mono tnum">${state.serialized.bytes.length} ${esc(t("binBytesUnit"))}</code></div>
        <div class="stat-row"><span>${esc(t("binSourceCrc"))}</span><code class="mono tnum">${hex32(m.storedChecksum)}</code></div>
        <div class="stat-row"><span>${esc(t("binCalcCrc"))}</span><code class="mono tnum" style="color:var(--ok-ink)">${hex32(state.serialized.checksum)}</code></div>
      </div>

      <div class="data-table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>${esc(t("binColChunk"))}</th>
              <th>${esc(t("binColDesc"))}</th>
              <th class="num-col">${esc(t("binColOffset"))}</th>
              <th class="num-col">${esc(t("binColHdr"))}</th>
              <th class="num-col">${esc(t("binColEntries"))}</th>
              <th class="num-col">${esc(t("binColReal"))}</th>
            </tr>
          </thead>
          <tbody>
            ${state.serialized.chunkMeta.map((cm) => `
              <tr>
                <td class="mono tnum">#${cm.type}</td>
                <td>${esc(chunkLabel(cm.type))}</td>
                <td class="num-col mono">0x${cm.offset.toString(16).toUpperCase().padStart(4, "0")}</td>
                <td class="num-col mono">${cm.headerSize}</td>
                <td class="num-col mono">${cm.count}</td>
                <td class="num-col mono">${cm.byteLength}</td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderPager(prefix, page, totalPages, totalItems) {
  if (totalPages <= 1) return "";
  return `
    <div class="pager tnum">
      <span>${esc(t("pagerInfo", { page, total: totalPages, items: totalItems }))}</span>
      <div class="filter-chips">
        <button type="button" class="btn btn-sm" data-page-prev="${prefix}" ${page <= 1 ? "disabled" : ""}>${esc(t("pagerPrev"))}</button>
        <button type="button" class="btn btn-sm" data-page-next="${prefix}" ${page >= totalPages ? "disabled" : ""}>${esc(t("pagerNext"))}</button>
      </div>
    </div>
  `;
}

// =====================================================================
// STATIC INITIALIZATION & EVENT DELEGATION
// =====================================================================
function initStaticChrome() {
  $("#drop-veil-icon").innerHTML = UI_ICONS.upload;

  // Mini Post-It decoration on landing (real in-game Hard mark sprites)
  const miniMarkIds = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  $("#landing-mini-postit").innerHTML = miniMarkIds.map((id) => spriteImg(markSpriteRel(id, "hard"), MARKS[id].name, "sprite sprite-mark-mini", true)).join("");
  installSpriteFallback();

  // Apply initial language (auto-detected from browser or saved preference)
  applyStaticTranslations();

  // Theme toggle (Notebook Paper <-> Dark Basement)
  $("#theme-toggle").addEventListener("click", () => {
    const isBasement = document.documentElement.dataset.theme === "basement";
    const next = isBasement ? "paper" : "basement";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("isaac-theme", next); } catch {}
    updateThemeButton();
  });

  // Dropzone & file inputs
  const dz = $("#dropzone");
  const landingInput = $("#file-input-landing");
  const globalInput = $("#file-input-global");

  dz.addEventListener("click", (e) => { if (e.target !== landingInput) landingInput.click(); });
  dz.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); landingInput.click(); }
  });
  ["dragenter", "dragover"].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add("is-over"); }));
  ["dragleave", "drop"].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.remove("is-over"); }));
  dz.addEventListener("drop", (e) => { if (e.dataTransfer.files[0]) handleIncomingFile(e.dataTransfer.files[0]); });

  // Full-window drag & drop veil once inside the editor
  let dragDepth = 0;
  const veil = $("#drop-veil");
  const showVeil = () => { if (state.model) veil.classList.add("is-show"); };
  const hideVeil = () => { dragDepth = 0; veil.classList.remove("is-show"); };

  window.addEventListener("dragenter", (e) => {
    if (!e.dataTransfer?.types?.includes("Files")) return;
    e.preventDefault();
    dragDepth++;
    showVeil();
  });
  window.addEventListener("dragover", (e) => {
    if (e.dataTransfer?.types?.includes("Files")) e.preventDefault();
  });
  window.addEventListener("dragleave", () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) veil.classList.remove("is-show");
  });
  window.addEventListener("drop", (e) => {
    hideVeil();
    if (e.target.closest("#dropzone")) return;
    e.preventDefault();
    if (e.dataTransfer.files[0]) handleIncomingFile(e.dataTransfer.files[0]);
  });

  // Unsaved-changes guard when leaving the page
  window.addEventListener("beforeunload", (e) => {
    if (state.model && state.dirtySinceExport && countByteDiffs(state.model.originalBytes, state.serialized.bytes) > 0) {
      e.preventDefault();
      e.returnValue = "";
    }
  });

  landingInput.addEventListener("change", () => {
    if (landingInput.files[0]) handleIncomingFile(landingInput.files[0]);
    landingInput.value = "";
  });
  globalInput.addEventListener("change", () => {
    if (globalInput.files[0]) handleIncomingFile(globalInput.files[0]);
    globalInput.value = "";
  });

  $("#btn-open-another").addEventListener("click", () => globalInput.click());
  $("#btn-quick-search").addEventListener("click", openQuickSearch);
  $("#top-diffs").addEventListener("click", openDiffDialog);
  $("#btn-undo").addEventListener("click", undo);
  $("#btn-redo").addEventListener("click", redo);
  $("#btn-export").addEventListener("click", exportCurrentSave);

  // Close dialogs on backdrop click
  for (const dlgId of ["#diff-dialog", "#qs-dialog"]) {
    const dlg = $(dlgId);
    dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
  }

  // Landing starter buttons
  $("#btn-start-deadgod").addEventListener("click", () => {
    const model = createFreshSave("rep+", 1);
    applyDeadGodPreset(model, { includeOnline: true });
    loadModel(model, t("toastDeadGodGen"));
  });
  $("#btn-start-fresh-repplus").addEventListener("click", () => {
    loadModel(createFreshSave("rep+", 1), t("toastFreshRepPlus"));
  });
  $("#btn-start-fresh-rep").addEventListener("click", () => {
    loadModel(createFreshSave("rep", 1), t("toastFreshRep"));
  });

  // Rail Quick Presets
  $("#preset-deadgod").addEventListener("click", () => {
    commit((m) => applyDeadGodPreset(m, { includeOnline: m.isRepPlus }), t("toastDeadGodApplied"));
  });
  $("#preset-chars").addEventListener("click", () => {
    commit((m) => applyAllCharactersPreset(m), t("toastAllChars"));
  });
  $("#preset-machines").addEventListener("click", () => {
    commit((m) => applyMaxMachinesPreset(m, state.coherentUnlocks), t("toastMachines999"));
  });
  $("#preset-convert").addEventListener("click", () => {
    if (!state.model) return;
    const target = state.model.isRepPlus ? "rep" : "rep+";
    state.undoStack.push(cloneSave(state.model));
    state.redoStack = [];
    state.model = convertSaveVersion(state.model, target);
    recomputeSerialized();
    updateChrome();
    renderActiveView();
    showToast(t("toastConverted", { ver: target === "rep+" ? "Repentance+ (10R)" : "Repentance (09R)" }));
  });
  $("#preset-json-export").addEventListener("click", () => {
    if (!state.model) return;
    const json = exportSaveSnapshot(state.model);
    downloadBlob(new Blob([json], { type: "application/json" }), `${state.model.filename.replace(/\.dat$/i, "")}.json`);
    showToast(t("toastJsonExported"));
  });

  // Keyboard shortcuts
  window.addEventListener("keydown", (e) => {
    if (!state.model) return;
    const mod = e.metaKey || e.ctrlKey;
    const inField = e.target.matches("input, textarea, select");
    if ((mod && e.key.toLowerCase() === "k") || (!mod && e.key === "/" && !inField && !$("#qs-dialog").open)) {
      e.preventDefault();
      openQuickSearch();
      return;
    }
    if (mod && e.key.toLowerCase() === "z" && !e.shiftKey && !inField) {
      e.preventDefault(); undo();
    } else if (mod && ((e.key.toLowerCase() === "z" && e.shiftKey) || e.key.toLowerCase() === "y") && !inField) {
      e.preventDefault(); redo();
    } else if (mod && e.key.toLowerCase() === "s") {
      e.preventDefault(); exportCurrentSave();
    }
  });
}

// =====================================================================
// DIFF SUMMARY DIALOG ("WHAT CHANGED?")
// =====================================================================
function openDiffDialog() {
  if (!state.model || !state.originalModel) return;
  const dlg = $("#diff-dialog");
  const d = computeHumanDiff(state.originalModel, state.model);
  const rows = [];

  if (d.versionChanged) {
    rows.push({
      title: t("diffVersion"),
      badge: state.model.isRepPlus ? "Repentance+" : "Repentance",
      detail: "",
    });
  }
  if (d.marksChanged.length) {
    const preview = d.marksChanged.slice(0, 6).map((x) => {
      const ch = CHARACTERS[x.charId]?.name || "";
      const mk = MARKS[x.markId]?.short || "";
      return `${ch} → ${mk} (${markStatusLabel(decodeMark(x.after), x.markId)})`;
    });
    if (d.marksChanged.length > 6) preview.push(t("diffMore", { n: d.marksChanged.length - 6 }));
    rows.push({ title: t("diffMarks"), badge: t("diffChangedN", { n: d.marksChanged.length }), detail: preview.join(" · ") });
  }
  if (d.secretsAdded.length || d.secretsRemoved.length) {
    const parts = [];
    if (d.secretsAdded.length) parts.push(`+${d.secretsAdded.length}`);
    if (d.secretsRemoved.length) parts.push(`-${d.secretsRemoved.length}`);
    const names = d.secretsAdded.slice(0, 6).map((id) => ACHIEVEMENTS[id - 1]?.[1] || `#${id}`);
    if (d.secretsAdded.length > 6) names.push(t("diffMore", { n: d.secretsAdded.length - 6 }));
    rows.push({ title: t("diffSecrets"), badge: parts.join(" / "), detail: names.join(", ") });
  }
  if (d.donationBefore !== d.donationAfter) {
    rows.push({ title: t("ovShopMachine"), badge: `${d.donationBefore} → ${d.donationAfter}`, detail: "" });
  }
  if (d.greedBefore !== d.greedAfter) {
    rows.push({ title: t("ovGreedMachine"), badge: `${d.greedBefore} → ${d.greedAfter}`, detail: "" });
  }
  if (d.challengesAdded.length || d.challengesRemoved.length) {
    const parts = [];
    if (d.challengesAdded.length) parts.push(`+${d.challengesAdded.length}`);
    if (d.challengesRemoved.length) parts.push(`-${d.challengesRemoved.length}`);
    const names = d.challengesAdded.slice(0, 5).map((id) => CHALLENGES[id - 1]?.[1] || `#${id}`);
    if (d.challengesAdded.length > 5) names.push(t("diffMore", { n: d.challengesAdded.length - 5 }));
    rows.push({ title: t("diffChallenges"), badge: parts.join(" / "), detail: names.join(", ") });
  }
  if (d.itemsAdded || d.itemsRemoved) {
    const parts = [];
    if (d.itemsAdded) parts.push(`+${d.itemsAdded}`);
    if (d.itemsRemoved) parts.push(`-${d.itemsRemoved}`);
    rows.push({ title: t("diffItems"), badge: parts.join(" / "), detail: "" });
  }
  if (d.endingsAdded.length || d.endingsRemoved.length) {
    const parts = [];
    if (d.endingsAdded.length) parts.push(`+${d.endingsAdded.length}`);
    if (d.endingsRemoved.length) parts.push(`-${d.endingsRemoved.length}`);
    const names = d.endingsAdded.slice(0, 5).map((idx) => cutsceneLabel(idx, CUTSCENES[idx] || `#${idx}`));
    if (d.endingsAdded.length > 5) names.push(t("diffMore", { n: d.endingsAdded.length - 5 }));
    rows.push({ title: t("diffEndings"), badge: parts.join(" / "), detail: names.join(" · ") });
  }
  if (d.bossesChanged) rows.push({ title: t("diffBosses"), badge: t("diffChangedN", { n: d.bossesChanged }), detail: "" });
  if (d.bestiaryChanged) rows.push({ title: t("diffBestiary"), badge: t("diffChangedN", { n: d.bestiaryChanged }), detail: "" });
  if (d.seedsChanged) rows.push({ title: t("diffSeeds"), badge: t("diffChangedN", { n: d.seedsChanged }), detail: "" });
  if (d.stagesChanged) rows.push({ title: t("diffStages"), badge: t("diffChangedN", { n: d.stagesChanged }), detail: "" });
  if (d.otherCountersChanged) rows.push({ title: t("diffOtherCounters"), badge: t("diffChangedN", { n: d.otherCountersChanged }), detail: "" });

  dlg.innerHTML = `
    <div class="dialog-head">
      <h3 id="diff-dialog-title">${esc(t("diffTitle"))}</h3>
      <button type="button" class="btn btn-sm" data-close-dialog="diff-dialog">${esc(t("diffClose"))}</button>
    </div>
    <div class="dialog-body">
      ${rows.length ? rows.map((r) => `
        <div class="diff-item">
          <div class="diff-item-top">
            <span>${esc(r.title)}</span>
            <span class="stamp-tag is-gold tnum">${esc(r.badge)}</span>
          </div>
          ${r.detail ? `<div class="diff-item-detail">${esc(r.detail)}</div>` : ""}
        </div>
      `).join("") : `<p style="color:var(--ink-2)">${esc(t("diffEmpty"))}</p>`}
    </div>
    <div class="dialog-foot">
      <button type="button" class="btn btn-sm" data-action="revert-original" data-needs-confirm="${esc(t("binRevertAll"))}">${esc(t("binRevertAll"))}</button>
      <button type="button" class="btn btn-sm btn-primary" data-dialog-export="1">${UI_ICONS.download} ${esc(t("exportBtn"))}</button>
    </div>
  `;
  if (!dlg.open) dlg.showModal();
}

// =====================================================================
// GLOBAL QUICK JUMP PALETTE (Cmd/Ctrl+K or /)
// =====================================================================
function searchQuickEntries(query) {
  const m = state.model;
  if (!m) return [];
  const q = query.trim().toLowerCase();
  const c1 = m.chunks.get(1).values;
  const c4 = m.chunks.get(4).values;
  const c6 = m.chunks.get(6).values;
  const c7 = m.chunks.get(7).values;
  const c8 = m.chunks.get(8).values;
  const maxAch = m.isRepPlus ? Math.min(641, c1.length - 1) : Math.min(637, c1.length - 1);

  const results = [];
  const pushScored = (entry, hay, name) => {
    if (!q) { results.push({ ...entry, score: 1 }); return; }
    const lName = name.toLowerCase();
    if (lName === q) results.push({ ...entry, score: 100 });
    else if (lName.startsWith(q)) results.push({ ...entry, score: 80 });
    else if (lName.includes(q)) results.push({ ...entry, score: 60 });
    else if (hay.toLowerCase().includes(q)) results.push({ ...entry, score: 30 });
  };

  for (const ch of CHARACTERS) {
    pushScored({
      kind: "char", id: ch.id, name: ch.name, sub: ch.title || "", cat: t("qsCatChar"),
      sprite: characterSpriteRel(ch.id), on: ch.unlockAch === null || !!c1[ch.unlockAch],
    }, `${ch.name} ${ch.title || ""}`, ch.name);
  }
  for (const u of CHAR_UPGRADES) {
    const ut = upgradeText(u);
    const cname = CHARACTERS[u.charId].name;
    pushScored({
      kind: "upgrade", id: u.id, name: `${cname} → ${ut.title}`, sub: ut.desc, cat: t("qsCatUpgrade"),
      sprite: achievementSpriteRel(u.achId), on: !!c1[u.achId],
    }, `${cname} ${ut.title} ${ut.desc}`, ut.title);
  }
  for (const rt of ROUTE_UNLOCKS) {
    if (rt.repPlusOnly && !m.isRepPlus) continue;
    const rtxt = routeText(rt);
    pushScored({
      kind: "route", id: rt.id, name: rtxt.title, sub: rtxt.desc, cat: t("qsCatRoute"),
      sprite: achievementSpriteRel(rt.achId), on: !!c1[rt.achId],
    }, `${rtxt.title} ${rtxt.desc}`, rtxt.title);
  }
  if (q) {
    for (const [id, name, reward] of CHALLENGES) {
      pushScored({
        kind: "challenge", id, name: `#${id} ${name}`, sub: reward, cat: t("qsCatChallenge"),
        sprite: challengeSpriteRel(id), on: !!c7[id],
      }, `${id} ${name} ${reward}`, name);
    }
    for (let i = 1; i < CUTSCENES.length; i++) {
      const lbl = cutsceneLabel(i, CUTSCENES[i]);
      pushScored({
        kind: "ending", id: i, name: lbl, sub: `#${i}`, cat: t("qsCatEnding"),
        sprite: itemSpriteRel(327), on: (c8[i] || 0) > 0,
      }, `${i} ${lbl} ${CUTSCENES[i]}`, lbl);
    }
    for (const [id, name] of BOSSES) {
      pushScored({
        kind: "boss", id, name, sub: `#${id}`, cat: t("qsCatBoss"),
        sprite: bossSpriteRel(id), on: !!c6[id],
      }, `${id} ${name}`, name);
    }
    for (const [id, name, ig, ul] of ACHIEVEMENTS) {
      if (id > maxAch) continue;
      pushScored({
        kind: "secret", id, name, sub: `#${id} · ${ul || ig}`, cat: t("qsCatSecret"),
        sprite: achievementSpriteRel(id), on: !!c1[id],
      }, `#${id} ${id} ${name} ${ul} ${ig}`, name);
    }
    for (const [id, name, desc] of ITEMS) {
      pushScored({
        kind: "item", id, name, sub: `#${id}${desc ? ` · ${desc}` : ""}`, cat: t("qsCatItem"),
        sprite: itemSpriteRel(id), on: !!c4[id],
      }, `#${id} ${id} ${name} ${desc}`, name);
    }
  }

  results.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  return results.slice(0, 28);
}

let qsCurrentList = [];

function renderQuickSearchResults() {
  qsCurrentList = searchQuickEntries(state.qsQuery);
  if (state.qsIdx >= qsCurrentList.length) state.qsIdx = 0;
  const wrap = $("#qs-results");
  if (!wrap) return;
  wrap.innerHTML = qsCurrentList.map((r, i) => `
    <button type="button" class="qs-row ${i === state.qsIdx ? "is-active" : ""}" data-qs-pick="${i}">
      <span class="qs-row-l">
        ${r.sprite ? spriteImg(r.sprite, "", "sprite", true) : ""}
        <span style="display:grid;min-width:0">
          <span class="qs-name">${esc(r.name)}</span>
          ${r.sub ? `<span class="qs-sub" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(r.sub)}</span>` : ""}
        </span>
      </span>
      <span class="filter-chips" style="flex:0 0 auto">
        <span class="stamp-tag ${r.on ? "is-ok" : ""}">${esc(r.cat)}</span>
      </span>
    </button>
  `).join("") || `<div style="padding:20px;text-align:center;color:var(--ink-3)">${esc(t("qsEmpty"))}</div>`;
}

function executeQuickJump(entry) {
  if (!entry) return;
  $("#qs-dialog").close();
  if (entry.kind === "char") {
    state.selectedChar = entry.id;
    state.charFilter = CHARACTERS[entry.id].tainted ? "tainted" : "regular";
    state.postitMode = "sheet";
    switchView("postit");
  } else if (entry.kind === "upgrade" || entry.kind === "route") {
    switchView("unlocks");
  } else if (entry.kind === "secret") {
    state.achQuery = String(entry.id);
    state.achStatus = "all";
    state.achDlc = "all";
    state.achPage = 1;
    switchView("achievements");
  } else if (entry.kind === "item") {
    state.itemQuery = entry.name;
    state.itemStatus = "all";
    state.itemDlc = "all";
    state.itemPage = 1;
    switchView("items");
  } else if (entry.kind === "challenge") {
    state.chQuery = String(entry.id);
    state.chStatus = "all";
    switchView("challenges");
  } else if (entry.kind === "boss") {
    state.bossQuery = entry.name;
    switchView("world");
  } else if (entry.kind === "ending") {
    state.bossQuery = "";
    switchView("world");
  }
}

function openQuickSearch() {
  if (!state.model) return;
  state.qsQuery = "";
  state.qsIdx = 0;
  const dlg = $("#qs-dialog");
  dlg.innerHTML = `
    <div class="qs-input-bar">
      ${UI_ICONS.search}
      <input type="search" class="qs-input" id="qs-input" placeholder="${esc(t("qsPlaceholder"))}" autocomplete="off" />
      <button type="button" class="btn btn-sm" data-close-dialog="qs-dialog">Esc</button>
    </div>
    <div class="qs-results" id="qs-results"></div>
    <div class="qs-foot">${esc(t("qsHint"))}</div>
  `;
  renderQuickSearchResults();
  if (!dlg.open) dlg.showModal();
  const inp = $("#qs-input");
  inp.focus();
  inp.addEventListener("input", () => {
    state.qsQuery = inp.value;
    state.qsIdx = 0;
    renderQuickSearchResults();
  });
  inp.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (qsCurrentList.length) { state.qsIdx = (state.qsIdx + 1) % qsCurrentList.length; renderQuickSearchResults(); }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (qsCurrentList.length) { state.qsIdx = (state.qsIdx - 1 + qsCurrentList.length) % qsCurrentList.length; renderQuickSearchResults(); }
    } else if (e.key === "Enter") {
      e.preventDefault();
      executeQuickJump(qsCurrentList[state.qsIdx]);
    }
  });
}

// ---------- Delegated Click & Input Handlers ----------
document.addEventListener("click", (e) => {
  const btn = e.target.closest("button");
  if (!btn) return;

  // Language switcher (EN | FR)
  if (btn.dataset.setLang) {
    if (btn.dataset.setLang !== getLang()) {
      setLang(btn.dataset.setLang);
      applyStaticTranslations();
    }
    return;
  }

  // Two-step inline confirmation for destructive actions
  if (btn.dataset.needsConfirm && btn.dataset.confirmArmed !== "1") {
    btn.dataset.confirmArmed = "1";
    const orig = btn.dataset.needsConfirm;
    btn.classList.add("btn-confirm");
    btn.textContent = t("confirmAgain");
    clearTimeout(btn._confirmTimer);
    btn._confirmTimer = setTimeout(() => {
      if (!btn.isConnected) return;
      delete btn.dataset.confirmArmed;
      btn.classList.remove("btn-confirm");
      btn.textContent = orig;
    }, 3000);
    return;
  }
  if (btn.dataset.confirmArmed === "1") {
    delete btn.dataset.confirmArmed;
    btn.classList.remove("btn-confirm");
    clearTimeout(btn._confirmTimer);
  }

  // Empty-state filter resets
  if (btn.dataset.resetFilter) {
    const k = btn.dataset.resetFilter;
    if (k === "ach") { state.achQuery = ""; state.achStatus = "all"; state.achDlc = "all"; state.achPage = 1; renderAchievements(); }
    else if (k === "item") { state.itemQuery = ""; state.itemStatus = "all"; state.itemDlc = "all"; state.itemPage = 1; renderItems(); }
    else if (k === "ch") { state.chQuery = ""; state.chStatus = "all"; renderChallenges(); }
    else if (k === "stat") { state.statQuery = ""; renderStats(); }
    else if (k === "best") { state.bestQuery = ""; state.bestFilter = "all"; state.bestPage = 1; renderBestiary(); }
    else if (k === "boss") { state.bossQuery = ""; renderWorld(); }
    else if (k === "seed") { state.seedQuery = ""; state.seedFilter = "valid"; renderBinary(); }
    return;
  }

  if (btn.dataset.copyPath) {
    copyText(btn.dataset.copyPath);
    return;
  }

  if (btn.dataset.closeDialog) {
    const dlg = $(`#${btn.dataset.closeDialog}`);
    if (dlg) dlg.close();
    return;
  }
  if (btn.dataset.dialogExport) {
    $("#diff-dialog").close();
    exportCurrentSave();
    return;
  }
  if (btn.dataset.qsPick !== undefined) {
    executeQuickJump(qsCurrentList[Number(btn.dataset.qsPick)]);
    return;
  }
  if (btn.dataset.jumpMissing) {
    const k = btn.dataset.jumpMissing;
    if (k === "secrets") { state.achStatus = "locked"; state.achQuery = ""; state.achDlc = "all"; state.achPage = 1; switchView("achievements"); }
    else if (k === "items") {
      const cnts = getItemCounts(state.model);
      state.itemStatus = cnts.unseen > 0 ? "unseen" : "locked";
      state.itemQuery = ""; state.itemDlc = "all"; state.itemPage = 1;
      switchView("items");
    }
    else if (k === "challenges") { state.chStatus = "todo"; state.chQuery = ""; switchView("challenges"); }
    else if (k === "endings") { switchView("world"); }
    return;
  }
  if (btn.dataset.jumpSecret) {
    state.achQuery = String(btn.dataset.jumpSecret);
    state.achStatus = "all";
    state.achDlc = "all";
    state.achPage = 1;
    switchView("achievements");
    return;
  }

  if (btn.dataset.nav) { switchView(btn.dataset.nav); return; }
  if (btn.dataset.jump) { switchView(btn.dataset.jump); return; }

  if (!state.model) return;

  // Overview presets & quick counter sets (syncs Donation / Greed Machine milestones in Coherent Mode!)
  if (btn.dataset.setCounter !== undefined) {
    const idx = Number(btn.dataset.setCounter);
    const val = Number(btn.dataset.setVal);
    let msRes = null;
    commit((m) => {
      if (idx === 20 || idx === 115) msRes = syncMachineMilestones(m, idx, val, state.coherentUnlocks);
      else m.chunks.get(2).values[idx] = val >>> 0;
    });
    if (msRes && msRes.unlockedAchs.length) {
      showToast(t("toastMachineSync", {
        machine: idx === 115 ? t("ovGreedMachine") : t("ovShopMachine"),
        coins: val,
        n: msRes.unlockedAchs.length,
      }));
    } else {
      showToast(t("toastCounterSet", { v: val }));
    }
    return;
  }

  if (btn.dataset.preset) {
    const p = btn.dataset.preset;
    if (p === "deadgod-full") commit((m) => applyDeadGodPreset(m, { includeOnline: true }), t("toastDeadGodFull"));
    else if (p === "deadgod-solo") commit((m) => applyDeadGodPreset(m, { includeOnline: false }), t("toastDeadGodSolo"));
    else if (p === "deadgod-keepstats") commit((m) => applyDeadGodPreset(m, { includeOnline: m.isRepPlus, keepStats: true }), t("toastKeepStats"));
    else if (p === "all-chars") commit((m) => applyAllCharactersPreset(m), t("toastAllChars"));
    else if (p === "all-challenges") commit((m) => {
      for (let i = 1; i <= 45; i++) applyChallengeWithCoherence(m, i, true, state.coherentUnlocks);
    }, t("toastAllChallenges"));
    else if (p === "online-unlock") commit((m) => {
      const c1 = m.chunks.get(1).values;
      for (let i = 638; i <= 641 && i < c1.length; i++) c1[i] = 1;
      const c2 = m.chunks.get(2).values;
      for (let s = 500; s <= 520 && s < c2.length; s++) if (c2[s] < 1) c2[s] = 1;
    }, t("toastOnlineUnlock"));
    else if (p === "reset-fresh") {
      state.undoStack.push(cloneSave(state.model));
      state.redoStack = [];
      const fresh = createFreshSave(state.model.isRepPlus ? "rep+" : "rep");
      fresh.originalBytes = state.model.originalBytes;
      state.model = fresh;
      state.dirtySinceExport = true;
      recomputeSerialized();
      updateChrome();
      renderActiveView();
      showToast(t("toastWiped"));
    }
    return;
  }

  // Special Unlocks
  if (btn.dataset.coherentMode !== undefined) {
    state.coherentUnlocks = btn.dataset.coherentMode === "1";
    renderActiveView();
    return;
  }
  if (btn.dataset.unlockCharTab) { state.unlockCharTab = btn.dataset.unlockCharTab; renderUnlocks(); return; }
  if (btn.dataset.toggleUpgrade) {
    const def = CHAR_UPGRADES.find((u) => u.id === btn.dataset.toggleUpgrade);
    if (!def) return;
    const ut = upgradeText(def);
    const nextOn = !state.model.chunks.get(1).values[def.achId];
    commit(
      (m) => applySpecialUnlock(m, def, nextOn, state.coherentUnlocks),
      t("toastUpgradeToggle", {
        char: CHARACTERS[def.charId].name,
        item: ut.title,
        state: nextOn ? t("toastUnlocked") : t("toastLocked"),
        extra: nextOn && state.coherentUnlocks ? t("toastPlusPrereqs") : "",
      })
    );
    return;
  }
  if (btn.dataset.allUpgrades !== undefined) {
    const on = btn.dataset.allUpgrades === "1";
    commit(
      (m) => { for (const u of CHAR_UPGRADES) applySpecialUnlock(m, u, on, state.coherentUnlocks); },
      on ? t("toastAllUpgradesOn") : t("toastAllUpgradesOff")
    );
    return;
  }
  if (btn.dataset.smartChar !== undefined) {
    const cid = Number(btn.dataset.smartChar);
    const ch = CHARACTERS[cid];
    const nextOn = !state.model.chunks.get(1).values[ch.unlockAch];
    commit(
      (m) => applyCharacterUnlock(m, cid, nextOn, state.coherentUnlocks),
      t("toastCharToggle", {
        char: ch.name,
        state: nextOn ? t("toastUnlocked") : t("toastLocked"),
        extra: nextOn && state.coherentUnlocks ? t("toastPlusPrereqs") : "",
      })
    );
    return;
  }
  if (btn.dataset.unlockCharsGroup) {
    const grp = btn.dataset.unlockCharsGroup;
    commit((m) => {
      for (const ch of CHARACTERS) {
        if (ch.unlockAch === null) continue;
        if (grp === "lock-all") applyCharacterUnlock(m, ch.id, false, false);
        else if (grp === "all") applyCharacterUnlock(m, ch.id, true, state.coherentUnlocks);
        else if (grp === "regular" && !ch.tainted) applyCharacterUnlock(m, ch.id, true, state.coherentUnlocks);
        else if (grp === "tainted" && ch.tainted) applyCharacterUnlock(m, ch.id, true, state.coherentUnlocks);
      }
    }, grp === "lock-all" ? t("toastCharsLocked") : t("toastCharsUnlocked"));
    return;
  }
  if (btn.dataset.toggleRoute) {
    const def = ROUTE_UNLOCKS.find((r) => r.id === btn.dataset.toggleRoute);
    if (!def) return;
    const rt = routeText(def);
    const nextOn = !state.model.chunks.get(1).values[def.achId];
    commit(
      (m) => applySpecialUnlock(m, def, nextOn, state.coherentUnlocks),
      t("toastRouteToggle", { title: rt.title, state: nextOn ? t("toastUnlocked") : t("toastLocked") })
    );
    return;
  }
  if (btn.dataset.allRoutes) {
    commit((m) => applyAllRoutesPreset(m, state.coherentUnlocks), t("toastAllRoutes"));
    return;
  }

  // Post-It controls
  if (btn.dataset.postitMode) { state.postitMode = btn.dataset.postitMode; renderPostIt(); return; }
  if (btn.dataset.brush) { state.brush = btn.dataset.brush; renderPostIt(); return; }
  if (btn.dataset.charFilter) {
    state.charFilter = btn.dataset.charFilter;
    const first = CHARACTERS.find((c) => (state.charFilter === "tainted" ? c.tainted : !c.tainted));
    if (first) state.selectedChar = first.id;
    renderPostIt();
    return;
  }
  if (btn.dataset.selectChar !== undefined) { state.selectedChar = Number(btn.dataset.selectChar); renderPostIt(); return; }
  if (btn.dataset.openCharSheet !== undefined) {
    const cid = Number(btn.dataset.openCharSheet);
    state.selectedChar = cid;
    state.charFilter = CHARACTERS[cid].tainted ? "tainted" : "regular";
    state.postitMode = "sheet";
    renderPostIt();
    return;
  }
  if (btn.dataset.matrixFilter) { state.matrixFilter = btn.dataset.matrixFilter; renderPostIt(); return; }

  if (btn.dataset.stampChar !== undefined) {
    const cid = Number(btn.dataset.stampChar);
    const mid = Number(btn.dataset.stampMark);
    state.selectedMark = mid;
    const idx = getMarkCounterIndex(cid, mid);
    let res = null;
    commit((m) => {
      const c2 = m.chunks.get(2).values;
      const nextVal = applyBrushValue(c2[idx] || 0, state.brush, m.isRepPlus);
      res = applyMarkWithCoherence(m, cid, mid, nextVal, state.coherentUnlocks);
    });
    if (res && state.coherentUnlocks) {
      if (res.addedMarks.length || res.unlockedAchs.length) {
        const path = res.pathNames.join(" → ");
        showToast(res.unlockedAchs.length
          ? t("toastBossChainSec", { char: CHARACTERS[cid].name, path, n: res.unlockedAchs.length })
          : t("toastBossChain", { char: CHARACTERS[cid].name, path }));
      } else if (res.clearedMarks.length) {
        const marks = res.clearedMarks.map((id) => MARKS[id].short).join(", ");
        showToast(t("toastBossDowngraded", { char: CHARACTERS[cid].name, marks }));
      }
    }
    return;
  }

  if (btn.dataset.toggleBit !== undefined) {
    const bit = Number(btn.dataset.toggleBit);
    const cid = Number(btn.dataset.bitChar);
    const mid = Number(btn.dataset.bitMark);
    const idx = getMarkCounterIndex(cid, mid);
    let res = null;
    commit((m) => {
      const c2 = m.chunks.get(2).values;
      const nextVal = ((c2[idx] || 0) ^ bit) >>> 0;
      res = applyMarkWithCoherence(m, cid, mid, nextVal, state.coherentUnlocks);
    });
    if (res && state.coherentUnlocks) {
      if (res.addedMarks.length || res.unlockedAchs.length) {
        const path = res.pathNames.join(" → ");
        showToast(res.unlockedAchs.length
          ? t("toastBossChainSec", { char: CHARACTERS[cid].name, path, n: res.unlockedAchs.length })
          : t("toastBossChain", { char: CHARACTERS[cid].name, path }));
      } else if (res.clearedMarks.length) {
        const marks = res.clearedMarks.map((id) => MARKS[id].short).join(", ");
        showToast(t("toastBossDowngraded", { char: CHARACTERS[cid].name, marks }));
      }
    }
    return;
  }

  if (btn.dataset.fillChar !== undefined) {
    const cid = Number(btn.dataset.fillChar);
    const val = Number(btn.dataset.fillVal);
    commit((m) => {
      for (let mk = 0; mk < 12; mk++) applyMarkWithCoherence(m, cid, mk, val, state.coherentUnlocks && val > 0);
    }, t("toastPostItChar", { char: CHARACTERS[cid].name }));
    return;
  }

  if (btn.dataset.matrixChar !== undefined) {
    const cid = Number(btn.dataset.matrixChar);
    const mid = Number(btn.dataset.matrixMark);
    const idx = getMarkCounterIndex(cid, mid);
    let res = null;
    commit((m) => {
      const c2 = m.chunks.get(2).values;
      const nextVal = applyBrushValue(c2[idx] || 0, state.brush, m.isRepPlus);
      res = applyMarkWithCoherence(m, cid, mid, nextVal, state.coherentUnlocks);
    });
    if (res && state.coherentUnlocks) {
      if (res.addedMarks.length || res.unlockedAchs.length) {
        const path = res.pathNames.join(" → ");
        showToast(res.unlockedAchs.length
          ? t("toastBossChainSec", { char: CHARACTERS[cid].name, path, n: res.unlockedAchs.length })
          : t("toastBossChain", { char: CHARACTERS[cid].name, path }));
      } else if (res.clearedMarks.length) {
        const marks = res.clearedMarks.map((id) => MARKS[id].short).join(", ");
        showToast(t("toastBossDowngraded", { char: CHARACTERS[cid].name, marks }));
      }
    }
    return;
  }

  if (btn.dataset.fillCol !== undefined) {
    const mid = Number(btn.dataset.fillCol);
    const val = state.brush === "cycle" ? (state.model.isRepPlus ? 3 : 2) : applyBrushValue(0, state.brush, state.model.isRepPlus);
    commit((m) => {
      for (const ch of CHARACTERS) {
        if (state.matrixFilter === "regular" && ch.tainted) continue;
        if (state.matrixFilter === "tainted" && !ch.tainted) continue;
        applyMarkWithCoherence(m, ch.id, mid, val, state.coherentUnlocks);
      }
    }, t("toastPostItCol", { mark: MARKS[mid].name }));
    return;
  }

  if (btn.dataset.fillRow !== undefined) {
    const cid = Number(btn.dataset.fillRow);
    const val = state.brush === "cycle" ? (state.model.isRepPlus ? 3 : 2) : applyBrushValue(0, state.brush, state.model.isRepPlus);
    commit((m) => {
      for (let mk = 0; mk < 12; mk++) applyMarkWithCoherence(m, cid, mk, val, state.coherentUnlocks && val > 0);
    }, t("toastPostItRow", { char: CHARACTERS[cid].name }));
    return;
  }

  if (btn.dataset.fillAllChars !== undefined) {
    const val = Number(btn.dataset.fillAllChars);
    commit((m) => {
      for (const ch of CHARACTERS) {
        if (state.matrixFilter === "regular" && ch.tainted) continue;
        if (state.matrixFilter === "tainted" && !ch.tainted) continue;
        for (let mk = 0; mk < 12; mk++) applyMarkWithCoherence(m, ch.id, mk, val, state.coherentUnlocks && val > 0);
      }
    }, t("toastMatrixUpdated"));
    return;
  }

  // Secrets
  if (btn.dataset.achStatus) { state.achStatus = btn.dataset.achStatus; state.achPage = 1; renderAchievements(); return; }
  if (btn.dataset.achDlc) { state.achDlc = btn.dataset.achDlc; state.achPage = 1; renderAchievements(); return; }
  if (btn.dataset.toggleAch) {
    const id = Number(btn.dataset.toggleAch);
    commit((m) => { const c1 = m.chunks.get(1).values; c1[id] = c1[id] ? 0 : 1; });
    return;
  }
  if (btn.dataset.achBulk !== undefined) {
    const v = Number(btn.dataset.achBulk);
    const list = getFilteredAchievements();
    commit(
      (m) => { const c1 = m.chunks.get(1).values; for (const [id] of list) c1[id] = v; },
      t("toastAchBulk", { n: list.length, state: v ? t("toastUnlocked") : t("toastLocked") })
    );
    return;
  }

  // Items
  if (btn.dataset.itemView) { state.itemViewMode = btn.dataset.itemView; renderItems(); return; }
  if (btn.dataset.itemStatus) { state.itemStatus = btn.dataset.itemStatus; state.itemPage = 1; renderItems(); return; }
  if (btn.dataset.itemDlc) { state.itemDlc = btn.dataset.itemDlc; state.itemPage = 1; renderItems(); return; }
  if (btn.dataset.toggleItem) {
    const id = Number(btn.dataset.toggleItem);
    state.itemHoverId = id;
    commit((m) => { const c4 = m.chunks.get(4).values; c4[id] = c4[id] ? 0 : 1; });
    return;
  }
  if (btn.dataset.unlockItemSecret) {
    const achId = Number(btn.dataset.unlockItemSecret);
    const ach = ACHIEVEMENTS[achId - 1];
    commit((m) => {
      const c1 = m.chunks.get(1).values;
      if (achId < c1.length) c1[achId] = 1;
    }, `${ach ? ach[1] : `Secret #${achId}`} — ${t("toastUnlocked")}`);
    return;
  }
  if (btn.dataset.itemBulk !== undefined) {
    const v = Number(btn.dataset.itemBulk);
    const list = getFilteredItems();
    commit(
      (m) => { const c4 = m.chunks.get(4).values; for (const [id] of list) if (!UNUSED_ITEM_IDS.has(id)) c4[id] = v; },
      t("toastItemsBulk", { n: list.length })
    );
    return;
  }

  // Challenges (coherent mode unlocks the reward secret in Chunk #1!)
  if (btn.dataset.chStatus) { state.chStatus = btn.dataset.chStatus; renderChallenges(); return; }
  if (btn.dataset.toggleCh) {
    const id = Number(btn.dataset.toggleCh);
    const nextOn = !state.model.chunks.get(7).values[id];
    let chRes = null;
    commit((m) => { chRes = applyChallengeWithCoherence(m, id, nextOn, state.coherentUnlocks); });
    if (chRes && chRes.unlockedAch) {
      const ch = CHALLENGES[id - 1];
      const ach = ACHIEVEMENTS[chRes.unlockedAch - 1];
      showToast(t("toastChallengeSync", { name: ch ? ch[1] : `#${id}`, reward: ach ? ach[1] : `#${chRes.unlockedAch}` }));
    }
    return;
  }
  if (btn.dataset.chBulk !== undefined) {
    const on = btn.dataset.chBulk === "1";
    commit(
      (m) => { for (let i = 1; i <= 45; i++) applyChallengeWithCoherence(m, i, on, state.coherentUnlocks); },
      on ? t("toastAllChallenges") : t("toastChallengesReset")
    );
    return;
  }

  // Stats
  if (btn.dataset.sinsSet !== undefined) {
    const val = Number(btn.dataset.sinsSet);
    commit((m) => {
      const c2 = m.chunks.get(2).values;
      for (let i = 500; i <= 520 && i < c2.length; i++) c2[i] = val;
    }, t("toastSinsSet", { v: val }));
    return;
  }
  if (btn.dataset.zeroGreedChars) {
    commit((m) => {
      const c2 = m.chunks.get(2).values;
      for (const ch of CHARACTERS) c2[ch.greedIdx] = 0;
    }, t("toastGreedZero"));
    return;
  }
  if (btn.id === "toggle-raw-counters") { state.showRawCounters = !state.showRawCounters; renderStats(); return; }
  if (btn.id === "toggle-raw-nonzero") { state.rawNonZeroOnly = !state.rawNonZeroOnly; renderStats(); return; }

  // Bestiary
  if (btn.dataset.bestFilter) { state.bestFilter = btn.dataset.bestFilter; state.bestPage = 1; renderBestiary(); return; }
  if (btn.dataset.bestBulk === "encounter-all") {
    commit((m) => {
      const enc = m.chunks.get(11).subMaps[1];
      for (const [id, variant] of ENTITIES) {
        const k = bestiaryKey(id, variant);
        if (!enc.get(k)) enc.set(k, 1);
      }
    }, t("toastBestAll"));
    return;
  }
  if (btn.dataset.bestBulk === "clear-deaths") {
    commit((m) => { m.chunks.get(11).subMaps[4].clear(); }, t("toastBestClearDeaths"));
    return;
  }
  if (btn.id === "btn-add-bestiary") {
    const eid = clampU32($("#add-best-id").value, 4095);
    const evar = clampU32($("#add-best-var").value, 4095);
    const eenc = clampU32($("#add-best-enc").value);
    if (!eid || !eenc) { showToast(t("bestAddErr")); return; }
    commit((m) => {
      m.chunks.get(11).subMaps[1].set(bestiaryKey(eid, evar), eenc);
    }, t("toastBestAdded", { id: eid, v: evar, n: eenc }));
    return;
  }

  // World (Chunks 5, 6, 8) & Binary (Chunks 10, 12)
  if (btn.dataset.toggleByte) {
    const [cid, idx] = btn.dataset.toggleByte.split(":").map(Number);
    commit((m) => {
      const arr = m.chunks.get(cid).values;
      const next = arr[idx] ? 0 : 1;
      if (cid === 6) applyBossEncounterWithCoherence(m, idx, next, state.coherentUnlocks);
      else arr[idx] = next;
    });
    return;
  }
  if (btn.dataset.chunkFill) {
    const cid = Number(btn.dataset.chunkFill);
    const val = Number(btn.dataset.val);
    commit((m) => {
      const arr = m.chunks.get(cid).values;
      const start = cid === 6 ? 1 : 0;
      for (let i = start; i < arr.length; i++) arr[i] = val;
    }, t("toastChunkUpdated", { id: cid }));
    return;
  }
  if (btn.dataset.toggleCutscene !== undefined) {
    const idx = Number(btn.dataset.toggleCutscene);
    const turningOn = !(state.model.chunks.get(8).values[idx] > 0);
    commit(
      (m) => applyCutsceneWithCoherence(m, idx, turningOn ? 1 : 0, state.coherentUnlocks),
      turningOn && state.coherentUnlocks && idx >= 3 ? t("toastEndingSynced") : null
    );
    return;
  }
  if (btn.dataset.cutscenesAll !== undefined) {
    const on = btn.dataset.cutscenesAll === "1";
    commit((m) => {
      const c8 = m.chunks.get(8).values;
      for (let i = 1; i <= 26 && i < c8.length; i++) {
        c8[i] = on ? Math.max(1, c8[i]) : 0;
      }
    }, on ? t("toastEndingsAllOn") : t("toastEndingsAllOff"));
    return;
  }
  if (btn.dataset.seedFilter) { state.seedFilter = btn.dataset.seedFilter; renderBinary(); return; }
  if (btn.dataset.seedsBulk !== undefined) {
    const v = Number(btn.dataset.seedsBulk);
    commit((m) => {
      const c10 = m.chunks.get(10).values;
      for (const [id, , , , , valid] of SPECIAL_SEEDS) {
        if (id < c10.length && (v === 0 || valid)) c10[id] = v;
      }
    }, v ? t("toastSeedsOn") : t("toastSeedsOff"));
    return;
  }

  if (btn.dataset.action === "convert") { $("#preset-convert").click(); return; }
  if (btn.dataset.action === "json-export") { $("#preset-json-export").click(); return; }
  if (btn.dataset.action === "revert-original") {
    if (!state.model.originalBytes.length) return;
    if ($("#diff-dialog").open) $("#diff-dialog").close();
    state.undoStack.push(cloneSave(state.model));
    state.redoStack = [];
    const restored = parseSave(state.model.originalBytes, state.model.filename);
    state.model = restored;
    state.dirtySinceExport = false;
    recomputeSerialized();
    updateChrome();
    renderActiveView();
    showToast(t("toastReverted"));
    return;
  }

  // Pagination
  if (btn.dataset.pagePrev) {
    const k = btn.dataset.pagePrev;
    if (k === "ach") { state.achPage = Math.max(1, state.achPage - 1); patchAchievementsResults(); }
    else if (k === "item") { state.itemPage = Math.max(1, state.itemPage - 1); patchItemsResults(); }
    else if (k === "best") { state.bestPage = Math.max(1, state.bestPage - 1); patchBestiaryResults(); }
    window.scrollTo({ top: 0, behavior: "smooth" });
    return;
  }
  if (btn.dataset.pageNext) {
    const k = btn.dataset.pageNext;
    if (k === "ach") { state.achPage++; patchAchievementsResults(); }
    else if (k === "item") { state.itemPage++; patchItemsResults(); }
    else if (k === "best") { state.bestPage++; patchBestiaryResults(); }
    window.scrollTo({ top: 0, behavior: "smooth" });
    return;
  }
});

// Zero-flicker live search inputs
document.addEventListener("input", (e) => {
  const el = e.target;
  if (el.id === "ach-search") { state.achQuery = el.value; state.achPage = 1; patchAchievementsResults(); return; }
  if (el.id === "item-search") { state.itemQuery = el.value; state.itemPage = 1; patchItemsResults(); return; }
  if (el.id === "ch-search") { state.chQuery = el.value; const a = $("#ch-results-area"); if (a) a.innerHTML = renderChallengesListHtml(); return; }
  if (el.id === "stat-search") { state.statQuery = el.value; const a = $("#stat-results-area"); if (a) a.innerHTML = renderStatsGroupsHtml(); return; }
  if (el.id === "raw-counter-search") { state.rawCounterQuery = el.value; const a = $("#raw-counters-table"); if (a) a.innerHTML = renderRawCountersTableHtml(); return; }
  if (el.id === "best-search") { state.bestQuery = el.value; state.bestPage = 1; patchBestiaryResults(); return; }
  if (el.id === "boss-search") { state.bossQuery = el.value; const a = $("#boss-results-area"); if (a) a.innerHTML = renderBossesGridHtml(); return; }
  if (el.id === "seed-search") { state.seedQuery = el.value; const a = $("#seed-results-area"); if (a) a.innerHTML = renderSeedsGridHtml(); return; }

  if (el.dataset.counterRange) {
    const digitsEl = $(el.dataset.digits);
    if (digitsEl) digitsEl.textContent = String(el.value).padStart(3, "0");
    return;
  }
});

document.addEventListener("change", (e) => {
  const el = e.target;
  if (!state.model) return;

  if (el.id === "best-sort") {
    state.bestSort = el.value;
    state.bestPage = 1;
    renderBestiary();
    return;
  }

  if (el.dataset.counterRange !== undefined) {
    const idx = Number(el.dataset.counterRange);
    const val = clampU32(el.value, 1000);
    let msRes = null;
    commit((m) => {
      if (idx === 20 || idx === 115) msRes = syncMachineMilestones(m, idx, val, state.coherentUnlocks);
      else m.chunks.get(2).values[idx] = val;
    });
    if (msRes && msRes.unlockedAchs.length) {
      showToast(t("toastMachineSync", {
        machine: idx === 115 ? t("ovGreedMachine") : t("ovShopMachine"),
        coins: val,
        n: msRes.unlockedAchs.length,
      }));
    }
    return;
  }

  if (el.dataset.counterInput !== undefined) {
    const idx = Number(el.dataset.counterInput);
    const signed = el.dataset.signed === "1";
    const max = el.dataset.max ? Number(el.dataset.max) : 0xFFFFFFFF;
    const val = signed ? clampS32(el.value) : clampU32(el.value, max);
    let msRes = null;
    commit((m) => {
      if (idx === 20 || idx === 115) msRes = syncMachineMilestones(m, idx, val, state.coherentUnlocks);
      else m.chunks.get(2).values[idx] = val;
    });
    if (msRes && msRes.unlockedAchs.length) {
      showToast(t("toastMachineSync", {
        machine: idx === 115 ? t("ovGreedMachine") : t("ovShopMachine"),
        coins: val,
        n: msRes.unlockedAchs.length,
      }));
    }
    return;
  }

  if (el.dataset.bestKey !== undefined) {
    const key = Number(el.dataset.bestKey) >>> 0;
    const sub = Number(el.dataset.bestSub);
    const val = clampU32(el.value);
    commit((m) => {
      const mp = m.chunks.get(11).subMaps[sub];
      if (val === 0) mp.delete(key);
      else mp.set(key, val);
    });
    return;
  }

  if (el.dataset.chunk32) {
    const [cid, idx] = el.dataset.chunk32.split(":").map(Number);
    const val = clampU32(el.value);
    commit((m) => {
      if (cid === 8) applyCutsceneWithCoherence(m, idx, val, state.coherentUnlocks);
      else m.chunks.get(cid).values[idx] = val;
    });
    return;
  }

  if (el.dataset.headerReserved) {
    const val = clampU32(el.value);
    commit((m) => { m.headerReserved = val; });
    return;
  }

  if (el.dataset.trailingU32) {
    const val = clampU32(el.value);
    commit((m) => {
      const buf = new Uint8Array(4);
      new DataView(buf.buffer).setUint32(0, val, true);
      m.trailingBytes = buf;
    });
    return;
  }
});

// Right-click a Post-It stamp to inspect without modifying it
document.addEventListener("contextmenu", (e) => {
  const stamp = e.target.closest("[data-stamp-mark]");
  if (!stamp || !state.model) return;
  e.preventDefault();
  state.selectedMark = Number(stamp.dataset.stampMark);
  renderPostIt();
});

// Live hover/focus preview bar on My Stuff Icon Grid
const ITEM_BY_ID = new Map(ITEMS.map((it) => [it[0], it]));
function updateStuffHoverBar(itemId) {
  state.itemHoverId = itemId;
  const bar = $("#stuff-hover-bar");
  if (!bar) return;
  bar.innerHTML = renderStuffHoverHtml(itemId);
}
document.addEventListener("mouseover", (e) => {
  const tile = e.target.closest("[data-item-hover]");
  if (tile) updateStuffHoverBar(Number(tile.dataset.itemHover));
});
document.addEventListener("focusin", (e) => {
  const tile = e.target.closest("[data-item-hover]");
  if (tile) updateStuffHoverBar(Number(tile.dataset.itemHover));
});

// Boot
initStaticChrome();
