// Pure local-first data model, validation, sanitization, and query utilities
// for StyleStudio's My Wardrobe feature (schemaVersion: 1).

import {
  getWardrobeCategoryLabel,
  normalizeWardrobeCategory,
  normalizeWardrobeFit,
  normalizeWardrobeSleeveLength,
  normalizeWardrobeStyleTags,
  normalizeWardrobeTopLength,
  WARDROBE_CATEGORY_IDS,
  WARDROBE_FITS,
  WARDROBE_SEASON_IDS,
  WARDROBE_SLEEVE_LENGTHS,
  WARDROBE_SORT_OPTIONS,
  WARDROBE_SOURCE_TYPES,
  WARDROBE_STYLE_TAGS,
  WARDROBE_TOP_LENGTHS,
} from '../data/wardrobeTaxonomy';
import { describeHexColor } from './colorHarmonyGenerator';

export const WARDROBE_SCHEMA_VERSION = 1;

const ALLOWED_TEMPERATURES = new Set(['warm', 'cool', 'neutral']);
const ALLOWED_SOURCE_TYPES = new Set(Object.values(WARDROBE_SOURCE_TYPES));
const ALLOWED_SEASONS = new Set(WARDROBE_SEASON_IDS);
const FIT_LABEL_MAP = WARDROBE_FITS.reduce((acc, f) => {
  acc[f.id] = f.label;
  return acc;
}, {});
const SLEEVE_LENGTH_LABEL_MAP = WARDROBE_SLEEVE_LENGTHS.reduce((acc, s) => {
  acc[s.id] = s.label;
  return acc;
}, {});
const TOP_LENGTH_LABEL_MAP = WARDROBE_TOP_LENGTHS.reduce((acc, l) => {
  acc[l.id] = l.label;
  return acc;
}, {});
const STYLE_TAG_LABEL_MAP = WARDROBE_STYLE_TAGS.reduce((acc, t) => {
  acc[t.id] = t.label;
  return acc;
}, {});
const MAX_SECONDARY_COLORS = 3;
const MAX_TAGS = 20;

