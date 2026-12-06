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

const avatarModel = await import('../avatarProfileModel.js');
const wardrobeModel = await import('../wardrobeModel.js');
const outfitModel = await import('../outfitModel.js');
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

test('1. Default profile creation populates all supported preferences and schemaVersion', () => {
  const profile = avatarModel.createAvatarProfile();

  assert.equal(profile.schemaVersion, avatarModel.AVATAR_SCHEMA_VERSION);
  assert.equal(profile.skinTone, avatarModel.DEFAULT_AVATAR_PREFERENCES.skinTone);
  assert.equal(profile.hairStyle, avatarModel.DEFAULT_AVATAR_PREFERENCES.hairStyle);
  assert.equal(profile.hairColor, avatarModel.DEFAULT_AVATAR_PREFERENCES.hairColor);
  assert.equal(
    profile.bodySilhouette,
    avatarModel.DEFAULT_AVATAR_PREFERENCES.bodySilhouette
  );
  assert.equal(
    profile.heightPreset,
    avatarModel.DEFAULT_AVATAR_PREFERENCES.heightPreset
  );
  assert.equal(profile.syncStatus, 'local_only');
  assert.ok(!Number.isNaN(Date.parse(profile.updatedAt)));
});

test('2. Valid profile updates apply whitelisted preferences and advance updatedAt', () => {
  const initial = avatarModel.createAvatarProfile({
    skinTone: 'ivory',
    updatedAt: '2026-12-01T10:00:00.000Z',
  });

  const updated = avatarModel.updateAvatarProfile(initial, {
    hairStyle: 'SLEEK_BOB',
    hairColor: 'auburn',
    bodySilhouette: 'tall_draped',
    heightPreset: 'tall',
  });

  assert.ok(updated);
  assert.equal(updated.schemaVersion, 1);
  assert.equal(updated.skinTone, 'ivory');
  assert.equal(updated.hairStyle, 'sleek_bob');
  assert.equal(updated.hairColor, 'auburn');
  assert.equal(updated.bodySilhouette, 'tall_draped');
  assert.equal(updated.heightPreset, 'tall');
  assert.ok(Date.parse(updated.updatedAt) > Date.parse(initial.updatedAt));

  // Non-object patches rejected
  assert.equal(avatarModel.updateAvatarProfile(updated, null), null);
  assert.equal(avatarModel.updateAvatarProfile(updated, []), null);
});

test('3. Invalid values are sanitized to safe defaults and malformed records are rejected', () => {
  const sanitized = storage.sanitizeAvatarProfile({
    skinTone: 'neon_green',
    hairStyle: 'unknown_style',
    hairColor: 12345,
    bodySilhouette: 'curvy',
    heightPreset: 'giant',
    updatedAt: '2026-12-05T12:00:00.000Z',
  });

  assert.ok(sanitized);
  assert.equal(sanitized.skinTone, avatarModel.DEFAULT_AVATAR_PREFERENCES.skinTone);
  assert.equal(sanitized.hairStyle, avatarModel.DEFAULT_AVATAR_PREFERENCES.hairStyle);
  assert.equal(sanitized.hairColor, avatarModel.DEFAULT_AVATAR_PREFERENCES.hairColor);
  assert.equal(sanitized.bodySilhouette, 'curvy');
  assert.equal(
    sanitized.heightPreset,
    avatarModel.DEFAULT_AVATAR_PREFERENCES.heightPreset
  );

  // Completely unrecognizable / non-object records return null
  assert.equal(storage.sanitizeAvatarProfile(null), null);
  assert.equal(storage.sanitizeAvatarProfile('bad'), null);
  assert.equal(storage.sanitizeAvatarProfile([]), null);
  assert.equal(storage.sanitizeAvatarProfile({}), null);
  assert.equal(storage.sanitizeAvatarProfile({ randomField: 'foo' }), null);
});

test('4. Unknown fields and photo/binary data are rejected and never persisted', async () => {
  const mem = createMemoryStorage();
  const profile = avatarModel.createAvatarProfile({
    skinTone: 'caramel',
    photoUri: 'file:///documents/private-body.jpg',
    imageUri: 'file:///documents/photo.jpg',
    base64: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
    secretToken: 'should-not-persist',
  });

  assert.equal('photoUri' in profile, false);
  assert.equal('imageUri' in profile, false);
  assert.equal('base64' in profile, false);
  assert.equal('secretToken' in profile, false);

  const saved = await storage.saveAvatarProfile(profile, mem);
  assert.equal(saved, true);

  const rawStored = await mem.getItem(storage.STORAGE_KEYS.AVATAR_PROFILE);
  assert.ok(rawStored);
  assert.equal(rawStored.includes('photoUri'), false);
  assert.equal(rawStored.includes('file://'), false);
  assert.equal(rawStored.includes('base64'), false);
  assert.equal(rawStored.includes('secretToken'), false);
});

test('5. Schema version is always normalized to AVATAR_SCHEMA_VERSION', () => {
  const restored = storage.sanitizeAvatarProfile({
    schemaVersion: 99,
    skinTone: 'olive',
    updatedAt: '2026-12-06T09:00:00.000Z',
  });
  assert.ok(restored);
  assert.equal(restored.schemaVersion, avatarModel.AVATAR_SCHEMA_VERSION);
  assert.equal(restored.skinTone, 'olive');
});

test('6. Storage key isolation keeps wardrobe and outfit storage unaffected', async () => {
  assert.equal(storage.STORAGE_KEYS.AVATAR_PROFILE, '@stylestudio/avatarProfile');

  const mem = createMemoryStorage();
  assert.equal(await storage.loadAvatarProfile(mem), null);

  // Corrupt JSON handled safely
  const corruptMem = createMemoryStorage({
    [storage.STORAGE_KEYS.AVATAR_PROFILE]: '{corrupt-json',
  });
  assert.equal(await storage.loadAvatarProfile(corruptMem), null);

  // Write failure handled safely
  const failingMem = createMemoryStorage({}, { failWrites: true });
  assert.equal(
    await storage.saveAvatarProfile(avatarModel.createAvatarProfile(), failingMem),
    false
  );

  // Existing wardrobe and outfit records remain untouched
  const wItem = wardrobeModel.createWardrobeItem({
    id: 'w-iso-1',
    assetId: 'asset-w-1',
    imageUri: 'file:///documents/stylestudio/media/wardrobe/w-iso-1.jpg',
    width: 1152,
    height: 1536,
    category: 'outerwear',
    garmentType: 'Trench Coat',
    mainColor: { hex: '#C8A986' },
  });
  const outfit = outfitModel.createOutfit({
    id: 'o-iso-1',
    name: 'Autumn Classic',
    garmentIds: ['w-iso-1'],
  });
  const avatar = avatarModel.createAvatarProfile({ skinTone: 'porcelain', hairStyle: 'low_bun' });

  await storage.saveWardrobeItems([wItem], mem);
  await storage.saveSavedOutfits([outfit], mem);
  await storage.saveAvatarProfile(avatar, mem);

  const loadedAvatar = await storage.loadAvatarProfile(mem);
  const loadedWardrobe = await storage.loadWardrobeItems(mem);
  const loadedOutfits = await storage.loadSavedOutfits(mem);

  assert.equal(loadedAvatar.skinTone, 'porcelain');
  assert.equal(loadedAvatar.hairStyle, 'low_bun');
  assert.equal(loadedWardrobe.length, 1);
  assert.equal(loadedWardrobe[0].id, 'w-iso-1');
  assert.equal(loadedOutfits.length, 1);
  assert.equal(loadedOutfits[0].id, 'o-iso-1');
});
