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

const prefsModel = await import('../notificationPreferencesModel.js');
const historyModel = await import('../notificationHistoryModel.js');
const scheduler = await import('../notificationSchedulerCore.js');
const storage = await import('../localStorage.js');

const { NOTIFICATION_CATEGORIES, NOTIFICATION_FREQUENCIES } = prefsModel;

function createMemoryStorage(initial = {}, { failWrites = false } = {}) {
  const map = new Map(Object.entries(initial));
  return {
    _map: map,
    async getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    async setItem(key, value) {
      if (failWrites) {
        throw new Error('Simulated storage write failure');
      }
      map.set(key, value);
    },
    async removeItem(key) {
      map.delete(key);
    },
  };
}

function localDate(year, month1Based, day, hour, minute, second = 0) {
  return new Date(year, month1Based - 1, day, hour, minute, second, 0);
}

test('1. Default notification preferences use balanced frequency, 22:00-08:00 quiet hours, and never imply OS permission', () => {
  const fixedNow = '2026-12-11T10:00:00.000Z';
  const prefs = prefsModel.createDefaultNotificationPreferences(fixedNow);

  assert.equal(
    prefs.schemaVersion,
    prefsModel.NOTIFICATION_PREFERENCES_SCHEMA_VERSION
  );
  assert.equal(prefs.enabled, true);
  assert.equal(prefs.frequency, NOTIFICATION_FREQUENCIES.BALANCED);
  assert.deepEqual(prefs.quietHours, {
    enabled: true,
    startHour: 22,
    startMinute: 0,
    endHour: 8,
    endMinute: 0,
  });
  assert.equal(prefs.timezoneMode, 'local');
  assert.equal(prefs.updatedAt, fixedNow);
  assert.equal(prefs.syncStatus, 'local_only');
  assert.deepEqual(prefs.categories, {
    weather_alerts: true,
    outfit_reminders: true,
    style_recommendations: true,
    travel_packing_reminders: true,
  });

  // Never implies OS permission is already granted
  assert.equal(
    prefsModel.isCategoryEffectivelyEnabled(
      prefs,
      NOTIFICATION_CATEGORIES.WEATHER_ALERTS,
      { requireOsPermission: true, osPermissionGranted: false }
    ),
    false
  );
  assert.equal(
    prefsModel.isCategoryEffectivelyEnabled(
      prefs,
      NOTIFICATION_CATEGORIES.WEATHER_ALERTS,
      { requireOsPermission: true, osPermissionGranted: true }
    ),
    true
  );
});

