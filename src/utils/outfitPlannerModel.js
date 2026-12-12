// Pure local-first data model, calendar math, validation, and resolution
// helpers for StyleStudio's Outfit Planner (schemaVersion: 2).
// Stores ONLY local YYYY-MM-DD date keys and arrays of stable outfitId
// references — never image binaries, file URIs, or duplicated garment records.
// Backward-compatible with schemaVersion 1 single-object entriesByDate records
// and legacy flat entries arrays.

import { WARDROBE_SEASON_IDS } from '../data/wardrobeTaxonomy.js';
import { resolveOutfitGarments } from './outfitModel.js';

export const OUTFIT_PLANNER_SCHEMA_VERSION = 2;
export const MAX_ENTRIES_PER_DATE = 6;

export const WEEKDAY_SHORT_LABELS = [
  'Mon',
  'Tue',
  'Wed',
  'Thu',
  'Fri',
  'Sat',
  'Sun',
];

const MONTH_SHORT_LABELS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const ALLOWED_SEASONS = new Set(WARDROBE_SEASON_IDS);
const CANONICAL_SEASON_ORDER = ['spring', 'summer', 'autumn', 'winter'];
const CANONICAL_STYLE_NAMES = {
  'old-money': 'old money',
  minimalist: 'minimalist',
  classic: 'classic',
  casual: 'casual',
  streetwear: 'streetwear',
  bohemian: 'bohemian',
  gothic: 'gothic',
  sporty: 'sporty',
};
const DATE_KEY_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const MAX_PLANNED_DATES = 365;

function pad2(num) {
  return String(num).padStart(2, '0');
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

function normalizePlannerSeason(value) {
  if (typeof value !== 'string') {
    return null;
  }
  const clean = value.trim().toLowerCase();
  return ALLOWED_SEASONS.has(clean) ? clean : null;
}

function normalizeOutfitId(value) {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 120 || isDisallowedUriToken(trimmed)) {
    return null;
  }
  return trimmed;
}

function normalizeEntryId(value) {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 120 || isDisallowedUriToken(trimmed)) {
    return null;
  }
  return trimmed;
}

/**
 * Generates a deterministic, collision-free fallback entryId for a date.
 */
function buildDeterministicEntryId(dateKey, usedEntryIds) {
  let seq = 1;
  while (usedEntryIds.has(`plan-${dateKey}-${seq}`)) {
    seq += 1;
  }
  const id = `plan-${dateKey}-${seq}`;
  usedEntryIds.add(id);
  return id;
}

/**
 * Validates strict YYYY-MM-DD format and verifies it represents a real calendar date.
 */
export function isValidDateKey(value) {
  if (typeof value !== 'string') {
    return false;
  }
  const match = DATE_KEY_REGEX.exec(value.trim());
  if (!match) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const probe = new Date(year, month - 1, day, 12, 0, 0, 0);
  return (
    probe.getFullYear() === year &&
    probe.getMonth() === month - 1 &&
    probe.getDate() === day
  );
}

/**
 * Formats a JS Date into a local YYYY-MM-DD key using local calendar components
 * (never shifts across timezone midnight like toISOString()).
 */
export function formatLocalDateKey(date = new Date()) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    return null;
  }
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/**
 * Parses a validated YYYY-MM-DD string into a local noon Date object
 * (noon avoids daylight-saving midnight boundary shifts).
 */
export function parseLocalDateKey(dateKey) {
  if (!isValidDateKey(dateKey)) {
    return null;
  }
  const [year, month, day] = dateKey.trim().split('-').map(Number);
  return new Date(year, month - 1, day, 12, 0, 0, 0);
}

export function addDaysToDateKey(dateKey, deltaDays) {
  const base = parseLocalDateKey(dateKey);
  if (!base || typeof deltaDays !== 'number' || !Number.isFinite(deltaDays)) {
    return null;
  }
  base.setDate(base.getDate() + Math.trunc(deltaDays));
  return formatLocalDateKey(base);
}

/**
 * Returns the Monday YYYY-MM-DD dateKey for the Monday–Sunday week containing dateKey.
 */
