// Pure local-first data model and presets for StyleStudio's User Style Profile
// (schemaVersion: 1). Stores lightweight personal style preferences used by
// Profile and AI Stylist — never photos, file URIs, or image binaries.

import {
  WARDROBE_SEASONS,
  WARDROBE_SEASON_IDS,
} from '../data/wardrobeTaxonomy.js';

export const USER_STYLE_PROFILE_SCHEMA_VERSION = 1;

/**
 * Mirrors the 8 curated aesthetics in src/data/discoverStyles.js without
 * importing image assets so this module stays pure and Node-testable.
 */
export const STYLE_PREFERENCE_OPTIONS = [
  { id: 'old-money', name: 'Old Money', subtitle: 'Quiet heritage elegance' },
  { id: 'minimalist', name: 'Minimalist', subtitle: 'Pure lines, calm palette' },
  { id: 'classic', name: 'Classic', subtitle: 'Timeless tailored wardrobe' },
  { id: 'casual', name: 'Casual', subtitle: 'Relaxed everyday ease' },
  { id: 'streetwear', name: 'Streetwear', subtitle: 'Urban volume & edge' },
  { id: 'bohemian', name: 'Bohemian', subtitle: 'Fluid textures & warmth' },
  { id: 'gothic', name: 'Gothic', subtitle: 'Dramatic dark romance' },
  { id: 'sporty', name: 'Sporty', subtitle: 'Refined athletic ease' },
];

export const FAVORITE_COLOR_OPTIONS = [
  { id: 'ivory', label: 'Ivory', hex: '#F5F0E8' },
  { id: 'sand', label: 'Sand Beige', hex: '#D5C5B2' },
  { id: 'camel', label: 'Camel', hex: '#C8A986' },
  { id: 'espresso', label: 'Espresso', hex: '#604638' },
  { id: 'charcoal', label: 'Charcoal', hex: '#252525' },
  { id: 'black', label: 'Black', hex: '#141414' },
  { id: 'navy', label: 'Navy', hex: '#233044' },
  { id: 'burgundy', label: 'Burgundy', hex: '#792F3D' },
  { id: 'olive', label: 'Olive', hex: '#5E6B4F' },
  { id: 'sage', label: 'Sage', hex: '#9CAE9E' },
  { id: 'dusty_rose', label: 'Dusty Rose', hex: '#C49A9E' },
  { id: 'terracotta', label: 'Terracotta', hex: '#B86B4B' },
  { id: 'slate_blue', label: 'Slate Blue', hex: '#5D768E' },
  { id: 'gold', label: 'Soft Gold', hex: '#C9A86A' },
];

export const OCCASION_PREFERENCE_OPTIONS = [
  { id: 'everyday', label: 'Everyday Casual', subtitle: 'Relaxed daily wear' },
  { id: 'work_office', label: 'Work & Office', subtitle: 'Tailored & smart casual' },
  { id: 'evening_dinner', label: 'Evening & Dinner', subtitle: 'Elevated nights out' },
  { id: 'formal_events', label: 'Formal & Events', subtitle: 'Weddings & celebrations' },
  { id: 'weekend_brunch', label: 'Weekend & Brunch', subtitle: 'Effortless social days' },
  { id: 'travel', label: 'Travel & Commute', subtitle: 'Versatile layered ease' },
  { id: 'active_leisure', label: 'Active & Leisure', subtitle: 'Sporty & athleisure' },
];

export const SEASON_PREFERENCE_OPTIONS = WARDROBE_SEASONS;

export const STYLE_PREFERENCE_IDS = STYLE_PREFERENCE_OPTIONS.map((s) => s.id);
export const FAVORITE_COLOR_IDS = FAVORITE_COLOR_OPTIONS.map((c) => c.id);
export const OCCASION_PREFERENCE_IDS = OCCASION_PREFERENCE_OPTIONS.map(
  (o) => o.id
);
export const SEASON_PREFERENCE_IDS = WARDROBE_SEASON_IDS;

