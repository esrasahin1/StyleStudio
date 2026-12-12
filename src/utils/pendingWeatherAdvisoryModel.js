// Pure, versioned storage model for undecided Weather Outfit Advisories (Stage 2.2).
// Stores only lightweight JSON needed to re-display the same recommendation.
// Never stores image URIs, secrets, or any flag that could auto-apply an outfit.

export const PENDING_WEATHER_ADVISORIES_SCHEMA_VERSION = 1;
export const MAX_PENDING_WEATHER_ADVISORIES = 50;

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

function isUnsafeToken(value) {
  const lower = value.toLowerCase();
  return (
    lower.startsWith('data:') ||
    lower.startsWith('file:') ||
    lower.startsWith('content:') ||
    lower.startsWith('ph:') ||
    lower.startsWith('http:') ||
    lower.startsWith('https:')
  );
}

function safeString(value, maxLength = 200) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > maxLength || isUnsafeToken(trimmed)) {
    return null;
  }
  return trimmed;
}

function freeText(value, maxLength = 400) {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

function finiteOrNull(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function sanitizeWeather(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  return {
    status: safeString(raw.status, 40),
    dateKey:
      typeof raw.dateKey === 'string' && DATE_KEY_RE.test(raw.dateKey)
        ? raw.dateKey
        : null,
    tempMinC: finiteOrNull(raw.tempMinC),
    tempMaxC: finiteOrNull(raw.tempMaxC),
    precipitationProbMax: finiteOrNull(raw.precipitationProbMax),
    weatherCode: finiteOrNull(raw.weatherCode),
    conditionLabel: freeText(raw.conditionLabel, 60),
    climateBand: safeString(raw.climateBand, 20),
    isRainLikely: Boolean(raw.isRainLikely),
  };
}

function sanitizeStringList(list, maxItems, maxLength) {
  if (!Array.isArray(list)) return [];
  return list
    .map((v) => freeText(v, maxLength))
    .filter(Boolean)
    .slice(0, maxItems);
}

function sanitizeAlternative(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const garmentIds = (Array.isArray(raw.garmentIds) ? raw.garmentIds : [])
    .map((id) => safeString(id, 120))
    .filter(Boolean)
    .slice(0, 12);
  const available = raw.available === true && garmentIds.length > 0;

  const garments = (Array.isArray(raw.garments) ? raw.garments : [])
    .map((g) => {
      if (!g || typeof g !== 'object') return null;
      const id = safeString(g.id, 120);
      if (!id) return null;
      const color =
        g.mainColor && typeof g.mainColor === 'object'
          ? {
              hex: safeString(g.mainColor.hex, 9),
              name: freeText(g.mainColor.name, 40),
            }
          : null;
      return {
        id,
        title: freeText(g.title, 120),
        category: safeString(g.category, 40),
        mainColor: color && color.hex ? color : null,
      };
    })
    .filter(Boolean)
    .slice(0, 12);

  return {
    available,
    isTravelConstrained: Boolean(raw.isTravelConstrained),
    packedOnly: Boolean(raw.packedOnly),
    reason: freeText(raw.reason, 300),
    garmentIds: available ? garmentIds : [],
    garments: available ? garments : [],
    matchedSavedOutfitId: safeString(raw.matchedSavedOutfitId, 120),
    suggestedName: freeText(raw.suggestedName, 120),
    styleId: safeString(raw.styleId, 60),
    occasion: freeText(raw.occasion, 60),
    season: safeString(raw.season, 20),
    score: finiteOrNull(raw.score) ?? 0,
  };
}

export function sanitizePendingWeatherAdvisory(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;

  const dedupeKey = safeString(raw.dedupeKey, 240);
  const destinationId = safeString(raw.destinationId, 120);
  const affectedPlanEntryId = safeString(raw.affectedPlanEntryId, 120);
  const weatherEventId = safeString(raw.weatherEventId, 240);
  const dateKey =
    typeof raw.dateKey === 'string' && DATE_KEY_RE.test(raw.dateKey.trim())
      ? raw.dateKey.trim()
      : null;
  const alternative = sanitizeAlternative(raw.alternative);

  if (
    !dedupeKey ||
    !destinationId ||
    !affectedPlanEntryId ||
    !weatherEventId ||
    !dateKey ||
    !alternative
  ) {
    return null;
  }

  return {
    category: 'weather_alerts',
    dedupeKey,
    entityKey: safeString(raw.entityKey, 240),
    destinationId,
    destinationName: freeText(raw.destinationName, 120) || destinationId,
    tripId: safeString(raw.tripId, 120),
    dateKey,
    previousWeather: sanitizeWeather(raw.previousWeather),
    nextWeather: sanitizeWeather(raw.nextWeather),
    affectedPlanEntryId,
    affectedOutfitId: safeString(raw.affectedOutfitId, 120),
    suggestedAlternativeOutfitId: safeString(
      raw.suggestedAlternativeOutfitId,
      120
    ),
    weatherEventId,
    weatherEventType: freeText(raw.weatherEventType, 240),
    isForecastLive: true,
    changeReasons: sanitizeStringList(raw.changeReasons, 6, 160),
    changeSummary: freeText(raw.changeSummary, 400),
    originalOutfitName: freeText(raw.originalOutfitName, 120) || 'Planned Outfit',
    originalSuitabilityReasons: sanitizeStringList(
      raw.originalSuitabilityReasons,
      6,
      200
    ),
    alternative,
    // Safety invariants are forced regardless of stored values.
    requiresExplicitConfirmation: true,
    autoApplyAllowed: false,
    userDecision: 'pending',
  };
}

/**
 * Sanitizes a list of advisories, dropping malformed entries and duplicates
 * (same dedupeKey; the later entry wins).
 */
export function sanitizePendingWeatherAdvisoryList(list) {
  const byKey = new Map();
  for (const item of Array.isArray(list) ? list : []) {
    const clean = sanitizePendingWeatherAdvisory(item);
    if (clean) byKey.set(clean.dedupeKey, clean);
  }
  return [...byKey.values()].slice(-MAX_PENDING_WEATHER_ADVISORIES);
}

export function createEmptyPendingWeatherAdvisoryState(
  nowIso = new Date().toISOString()
) {
  return {
    schemaVersion: PENDING_WEATHER_ADVISORIES_SCHEMA_VERSION,
    advisories: [],
    updatedAt: nowIso,
  };
}

/**
 * Validates a persisted record. Returns null for anything incompatible
 * (wrong schema version, non-object, missing advisories array).
 */
export function sanitizePendingWeatherAdvisoryState(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (raw.schemaVersion !== PENDING_WEATHER_ADVISORIES_SCHEMA_VERSION) {
    return null;
  }
  if (!Array.isArray(raw.advisories)) return null;
  const parsed =
    typeof raw.updatedAt === 'string' ? Date.parse(raw.updatedAt) : NaN;
  return {
    schemaVersion: PENDING_WEATHER_ADVISORIES_SCHEMA_VERSION,
    advisories: sanitizePendingWeatherAdvisoryList(raw.advisories),
    updatedAt: Number.isNaN(parsed)
      ? new Date().toISOString()
      : new Date(parsed).toISOString(),
  };
}
