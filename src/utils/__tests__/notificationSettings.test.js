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

test('1. Master toggle off disables effective categories without erasing saved choices; re-enabling restores them', async () => {
  const mem = createMemoryStorage();
  let prefs = prefsModel.createDefaultNotificationPreferences(
    '2026-12-12T10:00:00.000Z'
  );

  // Customize categories independently
  prefs = prefsModel.setNotificationCategoryEnabled(
    prefs,
    NOTIFICATION_CATEGORIES.STYLE_RECOMMENDATIONS,
    false,
    '2026-12-12T10:01:00.000Z'
  );
  prefs = prefsModel.setNotificationCategoryEnabled(
    prefs,
    NOTIFICATION_CATEGORIES.TRAVEL_PACKING_REMINDERS,
    false,
    '2026-12-12T10:02:00.000Z'
  );

  // Disable master toggle and persist
  prefs = prefsModel.setMasterNotificationsEnabled(
    prefs,
    false,
    '2026-12-12T10:03:00.000Z'
  );
  assert.equal(await storage.saveNotificationPreferences(prefs, mem), true);

  const reloadedOff = await storage.loadNotificationPreferences(mem);
  assert.equal(reloadedOff.enabled, false);
  assert.deepEqual(reloadedOff.categories, {
    weather_alerts: true,
    outfit_reminders: true,
    style_recommendations: false,
    travel_packing_reminders: false,
  });
  for (const id of prefsModel.NOTIFICATION_CATEGORY_IDS) {
    assert.equal(
      prefsModel.isCategoryEffectivelyEnabled(reloadedOff, id),
      false
    );
  }

  // Re-enable master toggle -> previous choices restored
  const reenabled = prefsModel.setMasterNotificationsEnabled(
    reloadedOff,
    true,
    '2026-12-12T10:04:00.000Z'
  );
  assert.equal(await storage.saveNotificationPreferences(reenabled, mem), true);

  const reloadedOn = await storage.loadNotificationPreferences(mem);
  assert.equal(reloadedOn.enabled, true);
  assert.equal(
    prefsModel.isCategoryEffectivelyEnabled(
      reloadedOn,
      NOTIFICATION_CATEGORIES.WEATHER_ALERTS
    ),
    true
  );
  assert.equal(
    prefsModel.isCategoryEffectivelyEnabled(
      reloadedOn,
      NOTIFICATION_CATEGORIES.OUTFIT_REMINDERS
    ),
    true
  );
  assert.equal(
    prefsModel.isCategoryEffectivelyEnabled(
      reloadedOn,
      NOTIFICATION_CATEGORIES.STYLE_RECOMMENDATIONS
    ),
    false
  );
  assert.equal(
    prefsModel.isCategoryEffectivelyEnabled(
      reloadedOn,
      NOTIFICATION_CATEGORIES.TRAVEL_PACKING_REMINDERS
    ),
    false
  );

  // Even when enabled, OS permission is never implied as granted
  assert.equal(
    prefsModel.isCategoryEffectivelyEnabled(
      reloadedOn,
      NOTIFICATION_CATEGORIES.WEATHER_ALERTS,
      { requireOsPermission: true, osPermissionGranted: false }
    ),
    false
  );
});

test('2. Independent category preference updates persist accurately', async () => {
  const mem = createMemoryStorage();
  let prefs = await storage.loadNotificationPreferences(mem);

  prefs = prefsModel.setNotificationCategoryEnabled(
    prefs,
    NOTIFICATION_CATEGORIES.WEATHER_ALERTS,
    false
  );
  assert.equal(await storage.saveNotificationPreferences(prefs, mem), true);

  let reloaded = await storage.loadNotificationPreferences(mem);
  assert.deepEqual(reloaded.categories, {
    weather_alerts: false,
    outfit_reminders: true,
    style_recommendations: true,
    travel_packing_reminders: true,
  });

  prefs = prefsModel.setNotificationCategoryEnabled(
    reloaded,
    NOTIFICATION_CATEGORIES.OUTFIT_REMINDERS,
    false
  );
  assert.equal(await storage.saveNotificationPreferences(prefs, mem), true);

  reloaded = await storage.loadNotificationPreferences(mem);
  assert.deepEqual(reloaded.categories, {
    weather_alerts: false,
    outfit_reminders: false,
    style_recommendations: true,
    travel_packing_reminders: true,
  });
});

test('3. Frequency options (minimal, balanced, frequent) persist and invalid values fall back to balanced', async () => {
  const mem = createMemoryStorage();
  let prefs = prefsModel.createDefaultNotificationPreferences(
    '2026-12-12T10:00:00.000Z'
  );
  assert.equal(prefs.frequency, NOTIFICATION_FREQUENCIES.BALANCED);

  for (const freq of [
    NOTIFICATION_FREQUENCIES.MINIMAL,
    NOTIFICATION_FREQUENCIES.FREQUENT,
    NOTIFICATION_FREQUENCIES.BALANCED,
  ]) {
    prefs = prefsModel.updateNotificationPreferences(prefs, { frequency: freq });
    assert.equal(await storage.saveNotificationPreferences(prefs, mem), true);
    const reloaded = await storage.loadNotificationPreferences(mem);
    assert.equal(reloaded.frequency, freq);
  }

  // Invalid frequency falls back to balanced
  const invalid = prefsModel.updateNotificationPreferences(prefs, {
    frequency: 'hourly_spam',
  });
  assert.equal(invalid.frequency, NOTIFICATION_FREQUENCIES.BALANCED);
});

