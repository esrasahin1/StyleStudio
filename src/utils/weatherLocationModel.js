// Pure, deterministic Weather Location model & Planner daily weather resolver (Stage 5).
// Zero React Native or Expo imports so it is 100% Node-testable.
// Travel dates ALWAYS take priority over the user's Profile weather location.

import { isValidDateKey, parseDateKeyToDayNumber } from './suitcaseModel.js';
import { getWeatherCodeDisplay, resolveCalendarDayWeather } from './weatherCalendarHelper.js';

export const WEATHER_LOCATION_SCHEMA_VERSION = 1;
export const HOME_WEATHER_CACHE_TTL_MS = 30 * 60 * 1000;
const FORECAST_WINDOW_DAYS = 16;

export const WEATHER_LOCATION_MODES = {
  AUTOMATIC: 'automatic',
  MANUAL: 'manual',
};

export const PLANNER_WEATHER_MODES = {
  DAILY_FORECAST: 'daily_forecast',
  SEASONAL_ESTIMATE: 'seasonal_estimate',
  NEEDS_REFRESH: 'needs_refresh',
  UNAVAILABLE: 'unavailable',
  NO_LOCATION: 'no_location',
};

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

function formatShortCity(name) {
  if (typeof name !== 'string' || !name.trim()) {
    return 'Local';
  }
  return name.split(',')[0].trim() || 'Local';
}

export function hasValidWeatherLocation(loc) {
  if (!loc || typeof loc !== 'object') {
    return false;
  }
  const validMode =
    loc.mode === WEATHER_LOCATION_MODES.AUTOMATIC ||
    loc.mode === WEATHER_LOCATION_MODES.MANUAL;
  return validMode && isFiniteCoord(loc.latitude, loc.longitude);
}

export function buildLocationCacheKey(loc) {
  if (!hasValidWeatherLocation(loc)) {
    return null;
  }
  // Round to ~1km so tiny GPS drift doesn't trigger redundant Open-Meteo calls.
  const lat = loc.latitude.toFixed(2);
  const lon = loc.longitude.toFixed(2);
  return `${loc.mode}:${lat},${lon}`;
}

export function isHomeWeatherCacheFresh(cache, location, nowMs = Date.now()) {
  if (!cache || typeof cache !== 'object' || !hasValidWeatherLocation(location)) {
    return false;
  }
  const key = buildLocationCacheKey(location);
  if (!key || cache.locationKey !== key || !cache.snapshot) {
    return false;
  }
  const fetchedMs =
    typeof cache.snapshot.fetchedAt === 'string'
      ? Date.parse(cache.snapshot.fetchedAt)
      : NaN;
  if (Number.isNaN(fetchedMs)) {
    return false;
  }
  return nowMs - fetchedMs >= 0 && nowMs - fetchedMs < HOME_WEATHER_CACHE_TTL_MS;
}

export function createManualWeatherLocation(city, nowIso = new Date().toISOString()) {
  if (!city || typeof city !== 'object' || !isFiniteCoord(city.latitude, city.longitude)) {
    return null;
  }
  const cityName =
    typeof city.name === 'string' && city.name.trim()
      ? city.name.trim().slice(0, 80)
      : '';
  const displayName =
    typeof city.displayName === 'string' && city.displayName.trim()
      ? city.displayName.trim().slice(0, 120)
      : cityName;
  if (!displayName) {
    return null;
  }
  return {
    schemaVersion: WEATHER_LOCATION_SCHEMA_VERSION,
    mode: WEATHER_LOCATION_MODES.MANUAL,
    label: displayName,
    cityName: cityName || formatShortCity(displayName),
    country:
      typeof city.country === 'string' ? city.country.trim().slice(0, 80) : '',
    latitude: Math.round(city.latitude * 10000) / 10000,
    longitude: Math.round(city.longitude * 10000) / 10000,
    timezone:
      typeof city.timezone === 'string' ? city.timezone.trim().slice(0, 80) : '',
    updatedAt: nowIso,
  };
}

export function createAutomaticWeatherLocation(
  { label = 'Current Location', cityName = '', country = '', latitude, longitude, timezone = '' } = {},
  nowIso = new Date().toISOString()
) {
  if (!isFiniteCoord(latitude, longitude)) {
    return null;
  }
  const cleanLabel =
    typeof label === 'string' && label.trim()
      ? label.trim().slice(0, 120)
      : 'Current Location';
  return {
    schemaVersion: WEATHER_LOCATION_SCHEMA_VERSION,
    mode: WEATHER_LOCATION_MODES.AUTOMATIC,
    label: cleanLabel,
    cityName:
      typeof cityName === 'string' && cityName.trim()
        ? cityName.trim().slice(0, 80)
        : formatShortCity(cleanLabel),
    country:
      typeof country === 'string' ? country.trim().slice(0, 80) : '',
    latitude: Math.round(latitude * 10000) / 10000,
    longitude: Math.round(longitude * 10000) / 10000,
    timezone:
      typeof timezone === 'string' ? timezone.trim().slice(0, 80) : '',
    updatedAt: nowIso,
  };
}

