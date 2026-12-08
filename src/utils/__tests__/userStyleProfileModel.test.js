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

const styleProfileModel = await import('../userStyleProfileModel.js');
const storage = await import('../localStorage.js');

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

test('1. Style options match all 8 discoverStyles.js style IDs', () => {
  const discoverPath = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '../../data/discoverStyles.js'
  );
  const discoverSource = fs.readFileSync(discoverPath, 'utf8');
  const discoveredIds = [...discoverSource.matchAll(/^\s+id:\s*'([^']+)'/gm)].map(
    (match) => match[1]
  );

  assert.equal(discoveredIds.length, 8);
  assert.deepEqual(styleProfileModel.STYLE_PREFERENCE_IDS, discoveredIds);
});

test('2. Safe defaults are created for new users with schemaVersion and timestamp', () => {
  const profile = styleProfileModel.createUserStyleProfile();

  assert.equal(
    profile.schemaVersion,
    styleProfileModel.USER_STYLE_PROFILE_SCHEMA_VERSION
  );
  assert.deepEqual(profile.preferredStyles, []);
  assert.deepEqual(profile.favoriteColors, []);
  assert.deepEqual(profile.occasions, []);
  assert.deepEqual(profile.preferredSeasons, []);
  assert.equal(profile.syncStatus, 'local_only');
  assert.ok(!Number.isNaN(Date.parse(profile.updatedAt)));
  assert.equal(styleProfileModel.hasAnyUserStylePreferences(profile), false);
});

test('3. Valid updates normalize, deduplicate, and advance updatedAt', () => {
  const initial = styleProfileModel.createUserStyleProfile({
    preferredStyles: ['old-money'],
    updatedAt: '2026-12-01T10:00:00.000Z',
  });

  const updated = styleProfileModel.updateUserStyleProfile(initial, {
    preferredStyles: ['OLD-MONEY', 'minimalist', 'old-money'],
    favoriteColors: ['ivory', 'burgundy', 'IVORY'],
    occasions: ['work_office', 'evening_dinner'],
    preferredSeasons: ['autumn', 'winter'],
  });

  assert.ok(updated);
  assert.deepEqual(updated.preferredStyles, ['old-money', 'minimalist']);
  assert.deepEqual(updated.favoriteColors, ['ivory', 'burgundy']);
  assert.deepEqual(updated.occasions, ['work_office', 'evening_dinner']);
  assert.deepEqual(updated.preferredSeasons, ['autumn', 'winter']);
  assert.ok(Date.parse(updated.updatedAt) > Date.parse(initial.updatedAt));
  assert.equal(styleProfileModel.hasAnyUserStylePreferences(updated), true);

  // Non-object patches rejected
  assert.equal(styleProfileModel.updateUserStyleProfile(updated, null), null);
  assert.equal(styleProfileModel.updateUserStyleProfile(updated, []), null);
});

test('4. Toggle helper adds and removes individual preferences cleanly', () => {
  const initial = styleProfileModel.createUserStyleProfile();
  const added = styleProfileModel.toggleUserStylePreference(
    initial,
    'preferredStyles',
    'classic'
  );
  assert.ok(added);
  assert.deepEqual(added.preferredStyles, ['classic']);

  const addedSecond = styleProfileModel.toggleUserStylePreference(
    added,
    'preferredStyles',
    'sporty'
  );
  assert.deepEqual(addedSecond.preferredStyles, ['classic', 'sporty']);

  const removed = styleProfileModel.toggleUserStylePreference(
    addedSecond,
    'preferredStyles',
    'classic'
  );
  assert.deepEqual(removed.preferredStyles, ['sporty']);

  // Unknown field or unknown value safely returns null
  assert.equal(
    styleProfileModel.toggleUserStylePreference(removed, 'unknownField', 'classic'),
    null
  );
  assert.equal(
    styleProfileModel.toggleUserStylePreference(removed, 'preferredStyles', 'cyberpunk'),
    null
  );
});

test('5. Invalid, missing, or unknown data is sanitized safely', () => {
  const sanitized = storage.sanitizeUserStyleProfile({
    preferredStyles: ['old-money', 'not-a-style', 42, null, 'MINIMALIST'],
    favoriteColors: ['navy', 'neon_laser', ''],
    occasions: 'work_office', // invalid type -> []
    preferredSeasons: ['spring', 'monsoon', 'SPRING'],
    unknownField: 'should-be-dropped',
    photoUri: 'file:///tmp/photo.jpg',
    updatedAt: 'invalid-date',
  });

  assert.ok(sanitized);
  assert.deepEqual(sanitized.preferredStyles, ['old-money', 'minimalist']);
  assert.deepEqual(sanitized.favoriteColors, ['navy']);
  assert.deepEqual(sanitized.occasions, []);
  assert.deepEqual(sanitized.preferredSeasons, ['spring']);
  assert.equal(sanitized.unknownField, undefined);
  assert.equal(sanitized.photoUri, undefined);
  assert.ok(!Number.isNaN(Date.parse(sanitized.updatedAt)));

  // Completely malformed records return null
  assert.equal(storage.sanitizeUserStyleProfile(null), null);
  assert.equal(storage.sanitizeUserStyleProfile(undefined), null);
  assert.equal(storage.sanitizeUserStyleProfile([]), null);
  assert.equal(storage.sanitizeUserStyleProfile('corrupted'), null);
  assert.equal(storage.sanitizeUserStyleProfile({ randomKey: 123 }), null);
});

