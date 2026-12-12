// Pure local-first data model, date/chronology validation, and CRUD helpers
// for StyleStudio's Multi-Destination Suitcase / Packing List (schemaVersion: 1).
// Stores ONLY lightweight JSON trip, destination, weather snapshot, and
// garmentId / custom essential references — never image binaries or file URIs.

import { normalizeWardrobeCategory } from '../data/wardrobeTaxonomy.js';

export const SUITCASE_SCHEMA_VERSION = 1;

export const TRIP_TYPES = [
  'leisure',
  'business',
  'city_break',
  'beach',
  'weekend',
  'formal_event',
];

export const TRIP_TYPE_LABELS = {
  leisure: 'Leisure',
  business: 'Business',
  city_break: 'City Break',
  beach: 'Beach',
  weekend: 'Weekend',
  formal_event: 'Formal Event',
};

export const WEATHER_STATUSES = [
  'forecast',
  'partial_forecast',
  'seasonal_fallback',
  'unavailable',
];

export const CLIMATE_BANDS = ['freezing', 'cold', 'mild', 'warm', 'hot'];

export const PACKING_ITEM_SOURCES = ['wardrobe', 'custom'];
export const PACKING_ADDED_BY = ['rule_based', 'manual'];

export const LUGGAGE_SIZES = ['cabin', 'medium', 'large'];

export const LUGGAGE_SIZE_LABELS = {
  cabin: 'Cabin Suitcase',
  medium: 'Medium Suitcase',
  large: 'Large Suitcase',
};

export const TRAVEL_LOOK_SOURCES = ['manual', 'rule_based'];

export const TRAVEL_LOOK_GARMENT_STATUSES = {
  IN_SUITCASE: 'in_suitcase',
  NOT_IN_SUITCASE: 'not_in_suitcase',
  DELETED_FROM_WARDROBE: 'deleted_from_wardrobe',
};

export const MAX_GARMENTS_PER_TRAVEL_LOOK = 12;
export const TRAVEL_LOOK_NAME_MAX_LENGTH = 80;
export const TRAVEL_LOOK_OCCASION_MAX_LENGTH = 40;
export const TRAVEL_LOOK_NOTE_MAX_LENGTH = 200;

const TRIP_TYPE_SET = new Set(TRIP_TYPES);
const WEATHER_STATUS_SET = new Set(WEATHER_STATUSES);
const CLIMATE_BAND_SET = new Set(CLIMATE_BANDS);
const PACKING_SOURCE_SET = new Set(PACKING_ITEM_SOURCES);
const PACKING_ADDED_BY_SET = new Set(PACKING_ADDED_BY);
const LUGGAGE_SIZE_SET = new Set(LUGGAGE_SIZES);
const TRAVEL_LOOK_SOURCE_SET = new Set(TRAVEL_LOOK_SOURCES);

export function normalizeLuggageSize(value) {
  if (typeof value !== 'string') {
    return null;
  }
  const clean = value.trim().toLowerCase();
  return LUGGAGE_SIZE_SET.has(clean) ? clean : null;
}

const DATE_KEY_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86400000;
const MAX_TRIPS = 50;
const MAX_DESTINATIONS_PER_TRIP = 20;
const MAX_ITEMS_PER_TRIP = 200;
const MAX_TRAVEL_LOOKS_PER_TRIP = 60;

let idCounter = 0;

function generateStableId(prefix) {
  idCounter += 1;
  return `${prefix}_${Date.now()}_${idCounter}_${Math.random().toString(36).slice(2, 7)}`;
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

function normalizeIdToken(value, maxLength = 120) {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > maxLength || isDisallowedUriToken(trimmed)) {
    return null;
  }
  return trimmed;
}

function normalizeOptionalString(value, maxLength = 120) {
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

function normalizeFiniteNumber(value, min = -Infinity, max = Infinity) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return null;
  }
  if (value < min || value > max) {
    return null;
  }
  return value;
}

function normalizePackingCategory(value, source) {
  if (source === 'wardrobe') {
    const canonical = normalizeWardrobeCategory(value);
    if (canonical) {
      return canonical;
    }
  }
  const clean = normalizeOptionalString(value, 40);
  if (clean) {
    return clean;
  }
  return source === 'custom' ? 'essentials' : 'tops';
}

// ---------------------------------------------------------------------------
// Date Utilities (local YYYY-MM-DD, DST-safe integer day math)
// ---------------------------------------------------------------------------

export function isValidDateKey(dateKey) {
  if (typeof dateKey !== 'string') {
    return false;
  }
  const match = DATE_KEY_REGEX.exec(dateKey.trim());
  if (!match) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const utcDate = new Date(Date.UTC(year, month - 1, day));
  return (
    utcDate.getUTCFullYear() === year &&
    utcDate.getUTCMonth() === month - 1 &&
    utcDate.getUTCDate() === day
  );
}

export function parseDateKeyToDayNumber(dateKey) {
  if (!isValidDateKey(dateKey)) {
    return null;
  }
  const [year, month, day] = dateKey.trim().split('-').map(Number);
  return Math.floor(Date.UTC(year, month - 1, day) / MS_PER_DAY);
}

export function compareDateKeys(dateKeyA, dateKeyB) {
  const dayA = parseDateKeyToDayNumber(dateKeyA);
  const dayB = parseDateKeyToDayNumber(dateKeyB);
  if (dayA === null || dayB === null) {
    return null;
  }
  if (dayA < dayB) return -1;
  if (dayA > dayB) return 1;
  return 0;
}

export function getInclusiveDaysBetween(startDateKey, endDateKey) {
  const startDay = parseDateKeyToDayNumber(startDateKey);
  const endDay = parseDateKeyToDayNumber(endDateKey);
  if (startDay === null || endDay === null || endDay < startDay) {
    return 0;
  }
  return endDay - startDay + 1;
}

export function getDestinationDurationDays(destination) {
  if (!destination || typeof destination !== 'object') {
    return 0;
  }
  return getInclusiveDaysBetween(
    destination.arrivalDate,
    destination.departureDate
  );
}

/**
 * Computes the overall trip span from earliest arrivalDate to latest
 * departureDate (inclusive), along with unique destination-covered days
 * and unassigned gap days between destinations.
 */
export function getTripDateSpan(trip) {
  const destinations = Array.isArray(trip?.destinations)
    ? trip.destinations
    : [];

  let minDay = null;
  let maxDay = null;
  let startDate = null;
  let endDate = null;
  const coveredDayNumbers = new Set();

  for (const dest of destinations) {
    if (!dest || typeof dest !== 'object') {
      continue;
    }
    const arrivalNum = parseDateKeyToDayNumber(dest.arrivalDate);
    const departureNum = parseDateKeyToDayNumber(dest.departureDate);
    if (arrivalNum === null || departureNum === null || departureNum < arrivalNum) {
      continue;
    }

    if (minDay === null || arrivalNum < minDay) {
      minDay = arrivalNum;
      startDate = dest.arrivalDate.trim();
    }
    if (maxDay === null || departureNum > maxDay) {
      maxDay = departureNum;
      endDate = dest.departureDate.trim();
    }

    for (let dayNum = arrivalNum; dayNum <= departureNum; dayNum += 1) {
      coveredDayNumbers.add(dayNum);
    }
  }

  if (minDay === null || maxDay === null) {
    return {
      startDate: null,
      endDate: null,
      totalDays: 0,
      destinationDays: 0,
      gapDays: 0,
    };
  }

  const totalDays = maxDay - minDay + 1;
  const destinationDays = coveredDayNumbers.size;
  const gapDays = Math.max(0, totalDays - destinationDays);

  return {
    startDate,
    endDate,
    totalDays,
    destinationDays,
    gapDays,
  };
}

// ---------------------------------------------------------------------------
// Date & Chronology Validation
// ---------------------------------------------------------------------------

