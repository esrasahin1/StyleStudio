import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === '@react-native-async-storage/async-storage') {
      return {
        shortCircuit: true,
        url: 'data:text/javascript,export default { async getItem() { return null; }, async setItem() {}, async removeItem() {} };',
      };
    }

    if (
      (specifier.startsWith('./') || specifier.startsWith('../')) &&
      !path.extname(specifier) &&
      context.parentURL &&
      context.parentURL.startsWith('file:')
    ) {
      const parentDir = path.dirname(fileURLToPath(context.parentURL));
      const candidate = path.resolve(parentDir, `${specifier}.js`);
      if (fs.existsSync(candidate)) {
        return {
          shortCircuit: true,
          url: pathToFileURL(candidate).href,
        };
      }
    }

    return nextResolve(specifier, context);
  },
});

const planner = await import('../localNotificationPlanner.js');
const prefsModel = await import('../notificationPreferencesModel.js');
const historyModel = await import('../notificationHistoryModel.js');

const { NOTIFICATION_CATEGORIES, NOTIFICATION_FREQUENCIES } = prefsModel;

function localDate(year, month1, day, hour, minute = 0) {
  return new Date(year, month1 - 1, day, hour, minute, 0, 0);
}

const SAMPLE_OUTFIT_PLANNER = {
  schemaVersion: 2,
  entriesByDate: {
    '2026-12-10': [{ entryId: 'e-past', outfitId: 'o-1', planTitle: 'Past Look' }],
    '2026-12-14': [{ entryId: 'e-future', outfitId: 'o-2', planTitle: 'Gallery Walk' }],
  },
};

const SAMPLE_SUITCASE = {
  trips: [
    {
      id: 'trip-istanbul',
      destinations: [
        {
          destinationId: 'd-ist',
          destinationName: 'Istanbul, Turkey',
          arrivalDate: '2026-12-16',
          departureDate: '2026-12-19',
        },
      ],
      items: [
        { entryId: 'p1', source: 'wardrobe', garmentId: 'g-1', isPacked: false },
        { entryId: 'p2', source: 'wardrobe', garmentId: 'g-2', isPacked: true },
      ],
    },
    {
      id: 'trip-packed',
      destinations: [
        {
          destinationId: 'd-rom',
          destinationName: 'Rome, Italy',
          arrivalDate: '2026-12-17',
          departureDate: '2026-12-18',
        },
      ],
      items: [{ entryId: 'p3', source: 'wardrobe', garmentId: 'g-3', isPacked: true }],
    },
    {
      id: 'trip-past',
      destinations: [
        {
          destinationId: 'd-old',
          destinationName: 'Paris, France',
          arrivalDate: '2026-12-01',
          departureDate: '2026-12-03',
        },
      ],
      items: [{ entryId: 'p4', source: 'wardrobe', garmentId: 'g-4', isPacked: false }],
    },
  ],
};

test('1. Permission gating blocks all scheduling when OS permission is not granted', () => {
  const prefs = prefsModel.createDefaultNotificationPreferences('2026-12-12T10:00:00.000Z');
  const items = planner.buildDesiredLocalNotifications({
    preferences: prefs,
    outfitPlanner: SAMPLE_OUTFIT_PLANNER,
    suitcaseState: SAMPLE_SUITCASE,
    osPermissionGranted: false,
    now: localDate(2026, 12, 12, 10, 0),
  });
  assert.deepEqual(items, []);
});

test('2. Master toggle and independent category toggles gate desired notifications accurately', () => {
  const now = localDate(2026, 12, 12, 10, 0);
  const basePrefs = prefsModel.createDefaultNotificationPreferences(now.toISOString());

  // Master off -> zero scheduled
  const masterOff = prefsModel.setMasterNotificationsEnabled(basePrefs, false);
  assert.deepEqual(
    planner.buildDesiredLocalNotifications({
      preferences: masterOff,
      outfitPlanner: SAMPLE_OUTFIT_PLANNER,
      suitcaseState: SAMPLE_SUITCASE,
      osPermissionGranted: true,
      now,
    }),
    []
  );

  // Disable only Outfit Reminders -> Travel & Style still scheduled
  const noOutfits = prefsModel.setNotificationCategoryEnabled(
    basePrefs,
    NOTIFICATION_CATEGORIES.OUTFIT_REMINDERS,
    false
  );
  const items = planner.buildDesiredLocalNotifications({
    preferences: noOutfits,
    outfitPlanner: SAMPLE_OUTFIT_PLANNER,
    suitcaseState: SAMPLE_SUITCASE,
    osPermissionGranted: true,
    now,
  });
  assert.equal(items.some((i) => i.category === NOTIFICATION_CATEGORIES.OUTFIT_REMINDERS), false);
  assert.equal(items.some((i) => i.category === NOTIFICATION_CATEGORIES.TRAVEL_PACKING_REMINDERS), true);
  assert.equal(items.some((i) => i.category === NOTIFICATION_CATEGORIES.STYLE_RECOMMENDATIONS), true);
});