export function getWeekStartDateKey(dateKey) {
  const date = parseLocalDateKey(dateKey);
  if (!date) {
    return null;
  }
  // JS getDay(): 0 = Sun, 1 = Mon, ..., 6 = Sat -> convert to 0 = Mon..6 = Sun
  const mondayOffset = (date.getDay() + 6) % 7;
  date.setDate(date.getDate() - mondayOffset);
  return formatLocalDateKey(date);
}

/**
 * Returns the 7 days (Monday through Sunday) for the week containing anchorDateKey.
 */
export function getWeekDays(anchorDateKey, todayDateKey = formatLocalDateKey()) {
  const mondayKey = getWeekStartDateKey(anchorDateKey);
  if (!mondayKey) {
    return [];
  }
  const cleanToday = isValidDateKey(todayDateKey) ? todayDateKey.trim() : null;
  const days = [];

  for (let i = 0; i < 7; i += 1) {
    const key = addDaysToDateKey(mondayKey, i);
    const parsed = parseLocalDateKey(key);
    days.push({
      dateKey: key,
      dayOfMonth: parsed.getDate(),
      monthLabel: MONTH_SHORT_LABELS[parsed.getMonth()],
      weekdayIndex: i,
      shortLabel: WEEKDAY_SHORT_LABELS[i],
      isToday: cleanToday !== null && key === cleanToday,
    });
  }

  return days;
}

export function getPreviousWeekDateKey(anchorDateKey) {
  const monday = getWeekStartDateKey(anchorDateKey);
  return monday ? addDaysToDateKey(monday, -7) : null;
}

export function getNextWeekDateKey(anchorDateKey) {
  const monday = getWeekStartDateKey(anchorDateKey);
  return monday ? addDaysToDateKey(monday, 7) : null;
}

export function formatWeekRangeLabel(anchorDateKey) {
  const days = getWeekDays(anchorDateKey);
  if (days.length !== 7) {
    return '';
  }
  const first = parseLocalDateKey(days[0].dateKey);
  const last = parseLocalDateKey(days[6].dateKey);
  const firstMonth = MONTH_SHORT_LABELS[first.getMonth()];
  const lastMonth = MONTH_SHORT_LABELS[last.getMonth()];

  if (first.getFullYear() !== last.getFullYear()) {
    return `${firstMonth} ${first.getDate()}, ${first.getFullYear()} – ${lastMonth} ${last.getDate()}, ${last.getFullYear()}`;
  }
  if (first.getMonth() === last.getMonth()) {
    return `${firstMonth} ${first.getDate()} – ${last.getDate()}, ${last.getFullYear()}`;
  }
  return `${firstMonth} ${first.getDate()} – ${lastMonth} ${last.getDate()}, ${last.getFullYear()}`;
}

function sanitizePlannerEntry(rawEntry, fallbackDateKey = null) {
  if (!rawEntry || typeof rawEntry !== 'object' || Array.isArray(rawEntry)) {
    return null;
  }

  const candidateDate =
    typeof rawEntry.dateKey === 'string' && rawEntry.dateKey.trim()
      ? rawEntry.dateKey.trim()
      : typeof fallbackDateKey === 'string'
        ? fallbackDateKey.trim()
        : '';

  if (!isValidDateKey(candidateDate)) {
    return null;
  }

  const outfitId = normalizeOutfitId(rawEntry.outfitId);
  if (!outfitId) {
    return null;
  }

  const nowIso = new Date().toISOString();
  const createdAt = normalizeIsoTimestamp(rawEntry.createdAt) || nowIso;
  const updatedAt = normalizeIsoTimestamp(rawEntry.updatedAt) || createdAt;

  const travelTripId = normalizeEntryId(rawEntry.travelTripId);
  const travelLookId = normalizeEntryId(rawEntry.travelLookId);
  const rawTimeOfDay =
    typeof rawEntry.timeOfDay === 'string'
      ? rawEntry.timeOfDay.trim().toLowerCase()
      : '';
  const timeOfDay =
    rawTimeOfDay === 'daytime'
      ? 'Daytime'
      : rawTimeOfDay === 'evening'
        ? 'Evening'
        : null;

  return {
    entryId: normalizeEntryId(rawEntry.entryId),
    dateKey: candidateDate,
    outfitId,
    planTitle: normalizeOptionalString(rawEntry.planTitle, 80),
    occasion: normalizeOptionalString(rawEntry.occasion, 60),
    season: normalizePlannerSeason(rawEntry.season),
    note: normalizeOptionalString(rawEntry.note, 240),
    ...(travelTripId ? { travelTripId } : {}),
    ...(travelLookId ? { travelLookId } : {}),
    ...(timeOfDay ? { timeOfDay } : {}),
    createdAt,
    updatedAt,
  };
}