export function validateDestinationDates(destination) {
  const errors = [];
  if (!destination || typeof destination !== 'object') {
    return { valid: false, errors: ['Destination is required.'] };
  }

  const arrivalValid = isValidDateKey(destination.arrivalDate);
  const departureValid = isValidDateKey(destination.departureDate);

  if (!arrivalValid) {
    errors.push('Arrival date must be a valid YYYY-MM-DD calendar date.');
  }
  if (!departureValid) {
    errors.push('Departure date must be a valid YYYY-MM-DD calendar date.');
  }

  if (arrivalValid && departureValid) {
    const cmp = compareDateKeys(destination.arrivalDate, destination.departureDate);
    if (cmp !== null && cmp > 0) {
      errors.push('Departure date cannot be earlier than arrival date.');
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

export function validateTripChronology(destinations) {
  const errors = [];
  const warnings = [];

  if (!Array.isArray(destinations)) {
    return {
      valid: false,
      errors: ['Destinations must be an array.'],
      warnings,
    };
  }

  for (let i = 0; i < destinations.length; i += 1) {
    const curr = destinations[i];
    const label =
      normalizeOptionalString(curr?.destinationName, 60) || `Stop ${i + 1}`;
    const rangeCheck = validateDestinationDates(curr);
    if (!rangeCheck.valid) {
      for (const err of rangeCheck.errors) {
        errors.push(`${label}: ${err}`);
      }
      continue;
    }

    if (i === 0) {
      continue;
    }

    const prev = destinations[i - 1];
    const prevCheck = validateDestinationDates(prev);
    if (!prevCheck.valid) {
      continue;
    }

    const prevLabel =
      normalizeOptionalString(prev?.destinationName, 60) || `Stop ${i}`;
    const prevArrivalNum = parseDateKeyToDayNumber(prev.arrivalDate);
    const prevDepartureNum = parseDateKeyToDayNumber(prev.departureDate);
    const currArrivalNum = parseDateKeyToDayNumber(curr.arrivalDate);

    if (currArrivalNum < prevArrivalNum) {
      errors.push(
        `${label} arrival (${curr.arrivalDate}) cannot be earlier than ${prevLabel} arrival (${prev.arrivalDate}).`
      );
    } else if (currArrivalNum < prevDepartureNum) {
      errors.push(
        `${label} arrival (${curr.arrivalDate}) overlaps ${prevLabel} departure (${prev.departureDate}).`
      );
    } else if (currArrivalNum - prevDepartureNum > 1) {
      const gapCount = currArrivalNum - prevDepartureNum - 1;
      warnings.push(
        `${gapCount} unassigned travel ${gapCount === 1 ? 'day' : 'days'} between ${prevLabel} and ${label}.`
      );
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

// ---------------------------------------------------------------------------
// Normalization & Sanitization
// ---------------------------------------------------------------------------

function normalizeDailyWeatherByDate(rawDailyByDate, status) {
  // Only live forecast snapshots may carry per-day forecast records.
  if (status !== 'forecast' && status !== 'partial_forecast') {
    return {};
  }
  if (
    !rawDailyByDate ||
    typeof rawDailyByDate !== 'object' ||
    Array.isArray(rawDailyByDate)
  ) {
    return {};
  }

  const clean = {};
  const entries = Object.entries(rawDailyByDate);
  let count = 0;

  for (const [key, rawDay] of entries) {
    if (count >= 31) {
      break;
    }
    if (!rawDay || typeof rawDay !== 'object' || Array.isArray(rawDay)) {
      continue;
    }
    const dateKey = isValidDateKey(rawDay.dateKey)
      ? rawDay.dateKey.trim()
      : isValidDateKey(key)
        ? key.trim()
        : null;
    if (!dateKey) {
      continue;
    }

    const tempMinC = normalizeFiniteNumber(rawDay.tempMinC, -90, 70);
    const tempMaxC = normalizeFiniteNumber(rawDay.tempMaxC, -90, 70);
    if (tempMinC === null && tempMaxC === null) {
      continue;
    }

    const precipitationProbMax = normalizeFiniteNumber(
      rawDay.precipitationProbMax,
      0,
      100
    );
    const weatherCode = normalizeFiniteNumber(rawDay.weatherCode, 0, 99);

    clean[dateKey] = {
      dateKey,
      tempMinC: tempMinC !== null ? Math.round(tempMinC * 10) / 10 : null,
      tempMaxC: tempMaxC !== null ? Math.round(tempMaxC * 10) / 10 : null,
      precipitationProbMax:
        precipitationProbMax !== null ? Math.round(precipitationProbMax) : null,
      weatherCode: weatherCode !== null ? Math.round(weatherCode) : null,
      conditionLabel: normalizeOptionalString(rawDay.conditionLabel, 60),
      isRainLikely: Boolean(rawDay.isRainLikely),
    };
    count += 1;
  }

  return clean;
}

export function normalizeWeatherSnapshot(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }

  const status = WEATHER_STATUS_SET.has(raw.status) ? raw.status : null;
  if (!status) {
    return null;
  }

  const tempMinC = normalizeFiniteNumber(raw.tempMinC, -90, 70);
  const tempMaxC = normalizeFiniteNumber(raw.tempMaxC, -90, 70);
  const precipitationProbMax = normalizeFiniteNumber(
    raw.precipitationProbMax,
    0,
    100
  );
  const weatherCode = normalizeFiniteNumber(raw.weatherCode, 0, 99);
  const coveredDays = normalizeFiniteNumber(raw.coveredDays, 0, 365);
  const totalDays = normalizeFiniteNumber(raw.totalDays, 0, 365);
  const climateBand = CLIMATE_BAND_SET.has(raw.climateBand)
    ? raw.climateBand
    : null;
  const dailyByDate = normalizeDailyWeatherByDate(raw.dailyByDate, status);

  return {
    provider:
      normalizeOptionalString(raw.provider, 40) || 'open-meteo',
    status,
    fetchedAt: normalizeIsoTimestamp(raw.fetchedAt),
    tempMinC: tempMinC !== null ? Math.round(tempMinC * 10) / 10 : null,
    tempMaxC: tempMaxC !== null ? Math.round(tempMaxC * 10) / 10 : null,
    precipitationProbMax:
      precipitationProbMax !== null ? Math.round(precipitationProbMax) : null,
    weatherCode: weatherCode !== null ? Math.round(weatherCode) : null,
    conditionLabel: normalizeOptionalString(raw.conditionLabel, 60),
    climateBand,
    isRainLikely: Boolean(raw.isRainLikely),
    coveredDays: coveredDays !== null ? Math.round(coveredDays) : 0,
    totalDays: totalDays !== null ? Math.round(totalDays) : 0,
    note: normalizeOptionalString(raw.note, 180),
    dailyByDate,
  };
}

export function normalizeDestination(raw, { allowGenerateId = true } = {}) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }

  const destinationName = normalizeOptionalString(raw.destinationName, 100);
  if (!destinationName) {
    return null;
  }

  const dateValidation = validateDestinationDates(raw);
  if (!dateValidation.valid) {
    return null;
  }

  const destinationId =
    normalizeIdToken(raw.destinationId) ||
    (allowGenerateId ? generateStableId('dest') : null);
  if (!destinationId) {
    return null;
  }

  const latitude = normalizeFiniteNumber(raw.latitude, -90, 90);
  const longitude = normalizeFiniteNumber(raw.longitude, -180, 180);
  const hasValidCoords = latitude !== null && longitude !== null;

  return {
    destinationId,
    destinationName,
    latitude: hasValidCoords ? latitude : null,
    longitude: hasValidCoords ? longitude : null,
    arrivalDate: raw.arrivalDate.trim(),
    departureDate: raw.departureDate.trim(),
    weatherSnapshot: normalizeWeatherSnapshot(raw.weatherSnapshot),
  };
}

function normalizeDestinationIdList(rawIds, validDestinationIdSet = null) {
  if (!Array.isArray(rawIds)) {
    return [];
  }
  const seen = new Set();
  const clean = [];
  for (const id of rawIds) {
    const token = normalizeIdToken(id);
    if (!token || seen.has(token)) {
      continue;
    }
    if (validDestinationIdSet && !validDestinationIdSet.has(token)) {
      continue;
    }
    seen.add(token);
    clean.push(token);
  }
  return clean;
}

export function normalizePackingItem(
  raw,
  validDestinationIdSet = null,
  { allowGenerateId = true } = {}
) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }

  const source = PACKING_SOURCE_SET.has(raw.source) ? raw.source : null;
  if (!source) {
    return null;
  }

  const entryId =
    normalizeIdToken(raw.entryId) ||
    (allowGenerateId ? generateStableId('pack') : null);
  if (!entryId) {
    return null;
  }

  let garmentId = null;
  let customLabel = '';

  if (source === 'wardrobe') {
    garmentId = normalizeIdToken(raw.garmentId);
    if (!garmentId) {
      return null;
    }
  } else {
    customLabel = normalizeOptionalString(raw.customLabel, 80);
    if (!customLabel) {
      return null;
    }
  }

  const addedBy = PACKING_ADDED_BY_SET.has(raw.addedBy)
    ? raw.addedBy
    : source === 'custom'
      ? 'manual'
      : 'rule_based';

  return {
    entryId,
    source,
    garmentId,
    customLabel,
    category: normalizePackingCategory(raw.category, source),
    isPacked: Boolean(raw.isPacked),
    addedBy,
    recommendedForDestinationIds: normalizeDestinationIdList(
      raw.recommendedForDestinationIds,
      validDestinationIdSet
    ),
    reason: normalizeOptionalString(raw.reason, 200),
  };
}

export function normalizeTravelLookGarmentIds(rawIds) {
  if (!Array.isArray(rawIds)) {
    return [];
  }
  const seen = new Set();
  const clean = [];
  for (const rawId of rawIds) {
    if (clean.length >= MAX_GARMENTS_PER_TRAVEL_LOOK) {
      break;
    }
    const token = normalizeIdToken(rawId);
    if (!token || seen.has(token)) {
      continue;
    }
    seen.add(token);
    clean.push(token);
  }
  return clean;
}

export function normalizeTravelLook(
  raw,
  validDestinationIdSet = null,
  { allowGenerateId = true, defaultTimestamps = true, nowIso = null } = {}
) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }

  const destinationId = normalizeIdToken(raw.destinationId);
  if (!destinationId) {
    return null;
  }
  if (validDestinationIdSet && !validDestinationIdSet.has(destinationId)) {
    return null;
  }

  const garmentIds = normalizeTravelLookGarmentIds(raw.garmentIds);
  if (garmentIds.length === 0) {
    return null;
  }

  const lookId =
    normalizeIdToken(raw.lookId) ||
    (allowGenerateId ? generateStableId('tlook') : null);
  if (!lookId) {
    return null;
  }

  const fallbackNow = nowIso || new Date().toISOString();
  const createdAt =
    normalizeIsoTimestamp(raw.createdAt) ||
    (defaultTimestamps ? fallbackNow : null);
  const updatedAt =
    normalizeIsoTimestamp(raw.updatedAt) ||
    createdAt ||
    (defaultTimestamps ? fallbackNow : null);

  const name =
    normalizeOptionalString(raw.name, TRAVEL_LOOK_NAME_MAX_LENGTH) ||
    'Travel Look';
  const occasion = normalizeNullableString(
    raw.occasion,
    TRAVEL_LOOK_OCCASION_MAX_LENGTH
  );
  const note = normalizeNullableString(raw.note, TRAVEL_LOOK_NOTE_MAX_LENGTH);
  const source = TRAVEL_LOOK_SOURCE_SET.has(raw.source)
    ? raw.source
    : 'manual';
  const assignedDate = isValidDateKey(raw.assignedDate)
    ? raw.assignedDate.trim()
    : null;
  const rawTime =
    typeof raw.timeOfDay === 'string' ? raw.timeOfDay.trim().toLowerCase() : '';
  const timeOfDay =
    rawTime === 'daytime' ? 'Daytime' : rawTime === 'evening' ? 'Evening' : null;

  return {
    lookId,
    destinationId,
    name,
    garmentIds,
    occasion,
    note,
    source,
    assignedDate,
    timeOfDay,
    createdAt: createdAt || fallbackNow,
    updatedAt: updatedAt || fallbackNow,
  };
}