test('2. Independent category toggles and non-destructive master toggle preserve prior category choices', () => {
  const t0 = '2026-12-11T10:00:00.000Z';
  let prefs = prefsModel.createDefaultNotificationPreferences(t0);

  // Disable two categories independently
  prefs = prefsModel.setNotificationCategoryEnabled(
    prefs,
    NOTIFICATION_CATEGORIES.STYLE_RECOMMENDATIONS,
    false,
    '2026-12-11T10:01:00.000Z'
  );
  prefs = prefsModel.setNotificationCategoryEnabled(
    prefs,
    NOTIFICATION_CATEGORIES.OUTFIT_REMINDERS,
    false,
    '2026-12-11T10:02:00.000Z'
  );

  assert.equal(prefs.categories.weather_alerts, true);
  assert.equal(prefs.categories.travel_packing_reminders, true);
  assert.equal(prefs.categories.style_recommendations, false);
  assert.equal(prefs.categories.outfit_reminders, false);

  // Disable master -> all categories effectively disabled, but saved flags preserved
  prefs = prefsModel.setMasterNotificationsEnabled(
    prefs,
    false,
    '2026-12-11T10:03:00.000Z'
  );
  assert.equal(prefs.enabled, false);
  assert.equal(prefs.categories.weather_alerts, true);
  assert.equal(prefs.categories.travel_packing_reminders, true);
  assert.equal(
    prefsModel.isCategoryEffectivelyEnabled(
      prefs,
      NOTIFICATION_CATEGORIES.WEATHER_ALERTS
    ),
    false
  );
  assert.equal(
    prefsModel.isCategoryEffectivelyEnabled(
      prefs,
      NOTIFICATION_CATEGORIES.TRAVEL_PACKING_REMINDERS
    ),
    false
  );

  // Re-enable master -> exact prior category choices are restored
  prefs = prefsModel.setMasterNotificationsEnabled(
    prefs,
    true,
    '2026-12-11T10:04:00.000Z'
  );
  assert.equal(prefs.enabled, true);
  assert.equal(
    prefsModel.isCategoryEffectivelyEnabled(
      prefs,
      NOTIFICATION_CATEGORIES.WEATHER_ALERTS
    ),
    true
  );
  assert.equal(
    prefsModel.isCategoryEffectivelyEnabled(
      prefs,
      NOTIFICATION_CATEGORIES.TRAVEL_PACKING_REMINDERS
    ),
    true
  );
  assert.equal(
    prefsModel.isCategoryEffectivelyEnabled(
      prefs,
      NOTIFICATION_CATEGORIES.STYLE_RECOMMENDATIONS
    ),
    false
  );
  assert.equal(
    prefsModel.isCategoryEffectivelyEnabled(
      prefs,
      NOTIFICATION_CATEGORIES.OUTFIT_REMINDERS
    ),
    false
  );

  // Reject invalid category IDs or non-boolean flags
  assert.equal(
    prefsModel.setNotificationCategoryEnabled(prefs, 'unknown_cat', false),
    null
  );
  assert.equal(prefsModel.setMasterNotificationsEnabled(prefs, 'yes'), null);
});

test('3. Preferences persistence round-trip and safe recovery from missing or corrupt storage', async () => {
  const mem = createMemoryStorage({
    [storage.STORAGE_KEYS.WARDROBE_ITEMS]: JSON.stringify([{ id: 'w-1' }]),
  });

  // Missing storage -> falls back to defaults
  const initialLoaded = await storage.loadNotificationPreferences(mem);
  assert.equal(initialLoaded.enabled, true);
  assert.equal(initialLoaded.frequency, NOTIFICATION_FREQUENCIES.BALANCED);
  assert.equal(initialLoaded.quietHours.startHour, 22);
  assert.equal(initialLoaded.quietHours.endHour, 8);

  // Save customized preferences and reload
  const custom = prefsModel.setNotificationCategoryEnabled(
    prefsModel.createDefaultNotificationPreferences('2026-12-11T12:00:00.000Z'),
    NOTIFICATION_CATEGORIES.STYLE_RECOMMENDATIONS,
    false,
    '2026-12-11T12:05:00.000Z'
  );
  const saved = await storage.saveNotificationPreferences(custom, mem);
  assert.equal(saved, true);

  const reloaded = await storage.loadNotificationPreferences(mem);
  assert.equal(reloaded.categories.style_recommendations, false);
  assert.equal(reloaded.categories.weather_alerts, true);
  assert.equal(reloaded.frequency, NOTIFICATION_FREQUENCIES.BALANCED);

  // Existing storage keys remain untouched
  assert.equal(
    await mem.getItem(storage.STORAGE_KEYS.WARDROBE_ITEMS),
    JSON.stringify([{ id: 'w-1' }])
  );

  // Corrupt JSON / non-object / unexpected fields recover safely
  const corruptMem = createMemoryStorage({
    [storage.STORAGE_KEYS.NOTIFICATION_PREFERENCES]: '{not-valid-json',
  });
  const recoveredCorrupt = await storage.loadNotificationPreferences(corruptMem);
  assert.equal(recoveredCorrupt.enabled, true);
  assert.equal(recoveredCorrupt.quietHours.startHour, 22);

  // Unknown fields (like accidental API keys/tokens) are stripped on sanitize
  const sanitized = storage.sanitizeNotificationPreferences({
    enabled: true,
    frequency: 'invalid-freq',
    quietHours: { startHour: 99, endHour: -1 },
    secretApiKey: 'should-not-persist',
    pushToken: 'ExponentPushToken[secret]',
  });
  assert.ok(sanitized);
  assert.equal(sanitized.frequency, NOTIFICATION_FREQUENCIES.BALANCED);
  assert.equal(sanitized.quietHours.startHour, 22);
  assert.equal(sanitized.quietHours.endHour, 8);
  assert.equal('secretApiKey' in sanitized, false);
  assert.equal('pushToken' in sanitized, false);

  // Invalid save payload rejected cleanly
  assert.equal(await storage.saveNotificationPreferences(null, mem), false);
  assert.equal(await storage.saveNotificationPreferences({}, mem), false);
});

