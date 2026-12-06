// Pure local-first data model, validation, resolution, and query utilities
// for StyleStudio's Outfit Studio feature (schemaVersion: 1).
// Outfits store only stable wardrobe garment IDs — never image binaries or URIs.

import { WARDROBE_SEASON_IDS } from '../data/wardrobeTaxonomy';
import { getGarmentDisplayTitle } from './wardrobeModel';

export const OUTFIT_SCHEMA_VERSION = 1;

export const OUTFIT_SORT_OPTIONS = {
  NEWEST: 'newest',
  OLDEST: 'oldest',
  NAME_ASC: 'name_asc',
};

const ALLOWED_SEASONS = new Set(WARDROBE_SEASON_IDS);
const MAX_GARMENTS_PER_OUTFIT = 20;

export function generateOutfitId(prefix = 'outfit') {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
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

function normalizeOptionalString(value, maxLength = 120) {
  if (typeof value !== 'string') {
    return '';
  }
  return value.trim().slice(0, maxLength);
}

function normalizeNullableString(value, maxLength = 80) {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim().slice(0, maxLength);
  return trimmed.length > 0 ? trimmed : null;
}

function isDisallowedUriToken(token) {
  const lower = token.toLowerCase();
  return (
    lower.startsWith('data:') ||
    lower.startsWith('file://') ||
    lower.startsWith('content://') ||
    lower.startsWith('ph://') ||
    lower.startsWith('http://') ||
    lower.startsWith('https://')
  );
}

/**
 * Deduplicates and validates wardrobe garment IDs.
 * Rejects empty values and any URI/base64-like tokens so outfit records
 * strictly store garment references by ID.
 */
export function normalizeOutfitGarmentIds(rawIds) {
  if (!Array.isArray(rawIds)) {
    return [];
  }

  const seen = new Set();
  const clean = [];

  for (const entry of rawIds) {
    if (clean.length >= MAX_GARMENTS_PER_OUTFIT) {
      break;
    }
    if (typeof entry !== 'string') {
      continue;
    }
    const trimmed = entry.trim();
    if (!trimmed || trimmed.length > 120 || isDisallowedUriToken(trimmed)) {
      continue;
    }
    if (seen.has(trimmed)) {
      continue;
    }
    seen.add(trimmed);
    clean.push(trimmed);
  }

  return clean;
}

function normalizeOutfitSeason(value) {
  if (typeof value !== 'string') {
    return null;
  }
  const normalized = value.trim().toLowerCase();
  return ALLOWED_SEASONS.has(normalized) ? normalized : null;
}

/**
 * Validates and normalizes an outfit record.
 * Whitelists schema fields strictly so image binaries or file URIs are never
 * stored in persisted outfit records.
 */
export function validateAndNormalizeOutfit(
  raw,
  { allowGenerateId = false, defaultTimestamps = false } = {}
) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, outfit: null, error: 'Outfit must be an object.' };
  }

  const rawId = typeof raw.id === 'string' ? raw.id.trim() : '';
  const id = rawId || (allowGenerateId ? generateOutfitId() : '');
  if (!id || isDisallowedUriToken(id)) {
    return { valid: false, outfit: null, error: 'Outfit requires a valid id.' };
  }

  const name =
    typeof raw.name === 'string' ? raw.name.trim().slice(0, 100) : '';
  if (!name) {
    return { valid: false, outfit: null, error: 'Outfit requires a name.' };
  }

  const garmentIds = normalizeOutfitGarmentIds(raw.garmentIds);
  if (garmentIds.length === 0) {
    return {
      valid: false,
      outfit: null,
      error: 'Outfit requires at least one valid wardrobe garment ID.',
    };
  }

  if (raw.isFavorite !== undefined && typeof raw.isFavorite !== 'boolean') {
    return {
      valid: false,
      outfit: null,
      error: 'Outfit isFavorite must be a boolean.',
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
      outfit: null,
      error: 'Outfit requires a valid createdAt timestamp.',
    };
  }

  const updatedAt =
    normalizeIsoTimestamp(raw.updatedAt) ||
    (defaultTimestamps ? createdAt : null);
  if (!updatedAt) {
    return {
      valid: false,
      outfit: null,
      error: 'Outfit requires a valid updatedAt timestamp.',
    };
  }

  const outfit = {
    id,
    schemaVersion: OUTFIT_SCHEMA_VERSION,
    name,
    garmentIds,
    styleId: normalizeNullableString(raw.styleId, 80),
    styleName: normalizeNullableString(raw.styleName, 80),
    occasion: normalizeOptionalString(raw.occasion, 60),
    season: normalizeOutfitSeason(raw.season),
    notes: normalizeOptionalString(raw.notes, 500),
    isFavorite,
    createdAt,
    updatedAt,
    syncStatus:
      typeof raw.syncStatus === 'string' && raw.syncStatus.trim().length > 0
        ? raw.syncStatus.trim()
        : 'local_only',
  };

  return { valid: true, outfit, error: null };
}

/**
 * Creates a validated, normalized outfit record.
 * Returns null if required fields are missing or invalid.
 */
export function createOutfit(input) {
  const result = validateAndNormalizeOutfit(input, {
    allowGenerateId: true,
    defaultTimestamps: true,
  });
  return result.valid ? result.outfit : null;
}

/**
 * Produces an updated copy of an existing outfit, preserving id and createdAt
 * and advancing updatedAt. Returns null if the resulting record is invalid.
 */