export function createEmptyOutfitPlanner(nowIso = new Date().toISOString()) {
  const safeIso = normalizeIsoTimestamp(nowIso) || new Date().toISOString();
  return {
    schemaVersion: OUTFIT_PLANNER_SCHEMA_VERSION,
    entriesByDate: {},
    updatedAt: safeIso,
    syncStatus: 'local_only',
  };
}

/**
 * Validates and sanitizes a persisted or in-memory Outfit Planner record into
 * schemaVersion 2 (entriesByDate[dateKey] = Entry[]).
 * - Accepts v2 entriesByDate arrays
 * - Backward-compatibly migrates v1 entriesByDate single-object values
 * - Backward-compatibly migrates legacy flat entries arrays
 * - Deduplicates same outfitId on the same date (keeping most recently updated)
 * - Enforces MAX_ENTRIES_PER_DATE and prevents entryId collisions
 * - Strips unknown fields and rejects any URI/data tokens
 */
export function validateAndNormalizeOutfitPlanner(
  raw,
  { defaultTimestamp = false } = {}
) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      valid: false,
      planner: null,
      error: 'Outfit planner record must be an object.',
    };
  }

  const hasEntriesMap =
    raw.entriesByDate &&
    typeof raw.entriesByDate === 'object' &&
    !Array.isArray(raw.entriesByDate);
  const hasLegacyArray = Array.isArray(raw.entries);

  if (!defaultTimestamp && !hasEntriesMap && !hasLegacyArray) {
    return {
      valid: false,
      planner: null,
      error: 'Outfit planner record contains no recognized entries container.',
    };
  }

  const groupedRaw = new Map();

  const pushCandidate = (entry) => {
    if (!entry) {
      return;
    }
    if (!groupedRaw.has(entry.dateKey)) {
      if (groupedRaw.size >= MAX_PLANNED_DATES) {
        return;
      }
      groupedRaw.set(entry.dateKey, []);
    }
    groupedRaw.get(entry.dateKey).push(entry);
  };

  if (hasEntriesMap) {
    for (const [key, val] of Object.entries(raw.entriesByDate)) {
      if (Array.isArray(val)) {
        for (const item of val) {
          pushCandidate(sanitizePlannerEntry(item, key));
        }
      } else if (val && typeof val === 'object') {
        // v1 single-object migration
        pushCandidate(sanitizePlannerEntry(val, key));
      }
    }
  } else if (hasLegacyArray) {
    for (const item of raw.entries) {
      pushCandidate(sanitizePlannerEntry(item));
    }
  }

  const entriesByDate = {};

  for (const [dateKey, list] of groupedRaw.entries()) {
    // Deduplicate same outfitId on the same date (keep most recently updated)
    const byOutfitId = new Map();
    const order = [];

    for (const entry of list) {
      const existing = byOutfitId.get(entry.outfitId);
      if (!existing) {
        byOutfitId.set(entry.outfitId, entry);
        order.push(entry.outfitId);
      } else if (Date.parse(entry.updatedAt) >= Date.parse(existing.updatedAt)) {
        byOutfitId.set(entry.outfitId, entry);
      }
    }

    const deduped = order
      .map((outfitId) => byOutfitId.get(outfitId))
      .slice(0, MAX_ENTRIES_PER_DATE);

    // Ensure stable, collision-free entryIds within this date
    const usedEntryIds = new Set();
    const finalized = deduped.map((entry) => {
      let entryId = entry.entryId;
      if (!entryId || usedEntryIds.has(entryId)) {
        entryId = buildDeterministicEntryId(dateKey, usedEntryIds);
      } else {
        usedEntryIds.add(entryId);
      }
      return {
        ...entry,
        entryId,
      };
    });

    if (finalized.length > 0) {
      entriesByDate[dateKey] = finalized;
    }
  }

  const updatedAt =
    normalizeIsoTimestamp(raw.updatedAt) || new Date().toISOString();

  return {
    valid: true,
    planner: {
      schemaVersion: OUTFIT_PLANNER_SCHEMA_VERSION,
      entriesByDate,
      updatedAt,
      syncStatus:
        typeof raw.syncStatus === 'string' && raw.syncStatus.trim().length > 0
          ? raw.syncStatus.trim()
          : 'local_only',
    },
    error: null,
  };
}