test('3. Past/outdated planner entries, past trips, and fully packed trips are skipped', () => {
  const now = localDate(2026, 12, 12, 10, 0);
  const prefs = prefsModel.createDefaultNotificationPreferences(now.toISOString());
  const items = planner.buildDesiredLocalNotifications({
    preferences: prefs,
    outfitPlanner: SAMPLE_OUTFIT_PLANNER,
    suitcaseState: SAMPLE_SUITCASE,
    osPermissionGranted: true,
    now,
  });

  // Past planner entry skipped; future included
  assert.equal(items.some((i) => i.dedupeKey.includes('e-past')), false);
  assert.equal(items.some((i) => i.dedupeKey.includes('e-future')), true);

  // Past trip and fully packed trip skipped; unpacked Istanbul trip included
  assert.equal(items.some((i) => i.dedupeKey.includes('trip-past')), false);
  assert.equal(items.some((i) => i.dedupeKey.includes('trip-packed')), false);
  assert.equal(items.some((i) => i.dedupeKey.includes('trip-istanbul')), true);
});

test('4. Quiet hours defer weather alerts and outfit reminders outside quiet window', () => {
  const quietNow = localDate(2026, 12, 12, 23, 15);
  const prefs = prefsModel.createDefaultNotificationPreferences(quietNow.toISOString());

  const weatherRes = planner.buildWeatherAlertLocalNotification({
    alert: {
      dedupeKey: 'weather_alert:d-ist:2026-12-16:clear_to_rain__e-future',
      entityKey: 'outfit_plan:2026-12-16:e-future',
      destinationId: 'd-ist',
      destinationName: 'Istanbul, Turkey',
      dateKey: '2026-12-16',
      weatherEventId: 'clear_to_rain__e-future',
      isForecastLive: true,
      changeSummary: 'Dry conditions shifted to significant rain.',
      alternative: { available: true },
    },
    preferences: prefs,
    history: null,
    osPermissionGranted: true,
    now: quietNow,
  });

  assert.equal(weatherRes.allowed, true);
  assert.equal(weatherRes.item.deferredForQuietHours, true);
  assert.equal(weatherRes.item.scheduledAt.getDate(), 13);
  assert.equal(weatherRes.item.scheduledAt.getHours(), 8);
  assert.equal(weatherRes.item.scheduledAt.getMinutes(), 0);

  // Custom quiet hours ending at 09:30 defers the 08:30 outfit reminder to 09:30
  const customPrefs = prefsModel.updateNotificationPreferences(prefs, {
    quietHours: { enabled: true, startHour: 22, startMinute: 0, endHour: 9, endMinute: 30 },
  });
  const outfitItems = planner.buildDesiredLocalNotifications({
    preferences: customPrefs,
    outfitPlanner: SAMPLE_OUTFIT_PLANNER,
    suitcaseState: null,
    osPermissionGranted: true,
    now: localDate(2026, 12, 12, 10, 0),
  });
  const outfitReminder = outfitItems.find(
    (i) => i.category === NOTIFICATION_CATEGORIES.OUTFIT_REMINDERS
  );
  assert.ok(outfitReminder);
  assert.equal(outfitReminder.scheduledAt.getHours(), 9);
  assert.equal(outfitReminder.scheduledAt.getMinutes(), 30);
});