function deriveDefaultTripTitle(destinations) {
  if (!Array.isArray(destinations) || destinations.length === 0) {
    return 'Untitled Trip';
  }
  const names = destinations
    .map((d) => normalizeOptionalString(d?.destinationName, 40).split(',')[0].trim())
    .filter(Boolean);
  if (names.length === 0) {
    return 'Untitled Trip';
  }
  if (names.length === 1) {
    return `${names[0]} Trip`.slice(0, 80);
  }
  if (names.length === 2) {
    return `${names[0]} & ${names[1]}`.slice(0, 80);
  }
  return `${names[0]} + ${names.length - 1} Stops`.slice(0, 80);
}

export function normalizeTrip(
  raw,
  { allowGenerateId = true, defaultTimestamps = true, nowIso = null } = {}
) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }

  const id =
    normalizeIdToken(raw.id) ||
    (allowGenerateId ? generateStableId('trip') : null);
  if (!id) {
    return null;
  }

  const rawDestinations = Array.isArray(raw.destinations)
    ? raw.destinations
    : [];
  const destinations = [];
  const seenDestIds = new Set();

  for (const rawDest of rawDestinations) {
    if (destinations.length >= MAX_DESTINATIONS_PER_TRIP) {
      break;
    }
    const cleanDest = normalizeDestination(rawDest, { allowGenerateId });
    if (!cleanDest || seenDestIds.has(cleanDest.destinationId)) {
      continue;
    }
    seenDestIds.add(cleanDest.destinationId);
    destinations.push(cleanDest);
  }

  const rawItems = Array.isArray(raw.items) ? raw.items : [];
  const items = [];
  const seenEntryIds = new Set();
  const seenGarmentIds = new Set();
  const seenCustomLabels = new Set();

  for (const rawItem of rawItems) {
    if (items.length >= MAX_ITEMS_PER_TRIP) {
      break;
    }
    const cleanItem = normalizePackingItem(rawItem, seenDestIds, {
      allowGenerateId,
    });
    if (!cleanItem || seenEntryIds.has(cleanItem.entryId)) {
      continue;
    }
    if (cleanItem.source === 'wardrobe') {
      if (seenGarmentIds.has(cleanItem.garmentId)) {
        continue;
      }
      seenGarmentIds.add(cleanItem.garmentId);
    } else {
      const labelKey = cleanItem.customLabel.toLowerCase();
      if (seenCustomLabels.has(labelKey)) {
        continue;
      }
      seenCustomLabels.add(labelKey);
    }
    seenEntryIds.add(cleanItem.entryId);
    items.push(cleanItem);
  }

  const rawTravelLooks = Array.isArray(raw.travelLooks) ? raw.travelLooks : [];
  const travelLooks = [];
  const seenLookIds = new Set();

  for (const rawLook of rawTravelLooks) {
    if (travelLooks.length >= MAX_TRAVEL_LOOKS_PER_TRIP) {
      break;
    }
    const cleanLook = normalizeTravelLook(rawLook, seenDestIds, {
      allowGenerateId,
      defaultTimestamps,
      nowIso,
    });
    if (!cleanLook || seenLookIds.has(cleanLook.lookId)) {
      continue;
    }
    seenLookIds.add(cleanLook.lookId);
    travelLooks.push(cleanLook);
  }

  const fallbackNow = nowIso || new Date().toISOString();
  const createdAt =
    normalizeIsoTimestamp(raw.createdAt) ||
    (defaultTimestamps ? fallbackNow : null);
  const updatedAt =
    normalizeIsoTimestamp(raw.updatedAt) ||
    createdAt ||
    (defaultTimestamps ? fallbackNow : null);

  const title =
    normalizeOptionalString(raw.title, 80) || deriveDefaultTripTitle(destinations);
  const tripType = TRIP_TYPE_SET.has(raw.tripType) ? raw.tripType : 'leisure';
  const notes = normalizeOptionalString(raw.notes, 300);
  const selectedLuggageSize = normalizeLuggageSize(raw.selectedLuggageSize);

  return {
    id,
    title,
    destinations,
    tripType,
    notes,
    selectedLuggageSize,
    items,
    travelLooks,
    createdAt: createdAt || fallbackNow,
    updatedAt: updatedAt || fallbackNow,
  };
}

export function createEmptySuitcaseState(nowIso = new Date().toISOString()) {
  const safeNow = normalizeIsoTimestamp(nowIso) || new Date().toISOString();
  return {
    schemaVersion: SUITCASE_SCHEMA_VERSION,
    trips: [],
    updatedAt: safeNow,
  };
}