function advanceTimestamp(prevIso) {
  const nowMs = Date.now();
  const prevMs = typeof prevIso === 'string' ? Date.parse(prevIso) : NaN;
  return new Date(
    Number.isFinite(prevMs) && nowMs <= prevMs ? prevMs + 1 : nowMs
  ).toISOString();
}

function ensureBasePlanner(planner) {
  const check = validateAndNormalizeOutfitPlanner(planner, {
    defaultTimestamp: true,
  });
  return check.valid ? check.planner : createEmptyOutfitPlanner();
}

/**
 * Returns the normalized array of planned entries for dateKey ([] if none).
 */
export function getPlannedEntriesForDate(planner, dateKey) {
  if (!isValidDateKey(dateKey)) {
    return [];
  }
  const base = ensureBasePlanner(planner);
  const list = base.entriesByDate[dateKey.trim()];
  return Array.isArray(list) ? list : [];
}

/**
 * Checks whether outfitId is already planned on dateKey (optionally excluding
 * a specific entryId during replacement/update checks).
 */
export function hasOutfitPlannedOnDate(
  planner,
  dateKey,
  outfitId,
  { excludeEntryId = null } = {}
) {
  const cleanOutfitId = normalizeOutfitId(outfitId);
  if (!cleanOutfitId || !isValidDateKey(dateKey)) {
    return false;
  }
  const entries = getPlannedEntriesForDate(planner, dateKey);
  return entries.some(
    (entry) =>
      entry.outfitId === cleanOutfitId &&
      (!excludeEntryId || entry.entryId !== excludeEntryId)
  );
}

/**
 * Adds a new outfit assignment to dateKey without overwriting existing entries.
 * Returns a structured result:
 *   { ok: true, planner, entry, reason: null }
 *   { ok: false, planner: null, entry: null, reason: 'invalid_input' | 'duplicate_outfit' | 'max_entries_reached' }
 */
export function addOutfitToDate(
  planner,
  {
    dateKey,
    outfitId,
    planTitle = '',
    occasion = '',
    season = null,
    note = '',
    travelTripId = null,
    travelLookId = null,
    timeOfDay = null,
  } = {}
) {
  if (!isValidDateKey(dateKey)) {
    return { ok: false, planner: null, entry: null, reason: 'invalid_input' };
  }
  const cleanOutfitId = normalizeOutfitId(outfitId);
  if (!cleanOutfitId) {
    return { ok: false, planner: null, entry: null, reason: 'invalid_input' };
  }

  const cleanDateKey = dateKey.trim();
  const base = ensureBasePlanner(planner);
  const currentEntries = base.entriesByDate[cleanDateKey] || [];

  if (currentEntries.some((entry) => entry.outfitId === cleanOutfitId)) {
    return {
      ok: false,
      planner: null,
      entry: null,
      reason: 'duplicate_outfit',
    };
  }

  if (currentEntries.length >= MAX_ENTRIES_PER_DATE) {
    return {
      ok: false,
      planner: null,
      entry: null,
      reason: 'max_entries_reached',
    };
  }

  const usedEntryIds = new Set(currentEntries.map((e) => e.entryId));
  const entryId = buildDeterministicEntryId(cleanDateKey, usedEntryIds);
  const nextUpdatedAt = advanceTimestamp(base.updatedAt);

  const cleanTripId = normalizeEntryId(travelTripId);
  const cleanLookId = normalizeEntryId(travelLookId);
  const cleanTimeOfDay =
    typeof timeOfDay === 'string' &&
    ['daytime', 'evening'].includes(timeOfDay.trim().toLowerCase())
      ? timeOfDay.trim().toLowerCase() === 'daytime'
        ? 'Daytime'
        : 'Evening'
      : null;

  const newEntry = {
    entryId,
    dateKey: cleanDateKey,
    outfitId: cleanOutfitId,
    planTitle: normalizeOptionalString(planTitle, 80),
    occasion: normalizeOptionalString(occasion, 60),
    season: normalizePlannerSeason(season),
    note: normalizeOptionalString(note, 240),
    ...(cleanTripId ? { travelTripId: cleanTripId } : {}),
    ...(cleanLookId ? { travelLookId: cleanLookId } : {}),
    ...(cleanTimeOfDay ? { timeOfDay: cleanTimeOfDay } : {}),
    createdAt: nextUpdatedAt,
    updatedAt: nextUpdatedAt,
  };

  const nextPlanner = {
    ...base,
    entriesByDate: {
      ...base.entriesByDate,
      [cleanDateKey]: [...currentEntries, newEntry],
    },
    updatedAt: nextUpdatedAt,
  };

  return {
    ok: true,
    planner: nextPlanner,
    entry: newEntry,
    reason: null,
  };
}

