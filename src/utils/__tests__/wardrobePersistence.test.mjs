import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

// Lightweight ESM loader hooks so Metro-style extensionless relative imports
// and the native AsyncStorage default import work directly under `node --test`
// without installing any test framework packages.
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

const taxonomy = await import('../../data/wardrobeTaxonomy.js');
const model = await import('../wardrobeModel.js');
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

function makeValidInput(overrides = {}) {
  return {
    assetId: 'garment-1001',
    imageUri: 'file:///documents/stylestudio/media/wardrobe/garment-1001.jpg',
    width: 1152,
    height: 1536,
    category: 'outerwear',
    garmentType: 'Tailored Trench',
    mainColor: { hex: '#604638' },
    ...overrides,
  };
}

test('1. Wardrobe taxonomy defines all 7 stable categories with display labels', () => {
  assert.deepEqual(taxonomy.WARDROBE_CATEGORY_IDS, [
    'tops',
    'bottoms',
    'dresses',
    'outerwear',
    'shoes',
    'bags',
    'accessories',
  ]);
  assert.equal(taxonomy.getWardrobeCategoryLabel('outerwear'), 'Outerwear');
  assert.equal(taxonomy.getWardrobeCategoryLabel('ACCESSORIES'), 'Accessories');
  assert.equal(taxonomy.isValidWardrobeCategory('dresses'), true);
  assert.equal(taxonomy.isValidWardrobeCategory('unknown'), false);
});

test('2. Valid wardrobe item creation normalizes required & optional fields and allows custom garmentType', () => {
  const item = model.createWardrobeItem(
    makeValidInput({
      category: 'OUTERWEAR',
      garmentType: 'Custom Double-Breasted Cape',
      mainColor: { hex: '#792f3d' },
      title: '  Autumn Statement Cape  ',
      thumbnailUri: 'file:///documents/stylestudio/media/thumbnails/garment-1001.jpg',
      subcategory: 'Tailoring',
      secondaryColors: [{ hex: '#f5f0e8', name: 'Ivory' }, { hex: '#F5F0E8' }, 'invalid'],
      brand: '  Atelier Studio  ',
      notes: '  Dry clean only  ',
      tags: [' Evening ', 'capsule', 'CAPSULE', ''],
      seasons: ['Autumn', 'WINTER', 'invalid-season'],
      sourceType: 'camera',
    })
  );

  assert.ok(item);
  assert.equal(item.schemaVersion, 1);
  assert.ok(item.id.startsWith('wardrobe-'));
  assert.equal(item.category, 'outerwear');
  assert.equal(item.garmentType, 'Custom Double-Breasted Cape');
  assert.equal(item.mainColor.hex, '#792F3D');
  assert.ok(item.mainColor.name.length > 0);
  assert.ok(['warm', 'cool', 'neutral'].includes(item.mainColor.temperature));
  assert.equal(typeof item.mainColor.isNeutral, 'boolean');
  assert.equal(item.isFavorite, false);
  assert.ok(!Number.isNaN(Date.parse(item.createdAt)));
  assert.equal(item.updatedAt, item.createdAt);
  assert.equal(item.title, 'Autumn Statement Cape');
  assert.equal(item.brand, 'Atelier Studio');
  assert.equal(item.notes, 'Dry clean only');
  assert.deepEqual(item.secondaryColors, [{ hex: '#F5F0E8', name: 'Ivory' }]);
  assert.deepEqual(item.tags, ['evening', 'capsule']);
  assert.deepEqual(item.seasons, ['autumn', 'winter']);
  assert.equal(item.sourceType, 'camera');
  assert.equal(model.getGarmentDisplayTitle(item), 'Autumn Statement Cape');

  const untitled = model.createWardrobeItem(makeValidInput({ title: '' }));
  assert.equal(
    model.getGarmentDisplayTitle(untitled),
    `${untitled.mainColor.name} Tailored Trench`
  );
});

