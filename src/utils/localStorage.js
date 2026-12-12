import AsyncStorage from '@react-native-async-storage/async-storage';
import { validateAndNormalizeAvatarProfile } from './avatarProfileModel';
import {
  createEmptyNotificationHistory,
  validateAndNormalizeNotificationHistory,
} from './notificationHistoryModel';
import {
  createDefaultNotificationPreferences,
  validateAndNormalizeNotificationPreferences,
} from './notificationPreferencesModel';
import { validateAndNormalizeOutfit } from './outfitModel';
import {
  createEmptyPendingWeatherAdvisoryState,
  sanitizePendingWeatherAdvisoryState,
} from './pendingWeatherAdvisoryModel';
import { validateAndNormalizeOutfitPlanner } from './outfitPlannerModel';
import { validateAndNormalizeStyleDiaryState } from './styleDiaryModel';
import { validateAndNormalizeSuitcaseState } from './suitcaseModel';
import { validateAndNormalizeUserStyleProfile } from './userStyleProfileModel';
import { validateAndNormalizeWardrobeItem } from './wardrobeModel';
import {
  buildLocationCacheKey,
  sanitizeWeatherLocation,
} from './weatherLocationModel';

export const STORAGE_KEYS = {
  SAVED_COLOR_MATCHES: '@stylestudio/savedColorMatches',
  PERSONAL_COLOR_PROFILE: '@stylestudio/personalColorProfile',
  RECOLOR_EXPERIMENTS: '@stylestudio/recolorExperiments',
  WARDROBE_ITEMS: '@stylestudio/wardrobeItems',
  SAVED_OUTFITS: '@stylestudio/savedOutfits',
  AVATAR_PROFILE: '@stylestudio/avatarProfile',
  USER_STYLE_PROFILE: '@stylestudio/userStyleProfile',
  OUTFIT_PLANNER: '@stylestudio/outfitPlanner',
  SUITCASE_TRIPS: '@stylestudio/suitcaseTrips',
  STYLE_DIARY_ENTRIES: '@stylestudio/styleDiaryEntries',
  NOTIFICATION_PREFERENCES: '@stylestudio/notificationPreferences',
  NOTIFICATION_HISTORY: '@stylestudio/notificationHistory',
  PENDING_WEATHER_ADVISORIES: '@stylestudio/pendingWeatherAdvisories',
  WEATHER_LOCATION: '@stylestudio/weatherLocation',
  HOME_WEATHER_CACHE: '@stylestudio/homeWeatherCache',
};

/**
 * Normalizes a hex string to canonical uppercase #RRGGBB format, or null if invalid.
 */