test('4. Quiet hours persist overnight and same-day ranges and validate invalid or degenerate times', async () => {
  const mem = createMemoryStorage();
  let prefs = prefsModel.createDefaultNotificationPreferences(
    '2026-12-12T10:00:00.000Z'
  );
  assert.deepEqual(prefs.quietHours, {
    enabled: true,
    startHour: 22,
    startMinute: 0,
    endHour: 8,
    endMinute: 0,
  });

  // Overnight custom range: 23:30 – 06:15
  prefs = prefsModel.updateNotificationPreferences(prefs, {
    quietHours: {
      enabled: true,
      startHour: 23,
      startMinute: 30,
      endHour: 6,
      endMinute: 15,
    },
  });
  assert.equal(await storage.saveNotificationPreferences(prefs, mem), true);
  let reloaded = await storage.loadNotificationPreferences(mem);
  assert.deepEqual(reloaded.quietHours, {
    enabled: true,
    startHour: 23,
    startMinute: 30,
    endHour: 6,
    endMinute: 15,
  });

  // Same-day range: 13:00 – 15:00
  prefs = prefsModel.updateNotificationPreferences(reloaded, {
    quietHours: {
      enabled: true,
      startHour: 13,
      startMinute: 0,
      endHour: 15,
      endMinute: 0,
    },
  });
  assert.equal(await storage.saveNotificationPreferences(prefs, mem), true);
  reloaded = await storage.loadNotificationPreferences(mem);
  assert.deepEqual(reloaded.quietHours, {
    enabled: true,
    startHour: 13,
    startMinute: 0,
    endHour: 15,
    endMinute: 0,
  });

  // Disabled quiet hours keeps custom times
  prefs = prefsModel.updateNotificationPreferences(reloaded, {
    quietHours: { ...reloaded.quietHours, enabled: false },
  });
  assert.equal(await storage.saveNotificationPreferences(prefs, mem), true);
  reloaded = await storage.loadNotificationPreferences(mem);
  assert.equal(reloaded.quietHours.enabled, false);
  assert.equal(reloaded.quietHours.startHour, 13);

  // Degenerate zero-length range (start === end) falls back to 22:00–08:00
  const degenerate = prefsModel.normalizeQuietHours({
    enabled: true,
    startHour: 9,
    startMinute: 30,
    endHour: 9,
    endMinute: 30,
  });
  assert.deepEqual(degenerate, {
    enabled: true,
    startHour: 22,
    startMinute: 0,
    endHour: 8,
    endMinute: 0,
  });

  // Out-of-range hour/minute falls back field-by-field to defaults
  const outOfRange = prefsModel.normalizeQuietHours({
    enabled: true,
    startHour: 25,
    startMinute: 75,
    endHour: -1,
    endMinute: 15,
  });
  assert.deepEqual(outOfRange, {
    enabled: true,
    startHour: 22,
    startMinute: 0,
    endHour: 8,
    endMinute: 15,
  });
});

test('5. Missing or invalid stored preferences recover safely without touching unrelated storage keys', async () => {
  const plannerRaw = JSON.stringify({ schemaVersion: 2, entriesByDate: {} });
  const historyRaw = JSON.stringify({ schemaVersion: 1, records: [] });
  const advisoryRaw = JSON.stringify({ schemaVersion: 1, advisories: [] });

  const mem = createMemoryStorage({
    [storage.STORAGE_KEYS.OUTFIT_PLANNER]: plannerRaw,
    [storage.STORAGE_KEYS.NOTIFICATION_HISTORY]: historyRaw,
    [storage.STORAGE_KEYS.PENDING_WEATHER_ADVISORIES]: advisoryRaw,
  });

  // Missing key -> defaults
  const defaults = await storage.loadNotificationPreferences(mem);
  assert.equal(defaults.enabled, true);
  assert.equal(defaults.frequency, NOTIFICATION_FREQUENCIES.BALANCED);
  assert.deepEqual(defaults.quietHours, {
    enabled: true,
    startHour: 22,
    startMinute: 0,
    endHour: 8,
    endMinute: 0,
  });

  // Corrupt JSON -> defaults
  await mem.setItem(storage.STORAGE_KEYS.NOTIFICATION_PREFERENCES, '{broken-json');
  const recovered = await storage.loadNotificationPreferences(mem);
  assert.equal(recovered.enabled, true);
  assert.equal(recovered.frequency, NOTIFICATION_FREQUENCIES.BALANCED);

  // Save valid preferences and confirm unrelated keys remain byte-for-byte identical
  assert.equal(await storage.saveNotificationPreferences(recovered, mem), true);
  assert.equal(
    await mem.getItem(storage.STORAGE_KEYS.OUTFIT_PLANNER),
    plannerRaw
  );
  assert.equal(
    await mem.getItem(storage.STORAGE_KEYS.NOTIFICATION_HISTORY),
    historyRaw
  );
  assert.equal(
    await mem.getItem(storage.STORAGE_KEYS.PENDING_WEATHER_ADVISORIES),
    advisoryRaw
  );

  // Write failure returns false without throwing
  const failing = createMemoryStorage({}, { failWrites: true });
  assert.equal(
    await storage.saveNotificationPreferences(recovered, failing),
    false
  );
});