test('5. Diffing prevents duplicates across restarts, cancels deleted entries, and preserves active weather alerts', () => {
  const now = localDate(2026, 12, 12, 10, 0);
  const prefs = prefsModel.createDefaultNotificationPreferences(now.toISOString());
  const desired = planner.buildDesiredLocalNotifications({
    preferences: prefs,
    outfitPlanner: SAMPLE_OUTFIT_PLANNER,
    suitcaseState: SAMPLE_SUITCASE,
    osPermissionGranted: true,
    now,
  });
  const outfitItem = desired.find(
    (i) => i.category === NOTIFICATION_CATEGORIES.OUTFIT_REMINDERS
  );
  assert.ok(outfitItem);

  let history = historyModel.createEmptyNotificationHistory(now.toISOString());
  history = historyModel.recordNotificationEntry(
    history,
    {
      category: outfitItem.category,
      dedupeKey: outfitItem.dedupeKey,
      entityKey: outfitItem.entityKey,
      provider: historyModel.NOTIFICATION_PROVIDERS.LOCAL,
      providerNotificationId: 'os-id-outfit',
      status: historyModel.NOTIFICATION_RECORD_STATUSES.SCHEDULED,
      scheduledFor: outfitItem.scheduledAtIso,
    },
    now.toISOString()
  );
  history = historyModel.recordNotificationEntry(
    history,
    {
      category: NOTIFICATION_CATEGORIES.WEATHER_ALERTS,
      dedupeKey: 'weather_alert:d-ist:2026-12-16:rain',
      provider: historyModel.NOTIFICATION_PROVIDERS.LOCAL,
      providerNotificationId: 'os-id-weather',
      status: historyModel.NOTIFICATION_RECORD_STATUSES.SCHEDULED,
      scheduledFor: localDate(2026, 12, 12, 12, 0).toISOString(),
    },
    now.toISOString()
  );

  // Syncing with includeCategories excluding weather_alerts keeps BOTH existing outfit and active weather alert
  const diffKeep = planner.diffScheduledLocalNotifications(history, desired, {
    includeCategories: [
      NOTIFICATION_CATEGORIES.OUTFIT_REMINDERS,
      NOTIFICATION_CATEGORIES.TRAVEL_PACKING_REMINDERS,
      NOTIFICATION_CATEGORIES.STYLE_RECOMMENDATIONS,
    ],
  });
  assert.equal(diffKeep.toKeep.some((r) => r.providerNotificationId === 'os-id-outfit'), true);
  assert.equal(diffKeep.toCancel.length, 0);
  assert.equal(diffKeep.toSchedule.some((i) => i.dedupeKey === outfitItem.dedupeKey), false);

  // Deleting the planner entry marks os-id-outfit for cancellation
  const afterDeleteDesired = planner.buildDesiredLocalNotifications({
    preferences: prefs,
    outfitPlanner: { schemaVersion: 2, entriesByDate: {} },
    suitcaseState: SAMPLE_SUITCASE,
    osPermissionGranted: true,
    now,
  });
  const diffDelete = planner.diffScheduledLocalNotifications(history, afterDeleteDesired, {
    includeCategories: [
      NOTIFICATION_CATEGORIES.OUTFIT_REMINDERS,
      NOTIFICATION_CATEGORIES.TRAVEL_PACKING_REMINDERS,
      NOTIFICATION_CATEGORIES.STYLE_RECOMMENDATIONS,
    ],
  });
  assert.equal(diffDelete.toCancel.some((r) => r.providerNotificationId === 'os-id-outfit'), true);
  assert.equal(diffDelete.toCancel.some((r) => r.providerNotificationId === 'os-id-weather'), false);
});

test('6. Non-live weather advisories are rejected and duplicate weather alerts are suppressed', () => {
  const now = localDate(2026, 12, 12, 10, 0);
  const prefs = prefsModel.createDefaultNotificationPreferences(now.toISOString());

  const nonLive = planner.buildWeatherAlertLocalNotification({
    alert: {
      dedupeKey: 'weather_alert:d-ist:2026-12-29:seasonal',
      isForecastLive: false,
      changeSummary: 'Seasonal estimate',
    },
    preferences: prefs,
    osPermissionGranted: true,
    now,
  });
  assert.equal(nonLive.allowed, false);
  assert.equal(nonLive.reason, 'invalid_alert');

  const liveAlert = {
    dedupeKey: 'weather_alert:d-ist:2026-12-16:clear_to_rain',
    destinationId: 'd-ist',
    destinationName: 'Istanbul',
    dateKey: '2026-12-16',
    isForecastLive: true,
    changeSummary: 'Rain is now forecast.',
    alternative: { available: false },
  };
  let history = historyModel.createEmptyNotificationHistory(now.toISOString());
  history = historyModel.recordNotificationEntry(
    history,
    {
      category: NOTIFICATION_CATEGORIES.WEATHER_ALERTS,
      dedupeKey: liveAlert.dedupeKey,
      provider: historyModel.NOTIFICATION_PROVIDERS.LOCAL,
      providerNotificationId: 'os-w-1',
      status: historyModel.NOTIFICATION_RECORD_STATUSES.SCHEDULED,
      scheduledFor: now.toISOString(),
    },
    now.toISOString()
  );
  const dup = planner.buildWeatherAlertLocalNotification({
    alert: liveAlert,
    preferences: prefs,
    history,
    osPermissionGranted: true,
    now,
  });
  assert.equal(dup.allowed, false);
  assert.equal(dup.reason, 'duplicate_suppressed');

  // Minimal frequency uses fewer travel reminders (only T-1d) and 7-day style spacing
  const minimalPrefs = prefsModel.updateNotificationPreferences(prefs, {
    frequency: NOTIFICATION_FREQUENCIES.MINIMAL,
  });
  const minimalItems = planner.buildDesiredLocalNotifications({
    preferences: minimalPrefs,
    outfitPlanner: null,
    suitcaseState: SAMPLE_SUITCASE,
    osPermissionGranted: true,
    now,
  });
  const travelItems = minimalItems.filter(
    (i) => i.category === NOTIFICATION_CATEGORIES.TRAVEL_PACKING_REMINDERS
  );
  assert.equal(travelItems.length, 1);
  assert.equal(travelItems[0].dedupeKey.includes('t_minus_1d'), true);
});
