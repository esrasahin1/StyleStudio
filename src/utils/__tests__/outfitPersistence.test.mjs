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

const outfitModel = await import('../outfitModel.js');
const wardrobeModel = await import('../wardrobeModel.js');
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

function makeWardrobeItem(id, overrides = {}) {
  return wardrobeModel.createWardrobeItem({
    id,
    assetId: `asset-${id}`,
    imageUri: `file:///documents/stylestudio/media/wardrobe/${id}.jpg`,
    width: 1152,
    height: 1536,
    category: 'outerwear',
    garmentType: 'Wool Coat',
    mainColor: { hex: '#604638' },
    ...overrides,
  });
}

test('1. Create and update outfits preserve id/createdAt and advance updatedAt', () => {
  const created = outfitModel.createOutfit({
    name: '  Autumn Gallery Walk  ',
    garmentIds: ['w-1', 'w-2'],
    styleId: 'old-money',
    styleName: 'Old Money',
    occasion: 'Weekend',
    season: 'AUTUMN',
    notes: 'Pair with gold studs',
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
  });

  assert.ok(created);
  assert.equal(created.schemaVersion, outfitModel.OUTFIT_SCHEMA_VERSION);
  assert.ok(created.id.startsWith('outfit-'));
  assert.equal(created.name, 'Autumn Gallery Walk');
  assert.deepEqual(created.garmentIds, ['w-1', 'w-2']);
  assert.equal(created.styleId, 'old-money');
  assert.equal(created.styleName, 'Old Money');
  assert.equal(created.occasion, 'Weekend');
  assert.equal(created.season, 'autumn');
  assert.equal(created.notes, 'Pair with gold studs');
  assert.equal(created.isFavorite, false);

  const updated = outfitModel.updateOutfit(created, {
    id: 'attempted-change',
    createdAt: '1999-01-01T00:00:00.000Z',
    name: 'Evening Gallery Walk',
    garmentIds: ['w-1', 'w-3'],
    occasion: 'Dinner',
  });

  assert.ok(updated);
  assert.equal(updated.id, created.id);
  assert.equal(updated.createdAt, '2026-12-01T10:00:00.000Z');
  assert.ok(Date.parse(updated.updatedAt) > Date.parse(created.updatedAt));
  assert.equal(updated.name, 'Evening Gallery Walk');
  assert.deepEqual(updated.garmentIds, ['w-1', 'w-3']);
  assert.equal(updated.occasion, 'Dinner');

  // Invalid patches are rejected cleanly
  assert.equal(outfitModel.updateOutfit(updated, { name: '   ' }), null);
  assert.equal(outfitModel.updateOutfit(updated, { garmentIds: [] }), null);
});

test('2. Favorite toggle flips isFavorite and advances updatedAt', () => {
  const outfit = outfitModel.createOutfit({
    name: 'Minimalist Workday',
    garmentIds: ['w-1'],
  });
  const favOn = outfitModel.toggleOutfitFavorite(outfit);
  assert.equal(favOn.isFavorite, true);
  assert.ok(Date.parse(favOn.updatedAt) > Date.parse(outfit.updatedAt));

  const favOff = outfitModel.toggleOutfitFavorite(favOn);
  assert.equal(favOff.isFavorite, false);
});

test('3. Validation and sanitization enforce unique garment IDs and reject malformed records', () => {
  const created = outfitModel.createOutfit({
    id: 'o-unique',
    name: 'Deduplicated Look',
    garmentIds: ['w-1', ' w-2 ', 'w-1', '', 'w-2', 'file:///bad.jpg', 'data:image/png;base64,AAA'],
  });
  assert.deepEqual(created.garmentIds, ['w-1', 'w-2']);

  // Malformed creation inputs rejected
  assert.equal(outfitModel.createOutfit(null), null);
  assert.equal(outfitModel.createOutfit({ name: '', garmentIds: ['w-1'] }), null);
  assert.equal(outfitModel.createOutfit({ name: 'No Pieces', garmentIds: [] }), null);
  assert.equal(
    outfitModel.createOutfit({
      name: 'Only URIs',
      garmentIds: ['file:///documents/a.jpg', 'data:image/jpeg;base64,123'],
    }),
    null
  );
  assert.equal(
    outfitModel.createOutfit({
      name: 'Bad Favorite',
      garmentIds: ['w-1'],
      isFavorite: 'true',
    }),
    null
  );

  // Sanitization drops malformed entries and deduplicates outfit IDs
  const validB = outfitModel.createOutfit({ id: 'o-2', name: 'Look B', garmentIds: ['w-3'] });
  const sanitized = storage.sanitizeSavedOutfits([
    created,
    { ...created, name: 'Duplicate ID Should Drop' },
    null,
    { id: 'bad-missing-ts', name: 'No TS', garmentIds: ['w-1'] },
    { id: 'bad-empty-garments', name: 'Empty', garmentIds: [], createdAt: created.createdAt, updatedAt: created.updatedAt },
    validB,
  ]);
  assert.deepEqual(
    sanitized.map((o) => o.id),
    ['o-unique', 'o-2']
  );
});

