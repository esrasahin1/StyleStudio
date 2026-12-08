// Open-Meteo Geocoding & Forecast Weather Service for StyleStudio's
// Multi-Destination Suitcase feature (Phase 2).
// Free, keyless Open-Meteo endpoints via injected/global fetch with
// per-destination failure isolation, timeout handling, and strict
// non-mutation of packing items.

import {
  getDestinationDurationDays,
  normalizeWeatherSnapshot,
  parseDateKeyToDayNumber,
  validateDestinationDates,
} from './suitcaseModel.js';
import { deriveDestinationClimateProfile } from './suitcasePackingEngine.js';

export const OPEN_METEO_GEOCODING_URL =
  'https://geocoding-api.open-meteo.com/v1/search';
export const OPEN_METEO_FORECAST_URL =
  'https://api.open-meteo.com/v1/forecast';
export const WEATHER_PROVIDER = 'open-meteo';
export const DEFAULT_TIMEOUT_MS = 8000;
export const DEFAULT_MAX_CITY_RESULTS = 6;
export const MIN_CITY_QUERY_LENGTH = 2;
export const OPEN_METEO_MAX_FORECAST_DAYS = 16;

// Consistent with suitcasePackingEngine.js precipitation threshold (>= 45%).
export const RAIN_PROBABILITY_THRESHOLD = 45;

const WMO_LABELS = {
  0: 'Clear Sky',
  1: 'Mainly Clear',
  2: 'Partly Cloudy',
  3: 'Overcast',
  45: 'Foggy',
  48: 'Foggy',
  51: 'Light Drizzle',
  53: 'Drizzle',
  55: 'Heavy Drizzle',
  56: 'Freezing Drizzle',
  57: 'Freezing Drizzle',
  61: 'Light Rain',
  63: 'Moderate Rain',
  65: 'Heavy Rain',
  66: 'Freezing Rain',
  67: 'Freezing Rain',
  71: 'Light Snow',
  73: 'Snow',
  75: 'Heavy Snow',
  77: 'Snow Grains',
  80: 'Rain Showers',
  81: 'Rain Showers',
  82: 'Heavy Rain Showers',
  85: 'Snow Showers',
  86: 'Snow Showers',
  95: 'Thunderstorm',
  96: 'Thunderstorm',
  99: 'Thunderstorm',
};

const RAINY_WMO_CODES = new Set([
  51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 99,
]);

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function isFiniteCoord(lat, lon) {
  return (
    typeof lat === 'number' &&
    Number.isFinite(lat) &&
    lat >= -90 &&
    lat <= 90 &&
    typeof lon === 'number' &&
    Number.isFinite(lon) &&
    lon >= -180 &&
    lon <= 180
  );
}

export function getWmoConditionLabel(weatherCode) {
  if (typeof weatherCode !== 'number' || !Number.isFinite(weatherCode)) {
    return 'Variable';
  }
  return WMO_LABELS[Math.round(weatherCode)] || 'Variable';
}

export function isRainyWmoCode(weatherCode) {
  if (typeof weatherCode !== 'number' || !Number.isFinite(weatherCode)) {
    return false;
  }
  return RAINY_WMO_CODES.has(Math.round(weatherCode));
}

function getWmoSeverityRank(code) {
  if (code >= 95) return 7; // Thunderstorm
  if (code >= 80 && code <= 82) return 6; // Rain showers
  if (code >= 61 && code <= 67) return 5; // Rain / Freezing rain
  if (code >= 71 && code <= 86) return 4; // Snow
  if (code >= 51 && code <= 57) return 3; // Drizzle
  if (code === 45 || code === 48) return 2; // Fog
  if (code === 3) return 1; // Overcast
  return 0; // Clear / Partly cloudy
}

function pickDominantWmoCode(codes) {
  let best = null;
  let bestRank = -1;
  for (const code of codes) {
    if (typeof code !== 'number' || !Number.isFinite(code)) {
      continue;
    }
    const rounded = Math.round(code);
    const rank = getWmoSeverityRank(rounded);
    if (best === null || rank > bestRank || (rank === bestRank && rounded > best)) {
      best = rounded;
      bestRank = rank;
    }
  }
  return best;
}

/**
 * Matches Phase 1 climate-band thresholds in suitcasePackingEngine.js
 * so forecast snapshots and packing rules stay 100% consistent.
 */