export function validateAndNormalizeSuitcaseState(
  raw,
  { defaultTimestamp = true } = {}
) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      valid: false,
      state: null,
      errors: ['Suitcase state must be an object.'],
    };
  }

  if (!Array.isArray(raw.trips)) {
    return {
      valid: false,
      state: null,
      errors: ['Suitcase state must include a trips array.'],
    };
  }

  const trips = [];
  const seenTripIds = new Set();

  for (const rawTrip of raw.trips) {
    if (trips.length >= MAX_TRIPS) {
      break;
    }
    const cleanTrip = normalizeTrip(rawTrip, {
      allowGenerateId: false,
      defaultTimestamps: true,
    });
    if (!cleanTrip || seenTripIds.has(cleanTrip.id)) {
      continue;
    }
    seenTripIds.add(cleanTrip.id);
    trips.push(cleanTrip);
  }

  const updatedAt =
    normalizeIsoTimestamp(raw.updatedAt) ||
    (defaultTimestamp ? new Date().toISOString() : null);

  return {
    valid: true,
    state: {
      schemaVersion: SUITCASE_SCHEMA_VERSION,
      trips,
      updatedAt: updatedAt || new Date().toISOString(),
    },
    errors: [],
  };
}

export function normalizeSuitcaseState(raw) {
  const result = validateAndNormalizeSuitcaseState(raw, {
    defaultTimestamp: true,
  });
  return result.valid && result.state
    ? result.state
    : createEmptySuitcaseState();
}

// ---------------------------------------------------------------------------
// Internal State Helpers
// ---------------------------------------------------------------------------

function ensureSuitcaseState(state, nowIso) {
  if (state && typeof state === 'object' && Array.isArray(state.trips)) {
    return state;
  }
  return createEmptySuitcaseState(nowIso);
}

function replaceTripInState(state, tripId, updater, nowIso) {
  const safeState = ensureSuitcaseState(state, nowIso);
  const safeNow = normalizeIsoTimestamp(nowIso) || new Date().toISOString();
  let updatedTrip = null;
  let found = false;

  const nextTrips = safeState.trips.map((trip) => {
    if (trip.id !== tripId) {
      return trip;
    }
    found = true;
    const result = updater(trip, safeNow);
    updatedTrip = result;
    return result;
  });

  if (!found) {
    return { state: safeState, trip: null, found: false };
  }

  return {
    state: {
      ...safeState,
      schemaVersion: SUITCASE_SCHEMA_VERSION,
      trips: nextTrips,
      updatedAt: safeNow,
    },
    trip: updatedTrip,
    found: true,
  };
}

// ---------------------------------------------------------------------------
// Trip CRUD
// ---------------------------------------------------------------------------

export function createTrip(state, payload = {}, nowIso = new Date().toISOString()) {
  const safeState = ensureSuitcaseState(state, nowIso);
  const safeNow = normalizeIsoTimestamp(nowIso) || new Date().toISOString();

  const rawDestinations = Array.isArray(payload.destinations)
    ? payload.destinations
    : [];

  const normalizedDestinations = [];
  const destinationErrors = [];

  for (let i = 0; i < rawDestinations.length; i += 1) {
    const rawDest = rawDestinations[i];
    const name = normalizeOptionalString(rawDest?.destinationName, 100);
    if (!name) {
      destinationErrors.push(`Stop ${i + 1}: Destination name is required.`);
      continue;
    }
    const dateCheck = validateDestinationDates(rawDest);
    if (!dateCheck.valid) {
      for (const err of dateCheck.errors) {
        destinationErrors.push(`${name}: ${err}`);
      }
      continue;
    }
    const cleanDest = normalizeDestination(rawDest, { allowGenerateId: true });
    if (cleanDest) {
      normalizedDestinations.push(cleanDest);
    }
  }

  if (destinationErrors.length > 0) {
    return {
      state: safeState,
      trip: null,
      validation: { valid: false, errors: destinationErrors, warnings: [] },
    };
  }

  const chronology = validateTripChronology(normalizedDestinations);
  if (!chronology.valid) {
    return {
      state: safeState,
      trip: null,
      validation: chronology,
    };
  }

  const trip = normalizeTrip(
    {
      id: payload.id || generateStableId('trip'),
      title: payload.title,
      destinations: normalizedDestinations,
      tripType: payload.tripType,
      notes: payload.notes,
      selectedLuggageSize: payload.selectedLuggageSize,
      items: Array.isArray(payload.items) ? payload.items : [],
      travelLooks: Array.isArray(payload.travelLooks)
        ? payload.travelLooks
        : [],
      createdAt: safeNow,
      updatedAt: safeNow,
    },
    { allowGenerateId: true, defaultTimestamps: true, nowIso: safeNow }
  );

  return {
    state: {
      ...safeState,
      schemaVersion: SUITCASE_SCHEMA_VERSION,
      trips: [trip, ...safeState.trips],
      updatedAt: safeNow,
    },
    trip,
    validation: chronology,
  };
}

export function updateTrip(state, tripId, patch = {}, nowIso = new Date().toISOString()) {
  const safeState = ensureSuitcaseState(state, nowIso);
  const { state: nextState, trip, found } = replaceTripInState(
    safeState,
    tripId,
    (existing, safeNow) => {
      const nextTitle =
        patch.title !== undefined
          ? normalizeOptionalString(patch.title, 80) ||
            deriveDefaultTripTitle(existing.destinations)
          : existing.title;
      const nextTripType =
        patch.tripType !== undefined && TRIP_TYPE_SET.has(patch.tripType)
          ? patch.tripType
          : existing.tripType;
      const nextNotes =
        patch.notes !== undefined
          ? normalizeOptionalString(patch.notes, 300)
          : existing.notes;
      const nextSelectedLuggageSize =
        patch.selectedLuggageSize !== undefined
          ? normalizeLuggageSize(patch.selectedLuggageSize)
          : normalizeLuggageSize(existing.selectedLuggageSize);

      return {
        ...existing,
        title: nextTitle,
        tripType: nextTripType,
        notes: nextNotes,
        selectedLuggageSize: nextSelectedLuggageSize,
        items: existing.items,
        updatedAt: safeNow,
      };
    },
    nowIso
  );

  if (!found) {
    return {
      state: safeState,
      trip: null,
      validation: { valid: false, errors: ['Trip not found.'], warnings: [] },
    };
  }

  return {
    state: nextState,
    trip,
    validation: { valid: true, errors: [], warnings: [] },
  };
}

/**
 * Sets or resets (pass null) the user's manual luggage size override for a trip.
 * Never mutates trip.items.
 */
export function setTripLuggageSize(
  state,
  tripId,
  luggageSize,
  nowIso = new Date().toISOString()
) {
  return updateTrip(
    state,
    tripId,
    { selectedLuggageSize: normalizeLuggageSize(luggageSize) },
    nowIso
  );
}

export function deleteTrip(state, tripId, nowIso = new Date().toISOString()) {
  const safeState = ensureSuitcaseState(state, nowIso);
  const safeNow = normalizeIsoTimestamp(nowIso) || new Date().toISOString();
  const nextTrips = safeState.trips.filter((trip) => trip.id !== tripId);
  const deleted = nextTrips.length !== safeState.trips.length;

  if (!deleted) {
    return { state: safeState, deleted: false };
  }

  return {
    state: {
      ...safeState,
      schemaVersion: SUITCASE_SCHEMA_VERSION,
      trips: nextTrips,
      updatedAt: safeNow,
    },
    deleted: true,
  };
}

// ---------------------------------------------------------------------------
// Destination CRUD (Per Trip)
// ---------------------------------------------------------------------------

