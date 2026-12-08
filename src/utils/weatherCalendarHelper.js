// Pure, deterministic multi-destination Weather Calendar helper for
// StyleStudio (Phase W1).
// Resolves per-day travel weather from Suitcase trips without ever
// distributing aggregated destination ranges across individual dates or
// presenting seasonal estimates as live forecasts.

import {
  isValidDateKey,
  parseDateKeyToDayNumber,
} from './suitcaseModel.js';
import { getWmoConditionLabel } from './suitcaseWeatherService.js';

export const CALENDAR_WEATHER_MODES = {
  DAILY_FORECAST: 'daily_forecast',
  SEASONAL_ESTIMATE: 'seasonal_estimate',
  NEEDS_REFRESH: 'needs_refresh',
  UNAVAILABLE: 'unavailable',
};

function formatShortCity(name) {
  if (typeof name !== 'string' || !name.trim()) {
    return 'Destination';
  }
  return name.split(',')[0].trim();
}

/**
 * Pure WMO weather code -> compact icon & category mapping for calendar UI.
 * Zero external dependencies.
 */
export function getWeatherCodeDisplay(weatherCode) {
  if (typeof weatherCode !== 'number' || !Number.isFinite(weatherCode)) {
    return { icon: '•', label: 'Weather', category: 'unknown' };
  }
  const code = Math.round(weatherCode);
  const label = getWmoConditionLabel(code);

  if (code === 0) {
    return { icon: '☀', label, category: 'clear' };
  }
  if (code === 1 || code === 2) {
    return { icon: '⛅', label, category: 'partly_cloudy' };
  }
  if (code === 3) {
    return { icon: '☁', label, category: 'cloudy' };
  }
  if (code === 45 || code === 48) {
    return { icon: '🌫', label, category: 'fog' };
  }
  if (code >= 51 && code <= 57) {
    return { icon: '🌦', label, category: 'drizzle' };
  }
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) {
    return { icon: '🌧', label, category: 'rain' };
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return { icon: '❄', label, category: 'snow' };
  }
  if (code >= 95 && code <= 99) {
    return { icon: '⛈', label, category: 'storm' };
  }
  return { icon: '•', label, category: 'unknown' };
}

function resolveSingleDestinationDay(trip, destination, dateKey) {
  const snapshot = destination?.weatherSnapshot || null;
  const destinationName =
    typeof destination?.destinationName === 'string'
      ? destination.destinationName.trim()
      : 'Destination';
  const shortName = formatShortCity(destinationName);

  const base = {
    tripId: trip?.id || null,
    tripTitle: typeof trip?.title === 'string' ? trip.title : '',
    destinationId: destination?.destinationId || null,
    destinationName,
    shortName,
    arrivalDate: destination?.arrivalDate || null,
    departureDate: destination?.departureDate || null,
    dateKey,
  };

  if (!snapshot) {
    return {
      ...base,
      mode: CALENDAR_WEATHER_MODES.NEEDS_REFRESH,
      statusLabel: 'Refresh Needed',
      tempMinC: null,
      tempMaxC: null,
      precipitationProbMax: null,
      weatherCode: null,
      conditionLabel: 'Refresh weather in My Suitcase for daily forecast',
      icon: '↻',
      isRainLikely: false,
    };
  }

  if (snapshot.status === 'unavailable') {
    return {
      ...base,
      mode: CALENDAR_WEATHER_MODES.UNAVAILABLE,
      statusLabel: 'Weather Unavailable',
      tempMinC: null,
      tempMaxC: null,
      precipitationProbMax: null,
      weatherCode: null,
      conditionLabel: snapshot.note || 'Weather unavailable',
      icon: '—',
      isRainLikely: false,
    };
  }

  if (snapshot.status === 'seasonal_fallback') {
    return {
      ...base,
      mode: CALENDAR_WEATHER_MODES.SEASONAL_ESTIMATE,
      statusLabel: 'Seasonal Estimate',
      tempMinC: null,
      tempMaxC: null,
      precipitationProbMax: null,
      weatherCode: null,
      conditionLabel: snapshot.note || 'Seasonal Estimate',
      icon: '✦',
      isRainLikely: false,
    };
  }

  // Live forecast or partial forecast: check for genuine per-day record ONLY.
  const dailyMap =
    snapshot.dailyByDate &&
    typeof snapshot.dailyByDate === 'object' &&
    !Array.isArray(snapshot.dailyByDate)
      ? snapshot.dailyByDate
      : {};
  const dailyEntry = dailyMap[dateKey] || null;

  if (
    dailyEntry &&
    (typeof dailyEntry.tempMinC === 'number' ||
      typeof dailyEntry.tempMaxC === 'number')
  ) {
    const display = getWeatherCodeDisplay(dailyEntry.weatherCode);
    return {
      ...base,
      mode: CALENDAR_WEATHER_MODES.DAILY_FORECAST,
      statusLabel: 'Live Forecast',
      tempMinC:
        typeof dailyEntry.tempMinC === 'number' ? dailyEntry.tempMinC : null,
      tempMaxC:
        typeof dailyEntry.tempMaxC === 'number' ? dailyEntry.tempMaxC : null,
      precipitationProbMax:
        typeof dailyEntry.precipitationProbMax === 'number'
          ? dailyEntry.precipitationProbMax
          : null,
      weatherCode:
        typeof dailyEntry.weatherCode === 'number'
          ? dailyEntry.weatherCode
          : null,
      conditionLabel: dailyEntry.conditionLabel || display.label,
      icon: display.icon,
      isRainLikely: Boolean(dailyEntry.isRainLikely),
    };
  }

  // Partial forecast where other days are covered, but this specific date is outside the 16-day window.
  if (
    snapshot.status === 'partial_forecast' &&
    Object.keys(dailyMap).length > 0
  ) {
    return {
      ...base,
      mode: CALENDAR_WEATHER_MODES.SEASONAL_ESTIMATE,
      statusLabel: 'Seasonal Estimate',
      tempMinC: null,
      tempMaxC: null,
      precipitationProbMax: null,
      weatherCode: null,
      conditionLabel: 'Outside live forecast window — seasonal estimate',
      icon: '✦',
      isRainLikely: false,
    };
  }

  // Legacy forecast snapshot without dailyByDate: NEVER spread aggregate min/max across days.
  return {
    ...base,
    mode: CALENDAR_WEATHER_MODES.NEEDS_REFRESH,
    statusLabel: 'Refresh Needed',
    tempMinC: null,
    tempMaxC: null,
    precipitationProbMax: null,
    weatherCode: null,
    conditionLabel: 'Refresh weather in My Suitcase for daily forecast',
    icon: '↻',
    isRainLikely: false,
  };
}