function inferClimateBandFromTemps(tempMinC, tempMaxC) {
  const hasMin = typeof tempMinC === 'number' && Number.isFinite(tempMinC);
  const hasMax = typeof tempMaxC === 'number' && Number.isFinite(tempMaxC);

  if (hasMin && hasMax) {
    if (tempMaxC <= 4 || tempMinC <= 0) return 'freezing';
    if (tempMaxC <= 13 || tempMinC < 8) return 'cold';
    if (tempMaxC <= 22) return 'mild';
    if (tempMaxC <= 29) return 'warm';
    return 'hot';
  }
  const single = hasMax ? tempMaxC : hasMin ? tempMinC : null;
  if (single === null) return 'mild';
  if (single <= 4) return 'freezing';
  if (single <= 13) return 'cold';
  if (single <= 22) return 'mild';
  if (single <= 29) return 'warm';
  return 'hot';
}

function toIsoNow(now) {
  if (now instanceof Date && !Number.isNaN(now.getTime())) {
    return now.toISOString();
  }
  if (typeof now === 'string' && !Number.isNaN(Date.parse(now))) {
    return new Date(Date.parse(now)).toISOString();
  }
  return new Date().toISOString();
}

function isReusableCachedSnapshot(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') {
    return false;
  }
  return (
    snapshot.status === 'forecast' ||
    snapshot.status === 'partial_forecast' ||
    snapshot.status === 'seasonal_fallback'
  );
}

async function fetchJsonWithTimeout(
  url,
  { fetchImpl = globalThis.fetch, timeoutMs = DEFAULT_TIMEOUT_MS } = {}
) {
  if (typeof fetchImpl !== 'function') {
    return {
      ok: false,
      data: null,
      errorCode: 'no_fetch',
      errorMessage: 'Fetch API is not available in this environment.',
    };
  }

  const safeTimeout =
    typeof timeoutMs === 'number' && Number.isFinite(timeoutMs) && timeoutMs > 0
      ? timeoutMs
      : DEFAULT_TIMEOUT_MS;

  const controller =
    typeof AbortController === 'function' ? new AbortController() : null;
  let timerId = null;

  const timeoutPromise = new Promise((_, reject) => {
    timerId = setTimeout(() => {
      if (controller) {
        try {
          controller.abort();
        } catch {
          // ignore abort errors
        }
      }
      const err = new Error(`Request timed out after ${safeTimeout}ms.`);
      err.name = 'TimeoutError';
      reject(err);
    }, safeTimeout);
  });

  try {
    const fetchPromise = fetchImpl(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      ...(controller ? { signal: controller.signal } : {}),
    });

    const response = await Promise.race([fetchPromise, timeoutPromise]);

    if (!response || typeof response.ok !== 'boolean') {
      return {
        ok: false,
        data: null,
        errorCode: 'invalid_response',
        errorMessage: 'Received an invalid HTTP response.',
      };
    }

    if (!response.ok) {
      return {
        ok: false,
        data: null,
        errorCode: 'http_error',
        errorMessage: `Weather service returned HTTP ${response.status || 'error'}.`,
      };
    }

    let data;
    try {
      data = await Promise.race([response.json(), timeoutPromise]);
    } catch (parseErr) {
      if (parseErr?.name === 'TimeoutError' || parseErr?.name === 'AbortError') {
        throw parseErr;
      }
      return {
        ok: false,
        data: null,
        errorCode: 'malformed_json',
        errorMessage: 'Weather service returned unreadable JSON.',
      };
    }

    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return {
        ok: false,
        data: null,
        errorCode: 'malformed_payload',
        errorMessage: 'Weather service returned an unexpected payload.',
      };
    }

    return { ok: true, data, errorCode: null, errorMessage: null };
  } catch (err) {
    const isTimeout =
      err?.name === 'TimeoutError' || err?.name === 'AbortError';
    return {
      ok: false,
      data: null,
      errorCode: isTimeout ? 'timeout' : 'network_error',
      errorMessage: isTimeout
        ? `Weather request timed out after ${safeTimeout}ms.`
        : err?.message || 'Unable to reach weather service.',
    };
  } finally {
    if (timerId !== null) {
      clearTimeout(timerId);
    }
  }
}