export const DEFAULT_USER_STYLE_PREFERENCES = {
  preferredStyles: [],
  favoriteColors: [],
  occasions: [],
  preferredSeasons: [],
};

const VALID_STYLE_SET = new Set(STYLE_PREFERENCE_IDS);
const VALID_COLOR_SET = new Set(FAVORITE_COLOR_IDS);
const VALID_OCCASION_SET = new Set(OCCASION_PREFERENCE_IDS);
const VALID_SEASON_SET = new Set(SEASON_PREFERENCE_IDS);

const COLOR_MAP = FAVORITE_COLOR_OPTIONS.reduce((acc, item) => {
  acc[item.id] = item;
  return acc;
}, {});

const COLOR_BY_HEX_MAP = FAVORITE_COLOR_OPTIONS.reduce((acc, item) => {
  acc[item.hex.toUpperCase()] = item;
  return acc;
}, {});

const STYLE_MAP = STYLE_PREFERENCE_OPTIONS.reduce((acc, item) => {
  acc[item.id] = item;
  return acc;
}, {});

const OCCASION_MAP = OCCASION_PREFERENCE_OPTIONS.reduce((acc, item) => {
  acc[item.id] = item;
  return acc;
}, {});

const SEASON_MAP = SEASON_PREFERENCE_OPTIONS.reduce((acc, item) => {
  acc[item.id] = item;
  return acc;
}, {});

const KNOWN_PREFERENCE_KEYS = [
  'preferredStyles',
  'favoriteColors',
  'occasions',
  'preferredSeasons',
];

const FIELD_ALLOWED_SETS = {
  preferredStyles: VALID_STYLE_SET,
  favoriteColors: VALID_COLOR_SET,
  occasions: VALID_OCCASION_SET,
  preferredSeasons: VALID_SEASON_SET,
};

/**
 * Normalizes a 3-digit or 6-digit HEX string to canonical uppercase #RRGGBB,
 * or returns null if invalid.
 */