/**
 * Convenience wrapper compatible with existing callers:
 * - When entryId is provided, updates/replaces that specific entry.
 * - When entryId is omitted, appends a new outfit via addOutfitToDate.
 * Returns the updated planner object or null on invalid/duplicate/limit.
 */
export function assignOutfitToDate(
  planner,
  {
    dateKey,
    outfitId,
    planTitle = '',
    occasion = '',
    season = null,
    note = '',
    entryId = null,
  } = {}
) {
  if (entryId) {
    return updatePlannedEntry(
      planner,
      dateKey,
      { outfitId, planTitle, occasion, season, note },
      entryId
    );
  }
  const res = addOutfitToDate(planner, {
    dateKey,
    outfitId,
    planTitle,
    occasion,
    season,
    note,
  });
  return res.ok ? res.planner : null;
}

/**
 * Replaces the assigned outfitId on a specific entryId (or first entry if
 * entryId is omitted), preserving its occasion, season, note, createdAt, and
 * entryId while leaving all sibling entries untouched.
 */
export function replacePlannedOutfit(
  planner,
  dateKey,
  newOutfitId,
  entryId = null
) {
  if (!isValidDateKey(dateKey)) {
    return null;
  }
  const cleanOutfitId = normalizeOutfitId(newOutfitId);
  if (!cleanOutfitId) {
    return null;
  }

  const cleanDateKey = dateKey.trim();
  const base = ensureBasePlanner(planner);
  const currentEntries = base.entriesByDate[cleanDateKey] || [];

  if (currentEntries.length === 0) {
    const added = addOutfitToDate(base, {
      dateKey: cleanDateKey,
      outfitId: cleanOutfitId,
    });
    return added.ok ? added.planner : null;
  }

  const targetIndex = entryId
    ? currentEntries.findIndex((e) => e.entryId === entryId)
    : 0;
  if (targetIndex === -1) {
    return null;
  }

  const target = currentEntries[targetIndex];
  // Prevent duplicate outfitId against sibling entries on the same date
  if (
    currentEntries.some(
      (e, idx) => idx !== targetIndex && e.outfitId === cleanOutfitId
    )
  ) {
    return null;
  }

  const nextUpdatedAt = advanceTimestamp(target.updatedAt);
  const updatedEntry = {
    ...target,
    outfitId: cleanOutfitId,
    updatedAt: nextUpdatedAt,
  };

  const nextList = [...currentEntries];
  nextList[targetIndex] = updatedEntry;

  return {
    ...base,
    entriesByDate: {
      ...base.entriesByDate,
      [cleanDateKey]: nextList,
    },
    updatedAt: advanceTimestamp(base.updatedAt),
  };
}

/**
 * Updates fields (outfitId, occasion, season, note) on a specific planned entry
 * (or first entry on that date if entryId is omitted), leaving sibling entries
 * completely untouched.
 */