test('4. Quiet-hours boundary checks accurately handle 21:59, 22:00, midnight, 07:59, 08:00, and 08:01', () => {
  const d2159 = localDate(2026, 12, 11, 21, 59);
  const d2200 = localDate(2026, 12, 11, 22, 0);
  const d0000 = localDate(2026, 12, 12, 0, 0);
  const d0759 = localDate(2026, 12, 12, 7, 59);
  const d0800 = localDate(2026, 12, 12, 8, 0);
  const d0801 = localDate(2026, 12, 12, 8, 1);

  assert.equal(scheduler.isInQuietHours(d2159), false);
  assert.equal(scheduler.isInQuietHours(d2200), true);
  assert.equal(scheduler.isInQuietHours(d0000), true);
  assert.equal(scheduler.isInQuietHours(d0759), true);
  assert.equal(scheduler.isInQuietHours(d0800), false);
  assert.equal(scheduler.isInQuietHours(d0801), false);

  const nowBefore = localDate(2026, 12, 11, 10, 0);

  // 21:59 -> scheduled as-is
  const res2159 = scheduler.computeScheduledDeliveryTime(d2159, { now: nowBefore });
  assert.equal(res2159.ok, true);
  assert.equal(res2159.deferredForQuietHours, false);
  assert.equal(res2159.scheduledAt.getHours(), 21);
  assert.equal(res2159.scheduledAt.getMinutes(), 59);

  // 22:00 -> deferred to next day 08:00 local time
  const res2200 = scheduler.computeScheduledDeliveryTime(d2200, { now: nowBefore });
  assert.equal(res2200.ok, true);
  assert.equal(res2200.reason, 'deferred_quiet_hours');
  assert.equal(res2200.deferredForQuietHours, true);
  assert.equal(res2200.scheduledAt.getFullYear(), 2026);
  assert.equal(res2200.scheduledAt.getMonth(), 11);
  assert.equal(res2200.scheduledAt.getDate(), 12);
  assert.equal(res2200.scheduledAt.getHours(), 8);
  assert.equal(res2200.scheduledAt.getMinutes(), 0);

  // 00:00 -> deferred to same day 08:00 local time
  const res0000 = scheduler.computeScheduledDeliveryTime(d0000, { now: nowBefore });
  assert.equal(res0000.ok, true);
  assert.equal(res0000.deferredForQuietHours, true);
  assert.equal(res0000.scheduledAt.getDate(), 12);
  assert.equal(res0000.scheduledAt.getHours(), 8);
  assert.equal(res0000.scheduledAt.getMinutes(), 0);

  // 07:59 -> deferred to same day 08:00 local time
  const res0759 = scheduler.computeScheduledDeliveryTime(d0759, { now: nowBefore });
  assert.equal(res0759.ok, true);
  assert.equal(res0759.deferredForQuietHours, true);
  assert.equal(res0759.scheduledAt.getDate(), 12);
  assert.equal(res0759.scheduledAt.getHours(), 8);
  assert.equal(res0759.scheduledAt.getMinutes(), 0);

  // 08:00 and 08:01 -> scheduled as-is
  const res0800 = scheduler.computeScheduledDeliveryTime(d0800, { now: nowBefore });
  assert.equal(res0800.ok, true);
  assert.equal(res0800.deferredForQuietHours, false);
  assert.equal(res0800.scheduledAt.getHours(), 8);
  assert.equal(res0800.scheduledAt.getMinutes(), 0);

  const res0801 = scheduler.computeScheduledDeliveryTime(d0801, { now: nowBefore });
  assert.equal(res0801.ok, true);
  assert.equal(res0801.deferredForQuietHours, false);
  assert.equal(res0801.scheduledAt.getHours(), 8);
  assert.equal(res0801.scheduledAt.getMinutes(), 1);
});