export function normalizeFavoriteColorHex(value) {
  if (typeof value !== 'string') {
    return null;
  }
  const clean = value.trim().replace(/^#/, '').toUpperCase();
  if (/^[0-9A-F]{3}$/.test(clean)) {
    return (
      '#' +
      clean
        .split('')
        .map((ch) => ch + ch)
        .join('')
    );
  }
  if (/^[0-9A-F]{6}$/.test(clean)) {
    return `#${clean}`;
  }
  return null;
}

/**
 * Resolves either a predefined favorite color ID or a custom HEX string into
 * a canonical descriptor. Custom HEX values that exactly match a predefined
 * color map to that predefined ID so duplicates by HEX are prevented.
 */
export function resolveFavoriteColorToken(rawValue) {
  if (typeof rawValue !== 'string') {
    return null;
  }
  const trimmed = rawValue.trim();
  if (!trimmed) {
    return null;
  }

  const lower = trimmed.toLowerCase();
  if (VALID_COLOR_SET.has(lower)) {
    const preset = COLOR_MAP[lower];
    return {
      id: preset.id,
      token: preset.id,
      label: preset.label,
      hex: preset.hex.toUpperCase(),
      isCustom: false,
    };
  }

  const hex = normalizeFavoriteColorHex(trimmed);
  if (!hex) {
    return null;
  }

  const matchingPreset = COLOR_BY_HEX_MAP[hex];
  if (matchingPreset) {
    return {
      id: matchingPreset.id,
      token: matchingPreset.id,
      label: matchingPreset.label,
      hex: matchingPreset.hex.toUpperCase(),
      isCustom: false,
    };
  }

  return {
    id: hex,
    token: hex,
    label: hex,
    hex,
    isCustom: true,
  };
}

function sanitizeFavoriteColorList(rawList) {
  if (!Array.isArray(rawList)) {
    return [];
  }

  const seenHexes = new Set();
  const clean = [];

  for (const entry of rawList) {
    const resolved = resolveFavoriteColorToken(entry);
    if (!resolved || seenHexes.has(resolved.hex)) {
      continue;
    }
    seenHexes.add(resolved.hex);
    clean.push(resolved.token);
  }

  return clean;
}

function sanitizeStringIdList(rawList, allowedSet) {
  if (!Array.isArray(rawList)) {
    return [];
  }

  const seen = new Set();
  const clean = [];

  for (const entry of rawList) {
    if (typeof entry !== 'string') {
      continue;
    }
    const normalized = entry.trim().toLowerCase();
    if (!normalized || !allowedSet.has(normalized) || seen.has(normalized)) {
      continue;
    }
    seen.add(normalized);
    clean.push(normalized);
  }

  return clean;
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
 * Validates and normalizes a persisted or in-memory User Style Profile.
 * - Whitelists only approved preference fields (drops unknown keys / URIs).
 * - Sanitizes invalid array entries and deduplicates selections.
 * - In storage-sanitization mode (defaultTimestamp: false), rejects non-objects
 *   or objects containing none of the known preference fields.
 */
export function validateAndNormalizeUserStyleProfile(
  raw,
  { defaultTimestamp = false } = {}
) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      valid: false,
      profile: null,
      error: 'User style profile must be an object.',
    };
  }

  const hasAnyKnownKey = KNOWN_PREFERENCE_KEYS.some((key) =>
    Object.prototype.hasOwnProperty.call(raw, key)
  );

  if (!defaultTimestamp && !hasAnyKnownKey) {
    return {
      valid: false,
      profile: null,
      error: 'User style profile contains no recognized preference fields.',
    };
  }

  const parsedUpdatedAt = normalizeIsoTimestamp(raw.updatedAt);
  const updatedAt = parsedUpdatedAt || new Date().toISOString();

  const profile = {
    schemaVersion: USER_STYLE_PROFILE_SCHEMA_VERSION,
    preferredStyles: sanitizeStringIdList(
      raw.preferredStyles,
      VALID_STYLE_SET
    ),
    favoriteColors: sanitizeFavoriteColorList(raw.favoriteColors),
    occasions: sanitizeStringIdList(raw.occasions, VALID_OCCASION_SET),
    preferredSeasons: sanitizeStringIdList(
      raw.preferredSeasons,
      VALID_SEASON_SET
    ),
    updatedAt,
    syncStatus:
      typeof raw.syncStatus === 'string' && raw.syncStatus.trim().length > 0
        ? raw.syncStatus.trim()
        : 'local_only',
  };

  return {
    valid: true,
    profile,
    error: null,
  };
}

/**
 * Creates a new User Style Profile with safe empty defaults for new users.
 */
export function createUserStyleProfile(input = {}) {
  const source =
    input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const result = validateAndNormalizeUserStyleProfile(
    {
      ...DEFAULT_USER_STYLE_PREFERENCES,
      ...source,
    },
    { defaultTimestamp: true }
  );
  return result.profile;
}

/**
 * Applies a partial preference update to an existing User Style Profile
 * and advances updatedAt.
 */
export function updateUserStyleProfile(existing, patch) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
    return null;
  }

  const base =
    existing && typeof existing === 'object' && !Array.isArray(existing)
      ? createUserStyleProfile(existing)
      : createUserStyleProfile();

  const nowMs = Date.now();
  const prevMs = Date.parse(base.updatedAt);
  const nextUpdatedAt = new Date(
    !Number.isNaN(prevMs) && nowMs <= prevMs ? prevMs + 1 : nowMs
  ).toISOString();

  const merged = {
    ...base,
    ...patch,
    updatedAt: nextUpdatedAt,
  };

  const result = validateAndNormalizeUserStyleProfile(merged, {
    defaultTimestamp: true,
  });
  return result.valid ? result.profile : null;
}

/**
 * Pure toggle helper for multi-select preference chips.
 * Supports both predefined IDs and custom HEX values for favoriteColors.
 */