function canonicalizeHex(hex) {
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

/**
 * Produces an order-independent canonical signature for a list of selected colors.
 * Uses canonical uppercase HEX when available so preset and custom picker colors
 * with the same HEX are treated as identical, falling back to `.id` for strings.
 */
export function normalizeColorSignature(colors) {
  if (!Array.isArray(colors)) {
    return '';
  }

  return colors
    .map((item) => {
      if (typeof item === 'string') {
        return canonicalizeHex(item) || item.trim();
      }
      if (item && typeof item === 'object') {
        return (
          canonicalizeHex(item.hex) ||
          (typeof item.id === 'string' ? item.id.trim() : '')
        );
      }
      return '';
    })
    .filter((token) => token.length > 0)
    .sort()
    .join('|');
}

function sanitizeColorMatchLayers(rawLayers) {
  if (!rawLayers || typeof rawLayers !== 'object' || Array.isArray(rawLayers)) {
    return null;
  }
  const toScore = (val) =>
    typeof val === 'number' && Number.isFinite(val)
      ? Math.max(0, Math.min(100, Math.round(val)))
      : null;

  const colorTheory = toScore(rawLayers.colorTheory);
  const fashionHarmony = toScore(rawLayers.fashionHarmony);
  if (colorTheory === null || fashionHarmony === null) {
    return null;
  }

  let personalCompatibility = null;
  if (
    rawLayers.personalCompatibility !== null &&
    rawLayers.personalCompatibility !== undefined
  ) {
    const parsedPersonal = toScore(rawLayers.personalCompatibility);
    if (parsedPersonal === null) {
      return null;
    }
    personalCompatibility = parsedPersonal;
  }

  const personalCompatibilityIncluded =
    personalCompatibility !== null &&
    Boolean(rawLayers.personalCompatibilityIncluded);

  return {
    colorTheory,
    fashionHarmony,
    personalCompatibility,
    personalCompatibilityIncluded,
  };
}

/**
 * Validates and normalizes saved Color Match entries loaded from storage.
 * Safely drops malformed entries and deduplicates order-independently.
 * Backward-compatible with v1 records (without layers) and v2 records (with layers).
 */
export function sanitizeSavedColorMatches(raw) {
  if (!Array.isArray(raw)) {
    return [];
  }

  const seenSignatures = new Set();
  const validEntries = [];

  for (const entry of raw) {
    if (!entry || typeof entry !== 'object' || !Array.isArray(entry.colors)) {
      continue;
    }

    const validColors = entry.colors
      .filter(
        (c) =>
          c &&
          typeof c === 'object' &&
          typeof c.hex === 'string' &&
          canonicalizeHex(c.hex) !== null
      )
      .map((c) => {
        const hex = canonicalizeHex(c.hex);
        return {
          ...c,
          id:
            typeof c.id === 'string' && c.id.length > 0
              ? c.id
              : hex,
          name:
            typeof c.name === 'string' && c.name.length > 0
              ? c.name
              : hex,
          hex,
        };
      });

    if (validColors.length < 2 || validColors.length > 5) {
      continue;
    }

    const normalizedSig = normalizeColorSignature(validColors);
    if (!normalizedSig || seenSignatures.has(normalizedSig)) {
      continue;
    }

    seenSignatures.add(normalizedSig);
    const cleanLayers = sanitizeColorMatchLayers(entry.layers);
    const normalizedEntry = {
      id:
        typeof entry.id === 'string' && entry.id.length > 0
          ? entry.id
          : `${normalizedSig}-${validEntries.length}`,
      signature: normalizedSig,
      colors: validColors,
      score:
        typeof entry.score === 'number' && Number.isFinite(entry.score)
          ? Math.max(0, Math.min(100, Math.round(entry.score)))
          : 0,
      label:
        typeof entry.label === 'string' && entry.label.length > 0
          ? entry.label
          : 'Saved Palette',
    };
    if (cleanLayers) {
      normalizedEntry.layers = cleanLayers;
    }
    validEntries.push(normalizedEntry);
  }

  return validEntries;
}

/**
 * Validates and normalizes a saved Personal Color Profile from storage.
 * Returns null safely if data is missing, malformed, or corrupted.
 */
export function sanitizePersonalColorProfile(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }

  if (!raw.answers || typeof raw.answers !== 'object' || Array.isArray(raw.answers)) {
    return null;
  }

  const allowedAnswerKeys = [
    'undertone',
    'skinDepth',
    'hairColor',
    'eyeColor',
    'naturalContrast',
    'colorCharacter',
    'outfitContrast',
    'favoriteNeutrals',
    'preferredCombination',
  ];

  const cleanAnswers = {};
  for (const key of allowedAnswerKeys) {
    const val = raw.answers[key];
    if (key === 'colorCharacter' || key === 'favoriteNeutrals') {
      if (Array.isArray(val)) {
        cleanAnswers[key] = val.filter(
          (item) => typeof item === 'string' && item.trim().length > 0
        );
      }
    } else if (typeof val === 'string' && val.trim().length > 0) {
      cleanAnswers[key] = val.trim();
    }
  }

  return {
    schemaVersion:
      typeof raw.schemaVersion === 'number' ? raw.schemaVersion : 1,
    source:
      typeof raw.source === 'string' && raw.source.length > 0
        ? raw.source
        : 'self_assessment',
    answers: cleanAnswers,
    updatedAt:
      typeof raw.updatedAt === 'string' && raw.updatedAt.length > 0
        ? raw.updatedAt
        : new Date().toISOString(),
    syncStatus:
      typeof raw.syncStatus === 'string' && raw.syncStatus.length > 0
        ? raw.syncStatus
        : 'local_only',
  };
}

export async function saveJson(key, value, storage = AsyncStorage) {
  try {
    const serialized = JSON.stringify(value);
    await storage.setItem(key, serialized);
    return true;
  } catch {
    return false;
  }
}

export async function loadJson(key, fallback = null, storage = AsyncStorage) {
  try {
    const raw = await storage.getItem(key);
    if (raw === null || raw === undefined || raw === '') {
      return fallback;
    }
    const parsed = JSON.parse(raw);
    return parsed === undefined ? fallback : parsed;
  } catch {
    return fallback;
  }
}