export function updatePlannedEntry(planner, dateKey, patch, entryId = null) {
  if (
    !isValidDateKey(dateKey) ||
    !patch ||
    typeof patch !== 'object' ||
    Array.isArray(patch)
  ) {
    return null;
  }
  const cleanDateKey = dateKey.trim();
  const base = ensureBasePlanner(planner);
  const currentEntries = base.entriesByDate[cleanDateKey] || [];
  if (currentEntries.length === 0) {
    return null;
  }

  const targetIndex = entryId
    ? currentEntries.findIndex((e) => e.entryId === entryId)
    : 0;
  if (targetIndex === -1) {
    return null;
  }

  const existing = currentEntries[targetIndex];
  const nextOutfitId = Object.prototype.hasOwnProperty.call(patch, 'outfitId')
    ? normalizeOutfitId(patch.outfitId)
    : existing.outfitId;
  if (!nextOutfitId) {
    return null;
  }

  // Prevent duplicate outfitId against sibling entries on the same date
  if (
    currentEntries.some(
      (e, idx) => idx !== targetIndex && e.outfitId === nextOutfitId
    )
  ) {
    return null;
  }

  const nextUpdatedAt = advanceTimestamp(existing.updatedAt);
  const nextEntry = {
    ...existing,
    outfitId: nextOutfitId,
    planTitle: Object.prototype.hasOwnProperty.call(patch, 'planTitle')
      ? normalizeOptionalString(patch.planTitle, 80)
      : existing.planTitle || '',
    occasion: Object.prototype.hasOwnProperty.call(patch, 'occasion')
      ? normalizeOptionalString(patch.occasion, 60)
      : existing.occasion,
    season: Object.prototype.hasOwnProperty.call(patch, 'season')
      ? normalizePlannerSeason(patch.season)
      : existing.season,
    note: Object.prototype.hasOwnProperty.call(patch, 'note')
      ? normalizeOptionalString(patch.note, 240)
      : existing.note,
    updatedAt: nextUpdatedAt,
  };

  const nextList = [...currentEntries];
  nextList[targetIndex] = nextEntry;

  return {
    ...base,
    entriesByDate: {
      ...base.entriesByDate,
      [cleanDateKey]: nextList,
    },
    updatedAt: advanceTimestamp(base.updatedAt),
  };
}

/**
 * Removes either a specific entryId from dateKey (preserving all sibling entries)
 * or clears the entire dateKey when entryId is omitted.
 */
export function removeOutfitFromDate(planner, dateKey, entryId = null) {
  if (!isValidDateKey(dateKey)) {
    return null;
  }
  const cleanDateKey = dateKey.trim();
  const base = ensureBasePlanner(planner);
  const currentEntries = base.entriesByDate[cleanDateKey];
  if (!Array.isArray(currentEntries) || currentEntries.length === 0) {
    return base;
  }

  const nextEntriesMap = { ...base.entriesByDate };

  if (entryId) {
    const remaining = currentEntries.filter((e) => e.entryId !== entryId);
    if (remaining.length === currentEntries.length) {
      return base;
    }
    if (remaining.length === 0) {
      delete nextEntriesMap[cleanDateKey];
    } else {
      nextEntriesMap[cleanDateKey] = remaining;
    }
  } else {
    delete nextEntriesMap[cleanDateKey];
  }

  return {
    ...base,
    entriesByDate: nextEntriesMap,
    updatedAt: advanceTimestamp(base.updatedAt),
  };
}

