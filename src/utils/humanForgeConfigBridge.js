// Pure, storage-safe bridge between StyleStudio's avatarProfile and HumanForge HumanConfig.
// - Strictly sanitizes humanForgeConfig so URIs, base64, or huge blobs are never persisted.
// - Maps legacy StyleStudio 2D presets to clean HumanForge defaults when humanForgeConfig is absent.

export const HUMANFORGE_ASSETS_URL =
  'https://cdn.jsdelivr.net/gh/abdulrehman043/humanforge@v0.9.0/assets/human';

export const HUMANFORGE_EDITOR_OPTIONS = {
  gender: 'female',
  sections: ['hair', 'skin', 'eyes', 'face', 'brows', 'nose', 'mouth', 'body'],
  optional: { shoes: true },
  detailRange: 0.75,
};

// Real HumanForge detail target IDs for face shape presets (verified in HumanForgeSpike).
export const FACE_SHAPE_IDS = ['headOval', 'headRound', 'headSquare', 'headHeart'];

export const FACE_SHAPE_PRESETS = [
  { id: 'balanced', label: 'Balanced', subtitle: 'Natural', targetId: null },
  { id: 'headOval', label: 'Oval Face', subtitle: 'Soft Taper', targetId: 'headOval' },
  { id: 'headRound', label: 'Round Face', subtitle: 'Full Cheeks', targetId: 'headRound' },
  { id: 'headSquare', label: 'Square Face', subtitle: 'Defined Jaw', targetId: 'headSquare' },
  { id: 'headHeart', label: 'Heart Face', subtitle: 'Tapered Chin', targetId: 'headHeart' },
];

const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;
const SAFE_ID_RE = /^[A-Za-z0-9._-]{1,80}$/;

const NUMERIC_CONFIG_KEYS = [
  'gender',
  'age',
  'muscle',
  'weight',
  'height',
  'proportions',
  'cupSize',
  'firmness',
  'breast',
  'breastFirmness',
  'african',
  'asian',
  'caucasian',
];

const STRING_ID_CONFIG_KEYS = [
  'skin',
  'eyes',
  'hair',
  'eyebrows',
  'eyelashes',
  'beard',
  'makeup',
  'glasses',
  'hat',
];

const COLOR_CONFIG_KEYS = [
  'hairColor',
  'skinTint',
  'eyeColor',
  'skinColor',
  'eyebrowColor',
  'lipColor',
];

const MAX_DETAIL_KEYS = 120;
const MAX_CLOTHES_ITEMS = 8;
const MAX_GARMENT_COLOR_KEYS = 8;

function isUnsafeString(val) {
  if (typeof val !== 'string') return true;
  const lower = val.trim().toLowerCase();
  return (
    lower.startsWith('data:') ||
    lower.startsWith('file://') ||
    lower.startsWith('http://') ||
    lower.startsWith('https://') ||
    lower.startsWith('content://') ||
    lower.length > 100
  );
}

/**
 * Strictly sanitizes a HumanForge HumanConfig object for safe AsyncStorage persistence.
 * Returns null if the input is null/invalid or contains no valid whitelisted fields.
 */