test('5. Midnight crossing across year boundary and rejection of past or invalid dates', () => {
  // Dec 31 23:30 -> deferred cleanly to Jan 1 08:00 of next year
  const newYearsEve = localDate(2026, 12, 31, 23, 30);
  const nowBefore = localDate(2026, 12, 31, 20, 0);
  const resRollover = scheduler.computeScheduledDeliveryTime(newYearsEve, {
    now: nowBefore,
  });
  assert.equal(resRollover.ok, true);
  assert.equal(resRollover.deferredForQuietHours, true);
  assert.equal(resRollover.scheduledAt.getFullYear(), 2027);
  assert.equal(resRollover.scheduledAt.getMonth(), 0);
  assert.equal(resRollover.scheduledAt.getDate(), 1);
  assert.equal(resRollover.scheduledAt.getHours(), 8);
  assert.equal(resRollover.scheduledAt.getMinutes(), 0);

  // Past time is rejected
  const pastRes = scheduler.computeScheduledDeliveryTime(
    localDate(2026, 12, 11, 9, 0),
    { now: localDate(2026, 12, 11, 10, 0) }
  );
  assert.equal(pastRes.ok, false);
  assert.equal(pastRes.reason, 'in_past');
  assert.equal(pastRes.scheduledAt, null);

  // Invalid intended date vs invalid reference now clearly distinguished
  const invalidDateRes = scheduler.computeScheduledDeliveryTime('not-a-date', {
    now: nowBefore,
  });
  assert.equal(invalidDateRes.ok, false);
  assert.equal(invalidDateRes.reason, 'invalid_date');

  const invalidNowRes = scheduler.computeScheduledDeliveryTime(newYearsEve, {
    now: 'invalid-now',
  });
  assert.equal(invalidNowRes.ok, false);
  assert.equal(invalidNowRes.reason, 'invalid_now');
});