export function addDestination(
  state,
  tripId,
  destinationInput,
  nowIso = new Date().toISOString()
) {
  const safeState = ensureSuitcaseState(state, nowIso);
  const existingTrip = safeState.trips.find((t) => t.id === tripId);
  if (!existingTrip) {
    return {
      state: safeState,
      destination: null,
      validation: { valid: false, errors: ['Trip not found.'], warnings: [] },
    };
  }

  const name = normalizeOptionalString(destinationInput?.destinationName, 100);
  if (!name) {
    return {
      state: safeState,
      destination: null,
      validation: {
        valid: false,
        errors: ['Destination name is required.'],
        warnings: [],
      },
    };
  }

  const dateValidation = validateDestinationDates(destinationInput);
  if (!dateValidation.valid) {
    return {
      state: safeState,
      destination: null,
      validation: { valid: false, errors: dateValidation.errors, warnings: [] },
    };
  }

  const cleanDestination = normalizeDestination(destinationInput, {
    allowGenerateId: true,
  });
  const candidateDestinations = [...existingTrip.destinations, cleanDestination];
  const chronology = validateTripChronology(candidateDestinations);

  if (!chronology.valid) {
    return {
      state: safeState,
      destination: null,
      validation: chronology,
    };
  }

  const { state: nextState } = replaceTripInState(
    safeState,
    tripId,
    (trip, safeNow) => ({
      ...trip,
      destinations: candidateDestinations,
      updatedAt: safeNow,
    }),
    nowIso
  );

  return {
    state: nextState,
    destination: cleanDestination,
    validation: chronology,
  };
}

export function updateDestination(
  state,
  tripId,
  destinationId,
  patch = {},
  nowIso = new Date().toISOString()
) {
  const safeState = ensureSuitcaseState(state, nowIso);
  const existingTrip = safeState.trips.find((t) => t.id === tripId);
  if (!existingTrip) {
    return {
      state: safeState,
      destination: null,
      validation: { valid: false, errors: ['Trip not found.'], warnings: [] },
    };
  }

  const existingDest = existingTrip.destinations.find(
    (d) => d.destinationId === destinationId
  );
  if (!existingDest) {
    return {
      state: safeState,
      destination: null,
      validation: {
        valid: false,
        errors: ['Destination not found.'],
        warnings: [],
      },
    };
  }

  const nextName =
    patch.destinationName !== undefined
      ? normalizeOptionalString(patch.destinationName, 100)
      : existingDest.destinationName;
  if (!nextName) {
    return {
      state: safeState,
      destination: null,
      validation: {
        valid: false,
        errors: ['Destination name is required.'],
        warnings: [],
      },
    };
  }

  const nextArrival =
    patch.arrivalDate !== undefined
      ? String(patch.arrivalDate || '').trim()
      : existingDest.arrivalDate;
  const nextDeparture =
    patch.departureDate !== undefined
      ? String(patch.departureDate || '').trim()
      : existingDest.departureDate;

  const nextLat =
    patch.latitude !== undefined
      ? normalizeFiniteNumber(patch.latitude, -90, 90)
      : existingDest.latitude;
  const nextLon =
    patch.longitude !== undefined
      ? normalizeFiniteNumber(patch.longitude, -180, 180)
      : existingDest.longitude;
  const hasValidCoords = nextLat !== null && nextLon !== null;

  const locationOrDatesChanged =
    nextName !== existingDest.destinationName ||
    (hasValidCoords ? nextLat : null) !== existingDest.latitude ||
    (hasValidCoords ? nextLon : null) !== existingDest.longitude ||
    nextArrival !== existingDest.arrivalDate ||
    nextDeparture !== existingDest.departureDate;

  let nextWeatherSnapshot;
  if (patch.weatherSnapshot !== undefined) {
    nextWeatherSnapshot = normalizeWeatherSnapshot(patch.weatherSnapshot);
  } else if (locationOrDatesChanged) {
    // Reset stale weather whenever destination city, coordinates, or dates change.
    nextWeatherSnapshot = null;
  } else {
    nextWeatherSnapshot = existingDest.weatherSnapshot;
  }

  const candidateDest = {
    destinationId: existingDest.destinationId,
    destinationName: nextName,
    latitude: hasValidCoords ? nextLat : null,
    longitude: hasValidCoords ? nextLon : null,
    arrivalDate: nextArrival,
    departureDate: nextDeparture,
    weatherSnapshot: nextWeatherSnapshot,
  };

  const dateValidation = validateDestinationDates(candidateDest);
  if (!dateValidation.valid) {
    return {
      state: safeState,
      destination: null,
      validation: { valid: false, errors: dateValidation.errors, warnings: [] },
    };
  }

  const candidateDestinations = existingTrip.destinations.map((d) =>
    d.destinationId === destinationId ? candidateDest : d
  );
  const chronology = validateTripChronology(candidateDestinations);
  if (!chronology.valid) {
    return {
      state: safeState,
      destination: null,
      validation: chronology,
    };
  }

  const { state: nextState } = replaceTripInState(
    safeState,
    tripId,
    (trip, safeNow) => ({
      ...trip,
      destinations: candidateDestinations,
      updatedAt: safeNow,
    }),
    nowIso
  );

  return {
    state: nextState,
    destination: candidateDest,
    validation: chronology,
  };
}

export function reorderDestinations(
  state,
  tripId,
  fromIndex,
  toIndex,
  nowIso = new Date().toISOString()
) {
  const safeState = ensureSuitcaseState(state, nowIso);
  const existingTrip = safeState.trips.find((t) => t.id === tripId);
  if (!existingTrip) {
    return {
      state: safeState,
      validation: { valid: false, errors: ['Trip not found.'], warnings: [] },
    };
  }

  const count = existingTrip.destinations.length;
  if (
    !Number.isInteger(fromIndex) ||
    !Number.isInteger(toIndex) ||
    fromIndex < 0 ||
    fromIndex >= count ||
    toIndex < 0 ||
    toIndex >= count
  ) {
    return {
      state: safeState,
      validation: {
        valid: false,
        errors: ['Reorder indices are out of bounds.'],
        warnings: [],
      },
    };
  }

  if (fromIndex === toIndex) {
    return {
      state: safeState,
      validation: validateTripChronology(existingTrip.destinations),
    };
  }

  const candidateDestinations = [...existingTrip.destinations];
  const [moved] = candidateDestinations.splice(fromIndex, 1);
  candidateDestinations.splice(toIndex, 0, moved);

  const chronology = validateTripChronology(candidateDestinations);
  if (!chronology.valid) {
    return {
      state: safeState,
      validation: chronology,
    };
  }

  const { state: nextState } = replaceTripInState(
    safeState,
    tripId,
    (trip, safeNow) => ({
      ...trip,
      destinations: candidateDestinations,
      updatedAt: safeNow,
    }),
    nowIso
  );

  return {
    state: nextState,
    validation: chronology,
  };
}

/**
 * Safely removes a destination from a trip:
 * - Removes the destination from trip.destinations[]
 * - Strips destinationId from every item's recommendedForDestinationIds[]
 * - NEVER deletes any packing items (manual, custom, packed, or unpacked)
 */
export function removeDestination(
  state,
  tripId,
  destinationId,
  nowIso = new Date().toISOString()
) {
  const safeState = ensureSuitcaseState(state, nowIso);
  const existingTrip = safeState.trips.find((t) => t.id === tripId);
  if (!existingTrip) {
    return { state: safeState, removed: false };
  }

  const exists = existingTrip.destinations.some(
    (d) => d.destinationId === destinationId
  );
  if (!exists) {
    return { state: safeState, removed: false };
  }

  const { state: nextState } = replaceTripInState(
    safeState,
    tripId,
    (trip, safeNow) => {
      const nextDestinations = trip.destinations.filter(
        (d) => d.destinationId !== destinationId
      );
      const nextItems = trip.items.map((item) => {
        if (!item.recommendedForDestinationIds.includes(destinationId)) {
          return item;
        }
        return {
          ...item,
          recommendedForDestinationIds: item.recommendedForDestinationIds.filter(
            (id) => id !== destinationId
          ),
        };
      });

      const nextTravelLooks = (
        Array.isArray(trip.travelLooks) ? trip.travelLooks : []
      ).filter((look) => look.destinationId !== destinationId);

      return {
        ...trip,
        destinations: nextDestinations,
        items: nextItems,
        travelLooks: nextTravelLooks,
        updatedAt: safeNow,
      };
    },
    nowIso
  );

  return { state: nextState, removed: true };
}

// ---------------------------------------------------------------------------
// Shared Packing List CRUD & Suggestion Regeneration
// ---------------------------------------------------------------------------