test('4. Search, filter, and sort outfits work standalone and with resolved wardrobe metadata', () => {
  const wardrobe = [
    makeWardrobeItem('w-coat', { garmentType: 'Trench Coat', brand: 'Burberry', mainColor: { hex: '#C8A986', name: 'Camel' } }),
    makeWardrobeItem('w-knit', { category: 'tops', garmentType: 'Silk Blouse', brand: 'Toteme', mainColor: { hex: '#F5F0E8', name: 'Ivory' } }),
  ];

  const outfits = [
    outfitModel.createOutfit({
      id: 'o-1',
      name: 'Parisian Morning',
      garmentIds: ['w-coat', 'w-knit'],
      styleId: 'classic',
      styleName: 'Classic',
      occasion: 'Office',
      season: 'autumn',
      isFavorite: true,
      createdAt: '2026-12-01T09:00:00.000Z',
      updatedAt: '2026-12-01T09:00:00.000Z',
    }),
    outfitModel.createOutfit({
      id: 'o-2',
      name: 'Alpine Dinner',
      garmentIds: ['w-knit'],
      styleId: 'minimalist',
      styleName: 'Minimalist',
      occasion: 'Evening',
      season: 'winter',
      isFavorite: false,
      createdAt: '2026-12-03T09:00:00.000Z',
      updatedAt: '2026-12-03T09:00:00.000Z',
    }),
    outfitModel.createOutfit({
      id: 'o-3',
      name: 'Café Espresso',
      garmentIds: ['w-coat'],
      styleId: 'classic',
      styleName: 'Classic',
      occasion: 'Casual',
      season: 'autumn',
      isFavorite: true,
      createdAt: '2026-12-02T09:00:00.000Z',
      updatedAt: '2026-12-02T09:00:00.000Z',
    }),
  ];

  // Filter by favorites + season
  assert.deepEqual(
    outfitModel.filterOutfits(outfits, { favoritesOnly: true, season: 'autumn' }).map((o) => o.id),
    ['o-1', 'o-3']
  );

  // Filter by styleId + garmentId
  assert.deepEqual(
    outfitModel.filterOutfits(outfits, { styleId: 'classic', garmentId: 'w-knit' }).map((o) => o.id),
    ['o-1']
  );

  // Search matching resolved wardrobe item brand/type
  assert.deepEqual(
    outfitModel.searchOutfits(outfits, 'burberry office', wardrobe).map((o) => o.id),
    ['o-1']
  );

  // Sorting (non-mutating)
  assert.deepEqual(
    outfitModel.sortOutfits(outfits, outfitModel.OUTFIT_SORT_OPTIONS.NEWEST).map((o) => o.id),
    ['o-2', 'o-3', 'o-1']
  );
  assert.deepEqual(
    outfitModel.sortOutfits(outfits, outfitModel.OUTFIT_SORT_OPTIONS.OLDEST).map((o) => o.id),
    ['o-1', 'o-3', 'o-2']
  );
  assert.deepEqual(
    outfitModel.sortOutfits(outfits, outfitModel.OUTFIT_SORT_OPTIONS.NAME_ASC).map((o) => o.id),
    ['o-2', 'o-3', 'o-1']
  );
});

test('5. resolveOutfitGarments gracefully handles missing/deleted wardrobe items', () => {
  const wardrobe = [makeWardrobeItem('w-1')];
  const outfit = outfitModel.createOutfit({
    name: 'Partial Look',
    garmentIds: ['w-1', 'w-deleted-1', 'w-deleted-2'],
  });

  const resolved = outfitModel.resolveOutfitGarments(outfit, wardrobe);
  assert.equal(resolved.resolvedItems.length, 1);
  assert.equal(resolved.resolvedItems[0].id, 'w-1');
  assert.deepEqual(resolved.missingIds, ['w-deleted-1', 'w-deleted-2']);
  assert.equal(resolved.missingCount, 2);
  assert.equal(resolved.isComplete, false);
});

test('6. Legacy, missing, or corrupted storage data and write failures are handled safely without affecting other keys', async () => {
  assert.equal(storage.STORAGE_KEYS.SAVED_OUTFITS, '@stylestudio/savedOutfits');

  const emptyMem = createMemoryStorage();
  assert.deepEqual(await storage.loadSavedOutfits(emptyMem), []);

  const corruptMem = createMemoryStorage({
    [storage.STORAGE_KEYS.SAVED_OUTFITS]: '{corrupt-json',
  });
  assert.deepEqual(await storage.loadSavedOutfits(corruptMem), []);

  const failingMem = createMemoryStorage({}, { failWrites: true });
  const outfit = outfitModel.createOutfit({ name: 'Test', garmentIds: ['w-1'] });
  assert.equal(await storage.saveSavedOutfits([outfit], failingMem), false);

  // Isolation from wardrobeItems
  const isoMem = createMemoryStorage();
  const wItem = makeWardrobeItem('w-keep');
  await storage.saveWardrobeItems([wItem], isoMem);
  await storage.saveSavedOutfits([outfit], isoMem);
  await storage.saveSavedOutfits([], isoMem);
  assert.equal((await storage.loadWardrobeItems(isoMem)).length, 1);
});

test('7. No image URI or binary data is ever stored in persisted outfit records', async () => {
  const mem = createMemoryStorage();
  const outfitWithExtraMedia = outfitModel.createOutfit({
    id: 'o-no-media',
    name: 'Clean Metadata Look',
    garmentIds: ['w-1', 'w-2'],
    imageUri: 'file:///documents/stylestudio/media/wardrobe/w-1.jpg',
    thumbnailUri: 'file:///documents/stylestudio/media/thumbnails/w-1-thumb.jpg',
    base64: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
  });

  assert.equal('imageUri' in outfitWithExtraMedia, false);
  assert.equal('thumbnailUri' in outfitWithExtraMedia, false);
  assert.equal('base64' in outfitWithExtraMedia, false);

  await storage.saveSavedOutfits([outfitWithExtraMedia], mem);
  const rawStored = await mem.getItem(storage.STORAGE_KEYS.SAVED_OUTFITS);
  assert.ok(rawStored);
  assert.equal(rawStored.includes('file://'), false);
  assert.equal(rawStored.includes('data:image'), false);
  assert.equal(rawStored.includes('base64'), false);
});
