// Pure, deterministic Quiet-Hours Scheduler, Deduplication Key Builder,
// Weather-Event Fingerprinter, Cooldown Evaluator, and Future Weather-to-Outfit
// Alert Contract for StyleStudio (Stage 1).
// Zero native dependencies — suitable for local notifications and future remote push.

import {
  DEFAULT_QUIET_HOURS,
  NOTIFICATION_CATEGORIES,
  NOTIFICATION_CATEGORY_IDS,
  NOTIFICATION_FREQUENCIES,
  isCategoryEffectivelyEnabled,
  normalizeQuietHours,
  resolveNotificationPreferences,
} from './notificationPreferencesModel.js';
import {
  getLatestCategoryActivityMs,
  hasActiveNotificationDedupeKey,
  resolveNotificationHistory,
} from './notificationHistoryModel.js';

const HOUR_MS = 60 * 60 * 1000;

export const CATEGORY_COOLDOWN_MS_BY_FREQUENCY = Object.freeze({
  [NOTIFICATION_FREQUENCIES.MINIMAL]: Object.freeze({
    [NOTIFICATION_CATEGORIES.WEATHER_ALERTS]: 12 * HOUR_MS,
    [NOTIFICATION_CATEGORIES.OUTFIT_REMINDERS]: 24 * HOUR_MS,
    [NOTIFICATION_CATEGORIES.STYLE_RECOMMENDATIONS]: 7 * 24 * HOUR_MS,
    [NOTIFICATION_CATEGORIES.TRAVEL_PACKING_REMINDERS]: 48 * HOUR_MS,
  }),
  [NOTIFICATION_FREQUENCIES.BALANCED]: Object.freeze({
    [NOTIFICATION_CATEGORIES.WEATHER_ALERTS]: 6 * HOUR_MS,
    [NOTIFICATION_CATEGORIES.OUTFIT_REMINDERS]: 12 * HOUR_MS,
    [NOTIFICATION_CATEGORIES.STYLE_RECOMMENDATIONS]: 72 * HOUR_MS,
    [NOTIFICATION_CATEGORIES.TRAVEL_PACKING_REMINDERS]: 24 * HOUR_MS,
  }),
  [NOTIFICATION_FREQUENCIES.FREQUENT]: Object.freeze({
    [NOTIFICATION_CATEGORIES.WEATHER_ALERTS]: 3 * HOUR_MS,
    [NOTIFICATION_CATEGORIES.OUTFIT_REMINDERS]: 6 * HOUR_MS,
    [NOTIFICATION_CATEGORIES.STYLE_RECOMMENDATIONS]: 24 * HOUR_MS,
    [NOTIFICATION_CATEGORIES.TRAVEL_PACKING_REMINDERS]: 12 * HOUR_MS,
  }),
});

export const WEATHER_OUTFIT_DECISIONS = Object.freeze({
  PENDING: 'pending',
  APPLY_ALTERNATIVE: 'apply_alternative',
  KEEP_ORIGINAL: 'keep_original',
});

const RAIN_PROB_THRESHOLD = 45;
const RAIN_PROB_JUMP_THRESHOLD = 25;
const TEMP_CHANGE_THRESHOLD_C = 5;

const RAINY_WMO_CODES = new Set([
  51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 99,
]);
const SNOW_WMO_CODES = new Set([71, 73, 75, 77, 85, 86]);
const STORM_WMO_CODES = new Set([95, 96, 99]);
const FREEZING_RAIN_WMO_CODES = new Set([56, 57, 66, 67]);
const HEAVY_RAIN_WMO_CODES = new Set([65, 82]);
const HEAVY_SNOW_WMO_CODES = new Set([75, 86]);

function toValidDate(input) {
  if (input instanceof Date) {
    return Number.isNaN(input.getTime()) ? null : new Date(input.getTime());
  }
  if (typeof input === 'number' && Number.isFinite(input)) {
    const d = new Date(input);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof input === 'string' && input.trim().length > 0) {
    const parsed = Date.parse(input.trim());
    if (Number.isNaN(parsed)) {
      return null;
    }
    return new Date(parsed);
  }
  return null;
}

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function sanitizeKeySegment(value, fallback = 'unknown') {
  if (typeof value !== 'string' && typeof value !== 'number') {
    return fallback;
  }
  const clean = String(value)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
  return clean || fallback;
}