export function addWardrobeItemToTrip(
  state,
  tripId,
  garmentOrId,
  options = {},
  nowIso = new Date().toISOString()
) {
  const safeState = ensureSuitcaseState(state, nowIso);
  const existingTrip = safeState.trips.find((t) => t.id === tripId);
  if (!existingTrip) {
    return { state: safeState, item: null, added: false, duplicate: false };
  }

  const garmentId =
    typeof garmentOrId === 'string'
      ? normalizeIdToken(garmentOrId)
      : normalizeIdToken(garmentOrId?.id || garmentOrId?.garmentId);
  if (!garmentId) {
    return { state: safeState, item: null, added: false, duplicate: false };
  }

  const validDestIds = new Set(
    existingTrip.destinations.map((d) => d.destinationId)
  );
  const incomingDestIds = normalizeDestinationIdList(
    options.recommendedForDestinationIds,
    validDestIds
  );

  const existingEntry = existingTrip.items.find(
    (entry) => entry.source === 'wardrobe' && entry.garmentId === garmentId
  );

  if (existingEntry) {
    // Prevent duplicate garmentId. If new destination attribution was provided, merge it cleanly.
    const mergedDestIds = Array.from(
      new Set([
        ...existingEntry.recommendedForDestinationIds,
        ...incomingDestIds,
      ])
    );
    const hasAttributionChange =
      mergedDestIds.length !== existingEntry.recommendedForDestinationIds.length;

    if (!hasAttributionChange) {
      return {
        state: safeState,
        item: existingEntry,
        added: false,
        duplicate: true,
      };
    }

    let updatedItem = null;
    const { state: nextState } = replaceTripInState(
      safeState,
      tripId,
      (trip, safeNow) => ({
        ...trip,
        items: trip.items.map((entry) => {
          if (entry.entryId !== existingEntry.entryId) {
            return entry;
          }
          updatedItem = {
            ...entry,
            recommendedForDestinationIds: mergedDestIds,
          };
          return updatedItem;
        }),
        updatedAt: safeNow,
      }),
      nowIso
    );

    return {
      state: nextState,
      item: updatedItem,
      added: false,
      duplicate: true,
    };
  }

  const category =
    options.category ||
    (typeof garmentOrId === 'object' ? garmentOrId?.category : null) ||
    'tops';

  const newItem = normalizePackingItem(
    {
      entryId: generateStableId('pack'),
      source: 'wardrobe',
      garmentId,
      customLabel: '',
      category,
      isPacked: Boolean(options.isPacked),
      addedBy: options.addedBy === 'rule_based' ? 'rule_based' : 'manual',
      recommendedForDestinationIds: incomingDestIds,
      reason: options.reason || '',
    },
    validDestIds,
    { allowGenerateId: true }
  );

  const { state: nextState } = replaceTripInState(
    safeState,
    tripId,
    (trip, safeNow) => ({
      ...trip,
      items: [...trip.items, newItem],
      updatedAt: safeNow,
    }),
    nowIso
  );

  return { state: nextState, item: newItem, added: true, duplicate: false };
}

export function addCustomItemToTrip(
  state,
  tripId,
  payload = {},
  nowIso = new Date().toISOString()
) {
  const safeState = ensureSuitcaseState(state, nowIso);
  const existingTrip = safeState.trips.find((t) => t.id === tripId);
  if (!existingTrip) {
    return { state: safeState, item: null, added: false, duplicate: false };
  }

  const label = normalizeOptionalString(
    payload.label ?? payload.customLabel,
    80
  );
  if (!label) {
    return { state: safeState, item: null, added: false, duplicate: false };
  }

  const existingCustom = existingTrip.items.find(
    (entry) =>
      entry.source === 'custom' &&
      entry.customLabel.toLowerCase() === label.toLowerCase()
  );
  if (existingCustom) {
    return {
      state: safeState,
      item: existingCustom,
      added: false,
      duplicate: true,
    };
  }

  const newItem = normalizePackingItem(
    {
      entryId: generateStableId('pack'),
      source: 'custom',
      garmentId: null,
      customLabel: label,
      category: payload.category || 'essentials',
      isPacked: Boolean(payload.isPacked),
      addedBy: 'manual',
      recommendedForDestinationIds: [],
      reason: normalizeOptionalString(payload.reason, 200),
    },
    null,
    { allowGenerateId: true }
  );

  const { state: nextState } = replaceTripInState(
    safeState,
    tripId,
    (trip, safeNow) => ({
      ...trip,
      items: [...trip.items, newItem],
      updatedAt: safeNow,
    }),
    nowIso
  );

  return { state: nextState, item: newItem, added: true, duplicate: false };
}

export function setPackingItemPacked(
  state,
  tripId,
  entryId,
  isPacked,
  nowIso = new Date().toISOString()
) {
  const safeState = ensureSuitcaseState(state, nowIso);
  let updatedItem = null;

  const { state: nextState, found } = replaceTripInState(
    safeState,
    tripId,
    (trip, safeNow) => {
      let changed = false;
      const nextItems = trip.items.map((entry) => {
        if (entry.entryId !== entryId) {
          return entry;
        }
        changed = true;
        updatedItem = { ...entry, isPacked: Boolean(isPacked) };
        return updatedItem;
      });
      if (!changed) {
        return trip;
      }
      return {
        ...trip,
        items: nextItems,
        updatedAt: safeNow,
      };
    },
    nowIso
  );

  return {
    state: found && updatedItem ? nextState : safeState,
    item: updatedItem,
  };
}

export function togglePackingItemPacked(
  state,
  tripId,
  entryId,
  nowIso = new Date().toISOString()
) {
  const safeState = ensureSuitcaseState(state, nowIso);
  const existingTrip = safeState.trips.find((t) => t.id === tripId);
  const existingItem = existingTrip?.items.find((i) => i.entryId === entryId);
  if (!existingItem) {
    return { state: safeState, item: null };
  }
  return setPackingItemPacked(
    safeState,
    tripId,
    entryId,
    !existingItem.isPacked,
    nowIso
  );
}

export function removePackingItem(
  state,
  tripId,
  entryId,
  nowIso = new Date().toISOString()
) {
  const safeState = ensureSuitcaseState(state, nowIso);
  let removed = false;

  const { state: nextState } = replaceTripInState(
    safeState,
    tripId,
    (trip, safeNow) => {
      const nextItems = trip.items.filter((entry) => entry.entryId !== entryId);
      if (nextItems.length === trip.items.length) {
        return trip;
      }
      removed = true;
      return {
        ...trip,
        items: nextItems,
        updatedAt: safeNow,
      };
    },
    nowIso
  );

  return { state: removed ? nextState : safeState, removed };
}

/**
 * Reconciles newly generated rule-based packing suggestions into a trip's
 * shared items[] list with strict preservation guarantees:
 * - Preserves all manually added wardrobe items (same entryId & isPacked).
 * - Preserves all custom essentials (same entryId & isPacked).
 * - Preserves every existing isPacked: true item (even if no longer suggested).
 * - Preserves entryId for all retained items.
 * - Updates destination attribution & reason for retained items present in current suggestions.
 * - Removes obsolete, automatically suggested (addedBy === 'rule_based'), unpacked (isPacked === false) items.
 * - Never creates duplicate garmentIds.
 * - Never resets isPacked during regeneration.
 */
