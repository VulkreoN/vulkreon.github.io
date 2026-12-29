// Lossless binary parser, serializer, checksum verifier & converter
// for The Binding of Isaac: Repentance+ (ISAACNGSAVE10R) and Repentance (ISAACNGSAVE09R)
import {
  CHARACTERS, MARKS, ACHIEVEMENTS, ITEMS, ENTITIES, UNUSED_ITEM_IDS,
  CHAR_UPGRADES, ROUTE_UNLOCKS, DONATION_MILESTONES, GREED_MILESTONES,
  CHALLENGE_ACH_IDS
} from "./data.js?v=3";

export const MAGIC_REP_PLUS = "ISAACNGSAVE10R  ";
export const MAGIC_REP = "ISAACNGSAVE09R  ";
const CHECKSUM_SEED = 0xFEDCBA76;

// Build Nicalis's exact signed-shift CRC-32 lookup table (poly 0xEDB88320, arithmetic right shift)
export const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  const poly = 0xEDB88320 | 0; // signed 32-bit int
  for (let i = 0; i < 256; i++) {
    let c = i | 0;
    for (let j = 0; j < 8; j++) {
      c = (c & 1) ? ((c >> 1) ^ poly) : (c >> 1);
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function calcChecksum(bytes, offset = 0x10, length = bytes.length - 0x14) {
  let crc = (~CHECKSUM_SEED) >>> 0; // 0x01234589
  const end = offset + length;
  for (let i = offset; i < end; i++) {
    crc = (CRC_TABLE[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8)) >>> 0;
  }
  return (~crc) >>> 0;
}

export function hex32(n) {
  return "0x" + (n >>> 0).toString(16).toUpperCase().padStart(8, "0");
}

function readAscii(bytes, offset, len) {
  let s = "";
  for (let i = 0; i < len; i++) s += String.fromCharCode(bytes[offset + i]);
  return s;
}

function writeAscii(bytes, offset, str) {
  for (let i = 0; i < str.length; i++) bytes[offset + i] = str.charCodeAt(i) & 0xFF;
}

// Verified REPENTOGON EventCounter index for (character 0..33, mark 0..11)
// Mark order: 0 Heart, 1 Isaac, 2 Satan, 3 BossRush, 4 BlueBaby, 5 Lamb,
//             6 MegaSatan, 7 Greed, 8 Hush, 9 Delirium, 10 Mother, 11 Beast
const EXTRA_STD = [0, 0, 0, 0, 0, 0, 5, 5, 5, 20, 256, 276];
const EXTRA_FGT = [0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 224, 257];
const EXTRA_REP = [0, 0, 0, 0, 0, 0, 0, 0, 0, 19, 34, 49];

export function getMarkCounterIndex(charIdx, markIdx) {
  if (charIdx < 14) return 27 + charIdx + 14 * markIdx + EXTRA_STD[markIdx];
  if (charIdx === 14) return 203 + markIdx + EXTRA_FGT[markIdx];
  return 199 + charIdx + 19 * markIdx + EXTRA_REP[markIdx];
}

export function decodeMark(raw) {
  const v = raw >>> 0;
  const soloNormal = (v & 1) !== 0;
  const soloHard = (v & 2) !== 0;
  const onlineNormal = (v & 4) !== 0;
  const onlineHard = (v & 8) !== 0;
  const soloLevel = soloHard ? 2 : (soloNormal ? 1 : 0);
  const onlineLevel = onlineHard ? 2 : (onlineNormal ? 1 : 0);
  return { raw: v, soloNormal, soloHard, onlineNormal, onlineHard, soloLevel, onlineLevel };
}

export function encodeMark(soloLevel, onlineLevel, isRepPlus = true) {
  if (!isRepPlus) return soloLevel; // 0, 1, 2
  const soloBits = soloLevel === 2 ? 3 : (soloLevel === 1 ? 1 : 0);
  const onlineBits = onlineLevel === 2 ? 12 : (onlineLevel === 1 ? 4 : 0);
  return soloBits | onlineBits;
}

export function bestiaryKey(entityId, variant, subtype = 0) {
  return (((entityId & 0xFFF) << 20) | ((variant & 0xFFF) << 8) | (subtype & 0xFF)) >>> 0;
}

export function decodeBestiaryKey(key) {
  const k = key >>> 0;
  return {
    id: (k >>> 20) & 0xFFF,
    variant: (k >>> 8) & 0xFFF,
    subtype: k & 0xFF,
  };
}

export function parseSave(inputBytes, filename = "rep+persistentgamedata1.dat") {
  const bytes = inputBytes instanceof Uint8Array ? inputBytes : new Uint8Array(inputBytes);
  if (bytes.length < 64) {
    throw new Error("Fichier trop court pour être une sauvegarde Binding of Isaac.");
  }

  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const magic = readAscii(bytes, 0, 16);
  if (magic !== MAGIC_REP_PLUS && magic !== MAGIC_REP) {
    throw new Error(
      `En-tête non reconnu (« ${magic.trim()} »). Attendu : ISAACNGSAVE10R (Repentance+) ou ISAACNGSAVE09R (Repentance).`
    );
  }

  const headerReserved = dv.getUint32(16, true);
  const storedChecksum = dv.getUint32(bytes.length - 4, true);
  const computedChecksum = calcChecksum(bytes, 0x10, bytes.length - 0x14);
  const checksumValid = storedChecksum === computedChecksum;

  const chunks = new Map();
  const chunkMeta = [];
  let pos = 20;
  const bodyEnd = bytes.length - 4;

  while (pos + 12 <= bodyEnd) {
    const type = dv.getUint32(pos, true);
    const headerSize = dv.getUint32(pos + 4, true);
    const count = dv.getUint32(pos + 8, true);

    if (type < 1 || type > 12) break;

    const startOffset = pos;
    pos += 12;

    if (type === 11) {
      // Bestiary: `count` subchunks (usually 4: 4=deaths, 2=kills, 3=hits, 1=encounters)
      const subOrder = [];
      const subMaps = { 1: new Map(), 2: new Map(), 3: new Map(), 4: new Map() };
      for (let s = 0; s < count; s++) {
        if (pos + 8 > bodyEnd) throw new Error(`Bestiaire tronqué au sous-bloc ${s}.`);
        const subType = dv.getUint32(pos, true);
        const subSize = dv.getUint32(pos + 4, true);
        const entryCount = subSize / 4;
        pos += 8;
        subOrder.push(subType);
        const map = subMaps[subType] || new Map();
        subMaps[subType] = map;
        for (let e = 0; e < entryCount; e++) {
          if (pos + 8 > bodyEnd) throw new Error(`Entrée bestiaire tronquée.`);
          const key = dv.getUint32(pos, true);
          const val = dv.getUint32(pos + 4, true);
          map.set(key, val);
          pos += 8;
        }
      }
      chunks.set(11, { type: 11, headerSize, count, subOrder, subMaps });
      chunkMeta.push({ type: 11, offset: startOffset, headerSize, count, byteLength: pos - startOffset });
    } else {
      const esize = (type === 2 || type === 3 || type === 8 || type === 9) ? 4 : 1;
      const byteLen = count * esize;
      if (pos + byteLen > bodyEnd) {
        throw new Error(`Bloc #${type} tronqué (attendu ${byteLen} octets à l'offset 0x${pos.toString(16)}).`);
      }
      let values;
      if (esize === 4) {
        values = new Uint32Array(count);
        for (let i = 0; i < count; i++) values[i] = dv.getUint32(pos + i * 4, true);
      } else {
        values = bytes.slice(pos, pos + count);
      }
      pos += byteLen;
      chunks.set(type, { type, headerSize, count, esize, values });
      chunkMeta.push({ type, offset: startOffset, headerSize, count, byteLength: pos - startOffset });
      if (type === 12) break;
    }
  }

  const trailingBytes = bytes.slice(pos, bodyEnd);
  const achCount = chunks.get(1)?.count || 0;
  const isRepPlus = magic === MAGIC_REP_PLUS;
  const versionLabel = isRepPlus
    ? (achCount >= 642 ? "Repentance+ (10R · 641 succès)" : "Repentance+ (10R · ancien)")
    : "Repentance (09R · 637 succès)";

  return {
    filename,
    magic,
    isRepPlus,
    versionLabel,
    headerReserved,
    chunks,
    chunkMeta,
    trailingBytes,
    storedChecksum,
    computedChecksum,
    checksumValid,
    originalBytes: bytes.slice(),
  };
}

export function serializeSave(model) {
  // Calculate exact total size first
  let total = 20; // 16 magic + 4 reserved
  const orderedTypes = [...model.chunks.keys()].sort((a, b) => a - b);

  // Pre-build bestiary sorted entry lists
  let bestiaryPrepared = null;
  for (const type of orderedTypes) {
    const ch = model.chunks.get(type);
    if (type === 11) {
      const order = ch.subOrder && ch.subOrder.length ? ch.subOrder : [4, 2, 3, 1];
      let sumSubSize = 0;
      const subs = order.map((subType) => {
        const map = ch.subMaps[subType] || new Map();
        const entries = [];
        for (const [k, v] of map.entries()) {
          if ((v >>> 0) > 0) entries.push([k >>> 0, v >>> 0]);
        }
        entries.sort((a, b) => a[0] - b[0]);
        const subSize = entries.length * 4;
        sumSubSize += subSize;
        return { subType, subSize, entries };
      });
      bestiaryPrepared = { sumSubSize, subs };
      total += 12;
      for (const s of subs) total += 8 + s.entries.length * 8;
    } else {
      total += 12 + ch.values.length * ch.esize;
    }
  }
  total += model.trailingBytes.length;
  total += 4; // CRC32

  const out = new Uint8Array(total);
  const dv = new DataView(out.buffer);
  writeAscii(out, 0, model.magic);
  dv.setUint32(16, model.headerReserved >>> 0, true);

  let pos = 20;
  const newMeta = [];

  for (const type of orderedTypes) {
    const ch = model.chunks.get(type);
    const startOffset = pos;
    if (type === 11) {
      dv.setUint32(pos, 11, true);
      dv.setUint32(pos + 4, bestiaryPrepared.sumSubSize >>> 0, true);
      dv.setUint32(pos + 8, bestiaryPrepared.subs.length >>> 0, true);
      pos += 12;
      for (const s of bestiaryPrepared.subs) {
        dv.setUint32(pos, s.subType >>> 0, true);
        dv.setUint32(pos + 4, s.subSize >>> 0, true);
        pos += 8;
        for (const [k, v] of s.entries) {
          dv.setUint32(pos, k >>> 0, true);
          dv.setUint32(pos + 4, v >>> 0, true);
          pos += 8;
        }
      }
      newMeta.push({
        type: 11,
        offset: startOffset,
        headerSize: bestiaryPrepared.sumSubSize,
        count: bestiaryPrepared.subs.length,
        byteLength: pos - startOffset,
      });
    } else {
      const count = ch.values.length;
      // Preserve Isaac's exact headerSize convention per chunk type
      const headerSize = (type === 1 || type === 12) ? count : count * 4;
      dv.setUint32(pos, type >>> 0, true);
      dv.setUint32(pos + 4, headerSize >>> 0, true);
      dv.setUint32(pos + 8, count >>> 0, true);
      pos += 12;
      if (ch.esize === 4) {
        for (let i = 0; i < count; i++) {
          dv.setUint32(pos + i * 4, ch.values[i] >>> 0, true);
        }
        pos += count * 4;
      } else {
        out.set(ch.values, pos);
        pos += count;
      }
      newMeta.push({ type, offset: startOffset, headerSize, count, byteLength: pos - startOffset });
    }
  }

  if (model.trailingBytes.length) {
    out.set(model.trailingBytes, pos);
    pos += model.trailingBytes.length;
  }

  const crc = calcChecksum(out, 0x10, total - 0x14);
  dv.setUint32(pos, crc >>> 0, true);

  return { bytes: out, checksum: crc, chunkMeta: newMeta };
}

export function cloneSave(model) {
  const chunks = new Map();
  for (const [k, ch] of model.chunks.entries()) {
    if (k === 11) {
      const subMaps = {};
      for (const [sk, mp] of Object.entries(ch.subMaps)) {
        subMaps[sk] = new Map(mp);
      }
      chunks.set(11, {
        type: 11,
        headerSize: ch.headerSize,
        count: ch.count,
        subOrder: [...ch.subOrder],
        subMaps,
      });
    } else {
      chunks.set(k, {
        type: ch.type,
        headerSize: ch.headerSize,
        count: ch.count,
        esize: ch.esize,
        values: ch.esize === 4 ? new Uint32Array(ch.values) : new Uint8Array(ch.values),
      });
    }
  }
  return {
    ...model,
    chunks,
    trailingBytes: new Uint8Array(model.trailingBytes),
    originalBytes: model.originalBytes, // shared immutable reference for diffing
  };
}

export function createFreshSave(target = "rep+", slot = 1) {
  const isRepPlus = target === "rep+";
  const chunks = new Map();
  const achLen = isRepPlus ? 642 : 638;
  const cntLen = isRepPlus ? 523 : 496;
  const seedLen = isRepPlus ? 82 : 80;

  chunks.set(1,  { type: 1,  headerSize: achLen,       count: achLen,  esize: 1, values: new Uint8Array(achLen) });
  chunks.set(2,  { type: 2,  headerSize: cntLen * 4,   count: cntLen,  esize: 4, values: new Uint32Array(cntLen) });
  chunks.set(3,  { type: 3,  headerSize: 14 * 4,       count: 14,      esize: 4, values: new Uint32Array(14) });
  chunks.set(4,  { type: 4,  headerSize: 733 * 4,      count: 733,     esize: 1, values: new Uint8Array(733) });
  chunks.set(5,  { type: 5,  headerSize: 7 * 4,        count: 7,       esize: 1, values: new Uint8Array(7) });
  chunks.set(6,  { type: 6,  headerSize: 104 * 4,      count: 104,     esize: 1, values: new Uint8Array(104) });
  chunks.set(7,  { type: 7,  headerSize: 46 * 4,       count: 46,      esize: 1, values: new Uint8Array(46) });
  chunks.set(8,  { type: 8,  headerSize: 27 * 4,       count: 27,      esize: 4, values: new Uint32Array(27) });
  chunks.set(9,  { type: 9,  headerSize: 2 * 4,        count: 2,       esize: 4, values: new Uint32Array([1, 0]) });
  chunks.set(10, { type: 10, headerSize: seedLen * 4,  count: seedLen, esize: 1, values: new Uint8Array(seedLen) });
  chunks.set(11, {
    type: 11,
    headerSize: 0,
    count: 4,
    subOrder: [4, 2, 3, 1],
    subMaps: { 1: new Map(), 2: new Map(), 3: new Map(), 4: new Map() },
  });
  if (isRepPlus) {
    chunks.set(12, { type: 12, headerSize: 37, count: 37, esize: 1, values: new Uint8Array(37) });
  }

  const filename = isRepPlus ? `rep+persistentgamedata${slot}.dat` : `rep_persistentgamedata${slot}.dat`;
  const draft = {
    filename,
    magic: isRepPlus ? MAGIC_REP_PLUS : MAGIC_REP,
    isRepPlus,
    versionLabel: isRepPlus ? "Repentance+ (10R · 641 succès)" : "Repentance (09R · 637 succès)",
    headerReserved: 0,
    chunks,
    chunkMeta: [],
    trailingBytes: isRepPlus ? new Uint8Array(4) : new Uint8Array(0),
    storedChecksum: 0,
    computedChecksum: 0,
    checksumValid: true,
    originalBytes: new Uint8Array(0),
  };
  const { bytes, checksum, chunkMeta } = serializeSave(draft);
  draft.storedChecksum = checksum;
  draft.computedChecksum = checksum;
  draft.chunkMeta = chunkMeta;
  draft.originalBytes = bytes.slice();
  return draft;
}

export function convertSaveVersion(model, target) {
  const toRepPlus = target === "rep+";
  const next = cloneSave(model);
  next.isRepPlus = toRepPlus;
  next.magic = toRepPlus ? MAGIC_REP_PLUS : MAGIC_REP;
  next.versionLabel = toRepPlus ? "Repentance+ (10R · 641 succès)" : "Repentance (09R · 637 succès)";
  next.filename = toRepPlus
    ? next.filename.replace(/rep_persistentgamedata/i, "rep+persistentgamedata")
    : next.filename.replace(/rep\+persistentgamedata/i, "rep_persistentgamedata");

  // Resize Chunk 1 (Achievements: 638 <-> 642)
  const c1 = next.chunks.get(1);
  const newAchLen = toRepPlus ? 642 : 638;
  const newAch = new Uint8Array(newAchLen);
  newAch.set(c1.values.subarray(0, Math.min(c1.values.length, newAchLen)));
  c1.values = newAch;
  c1.count = newAchLen;
  c1.headerSize = newAchLen;

  // Resize Chunk 2 (Counters: 496 <-> 523) and adjust completion mark bitmasks
  const c2 = next.chunks.get(2);
  const newCntLen = toRepPlus ? 523 : 496;
  const newCnt = new Uint32Array(newCntLen);
  newCnt.set(c2.values.subarray(0, Math.min(c2.values.length, newCntLen)));
  for (let c = 0; c < 34; c++) {
    for (let m = 0; m < 12; m++) {
      const idx = getMarkCounterIndex(c, m);
      if (idx < newCntLen) {
        const d = decodeMark(newCnt[idx]);
        if (toRepPlus) {
          // Upgrade legacy Hard (2) to Rep+ Solo Hard (3) while keeping online bits if any
          newCnt[idx] = encodeMark(d.soloLevel, d.onlineLevel, true);
        } else {
          // Downgrade Rep+ bitmask to vanilla Repentance solo 0/1/2
          newCnt[idx] = d.soloLevel;
        }
      }
    }
  }
  c2.values = newCnt;
  c2.count = newCntLen;
  c2.headerSize = newCntLen * 4;

  // Resize Chunk 10 (Special seeds: 80 <-> 82)
  const c10 = next.chunks.get(10);
  const newSeedLen = toRepPlus ? 82 : 80;
  const newSeeds = new Uint8Array(newSeedLen);
  newSeeds.set(c10.values.subarray(0, Math.min(c10.values.length, newSeedLen)));
  c10.values = newSeeds;
  c10.count = newSeedLen;
  c10.headerSize = newSeedLen * 4;

  // Add/remove Chunk 12 and trailing Rep+ footer
  if (toRepPlus) {
    if (!next.chunks.has(12)) {
      next.chunks.set(12, { type: 12, headerSize: 37, count: 37, esize: 1, values: new Uint8Array(37) });
    }
    if (next.trailingBytes.length === 0) {
      next.trailingBytes = new Uint8Array(4);
    }
  } else {
    next.chunks.delete(12);
    next.trailingBytes = new Uint8Array(0);
  }

  return next;
}

export function applyDeadGodPreset(model, { includeOnline = true, keepStats = false } = {}) {
  const c1 = model.chunks.get(1).values;
  const maxAch = model.isRepPlus ? Math.min(641, c1.length - 1) : Math.min(637, c1.length - 1);
  for (let i = 1; i <= maxAch; i++) c1[i] = 1;

  // All 34 characters × 12 marks
  const c2 = model.chunks.get(2).values;
  const markVal = model.isRepPlus ? (includeOnline ? 15 : 3) : 2;
  for (let c = 0; c < 34; c++) {
    for (let m = 0; m < 12; m++) {
      const idx = getMarkCounterIndex(c, m);
      if (idx < c2.length) c2[idx] = markVal;
    }
  }

  // All valid items
  const c4 = model.chunks.get(4).values;
  for (const [id] of ITEMS) {
    if (id < c4.length && !UNUSED_ITEM_IDS.has(id)) c4[id] = 1;
  }

  // All 7 minibosses & 103 bosses
  const c5 = model.chunks.get(5).values;
  for (let i = 0; i < c5.length; i++) c5[i] = 1;
  const c6 = model.chunks.get(6).values;
  for (let i = 1; i < c6.length; i++) c6[i] = 1;

  // All 45 challenges
  const c7 = model.chunks.get(7).values;
  for (let i = 1; i <= 45 && i < c7.length; i++) c7[i] = 1;

  // Bestiary: ensure at least 1 encounter on all known entities
  const encMap = model.chunks.get(11).subMaps[1];
  for (const [id, variant] of ENTITIES) {
    const key = bestiaryKey(id, variant);
    if (!encMap.get(key)) encMap.set(key, 1);
  }

  // Dead God counter & machines & minimum realistic progression counters
  c2[112] = 1; // Dead God flag
  if (!keepStats) {
    if (c2[1] < 11) c2[1] = 11;    // Mom's Heart kills
    if (c2[20] < 999) c2[20] = 999; // Donation machine
    if (c2[115] < 999) c2[115] = 999; // Greed machine
    if (c2[21] < 99) c2[21] = 99;  // Eden tokens
    if (model.isRepPlus && includeOnline && c2.length >= 521) {
      for (let s = 500; s <= 520; s++) {
        if (c2[s] < 1) c2[s] = 1;
      }
    }
    const c8 = model.chunks.get(8).values;
    for (let i = 1; i <= 26 && i < c8.length; i++) {
      if (c8[i] < 1) c8[i] = 1;
    }
  }
}

export function applyAllCharactersPreset(model) {
  const c1 = model.chunks.get(1).values;
  for (const ch of CHARACTERS) {
    if (ch.unlockAch && ch.unlockAch < c1.length) c1[ch.unlockAch] = 1;
  }
}

export function applyMaxMachinesPreset(model, coherent = true) {
  const c2 = model.chunks.get(2).values;
  syncMachineMilestones(model, 20, 999, coherent);
  syncMachineMilestones(model, 115, 999, coherent);
  if (c2[21] < 99) c2[21] = 99; // Eden Tokens
}

export function syncMachineMilestones(model, counterIdx, coins, coherent = true) {
  const c1 = model.chunks.get(1).values;
  const c2 = model.chunks.get(2).values;
  const cleanCoins = coins >>> 0;
  if (counterIdx < c2.length) c2[counterIdx] = cleanCoins;

  const unlockedAchs = [];
  if (!coherent) return { unlockedAchs };

  if (counterIdx === 20) {
    for (const ms of DONATION_MILESTONES) {
      if (cleanCoins >= ms.coins && ms.achId < c1.length && !c1[ms.achId]) {
        c1[ms.achId] = 1;
        unlockedAchs.push(ms.achId);
      }
    }
  } else if (counterIdx === 115) {
    for (const ms of GREED_MILESTONES) {
      if (cleanCoins >= ms.coins && ms.achId < c1.length && !c1[ms.achId]) {
        c1[ms.achId] = 1;
        unlockedAchs.push(ms.achId);
      }
    }
    if (cleanCoins >= 1) {
      const c3 = model.chunks.get(3).values;
      const c6 = model.chunks.get(6).values;
      const c8 = model.chunks.get(8).values;
      for (let st = 1; st <= 7 && st < c3.length; st++) if (c3[st] < 1) c3[st] = 1;
      if (62 < c6.length) c6[62] = 1; // Ultra Greed
      if (21 < c8.length && c8[21] < 1) c8[21] = 1; // Ending 18 (Ultra Greed)
      ensureBestiaryKill(model, 406, 0);
    }
  }

  return { unlockedAchs };
}

export function applySpecialUnlock(model, def, enabled, coherent = true) {
  const c1 = model.chunks.get(1).values;
  const c2 = model.chunks.get(2).values;
  const c7 = model.chunks.get(7).values;

  if (def.achId < c1.length) c1[def.achId] = enabled ? 1 : 0;
  if (!enabled || !coherent) return;

  for (const aid of def.prereqAchs || []) {
    if (aid < c1.length) c1[aid] = 1;
  }
  for (const [charId, markId] of def.prereqMarks || []) {
    const idx = getMarkCounterIndex(charId, markId);
    if (idx < c2.length && c2[idx] === 0) {
      applyMarkWithCoherence(model, charId, markId, 1, true);
    }
  }
  for (const chId of def.prereqChallenges || []) {
    if (chId < c7.length) c7[chId] = 1;
  }
  for (const [counterIdx, minVal] of def.prereqCounters || []) {
    if (counterIdx < c2.length && c2[counterIdx] < minVal) {
      if (counterIdx === 20 || counterIdx === 115) {
        syncMachineMilestones(model, counterIdx, minVal, true);
      } else {
        c2[counterIdx] = minVal;
      }
    }
  }
}

export function applyCharacterUnlock(model, charId, enabled, coherent = true) {
  const ch = CHARACTERS[charId];
  if (!ch || ch.unlockAch === null) return;
  const c1 = model.chunks.get(1).values;
  const c2 = model.chunks.get(2).values;

  if (ch.unlockAch < c1.length) c1[ch.unlockAch] = enabled ? 1 : 0;
  if (!enabled || !coherent) return;

  if (charId === 4) { // ???
    c1[4] = 1; c1[33] = 1;
    if (c2[1] < 10) c2[1] = 10;
  } else if (charId === 9) { // Eden
    if (c2[21] < 5) c2[21] = 5;
  } else if (charId === 11) { // Lilith (Azazel -> Greed)
    c1[79] = 1;
    const idx = getMarkCounterIndex(7, 7);
    if (c2[idx] === 0) applyMarkWithCoherence(model, 7, 7, 1, true);
  } else if (charId === 12) { // Keeper
    syncMachineMilestones(model, 115, Math.max(c2[115] || 0, 999), true);
    if (251 < c1.length) c1[251] = 1;
  } else if (charId === 13) { // Apollyon
    if (c2[26] < 1) c2[26] = 1;
  } else if (charId === 15) { // Bethany
    c1[80] = 1; c1[34] = 1;
  } else if (charId === 16) { // Jacob & Esau
    c1[407] = 1;
    if (c2[491] < 1) c2[491] = 1;
  } else if (charId >= 17) { // Tainted characters
    c1[635] = 1; // A Strange Door (Home)
    c1[407] = 1; // A Secret Exit (Alt Path)
    const baseChar = CHARACTERS[charId - 17];
    if (baseChar && baseChar.unlockAch !== null) {
      c1[baseChar.unlockAch] = 1;
    }
  }
}

export function applyAllUpgradesPreset(model, coherent = true) {
  for (const upg of CHAR_UPGRADES) applySpecialUnlock(model, upg, true, coherent);
}

export function applyAllRoutesPreset(model, coherent = true) {
  for (const rt of ROUTE_UNLOCKS) {
    if (rt.repPlusOnly && !model.isRepPlus) continue;
    applySpecialUnlock(model, rt, true, coherent);
  }
}

// =====================================================================
// COHERENT BOSS KILL & PROGRESSION GRAPH (POST-IT, ENDINGS & BOSSES)
// =====================================================================
export const MARK_BOSS_DATA = {
  0:  { name: "Mom's Heart",     killCounter: 1,   stages: [7, 8], bosses: [8],      cutscenes: [4],      bestiary: [[78, 0]],  routeAchs: [4],         needsMom: true },
  1:  { name: "Isaac",           killCounter: 11,  stages: [10],   bosses: [39],     cutscenes: [16],     bestiary: [[102, 0]], routeAchs: [4],         needsMom: true },
  2:  { name: "Satan",           killCounter: 13,  stages: [10],   bosses: [24],     cutscenes: [15],     bestiary: [[84, 0]],  routeAchs: [4],         needsMom: true },
  3:  { name: "Boss Rush",       killCounter: 111, stages: [],     bosses: [],       cutscenes: [],       bestiary: [],         routeAchs: [],          needsMom: true },
  4:  { name: "??? (Blue Baby)", killCounter: 24,  stages: [11],   bosses: [40],     cutscenes: [17],     bestiary: [[102, 1]], routeAchs: [4, 57],     needsMom: true },
  5:  { name: "The Lamb",        killCounter: 25,  stages: [11],   bosses: [54],     cutscenes: [18],     bestiary: [[273, 0]], routeAchs: [4, 78],     needsMom: true },
  6:  { name: "Mega Satan",      killCounter: 26,  stages: [11],   bosses: [55],     cutscenes: [19],     bestiary: [[274, 0]], routeAchs: [4, 155],    needsMom: true },
  7:  { name: "Ultra Greed",     killCounter: null, stages: [1,2,3,4,5,6,7], bosses: [62], hardBosses: [71], cutscenes: [21], hardCutscenes: [23], bestiary: [[406, 0]], hardBestiary: [[406, 1]], routeAchs: [], hardRouteAchs: [341], needsMom: false },
  8:  { name: "Hush",            killCounter: 158, stages: [9],    bosses: [63],     cutscenes: [20],     bestiary: [[407, 0]], routeAchs: [4, 234],    needsMom: true },
  9:  { name: "Delirium",        killCounter: 187, stages: [12],   bosses: [70],     cutscenes: [22],     bestiary: [[412, 0]], routeAchs: [4, 234, 320], needsMom: true },
  10: { name: "Mother",          killCounter: 491, stages: [7, 8], bosses: [88],     cutscenes: [24],     bestiary: [[912, 0]], routeAchs: [4, 234, 407], needsMom: true },
  11: { name: "The Beast",       killCounter: 492, stages: [13],   bosses: [99, 100], cutscenes: [25, 26], bestiary: [[950, 0], [951, 0]], routeAchs: [4, 407, 635], needsMom: true },
};

// Build exact 357-rule Character × Mark -> Achievement map once from ACHIEVEMENTS (17×14 regular + 17×7 tainted)
export const CHAR_MARK_ACH_RULES = (() => {
  const regularNames = [
    [0, "Isaac"], [1, "Magdalene"], [2, "Cain"], [3, "Judas"], [4, "???"],
    [5, "Eve"], [6, "Samson"], [7, "Azazel"], [8, "Lazarus"], [9, "Eden"],
    [10, "The Lost"], [11, "Lilith"], [12, "Keeper"], [13, "Apollyon"],
    [14, "The Forgotten"], [15, "Bethany"], [16, "Jacob and Esau"],
  ];
  const taintedNames = [
    [17, "Tainted Isaac"], [18, "Tainted Magdalene"], [19, "Tainted Cain"], [20, "Tainted Judas"],
    [21, "Tainted ???"], [22, "Tainted Eve"], [23, "Tainted Samson"], [24, "Tainted Azazel"],
    [25, "Tainted Lazarus"], [26, "Tainted Eden"], [27, "Tainted Lost"], [28, "Tainted Lilith"],
    [29, "Tainted Keeper"], [30, "Tainted Apollyon"], [31, "Tainted Forgotten"],
    [32, "Tainted Bethany"], [33, "Tainted Jacob"],
  ];
  const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const byChar = Array.from({ length: 34 }, () => []);

  for (const [id, , ig, ulRaw] of ACHIEVEMENTS) {
    if (/Unlocked Challenge/i.test(ig)) continue;
    const ul = ulRaw.replace(/&#160;/g, " ").trim();
    if (/Challenge #|without dying|and unlock|times|different Characters|every character/i.test(ul)) continue;

    // Judas -> ??? (#77 The Left Hand: "Defeat Ultra Pride as any character, or ??? as Judas")
    if (id === 77) {
      byChar[3].push({ achId: 77, charId: 3, marks: [4], hardOnly: false });
      continue;
    }

    let matchedChar = null;
    for (const [cid, cname] of [...taintedNames, ...regularNames]) {
      const re = new RegExp(`\\bas ${escRe(cname)}(?:$|\\.|,|\\s+\\(|\\s+Defeat)`, "i");
      if (re.test(ul)) { matchedChar = cid; break; }
    }
    if (matchedChar === null) continue;

    if (matchedChar >= 17) {
      if (/Defeat Isaac, \?\?\?, Satan, and The Lamb/i.test(ul)) byChar[matchedChar].push({ achId: id, charId: matchedChar, marks: [1, 2, 4, 5], hardOnly: false });
      else if (/Defeat Hush and Boss Rush/i.test(ul)) byChar[matchedChar].push({ achId: id, charId: matchedChar, marks: [3, 8], hardOnly: false });
      else if (/Defeat Ultra Greedier/i.test(ul)) byChar[matchedChar].push({ achId: id, charId: matchedChar, marks: [7], hardOnly: true });
      else if (/Defeat Mega Satan/i.test(ul)) byChar[matchedChar].push({ achId: id, charId: matchedChar, marks: [6], hardOnly: false });
      else if (/Defeat Delirium/i.test(ul)) byChar[matchedChar].push({ achId: id, charId: matchedChar, marks: [9], hardOnly: false });
      else if (/Defeat Mother/i.test(ul)) byChar[matchedChar].push({ achId: id, charId: matchedChar, marks: [10], hardOnly: false });
      else if (/Defeat The Beast/i.test(ul)) byChar[matchedChar].push({ achId: id, charId: matchedChar, marks: [11], hardOnly: false });
    } else {
      if (/Earn all (?:12 )?Hard mode Completion Marks|Earn all 12 Completion Marks on Hard/i.test(ul)) {
        byChar[matchedChar].push({ achId: id, charId: matchedChar, marks: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], hardOnly: true });
      } else if (/Defeat Mom's Heart(?: or It Lives!)? on Hard mode/i.test(ul)) {
        // Repentance swap: #172 Wrapped Baby = Lazarus (8), #173 Begotten Baby = Azazel (7)
        const cid = id === 172 ? 8 : (id === 173 ? 7 : matchedChar);
        byChar[cid].push({ achId: id, charId: cid, marks: [0], hardOnly: true });
      } else if (/Complete (?:the )?Boss Rush/i.test(ul)) byChar[matchedChar].push({ achId: id, charId: matchedChar, marks: [3], hardOnly: false });
      else if (/Defeat Mega Satan/i.test(ul)) byChar[matchedChar].push({ achId: id, charId: matchedChar, marks: [6], hardOnly: false });
      else if (/Defeat Ultra Greedier/i.test(ul)) byChar[matchedChar].push({ achId: id, charId: matchedChar, marks: [7], hardOnly: true });
      else if (/Defeat Ultra Greed\b/i.test(ul)) byChar[matchedChar].push({ achId: id, charId: matchedChar, marks: [7], hardOnly: false });
      else if (/Defeat Hush/i.test(ul)) byChar[matchedChar].push({ achId: id, charId: matchedChar, marks: [8], hardOnly: false });
      else if (/Defeat Delirium/i.test(ul)) byChar[matchedChar].push({ achId: id, charId: matchedChar, marks: [9], hardOnly: false });
      else if (/Defeat Mother/i.test(ul)) byChar[matchedChar].push({ achId: id, charId: matchedChar, marks: [10], hardOnly: false });
      else if (/Defeat The Beast/i.test(ul)) byChar[matchedChar].push({ achId: id, charId: matchedChar, marks: [11], hardOnly: false });
      else if (/Defeat The Lamb/i.test(ul)) byChar[matchedChar].push({ achId: id, charId: matchedChar, marks: [5], hardOnly: false });
      else if (/Defeat Satan/i.test(ul)) byChar[matchedChar].push({ achId: id, charId: matchedChar, marks: [2], hardOnly: false });
      else if (/(?:Defeat|Beat) \?\?\?/i.test(ul)) byChar[matchedChar].push({ achId: id, charId: matchedChar, marks: [4], hardOnly: false });
      else if (/Defeat Isaac/i.test(ul)) byChar[matchedChar].push({ achId: id, charId: matchedChar, marks: [1], hardOnly: false });
    }
  }
  return byChar;
})();

function ensureBestiaryKill(model, entityId, variant) {
  const subs = model.chunks.get(11).subMaps;
  const k = bestiaryKey(entityId, variant);
  if ((subs[1].get(k) || 0) < 1) subs[1].set(k, 1);
  if ((subs[2].get(k) || 0) < 1) subs[2].set(k, 1);
}

function ensureMomFootProgress(model) {
  const c1 = model.chunks.get(1).values;
  const c3 = model.chunks.get(3).values;
  const c6 = model.chunks.get(6).values;
  const c8 = model.chunks.get(8).values;
  if (4 < c1.length) c1[4] = 1; // The Womb
  for (let s = 1; s <= 6 && s < c3.length; s++) if (c3[s] < 1) c3[s] = 1;
  if (6 < c6.length) c6[6] = 1; // Boss #6 Mom
  if (2 < c8.length && c8[2] < 1) c8[2] = 1; // Credits
  if (3 < c8.length && c8[3] < 1) c8[3] = 1; // Epilogue (Mom)
  ensureBestiaryKill(model, 45, 0); // Mom (45.0)
}

function syncSingleBossMarkWorld(model, markId, isHard) {
  const info = MARK_BOSS_DATA[markId];
  const unlockedAchs = [];
  if (!info) return unlockedAchs;
  const c1 = model.chunks.get(1).values;
  const c2 = model.chunks.get(2).values;
  const c3 = model.chunks.get(3).values;
  const c6 = model.chunks.get(6).values;
  const c8 = model.chunks.get(8).values;

  if (info.needsMom) ensureMomFootProgress(model);

  // Greedier Mode requires Greed Machine >= 500 coins (+ all prior Greed Machine unlocks!)
  if (markId === 7 && isHard) {
    const targetCoins = Math.max(c2[115] || 0, 500);
    const ms = syncMachineMilestones(model, 115, targetCoins, true);
    for (const aid of ms.unlockedAchs) unlockedAchs.push(aid);
  }

  for (const aid of info.routeAchs) if (aid < c1.length) c1[aid] = 1;
  if (isHard && info.hardRouteAchs) {
    for (const aid of info.hardRouteAchs) if (aid < c1.length) c1[aid] = 1;
  }

  if (info.killCounter !== null && info.killCounter < c2.length && c2[info.killCounter] < 1) {
    c2[info.killCounter] = 1;
  }
  for (const st of info.stages) if (st < c3.length && c3[st] < 1) c3[st] = 1;

  for (const bid of info.bosses) if (bid < c6.length) c6[bid] = 1;
  if (markId === 0 && c1[34] && 25 < c6.length) c6[25] = 1; // It Lives if unlocked
  if (isHard && info.hardBosses) {
    for (const bid of info.hardBosses) if (bid < c6.length) c6[bid] = 1;
  }

  for (const cid of info.cutscenes) if (cid < c8.length && c8[cid] < 1) c8[cid] = 1;
  if (isHard && info.hardCutscenes) {
    for (const cid of info.hardCutscenes) if (cid < c8.length && c8[cid] < 1) c8[cid] = 1;
  }

  for (const [eid, v] of info.bestiary) ensureBestiaryKill(model, eid, v);
  if (isHard && info.hardBestiary) {
    for (const [eid, v] of info.hardBestiary) ensureBestiaryKill(model, eid, v);
  }

  return unlockedAchs;
}

// Returns ordered prerequisite mark IDs on charId's Post-It before markId
export function getMarkPrerequisiteMarks(model, charId, markId, requiredBits = 1) {
  const c2 = model.chunks.get(2).values;
  const hasBits = (m) => ((c2[getMarkCounterIndex(charId, m)] || 0) & requiredBits) === requiredBits;

  switch (markId) {
    case 0: return [];          // Mom's Heart
    case 1: return [0];         // Isaac: Mom's Heart -> Isaac
    case 2: return [0];         // Satan: Mom's Heart -> Satan
    case 3: return [];          // Boss Rush: Depths II after Mom
    case 4: return [0, 1];      // Blue Baby: Mom's Heart -> Isaac -> Blue Baby
    case 5: return [0, 2];      // The Lamb: Mom's Heart -> Satan -> The Lamb
    case 6: {                   // Mega Satan: via Chest (0->1) or Dark Room (0->2)
      if ((hasBits(2) || hasBits(5)) && !hasBits(1)) return [0, 2];
      return [0, 1];
    }
    case 7: return [];          // Greed / Greedier (separate mode)
    case 8: return [0];         // Hush: Mom's Heart -> Hush
    case 9: {                   // Delirium (The Void): reuse existing Void-portal boss or guaranteed Hush
      if (hasBits(8)) return [0, 8];
      if (hasBits(4)) return [0, 1, 4];
      if (hasBits(5)) return [0, 2, 5];
      if (hasBits(6)) return hasBits(2) ? [0, 2, 6] : [0, 1, 6];
      if (hasBits(1)) return [0, 1];
      if (hasBits(2)) return [0, 2];
      return [0, 8];
    }
    case 10: return [];         // Mother: Alt Path (Downpour -> Mines -> Mausoleum Mom -> Corpse)
    case 11: return [];         // The Beast: Home Ascent (Depths II Mom -> Strange Door -> Dogma -> Beast)
    default: return [];
  }
}

export function getMarkPathNames(model, charId, markId, requiredBits = 1) {
  const info = MARK_BOSS_DATA[markId];
  if (!info) return [];
  if (markId === 7) {
    return (requiredBits & (2 | 8))
      ? ["Greed Machine (500)", "Ultra Greedier"]
      : ["Greed Mode (Ultra Greed)"];
  }
  const prereqs = getMarkPrerequisiteMarks(model, charId, markId, requiredBits);
  const names = [];
  if (info.needsMom) names.push("Mom");
  for (const pm of prereqs) names.push(MARKS[pm].name);
  if (markId === 11) names.push("Dogma");
  names.push(MARKS[markId].name);
  return names;
}

export function applyMarkWithCoherence(model, charId, markId, nextVal, coherent = true) {
  const c1 = model.chunks.get(1).values;
  const c2 = model.chunks.get(2).values;
  const idx = getMarkCounterIndex(charId, markId);
  const prevVal = c2[idx] || 0;
  let cleanNext = nextVal >>> 0;

  // In Coherent Mode on Rep+, keep mark bitmasks aligned with real in-game states [0, 1, 3, 5, 15]
  if (coherent && model.isRepPlus) {
    const added = cleanNext & ~prevVal;
    const removed = prevVal & ~cleanNext;
    if (added & 8) cleanNext |= (1 | 2 | 4 | 8);       // Online Hard/Greedier implies all lower modes
    else if (added & 4) cleanNext |= (1 | 4);          // Online Normal/Greed implies Solo Normal/Greed
    else if (added & 2) cleanNext |= (1 | 2);          // Solo Hard/Greedier implies Solo Normal/Greed
    if (removed & 1) cleanNext = 0;                    // Clearing Solo Normal/Greed clears Hard & Online
    else if (removed & 2) cleanNext &= ~8;             // Clearing Solo Hard/Greedier clears Online Hard/Greedier
    else if (removed & 4) cleanNext &= ~8;             // Clearing Online Normal/Greed clears Online Hard/Greedier
  }

  c2[idx] = cleanNext;

  const result = { pathNames: [], addedMarks: [], clearedMarks: [], unlockedAchs: [] };
  if (!coherent) return result;

  const addedBits = cleanNext & ~prevVal;
  const removedBits = prevVal & ~cleanNext;

  // 1. Upward coherence when adding / upgrading completion bits
  if (addedBits !== 0) {
    // Ensure character itself is unlocked
    const ch = CHARACTERS[charId];
    if (ch && ch.unlockAch !== null && !c1[ch.unlockAch]) {
      applyCharacterUnlock(model, charId, true, true);
    }

    const prereqs = getMarkPrerequisiteMarks(model, charId, markId, addedBits);
    const isHard = Boolean(cleanNext & (2 | 8));

    // Propagate bits up to every prerequisite boss on this character's Post-It
    for (const pm of prereqs) {
      const pIdx = getMarkCounterIndex(charId, pm);
      const before = c2[pIdx] || 0;
      const after = (before | addedBits) >>> 0;
      if (after !== before) {
        c2[pIdx] = after;
        result.addedMarks.push(pm);
      }
    }

    // Sync world progression (route unlocks, Greed Machine >= 500 for Greedier, kill counters, stages, bosses, cutscenes, bestiary)
    for (const m of [...prereqs, markId]) {
      const mVal = c2[getMarkCounterIndex(charId, m)] || 0;
      const mHard = Boolean(mVal & (2 | 8)) || (m === markId && isHard);
      const extraAchs = syncSingleBossMarkWorld(model, m, mHard);
      for (const aid of extraAchs) if (!result.unlockedAchs.includes(aid)) result.unlockedAchs.push(aid);
    }
    // Mega Satan also needs Polaroid (Chest) or Negative (Dark Room) matching chosen branch
    if (markId === 6) {
      if (prereqs.includes(2)) { if (78 < c1.length) c1[78] = 1; }
      else { if (57 < c1.length) c1[57] = 1; }
    }

    // Sync all satisfied character × mark achievement unlocks in Chunk #1
    for (const rule of CHAR_MARK_ACH_RULES[charId] || []) {
      if (rule.achId >= c1.length || c1[rule.achId]) continue;
      const ok = rule.marks.every((m) => {
        const d = decodeMark(c2[getMarkCounterIndex(charId, m)] || 0);
        return rule.hardOnly ? (d.soloHard || d.onlineHard) : d.raw > 0;
      });
      if (ok) {
        c1[rule.achId] = 1;
        if (!result.unlockedAchs.includes(rule.achId)) result.unlockedAchs.push(rule.achId);
      }
    }

    result.pathNames = getMarkPathNames(model, charId, markId, cleanNext);
  }

  // 2. Downward cascade when clearing / downgrading bits so no child mark outranks its parent
  if (removedBits !== 0) {
    const enforce = (child, allowedMask) => {
      const ci = getMarkCounterIndex(charId, child);
      const before = c2[ci] || 0;
      const after = (before & allowedMask) >>> 0;
      if (after !== before) {
        c2[ci] = after;
        if (!result.clearedMarks.includes(child)) result.clearedMarks.push(child);
        return true;
      }
      return false;
    };
    let changed = true;
    while (changed) {
      changed = false;
      const v0 = c2[getMarkCounterIndex(charId, 0)] || 0;
      const v1 = c2[getMarkCounterIndex(charId, 1)] || 0;
      const v2 = c2[getMarkCounterIndex(charId, 2)] || 0;
      if (enforce(1, v0)) changed = true;
      if (enforce(2, v0)) changed = true;
      if (enforce(8, v0)) changed = true;
      if (enforce(9, v0)) changed = true;
      if (enforce(4, v1)) changed = true;
      if (enforce(5, v2)) changed = true;
      if (enforce(6, v1 | v2)) changed = true;
    }
  }

  return result;
}

// Coherent Chunk #8 Cutscene / Ending toggle (syncs prerequisite endings, bosses, stages & bestiary)
const CUTSCENE_CHAIN_MARKS = {
  3:  [],               // Epilogue (Mom)
  4:  [0], 5: [0], 6: [0], 7: [0], 8: [0], 9: [0], 10: [0], 11: [0], 12: [0], 13: [0], 14: [0],
  15: [0, 2],           // Ending 12 — Satan
  16: [0, 1],           // Ending 13 — Isaac
  17: [0, 1, 4],        // Ending 14 — Blue Baby (Chest)
  18: [0, 2, 5],        // Ending 15 — The Lamb (Dark Room)
  19: [0, 1, 6],        // Ending 16 — Mega Satan
  20: [0, 8],           // Ending 17 — Hush
  21: [7],              // Ending 18 — Ultra Greed
  22: [0, 8, 9],        // Ending 20 — Delirium (Void)
  23: [7],              // Ending 19 — Ultra Greedier (Hard)
  24: [10],             // Ending 21 — Mother
  26: [11],             // Final Ending (The Beast)
};

export function applyCutsceneWithCoherence(model, cutsceneIdx, nextVal, coherent = true) {
  const c8 = model.chunks.get(8).values;
  const cleanNext = nextVal >>> 0;
  if (cutsceneIdx < c8.length) c8[cutsceneIdx] = cleanNext;
  if (!coherent || cleanNext === 0) return;

  if (cutsceneIdx >= 3) {
    if (2 < c8.length && c8[2] < 1) c8[2] = 1;
    if (cutsceneIdx !== 21 && cutsceneIdx !== 23) ensureMomFootProgress(model);
  }
  if (cutsceneIdx === 25) {
    // Dogma only (without forcing The Beast kill)
    const c1 = model.chunks.get(1).values;
    const c3 = model.chunks.get(3).values;
    const c6 = model.chunks.get(6).values;
    for (const aid of [4, 407, 635]) if (aid < c1.length) c1[aid] = 1;
    if (13 < c3.length && c3[13] < 1) c3[13] = 1;
    if (99 < c6.length) c6[99] = 1;
    ensureBestiaryKill(model, 950, 0);
    return;
  }
  const chain = CUTSCENE_CHAIN_MARKS[cutsceneIdx];
  if (chain) {
    const isHard = cutsceneIdx === 23;
    for (const m of chain) syncSingleBossMarkWorld(model, m, isHard);
  }
}

// Coherent Chunk #6 Story Boss Encounter toggle
const STORY_BOSS_PREREQS = {
  8:   [6],             // Mom's Heart <- Mom
  25:  [6, 8],          // It Lives <- Mom, Mom's Heart
  24:  [6, 8],          // Satan <- Mom, Mom's Heart
  39:  [6, 8],          // Isaac <- Mom, Mom's Heart
  40:  [6, 8, 39],      // Blue Baby <- Mom, Mom's Heart, Isaac
  54:  [6, 8, 24],      // The Lamb <- Mom, Mom's Heart, Satan
  55:  [6, 8, 39],      // Mega Satan <- Mom, Mom's Heart, Isaac
  63:  [6, 8],          // Hush <- Mom, Mom's Heart
  70:  [6, 8, 63],      // Delirium <- Mom, Mom's Heart, Hush
  71:  [62],            // Ultra Greedier <- Ultra Greed
  88:  [6],             // Mother <- Mom (Alt Path)
  99:  [6],             // Dogma <- Mom (Home)
  100: [6, 99],         // The Beast <- Mom, Dogma
};

export function applyBossEncounterWithCoherence(model, bossId, nextVal, coherent = true) {
  const c6 = model.chunks.get(6).values;
  const val = nextVal ? 1 : 0;
  if (bossId < c6.length) c6[bossId] = val;
  if (!coherent || !val) return;
  for (const pre of STORY_BOSS_PREREQS[bossId] || []) {
    if (pre < c6.length) c6[pre] = 1;
  }
}

// Coherent Challenge toggle: marks challenge done in Chunk #7 AND unlocks its reward secret in Chunk #1
export function applyChallengeWithCoherence(model, challengeId, completed, coherent = true) {
  const c1 = model.chunks.get(1).values;
  const c7 = model.chunks.get(7).values;
  const val = completed ? 1 : 0;
  if (challengeId >= 1 && challengeId < c7.length) c7[challengeId] = val;
  let unlockedAch = null;
  if (val && coherent) {
    const achId = CHALLENGE_ACH_IDS[challengeId - 1];
    if (achId && achId < c1.length && !c1[achId]) {
      c1[achId] = 1;
      unlockedAch = achId;
    }
  }
  return { unlockedAch };
}

// Lookup exact Character × Mark unlock rewards for Post-It Inspector
export function getMarkRewardsForChar(charId, markId) {
  const rules = CHAR_MARK_ACH_RULES[charId] || [];
  const direct = [];
  let capstone = null;
  for (const r of rules) {
    const ach = ACHIEVEMENTS[r.achId - 1];
    const name = ach ? ach[1] : `Secret #${r.achId}`;
    if (r.marks.length === 12) {
      capstone = { achId: r.achId, name, hardOnly: true, marks: r.marks };
    } else if (r.marks.includes(markId)) {
      direct.push({
        achId: r.achId,
        name,
        hardOnly: !!r.hardOnly,
        groupedMarks: r.marks.length > 1 ? r.marks : null,
      });
    }
  }
  // Put Greed (normal) before Greedier (hardOnly) for clarity
  direct.sort((a, b) => Number(a.hardOnly) - Number(b.hardOnly));
  return { direct, capstone };
}

// Authentic Binding of Isaac Save File Portrait / Rank
export function getSaveRank(model) {
  const c1 = model.chunks.get(1).values;
  if (c1[637]) return { achId: 637, spriteRel: "achievements/637.png", labelEn: "Dead God!", labelFr: "Dead God!", tier: "gold", isDeadGod: true };
  if (c1[339]) return { achId: 339, spriteRel: "achievements/339.png", labelEn: "1,000,000%", labelFr: "1 000 000 %", tier: "gold", isDeadGod: false };
  if (c1[235]) return { achId: 235, spriteRel: "achievements/235.png", labelEn: "1001%", labelFr: "1001 %", tier: "gold", isDeadGod: false };
  if (c1[84])  return { achId: 84,  spriteRel: "achievements/84.png",  labelEn: "Real Platinum God!", labelFr: "Real Platinum God!", tier: "gold", isDeadGod: false };
  if (c1[69])  return { achId: 69,  spriteRel: "achievements/69.png",  labelEn: "Platinum God!", labelFr: "Platinum God!", tier: "gold", isDeadGod: false };
  if (c1[41])  return { achId: 41,  spriteRel: "achievements/41.png",  labelEn: "Golden God!", labelFr: "Golden God!", tier: "gold", isDeadGod: false };
  if (c1[635]) return { achId: 635, spriteRel: "achievements/635.png", labelEn: "Home Unlocked", labelFr: "Route Home débloquée", tier: "accent", isDeadGod: false };
  if (c1[407]) return { achId: 407, spriteRel: "achievements/407.png", labelEn: "Alt Path Unlocked", labelFr: "Alt Path débloqué", tier: "accent", isDeadGod: false };
  if (c1[57] && c1[78]) return { achId: 57, spriteRel: "achievements/57.png", labelEn: "Polaroid & Negative", labelFr: "Polaroid & Negative", tier: "ok", isDeadGod: false };
  if (c1[34])  return { achId: 34,  spriteRel: "achievements/34.png",  labelEn: "It Lives!", labelFr: "It Lives!", tier: "ok", isDeadGod: false };
  if (c1[4])   return { achId: 4,   spriteRel: "achievements/4.png",   labelEn: "The Womb", labelFr: "The Womb", tier: "ok", isDeadGod: false };
  return { achId: null, spriteRel: "characters/Isaac.png", labelEn: "Fresh Run", labelFr: "Nouvelle partie", tier: "", isDeadGod: false };
}

// Human-readable diff between originally loaded save and current edited model
export function computeHumanDiff(origModel, curModel) {
  const diff = {
    versionChanged: origModel.isRepPlus !== curModel.isRepPlus,
    secretsAdded: [], secretsRemoved: [],
    marksChanged: [],
    itemsAdded: 0, itemsRemoved: 0,
    challengesAdded: [], challengesRemoved: [],
    donationBefore: origModel.chunks.get(2).values[20] || 0,
    donationAfter: curModel.chunks.get(2).values[20] || 0,
    greedBefore: origModel.chunks.get(2).values[115] || 0,
    greedAfter: curModel.chunks.get(2).values[115] || 0,
    endingsAdded: [], endingsRemoved: [],
    bossesChanged: 0, bestiaryChanged: 0, seedsChanged: 0, stagesChanged: 0, otherCountersChanged: 0,
  };

  // Chunk 1: Secrets
  const o1 = origModel.chunks.get(1).values, n1 = curModel.chunks.get(1).values;
  const max1 = Math.max(o1.length, n1.length);
  for (let i = 1; i < max1; i++) {
    const a = !!(o1[i] || 0), b = !!(n1[i] || 0);
    if (!a && b) diff.secretsAdded.push(i);
    else if (a && !b) diff.secretsRemoved.push(i);
  }

  // Chunk 2: Post-It marks & other counters
  const o2 = origModel.chunks.get(2).values, n2 = curModel.chunks.get(2).values;
  const markIndices = new Set([20, 115]);
  for (let c = 0; c < 34; c++) {
    for (let m = 0; m < 12; m++) {
      const idx = getMarkCounterIndex(c, m);
      markIndices.add(idx);
      const a = o2[idx] || 0, b = n2[idx] || 0;
      if (a !== b) diff.marksChanged.push({ charId: c, markId: m, before: a, after: b });
    }
  }
  const max2 = Math.max(o2.length, n2.length);
  for (let i = 0; i < max2; i++) {
    if (!markIndices.has(i) && (o2[i] || 0) !== (n2[i] || 0)) diff.otherCountersChanged++;
  }

  // Chunk 4: Collectibles
  const o4 = origModel.chunks.get(4).values, n4 = curModel.chunks.get(4).values;
  for (const [id] of ITEMS) {
    const a = !!(o4[id] || 0), b = !!(n4[id] || 0);
    if (!a && b) diff.itemsAdded++;
    else if (a && !b) diff.itemsRemoved++;
  }

  // Chunk 7: Challenges
  const o7 = origModel.chunks.get(7).values, n7 = curModel.chunks.get(7).values;
  for (let i = 1; i <= 45; i++) {
    const a = !!(o7[i] || 0), b = !!(n7[i] || 0);
    if (!a && b) diff.challengesAdded.push(i);
    else if (a && !b) diff.challengesRemoved.push(i);
  }

  // Chunk 8: Endings / Cutscenes
  const o8 = origModel.chunks.get(8).values, n8 = curModel.chunks.get(8).values;
  for (let i = 1; i < Math.max(o8.length, n8.length); i++) {
    const a = (o8[i] || 0) > 0, b = (n8[i] || 0) > 0;
    if (!a && b) diff.endingsAdded.push(i);
    else if (a && !b) diff.endingsRemoved.push(i);
  }

  // Chunk 6: Bosses
  const o6 = origModel.chunks.get(6).values, n6 = curModel.chunks.get(6).values;
  for (let i = 1; i < Math.max(o6.length, n6.length); i++) {
    if (!!(o6[i] || 0) !== !!(n6[i] || 0)) diff.bossesChanged++;
  }

  // Chunk 10: Special Seeds
  const o10 = origModel.chunks.get(10).values, n10 = curModel.chunks.get(10).values;
  for (let i = 1; i < Math.max(o10.length, n10.length); i++) {
    if (!!(o10[i] || 0) !== !!(n10[i] || 0)) diff.seedsChanged++;
  }

  // Chunk 11: Bestiary
  const ob = origModel.chunks.get(11).subMaps, nb = curModel.chunks.get(11).subMaps;
  const bestKeys = new Set();
  for (const s of [1, 2, 3, 4]) {
    for (const k of ob[s].keys()) bestKeys.add(k);
    for (const k of nb[s].keys()) bestKeys.add(k);
  }
  for (const k of bestKeys) {
    if ([1, 2, 3, 4].some((s) => (ob[s].get(k) || 0) !== (nb[s].get(k) || 0))) diff.bestiaryChanged++;
  }

  // Chunk 12: Stages
  const o12 = origModel.chunks.get(12)?.values, n12 = curModel.chunks.get(12)?.values;
  if (o12 && n12) {
    for (let i = 0; i < Math.max(o12.length, n12.length); i++) {
      if ((o12[i] || 0) !== (n12[i] || 0)) diff.stagesChanged++;
    }
  }

  diff.totalGroups =
    Number(diff.versionChanged) +
    Number(diff.secretsAdded.length + diff.secretsRemoved.length > 0) +
    Number(diff.marksChanged.length > 0) +
    Number(diff.itemsAdded + diff.itemsRemoved > 0) +
    Number(diff.challengesAdded.length + diff.challengesRemoved.length > 0) +
    Number(diff.donationBefore !== diff.donationAfter) +
    Number(diff.greedBefore !== diff.greedAfter) +
    Number(diff.endingsAdded.length + diff.endingsRemoved.length > 0) +
    Number(diff.bossesChanged > 0) +
    Number(diff.bestiaryChanged > 0) +
    Number(diff.seedsChanged > 0) +
    Number(diff.stagesChanged > 0) +
    Number(diff.otherCountersChanged > 0);

  return diff;
}

export function countByteDiffs(originalBytes, currentBytes) {
  if (!originalBytes || !originalBytes.length) return 0;
  const max = Math.max(originalBytes.length, currentBytes.length);
  const min = Math.min(originalBytes.length, currentBytes.length);
  let diffs = max - min;
  // Ignore trailing 4 checksum bytes when counting content diffs
  const checkEnd = Math.max(0, min - 4);
  for (let i = 0; i < checkEnd; i++) {
    if (originalBytes[i] !== currentBytes[i]) diffs++;
  }
  return diffs;
}

export function exportSaveSnapshot(model) {
  const c1 = model.chunks.get(1).values;
  const c2 = model.chunks.get(2).values;
  const c4 = model.chunks.get(4).values;
  const c7 = model.chunks.get(7).values;
  const best = model.chunks.get(11).subMaps;

  const marks = {};
  for (const ch of CHARACTERS) {
    marks[ch.name] = Array.from({ length: 12 }, (_, m) => c2[getMarkCounterIndex(ch.id, m)] || 0);
  }

  return JSON.stringify(
    {
      format: model.magic.trim(),
      filename: model.filename,
      headerReserved: model.headerReserved,
      achievements: [...c1],
      counters: [...c2],
      levelCounters: [...model.chunks.get(3).values],
      collectibles: [...c4],
      minibosses: [...model.chunks.get(5).values],
      bosses: [...model.chunks.get(6).values],
      challenges: [...c7],
      cutscenes: [...model.chunks.get(8).values],
      settings: [...model.chunks.get(9).values],
      specialSeeds: [...model.chunks.get(10).values],
      bestiary: {
        encounters: [...best[1].entries()],
        kills: [...best[2].entries()],
        hits: [...best[3].entries()],
        deaths: [...best[4].entries()],
      },
      chunk12: model.chunks.has(12) ? [...model.chunks.get(12).values] : null,
      trailingBytes: [...model.trailingBytes],
      _readableMarks: marks,
    },
    null,
    2
  );
}

export function importSaveSnapshot(jsonText) {
  const obj = JSON.parse(jsonText);
  const isRepPlus = obj.format === "ISAACNGSAVE10R";
  const model = createFreshSave(isRepPlus ? "rep+" : "rep");
  if (obj.filename) model.filename = obj.filename;
  if (Number.isInteger(obj.headerReserved)) model.headerReserved = obj.headerReserved >>> 0;

  const copyArr = (chunkId, arr, is32) => {
    if (!Array.isArray(arr)) return;
    const vals = is32 ? new Uint32Array(arr.map((x) => x >>> 0)) : new Uint8Array(arr.map((x) => x & 0xFF));
    model.chunks.set(chunkId, {
      type: chunkId,
      headerSize: (chunkId === 1 || chunkId === 12) ? vals.length : vals.length * 4,
      count: vals.length,
      esize: is32 ? 4 : 1,
      values: vals,
    });
  };
  copyArr(1, obj.achievements, false);
  copyArr(2, obj.counters, true);
  copyArr(3, obj.levelCounters, true);
  copyArr(4, obj.collectibles, false);
  copyArr(5, obj.minibosses, false);
  copyArr(6, obj.bosses, false);
  copyArr(7, obj.challenges, false);
  copyArr(8, obj.cutscenes, true);
  copyArr(9, obj.settings, true);
  copyArr(10, obj.specialSeeds, false);
  if (obj.bestiary) {
    const ch11 = model.chunks.get(11);
    ch11.subMaps = {
      1: new Map(obj.bestiary.encounters || []),
      2: new Map(obj.bestiary.kills || []),
      3: new Map(obj.bestiary.hits || []),
      4: new Map(obj.bestiary.deaths || []),
    };
  }
  if (Array.isArray(obj.chunk12)) copyArr(12, obj.chunk12, false);
  if (Array.isArray(obj.trailingBytes)) model.trailingBytes = new Uint8Array(obj.trailingBytes);

  const { bytes, checksum, chunkMeta } = serializeSave(model);
  model.storedChecksum = checksum;
  model.computedChecksum = checksum;
  model.chunkMeta = chunkMeta;
  model.originalBytes = bytes.slice();
  return model;
}
