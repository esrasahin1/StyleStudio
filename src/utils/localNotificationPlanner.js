// Pure, deterministic Local Notification Planner for StyleStudio (Stage 4).
// Zero React Native or expo-notifications imports so it is 100% Node-testable.
// Builds desired scheduled local notifications strictly from real Outfit Planner
// entries, Suitcase trips, prewritten style prompts, and already-detected live
// weather advisories. Never fabricates weather or invents garments.

import {
  NOTIFICATION_CATEGORIES,
  NOTIFICATION_FREQUENCIES,
  isCategoryEffectivelyEnabled,
  resolveNotificationPreferences,
} from './notificationPreferencesModel.js';
import {
  NOTIFICATION_PROVIDERS,
  NOTIFICATION_RECORD_STATUSES,
  hasActiveNotificationDedupeKey,
  resolveNotificationHistory,
} from './notificationHistoryModel.js';
import {
  buildOutfitPlanEntityKey,
  buildOutfitReminderDedupeKey,
  buildStyleRecommendationDedupeKey,
  buildSuitcaseTripEntityKey,
  buildTravelReminderDedupeKey,
  computeScheduledDeliveryTime,
  evaluateNotificationDispatch,
} from './notificationSchedulerCore.js';
import {
  formatLocalDateKey,
  parseLocalDateKey,
} from './outfitPlannerModel.js';

export const MAX_SCHEDULED_LOCAL_NOTIFICATIONS = 20;

const OUTFIT_REMINDER_HORIZON_DAYS = 14;
const TRAVEL_REMINDER_HORIZON_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

const CURATED_STYLE_PROMPTS = Object.freeze([
  {
    title: 'Wardrobe Styling Idea',
    body: 'Open AI Stylist to explore a fresh outfit pairing from your wardrobe.',
  },
  {
    title: 'Revisit a Favorite Piece',
    body: 'Try styling a garment you love in a new combination inside Outfit Studio.',
  },
  {
    title: 'Color Harmony Inspiration',
    body: 'Pair your core neutrals with a balanced accent tone from your palette.',
  },
]);

function makeLocalDateAt(dateKey, hour, minute) {
  const base = parseLocalDateKey(dateKey);
  if (!base) {
    return null;
  }
  return new Date(base.getFullYear(), base.getMonth(), base.getDate(), hour, minute, 0, 0);
}

function addLocalDays(date, deltaDays) {
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate() + deltaDays,
    date.getHours(),
    date.getMinutes(),
    0,
    0
  );
}

function getEarliestTripDestination(trip) {
  const dests = Array.isArray(trip?.destinations) ? trip.destinations : [];
  let earliest = null;
  for (const dest of dests) {
    const parsed = parseLocalDateKey(dest?.arrivalDate);
    if (!parsed) continue;
    if (!earliest || parsed.getTime() < earliest.date.getTime()) {
      earliest = { dest, date: parsed };
    }
  }
  return earliest;
}

function formatShortCity(name) {
  if (typeof name !== 'string' || !name.trim()) {
    return 'your trip';
  }
  return name.split(',')[0].trim() || 'your trip';
}

/**
 * Computes the complete, deterministic list of local notifications that SHOULD
 * be scheduled right now based on real app state, user preferences, quiet hours,
 * and OS permission.
 */