export function sanitizeWeatherLocation(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  if (raw.schemaVersion !== WEATHER_LOCATION_SCHEMA_VERSION) {
    return null;
  }
  if (raw.mode === WEATHER_LOCATION_MODES.MANUAL) {
    return createManualWeatherLocation(
      {
        name: raw.cityName,
        displayName: raw.label,
        country: raw.country,
        latitude: raw.latitude,
        longitude: raw.longitude,
        timezone: raw.timezone,
      },
      typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString()
    );
  }
  if (raw.mode === WEATHER_LOCATION_MODES.AUTOMATIC) {
    return createAutomaticWeatherLocation(
      {
        label: raw.label,
        cityName: raw.cityName,
        country: raw.country,
        latitude: raw.latitude,
        longitude: raw.longitude,
        timezone: raw.timezone,
      },
      typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString()
    );
  }
  return null;
}

/**
 * Resolves daily weather for a single local YYYY-MM-DD date in Outfit Planner.
 * Priority:
 * 1. Matching Suitcase trip destination (ALWAYS wins on travel dates).
 * 2. Saved Profile home/device weather location on non-travel dates.
 * 3. `no_location` prompt if no Profile location is saved.
 * Never fabricates forecasts or presents seasonal estimates as live forecasts.
 */
export function resolvePlannerDayWeather(
  dateKey,
  trips = [],
  homeLocation = null,
  homeWeatherSnapshot = null
) {
  if (!isValidDateKey(dateKey)) {
    return null;
  }
  const cleanKey = dateKey.trim();

  // 1. Travel date takes absolute priority.
  const travelWeather = resolveCalendarDayWeather(cleanKey, trips);
  if (travelWeather) {
    return {
      ...travelWeather,
      source: 'travel',
    };
  }

  // 2. Non-travel date with no saved weather location.
  if (!hasValidWeatherLocation(homeLocation)) {
    const emptyEntry = {
      source: 'none',
      mode: PLANNER_WEATHER_MODES.NO_LOCATION,
      statusLabel: 'No Location',
      destinationName: 'Weather Location',
      shortName: 'Location',
      dateKey: cleanKey,
      tempMinC: null,
      tempMaxC: null,
      precipitationProbMax: null,
      weatherCode: null,
      conditionLabel: 'Select a Weather Location in Profile to view daily forecasts.',
      icon: '•',
      isRainLikely: false,
    };
    return {
      dateKey: cleanKey,
      source: 'none',
      isTransitDay: false,
      hasOverlap: false,
      departing: null,
      arriving: null,
      primary: emptyEntry,
      matches: [emptyEntry],
      displayDestinationLabel: '',
    };
  }

  // 3. Non-travel date using saved Profile location's daily live forecast.
  const displayName = homeLocation.label || homeLocation.cityName || 'My Location';
  const shortName = formatShortCity(homeLocation.cityName || displayName);
  const dailyMap =
    homeWeatherSnapshot &&
    (homeWeatherSnapshot.status === 'forecast' ||
      homeWeatherSnapshot.status === 'partial_forecast') &&
    homeWeatherSnapshot.dailyByDate &&
    typeof homeWeatherSnapshot.dailyByDate === 'object'
      ? homeWeatherSnapshot.dailyByDate
      : {};
  const dayEntry = dailyMap[cleanKey] || null;

  if (
    dayEntry &&
    (typeof dayEntry.tempMinC === 'number' ||
      typeof dayEntry.tempMaxC === 'number')
  ) {
    const display = getWeatherCodeDisplay(dayEntry.weatherCode);
    const liveEntry = {
      source: 'home',
      tripId: null,
      destinationId: 'home-location',
      destinationName: displayName,
      shortName,
      dateKey: cleanKey,
      mode: PLANNER_WEATHER_MODES.DAILY_FORECAST,
      statusLabel: 'Live Forecast',
      tempMinC: typeof dayEntry.tempMinC === 'number' ? dayEntry.tempMinC : null,
      tempMaxC: typeof dayEntry.tempMaxC === 'number' ? dayEntry.tempMaxC : null,
      precipitationProbMax:
        typeof dayEntry.precipitationProbMax === 'number'
          ? dayEntry.precipitationProbMax
          : null,
      weatherCode:
        typeof dayEntry.weatherCode === 'number' ? dayEntry.weatherCode : null,
      conditionLabel: dayEntry.conditionLabel || display.label,
      icon: display.icon,
      isRainLikely: Boolean(dayEntry.isRainLikely),
    };
    return {
      dateKey: cleanKey,
      source: 'home',
      isTransitDay: false,
      hasOverlap: false,
      departing: null,
      arriving: null,
      primary: liveEntry,
      matches: [liveEntry],
      displayDestinationLabel: shortName,
    };
  }

  // Outside forecast range or unavailable -> honest unavailable state.
  const unavailableEntry = {
    source: 'home',
    tripId: null,
    destinationId: 'home-location',
    destinationName: displayName,
    shortName,
    dateKey: cleanKey,
    mode: PLANNER_WEATHER_MODES.UNAVAILABLE,
    statusLabel: 'Unavailable',
    tempMinC: null,
    tempMaxC: null,
    precipitationProbMax: null,
    weatherCode: null,
    conditionLabel: 'Daily forecast is unavailable for this date.',
    icon: '—',
    isRainLikely: false,
  };
  return {
    dateKey: cleanKey,
    source: 'home',
    isTransitDay: false,
    hasOverlap: false,
    departing: null,
    arriving: null,
    primary: unavailableEntry,
    matches: [unavailableEntry],
    displayDestinationLabel: shortName,
  };
}

