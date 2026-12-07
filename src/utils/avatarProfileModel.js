// Pure local-first data model and presets for StyleStudio's My Avatar profile
// (schemaVersion: 1). Stores only lightweight appearance preferences and
// optional sanitized HumanForge 3D config — never photos, file URIs, or image binaries.

import { sanitizeHumanForgeConfig } from './humanForgeConfigBridge.js';

export const AVATAR_SCHEMA_VERSION = 1;

export const AVATAR_SKIN_TONES = [
  { id: 'porcelain', label: 'Porcelain', hex: '#F6E4D8' },
  { id: 'ivory', label: 'Warm Ivory', hex: '#ECCBB5' },
  { id: 'warm_beige', label: 'Warm Beige', hex: '#DBAE8E' },
  { id: 'olive', label: 'Golden Olive', hex: '#C2916C' },
  { id: 'caramel', label: 'Caramel', hex: '#9D6B4A' },
  { id: 'deep_espresso', label: 'Deep Espresso', hex: '#633E2B' },
];

export const AVATAR_HAIR_STYLES = [
  { id: 'sleek_bob', label: 'Sleek Bob' },
  { id: 'long_waves', label: 'Long Waves' },
  { id: 'low_bun', label: 'Editorial Low Bun' },
  { id: 'shoulder_straight', label: 'Shoulder Straight' },
  { id: 'curly_volume', label: 'Curly Volume' },
  { id: 'cropped_pixie', label: 'Cropped Pixie' },
];

export const AVATAR_HAIR_COLORS = [
  { id: 'espresso_black', label: 'Espresso Black', hex: '#1F1B1A' },
  { id: 'dark_chestnut', label: 'Dark Chestnut', hex: '#3E2B23' },
  { id: 'warm_brunette', label: 'Warm Brunette', hex: '#684736' },
  { id: 'honey_blonde', label: 'Honey Blonde', hex: '#C7A06E' },
  { id: 'auburn', label: 'Auburn', hex: '#863F2C' },
  { id: 'silver_ash', label: 'Silver Ash', hex: '#B9B5B0' },
];

export const AVATAR_BODY_SILHOUETTES = [
  { id: 'petite_slim', label: 'Petite Slim' },
  { id: 'balanced', label: 'Balanced' },
  { id: 'athletic', label: 'Athletic' },
  { id: 'curvy', label: 'Curvy' },
  { id: 'tall_draped', label: 'Tall Draped' },
];

export const AVATAR_HEIGHT_PRESETS = [
  { id: 'petite', label: 'Petite' },
  { id: 'average', label: 'Average' },
  { id: 'tall', label: 'Tall' },
];

export const DEFAULT_AVATAR_PREFERENCES = {
  skinTone: 'warm_beige',
  hairStyle: 'long_waves',
  hairColor: 'dark_chestnut',
  bodySilhouette: 'balanced',
  heightPreset: 'average',
};

const VALID_SKIN_TONES = new Set(AVATAR_SKIN_TONES.map((o) => o.id));
const VALID_HAIR_STYLES = new Set(AVATAR_HAIR_STYLES.map((o) => o.id));
const VALID_HAIR_COLORS = new Set(AVATAR_HAIR_COLORS.map((o) => o.id));
const VALID_BODY_SILHOUETTES = new Set(AVATAR_BODY_SILHOUETTES.map((o) => o.id));
const VALID_HEIGHT_PRESETS = new Set(AVATAR_HEIGHT_PRESETS.map((o) => o.id));

const KNOWN_PREFERENCE_KEYS = [
  'skinTone',
  'hairStyle',
  'hairColor',
  'bodySilhouette',
  'heightPreset',
];

function pickValidPreset(value, allowedSet, fallback) {
  if (typeof value !== 'string') {
    return fallback;
  }
  const normalized = value.trim().toLowerCase();
  return allowedSet.has(normalized) ? normalized : fallback;
}

function normalizeIsoTimestamp(value) {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  const parsed = Date.parse(trimmed);
  if (Number.isNaN(parsed)) {
    return null;
  }
  return new Date(parsed).toISOString();
}