// ---------------------------------------------------------------------------
// 1. Open-Meteo Geocoding City Search
// ---------------------------------------------------------------------------

function parseCityQuery(rawQuery) {
  if (typeof rawQuery !== 'string') {
    return { cityToken: '', qualifiers: [] };
  }
  const trimmed = rawQuery.trim();
  if (!trimmed) {
    return { cityToken: '', qualifiers: [] };
  }
  const parts = trimmed
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  return {
    cityToken: parts[0] || '',
    qualifiers: parts.slice(1).map((q) => q.toLowerCase()),
  };
}

function normalizeGeocodingResult(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (!name || !isFiniteCoord(raw.latitude, raw.longitude)) {
    return null;
  }

  const region = typeof raw.admin1 === 'string' ? raw.admin1.trim() : '';
  const country = typeof raw.country === 'string' ? raw.country.trim() : '';
  const countryCode =
    typeof raw.country_code === 'string'
      ? raw.country_code.trim().toUpperCase()
      : '';
  const timezone =
    typeof raw.timezone === 'string' ? raw.timezone.trim() : '';

  const displayParts = [name];
  if (region && region.toLowerCase() !== name.toLowerCase()) {
    displayParts.push(region);
  }
  if (country) {
    displayParts.push(country);
  }

  return {
    id:
      raw.id !== undefined && raw.id !== null
        ? String(raw.id)
        : `${name}_${raw.latitude}_${raw.longitude}`,
    name,
    region,
    country,
    countryCode,
    latitude: raw.latitude,
    longitude: raw.longitude,
    timezone,
    displayName: displayParts.join(', '),
  };
}

function matchesQualifiers(item, qualifiers) {
  if (qualifiers.length === 0) {
    return true;
  }
  const haystack = [item.region, item.country, item.countryCode]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return qualifiers.every((q) => haystack.includes(q));
}

/**
 * Searches global cities via Open-Meteo Geocoding API.
 * Supports optional comma-separated country/region qualifiers (e.g. "Paris, France").
 * Never invents coordinates; safely handles empty/short queries and errors.
 */
export async function searchCities(query, options = {}) {
  const {
    limit = DEFAULT_MAX_CITY_RESULTS,
    countryCode = null,
    fetchImpl = globalThis.fetch,
    timeoutMs = DEFAULT_TIMEOUT_MS,
  } = options;

  const { cityToken, qualifiers } = parseCityQuery(query);
  if (cityToken.length < MIN_CITY_QUERY_LENGTH) {
    return {
      ok: true,
      results: [],
      error: null,
    };
  }

  const safeLimit = clamp(Math.round(Number(limit) || DEFAULT_MAX_CITY_RESULTS), 1, 10);
  const requestCount = qualifiers.length > 0 ? Math.max(safeLimit, 10) : safeLimit;

  const params = new URLSearchParams({
    name: cityToken,
    count: String(requestCount),
    language: 'en',
    format: 'json',
  });

  if (typeof countryCode === 'string' && /^[A-Za-z]{2}$/.test(countryCode.trim())) {
    params.set('countryCode', countryCode.trim().toUpperCase());
  }

  const url = `${OPEN_METEO_GEOCODING_URL}?${params.toString()}`;
  const response = await fetchJsonWithTimeout(url, { fetchImpl, timeoutMs });

  if (!response.ok) {
    return {
      ok: false,
      results: [],
      error: response.errorMessage,
    };
  }

  const payload = response.data;
  if (payload.error === true) {
    return {
      ok: false,
      results: [],
      error:
        typeof payload.reason === 'string' && payload.reason.trim()
          ? payload.reason.trim()
          : 'City search failed.',
    };
  }

  if (payload.results === undefined || payload.results === null) {
    // Open-Meteo omits `results` when no cities match the query.
    return {
      ok: true,
      results: [],
      error: null,
    };
  }

  if (!Array.isArray(payload.results)) {
    return {
      ok: false,
      results: [],
      error: 'City search returned a malformed results list.',
    };
  }

  const normalized = payload.results
    .map(normalizeGeocodingResult)
    .filter(Boolean);

  const filtered =
    qualifiers.length > 0
      ? normalized.filter((item) => matchesQualifiers(item, qualifiers))
      : normalized;

  return {
    ok: true,
    results: filtered.slice(0, safeLimit),
    error: null,
  };
}

