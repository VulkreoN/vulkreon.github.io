// In-game Isaac Repentance+ & Steam Achievement sprite URLs
// Primary: jsDelivr global CDN; automatic fallback: GitHub raw; crisp pixel-art rendering + explicit dimensions (zero CLS).
import { CHAR_SPRITES, MARK_SPRITES, CHALLENGE_ACH_IDS, BOSS_SPRITES } from "./data.js?v=3";

const CDN_PRIMARY = "https://cdn.jsdelivr.net/gh/Demorck/Isaac-save-manager@main/assets/gfx";
const CDN_FALLBACK = "https://raw.githubusercontent.com/Demorck/Isaac-save-manager@main/assets/gfx";

const CLASS_DIMS = {
  "sprite-ach": [42, 42],
  "sprite-item": [40, 40],
  "sprite-char": [30, 30],
  "sprite-char-lg": [42, 42],
  "sprite-char-sm": [24, 24],
  "sprite-char-corner": [22, 22],
  "sprite-mini": [18, 18],
  "sprite-enemy": [36, 36],
  "sprite-mark": [44, 44],
  "sprite-mark-delirium": [26, 26],
  "sprite-mark-col": [22, 22],
  "sprite-mark-cell": [22, 22],
  "sprite-mark-mini": [22, 22],
  "rail-sprite": [22, 22],
  "rank-portrait": [46, 46],
  "sprite-polaroid": [56, 56],
  "sprite-drop-isaac": [56, 56],
  "sprite-stuff": [38, 38],
};

function encodeRel(relPath) {
  return relPath.split("/").map((seg) => encodeURIComponent(seg)).join("/");
}

export function spriteUrls(relPath) {
  const enc = encodeRel(relPath);
  return {
    src: `${CDN_PRIMARY}/${enc}`,
    fallback: `${CDN_FALLBACK}/${enc}`,
  };
}

export function achievementSpriteRel(achId) {
  return `achievements/${achId}.png`;
}

export function itemSpriteRel(itemId) {
  return `items/collectibles/${String(itemId).padStart(3, "0")}.png`;
}

export function characterSpriteRel(charId) {
  const file = CHAR_SPRITES[charId] || "Isaac.png";
  return `characters/${file}`;
}

export function markSpriteRel(markId, mode = "normal") {
  const file = MARK_SPRITES[markId] || "Isaac.png";
  return `marks/${mode}/${file}`;
}

export function challengeSpriteRel(challengeId) {
  const achId = CHALLENGE_ACH_IDS[challengeId - 1];
  return achId ? `achievements/${achId}.png` : null;
}

export function entitySpriteRel(entityName) {
  if (!entityName) return null;
  if (entityName === "???") return "enemies/Blue_Baby.png";
  return `enemies/${entityName.replace(/ /g, "_")}.png`;
}

export function bossSpriteRel(bossId) {
  const file = BOSS_SPRITES[String(bossId)];
  return file ? `enemies/${file}` : null;
}

export function minibossSpriteRel(name) {
  return `enemies/${name}.png`;
}

function resolveDims(cls) {
  for (const token of cls.split(/\s+/)) {
    if (CLASS_DIMS[token]) return CLASS_DIMS[token];
  }
  return [32, 32];
}

export function spriteImg(relPath, alt = "", cls = "sprite", eager = false) {
  if (!relPath) return "";
  const { src, fallback } = spriteUrls(relPath);
  const safeAlt = String(alt).replace(/"/g, "&quot;");
  const [w, h] = resolveDims(cls);
  return `<img class="${cls}" src="${src}" data-fb="${fallback}" alt="${safeAlt}" width="${w}" height="${h}" ${eager ? "" : 'loading="lazy"'} decoding="async" />`;
}

// Install global single error-handler for seamless CDN fallback without inline onerror attributes
export function installSpriteFallback() {
  document.addEventListener(
    "error",
    (e) => {
      const img = e.target;
      if (!(img instanceof HTMLImageElement)) return;
      const fb = img.dataset.fb;
      if (fb && !img.dataset.fbTried) {
        img.dataset.fbTried = "1";
        img.src = fb;
      } else {
        img.classList.add("is-broken");
      }
    },
    true
  );
}