export function mergeSuggestedPackingItems(
  state,
  tripId,
  suggestedItems = [],
  nowIso = new Date().toISOString()
) {
  const safeState = ensureSuitcaseState(state, nowIso);
  const existingTrip = safeState.trips.find((t) => t.id === tripId);
  if (!existingTrip) {
    return {
      state: safeState,
      summary: {
        addedCount: 0,
        updatedCount: 0,
        preservedPackedCount: 0,
        removedCount: 0,
      },
    };
  }

  const validDestIds = new Set(
    existingTrip.destinations.map((d) => d.destinationId)
  );

  // Deduplicate incoming suggestions by garmentId (preserving first order, merging destinationIds).
  const suggestionByGarmentId = new Map();
  const orderedSuggestedGarmentIds = [];

  if (Array.isArray(suggestedItems)) {
    for (const rawSuggestion of suggestedItems) {
      if (!rawSuggestion || typeof rawSuggestion !== 'object') {
        continue;
      }
      const garmentId = normalizeIdToken(
        rawSuggestion.garmentId || rawSuggestion.id
      );
      if (!garmentId) {
        continue;
      }
      const destIds = normalizeDestinationIdList(
        rawSuggestion.recommendedForDestinationIds,
        validDestIds
      );
      const reason = normalizeOptionalString(rawSuggestion.reason, 200);
      const category = normalizePackingCategory(
        rawSuggestion.category,
        'wardrobe'
      );

      if (suggestionByGarmentId.has(garmentId)) {
        const prev = suggestionByGarmentId.get(garmentId);
        prev.recommendedForDestinationIds = Array.from(
          new Set([...prev.recommendedForDestinationIds, ...destIds])
        );
        if (!prev.reason && reason) {
          prev.reason = reason;
        }
      } else {
        suggestionByGarmentId.set(garmentId, {
          garmentId,
          category,
          recommendedForDestinationIds: destIds,
          reason,
        });
        orderedSuggestedGarmentIds.push(garmentId);
      }
    }
  }

  let addedCount = 0;
  let updatedCount = 0;
  let preservedPackedCount = 0;
  let removedCount = 0;

  const retainedGarmentIds = new Set();
  const nextItems = [];

  for (const existing of existingTrip.items) {
    // 1. Always preserve custom essentials untouched.
    if (existing.source === 'custom') {
      nextItems.push(existing);
      continue;
    }

    const matchingSuggestion = suggestionByGarmentId.get(existing.garmentId);

    // 2. Always preserve manually added wardrobe items.
    if (existing.addedBy === 'manual') {
      retainedGarmentIds.add(existing.garmentId);
      if (matchingSuggestion) {
        updatedCount += 1;
        nextItems.push({
          ...existing,
          recommendedForDestinationIds:
            matchingSuggestion.recommendedForDestinationIds,
          reason: matchingSuggestion.reason || existing.reason,
        });
      } else {
        nextItems.push({
          ...existing,
          recommendedForDestinationIds: existing.recommendedForDestinationIds.filter(
            (id) => validDestIds.has(id)
          ),
        });
      }
      continue;
    }

    // 3. Auto-suggested item that is STILL recommended -> preserve entryId & isPacked, update attribution.
    if (matchingSuggestion) {
      retainedGarmentIds.add(existing.garmentId);
      updatedCount += 1;
      nextItems.push({
        ...existing,
        category: matchingSuggestion.category || existing.category,
        recommendedForDestinationIds:
          matchingSuggestion.recommendedForDestinationIds,
        reason: matchingSuggestion.reason,
      });
      continue;
    }

    // 4. Auto-suggested item NO LONGER recommended:
    //    - If packed: preserve entryId & isPacked: true.
    //    - If unpacked: remove as obsolete.
    if (existing.isPacked) {
      retainedGarmentIds.add(existing.garmentId);
      preservedPackedCount += 1;
      nextItems.push({
        ...existing,
        recommendedForDestinationIds: existing.recommendedForDestinationIds.filter(
          (id) => validDestIds.has(id)
        ),
        reason: 'Kept because it is already packed',
      });
    } else {
      removedCount += 1;
    }
  }

  // 5. Append net-new suggestions not already present in the suitcase.
  for (const garmentId of orderedSuggestedGarmentIds) {
    if (retainedGarmentIds.has(garmentId)) {
      continue;
    }
    const suggestion = suggestionByGarmentId.get(garmentId);
    retainedGarmentIds.add(garmentId);
    addedCount += 1;
    nextItems.push({
      entryId: generateStableId('pack'),
      source: 'wardrobe',
      garmentId: suggestion.garmentId,
      customLabel: '',
      category: suggestion.category,
      isPacked: false,
      addedBy: 'rule_based',
      recommendedForDestinationIds: suggestion.recommendedForDestinationIds,
      reason: suggestion.reason,
    });
  }

  const { state: nextState } = replaceTripInState(
    safeState,
    tripId,
    (trip, safeNow) => ({
      ...trip,
      items: nextItems,
      updatedAt: safeNow,
    }),
    nowIso
  );

  return {
    state: nextState,
    summary: {
      addedCount,
      updatedCount,
      preservedPackedCount,
      removedCount,
    },
  };
}

// ---------------------------------------------------------------------------
// Resolution & Progress Helpers (Deleted-Wardrobe-Item Resilient)
// ---------------------------------------------------------------------------

function resolveGarmentDisplayName(found) {
  const candidates = [
    found?.title,
    found?.name,
    found?.garmentType,
    found?.subcategory,
    found?.subCategory,
  ];
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim().length > 0) {
      return candidate.trim();
    }
  }
  return 'Wardrobe Item';
}

export function resolveTripPackingItems(trip, wardrobeItems = []) {
  const items = Array.isArray(trip?.items) ? trip.items : [];
  const wardrobeById = new Map();
  if (Array.isArray(wardrobeItems)) {
    for (const garment of wardrobeItems) {
      if (garment && typeof garment.id === 'string') {
        wardrobeById.set(garment.id, garment);
      }
    }
  }

  return items.map((entry) => {
    if (entry.source === 'custom') {
      return {
        ...entry,
        wardrobeItem: null,
        isMissingWardrobeItem: false,
        displayName: entry.customLabel,
      };
    }

    const found = wardrobeById.get(entry.garmentId) || null;
    return {
      ...entry,
      wardrobeItem: found,
      isMissingWardrobeItem: !found,
      displayName: found
        ? resolveGarmentDisplayName(found)
        : 'Unavailable Wardrobe Item',
    };
  });
}

export function getTripPackingProgress(trip) {
  const items = Array.isArray(trip?.items) ? trip.items : [];
  const totalCount = items.length;
  if (totalCount === 0) {
    return { packedCount: 0, totalCount: 0, percent: 0 };
  }
  const packedCount = items.reduce(
    (sum, item) => sum + (item?.isPacked ? 1 : 0),
    0
  );
  const percent = Math.round((packedCount / totalCount) * 100);
  return { packedCount, totalCount, percent };
}

// ---------------------------------------------------------------------------
// Destination-Specific Travel Looks CRUD & Garment Resolution
// ---------------------------------------------------------------------------

function deriveDefaultTravelLookName(destination, existingLooksForDestCount) {
  const shortCity =
    normalizeOptionalString(destination?.destinationName, 40)
      .split(',')[0]
      .trim() || 'Travel';
  return `${shortCity} Look ${existingLooksForDestCount + 1}`.slice(
    0,
    TRAVEL_LOOK_NAME_MAX_LENGTH
  );
}

export function createTravelLook(
  state,
  tripId,
  payload = {},
  nowIso = new Date().toISOString()
) {
  const safeState = ensureSuitcaseState(state, nowIso);
  const safeNow = normalizeIsoTimestamp(nowIso) || new Date().toISOString();
  const existingTrip = safeState.trips.find((t) => t.id === tripId);

  if (!existingTrip) {
    return {
      state: safeState,
      look: null,
      validation: { valid: false, errors: ['Trip not found.'] },
    };
  }

  const destinationId = normalizeIdToken(payload?.destinationId);
  const targetDest = existingTrip.destinations.find(
    (d) => d.destinationId === destinationId
  );
  if (!targetDest) {
    return {
      state: safeState,
      look: null,
      validation: {
        valid: false,
        errors: ['Travel Look must reference an existing destination on this trip.'],
      },
    };
  }

  const garmentIds = normalizeTravelLookGarmentIds(payload?.garmentIds);
  if (garmentIds.length === 0) {
    return {
      state: safeState,
      look: null,
      validation: {
        valid: false,
        errors: ['Select at least one valid wardrobe garment for this look.'],
      },
    };
  }

  const existingLooks = Array.isArray(existingTrip.travelLooks)
    ? existingTrip.travelLooks
    : [];
  const existingForDestCount = existingLooks.filter(
    (l) => l.destinationId === destinationId
  ).length;

  const cleanName =
    normalizeOptionalString(payload?.name, TRAVEL_LOOK_NAME_MAX_LENGTH) ||
    deriveDefaultTravelLookName(targetDest, existingForDestCount);

  const validDestIds = new Set(
    existingTrip.destinations.map((d) => d.destinationId)
  );
  const newLook = normalizeTravelLook(
    {
      lookId: payload?.lookId || generateStableId('tlook'),
      destinationId,
      name: cleanName,
      garmentIds,
      occasion: payload?.occasion ?? null,
      note: payload?.note ?? null,
      source: payload?.source === 'rule_based' ? 'rule_based' : 'manual',
      assignedDate: isValidDateKey(payload?.assignedDate)
        ? payload.assignedDate.trim()
        : null,
      timeOfDay: payload?.timeOfDay ?? null,
      createdAt: safeNow,
      updatedAt: safeNow,
    },
    validDestIds,
    { allowGenerateId: true, defaultTimestamps: true, nowIso: safeNow }
  );

  const { state: nextState } = replaceTripInState(
    safeState,
    tripId,
    (trip, ts) => ({
      ...trip,
      items: trip.items,
      travelLooks: [...(Array.isArray(trip.travelLooks) ? trip.travelLooks : []), newLook],
      updatedAt: ts,
    }),
    safeNow
  );

  return {
    state: nextState,
    look: newLook,
    validation: { valid: true, errors: [] },
  };
}