export async function removeItem(key, storage = AsyncStorage) {
  try {
    await storage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

/**
 * Validates and sanitizes saved Try Different Colors experiment metadata.
 * Rejects any embedded base64/data URIs so AsyncStorage never holds large binaries.
 */
export function sanitizeRecolorExperiments(raw) {
  if (!Array.isArray(raw)) {
    return [];
  }

  const isSafeFileUri = (u) =>
    typeof u === 'string' &&
    u.trim().length > 0 &&
    !u.trim().toLowerCase().startsWith('data:');

  const seenIds = new Set();
  const clean = [];

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    if (typeof item.id !== 'string' || !item.id.trim() || seenIds.has(item.id)) {
      continue;
    }
    if (!isSafeFileUri(item.originalUri) || !isSafeFileUri(item.resultUri)) {
      continue;
    }
    const targetHex = canonicalizeHex(item.targetHex);
    if (!targetHex) continue;

    seenIds.add(item.id);
    clean.push({
      id: item.id,
      schemaVersion: 1,
      mode: item.mode === 'multi' ? 'multi' : 'single',
      sourceAssetId:
        typeof item.sourceAssetId === 'string' && item.sourceAssetId.trim()
          ? item.sourceAssetId
          : item.id,
      sourceType:
        item.sourceType === 'camera' ||
        item.sourceType === 'wardrobe' ||
        item.sourceType === 'outfit'
          ? item.sourceType
          : 'gallery',
      wardrobeItemId:
        typeof item.wardrobeItemId === 'string' ? item.wardrobeItemId : null,
      originalUri: item.originalUri,
      workingUri: isSafeFileUri(item.workingUri)
        ? item.workingUri
        : item.originalUri,
      maskUri: isSafeFileUri(item.maskUri) ? item.maskUri : null,
      resultUri: item.resultUri,
      targetHex,
      targetColorName:
        typeof item.targetColorName === 'string' && item.targetColorName.trim()
          ? item.targetColorName.trim()
          : targetHex,
      width: Number(item.width) || 0,
      height: Number(item.height) || 0,
      createdAt:
        typeof item.createdAt === 'string'
          ? item.createdAt
          : new Date().toISOString(),
    });
  }

  return clean;
}

/**
 * Validates and sanitizes persisted My Wardrobe items.
 * Drops malformed entries, deduplicates by stable ID, and rejects any
 * embedded base64/data URIs so AsyncStorage never holds image binaries.
 */
export function sanitizeWardrobeItems(raw) {
  if (!Array.isArray(raw)) {
    return [];
  }

  const seenIds = new Set();
  const clean = [];

  for (const entry of raw) {
    const result = validateAndNormalizeWardrobeItem(entry, {
      allowGenerateId: false,
      defaultTimestamps: false,
    });
    if (!result.valid || !result.item || seenIds.has(result.item.id)) {
      continue;
    }
    seenIds.add(result.item.id);
    clean.push(result.item);
  }

  return clean;
}

export async function loadWardrobeItems(storage = AsyncStorage) {
  const stored = await loadJson(STORAGE_KEYS.WARDROBE_ITEMS, [], storage);
  return sanitizeWardrobeItems(stored);
}

export async function saveWardrobeItems(items, storage = AsyncStorage) {
  const clean = sanitizeWardrobeItems(items);
  return saveJson(STORAGE_KEYS.WARDROBE_ITEMS, clean, storage);
}

/**
 * Validates and sanitizes persisted Outfit Studio records.
 * Drops malformed entries, deduplicates by stable ID, and ensures no image
 * binaries or file URIs are ever serialized in outfit metadata.
 */
export function sanitizeSavedOutfits(raw) {
  if (!Array.isArray(raw)) {
    return [];
  }

  const seenIds = new Set();
  const clean = [];

  for (const entry of raw) {
    const result = validateAndNormalizeOutfit(entry, {
      allowGenerateId: false,
      defaultTimestamps: false,
    });
    if (!result.valid || !result.outfit || seenIds.has(result.outfit.id)) {
      continue;
    }
    seenIds.add(result.outfit.id);
    clean.push(result.outfit);
  }

  return clean;
}

export async function loadSavedOutfits(storage = AsyncStorage) {
  const stored = await loadJson(STORAGE_KEYS.SAVED_OUTFITS, [], storage);
  return sanitizeSavedOutfits(stored);
}

export async function saveSavedOutfits(outfits, storage = AsyncStorage) {
  const clean = sanitizeSavedOutfits(outfits);
  return saveJson(STORAGE_KEYS.SAVED_OUTFITS, clean, storage);
}

/**
 * Validates and sanitizes the persisted My Avatar preference profile.
 * Stores only lightweight JSON preferences — strips unknown fields and never
 * persists photos or image binaries.
 */
export function sanitizeAvatarProfile(raw) {
  const result = validateAndNormalizeAvatarProfile(raw, {
    defaultTimestamp: false,
  });
  return result.valid ? result.profile : null;
}

export async function loadAvatarProfile(storage = AsyncStorage) {
  const stored = await loadJson(STORAGE_KEYS.AVATAR_PROFILE, null, storage);
  return sanitizeAvatarProfile(stored);
}

export async function saveAvatarProfile(profile, storage = AsyncStorage) {
  const clean = sanitizeAvatarProfile(profile);
  if (!clean) {
    return false;
  }
  return saveJson(STORAGE_KEYS.AVATAR_PROFILE, clean, storage);
}

/**
 * Validates and sanitizes the persisted User Style Profile preferences.
 * Stores only lightweight JSON preference arrays — drops unknown fields
 * and never persists photos or image binaries.
 */
export function sanitizeUserStyleProfile(raw) {
  const result = validateAndNormalizeUserStyleProfile(raw, {
    defaultTimestamp: false,
  });
  return result.valid ? result.profile : null;
}

export async function loadUserStyleProfile(storage = AsyncStorage) {
  const stored = await loadJson(STORAGE_KEYS.USER_STYLE_PROFILE, null, storage);
  return sanitizeUserStyleProfile(stored);
}

export async function saveUserStyleProfile(profile, storage = AsyncStorage) {
  const clean = sanitizeUserStyleProfile(profile);
  if (!clean) {
    return false;
  }
  return saveJson(STORAGE_KEYS.USER_STYLE_PROFILE, clean, storage);
}

/**
 * Validates and sanitizes the persisted Outfit Planner schedule.
 * Stores only YYYY-MM-DD date keys and stable outfitId references —
 * never image binaries or file URIs.
 */
export function sanitizeOutfitPlanner(raw) {
  const result = validateAndNormalizeOutfitPlanner(raw, {
    defaultTimestamp: false,
  });
  return result.valid ? result.planner : null;
}

export async function loadOutfitPlanner(storage = AsyncStorage) {
  const stored = await loadJson(STORAGE_KEYS.OUTFIT_PLANNER, null, storage);
  return sanitizeOutfitPlanner(stored);
}

export async function saveOutfitPlanner(planner, storage = AsyncStorage) {
  const clean = sanitizeOutfitPlanner(planner);
  if (!clean) {
    return false;
  }
  return saveJson(STORAGE_KEYS.OUTFIT_PLANNER, clean, storage);
}

/**
 * Validates and sanitizes the persisted Suitcase / Packing List state.
 * Stores only lightweight JSON trip, destination, weather snapshot, and
 * garmentId / custom essential references — never image binaries or file URIs.
 */
export function sanitizeSuitcaseTrips(raw) {
  const result = validateAndNormalizeSuitcaseState(raw, {
    defaultTimestamp: false,
  });
  return result.valid ? result.state : null;
}

export async function loadSuitcaseTrips(storage = AsyncStorage) {
  const stored = await loadJson(STORAGE_KEYS.SUITCASE_TRIPS, null, storage);
  return sanitizeSuitcaseTrips(stored);
}

export async function saveSuitcaseTrips(suitcaseState, storage = AsyncStorage) {
  const clean = sanitizeSuitcaseTrips(suitcaseState);
  if (!clean) {
    return false;
  }
  return saveJson(STORAGE_KEYS.SUITCASE_TRIPS, clean, storage);
}

/**
 * Validates and sanitizes the persisted My Style Diary entries state.
 * Stores only lightweight JSON metadata and persistent local file URIs —
 * never base64 image binaries, HTTP URLs, or cache/temp URIs.
 */
export function sanitizeStyleDiaryEntries(raw) {
  const result = validateAndNormalizeStyleDiaryState(raw, {
    defaultTimestamp: false,
  });
  return result.valid ? result.state : null;
}

export async function loadStyleDiaryEntries(storage = AsyncStorage) {
  const stored = await loadJson(STORAGE_KEYS.STYLE_DIARY_ENTRIES, null, storage);
  return sanitizeStyleDiaryEntries(stored);
}

export async function saveStyleDiaryEntries(diaryState, storage = AsyncStorage) {
  const clean = sanitizeStyleDiaryEntries(diaryState);
  if (!clean) {
    return false;
  }
  return saveJson(STORAGE_KEYS.STYLE_DIARY_ENTRIES, clean, storage);
}

/**
 * Validates and sanitizes persisted Notification Preferences.
 * Never persists secrets, API keys, or implied OS permission grants.
 */
export function sanitizeNotificationPreferences(raw) {
  const result = validateAndNormalizeNotificationPreferences(raw, {
    defaultTimestamp: false,
  });
  return result.valid ? result.preferences : null;
}

export async function loadNotificationPreferences(storage = AsyncStorage) {
  const stored = await loadJson(
    STORAGE_KEYS.NOTIFICATION_PREFERENCES,
    null,
    storage
  );
  return (
    sanitizeNotificationPreferences(stored) ||
    createDefaultNotificationPreferences()
  );
}

export async function saveNotificationPreferences(
  preferences,
  storage = AsyncStorage
) {
  const clean = sanitizeNotificationPreferences(preferences);
  if (!clean) {
    return false;
  }
  return saveJson(STORAGE_KEYS.NOTIFICATION_PREFERENCES, clean, storage);
}

/**
 * Validates and sanitizes persisted Notification History & Deduplication Ledger.
 * Stores only lightweight JSON records — never image binaries, URIs, or secrets.
 */
export function sanitizeNotificationHistory(raw) {
  const result = validateAndNormalizeNotificationHistory(raw, {
    defaultTimestamp: false,
  });
  return result.valid ? result.history : null;
}

export async function loadNotificationHistory(storage = AsyncStorage) {
  const stored = await loadJson(
    STORAGE_KEYS.NOTIFICATION_HISTORY,
    null,
    storage
  );
  return (
    sanitizeNotificationHistory(stored) || createEmptyNotificationHistory()
  );
}

export async function saveNotificationHistory(history, storage = AsyncStorage) {
  const clean = sanitizeNotificationHistory(history);
  if (!clean) {
    return false;
  }
  return saveJson(STORAGE_KEYS.NOTIFICATION_HISTORY, clean, storage);
}


/**
 * Pending (undecided) Weather Outfit Advisories. Load never throws and never
 * touches other storage keys; incompatible data yields an empty state.
 */
export function sanitizePendingWeatherAdvisories(raw) {
  return sanitizePendingWeatherAdvisoryState(raw);
}

export async function loadPendingWeatherAdvisories(storage = AsyncStorage) {
  const stored = await loadJson(
    STORAGE_KEYS.PENDING_WEATHER_ADVISORIES,
    null,
    storage
  );
  return (
    sanitizePendingWeatherAdvisoryState(stored) ||
    createEmptyPendingWeatherAdvisoryState()
  );
}

export async function savePendingWeatherAdvisories(
  advisories,
  storage = AsyncStorage
) {
  const clean = sanitizePendingWeatherAdvisoryState({
    schemaVersion: 1,
    advisories: Array.isArray(advisories) ? advisories : [],
    updatedAt: new Date().toISOString(),
  });
  if (!clean) {
    return false;
  }
  return saveJson(STORAGE_KEYS.PENDING_WEATHER_ADVISORIES, clean, storage);
}

/**
 * Profile Weather Location (Automatic or Manual City) and cached 16-day
 * Open-Meteo snapshot for non-travel Planner dates.
 */
export async function loadWeatherLocation(storage = AsyncStorage) {
  const stored = await loadJson(STORAGE_KEYS.WEATHER_LOCATION, null, storage);
  return sanitizeWeatherLocation(stored);
}

export async function saveWeatherLocation(location, storage = AsyncStorage) {
  const clean = sanitizeWeatherLocation(location);
  if (!clean) {
    return false;
  }
  return saveJson(STORAGE_KEYS.WEATHER_LOCATION, clean, storage);
}

export async function loadHomeWeatherCache(storage = AsyncStorage) {
  const stored = await loadJson(STORAGE_KEYS.HOME_WEATHER_CACHE, null, storage);
  if (
    !stored ||
    typeof stored !== 'object' ||
    typeof stored.locationKey !== 'string' ||
    !stored.snapshot ||
    typeof stored.snapshot !== 'object'
  ) {
    return null;
  }
  return stored;
}

export async function saveHomeWeatherCache(
  location,
  snapshot,
  storage = AsyncStorage
) {
  const locationKey = buildLocationCacheKey(location);
  if (!locationKey || !snapshot || typeof snapshot !== 'object') {
    return false;
  }
  return saveJson(
    STORAGE_KEYS.HOME_WEATHER_CACHE,
    { locationKey, snapshot },
    storage
  );
}