test('6. Stable deduplication keys prevent duplicates when editing planned outfits and support entity cancellation on delete', () => {
  const key1 = scheduler.buildOutfitReminderDedupeKey({
    dateKey: '2026-12-15',
    entryId: 'plan-2026-12-15-1',
  });
  const keyAfterEdit = scheduler.buildOutfitReminderDedupeKey({
    dateKey: '2026-12-15',
    entryId: 'plan-2026-12-15-1',
  });
  assert.equal(key1, keyAfterEdit);

  const entityKey = scheduler.buildOutfitPlanEntityKey(
    '2026-12-15',
    'plan-2026-12-15-1'
  );
  let history = historyModel.createEmptyNotificationHistory(
    '2026-12-11T10:00:00.000Z'
  );

  history = historyModel.recordNotificationEntry(
    history,
    {
      category: NOTIFICATION_CATEGORIES.OUTFIT_REMINDERS,
      dedupeKey: key1,
      entityKey,
      provider: historyModel.NOTIFICATION_PROVIDERS.LOCAL,
      providerNotificationId: 'local-notif-101',
      status: historyModel.NOTIFICATION_RECORD_STATUSES.SCHEDULED,
      scheduledFor: '2026-12-15T08:00:00.000Z',
    },
    '2026-12-11T10:05:00.000Z'
  );

  // Upserting after editing the planned outfit replaces instead of duplicating
  history = historyModel.recordNotificationEntry(
    history,
    {
      category: NOTIFICATION_CATEGORIES.OUTFIT_REMINDERS,
      dedupeKey: keyAfterEdit,
      entityKey,
      provider: historyModel.NOTIFICATION_PROVIDERS.LOCAL,
      providerNotificationId: 'local-notif-102',
      status: historyModel.NOTIFICATION_RECORD_STATUSES.SCHEDULED,
      scheduledFor: '2026-12-15T08:30:00.000Z',
    },
    '2026-12-11T10:15:00.000Z'
  );
  assert.equal(history.records.length, 1);
  assert.equal(history.records[0].providerNotificationId, 'local-notif-102');

  // Dispatch evaluator suppresses duplicate for the same dedupeKey
  const prefs = prefsModel.createDefaultNotificationPreferences(
    '2026-12-11T10:00:00.000Z'
  );
  const dupCheck = scheduler.evaluateNotificationDispatch({
    preferences: prefs,
    history,
    category: NOTIFICATION_CATEGORIES.OUTFIT_REMINDERS,
    dedupeKey: keyAfterEdit,
    intendedAt: localDate(2026, 12, 15, 8, 30),
    now: localDate(2026, 12, 12, 12, 0),
  });
  assert.equal(dupCheck.allowed, false);
  assert.equal(dupCheck.reason, 'duplicate_suppressed');

  // Deleting the planned outfit cancels its pending notifications cleanly
  const cancelled = historyModel.cancelPendingNotificationsForEntity(
    history,
    entityKey,
    '2026-12-11T11:00:00.000Z'
  );
  assert.equal(cancelled.cancelledCount, 1);
  assert.deepEqual(cancelled.cancelledProviderIds, ['local-notif-102']);
  assert.equal(
    historyModel.hasActiveNotificationDedupeKey(cancelled.history, key1),
    false
  );
});

test('7. Weather event fingerprinting suppresses duplicate refreshes while distinguishing genuinely new weather events', () => {
  const sunny = {
    status: 'forecast',
    weatherCode: 0,
    tempMinC: 14,
    tempMaxC: 22,
    precipitationProbMax: 10,
    isRainLikely: false,
  };
  const sunnyJitter = {
    status: 'forecast',
    weatherCode: 1,
    tempMinC: 13,
    tempMaxC: 21,
    precipitationProbMax: 15,
    isRainLikely: false,
  };
  const rainy = {
    status: 'forecast',
    weatherCode: 63,
    tempMinC: 13,
    tempMaxC: 19,
    precipitationProbMax: 80,
    isRainLikely: true,
  };
  const coldDrop = {
    status: 'forecast',
    weatherCode: 63,
    tempMinC: 6,
    tempMaxC: 12,
    precipitationProbMax: 80,
    isRainLikely: true,
  };
  const thunderstorm = {
    status: 'forecast',
    weatherCode: 95,
    tempMinC: 6,
    tempMaxC: 12,
    precipitationProbMax: 90,
    isRainLikely: true,
  };

  // Minor refresh jitter -> NOT a new weather event
  assert.equal(scheduler.detectMeaningfulWeatherEvent(sunny, sunnyJitter), null);

  // Seasonal estimate / unavailable -> NOT a weather event
  assert.equal(
    scheduler.detectMeaningfulWeatherEvent(sunny, {
      status: 'seasonal_fallback',
      weatherCode: null,
    }),
    null
  );

  // Event 1: Sunny -> Significant Rain
  const rainEvent = scheduler.detectMeaningfulWeatherEvent(sunny, rainy);
  assert.ok(rainEvent);
  assert.ok(rainEvent.eventTypes.includes('clear_to_rain'));

  // Re-evaluating the same sunny -> rainy transition produces identical dedupe key
  const rainKeyA = scheduler.buildWeatherAlertDedupeKey({
    destinationId: 'dest-paris',
    dateKey: '2026-12-16',
    weatherEventId: rainEvent.weatherEventId,
  });
  const rainKeyB = scheduler.buildWeatherAlertDedupeKey({
    destinationId: 'dest-paris',
    dateKey: '2026-12-16',
    weatherEventId: scheduler.detectMeaningfulWeatherEvent(sunny, rainy)
      .weatherEventId,
  });
  assert.equal(rainKeyA, rainKeyB);

  // Event 2: Subsequent significant temperature drop (>= 5°C) -> distinct event
  const dropEvent = scheduler.detectMeaningfulWeatherEvent(rainy, coldDrop);
  assert.ok(dropEvent);
  assert.ok(dropEvent.eventTypes.some((t) => t.startsWith('temp_drop_')));
  assert.notEqual(dropEvent.weatherEventId, rainEvent.weatherEventId);

  // Event 3: Subsequent severe thunderstorm -> distinct severe event
  const stormEvent = scheduler.detectMeaningfulWeatherEvent(
    coldDrop,
    thunderstorm
  );
  assert.ok(stormEvent);
  assert.equal(stormEvent.isSevere, true);
  assert.ok(stormEvent.eventTypes.includes('severe_thunderstorm'));
  assert.notEqual(stormEvent.weatherEventId, dropEvent.weatherEventId);
});