export function buildDesiredLocalNotifications({
  preferences,
  outfitPlanner = null,
  suitcaseState = null,
  history = null,
  osPermissionGranted = false,
  now = new Date(),
}) {
  const referenceNow = now instanceof Date && !Number.isNaN(now.getTime())
    ? now
    : new Date();
  const resolvedPrefs = resolveNotificationPreferences(preferences);

  if (!osPermissionGranted || !resolvedPrefs.enabled) {
    return [];
  }

  const desired = [];
  const seenKeys = new Set();

  const pushIfValid = (item) => {
    if (!item || !item.dedupeKey || seenKeys.has(item.dedupeKey)) {
      return;
    }
    if (desired.length >= MAX_SCHEDULED_LOCAL_NOTIFICATIONS) {
      return;
    }
    seenKeys.add(item.dedupeKey);
    desired.push(item);
  };

  // 1. Outfit Reminders (real Outfit Planner entries only)
  if (
    isCategoryEffectivelyEnabled(
      resolvedPrefs,
      NOTIFICATION_CATEGORIES.OUTFIT_REMINDERS,
      { requireOsPermission: true, osPermissionGranted }
    )
  ) {
    const entriesByDate = outfitPlanner?.entriesByDate;
    if (entriesByDate && typeof entriesByDate === 'object') {
      const dateKeys = Object.keys(entriesByDate).sort();
      const maxTime = referenceNow.getTime() + OUTFIT_REMINDER_HORIZON_DAYS * DAY_MS;

      for (const dateKey of dateKeys) {
        const entries = Array.isArray(entriesByDate[dateKey])
          ? entriesByDate[dateKey]
          : [];
        const intended = makeLocalDateAt(dateKey, 8, 30);
        if (!intended || intended.getTime() > maxTime) {
          continue;
        }
        const schedule = computeScheduledDeliveryTime(intended, {
          now: referenceNow,
          quietHours: resolvedPrefs.quietHours,
        });
        if (!schedule.ok) {
          continue;
        }
        for (const entry of entries) {
          if (!entry || !entry.entryId || !entry.outfitId) {
            continue;
          }
          const dedupeKey = buildOutfitReminderDedupeKey({
            dateKey,
            entryId: entry.entryId,
            slot: 'morning',
          });
          const label =
            typeof entry.planTitle === 'string' && entry.planTitle.trim()
              ? entry.planTitle.trim()
              : 'your planned outfit';
          pushIfValid({
            category: NOTIFICATION_CATEGORIES.OUTFIT_REMINDERS,
            dedupeKey,
            entityKey: buildOutfitPlanEntityKey(dateKey, entry.entryId),
            title: 'Today’s Outfit Reminder',
            body: `You have ${label} planned for ${dateKey}.`,
            scheduledAt: schedule.scheduledAt,
            scheduledAtIso: schedule.scheduledAtIso,
            data: {
              category: NOTIFICATION_CATEGORIES.OUTFIT_REMINDERS,
              dateKey,
              entryId: entry.entryId,
            },
          });
        }
      }
    }
  }

  // 2. Travel & Packing Reminders (real Suitcase trips with upcoming arrival dates)
  if (
    isCategoryEffectivelyEnabled(
      resolvedPrefs,
      NOTIFICATION_CATEGORIES.TRAVEL_PACKING_REMINDERS,
      { requireOsPermission: true, osPermissionGranted }
    )
  ) {
    const trips = Array.isArray(suitcaseState?.trips) ? suitcaseState.trips : [];
    const maxTime = referenceNow.getTime() + TRAVEL_REMINDER_HORIZON_DAYS * DAY_MS;
    const milestones =
      resolvedPrefs.frequency === NOTIFICATION_FREQUENCIES.MINIMAL
        ? [{ id: 't_minus_1d', daysBefore: 1, label: 'tomorrow' }]
        : [
            { id: 't_minus_3d', daysBefore: 3, label: 'in 3 days' },
            { id: 't_minus_1d', daysBefore: 1, label: 'tomorrow' },
          ];

    for (const trip of trips) {
      if (!trip || !trip.id) continue;
      const earliest = getEarliestTripDestination(trip);
      if (!earliest || earliest.date.getTime() > maxTime) continue;

      const items = Array.isArray(trip.items) ? trip.items : [];
      const unpackedCount = items.filter((i) => i && !i.isPacked).length;
      // Skip fully packed trips (when items exist and all are marked packed).
      if (items.length > 0 && unpackedCount === 0) {
        continue;
      }

      const city = formatShortCity(earliest.dest?.destinationName);
      const arrivalKey = earliest.dest?.arrivalDate;

      for (const m of milestones) {
        const targetDate = addLocalDays(
          new Date(
            earliest.date.getFullYear(),
            earliest.date.getMonth(),
            earliest.date.getDate(),
            9,
            0,
            0,
            0
          ),
          -m.daysBefore
        );
        const schedule = computeScheduledDeliveryTime(targetDate, {
          now: referenceNow,
          quietHours: resolvedPrefs.quietHours,
        });
        if (!schedule.ok) {
          continue;
        }
        const body =
          unpackedCount > 0
            ? `Your trip to ${city} begins ${m.label}. You still have ${unpackedCount} ${unpackedCount === 1 ? 'item' : 'items'} left to pack.`
            : `Your trip to ${city} begins ${m.label}. Open My Suitcase to prepare your packing list.`;

        pushIfValid({
          category: NOTIFICATION_CATEGORIES.TRAVEL_PACKING_REMINDERS,
          dedupeKey: buildTravelReminderDedupeKey({
            tripId: trip.id,
            milestone: m.id,
          }),
          entityKey: buildSuitcaseTripEntityKey(trip.id),
          title: `Packing Reminder · ${city}`,
          body,
          scheduledAt: schedule.scheduledAt,
          scheduledAtIso: schedule.scheduledAtIso,
          data: {
            category: NOTIFICATION_CATEGORIES.TRAVEL_PACKING_REMINDERS,
            tripId: trip.id,
            arrivalDate: arrivalKey,
          },
        });
      }
    }
  }

  // 3. Style Recommendations (prewritten local editorial prompt — no background AI claimed)
  if (
    isCategoryEffectivelyEnabled(
      resolvedPrefs,
      NOTIFICATION_CATEGORIES.STYLE_RECOMMENDATIONS,
      { requireOsPermission: true, osPermissionGranted }
    )
  ) {
    const offsetDays =
      resolvedPrefs.frequency === NOTIFICATION_FREQUENCIES.MINIMAL
        ? 7
        : resolvedPrefs.frequency === NOTIFICATION_FREQUENCIES.FREQUENT
          ? 1
          : 3;
    const baseTarget = addLocalDays(
      new Date(
        referenceNow.getFullYear(),
        referenceNow.getMonth(),
        referenceNow.getDate(),
        11,
        0,
        0,
        0
      ),
      offsetDays
    );
    const schedule = computeScheduledDeliveryTime(baseTarget, {
      now: referenceNow,
      quietHours: resolvedPrefs.quietHours,
    });
    if (schedule.ok) {
      const periodKey = formatLocalDateKey(schedule.scheduledAt);
      const dedupeKey = buildStyleRecommendationDedupeKey({ periodKey });
      if (!hasActiveNotificationDedupeKey(history, dedupeKey)) {
        const promptIndex = schedule.scheduledAt.getDate() % CURATED_STYLE_PROMPTS.length;
        const prompt = CURATED_STYLE_PROMPTS[promptIndex];
        pushIfValid({
          category: NOTIFICATION_CATEGORIES.STYLE_RECOMMENDATIONS,
          dedupeKey,
          entityKey: `style_rec:${periodKey}`,
          title: prompt.title,
          body: prompt.body,
          scheduledAt: schedule.scheduledAt,
          scheduledAtIso: schedule.scheduledAtIso,
          data: {
            category: NOTIFICATION_CATEGORIES.STYLE_RECOMMENDATIONS,
            periodKey,
          },
        });
      }
    }
  }

  return desired;
}