// ---------------------------------------------------------------------------
// 1. Quiet-Hours Scheduling Core (Local Time, No Fixed UTC Offsets)
// ---------------------------------------------------------------------------

/**
 * Returns true if `date` falls inside local quiet hours.
 * For the default 22:00–08:00 window:
 * - 21:59 -> false
 * - 22:00 -> true (inclusive start)
 * - 00:00 -> true
 * - 07:59 -> true
 * - 08:00 -> false (exclusive end)
 * - 08:01 -> false
 */
export function isInQuietHours(dateInput, quietHoursInput = DEFAULT_QUIET_HOURS) {
  const date = toValidDate(dateInput);
  if (!date) {
    return false;
  }
  const qh = normalizeQuietHours(quietHoursInput);
  if (!qh.enabled) {
    return false;
  }

  const startMin = qh.startHour * 60 + qh.startMinute;
  const endMin = qh.endHour * 60 + qh.endMinute;
  const currentMin = date.getHours() * 60 + date.getMinutes();

  // Overnight window (e.g. 22:00 -> 08:00)
  if (startMin > endMin) {
    return currentMin >= startMin || currentMin < endMin;
  }
  // Same-day window (e.g. 13:00 -> 15:00)
  return currentMin >= startMin && currentMin < endMin;
}

/**
 * If `dateInput` falls inside quiet hours, returns a new local Date set to the
 * next quiet-hours end time (e.g. 08:00 local time) using local calendar
 * components so month/year rollovers and DST transitions are handled safely.
 * Returns null if `dateInput` is invalid.
 */
export function deferOutOfQuietHours(
  dateInput,
  quietHoursInput = DEFAULT_QUIET_HOURS
) {
  const date = toValidDate(dateInput);
  if (!date) {
    return null;
  }
  const qh = normalizeQuietHours(quietHoursInput);
  if (!isInQuietHours(date, qh)) {
    return new Date(date.getTime());
  }

  const startMin = qh.startHour * 60 + qh.startMinute;
  const endMin = qh.endHour * 60 + qh.endMinute;
  const currentMin = date.getHours() * 60 + date.getMinutes();

  const year = date.getFullYear();
  const month = date.getMonth();
  const day = date.getDate();

  // Overnight window: if at/after start (e.g. 22:00..23:59), move to next day's endHour:endMinute.
  // If before end (e.g. 00:00..07:59), move to same day's endHour:endMinute.
  const targetDay = startMin > endMin && currentMin >= startMin ? day + 1 : day;
  const deferred = new Date(year, month, targetDay, qh.endHour, qh.endMinute, 0, 0);

  // Guard against rare spring-forward DST edge where endHour:endMinute might
  // still land strictly earlier than `date`; advance by 1 day if needed.
  if (deferred.getTime() < date.getTime()) {
    return new Date(year, month, targetDay + 1, qh.endHour, qh.endMinute, 0, 0);
  }
  return deferred;
}

/**
 * Computes a safe, deterministic local scheduled delivery time.
 * Clearly distinguishes invalid dates, past dates, immediate/normal scheduling,
 * and quiet-hours deferral.
 */