test('8. Category cooldown enforces balanced pacing per category without blocking unrelated categories', () => {
  const prefs = prefsModel.createDefaultNotificationPreferences(
    '2026-12-11T08:00:00.000Z'
  );
  const deliveredAt = localDate(2026, 12, 11, 10, 0);
  let history = historyModel.createEmptyNotificationHistory(
    deliveredAt.toISOString()
  );
  history = historyModel.recordNotificationEntry(
    history,
    {
      category: NOTIFICATION_CATEGORIES.STYLE_RECOMMENDATIONS,
      dedupeKey: scheduler.buildStyleRecommendationDedupeKey({
        periodKey: '2026-W50-a',
      }),
      status: historyModel.NOTIFICATION_RECORD_STATUSES.DELIVERED,
      deliveredAt: deliveredAt.toISOString(),
    },
    deliveredAt.toISOString()
  );

  // 24 hours later (< 72h balanced cooldown for style_recommendations) -> blocked
  const tooSoon = scheduler.evaluateNotificationDispatch({
    preferences: prefs,
    history,
    category: NOTIFICATION_CATEGORIES.STYLE_RECOMMENDATIONS,
    dedupeKey: scheduler.buildStyleRecommendationDedupeKey({
      periodKey: '2026-W50-b',
    }),
    intendedAt: localDate(2026, 12, 12, 10, 0),
    now: localDate(2026, 12, 12, 10, 0),
  });
  assert.equal(tooSoon.allowed, false);
  assert.equal(tooSoon.reason, 'cooldown_active');
  assert.ok(tooSoon.cooldownRemainingMs > 0);

  // Unrelated category (travel_packing_reminders) is NOT blocked by style cooldown
  const otherCategory = scheduler.evaluateNotificationDispatch({
    preferences: prefs,
    history,
    category: NOTIFICATION_CATEGORIES.TRAVEL_PACKING_REMINDERS,
    dedupeKey: scheduler.buildTravelReminderDedupeKey({
      tripId: 'trip-1',
      milestone: 't_minus_1d',
    }),
    intendedAt: localDate(2026, 12, 12, 10, 0),
    now: localDate(2026, 12, 12, 10, 0),
  });
  assert.equal(otherCategory.allowed, true);

  // 73 hours later (> 72h cooldown) -> allowed
  const afterCooldown = scheduler.evaluateNotificationDispatch({
    preferences: prefs,
    history,
    category: NOTIFICATION_CATEGORIES.STYLE_RECOMMENDATIONS,
    dedupeKey: scheduler.buildStyleRecommendationDedupeKey({
      periodKey: '2026-W50-c',
    }),
    intendedAt: localDate(2026, 12, 14, 11, 0),
    now: localDate(2026, 12, 14, 11, 0),
  });
  assert.equal(afterCooldown.allowed, true);
});