export function toggleUserStylePreference(profile, field, rawValue) {
  if (field === 'favoriteColors') {
    const resolved = resolveFavoriteColorToken(rawValue);
    if (!resolved) {
      return null;
    }
    const base = createUserStyleProfile(profile);
    const exists = base.favoriteColors.some((entry) => {
      const item = resolveFavoriteColorToken(entry);
      return item && item.hex === resolved.hex;
    });
    const nextList = exists
      ? base.favoriteColors.filter((entry) => {
          const item = resolveFavoriteColorToken(entry);
          return !item || item.hex !== resolved.hex;
        })
      : [...base.favoriteColors, resolved.token];
    return updateUserStyleProfile(base, { favoriteColors: nextList });
  }

  const allowedSet = FIELD_ALLOWED_SETS[field];
  if (!allowedSet || typeof rawValue !== 'string') {
    return null;
  }
  const normalizedValue = rawValue.trim().toLowerCase();
  if (!allowedSet.has(normalizedValue)) {
    return null;
  }

  const base = createUserStyleProfile(profile);
  const currentList = base[field];
  const exists = currentList.includes(normalizedValue);
  const nextList = exists
    ? currentList.filter((item) => item !== normalizedValue)
    : [...currentList, normalizedValue];

  return updateUserStyleProfile(base, { [field]: nextList });
}

export function hasFavoriteColorHex(profile, rawColor) {
  const target = resolveFavoriteColorToken(rawColor);
  if (!target) {
    return false;
  }
  const base = createUserStyleProfile(profile);
  return base.favoriteColors.some((entry) => {
    const item = resolveFavoriteColorToken(entry);
    return item && item.hex === target.hex;
  });
}

export function addFavoriteColor(profile, rawColor) {
  const resolved = resolveFavoriteColorToken(rawColor);
  if (!resolved) {
    return null;
  }
  const base = createUserStyleProfile(profile);
  if (hasFavoriteColorHex(base, resolved.hex)) {
    return null;
  }
  return updateUserStyleProfile(base, {
    favoriteColors: [...base.favoriteColors, resolved.token],
  });
}

export function removeFavoriteColor(profile, rawColor) {
  const resolved = resolveFavoriteColorToken(rawColor);
  if (!resolved) {
    return null;
  }
  const base = createUserStyleProfile(profile);
  const nextList = base.favoriteColors.filter((entry) => {
    const item = resolveFavoriteColorToken(entry);
    return !item || item.hex !== resolved.hex;
  });
  if (nextList.length === base.favoriteColors.length) {
    return null;
  }
  return updateUserStyleProfile(base, { favoriteColors: nextList });
}

export function getFavoriteColorItems(profile) {
  const clean = createUserStyleProfile(profile);
  return clean.favoriteColors
    .map((entry) => resolveFavoriteColorToken(entry))
    .filter(Boolean);
}

export function hasAnyUserStylePreferences(profile) {
  if (!profile || typeof profile !== 'object') {
    return false;
  }
  return KNOWN_PREFERENCE_KEYS.some(
    (key) => Array.isArray(profile[key]) && profile[key].length > 0
  );
}

export function getFavoriteColorHexes(profile) {
  return getFavoriteColorItems(profile).map((item) => item.hex);
}

export function getUserStyleProfileSummary(profile) {
  const clean = createUserStyleProfile(profile);
  return {
    styleLabels: clean.preferredStyles
      .map((id) => STYLE_MAP[id]?.name)
      .filter(Boolean),
    colorItems: getFavoriteColorItems(clean),
    occasionLabels: clean.occasions
      .map((id) => OCCASION_MAP[id]?.label)
      .filter(Boolean),
    seasonLabels: clean.preferredSeasons
      .map((id) => SEASON_MAP[id]?.label)
      .filter(Boolean),
    totalSelected:
      clean.preferredStyles.length +
      clean.favoriteColors.length +
      clean.occasions.length +
      clean.preferredSeasons.length,
  };
}