/**
 * Evaluates a single live Weather Outfit Advisory (detected while the app is
 * active) into a local notification request, respecting master toggle,
 * category toggle, OS permission, deduplication, cooldown, and quiet hours.
 */
export function buildWeatherAlertLocalNotification({
  alert,
  preferences,
  history = null,
  osPermissionGranted = false,
  now = new Date(),
}) {
  if (!alert || !alert.dedupeKey || !alert.isForecastLive) {
    return { allowed: false, reason: 'invalid_alert', item: null };
  }

  // Trigger a few seconds after detection (or deferred to 08:00 if in quiet hours).
  const refNow = now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date();
  const intendedAt = new Date(refNow.getTime() + 5000);

  const decision = evaluateNotificationDispatch({
    preferences,
    history,
    category: NOTIFICATION_CATEGORIES.WEATHER_ALERTS,
    dedupeKey: alert.dedupeKey,
    intendedAt,
    now: refNow,
    requireOsPermission: true,
    osPermissionGranted,
  });

  if (!decision.allowed) {
    return { allowed: false, reason: decision.reason, item: null };
  }

  const city = formatShortCity(alert.destinationName);
  const body = alert.alternative?.available
    ? `${alert.changeSummary} Open Outfit Planner to review an alternative look.`
    : `${alert.changeSummary} Open Outfit Planner to review your plan.`;

  return {
    allowed: true,
    reason: decision.reason,
    item: {
      category: NOTIFICATION_CATEGORIES.WEATHER_ALERTS,
      dedupeKey: alert.dedupeKey,
      entityKey: alert.entityKey || null,
      weatherEventId: alert.weatherEventId || null,
      title: `Weather Update · ${city}`,
      body,
      scheduledAt: decision.scheduledAt,
      scheduledAtIso: decision.scheduledAtIso,
      deferredForQuietHours: decision.deferredForQuietHours,
      data: {
        category: NOTIFICATION_CATEGORIES.WEATHER_ALERTS,
        dateKey: alert.dateKey,
        destinationId: alert.destinationId,
        weatherEventId: alert.weatherEventId,
      },
    },
  };
}