export function updateOutfit(existingOutfit, patch) {
  const baseCheck = validateAndNormalizeOutfit(existingOutfit);
  if (
    !baseCheck.valid ||
    !patch ||
    typeof patch !== 'object' ||
    Array.isArray(patch)
  ) {
    return null;
  }

  const prevTime = Date.parse(baseCheck.outfit.updatedAt);
  const nowMs = Date.now();
  const nextUpdatedAt = new Date(
    Number.isFinite(prevTime) && nowMs <= prevTime ? prevTime + 1 : nowMs
  ).toISOString();

  const merged = {
    ...baseCheck.outfit,
    ...patch,
    id: baseCheck.outfit.id,
    schemaVersion: OUTFIT_SCHEMA_VERSION,
    createdAt: baseCheck.outfit.createdAt,
    updatedAt: nextUpdatedAt,
  };

  const nextCheck = validateAndNormalizeOutfit(merged);
  return nextCheck.valid ? nextCheck.outfit : null;
}

export function toggleOutfitFavorite(outfit) {
  if (!outfit || typeof outfit !== 'object') {
    return null;
  }
  return updateOutfit(outfit, { isFavorite: !outfit.isFavorite });
}

/**
 * Resolves an outfit's garmentIds against live My Wardrobe items without
 * duplicating files or mutating either collection.
 * Gracefully reports any garment IDs whose wardrobe items were deleted.
 */
export function resolveOutfitGarments(outfit, wardrobeItems = []) {
  if (!outfit || !Array.isArray(outfit.garmentIds)) {
    return {
      resolvedItems: [],
      missingIds: [],
      missingCount: 0,
      isComplete: true,
    };
  }

  const lookup = new Map();
  if (Array.isArray(wardrobeItems)) {
    for (const item of wardrobeItems) {
      if (item && typeof item.id === 'string') {
        lookup.set(item.id, item);
      }
    }
  }

  const resolvedItems = [];
  const missingIds = [];

  for (const id of outfit.garmentIds) {
    const match = lookup.get(id);
    if (match) {
      resolvedItems.push(match);
    } else {
      missingIds.push(id);
    }
  }

  return {
    resolvedItems,
    missingIds,
    missingCount: missingIds.length,
    isComplete: missingIds.length === 0,
  };
}

export function searchOutfits(outfits, query, wardrobeItems = []) {
  if (!Array.isArray(outfits)) {
    return [];
  }
  const normalizedQuery =
    typeof query === 'string' ? query.trim().toLowerCase() : '';
  if (!normalizedQuery) {
    return [...outfits];
  }

  const tokens = normalizedQuery.split(/\s+/).filter(Boolean);

  return outfits.filter((outfit) => {
    if (!outfit || typeof outfit !== 'object') {
      return false;
    }

    const garmentParts = [];
    if (Array.isArray(wardrobeItems) && wardrobeItems.length > 0) {
      const { resolvedItems } = resolveOutfitGarments(outfit, wardrobeItems);
      for (const item of resolvedItems) {
        garmentParts.push(
          getGarmentDisplayTitle(item),
          item.garmentType,
          item.brand,
          item.mainColor && item.mainColor.name
        );
      }
    }

    const haystack = [
      outfit.name,
      outfit.styleName,
      outfit.occasion,
      outfit.season,
      outfit.notes,
      ...garmentParts,
    ]
      .filter((part) => typeof part === 'string' && part.length > 0)
      .join(' ')
      .toLowerCase();

    return tokens.every((token) => haystack.includes(token));
  });
}

export function filterOutfits(
  outfits,
  {
    favoritesOnly = false,
    season = null,
    styleId = null,
    garmentId = null,
    query = '',
  } = {},
  wardrobeItems = []
) {
  if (!Array.isArray(outfits)) {
    return [];
  }

  const normalizedSeason = normalizeOutfitSeason(season);
  const normalizedStyleId = normalizeNullableString(styleId, 80);
  const normalizedGarmentId = normalizeNullableString(garmentId, 120);

  const filtered = outfits.filter((outfit) => {
    if (!outfit || typeof outfit !== 'object') {
      return false;
    }
    if (favoritesOnly && !outfit.isFavorite) {
      return false;
    }
    if (normalizedSeason && outfit.season !== normalizedSeason) {
      return false;
    }
    if (normalizedStyleId && outfit.styleId !== normalizedStyleId) {
      return false;
    }
    if (
      normalizedGarmentId &&
      (!Array.isArray(outfit.garmentIds) ||
        !outfit.garmentIds.includes(normalizedGarmentId))
    ) {
      return false;
    }
    return true;
  });

  return searchOutfits(filtered, query, wardrobeItems);
}

export function sortOutfits(outfits, sortBy = OUTFIT_SORT_OPTIONS.NEWEST) {
  if (!Array.isArray(outfits)) {
    return [];
  }

  const copy = [...outfits];

  if (sortBy === OUTFIT_SORT_OPTIONS.OLDEST) {
    return copy.sort((a, b) => {
      const diff = Date.parse(a.createdAt || '') - Date.parse(b.createdAt || '');
      if (Number.isFinite(diff) && diff !== 0) {
        return diff;
      }
      return String(a.id || '').localeCompare(String(b.id || ''));
    });
  }

  if (sortBy === OUTFIT_SORT_OPTIONS.NAME_ASC) {
    return copy.sort((a, b) =>
      String(a.name || '').localeCompare(String(b.name || ''))
    );
  }

  return copy.sort((a, b) => {
    const diff = Date.parse(b.createdAt || '') - Date.parse(a.createdAt || '');
    if (Number.isFinite(diff) && diff !== 0) {
      return diff;
    }
    return String(a.id || '').localeCompare(String(b.id || ''));
  });
}