export function computeScheduledDeliveryTime(
  intendedDateInput,
  {
    now,
    quietHours = DEFAULT_QUIET_HOURS,
    allowNow = true,
  } = {}
) {
  const intended = toValidDate(intendedDateInput);
  if (!intended) {
    return {
      ok: false,
      reason: 'invalid_date',
      scheduledAt: null,
      scheduledAtIso: null,
      deferredForQuietHours: false,
    };
  }

  const referenceNow = toValidDate(now);
  if (!referenceNow) {
    return {
      ok: false,
      reason: 'invalid_now',
      scheduledAt: null,
      scheduledAtIso: null,
      deferredForQuietHours: false,
    };
  }

  const isPast = allowNow
    ? intended.getTime() < referenceNow.getTime()
    : intended.getTime() <= referenceNow.getTime();

  if (isPast) {
    return {
      ok: false,
      reason: 'in_past',
      scheduledAt: null,
      scheduledAtIso: null,
      deferredForQuietHours: false,
    };
  }

  const qh = normalizeQuietHours(quietHours);
  const inQuiet = isInQuietHours(intended, qh);
  const finalDate = inQuiet ? deferOutOfQuietHours(intended, qh) : intended;

  if (!finalDate || finalDate.getTime() < referenceNow.getTime()) {
    return {
      ok: false,
      reason: 'in_past',
      scheduledAt: null,
      scheduledAtIso: null,
      deferredForQuietHours: false,
    };
  }

  return {
    ok: true,
    reason: inQuiet ? 'deferred_quiet_hours' : 'scheduled',
    scheduledAt: finalDate,
    scheduledAtIso: finalDate.toISOString(),
    deferredForQuietHours: inQuiet,
  };
}

// ---------------------------------------------------------------------------
// 2. Stable Deduplication Keys & Entity Cancellation Keys
// ---------------------------------------------------------------------------

export function buildOutfitPlanEntityKey(dateKey, entryId) {
  return `outfit_plan:${sanitizeKeySegment(dateKey)}:${sanitizeKeySegment(entryId)}`;
}

export function buildSuitcaseTripEntityKey(tripId) {
  return `suitcase_trip:${sanitizeKeySegment(tripId)}`;
}

/**
 * Stable deduplication key for an Outfit Reminder.
 * Editing a planned outfit's title, note, or outfitId preserves `dateKey` and
 * `entryId`, so the dedupe key remains identical and prevents duplicates.
 */
export function buildOutfitReminderDedupeKey({
  dateKey,
  entryId,
  slot = 'morning',
}) {
  return `outfit_reminder:${sanitizeKeySegment(dateKey)}:${sanitizeKeySegment(entryId)}:${sanitizeKeySegment(slot)}`;
}

/**
 * Stable deduplication key for Travel & Packing Reminders.
 */
export function buildTravelReminderDedupeKey({ tripId, milestone }) {
  return `travel_packing:${sanitizeKeySegment(tripId)}:${sanitizeKeySegment(milestone)}`;
}

/**
 * Stable deduplication key for Style Recommendations (per balanced period).
 */
export function buildStyleRecommendationDedupeKey({ periodKey }) {
  return `style_rec:${sanitizeKeySegment(periodKey)}`;
}

/**
 * Stable deduplication key for a Weather Alert tied to a specific destination,
 * planned date, and meaningful weather event fingerprint.
 */
export function buildWeatherAlertDedupeKey({
  destinationId,
  dateKey,
  weatherEventId,
}) {
  return `weather_alert:${sanitizeKeySegment(destinationId)}:${sanitizeKeySegment(dateKey)}:${sanitizeKeySegment(weatherEventId)}`;
}

// ---------------------------------------------------------------------------
// 3. Meaningful Weather-Event Detection & Fingerprinting
// ---------------------------------------------------------------------------

/**
 * Classifies a daily/destination weather snapshot into a coarse, stable
 * condition category so minor forecast jitter does not look like a new event.
 */