/**
 * Finds saved trip destinations overlapping `dateKeys` that need an automatic
 * Open-Meteo refresh inside Outfit Planner:
 * - Only destinations with valid coordinates and dates overlapping the 16-day
 *   live forecast window starting at `todayDateKey`.
 * - Selected when `weatherSnapshot` is missing, lacks `dailyByDate` for a
 *   visible in-window date, or is stale (> ttlMs).
 * - Deduplicates by `${tripId}:${destinationId}` and never fabricates data.
 */
export function findDestinationsNeedingPlannerForecast(
  trips = [],
  dateKeys = [],
  {
    todayDateKey = null,
    nowMs = Date.now(),
    ttlMs = HOME_WEATHER_CACHE_TTL_MS,
  } = {}
) {
  if (!Array.isArray(trips) || trips.length === 0) {
    return [];
  }
  const refDate = new Date(nowMs);
  const pad = (n) => String(n).padStart(2, '0');
  const todayKey =
    typeof todayDateKey === 'string' && isValidDateKey(todayDateKey)
      ? todayDateKey.trim()
      : `${refDate.getFullYear()}-${pad(refDate.getMonth() + 1)}-${pad(refDate.getDate())}`;

  const todayNum = parseDateKeyToDayNumber(todayKey);
  if (todayNum === null) {
    return [];
  }
  const maxForecastDayNum = todayNum + (FORECAST_WINDOW_DAYS - 1);

  const visibleDays = (Array.isArray(dateKeys) ? dateKeys : [])
    .filter((k) => typeof k === 'string' && isValidDateKey(k))
    .map((k) => ({ key: k.trim(), num: parseDateKeyToDayNumber(k.trim()) }))
    .filter((d) => d.num !== null && d.num >= todayNum && d.num <= maxForecastDayNum);

  if (visibleDays.length === 0) {
    return [];
  }

  const seen = new Set();
  const targets = [];

  for (const trip of trips) {
    if (!trip || typeof trip !== 'object' || !trip.id || !Array.isArray(trip.destinations)) {
      continue;
    }
    for (const dest of trip.destinations) {
      if (!dest || typeof dest !== 'object' || !dest.destinationId) {
        continue;
      }
      if (!isFiniteCoord(dest.latitude, dest.longitude)) {
        continue;
      }
      const arrNum = parseDateKeyToDayNumber(dest.arrivalDate);
      const depNum = parseDateKeyToDayNumber(dest.departureDate);
      if (arrNum === null || depNum === null || depNum < arrNum) {
        continue;
      }

      const overlappingInWindow = visibleDays.filter(
        (d) => d.num >= arrNum && d.num <= depNum
      );
      if (overlappingInWindow.length === 0) {
        continue;
      }

      const dedupeId = `${trip.id}:${dest.destinationId}`;
      if (seen.has(dedupeId)) {
        continue;
      }

      const snap = dest.weatherSnapshot || null;
      const fetchedMs =
        snap && typeof snap.fetchedAt === 'string' ? Date.parse(snap.fetchedAt) : NaN;
      const isFresh =
        Number.isFinite(fetchedMs) && nowMs - fetchedMs >= 0 && nowMs - fetchedMs < ttlMs;

      const hasAllVisibleDaily =
        snap &&
        (snap.status === 'forecast' || snap.status === 'partial_forecast') &&
        snap.dailyByDate &&
        typeof snap.dailyByDate === 'object' &&
        overlappingInWindow.every((d) => {
          const entry = snap.dailyByDate[d.key];
          return (
            entry &&
            (typeof entry.tempMinC === 'number' || typeof entry.tempMaxC === 'number')
          );
        });

      const needsFetch =
        !snap ||
        snap.status === 'unavailable' ||
        (!isFresh) ||
        (snap.status !== 'seasonal_fallback' && !hasAllVisibleDaily);

      if (needsFetch) {
        seen.add(dedupeId);
        targets.push({ tripId: trip.id, destination: dest });
      }
    }
  }

  return targets;
}