function resolveSingleEntry(
  entry,
  savedOutfits,
  wardrobeItems,
  suitcaseTrips = []
) {
  const isTravelRef =
    Boolean(entry.travelLookId) ||
    (typeof entry.outfitId === 'string' &&
      entry.outfitId.startsWith('travel_look:'));

  if (isTravelRef) {
    const lookId =
      entry.travelLookId ||
      entry.outfitId.slice('travel_look:'.length).trim();
    let matchedLook = null;
    for (const trip of Array.isArray(suitcaseTrips) ? suitcaseTrips : []) {
      if (entry.travelTripId && trip?.id !== entry.travelTripId) {
        continue;
      }
      const found = (Array.isArray(trip?.travelLooks) ? trip.travelLooks : []).find(
        (l) => l && l.lookId === lookId
      );
      if (found) {
        matchedLook = found;
        break;
      }
    }
    if (!matchedLook) {
      return {
        entryId: entry.entryId,
        status: 'missing_outfit',
        entry,
        outfit: null,
        resolvedItems: [],
        missingGarmentIds: [],
        missingGarmentCount: 0,
        isOutfitMissing: true,
        isTravelLook: true,
      };
    }
    const virtualOutfit = {
      id: entry.outfitId,
      name: matchedLook.name || entry.planTitle || 'Travel Look',
      garmentIds: Array.isArray(matchedLook.garmentIds)
        ? matchedLook.garmentIds
        : [],
      occasion: matchedLook.occasion || entry.occasion || '',
      timeOfDay: matchedLook.timeOfDay || entry.timeOfDay || null,
      notes: matchedLook.note || entry.note || '',
    };
    const { resolvedItems, missingIds, missingCount } = resolveOutfitGarments(
      virtualOutfit,
      wardrobeItems
    );
    return {
      entryId: entry.entryId,
      status: missingCount > 0 ? 'partial_garments' : 'planned',
      entry,
      outfit: virtualOutfit,
      resolvedItems,
      missingGarmentIds: missingIds,
      missingGarmentCount: missingCount,
      isOutfitMissing: false,
      isTravelLook: true,
    };
  }

  const outfit = Array.isArray(savedOutfits)
    ? savedOutfits.find((item) => item && item.id === entry.outfitId) || null
    : null;

  if (!outfit) {
    return {
      entryId: entry.entryId,
      status: 'missing_outfit',
      entry,
      outfit: null,
      resolvedItems: [],
      missingGarmentIds: [],
      missingGarmentCount: 0,
      isOutfitMissing: true,
      isTravelLook: false,
    };
  }

  const { resolvedItems, missingIds, missingCount } = resolveOutfitGarments(
    outfit,
    wardrobeItems
  );

  return {
    entryId: entry.entryId,
    status: missingCount > 0 ? 'partial_garments' : 'planned',
    entry,
    outfit,
    resolvedItems,
    missingGarmentIds: missingIds,
    missingGarmentCount: missingCount,
    isOutfitMissing: false,
    isTravelLook: false,
  };
}

/**
 * Safely resolves all planned entries on dateKey against current savedOutfits,
 * wardrobeItems, and optional suitcaseTrips (for linked Travel Looks).
 * Returns an `items` array with independent per-entry statuses while preserving
 * legacy convenience aliases for the first entry.
 */
export function resolvePlannedDay(
  planner,
  dateKey,
  savedOutfits = [],
  wardrobeItems = [],
  suitcaseTrips = []
) {
  const cleanDateKey = isValidDateKey(dateKey) ? dateKey.trim() : null;
  if (!cleanDateKey) {
    return {
      dateKey: null,
      status: 'invalid_date',
      count: 0,
      items: [],
      entry: null,
      outfit: null,
      resolvedItems: [],
      missingGarmentIds: [],
      missingGarmentCount: 0,
      isOutfitMissing: false,
    };
  }

  const entries = getPlannedEntriesForDate(planner, cleanDateKey);
  if (entries.length === 0) {
    return {
      dateKey: cleanDateKey,
      status: 'empty',
      count: 0,
      items: [],
      entry: null,
      outfit: null,
      resolvedItems: [],
      missingGarmentIds: [],
      missingGarmentCount: 0,
      isOutfitMissing: false,
    };
  }

  const items = entries.map((entry) =>
    resolveSingleEntry(entry, savedOutfits, wardrobeItems, suitcaseTrips)
  );
  const first = items[0];

  const allMissingOutfits = items.every((i) => i.status === 'missing_outfit');
  const anyIssue = items.some((i) => i.status !== 'planned');
  const dayStatus = allMissingOutfits
    ? 'missing_outfit'
    : anyIssue
      ? 'partial_garments'
      : 'planned';

  return {
    dateKey: cleanDateKey,
    status: dayStatus,
    count: items.length,
    items,
    // Legacy convenience aliases for the first entry
    entry: first.entry,
    outfit: first.outfit,
    resolvedItems: first.resolvedItems,
    missingGarmentIds: first.missingGarmentIds,
    missingGarmentCount: first.missingGarmentCount,
    isOutfitMissing: first.isOutfitMissing,
  };
}