export function classifyWeatherCondition(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') {
    return {
      bucket: 'unknown',
      severeKind: null,
      isRainy: false,
      tempMinC: null,
      tempMaxC: null,
      precipProb: null,
    };
  }

  const code = isFiniteNumber(snapshot.weatherCode)
    ? Math.round(snapshot.weatherCode)
    : null;
  const precipProb = isFiniteNumber(snapshot.precipitationProbMax)
    ? snapshot.precipitationProbMax
    : null;
  const tempMinC = isFiniteNumber(snapshot.tempMinC) ? snapshot.tempMinC : null;
  const tempMaxC = isFiniteNumber(snapshot.tempMaxC) ? snapshot.tempMaxC : null;

  const isRainy =
    Boolean(snapshot.isRainLikely) ||
    (precipProb !== null && precipProb >= RAIN_PROB_THRESHOLD) ||
    (code !== null && RAINY_WMO_CODES.has(code));

  let severeKind = null;
  if (code !== null && STORM_WMO_CODES.has(code)) {
    severeKind = 'thunderstorm';
  } else if (code !== null && FREEZING_RAIN_WMO_CODES.has(code)) {
    severeKind = 'freezing_rain';
  } else if (code !== null && HEAVY_RAIN_WMO_CODES.has(code)) {
    severeKind = 'heavy_rain';
  } else if (code !== null && HEAVY_SNOW_WMO_CODES.has(code)) {
    severeKind = 'heavy_snow';
  } else if (tempMaxC !== null && tempMaxC >= 35) {
    severeKind = 'extreme_heat';
  } else if (tempMinC !== null && tempMinC <= -5) {
    severeKind = 'extreme_cold';
  }

  let bucket = 'clear';
  if (code !== null && STORM_WMO_CODES.has(code)) {
    bucket = 'storm';
  } else if (code !== null && SNOW_WMO_CODES.has(code)) {
    bucket = 'snow';
  } else if (isRainy) {
    bucket = 'rain';
  } else if (code === 45 || code === 48) {
    bucket = 'fog';
  } else if (code === 3) {
    bucket = 'cloudy';
  }

  return {
    bucket,
    severeKind,
    isRainy,
    tempMinC,
    tempMaxC,
    precipProb,
  };
}

/**
 * Compares previous vs. next weather snapshots and returns a stable, meaningful
 * weather event descriptor — or `null` if the refresh only contains minor
 * jitter or non-forecast data.
 *
 * Distinct meaningful events receive distinct `weatherEventId` values:
 * - Sunny/clear -> significant rain (`condition_to_rain`)
 * - Significant temperature drop >= 5°C (`temp_drop`)
 * - Significant temperature rise >= 5°C (`temp_rise`)
 * - New severe weather condition (`severe_<kind>`)
 */
export function detectMeaningfulWeatherEvent(previousSnapshot, nextSnapshot) {
  if (!nextSnapshot || typeof nextSnapshot !== 'object') {
    return null;
  }
  if (
    nextSnapshot.status === 'unavailable' ||
    nextSnapshot.status === 'seasonal_fallback'
  ) {
    return null;
  }

  const prev = classifyWeatherCondition(previousSnapshot);
  const next = classifyWeatherCondition(nextSnapshot);
  const hasPrev = Boolean(
    previousSnapshot &&
      typeof previousSnapshot === 'object' &&
      previousSnapshot.status !== 'unavailable' &&
      previousSnapshot.status !== 'seasonal_fallback'
  );

  const eventTokens = [];
  const reasons = [];

  // 1. New severe weather onset (e.g., thunderstorm, freezing rain, heavy snow/rain)
  if (next.severeKind && next.severeKind !== prev.severeKind) {
    eventTokens.push(`severe_${next.severeKind}`);
    reasons.push(`Severe weather forecast: ${next.severeKind.replace('_', ' ')}`);
  }

  // 2. Meaningful condition shift (e.g., sunny/dry -> significant rain or snow)
  if (!hasPrev) {
    if (next.isRainy && !next.severeKind) {
      eventTokens.push('initial_rain');
      reasons.push('Significant rain is forecast');
    } else if (next.bucket === 'snow' && !next.severeKind) {
      eventTokens.push('initial_snow');
      reasons.push('Snow is forecast');
    }
  } else {
    const rainTurnedOn = !prev.isRainy && next.isRainy;
    const rainJumped =
      prev.precipProb !== null &&
      next.precipProb !== null &&
      next.precipProb >= RAIN_PROB_THRESHOLD &&
      next.precipProb - prev.precipProb >= RAIN_PROB_JUMP_THRESHOLD;

    if (rainTurnedOn) {
      eventTokens.push('clear_to_rain');
      reasons.push('Dry conditions shifted to significant rain');
    } else if (rainJumped) {
      eventTokens.push('rain_escalated');
      reasons.push('Rain probability increased significantly');
    }

    if (prev.bucket !== 'snow' && next.bucket === 'snow') {
      eventTokens.push('to_snow');
      reasons.push('Snow is now forecast');
    }

    // 3. Significant temperature drop or rise (>= 5°C)
    if (
      prev.tempMinC !== null &&
      next.tempMinC !== null &&
      prev.tempMinC - next.tempMinC >= TEMP_CHANGE_THRESHOLD_C
    ) {
      // Bucket to nearest 5°C step so minor refresh jitter keeps the same event ID
      const dropBand = Math.floor((prev.tempMinC - next.tempMinC) / 5) * 5;
      eventTokens.push(`temp_drop_${dropBand}c`);
      reasons.push(`Low temperature dropped by ${Math.round(prev.tempMinC - next.tempMinC)}°C`);
    }

    if (
      prev.tempMaxC !== null &&
      next.tempMaxC !== null &&
      next.tempMaxC - prev.tempMaxC >= TEMP_CHANGE_THRESHOLD_C
    ) {
      const riseBand = Math.floor((next.tempMaxC - prev.tempMaxC) / 5) * 5;
      eventTokens.push(`temp_rise_${riseBand}c`);
      reasons.push(`High temperature rose by ${Math.round(next.tempMaxC - prev.tempMaxC)}°C`);
    }
  }

  if (eventTokens.length === 0) {
    return null;
  }

  const uniqueTokens = [...new Set(eventTokens)].sort();
  return {
    weatherEventId: uniqueTokens.join('__'),
    eventTypes: uniqueTokens,
    isSevere: Boolean(next.severeKind && next.severeKind !== prev.severeKind),
    reasons,
    previousSummary: prev,
    nextSummary: next,
  };
}