test('3. Invalid or malformed wardrobe items are rejected without fabricating URIs or dimensions', () => {
  assert.equal(model.createWardrobeItem(null), null);
  assert.equal(model.createWardrobeItem(makeValidInput({ imageUri: '' })), null);
  assert.equal(
    model.createWardrobeItem(
      makeValidInput({ imageUri: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==' })
    ),
    null
  );
  assert.equal(model.createWardrobeItem(makeValidInput({ assetId: '   ' })), null);
  assert.equal(model.createWardrobeItem(makeValidInput({ width: 0 })), null);
  assert.equal(model.createWardrobeItem(makeValidInput({ height: -100 })), null);
  assert.equal(model.createWardrobeItem(makeValidInput({ width: undefined })), null);
  assert.equal(model.createWardrobeItem(makeValidInput({ category: 'hats' })), null);
  assert.equal(model.createWardrobeItem(makeValidInput({ garmentType: '   ' })), null);
  assert.equal(model.createWardrobeItem(makeValidInput({ mainColor: { hex: 'not-a-hex' } })), null);
  assert.equal(model.createWardrobeItem(makeValidInput({ isFavorite: 'yes' })), null);
});

test('4. sanitizeWardrobeItems drops malformed/base64 entries, deduplicates IDs, and keeps valid records', () => {
  const validA = model.createWardrobeItem(makeValidInput({ id: 'w-1' }));
  const validB = model.createWardrobeItem(
    makeValidInput({ id: 'w-2', category: 'shoes', garmentType: 'Loafers' })
  );

  const sanitized = storage.sanitizeWardrobeItems([
    validA,
    { ...validA, garmentType: 'Duplicate Should Be Dropped' },
    null,
    { id: 'bad-no-uri', assetId: 'a', width: 500, height: 500, category: 'tops', garmentType: 'Tee', mainColor: { hex: '#252525' }, createdAt: validA.createdAt, updatedAt: validA.updatedAt },
    { ...validB, id: 'bad-base64', imageUri: 'DATA:image/png;base64,AAAA' },
    { ...validB, id: 'bad-missing-ts', createdAt: '' },
    validB,
  ]);

  assert.equal(sanitized.length, 2);
  assert.deepEqual(
    sanitized.map((i) => i.id),
    ['w-1', 'w-2']
  );
  assert.equal(sanitized[0].garmentType, 'Tailored Trench');
  assert.deepEqual(storage.sanitizeWardrobeItems('corrupted'), []);
});

test('5. Create, update, delete, and favorite toggle preserve invariants and persist cleanly', async () => {
  const mem = createMemoryStorage();
  const item = model.createWardrobeItem(
    makeValidInput({
      id: 'w-crud-1',
      createdAt: '2026-12-01T10:00:00.000Z',
      updatedAt: '2026-12-01T10:00:00.000Z',
    })
  );

  const saved = await storage.saveWardrobeItems([item], mem);
  assert.equal(saved, true);

  const loaded = await storage.loadWardrobeItems(mem);
  assert.equal(loaded.length, 1);
  assert.equal(loaded[0].id, 'w-crud-1');

  // Update valid fields; id and createdAt stay immutable, updatedAt advances
  const updated = model.updateWardrobeItem(loaded[0], {
    id: 'attempted-id-change',
    createdAt: '1999-01-01T00:00:00.000Z',
    brand: 'Max Mara',
    notes: 'Tailored sleeves',
  });
  assert.ok(updated);
  assert.equal(updated.id, 'w-crud-1');
  assert.equal(updated.createdAt, '2026-12-01T10:00:00.000Z');
  assert.ok(Date.parse(updated.updatedAt) > Date.parse(updated.createdAt));
  assert.equal(updated.brand, 'Max Mara');

  // Invalid patch rejected
  assert.equal(model.updateWardrobeItem(updated, { category: 'invalid' }), null);
  assert.equal(
    model.updateWardrobeItem(updated, { imageUri: 'data:image/jpeg;base64,123' }),
    null
  );

  // Favorite toggle flips boolean and advances updatedAt
  const favOn = model.toggleWardrobeItemFavorite(updated);
  assert.equal(favOn.isFavorite, true);
  assert.ok(Date.parse(favOn.updatedAt) > Date.parse(updated.updatedAt));
  const favOff = model.toggleWardrobeItemFavorite(favOn);
  assert.equal(favOff.isFavorite, false);

  // Delete persistence
  await storage.saveWardrobeItems([], mem);
  assert.deepEqual(await storage.loadWardrobeItems(mem), []);
});

test('6. Search, category/favorite/season filtering, and sorting work reliably', () => {
  const items = [
    model.createWardrobeItem(
      makeValidInput({
        id: 'w-a',
        category: 'outerwear',
        garmentType: 'Wool Coat',
        mainColor: { hex: '#604638', name: 'Espresso' },
        brand: 'Toteme',
        tags: ['winter', 'tailored'],
        seasons: ['winter'],
        isFavorite: true,
        createdAt: '2026-12-01T09:00:00.000Z',
        updatedAt: '2026-12-01T09:00:00.000Z',
      })
    ),
    model.createWardrobeItem(
      makeValidInput({
        id: 'w-b',
        category: 'tops',
        garmentType: 'Silk Blouse',
        mainColor: { hex: '#F5F0E8', name: 'Ivory' },
        brand: 'Loro Piana',
        tags: ['office', 'capsule'],
        seasons: ['spring', 'summer'],
        isFavorite: false,
        createdAt: '2026-12-03T09:00:00.000Z',
        updatedAt: '2026-12-03T09:00:00.000Z',
      })
    ),
    model.createWardrobeItem(
      makeValidInput({
        id: 'w-c',
        category: 'bags',
        garmentType: 'Structured Tote',
        mainColor: { hex: '#792F3D', name: 'Burgundy' },
        brand: 'Celine',
        tags: ['office', 'leather'],
        seasons: ['autumn', 'winter'],
        isFavorite: true,
        createdAt: '2026-12-02T09:00:00.000Z',
        updatedAt: '2026-12-02T09:00:00.000Z',
      })
    ),
  ];

  // Category filter
  assert.deepEqual(
    model.filterWardrobeItems(items, { category: 'tops' }).map((i) => i.id),
    ['w-b']
  );

  // Favorites filter
  assert.deepEqual(
    model.filterWardrobeItems(items, { favoritesOnly: true }).map((i) => i.id),
    ['w-a', 'w-c']
  );

  // Combined season + search query
  assert.deepEqual(
    model
      .filterWardrobeItems(items, { season: 'winter', query: 'office burgundy' })
      .map((i) => i.id),
    ['w-c']
  );

  // Sorting (non-mutating)
  assert.deepEqual(
    model.sortWardrobeItems(items, taxonomy.WARDROBE_SORT_OPTIONS.NEWEST).map((i) => i.id),
    ['w-b', 'w-c', 'w-a']
  );
  assert.deepEqual(
    model.sortWardrobeItems(items, taxonomy.WARDROBE_SORT_OPTIONS.OLDEST).map((i) => i.id),
    ['w-a', 'w-c', 'w-b']
  );
  assert.deepEqual(
    model.sortWardrobeItems(items, taxonomy.WARDROBE_SORT_OPTIONS.CATEGORY).map((i) => i.id),
    ['w-b', 'w-a', 'w-c']
  );
  assert.deepEqual(
    model.sortWardrobeItems(items, taxonomy.WARDROBE_SORT_OPTIONS.TITLE_ASC).map((i) => i.id),
    ['w-c', 'w-a', 'w-b']
  );
});

test('7. Backward compatibility with missing, empty, or corrupted wardrobe key and write failure handling', async () => {
  const emptyMem = createMemoryStorage();
  assert.deepEqual(await storage.loadWardrobeItems(emptyMem), []);

  const corruptMem = createMemoryStorage({
    [storage.STORAGE_KEYS.WARDROBE_ITEMS]: '{not-valid-json',
  });
  assert.deepEqual(await storage.loadWardrobeItems(corruptMem), []);

  const failingMem = createMemoryStorage({}, { failWrites: true });
  const ok = await storage.saveWardrobeItems([model.createWardrobeItem(makeValidInput())], failingMem);
  assert.equal(ok, false);
});

test('8. Existing Color Studio storage keys and behavior remain completely unchanged and isolated', async () => {
  assert.equal(storage.STORAGE_KEYS.SAVED_COLOR_MATCHES, '@stylestudio/savedColorMatches');
  assert.equal(storage.STORAGE_KEYS.PERSONAL_COLOR_PROFILE, '@stylestudio/personalColorProfile');
  assert.equal(storage.STORAGE_KEYS.RECOLOR_EXPERIMENTS, '@stylestudio/recolorExperiments');
  assert.equal(storage.STORAGE_KEYS.WARDROBE_ITEMS, '@stylestudio/wardrobeItems');

  const mem = createMemoryStorage();

  const colorMatch = {
    id: 'cm-1',
    colors: [
      { id: 'c1', name: 'Ivory', hex: '#f5f0e8' },
      { id: 'c2', name: 'Burgundy', hex: '#792f3d' },
    ],
    score: 92,
    label: 'Editorial Contrast',
  };
  const profile = {
    schemaVersion: 1,
    source: 'self_assessment',
    answers: { undertone: 'warm', skinDepth: 'medium' },
    updatedAt: '2026-12-05T12:00:00.000Z',
    syncStatus: 'local_only',
  };
  const experiment = {
    id: 'recolor-1',
    sourceAssetId: 'garment-1',
    sourceType: 'gallery',
    originalUri: 'file:///documents/stylestudio/media/originals/garment-1.jpg',
    workingUri: 'file:///documents/stylestudio/media/originals/garment-1.jpg',
    resultUri: 'file:///documents/stylestudio/media/experiments/recolor-1.jpg',
    targetHex: '#792f3d',
    targetColorName: 'Burgundy',
    width: 1000,
    height: 1333,
    createdAt: '2026-12-05T12:00:00.000Z',
  };

  await storage.saveJson(storage.STORAGE_KEYS.SAVED_COLOR_MATCHES, [colorMatch], mem);
  await storage.saveJson(storage.STORAGE_KEYS.PERSONAL_COLOR_PROFILE, profile, mem);
  await storage.saveJson(storage.STORAGE_KEYS.RECOLOR_EXPERIMENTS, [experiment], mem);

  // Writing and deleting wardrobe items must not touch Color Studio keys
  const wardrobeItem = model.createWardrobeItem(makeValidInput({ id: 'w-iso-1' }));
  await storage.saveWardrobeItems([wardrobeItem], mem);
  await storage.saveWardrobeItems([], mem);

  const restoredMatches = storage.sanitizeSavedColorMatches(
    await storage.loadJson(storage.STORAGE_KEYS.SAVED_COLOR_MATCHES, [], mem)
  );
  const restoredProfile = storage.sanitizePersonalColorProfile(
    await storage.loadJson(storage.STORAGE_KEYS.PERSONAL_COLOR_PROFILE, null, mem)
  );
  const restoredExperiments = storage.sanitizeRecolorExperiments(
    await storage.loadJson(storage.STORAGE_KEYS.RECOLOR_EXPERIMENTS, [], mem)
  );

  assert.equal(restoredMatches.length, 1);
  assert.equal(restoredMatches[0].id, 'cm-1');
  assert.equal(restoredProfile.answers.undertone, 'warm');
  assert.equal(restoredExperiments.length, 1);
  assert.equal(restoredExperiments[0].targetHex, '#792F3D');
});

test('9. Optional sleeveLength and garmentLength normalize safely and stay backward-compatible with legacy items', async () => {
  assert.equal(model.WARDROBE_SCHEMA_VERSION, 1);
  assert.deepEqual(taxonomy.WARDROBE_SLEEVE_LENGTH_IDS, [
    'sleeveless',
    'spaghetti_straps',
    'short',
    'three_quarter',
    'long',
    'off_shoulder',
    'strapless',
  ]);
  assert.deepEqual(taxonomy.WARDROBE_TOP_LENGTH_IDS, [
    'cropped',
    'regular',
    'longline',
  ]);

  // Legacy saved item without sleeveLength / garmentLength loads cleanly with nulls
  const legacyRecord = {
    id: 'w-legacy-1',
    schemaVersion: 1,
    assetId: 'garment-legacy',
    imageUri: 'file:///documents/stylestudio/media/wardrobe/legacy.jpg',
    width: 1000,
    height: 1400,
    category: 'tops',
    garmentType: 'Blouse',
    mainColor: { hex: '#F5F0E8', name: 'Ivory', temperature: 'warm', isNeutral: true },
    isFavorite: false,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
  };
  const mem = createMemoryStorage({
    [storage.STORAGE_KEYS.WARDROBE_ITEMS]: JSON.stringify([legacyRecord]),
  });
  const loaded = await storage.loadWardrobeItems(mem);
  assert.equal(loaded.length, 1);
  assert.equal(loaded[0].id, 'w-legacy-1');
  assert.equal(loaded[0].sleeveLength, null);
  assert.equal(loaded[0].garmentLength, null);

  // Valid values normalize cleanly and persist through unrelated edits
  const top = model.createWardrobeItem(
    makeValidInput({
      category: 'tops',
      garmentType: 'Blouse',
      sleeveLength: 'SLEEVELESS',
      garmentLength: 'CROPPED',
    })
  );
  assert.equal(top.sleeveLength, 'sleeveless');
  assert.equal(top.garmentLength, 'cropped');

  const edited = model.updateWardrobeItem(top, { brand: 'Theory', isFavorite: true });
  assert.equal(edited.sleeveLength, 'sleeveless');
  assert.equal(edited.garmentLength, 'cropped');
  assert.equal(edited.brand, 'Theory');

  // Invalid values safely normalize to null without rejecting the item
  const withInvalidMeta = model.createWardrobeItem(
    makeValidInput({
      category: 'tops',
      garmentType: 'Shirt',
      sleeveLength: 'cap_bell_invalid',
      garmentLength: 'floor_length_invalid',
    })
  );
  assert.ok(withInvalidMeta);
  assert.equal(withInvalidMeta.sleeveLength, null);
  assert.equal(withInvalidMeta.garmentLength, null);
});

test('10. Expanded taxonomy types, Sneakers preservation, and multiple additional colors persist cleanly', async () => {
  const topsTypes = taxonomy.WARDROBE_CATEGORY_MAP.tops.suggestedTypes;
  const bottomsTypes = taxonomy.WARDROBE_CATEGORY_MAP.bottoms.suggestedTypes;
  const shoesTypes = taxonomy.WARDROBE_CATEGORY_MAP.shoes.suggestedTypes;

  assert.ok(topsTypes.includes('Fleece / Sweatshirt'));
  assert.ok(bottomsTypes.includes('Joggers / Sweatpants'));
  assert.ok(bottomsTypes.includes('Capri / Long Shorts'));
  // Existing Sneakers preserved without duplicates
  assert.equal(shoesTypes.filter((t) => t === 'Sneakers').length, 1);

  // Create item with new type + multiple additional colors (deduped & capped at 3)
  const fleece = model.createWardrobeItem(
    makeValidInput({
      id: 'w-fleece-1',
      category: 'tops',
      garmentType: 'Fleece / Sweatshirt',
      mainColor: { hex: '#31363A', name: 'Slate' },
      secondaryColors: ['#F4F1EC', '#8C9685', '#f4f1ec', '#B9B5AE', '#792F3D'],
    })
  );
  assert.ok(fleece);
  assert.equal(fleece.garmentType, 'Fleece / Sweatshirt');
  assert.deepEqual(
    fleece.secondaryColors.map((c) => c.hex),
    ['#F4F1EC', '#8C9685', '#B9B5AE']
  );

  // Persistence round trip preserves new types alongside legacy records
  const joggers = model.createWardrobeItem(
    makeValidInput({
      id: 'w-joggers-1',
      category: 'bottoms',
      garmentType: 'Joggers / Sweatpants',
    })
  );
  const capri = model.createWardrobeItem(
    makeValidInput({
      id: 'w-capri-1',
      category: 'bottoms',
      garmentType: 'Capri / Long Shorts',
    })
  );

  const mem = createMemoryStorage();
  assert.equal(await storage.saveWardrobeItems([fleece, joggers, capri], mem), true);
  const restored = await storage.loadWardrobeItems(mem);
  assert.equal(restored.length, 3);
  assert.equal(restored[0].garmentType, 'Fleece / Sweatshirt');
  assert.equal(restored[0].secondaryColors.length, 3);
  assert.equal(restored[1].garmentType, 'Joggers / Sweatpants');
  assert.equal(restored[2].garmentType, 'Capri / Long Shorts');
});

test('11. Optional fit and styleTags normalize safely and stay backward-compatible with legacy records', async () => {
  // Legacy record without fit or styleTags loads with safe defaults
  const legacyRecord = {
    id: 'w-legacy-fit',
    schemaVersion: 1,
    assetId: 'wardrobe-legacy-fit',
    imageUri: makeValidInput().imageUri,
    width: 1000,
    height: 1200,
    category: 'tops',
    garmentType: 'T-Shirt',
    mainColor: { hex: '#F5F0E8', name: 'Ivory', temperature: 'warm', isNeutral: true },
    secondaryColors: [{ hex: '#233044', name: 'Navy' }],
    isFavorite: false,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
  };

  const mem = createMemoryStorage({
    [storage.STORAGE_KEYS.WARDROBE_ITEMS]: JSON.stringify([legacyRecord]),
  });
  const loadedLegacy = await storage.loadWardrobeItems(mem);
  assert.equal(loadedLegacy.length, 1);
  assert.equal(loadedLegacy[0].fit, null);
  assert.deepEqual(loadedLegacy[0].styleTags, []);
  assert.equal(loadedLegacy[0].secondaryColors.length, 1);

  // New item with fit + styleTags (deduplicated, capped at 3, invalid values dropped)
  const item = model.createWardrobeItem(
    makeValidInput({
      id: 'w-fit-style-1',
      category: 'tops',
      garmentType: 'Fleece / Sweatshirt',
      fit: 'OVERSIZED',
      styleTags: ['Streetwear', 'sporty', 'invalid-tag', 'STREETWEAR', 'casual', 'elegant'],
    })
  );
  assert.ok(item);
  assert.equal(item.fit, 'oversized');
  assert.deepEqual(item.styleTags, ['streetwear', 'sporty', 'casual']);

  assert.equal(await storage.saveWardrobeItems([item], mem), true);
  const restored = await storage.loadWardrobeItems(mem);
  assert.equal(restored[0].fit, 'oversized');
  assert.deepEqual(restored[0].styleTags, ['streetwear', 'sporty', 'casual']);
});

test('12. searchWardrobeItems matches fit, styleTags, sleeveLength, garmentLength, display phrases, and secondaryColors[].hex', () => {
  const richTop = model.createWardrobeItem(
    makeValidInput({
      id: 'w-search-rich',
      category: 'tops',
      garmentType: 'Blouse',
      mainColor: { hex: '#F5F0E8', name: 'Ivory' },
      secondaryColors: [{ hex: '#792F3D', name: 'Burgundy' }],
      fit: 'relaxed',
      styleTags: ['old-money', 'classic'],
      sleeveLength: 'three_quarter',
      garmentLength: 'cropped',
    })
  );
  const regularLongTop = model.createWardrobeItem(
    makeValidInput({
      id: 'w-search-regular-long',
      category: 'tops',
      garmentType: 'Shirt',
      mainColor: { hex: '#D5C5B2', name: 'Sand' },
      secondaryColors: [],
      fit: 'regular',
      sleeveLength: 'long',
      garmentLength: 'regular',
    })
  );
  const legacyBottom = model.createWardrobeItem(
    makeValidInput({
      id: 'w-search-legacy',
      category: 'bottoms',
      garmentType: 'Trousers',
      mainColor: { hex: '#252525', name: 'Charcoal' },
      secondaryColors: [],
    })
  );
  const items = [richTop, regularLongTop, legacyBottom];

  // Fit (raw + display phrase)
  assert.deepEqual(
    model.searchWardrobeItems(items, 'relaxed').map((i) => i.id),
    ['w-search-rich']
  );
  assert.deepEqual(
    model.searchWardrobeItems(items, 'Relaxed Fit').map((i) => i.id),
    ['w-search-rich']
  );

  // Style tags: raw ID and human-readable label
  assert.deepEqual(
    model.searchWardrobeItems(items, 'old-money').map((i) => i.id),
    ['w-search-rich']
  );
  assert.deepEqual(
    model.searchWardrobeItems(items, 'old money').map((i) => i.id),
    ['w-search-rich']
  );

  // Sleeve length: raw ID, taxonomy label, and display phrases
  assert.deepEqual(
    model.searchWardrobeItems(items, 'three_quarter').map((i) => i.id),
    ['w-search-rich']
  );
  assert.deepEqual(
    model.searchWardrobeItems(items, 'three-quarter').map((i) => i.id),
    ['w-search-rich']
  );
  assert.deepEqual(
    model.searchWardrobeItems(items, 'Three-quarter Sleeve').map((i) => i.id),
    ['w-search-rich']
  );
  assert.deepEqual(
    model.searchWardrobeItems(items, 'Long Sleeve').map((i) => i.id),
    ['w-search-regular-long']
  );

  // Garment length: raw ID and display phrases
  assert.deepEqual(
    model.searchWardrobeItems(items, 'cropped').map((i) => i.id),
    ['w-search-rich']
  );
  assert.deepEqual(
    model.searchWardrobeItems(items, 'Cropped Length').map((i) => i.id),
    ['w-search-rich']
  );
  assert.deepEqual(
    model.searchWardrobeItems(items, 'Regular Length').map((i) => i.id),
    ['w-search-regular-long']
  );

  // Items with null metadata must not match suffix words
  assert.deepEqual(
    model.searchWardrobeItems([legacyBottom], 'length'),
    []
  );
  assert.deepEqual(
    model.searchWardrobeItems([legacyBottom], 'sleeve'),
    []
  );
  assert.deepEqual(
    model.searchWardrobeItems([legacyBottom], 'fit'),
    []
  );

  // Secondary color HEX (case-insensitive)
  assert.deepEqual(
    model.searchWardrobeItems(items, '#792f3d').map((i) => i.id),
    ['w-search-rich']
  );

  // Legacy record without optional metadata remains searchable safely
  assert.deepEqual(
    model.searchWardrobeItems(items, 'trousers').map((i) => i.id),
    ['w-search-legacy']
  );
});