/**
 * Extracts actual available occasion values (case-insensitively deduplicated,
 * preserving first clean display casing) and actual available seasons
 * (ordered canonically: spring, summer, autumn, winter) from savedOutfits.
 * Never invents missing metadata or mutates inputs.
 */
export function getAvailableSavedOutfitFilters(savedOutfits = []) {
  if (!Array.isArray(savedOutfits) || savedOutfits.length === 0) {
    return { occasions: [], seasons: [] };
  }

  const seenOccasions = new Map();
  const seenSeasons = new Set();

  for (const outfit of savedOutfits) {
    if (!outfit || typeof outfit !== 'object') {
      continue;
    }

    if (typeof outfit.occasion === 'string') {
      const trimmedOccasion = outfit.occasion.trim();
      if (trimmedOccasion) {
        const key = trimmedOccasion.toLowerCase();
        if (!seenOccasions.has(key)) {
          seenOccasions.set(key, trimmedOccasion);
        }
      }
    }

    const normalizedSeason = normalizePlannerSeason(outfit.season);
    if (normalizedSeason) {
      seenSeasons.add(normalizedSeason);
    }
  }

  const occasions = Array.from(seenOccasions.values()).sort((a, b) =>
    a.localeCompare(b, undefined, { sensitivity: 'base' })
  );
  const seasons = CANONICAL_SEASON_ORDER.filter((s) => seenSeasons.has(s));

  return { occasions, seasons };
}

/**
 * Filters savedOutfits for the Outfit Planner picker using AND logic across:
 * - query: case-insensitive partial match on outfit.name ONLY (trimmed)
 * - styleId: matches outfit.styleId or falls back to outfit.styleName
 * - occasion: case-insensitive exact match on trimmed outfit.occasion
 * - season: canonical season match on outfit.season
 * Returns a new array without mutating savedOutfits or any outfit object.
 */
export function filterPlannerSavedOutfits(
  savedOutfits = [],
  { query = '', styleId = null, occasion = null, season = null } = {}
) {
  if (!Array.isArray(savedOutfits)) {
    return [];
  }

  const cleanQuery =
    typeof query === 'string' ? query.trim().toLowerCase() : '';
  const cleanStyleId =
    typeof styleId === 'string' && styleId.trim()
      ? styleId.trim().toLowerCase()
      : null;
  const expectedStyleName = cleanStyleId
    ? CANONICAL_STYLE_NAMES[cleanStyleId] || cleanStyleId
    : null;
  const cleanOccasion =
    typeof occasion === 'string' && occasion.trim()
      ? occasion.trim().toLowerCase()
      : null;
  const cleanSeason = normalizePlannerSeason(season);

  return savedOutfits.filter((outfit) => {
    if (!outfit || typeof outfit !== 'object') {
      return false;
    }

    if (cleanQuery) {
      const nameLower =
        typeof outfit.name === 'string' ? outfit.name.toLowerCase() : '';
      if (!nameLower.includes(cleanQuery)) {
        return false;
      }
    }

    if (cleanStyleId) {
      const outfitStyleId =
        typeof outfit.styleId === 'string' && outfit.styleId.trim()
          ? outfit.styleId.trim().toLowerCase()
          : null;
      const outfitStyleName =
        typeof outfit.styleName === 'string' && outfit.styleName.trim()
          ? outfit.styleName.trim().toLowerCase()
          : null;
      const matchesId = outfitStyleId === cleanStyleId;
      const matchesNameFallback =
        !outfitStyleId && outfitStyleName === expectedStyleName;
      if (!matchesId && !matchesNameFallback) {
        return false;
      }
    }

    if (cleanOccasion) {
      const outfitOccasion =
        typeof outfit.occasion === 'string'
          ? outfit.occasion.trim().toLowerCase()
          : '';
      if (outfitOccasion !== cleanOccasion) {
        return false;
      }
    }

    if (cleanSeason) {
      const outfitSeason = normalizePlannerSeason(outfit.season);
      if (outfitSeason !== cleanSeason) {
        return false;
      }
    }

    return true;
  });
}