/**
 * Resolves multi-destination travel weather for a single local YYYY-MM-DD date.
 *
 * - Matches inclusive destination intervals [arrivalDate, departureDate].
 * - Returns null for dates outside all destinations or unassigned gap days.
 * - Supports same-day transit (exposes departing and arriving destinations).
 * - Preserves destination order and handles invalid/overlapping legacy data safely.
 * - Never distributes aggregated destination temperatures across individual dates.
 */
export function resolveCalendarDayWeather(dateKey, trips = []) {
  if (!isValidDateKey(dateKey)) {
    return null;
  }
  const cleanDateKey = dateKey.trim();
  const targetDay = parseDateKeyToDayNumber(cleanDateKey);
  if (targetDay === null || !Array.isArray(trips) || trips.length === 0) {
    return null;
  }

  const matches = [];

  for (const trip of trips) {
    if (!trip || typeof trip !== 'object' || !Array.isArray(trip.destinations)) {
      continue;
    }

    for (const dest of trip.destinations) {
      if (!dest || typeof dest !== 'object') {
        continue;
      }
      const arrivalDay = parseDateKeyToDayNumber(dest.arrivalDate);
      const departureDay = parseDateKeyToDayNumber(dest.departureDate);
      // Safely skip invalid or backwards legacy destination dates.
      if (
        arrivalDay === null ||
        departureDay === null ||
        departureDay < arrivalDay
      ) {
        continue;
      }

      if (targetDay >= arrivalDay && targetDay <= departureDay) {
        matches.push(resolveSingleDestinationDay(trip, dest, cleanDateKey));
      }
    }
  }

  if (matches.length === 0) {
    return null;
  }

  // Detect clean same-day transit (one destination departing on dateKey, next arriving on dateKey).
  let departing = null;
  let arriving = null;
  let isTransitDay = false;

  if (matches.length >= 2) {
    for (let i = 0; i < matches.length - 1; i += 1) {
      const a = matches[i];
      const b = matches[i + 1];
      if (
        a.tripId === b.tripId &&
        a.departureDate === cleanDateKey &&
        b.arrivalDate === cleanDateKey
      ) {
        departing = a;
        arriving = b;
        isTransitDay = true;
        break;
      }
    }
  }

  const hasOverlap = matches.length > 1 && !(isTransitDay && matches.length === 2);
  const primary = isTransitDay && arriving ? arriving : matches[0];
  const displayDestinationLabel =
    isTransitDay && departing && arriving
      ? `${departing.shortName} → ${arriving.shortName}`
      : matches.length === 1
        ? matches[0].shortName
        : matches.map((m) => m.shortName).join(' / ');

  return {
    dateKey: cleanDateKey,
    isTransitDay,
    hasOverlap,
    departing,
    arriving,
    primary,
    matches,
    displayDestinationLabel,
  };
}

/**
 * Convenience helper resolving weather for an array of week day objects
 * ({ dateKey }) into a { [dateKey]: resolvedDayWeather | null } map.
 */
export function resolveWeekWeather(weekDays = [], trips = []) {
  const result = {};
  if (!Array.isArray(weekDays)) {
    return result;
  }
  for (const day of weekDays) {
    const key = typeof day === 'string' ? day : day?.dateKey;
    if (typeof key === 'string' && isValidDateKey(key)) {
      result[key] = resolveCalendarDayWeather(key, trips);
    }
  }
  return result;
}