/**
 * Diffs currently tracked local scheduled notifications in history against the
 * newly computed `desiredItems`.
 * - Items already scheduled with matching `dedupeKey` and `scheduledFor` are kept
 *   as-is (no churn or duplicate OS schedules across restarts).
 * - Stale/removed/disabled/rescheduled items are returned in `toCancel`.
 * - New/rescheduled items are returned in `toSchedule`.
 */
export function diffScheduledLocalNotifications(
  history,
  desiredItems = [],
  { includeCategories = null } = {}
) {
  const resolved = resolveNotificationHistory(history);
  const allowedSet = Array.isArray(includeCategories)
    ? new Set(includeCategories)
    : null;
  const existingLocalScheduled = resolved.records.filter(
    (r) =>
      r.provider === NOTIFICATION_PROVIDERS.LOCAL &&
      r.status === NOTIFICATION_RECORD_STATUSES.SCHEDULED &&
      (!allowedSet || allowedSet.has(r.category))
  );

  const desiredByKey = new Map(
    (Array.isArray(desiredItems) ? desiredItems : []).map((d) => [d.dedupeKey, d])
  );
  const existingByKey = new Map(
    existingLocalScheduled.map((r) => [r.dedupeKey, r])
  );

  const toCancel = [];
  const toKeep = [];
  const toSchedule = [];

  for (const record of existingLocalScheduled) {
    const wanted = desiredByKey.get(record.dedupeKey);
    const sameTime =
      wanted &&
      record.scheduledFor &&
      Math.abs(Date.parse(record.scheduledFor) - Date.parse(wanted.scheduledAtIso)) <
        60 * 1000;

    if (wanted && sameTime && record.providerNotificationId) {
      toKeep.push(record);
    } else {
      toCancel.push(record);
    }
  }

  for (const item of Array.isArray(desiredItems) ? desiredItems : []) {
    const existing = existingByKey.get(item.dedupeKey);
    const alreadyKept =
      existing &&
      existing.providerNotificationId &&
      existing.scheduledFor &&
      Math.abs(Date.parse(existing.scheduledFor) - Date.parse(item.scheduledAtIso)) <
        60 * 1000;
    if (!alreadyKept) {
      toSchedule.push(item);
    }
  }

  return { toCancel, toKeep, toSchedule };
}