// ---------------------------------------------------------------------------
// 2. Open-Meteo Destination Weather Forecast
// ---------------------------------------------------------------------------

/**
 * Fetches and aggregates daily forecast weather for a single destination
 * against its exact arrivalDate..departureDate range.
 *
 * Status rules:
 * - forecast: every destination day has actual forecast data.
 * - partial_forecast: only some destination days have actual forecast data.
 * - seasonal_fallback: 0 destination days covered, valid dates & coordinates.
 * - unavailable: missing coordinates, invalid dates, or fetch/parse failure.
 */
export async function fetchDestinationWeather(destination, options = {}) {
  const {
    fetchImpl = globalThis.fetch,
    now = new Date(),
    timeoutMs = DEFAULT_TIMEOUT_MS,
  } = options;

  const destinationId = destination?.destinationId || null;
  const destinationName =
    typeof destination?.destinationName === 'string'
      ? destination.destinationName.trim()
      : '';
  const fetchedAt = toIsoNow(now);

  const dateValidation = validateDestinationDates(destination);
  const totalDays = dateValidation.valid
    ? getDestinationDurationDays(destination)
    : 0;

  if (!dateValidation.valid) {
    const unavailableSnapshot = normalizeWeatherSnapshot({
      provider: WEATHER_PROVIDER,
      status: 'unavailable',
      fetchedAt,
      tempMinC: null,
      tempMaxC: null,
      precipitationProbMax: null,
      weatherCode: null,
      conditionLabel: 'Unavailable',
      climateBand: null,
      isRainLikely: false,
      coveredDays: 0,
      totalDays: 0,
      note: 'Valid arrival and departure dates are required to load weather.',
    });
    return {
      ok: false,
      destinationId,
      destinationName,
      status: 'unavailable',
      snapshot: unavailableSnapshot,
      error: dateValidation.errors[0] || 'Invalid destination dates.',
    };
  }

  if (!isFiniteCoord(destination?.latitude, destination?.longitude)) {
    const unavailableSnapshot = normalizeWeatherSnapshot({
      provider: WEATHER_PROVIDER,
      status: 'unavailable',
      fetchedAt,
      tempMinC: null,
      tempMaxC: null,
      precipitationProbMax: null,
      weatherCode: null,
      conditionLabel: 'Unavailable',
      climateBand: null,
      isRainLikely: false,
      coveredDays: 0,
      totalDays,
      note: 'Select a suggested city with coordinates to load live weather.',
    });
    return {
      ok: false,
      destinationId,
      destinationName,
      status: 'unavailable',
      snapshot: unavailableSnapshot,
      error: 'Missing valid coordinates for destination.',
    };
  }

  const params = new URLSearchParams({
    latitude: String(destination.latitude),
    longitude: String(destination.longitude),
    daily:
      'temperature_2m_min,temperature_2m_max,precipitation_probability_max,weather_code',
    temperature_unit: 'celsius',
    timezone: 'auto',
    forecast_days: String(OPEN_METEO_MAX_FORECAST_DAYS),
  });

  const url = `${OPEN_METEO_FORECAST_URL}?${params.toString()}`;
  const response = await fetchJsonWithTimeout(url, { fetchImpl, timeoutMs });

  if (!response.ok) {
    return {
      ok: false,
      destinationId,
      destinationName,
      status: 'unavailable',
      snapshot: null,
      error: response.errorMessage,
    };
  }

  const payload = response.data;
  if (payload.error === true) {
    return {
      ok: false,
      destinationId,
      destinationName,
      status: 'unavailable',
      snapshot: null,
      error:
        typeof payload.reason === 'string' && payload.reason.trim()
          ? payload.reason.trim()
          : 'Weather provider returned an error.',
    };
  }

  const daily = payload.daily;
  if (!daily || typeof daily !== 'object' || !Array.isArray(daily.time)) {
    return {
      ok: false,
      destinationId,
      destinationName,
      status: 'unavailable',
      snapshot: null,
      error: 'Forecast response is missing daily weather arrays.',
    };
  }

  const arrivalDay = parseDateKeyToDayNumber(destination.arrivalDate);
  const departureDay = parseDateKeyToDayNumber(destination.departureDate);
  const mins = Array.isArray(daily.temperature_2m_min)
    ? daily.temperature_2m_min
    : [];
  const maxs = Array.isArray(daily.temperature_2m_max)
    ? daily.temperature_2m_max
    : [];
  const precips = Array.isArray(daily.precipitation_probability_max)
    ? daily.precipitation_probability_max
    : [];
  const codes = Array.isArray(daily.weather_code) ? daily.weather_code : [];

  const matchedDayNumbers = new Set();
  const matchedMins = [];
  const matchedMaxs = [];
  const matchedPrecips = [];
  const matchedCodes = [];
  const dailyByDate = {};

  for (let i = 0; i < daily.time.length; i += 1) {
    const dayNum = parseDateKeyToDayNumber(daily.time[i]);
    if (
      dayNum === null ||
      dayNum < arrivalDay ||
      dayNum > departureDay ||
      matchedDayNumbers.has(dayNum)
    ) {
      continue;
    }

    const minVal =
      typeof mins[i] === 'number' && Number.isFinite(mins[i]) ? mins[i] : null;
    const maxVal =
      typeof maxs[i] === 'number' && Number.isFinite(maxs[i]) ? maxs[i] : null;

    // Require at least one actual forecast temperature to count the day as covered.
    if (minVal === null && maxVal === null) {
      continue;
    }

    matchedDayNumbers.add(dayNum);
    if (minVal !== null) matchedMins.push(minVal);
    if (maxVal !== null) matchedMaxs.push(maxVal);

    const dayPrecip =
      typeof precips[i] === 'number' && Number.isFinite(precips[i])
        ? precips[i]
        : null;
    const dayCode =
      typeof codes[i] === 'number' && Number.isFinite(codes[i])
        ? Math.round(codes[i])
        : null;

    if (dayPrecip !== null) {
      matchedPrecips.push(dayPrecip);
    }
    if (dayCode !== null) {
      matchedCodes.push(dayCode);
    }

    const dateKey = String(daily.time[i]).trim();
    dailyByDate[dateKey] = {
      dateKey,
      tempMinC: minVal,
      tempMaxC: maxVal,
      precipitationProbMax: dayPrecip,
      weatherCode: dayCode,
      conditionLabel: getWmoConditionLabel(dayCode),
      isRainLikely:
        (dayPrecip !== null && dayPrecip >= RAIN_PROBABILITY_THRESHOLD) ||
        isRainyWmoCode(dayCode),
    };
  }

  const coveredDays = matchedDayNumbers.size;

  // Outside the 16-day forecast window -> honest seasonal estimate without fabricated temperatures.
  if (coveredDays === 0) {
    const seasonalProfile = deriveDestinationClimateProfile({
      ...destination,
      weatherSnapshot: null,
    });
    const fallbackSnapshot = normalizeWeatherSnapshot({
      provider: WEATHER_PROVIDER,
      status: 'seasonal_fallback',
      fetchedAt,
      tempMinC: null,
      tempMaxC: null,
      precipitationProbMax: null,
      weatherCode: null,
      conditionLabel: 'Seasonal Estimate',
      climateBand: seasonalProfile.climateBand,
      isRainLikely: false,
      coveredDays: 0,
      totalDays,
      note: `Outside the 16-day forecast window — using ${seasonalProfile.season} seasonal estimate.`,
      dailyByDate: {},
    });

    return {
      ok: true,
      destinationId,
      destinationName,
      status: 'seasonal_fallback',
      snapshot: fallbackSnapshot,
      error: null,
    };
  }

  const tempMinC =
    matchedMins.length > 0 ? Math.min(...matchedMins) : null;
  const tempMaxC =
    matchedMaxs.length > 0 ? Math.max(...matchedMaxs) : null;
  const precipitationProbMax =
    matchedPrecips.length > 0 ? Math.max(...matchedPrecips) : null;
  const weatherCode = pickDominantWmoCode(matchedCodes);
  const conditionLabel = getWmoConditionLabel(weatherCode);
  const climateBand = inferClimateBandFromTemps(tempMinC, tempMaxC);
  const isRainLikely =
    (precipitationProbMax !== null &&
      precipitationProbMax >= RAIN_PROBABILITY_THRESHOLD) ||
    matchedCodes.some(isRainyWmoCode);

  const isFullForecast = coveredDays >= totalDays;
  const status = isFullForecast ? 'forecast' : 'partial_forecast';
  const note = isFullForecast
    ? `Live forecast covers all ${totalDays} ${totalDays === 1 ? 'day' : 'days'}.`
    : `Live forecast covers ${coveredDays} of ${totalDays} days; remaining days use seasonal estimate.`;

  const snapshot = normalizeWeatherSnapshot({
    provider: WEATHER_PROVIDER,
    status,
    fetchedAt,
    tempMinC,
    tempMaxC,
    precipitationProbMax,
    weatherCode,
    conditionLabel,
    climateBand,
    isRainLikely,
    coveredDays,
    totalDays,
    note,
    dailyByDate,
  });

  return {
    ok: true,
    destinationId,
    destinationName,
    status,
    snapshot,
    error: null,
  };
}