export function sanitizeHumanForgeConfig(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }

  const out = {};

  for (const key of NUMERIC_CONFIG_KEYS) {
    const v = raw[key];
    if (typeof v === 'number' && Number.isFinite(v)) {
      out[key] = Math.max(-2, Math.min(2, Math.round(v * 10000) / 10000));
    }
  }

  for (const key of STRING_ID_CONFIG_KEYS) {
    const v = raw[key];
    if (v === null) {
      out[key] = null;
    } else if (typeof v === 'string' && !isUnsafeString(v) && SAFE_ID_RE.test(v.trim())) {
      out[key] = v.trim();
    }
  }

  // Backward compatibility: preserve legacy string gender ('female'/'male') if numeric gender was not provided
  if (
    out.gender === undefined &&
    typeof raw.gender === 'string' &&
    !isUnsafeString(raw.gender) &&
    SAFE_ID_RE.test(raw.gender.trim())
  ) {
    out.gender = raw.gender.trim();
  }

  for (const key of COLOR_CONFIG_KEYS) {
    const v = raw[key];
    if (typeof v === 'string' && HEX_COLOR_RE.test(v.trim())) {
      out[key] = v.trim().toLowerCase();
    }
  }

  if (Array.isArray(raw.clothes)) {
    const cleanClothes = [];
    const seen = new Set();
    for (const item of raw.clothes) {
      if (cleanClothes.length >= MAX_CLOTHES_ITEMS) break;
      if (typeof item === 'string' && !isUnsafeString(item) && SAFE_ID_RE.test(item.trim())) {
        const id = item.trim();
        if (!seen.has(id)) {
          seen.add(id);
          cleanClothes.push(id);
        }
      }
    }
    out.clothes = cleanClothes;
  }

  if (raw.garmentColors && typeof raw.garmentColors === 'object' && !Array.isArray(raw.garmentColors)) {
    const cleanGarmentColors = {};
    let count = 0;
    for (const [k, v] of Object.entries(raw.garmentColors)) {
      if (count >= MAX_GARMENT_COLOR_KEYS) break;
      if (SAFE_ID_RE.test(k) && typeof v === 'string' && HEX_COLOR_RE.test(v.trim())) {
        cleanGarmentColors[k] = v.trim().toLowerCase();
        count += 1;
      }
    }
    if (count > 0) {
      out.garmentColors = cleanGarmentColors;
    }
  }

  if (raw.detail && typeof raw.detail === 'object' && !Array.isArray(raw.detail)) {
    const cleanDetail = {};
    let count = 0;
    for (const [k, v] of Object.entries(raw.detail)) {
      if (count >= MAX_DETAIL_KEYS) break;
      if (SAFE_ID_RE.test(k) && typeof v === 'number' && Number.isFinite(v)) {
        cleanDetail[k] = Math.max(-2, Math.min(2, Math.round(v * 10000) / 10000));
        count += 1;
      }
    }
    if (count > 0) {
      out.detail = cleanDetail;
    }
  }

  return Object.keys(out).length > 0 ? out : null;
}

const LEGACY_HAIR_COLOR_MAP = {
  espresso_black: '#1f1b1a',
  dark_chestnut: '#3e2b23',
  warm_brunette: '#684736',
  honey_blonde: '#c7a06e',
  auburn: '#863f2c',
  silver_ash: '#b9b5b0',
};

const LEGACY_HEIGHT_MAP = {
  petite: 0.25,
  average: 0.5,
  tall: 0.78,
};

const LEGACY_BODY_MAP = {
  petite_slim: { weight: 0.28, muscle: 0.28 },
  balanced: { weight: 0.48, muscle: 0.35 },
  athletic: { weight: 0.42, muscle: 0.65 },
  curvy: { weight: 0.68, muscle: 0.32 },
  tall_draped: { weight: 0.36, muscle: 0.38 },
};

/**
 * Resolves a valid HumanForge config from a StyleStudio avatarProfile + optional editor initial config.
 * - If avatarProfile.humanForgeConfig is present and valid, merges it cleanly over baseInitial.
 * - Otherwise, translates legacy 2D StyleStudio presets into sensible starting HumanForge parameters.
 */
export function resolveHumanForgeConfig(avatarProfile, baseInitial = null) {
  const base =
    baseInitial && typeof baseInitial === 'object'
      ? JSON.parse(JSON.stringify(baseInitial))
      : { gender: 'female' };

  const savedHf = sanitizeHumanForgeConfig(avatarProfile && avatarProfile.humanForgeConfig);
  if (savedHf) {
    return {
      ...base,
      ...savedHf,
      detail: {
        ...(base.detail || {}),
        ...(savedHf.detail || {}),
      },
    };
  }

  if (!avatarProfile || typeof avatarProfile !== 'object') {
    return base;
  }

  const next = { ...base };
  const mappedHairColor = LEGACY_HAIR_COLOR_MAP[avatarProfile.hairColor];
  if (mappedHairColor) {
    next.hairColor = mappedHairColor;
  }
  const mappedHeight = LEGACY_HEIGHT_MAP[avatarProfile.heightPreset];
  if (typeof mappedHeight === 'number') {
    next.height = mappedHeight;
  }
  const mappedBody = LEGACY_BODY_MAP[avatarProfile.bodySilhouette];
  if (mappedBody) {
    next.weight = mappedBody.weight;
    next.muscle = mappedBody.muscle;
  }
  return next;
}

export function getActiveFaceShapeId(config) {
  const detail = (config && config.detail) || {};
  let bestId = 'balanced';
  let bestVal = 0.15;
  for (const id of FACE_SHAPE_IDS) {
    const v = Number(detail[id] || 0);
    if (v > bestVal) {
      bestVal = v;
      bestId = id;
    }
  }
  return bestId;
}

export function applyFaceShapePreset(config, targetId) {
  const nextDetail = { ...((config && config.detail) || {}) };
  for (const id of FACE_SHAPE_IDS) {
    nextDetail[id] = id === targetId ? 0.65 : 0;
  }
  return { ...(config || {}), detail: nextDetail };
}