/**
 * Validates and normalizes an avatar profile record.
 * - Whitelists only approved preference fields (drops any unknown fields or media URIs).
 * - Sanitizes invalid preset values to safe defaults.
 * - In storage-sanitization mode (defaultTimestamp: false), rejects non-objects
 *   or objects containing none of the known profile fields.
 */
export function validateAndNormalizeAvatarProfile(
  raw,
  { defaultTimestamp = false } = {}
) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      valid: false,
      profile: null,
      error: 'Avatar profile must be an object.',
    };
  }

  const sanitizedHumanForgeConfig = sanitizeHumanForgeConfig(
    raw.humanForgeConfig
  );
  const hasAnyKnownKey =
    KNOWN_PREFERENCE_KEYS.some((key) =>
      Object.prototype.hasOwnProperty.call(raw, key)
    ) || Boolean(sanitizedHumanForgeConfig);
  const parsedUpdatedAt = normalizeIsoTimestamp(raw.updatedAt);

  if (!defaultTimestamp && !hasAnyKnownKey && !parsedUpdatedAt) {
    return {
      valid: false,
      profile: null,
      error: 'Avatar profile contains no recognizable fields.',
    };
  }

  const updatedAt = parsedUpdatedAt || new Date().toISOString();

  const profile = {
    schemaVersion: AVATAR_SCHEMA_VERSION,
    skinTone: pickValidPreset(
      raw.skinTone,
      VALID_SKIN_TONES,
      DEFAULT_AVATAR_PREFERENCES.skinTone
    ),
    hairStyle: pickValidPreset(
      raw.hairStyle,
      VALID_HAIR_STYLES,
      DEFAULT_AVATAR_PREFERENCES.hairStyle
    ),
    hairColor: pickValidPreset(
      raw.hairColor,
      VALID_HAIR_COLORS,
      DEFAULT_AVATAR_PREFERENCES.hairColor
    ),
    bodySilhouette: pickValidPreset(
      raw.bodySilhouette,
      VALID_BODY_SILHOUETTES,
      DEFAULT_AVATAR_PREFERENCES.bodySilhouette
    ),
    heightPreset: pickValidPreset(
      raw.heightPreset,
      VALID_HEIGHT_PRESETS,
      DEFAULT_AVATAR_PREFERENCES.heightPreset
    ),
    updatedAt,
    syncStatus:
      typeof raw.syncStatus === 'string' && raw.syncStatus.trim().length > 0
        ? raw.syncStatus.trim()
        : 'local_only',
  };

  if (sanitizedHumanForgeConfig) {
    profile.humanForgeConfig = sanitizedHumanForgeConfig;
  }

  return { valid: true, profile, error: null };
}

/**
 * Creates a safe default avatar profile, applying any valid preference overrides.
 */
export function createAvatarProfile(overrides = {}) {
  const safeInput =
    overrides && typeof overrides === 'object' && !Array.isArray(overrides)
      ? overrides
      : {};
  const result = validateAndNormalizeAvatarProfile(safeInput, {
    defaultTimestamp: true,
  });
  return result.profile;
}

/**
 * Updates an existing avatar profile with whitelisted preference fields,
 * advancing updatedAt strictly and preserving schemaVersion.
 */
export function updateAvatarProfile(existingProfile, patch) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
    return null;
  }

  const baseResult = validateAndNormalizeAvatarProfile(existingProfile, {
    defaultTimestamp: true,
  });
  const base = baseResult.valid ? baseResult.profile : createAvatarProfile();

  const prevMs = Date.parse(base.updatedAt);
  const nowMs = Date.now();
  const nextUpdatedAt = new Date(
    Number.isFinite(prevMs) && nowMs <= prevMs ? prevMs + 1 : nowMs
  ).toISOString();

  const merged = {
    ...base,
    ...patch,
    schemaVersion: AVATAR_SCHEMA_VERSION,
    updatedAt: nextUpdatedAt,
  };

  const nextResult = validateAndNormalizeAvatarProfile(merged, {
    defaultTimestamp: true,
  });
  return nextResult.valid ? nextResult.profile : null;
}