// ---------------------------------------------------------------------------
// 3. Multi-Destination Trip Weather Refresh (Failure-Isolated, Non-Mutating)
// ---------------------------------------------------------------------------

/**
 * Refreshes weather independently for every destination in a trip using
 * Promise.allSettled.
 *
 * Strict guarantees:
 * - One failed destination never blocks other destinations from refreshing.
 * - If a refresh fails, that destination's previous successful weatherSnapshot
 *   is preserved untouched (never overwritten with empty/fabricated data).
 * - NEVER modifies trip.items (packing items, isPacked, entryId, manual/custom
 *   items are 100% untouched).
 */
export async function refreshTripWeather(trip, options = {}) {
  const destinations = Array.isArray(trip?.destinations)
    ? trip.destinations
    : [];

  if (destinations.length === 0) {
    return {
      trip,
      results: [],
      summary: {
        totalDestinations: 0,
        refreshedCount: 0,
        failedCount: 0,
        preservedCount: 0,
      },
    };
  }

  const settled = await Promise.allSettled(
    destinations.map((dest) => fetchDestinationWeather(dest, options))
  );

  let refreshedCount = 0;
  let failedCount = 0;
  let preservedCount = 0;

  const results = [];
  const nextDestinations = destinations.map((dest, idx) => {
    const outcome = settled[idx];
    const previousSnapshot = dest.weatherSnapshot || null;

    if (outcome.status === 'fulfilled' && outcome.value?.ok && outcome.value.snapshot) {
      refreshedCount += 1;
      results.push({
        destinationId: dest.destinationId,
        destinationName: dest.destinationName,
        ok: true,
        status: outcome.value.status,
        snapshot: outcome.value.snapshot,
        preservedPreviousSnapshot: false,
        error: null,
      });
      return {
        ...dest,
        weatherSnapshot: outcome.value.snapshot,
      };
    }

    failedCount += 1;
    const errorMessage =
      outcome.status === 'fulfilled'
        ? outcome.value?.error || 'Unable to refresh weather.'
        : outcome.reason?.message || 'Unexpected error while refreshing weather.';

    if (isReusableCachedSnapshot(previousSnapshot)) {
      preservedCount += 1;
      results.push({
        destinationId: dest.destinationId,
        destinationName: dest.destinationName,
        ok: false,
        status: previousSnapshot.status,
        snapshot: previousSnapshot,
        preservedPreviousSnapshot: true,
        error: errorMessage,
      });
      return dest;
    }

    const fallbackUnavailable =
      outcome.status === 'fulfilled' && outcome.value?.snapshot
        ? outcome.value.snapshot
        : previousSnapshot;

    results.push({
      destinationId: dest.destinationId,
      destinationName: dest.destinationName,
      ok: false,
      status: fallbackUnavailable?.status || 'unavailable',
      snapshot: fallbackUnavailable,
      preservedPreviousSnapshot: false,
      error: errorMessage,
    });

    return fallbackUnavailable !== previousSnapshot
      ? { ...dest, weatherSnapshot: fallbackUnavailable }
      : dest;
  });

  // Preserve trip.items by exact reference — weather refresh NEVER alters packing items.
  const updatedTrip = {
    ...trip,
    destinations: nextDestinations,
    items: trip.items,
  };

  return {
    trip: updatedTrip,
    results,
    summary: {
      totalDestinations: destinations.length,
      refreshedCount,
      failedCount,
      preservedCount,
    },
  };
}