// ---------------------------------------------------------------------------
// 4. Category Cooldown & Dispatch Decision Engine
// ---------------------------------------------------------------------------

export function getCategoryCooldownMs(preferences, category) {
  const resolved = resolveNotificationPreferences(preferences);
  const table =
    CATEGORY_COOLDOWN_MS_BY_FREQUENCY[resolved.frequency] ||
    CATEGORY_COOLDOWN_MS_BY_FREQUENCY[NOTIFICATION_FREQUENCIES.BALANCED];
  return typeof table[category] === 'number' ? table[category] : 12 * HOUR_MS;
}

/**
 * Evaluates whether a logical notification may be scheduled/delivered,
 * enforcing:
 * 1. Master toggle & independent category toggle
 * 2. Optional OS permission requirement (never assumed granted)
 * 3. Deduplication by stable `dedupeKey`
 * 4. Category-based cooldown (with optional bypass for distinct severe events)
 * 5. Quiet-hours deferral (22:00–08:00 -> next 08:00 local time) & past-time rejection
 */
export function evaluateNotificationDispatch({
  preferences,
  history,
  category,
  dedupeKey,
  intendedAt,
  now,
  requireOsPermission = false,
  osPermissionGranted = false,
  bypassCooldown = false,
}) {
  if (!NOTIFICATION_CATEGORY_IDS.includes(category)) {
    return { allowed: false, reason: 'invalid_category', scheduledAt: null };
  }

  const resolvedPrefs = resolveNotificationPreferences(preferences);
  if (!resolvedPrefs.enabled) {
    return { allowed: false, reason: 'master_disabled', scheduledAt: null };
  }
  if (!resolvedPrefs.categories[category]) {
    return { allowed: false, reason: 'category_disabled', scheduledAt: null };
  }
  if (
    !isCategoryEffectivelyEnabled(resolvedPrefs, category, {
      requireOsPermission,
      osPermissionGranted,
    })
  ) {
    return {
      allowed: false,
      reason: 'os_permission_not_granted',
      scheduledAt: null,
    };
  }

  const referenceNow = toValidDate(now);
  if (!referenceNow) {
    return { allowed: false, reason: 'invalid_now', scheduledAt: null };
  }

  const resolvedHistory = resolveNotificationHistory(history);
  if (dedupeKey && hasActiveNotificationDedupeKey(resolvedHistory, dedupeKey)) {
    return { allowed: false, reason: 'duplicate_suppressed', scheduledAt: null };
  }

  if (!bypassCooldown) {
    const lastActivityMs = getLatestCategoryActivityMs(resolvedHistory, category);
    const cooldownMs = getCategoryCooldownMs(resolvedPrefs, category);
    if (
      lastActivityMs !== null &&
      referenceNow.getTime() - lastActivityMs < cooldownMs
    ) {
      return {
        allowed: false,
        reason: 'cooldown_active',
        scheduledAt: null,
        cooldownRemainingMs: cooldownMs - (referenceNow.getTime() - lastActivityMs),
      };
    }
  }

  const schedule = computeScheduledDeliveryTime(intendedAt, {
    now: referenceNow,
    quietHours: resolvedPrefs.quietHours,
  });

  if (!schedule.ok) {
    return {
      allowed: false,
      reason: schedule.reason,
      scheduledAt: null,
      scheduledAtIso: null,
      deferredForQuietHours: false,
    };
  }

  return {
    allowed: true,
    reason: schedule.reason,
    scheduledAt: schedule.scheduledAt,
    scheduledAtIso: schedule.scheduledAtIso,
    deferredForQuietHours: schedule.deferredForQuietHours,
  };
}

