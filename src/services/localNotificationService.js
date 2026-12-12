// Thin Expo local-notification adapter for StyleStudio (Stage 4).
// Uses expo-notifications for local device scheduling ONLY — no remote push,
// no backend, and never requests permission automatically on app launch.

import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import {
  buildWeatherAlertLocalNotification,
  diffScheduledLocalNotifications,
} from '../utils/localNotificationPlanner';
import {
  NOTIFICATION_PROVIDERS,
  NOTIFICATION_RECORD_STATUSES,
  recordNotificationEntry,
  resolveNotificationHistory,
} from '../utils/notificationHistoryModel';

let handlerConfigured = false;
let foregroundAllowed = true;

/**
 * Configures foreground notification behavior once.
 * Keeps alerts non-intrusive (no unexpected sound or badge spam).
 */
export function configureLocalNotificationHandler() {
  if (handlerConfigured) {
    return;
  }
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: foregroundAllowed,
        shouldShowList: foregroundAllowed,
        shouldPlaySound: false,
        shouldSetBadge: false,
      }),
    });
    handlerConfigured = true;
  } catch {
    // Gracefully ignore in unsupported environments.
  }
}

export function setForegroundNotificationsAllowed(allowed) {
  foregroundAllowed = Boolean(allowed);
}

function normalizePermissionResponse(raw) {
  if (!raw || typeof raw !== 'object') {
    return { status: 'unavailable', granted: false, canAskAgain: false };
  }
  const granted = Boolean(raw.granted) || raw.status === 'granted';
  const status = granted
    ? 'granted'
    : raw.status === 'denied'
      ? 'denied'
      : 'undetermined';
  return {
    status,
    granted,
    canAskAgain: raw.canAskAgain !== false,
  };
}

/**
 * Reads current OS notification permission status WITHOUT prompting the user.
 */
export async function getLocalNotificationPermissionStatus() {
  try {
    const res = await Notifications.getPermissionsAsync();
    return normalizePermissionResponse(res);
  } catch {
    return { status: 'unavailable', granted: false, canAskAgain: false };
  }
}

/**
 * Requests OS notification permission ONLY when triggered by explicit user action.
 */
export async function requestLocalNotificationPermission() {
  try {
    if (Platform.OS === 'android' && Notifications.setNotificationChannelAsync) {
      await Notifications.setNotificationChannelAsync('stylestudio-reminders', {
        name: 'StyleStudio Reminders',
        importance: Notifications.AndroidImportance.DEFAULT,
        sound: null,
      }).catch(() => undefined);
    }
    const res = await Notifications.requestPermissionsAsync({
      ios: {
        allowAlert: true,
        allowBadge: false,
        allowSound: false,
      },
    });
    return normalizePermissionResponse(res);
  } catch {
    return { status: 'unavailable', granted: false, canAskAgain: false };
  }
}

/**
 * Reconciles OS scheduled local notifications with `desiredItems` using the
 * persisted notificationHistory ledger to prevent duplicates across restarts.
 * Returns `{ history, changed, scheduledCount, cancelledCount }`.
 */
export async function syncLocalNotifications({
  desiredItems = [],
  history = null,
  includeCategories = null,
  nowIso = new Date().toISOString(),
}) {
  let nextHistory = resolveNotificationHistory(history, { nowIso });
  const { toCancel, toSchedule } = diffScheduledLocalNotifications(
    nextHistory,
    desiredItems,
    { includeCategories }
  );

  let changed = false;
  let cancelledCount = 0;
  let scheduledCount = 0;

  for (const record of toCancel) {
    if (record.providerNotificationId) {
      try {
        await Notifications.cancelScheduledNotificationAsync(
          record.providerNotificationId
        );
      } catch {
        // Already fired or removed by OS; still mark cancelled locally.
      }
    }
    const updated = recordNotificationEntry(
      nextHistory,
      {
        ...record,
        status: NOTIFICATION_RECORD_STATUSES.CANCELLED,
        cancelledAt: nowIso,
      },
      nowIso
    );
    if (updated) {
      nextHistory = updated;
      changed = true;
      cancelledCount += 1;
    }
  }

  for (const item of toSchedule) {
    try {
      const id = await Notifications.scheduleNotificationAsync({
        content: {
          title: item.title,
          body: item.body,
          sound: false,
          data: item.data || {},
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: item.scheduledAt,
        },
      });
      const updated = recordNotificationEntry(
        nextHistory,
        {
          category: item.category,
          dedupeKey: item.dedupeKey,
          entityKey: item.entityKey || null,
          provider: NOTIFICATION_PROVIDERS.LOCAL,
          providerNotificationId: String(id),
          status: NOTIFICATION_RECORD_STATUSES.SCHEDULED,
          scheduledFor: item.scheduledAtIso,
          weatherEventId: item.weatherEventId || null,
        },
        nowIso
      );
      if (updated) {
        nextHistory = updated;
        changed = true;
        scheduledCount += 1;
      }
    } catch {
      // Never crash app flows if OS rejects a single notification schedule.
    }
  }

  return { history: nextHistory, changed, scheduledCount, cancelledCount };
}

/**
 * Schedules a single local notification for an already-detected live weather
 * advisory while the app is active. Never fabricates weather or modifies plans.
 */
export async function scheduleWeatherAlertLocalNotification({
  alert,
  preferences,
  history = null,
  osPermissionGranted = false,
  now = new Date(),
}) {
  const decision = buildWeatherAlertLocalNotification({
    alert,
    preferences,
    history,
    osPermissionGranted,
    now,
  });
  if (!decision.allowed || !decision.item) {
    return {
      scheduled: false,
      reason: decision.reason,
      history: resolveNotificationHistory(history),
    };
  }

  const nowIso = now.toISOString();
  const item = decision.item;
  try {
    const id = await Notifications.scheduleNotificationAsync({
      content: {
        title: item.title,
        body: item.body,
        sound: false,
        data: item.data || {},
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: item.scheduledAt,
      },
    });
    const nextHistory =
      recordNotificationEntry(
        history,
        {
          category: item.category,
          dedupeKey: item.dedupeKey,
          entityKey: item.entityKey || null,
          provider: NOTIFICATION_PROVIDERS.LOCAL,
          providerNotificationId: String(id),
          status: NOTIFICATION_RECORD_STATUSES.SCHEDULED,
          scheduledFor: item.scheduledAtIso,
          weatherEventId: item.weatherEventId || null,
        },
        nowIso
      ) || resolveNotificationHistory(history, { nowIso });

    return { scheduled: true, reason: decision.reason, history: nextHistory };
  } catch {
    return {
      scheduled: false,
      reason: 'os_schedule_failed',
      history: resolveNotificationHistory(history, { nowIso }),
    };
  }
}

/**
 * Cancels every managed scheduled local notification (e.g. master toggle off).
 */
export async function cancelAllManagedLocalNotifications(
  history = null,
  nowIso = new Date().toISOString()
) {
  return syncLocalNotifications({ desiredItems: [], history, nowIso });
}