export function generateWardrobeItemId(prefix = 'wardrobe') {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function canonicalizeWardrobeHex(hex) {
  if (typeof hex !== 'string') {
    return null;
  }
  const clean = hex.trim().replace(/^#/, '').toUpperCase();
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

const CACHE_OR_TEMP_URI_PATTERNS = [
  '/library/caches/',
  '/caches/',
  '/cache/',
  '/imagemanipulator/',
  '/stylestudio/tmp/',
  '/tmp/',
  '/temp/',
];

/**
 * Rejects empty strings, embedded base64/data URIs, and temporary/cache URIs
 * so AsyncStorage only stores persistent local document-storage file URIs.
 */
export function isSafeWardrobeFileUri(uri) {
  if (typeof uri !== 'string') {
    return false;
  }
  const trimmed = uri.trim();
  if (!trimmed) {
    return false;
  }
  const lower = trimmed.toLowerCase();
  if (lower.startsWith('data:')) {
    return false;
  }
  if (!lower.startsWith('file://')) {
    return false;
  }
  if (CACHE_OR_TEMP_URI_PATTERNS.some((pattern) => lower.includes(pattern))) {
    return false;
  }
  return true;
}

function normalizePositiveDimension(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return null;
  }
  const rounded = Math.round(value);
  return rounded >= 1 ? rounded : null;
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

function normalizeOptionalString(value, maxLength = 240) {
  if (typeof value !== 'string') {
    return '';
  }
  return value.trim().slice(0, maxLength);
}

function normalizeNullableString(value, maxLength = 120) {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim().slice(0, maxLength);
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Normalizes mainColor to { hex, name, temperature, isNeutral }.
 * Accepts either a color object or a raw HEX string; derives missing metadata
 * deterministically via describeHexColor().
 */
export function normalizeWardrobeMainColor(rawColor) {
  const inputHex =
    typeof rawColor === 'string'
      ? rawColor
      : rawColor && typeof rawColor === 'object'
        ? rawColor.hex
        : null;

  const hex = canonicalizeWardrobeHex(inputHex);
  if (!hex) {
    return null;
  }

  const described = describeHexColor(hex);
  const rawObj =
    rawColor && typeof rawColor === 'object' && !Array.isArray(rawColor)
      ? rawColor
      : {};

  const name =
    typeof rawObj.name === 'string' && rawObj.name.trim().length > 0
      ? rawObj.name.trim().slice(0, 60)
      : described.name;

  const temperature =
    typeof rawObj.temperature === 'string' &&
    ALLOWED_TEMPERATURES.has(rawObj.temperature.trim().toLowerCase())
      ? rawObj.temperature.trim().toLowerCase()
      : described.temperature;

  const isNeutral =
    typeof rawObj.isNeutral === 'boolean'
      ? rawObj.isNeutral
      : Boolean(described.isNeutral);

  return {
    hex,
    name,
    temperature,
    isNeutral,
  };
}

export function normalizeWardrobeSecondaryColors(rawColors) {
  if (!Array.isArray(rawColors)) {
    return [];
  }

  const seenHex = new Set();
  const result = [];

  for (const entry of rawColors) {
    if (result.length >= MAX_SECONDARY_COLORS) {
      break;
    }
    const rawHex =
      typeof entry === 'string'
        ? entry
        : entry && typeof entry === 'object'
          ? entry.hex
          : null;
    const hex = canonicalizeWardrobeHex(rawHex);
    if (!hex || seenHex.has(hex)) {
      continue;
    }
    seenHex.add(hex);
    const described = describeHexColor(hex);
    const name =
      entry &&
      typeof entry === 'object' &&
      typeof entry.name === 'string' &&
      entry.name.trim().length > 0
        ? entry.name.trim().slice(0, 60)
        : described.name;
    result.push({ hex, name });
  }

  return result;
}

export function normalizeWardrobeTags(rawTags) {
  if (!Array.isArray(rawTags)) {
    return [];
  }

  const seen = new Set();
  const clean = [];

  for (const tag of rawTags) {
    if (clean.length >= MAX_TAGS) {
      break;
    }
    if (typeof tag !== 'string') {
      continue;
    }
    const normalized = tag.trim().toLowerCase().slice(0, 40);
    if (!normalized || seen.has(normalized)) {
      continue;
    }
    seen.add(normalized);
    clean.push(normalized);
  }

  return clean;
}

export function normalizeWardrobeSeasons(rawSeasons) {
  if (!Array.isArray(rawSeasons)) {
    return [];
  }

  const seen = new Set();
  const clean = [];

  for (const season of rawSeasons) {
    if (typeof season !== 'string') {
      continue;
    }
    const normalized = season.trim().toLowerCase();
    if (!ALLOWED_SEASONS.has(normalized) || seen.has(normalized)) {
      continue;
    }
    seen.add(normalized);
    clean.push(normalized);
  }

  return clean;
}

/**
 * Validates and normalizes a wardrobe item record.
 * Never fabricates imageUri, assetId, width, height, category, garmentType, or mainColor.
 */
export function validateAndNormalizeWardrobeItem(
  raw,
  { allowGenerateId = false, defaultTimestamps = false } = {}
) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, item: null, error: 'Wardrobe item must be an object.' };
  }

  const rawId = typeof raw.id === 'string' ? raw.id.trim() : '';
  const id = rawId || (allowGenerateId ? generateWardrobeItemId() : '');
  if (!id) {
    return { valid: false, item: null, error: 'Wardrobe item requires a valid id.' };
  }

  const assetId = typeof raw.assetId === 'string' ? raw.assetId.trim() : '';
  if (!assetId) {
    return {
      valid: false,
      item: null,
      error: 'Wardrobe item requires a valid assetId.',
    };
  }

  if (!isSafeWardrobeFileUri(raw.imageUri)) {
    return {
      valid: false,
      item: null,
      error: 'Wardrobe item requires a valid local file imageUri.',
    };
  }
  const imageUri = raw.imageUri.trim();

  const width = normalizePositiveDimension(raw.width);
  const height = normalizePositiveDimension(raw.height);
  if (width === null || height === null) {
    return {
      valid: false,
      item: null,
      error: 'Wardrobe item requires positive width and height dimensions.',
    };
  }

  const category = normalizeWardrobeCategory(raw.category);
  if (!category) {
    return {
      valid: false,
      item: null,
      error: 'Wardrobe item requires a valid category.',
    };
  }

  const garmentType =
    typeof raw.garmentType === 'string' ? raw.garmentType.trim().slice(0, 80) : '';
  if (!garmentType) {
    return {
      valid: false,
      item: null,
      error: 'Wardrobe item requires a garmentType.',
    };
  }

  const mainColor = normalizeWardrobeMainColor(raw.mainColor);
  if (!mainColor) {
    return {
      valid: false,
      item: null,
      error: 'Wardrobe item requires a valid mainColor with HEX.',
    };
  }

  if (
    raw.isFavorite !== undefined &&
    typeof raw.isFavorite !== 'boolean'
  ) {
    return {
      valid: false,
      item: null,
      error: 'Wardrobe item isFavorite must be a boolean.',
    };
  }
  const isFavorite = Boolean(raw.isFavorite);

  const nowIso = new Date().toISOString();
  const createdAt =
    normalizeIsoTimestamp(raw.createdAt) ||
    (defaultTimestamps ? nowIso : null);
  if (!createdAt) {
    return {
      valid: false,
      item: null,
      error: 'Wardrobe item requires a valid createdAt timestamp.',
    };
  }

  const updatedAt =
    normalizeIsoTimestamp(raw.updatedAt) ||
    (defaultTimestamps ? createdAt : null);
  if (!updatedAt) {
    return {
      valid: false,
      item: null,
      error: 'Wardrobe item requires a valid updatedAt timestamp.',
    };
  }

  const thumbnailUri = isSafeWardrobeFileUri(raw.thumbnailUri)
    ? raw.thumbnailUri.trim()
    : null;

  const sourceType =
    typeof raw.sourceType === 'string' &&
    ALLOWED_SOURCE_TYPES.has(raw.sourceType.trim().toLowerCase())
      ? raw.sourceType.trim().toLowerCase()
      : WARDROBE_SOURCE_TYPES.GALLERY;

  const item = {
    id,
    schemaVersion: WARDROBE_SCHEMA_VERSION,
    assetId,
    imageUri,
    width,
    height,
    category,
    garmentType,
    mainColor,
    isFavorite,
    createdAt,
    updatedAt,
    title: normalizeOptionalString(raw.title, 100),
    thumbnailUri,
    subcategory: normalizeNullableString(raw.subcategory, 60),
    sleeveLength: normalizeWardrobeSleeveLength(raw.sleeveLength),
    garmentLength: normalizeWardrobeTopLength(raw.garmentLength),
    fit: normalizeWardrobeFit(raw.fit),
    styleTags: normalizeWardrobeStyleTags(raw.styleTags),
    secondaryColors: normalizeWardrobeSecondaryColors(raw.secondaryColors),
    brand: normalizeOptionalString(raw.brand, 80),
    notes: normalizeOptionalString(raw.notes, 500),
    tags: normalizeWardrobeTags(raw.tags),
    seasons: normalizeWardrobeSeasons(raw.seasons),
    sourceType,
    sourceExperimentId: normalizeNullableString(raw.sourceExperimentId, 120),
    parentWardrobeItemId: normalizeNullableString(raw.parentWardrobeItemId, 120),
    syncStatus:
      typeof raw.syncStatus === 'string' && raw.syncStatus.trim().length > 0
        ? raw.syncStatus.trim()
        : 'local_only',
  };

  return { valid: true, item, error: null };
}

/**
 * Creates a validated, normalized wardrobe item record.
 * Returns null if required fields are missing or invalid.
 */
export function createWardrobeItem(input) {
  const result = validateAndNormalizeWardrobeItem(input, {
    allowGenerateId: true,
    defaultTimestamps: true,
  });
  return result.valid ? result.item : null;
}

/**
 * Produces an updated copy of an existing wardrobe item, preserving id and createdAt
 * and advancing updatedAt. Returns null if the resulting record would be invalid.
 */
export function updateWardrobeItem(existingItem, patch) {
  const baseCheck = validateAndNormalizeWardrobeItem(existingItem);
  if (!baseCheck.valid || !patch || typeof patch !== 'object' || Array.isArray(patch)) {
    return null;
  }

  const prevTime = Date.parse(baseCheck.item.updatedAt);
  const nowMs = Date.now();
  const nextUpdatedAt = new Date(
    Number.isFinite(prevTime) && nowMs <= prevTime ? prevTime + 1 : nowMs
  ).toISOString();

  const merged = {
    ...baseCheck.item,
    ...patch,
    id: baseCheck.item.id,
    schemaVersion: WARDROBE_SCHEMA_VERSION,
    createdAt: baseCheck.item.createdAt,
    updatedAt: nextUpdatedAt,
  };

  const nextCheck = validateAndNormalizeWardrobeItem(merged);
  return nextCheck.valid ? nextCheck.item : null;
}

export function toggleWardrobeItemFavorite(item) {
  if (!item || typeof item !== 'object') {
    return null;
  }
  return updateWardrobeItem(item, { isFavorite: !item.isFavorite });
}

/**
 * Returns a clean display title for a wardrobe item:
 * custom title if provided, otherwise "<Main Color Name> <Garment Type>".
 */
export function getGarmentDisplayTitle(item) {
  if (!item || typeof item !== 'object') {
    return 'Untitled Garment';
  }
  if (typeof item.title === 'string' && item.title.trim().length > 0) {
    return item.title.trim();
  }
  const colorName =
    item.mainColor && typeof item.mainColor.name === 'string'
      ? item.mainColor.name.trim()
      : '';
  const typeName =
    typeof item.garmentType === 'string' ? item.garmentType.trim() : '';

  if (colorName && typeName) {
    return `${colorName} ${typeName}`;
  }
  return typeName || colorName || 'Untitled Garment';
}

export function getWardrobeImageCandidates(
  item,
  { preferThumbnail = true } = {}
) {
  if (!item || typeof item !== 'object') {
    return [];
  }
  const thumb =
    typeof item.thumbnailUri === 'string' ? item.thumbnailUri.trim() : '';
  const full = typeof item.imageUri === 'string' ? item.imageUri.trim() : '';
  const ordered = preferThumbnail ? [thumb, full] : [full, thumb];
  const result = [];
  for (const uri of ordered) {
    if (uri && !result.includes(uri)) {
      result.push(uri);
    }
  }
  return result;
}

export function searchWardrobeItems(items, query) {
  if (!Array.isArray(items)) {
    return [];
  }
  const normalizedQuery =
    typeof query === 'string' ? query.trim().toLowerCase() : '';
  if (!normalizedQuery) {
    return [...items];
  }

  const tokens = normalizedQuery.split(/\s+/).filter(Boolean);

  return items.filter((item) => {
    if (!item || typeof item !== 'object') {
      return false;
    }
    const fitLabel =
      typeof item.fit === 'string' ? FIT_LABEL_MAP[item.fit] || '' : '';
    const sleeveLabel =
      typeof item.sleeveLength === 'string'
        ? SLEEVE_LENGTH_LABEL_MAP[item.sleeveLength] || ''
        : '';
    const lengthLabel =
      typeof item.garmentLength === 'string'
        ? TOP_LENGTH_LABEL_MAP[item.garmentLength] || ''
        : '';
    const styleTagParts = Array.isArray(item.styleTags)
      ? item.styleTags.flatMap((tag) =>
          typeof tag === 'string'
            ? [tag, STYLE_TAG_LABEL_MAP[tag] || '']
            : []
        )
      : [];
    const secondaryColorParts = Array.isArray(item.secondaryColors)
      ? item.secondaryColors.flatMap((c) =>
          c && typeof c === 'object' ? [c.name || '', c.hex || ''] : []
        )
      : [];

    const haystack = [
      item.title,
      item.garmentType,
      item.category,
      getWardrobeCategoryLabel(item.category),
      item.subcategory,
      item.fit,
      fitLabel,
      fitLabel ? `${fitLabel} fit` : '',
      item.sleeveLength,
      sleeveLabel,
      sleeveLabel ? `${sleeveLabel} sleeve` : '',
      item.garmentLength,
      lengthLabel,
      lengthLabel ? `${lengthLabel} length` : '',
      ...styleTagParts,
      item.mainColor && item.mainColor.name,
      item.mainColor && item.mainColor.hex,
      ...secondaryColorParts,
      item.brand,
      item.notes,
      ...(Array.isArray(item.tags) ? item.tags : []),
      ...(Array.isArray(item.seasons) ? item.seasons : []),
    ]
      .filter((part) => typeof part === 'string' && part.length > 0)
      .join(' ')
      .toLowerCase();

    return tokens.every((token) => haystack.includes(token));
  });
}

export function filterWardrobeItems(
  items,
  { category = 'all', favoritesOnly = false, season = null, query = '' } = {}
) {
  if (!Array.isArray(items)) {
    return [];
  }

  const normalizedCategory =
    category && category !== 'all' ? normalizeWardrobeCategory(category) : null;
  const normalizedSeason =
    typeof season === 'string' && ALLOWED_SEASONS.has(season.trim().toLowerCase())
      ? season.trim().toLowerCase()
      : null;

  const filtered = items.filter((item) => {
    if (!item || typeof item !== 'object') {
      return false;
    }
    if (favoritesOnly && !item.isFavorite) {
      return false;
    }
    if (normalizedCategory && item.category !== normalizedCategory) {
      return false;
    }
    if (
      normalizedSeason &&
      (!Array.isArray(item.seasons) || !item.seasons.includes(normalizedSeason))
    ) {
      return false;
    }
    return true;
  });

  return searchWardrobeItems(filtered, query);
}

export function sortWardrobeItems(items, sortBy = WARDROBE_SORT_OPTIONS.NEWEST) {
  if (!Array.isArray(items)) {
    return [];
  }

  const copy = [...items];

  if (sortBy === WARDROBE_SORT_OPTIONS.OLDEST) {
    return copy.sort((a, b) => {
      const diff = Date.parse(a.createdAt || '') - Date.parse(b.createdAt || '');
      if (Number.isFinite(diff) && diff !== 0) {
        return diff;
      }
      return String(a.id || '').localeCompare(String(b.id || ''));
    });
  }

  if (sortBy === WARDROBE_SORT_OPTIONS.CATEGORY) {
    return copy.sort((a, b) => {
      const catA = WARDROBE_CATEGORY_IDS.indexOf(a.category);
      const catB = WARDROBE_CATEGORY_IDS.indexOf(b.category);
      const rankA = catA === -1 ? Number.MAX_SAFE_INTEGER : catA;
      const rankB = catB === -1 ? Number.MAX_SAFE_INTEGER : catB;
      if (rankA !== rankB) {
        return rankA - rankB;
      }
      return getGarmentDisplayTitle(a).localeCompare(getGarmentDisplayTitle(b));
    });
  }

  if (sortBy === WARDROBE_SORT_OPTIONS.TITLE_ASC) {
    return copy.sort((a, b) =>
      getGarmentDisplayTitle(a).localeCompare(getGarmentDisplayTitle(b))
    );
  }

  // Default: NEWEST first
  return copy.sort((a, b) => {
    const diff = Date.parse(b.createdAt || '') - Date.parse(a.createdAt || '');
    if (Number.isFinite(diff) && diff !== 0) {
      return diff;
    }
    return String(a.id || '').localeCompare(String(b.id || ''));
  });
}