// ---------------------------------------------------------------------------
// 5. Future Weather-to-Outfit Integration Contract (Stage 2 Ready)
// ---------------------------------------------------------------------------

/**
 * Builds a structured, provider-agnostic Weather-to-Outfit alert payload.
 * CRITICAL PRODUCT RULE: `requiresExplicitConfirmation` is always `true` and
 * `autoApplyAllowed` is always `false`. A weather alert must NEVER modify an
 * Outfit Planner entry automatically without explicit user confirmation.
 */
export function createWeatherOutfitAlertPayload({
  destinationId,
  destinationName,
  dateKey,
  previousWeather = null,
  nextWeather = null,
  affectedPlanEntryId = null,
  affectedOutfitId = null,
  suggestedAlternativeOutfitId = null,
  weatherEventId,
}) {
  if (
    typeof destinationId !== 'string' ||
    !destinationId.trim() ||
    typeof dateKey !== 'string' ||
    !dateKey.trim() ||
    typeof weatherEventId !== 'string' ||
    !weatherEventId.trim()
  ) {
    return null;
  }

  return {
    category: NOTIFICATION_CATEGORIES.WEATHER_ALERTS,
    destinationId: destinationId.trim(),
    destinationName:
      typeof destinationName === 'string' && destinationName.trim()
        ? destinationName.trim()
        : destinationId.trim(),
    dateKey: dateKey.trim(),
    previousWeather,
    nextWeather,
    affectedPlanEntryId:
      typeof affectedPlanEntryId === 'string' && affectedPlanEntryId.trim()
        ? affectedPlanEntryId.trim()
        : null,
    affectedOutfitId:
      typeof affectedOutfitId === 'string' && affectedOutfitId.trim()
        ? affectedOutfitId.trim()
        : null,
    suggestedAlternativeOutfitId:
      typeof suggestedAlternativeOutfitId === 'string' &&
      suggestedAlternativeOutfitId.trim()
        ? suggestedAlternativeOutfitId.trim()
        : null,
    weatherEventId: weatherEventId.trim(),
    dedupeKey: buildWeatherAlertDedupeKey({
      destinationId,
      dateKey,
      weatherEventId,
    }),
    requiresExplicitConfirmation: true,
    autoApplyAllowed: false,
    userDecision: WEATHER_OUTFIT_DECISIONS.PENDING,
  };
}

/**
 * Records an explicit user decision ('apply_alternative' or 'keep_original')
 * on a Weather-to-Outfit alert payload without mutating the original object.
 */
export function recordWeatherOutfitDecision(payload, decision) {
  if (!payload || typeof payload !== 'object') {
    return null;
  }
  if (
    decision !== WEATHER_OUTFIT_DECISIONS.APPLY_ALTERNATIVE &&
    decision !== WEATHER_OUTFIT_DECISIONS.KEEP_ORIGINAL
  ) {
    return null;
  }
  return {
    ...payload,
    requiresExplicitConfirmation: true,
    autoApplyAllowed: false,
    userDecision: decision,
  };
}