test('6. Persistence round trip uses @stylestudio/userStyleProfile without touching other keys', async () => {
  assert.equal(
    storage.STORAGE_KEYS.USER_STYLE_PROFILE,
    '@stylestudio/userStyleProfile'
  );

  const mem = createMemoryStorage({
    [storage.STORAGE_KEYS.WARDROBE_ITEMS]: JSON.stringify([{ id: 'keep-me' }]),
    [storage.STORAGE_KEYS.AVATAR_PROFILE]: JSON.stringify({ skinTone: 'ivory' }),
  });

  // Missing key returns null safely
  const emptyLoad = await storage.loadUserStyleProfile(mem);
  assert.equal(emptyLoad, null);

  const profile = styleProfileModel.createUserStyleProfile({
    preferredStyles: ['old-money', 'classic'],
    favoriteColors: ['ivory', 'camel', 'burgundy'],
    occasions: ['work_office', 'evening_dinner'],
    preferredSeasons: ['autumn', 'winter'],
  });

  const saved = await storage.saveUserStyleProfile(profile, mem);
  assert.equal(saved, true);

  const restored = await storage.loadUserStyleProfile(mem);
  assert.ok(restored);
  assert.deepEqual(restored.preferredStyles, ['old-money', 'classic']);
  assert.deepEqual(restored.favoriteColors, ['ivory', 'camel', 'burgundy']);
  assert.deepEqual(restored.occasions, ['work_office', 'evening_dinner']);
  assert.deepEqual(restored.preferredSeasons, ['autumn', 'winter']);
  assert.equal(restored.schemaVersion, 1);

  // Other keys remain completely untouched
  assert.equal(
    mem._map.get(storage.STORAGE_KEYS.WARDROBE_ITEMS),
    JSON.stringify([{ id: 'keep-me' }])
  );
  assert.equal(
    mem._map.get(storage.STORAGE_KEYS.AVATAR_PROFILE),
    JSON.stringify({ skinTone: 'ivory' })
  );

  // Corrupted JSON in storage loads safely as null
  mem._map.set(storage.STORAGE_KEYS.USER_STYLE_PROFILE, '{broken-json');
  const corruptedLoad = await storage.loadUserStyleProfile(mem);
  assert.equal(corruptedLoad, null);

  // Failed writes return false safely
  const failingMem = createMemoryStorage({}, { failWrites: true });
  const failedSave = await storage.saveUserStyleProfile(profile, failingMem);
  assert.equal(failedSave, false);
});

test('7. Summary and color hex helpers resolve display data cleanly', () => {
  const profile = styleProfileModel.createUserStyleProfile({
    preferredStyles: ['minimalist', 'bohemian'],
    favoriteColors: ['ivory', 'burgundy'],
    occasions: ['everyday'],
    preferredSeasons: ['spring', 'autumn'],
  });

  const summary = styleProfileModel.getUserStyleProfileSummary(profile);
  assert.deepEqual(summary.styleLabels, ['Minimalist', 'Bohemian']);
  assert.deepEqual(summary.occasionLabels, ['Everyday Casual']);
  assert.deepEqual(summary.seasonLabels, ['Spring', 'Autumn']);
  assert.equal(summary.totalSelected, 7);
  assert.deepEqual(styleProfileModel.getFavoriteColorHexes(profile), [
    '#F5F0E8',
    '#792F3D',
  ]);
});