test('9. Notification history persistence round-trip and safe recovery from invalid stored data', async () => {
  const mem = createMemoryStorage({
    [storage.STORAGE_KEYS.NOTIFICATION_HISTORY]: JSON.stringify({
      schemaVersion: 1,
      records: [
        {
          category: NOTIFICATION_CATEGORIES.WEATHER_ALERTS,
          dedupeKey: 'weather_alert:paris:2026-12-16:clear_to_rain',
          status: 'delivered',
          recordedAt: '2026-12-11T09:00:00.000Z',
        },
        {
          // Invalid category -> dropped
          category: 'bad_category',
          dedupeKey: 'bad',
        },
        {
          // Unsafe URI token -> dropped
          category: NOTIFICATION_CATEGORIES.WEATHER_ALERTS,
          dedupeKey: 'https://evil.example/payload',
        },
      ],
      updatedAt: '2026-12-11T09:00:00.000Z',
    }),
  });

  const loaded = await storage.loadNotificationHistory(mem);
  assert.equal(loaded.schemaVersion, 1);
  assert.equal(loaded.records.length, 1);
  assert.equal(
    loaded.records[0].dedupeKey,
    'weather_alert:paris:2026-12-16:clear_to_rain'
  );

  // Corrupt JSON recovers safely to empty valid history
  const corruptMem = createMemoryStorage({
    [storage.STORAGE_KEYS.NOTIFICATION_HISTORY]: 'corrupt{{{',
  });
  const recovered = await storage.loadNotificationHistory(corruptMem);
  assert.equal(recovered.schemaVersion, 1);
  assert.deepEqual(recovered.records, []);

  // Round-trip save & load
  const saved = await storage.saveNotificationHistory(loaded, corruptMem);
  assert.equal(saved, true);
  const reloaded = await storage.loadNotificationHistory(corruptMem);
  assert.equal(reloaded.records.length, 1);
});

test('10. Future Weather-to-Outfit alert contract enforces explicit confirmation and never auto-applies', () => {
  const payload = scheduler.createWeatherOutfitAlertPayload({
    destinationId: 'dest-milan',
    destinationName: 'Milan, Italy',
    dateKey: '2026-12-18',
    previousWeather: { conditionLabel: 'Clear Sky', tempMaxC: 18 },
    nextWeather: { conditionLabel: 'Moderate Rain', tempMaxC: 11 },
    affectedPlanEntryId: 'plan-2026-12-18-1',
    affectedOutfitId: 'outfit-orig-1',
    suggestedAlternativeOutfitId: 'outfit-rain-2',
    weatherEventId: 'clear_to_rain__temp_drop_5c',
  });

  assert.ok(payload);
  assert.equal(payload.requiresExplicitConfirmation, true);
  assert.equal(payload.autoApplyAllowed, false);
  assert.equal(payload.userDecision, scheduler.WEATHER_OUTFIT_DECISIONS.PENDING);
  assert.equal(payload.affectedOutfitId, 'outfit-orig-1');
  assert.equal(payload.suggestedAlternativeOutfitId, 'outfit-rain-2');

  const applied = scheduler.recordWeatherOutfitDecision(
    payload,
    scheduler.WEATHER_OUTFIT_DECISIONS.APPLY_ALTERNATIVE
  );
  assert.equal(
    applied.userDecision,
    scheduler.WEATHER_OUTFIT_DECISIONS.APPLY_ALTERNATIVE
  );
  assert.equal(applied.autoApplyAllowed, false);
  // Original payload is never mutated
  assert.equal(payload.userDecision, scheduler.WEATHER_OUTFIT_DECISIONS.PENDING);

  const kept = scheduler.recordWeatherOutfitDecision(
    payload,
    scheduler.WEATHER_OUTFIT_DECISIONS.KEEP_ORIGINAL
  );
  assert.equal(
    kept.userDecision,
    scheduler.WEATHER_OUTFIT_DECISIONS.KEEP_ORIGINAL
  );

  // Invalid decision rejected
  assert.equal(
    scheduler.recordWeatherOutfitDecision(payload, 'auto_apply'),
    null
  );
});