export function updateTravelLook(
  state,
  tripId,
  lookId,
  patch = {},
  nowIso = new Date().toISOString()
) {
  const safeState = ensureSuitcaseState(state, nowIso);
  const safeNow = normalizeIsoTimestamp(nowIso) || new Date().toISOString();
  const existingTrip = safeState.trips.find((t) => t.id === tripId);

  if (!existingTrip) {
    return {
      state: safeState,
      look: null,
      validation: { valid: false, errors: ['Trip not found.'] },
    };
  }

  const existingLooks = Array.isArray(existingTrip.travelLooks)
    ? existingTrip.travelLooks
    : [];
  const existingLook = existingLooks.find((l) => l.lookId === lookId);
  if (!existingLook) {
    return {
      state: safeState,
      look: null,
      validation: { valid: false, errors: ['Travel Look not found.'] },
    };
  }

  const nextDestinationId =
    patch.destinationId !== undefined
      ? normalizeIdToken(patch.destinationId)
      : existingLook.destinationId;
  const destExists = existingTrip.destinations.some(
    (d) => d.destinationId === nextDestinationId
  );
  if (!nextDestinationId || !destExists) {
    return {
      state: safeState,
      look: null,
      validation: {
        valid: false,
        errors: ['Travel Look must reference an existing destination on this trip.'],
      },
    };
  }

  const nextGarmentIds =
    patch.garmentIds !== undefined
      ? normalizeTravelLookGarmentIds(patch.garmentIds)
      : existingLook.garmentIds;
  if (nextGarmentIds.length === 0) {
    return {
      state: safeState,
      look: null,
      validation: {
        valid: false,
        errors: ['Select at least one valid wardrobe garment for this look.'],
      },
    };
  }

  const nextName =
    patch.name !== undefined
      ? normalizeOptionalString(patch.name, TRAVEL_LOOK_NAME_MAX_LENGTH) ||
        existingLook.name
      : existingLook.name;
  const nextOccasion =
    patch.occasion !== undefined
      ? normalizeNullableString(patch.occasion, TRAVEL_LOOK_OCCASION_MAX_LENGTH)
      : existingLook.occasion;
  const nextNote =
    patch.note !== undefined
      ? normalizeNullableString(patch.note, TRAVEL_LOOK_NOTE_MAX_LENGTH)
      : existingLook.note;
  const nextAssignedDate =
    patch.assignedDate !== undefined
      ? isValidDateKey(patch.assignedDate)
        ? patch.assignedDate.trim()
        : null
      : existingLook.assignedDate || null;
  const nextTimeOfDay =
    patch.timeOfDay !== undefined
      ? typeof patch.timeOfDay === 'string' &&
        ['daytime', 'evening'].includes(patch.timeOfDay.trim().toLowerCase())
        ? patch.timeOfDay.trim().toLowerCase() === 'daytime'
          ? 'Daytime'
          : 'Evening'
        : null
      : existingLook.timeOfDay || null;
  const nextSource =
    patch.source !== undefined && TRAVEL_LOOK_SOURCE_SET.has(patch.source)
      ? patch.source
      : existingLook.source;

  const updatedLook = {
    ...existingLook,
    destinationId: nextDestinationId,
    name: nextName,
    garmentIds: nextGarmentIds,
    occasion: nextOccasion,
    note: nextNote,
    assignedDate: nextAssignedDate,
    timeOfDay: nextTimeOfDay,
    source: nextSource,
    updatedAt: safeNow,
  };

  const { state: nextState } = replaceTripInState(
    safeState,
    tripId,
    (trip, ts) => ({
      ...trip,
      items: trip.items,
      travelLooks: (Array.isArray(trip.travelLooks) ? trip.travelLooks : []).map(
        (look) => (look.lookId === lookId ? updatedLook : look)
      ),
      updatedAt: ts,
    }),
    safeNow
  );

  return {
    state: nextState,
    look: updatedLook,
    validation: { valid: true, errors: [] },
  };
}

/**
 * Deletes a Travel Look without ever deleting or modifying trip.items[].
 */
export function deleteTravelLook(
  state,
  tripId,
  lookId,
  nowIso = new Date().toISOString()
) {
  const safeState = ensureSuitcaseState(state, nowIso);
  let deleted = false;

  const { state: nextState } = replaceTripInState(
    safeState,
    tripId,
    (trip, ts) => {
      const currentLooks = Array.isArray(trip.travelLooks)
        ? trip.travelLooks
        : [];
      const nextLooks = currentLooks.filter((l) => l.lookId !== lookId);
      if (nextLooks.length === currentLooks.length) {
        return trip;
      }
      deleted = true;
      return {
        ...trip,
        items: trip.items,
        travelLooks: nextLooks,
        updatedAt: ts,
      };
    },
    nowIso
  );

  return { state: deleted ? nextState : safeState, deleted };
}

/**
 * Resolves a Travel Look's garmentIds against current wardrobeItems and
 * current trip.items[] without ever mutating look.garmentIds.
 *
 * Status per garment:
 * - 'in_suitcase': exists in wardrobe AND in trip.items[]
 * - 'not_in_suitcase': exists in wardrobe, but removed from trip.items[]
 * - 'deleted_from_wardrobe': no longer exists in wardrobeItems
 */
export function resolveTravelLookGarments(
  look,
  trip,
  wardrobeItems = []
) {
  const garmentIds = Array.isArray(look?.garmentIds) ? look.garmentIds : [];
  const wardrobeById = new Map();
  if (Array.isArray(wardrobeItems)) {
    for (const item of wardrobeItems) {
      if (item && typeof item.id === 'string') {
        wardrobeById.set(item.id, item);
      }
    }
  }

  const suitcaseGarmentIdSet = new Set(
    (Array.isArray(trip?.items) ? trip.items : [])
      .filter((entry) => entry?.source === 'wardrobe' && typeof entry.garmentId === 'string')
      .map((entry) => entry.garmentId)
  );

  let inSuitcaseCount = 0;
  let notInSuitcaseCount = 0;
  let deletedCount = 0;

  const items = garmentIds.map((garmentId) => {
    const found = wardrobeById.get(garmentId) || null;
    if (!found) {
      deletedCount += 1;
      return {
        garmentId,
        status: TRAVEL_LOOK_GARMENT_STATUSES.DELETED_FROM_WARDROBE,
        wardrobeItem: null,
        displayName: 'Unavailable Garment',
      };
    }

    if (suitcaseGarmentIdSet.has(garmentId)) {
      inSuitcaseCount += 1;
      return {
        garmentId,
        status: TRAVEL_LOOK_GARMENT_STATUSES.IN_SUITCASE,
        wardrobeItem: found,
        displayName: resolveGarmentDisplayName(found),
      };
    }

    notInSuitcaseCount += 1;
    return {
      garmentId,
      status: TRAVEL_LOOK_GARMENT_STATUSES.NOT_IN_SUITCASE,
      wardrobeItem: found,
      displayName: resolveGarmentDisplayName(found),
    };
  });

  return {
    lookId: look?.lookId || null,
    destinationId: look?.destinationId || null,
    items,
    summary: {
      totalCount: items.length,
      inSuitcaseCount,
      notInSuitcaseCount,
      deletedCount,
    },
  };
}