test('8. Custom HEX validation, normalization, and duplicate HEX prevention work cleanly', () => {
  assert.equal(styleProfileModel.normalizeFavoriteColorHex('#abc'), '#AABBCC');
  assert.equal(styleProfileModel.normalizeFavoriteColorHex('a34f62'), '#A34F62');
  assert.equal(
    styleProfileModel.normalizeFavoriteColorHex('  #792f3d  '),
    '#792F3D'
  );
  assert.equal(styleProfileModel.normalizeFavoriteColorHex('#12345'), null);
  assert.equal(styleProfileModel.normalizeFavoriteColorHex('#ZZZZZZ'), null);
  assert.equal(styleProfileModel.normalizeFavoriteColorHex(''), null);
  assert.equal(styleProfileModel.normalizeFavoriteColorHex(null), null);

  // Coexistence + deduplication by canonical HEX (including predefined HEX matches)
  const sanitized = storage.sanitizeUserStyleProfile({
    favoriteColors: [
      'ivory',
      '#a34f62',
      '#A34F62',
      '#F5F0E8', // duplicates predefined ivory (#F5F0E8)
      '#abc',
      'invalid-color',
      '#12345G',
      '#792f3d', // matches predefined burgundy (#792F3D)
    ],
  });

  assert.ok(sanitized);
  assert.deepEqual(sanitized.favoriteColors, [
    'ivory',
    '#A34F62',
    '#AABBCC',
    'burgundy',
  ]);
  assert.deepEqual(styleProfileModel.getFavoriteColorHexes(sanitized), [
    '#F5F0E8',
    '#A34F62',
    '#AABBCC',
    '#792F3D',
  ]);
});

test('9. Adding and removing multiple custom and predefined colors prevents duplicates', () => {
  let profile = styleProfileModel.createUserStyleProfile({
    favoriteColors: ['ivory'],
  });

  // Adding a valid custom color succeeds
  profile = styleProfileModel.addFavoriteColor(profile, '#4a6b7c');
  assert.ok(profile);
  assert.deepEqual(profile.favoriteColors, ['ivory', '#4A6B7C']);

  // Adding a second distinct custom color succeeds
  profile = styleProfileModel.addFavoriteColor(profile, '#d49a6a');
  assert.ok(profile);
  assert.deepEqual(profile.favoriteColors, ['ivory', '#4A6B7C', '#D49A6A']);

  // Duplicate custom HEX (different case) is rejected
  assert.equal(
    styleProfileModel.addFavoriteColor(profile, '#4a6b7c'),
    null
  );

  // Duplicate HEX matching predefined ivory is rejected
  assert.equal(
    styleProfileModel.addFavoriteColor(profile, '#f5f0e8'),
    null
  );

  // Invalid HEX is rejected
  assert.equal(styleProfileModel.addFavoriteColor(profile, 'not-hex'), null);

  // Removing a custom color by HEX works
  profile = styleProfileModel.removeFavoriteColor(profile, '#4a6b7c');
  assert.ok(profile);
  assert.deepEqual(profile.favoriteColors, ['ivory', '#D49A6A']);

  // Removing a predefined color by its HEX also works
  profile = styleProfileModel.removeFavoriteColor(profile, '#F5F0E8');
  assert.ok(profile);
  assert.deepEqual(profile.favoriteColors, ['#D49A6A']);

  // Removing a non-existent color returns null
  assert.equal(styleProfileModel.removeFavoriteColor(profile, '#112233'), null);
});

test('10. Custom colors persist across restarts and stay backward-compatible with existing profiles', async () => {
  // Simulate legacy Task 1 saved profile containing only predefined color IDs
  const legacySaved = {
    schemaVersion: 1,
    preferredStyles: ['old-money'],
    favoriteColors: ['ivory', 'camel'],
    occasions: ['work_office'],
    preferredSeasons: ['autumn'],
    updatedAt: '2026-12-08T10:00:00.000Z',
    syncStatus: 'local_only',
  };

  const mem = createMemoryStorage({
    [storage.STORAGE_KEYS.USER_STYLE_PROFILE]: JSON.stringify(legacySaved),
  });

  // Legacy profile loads identically
  const loadedLegacy = await storage.loadUserStyleProfile(mem);
  assert.ok(loadedLegacy);
  assert.deepEqual(loadedLegacy.favoriteColors, ['ivory', 'camel']);

  // Add custom colors on top of legacy selections and persist
  const withCustom1 = styleProfileModel.addFavoriteColor(
    loadedLegacy,
    '#8c4a5e'
  );
  const withCustom2 = styleProfileModel.addFavoriteColor(
    withCustom1,
    '#3e5c52'
  );
  const saved = await storage.saveUserStyleProfile(withCustom2, mem);
  assert.equal(saved, true);

  // Reload from storage to confirm survival across app restarts
  const reloaded = await storage.loadUserStyleProfile(mem);
  assert.ok(reloaded);
  assert.deepEqual(reloaded.favoriteColors, [
    'ivory',
    'camel',
    '#8C4A5E',
    '#3E5C52',
  ]);
  const items = styleProfileModel.getFavoriteColorItems(reloaded);
  assert.equal(items.length, 4);
  assert.equal(items[0].isCustom, false);
  assert.equal(items[2].isCustom, true);
  assert.equal(items[2].hex, '#8C4A5E');
  assert.equal(items[3].isCustom, true);
  assert.equal(items[3].hex, '#3E5C52');
});
