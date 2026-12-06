import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

// Stub native Expo modules & resolve Metro-style extensionless relative imports
// so real service modules run directly under `node --test`.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === '@react-native-async-storage/async-storage') {
      return {
        shortCircuit: true,
        url: 'data:text/javascript,export default { async getItem() { return null; }, async setItem() {}, async removeItem() {} };',
      };
    }

    if (specifier === 'expo-file-system') {
      return {
        shortCircuit: true,
        url:
          'data:text/javascript,' +
          encodeURIComponent(`
            export const Paths = {
              document: { uri: 'file:///documents/' },
              cache: { uri: 'file:///Library/Caches/' },
            };
            export class Directory {
              constructor(base, ...parts) {
                const root = (base && base.uri ? base.uri : String(base)).replace(/\\/+$/, '');
                this.uri = [root, ...parts].join('/');
              }
              create() {}
            }
            export class File {
              constructor(dirOrUri, name) {
                if (name !== undefined) {
                  const base = (dirOrUri && dirOrUri.uri ? dirOrUri.uri : String(dirOrUri)).replace(/\\/+$/, '');
                  this.uri = base + '/' + name;
                } else {
                  this.uri = String(dirOrUri);
                }
                this.exists = true;
              }
              async copy() {}
              async write() {}
              async base64() { return ''; }
              delete() {}
            }
          `),
      };
    }

    if (specifier === 'expo-image-manipulator') {
      return {
        shortCircuit: true,
        url:
          'data:text/javascript,' +
          encodeURIComponent(`
            export const SaveFormat = { JPEG: 'jpeg', PNG: 'png' };
            export const ImageManipulator = {
              manipulate() {
                return {
                  resize() {},
                  async renderAsync() {
                    return {
                      width: 1152,
                      height: 1536,
                      async saveAsync() {
                        return { uri: 'file:///Library/Caches/ImageManipulator/out.jpg', width: 1152, height: 1536 };
                      },
                    };
                  },
                };
              },
            };
          `),
      };
    }

    if (specifier === 'expo-image-picker') {
      return {
        shortCircuit: true,
        url:
          'data:text/javascript,' +
          encodeURIComponent(`
            export async function requestMediaLibraryPermissionsAsync() { return { granted: true }; }
            export async function requestCameraPermissionsAsync() { return { granted: true }; }
            export async function launchImageLibraryAsync() { return { canceled: true, assets: [] }; }
            export async function launchCameraAsync() { return { canceled: true, assets: [] }; }
          `),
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

const mediaStore = await import('../localMediaStore.js');
const inputService = await import('../imageInputService.js');
const preprocessor = await import('../imagePreprocessor.js');
const wardrobeModel = await import('../../../utils/wardrobeModel.js');
const localStorage = await import('../../../utils/localStorage.js');

const DOC_WARDROBE_1 = 'file:///documents/stylestudio/media/wardrobe/w-1.jpg';
const DOC_THUMB_1 = 'file:///documents/stylestudio/media/thumbnails/w-1-thumb.jpg';
const DOC_WARDROBE_2 = 'file:///documents/stylestudio/media/wardrobe/w-2.jpg';
const DOC_THUMB_2 = 'file:///documents/stylestudio/media/thumbnails/w-2-thumb.jpg';
const DOC_EXP_RESULT = 'file:///documents/stylestudio/media/experiments/exp-1.jpg';
const DOC_EXP_MASK = 'file:///documents/stylestudio/media/masks/exp-1-mask.png';

// ---------------------------------------------------------------------------
// 1. Wardrobe deletion safety
// ---------------------------------------------------------------------------

test('1a. Unreferenced wardrobe main image and thumbnail are eligible for deletion', () => {
  const target = { id: 'w-1', imageUri: DOC_WARDROBE_1, thumbnailUri: DOC_THUMB_1 };
  const plan = mediaStore.planSafeWardrobeDeletion(target, [target], []);

  assert.deepEqual(plan.urisToDelete, [DOC_WARDROBE_1, DOC_THUMB_1]);
  assert.deepEqual(plan.preservedReasons, []);
});

test('1b. Main image and thumbnail referenced by another wardrobe item are preserved', () => {
  const itemA = { id: 'w-1', imageUri: DOC_WARDROBE_1, thumbnailUri: DOC_THUMB_1 };
  const itemB = { id: 'w-2', imageUri: DOC_WARDROBE_1, thumbnailUri: DOC_THUMB_1 };

  const plan = mediaStore.planSafeWardrobeDeletion(itemA, [itemA, itemB], []);
  assert.deepEqual(plan.urisToDelete, []);
  assert.ok(plan.preservedReasons.includes('image_referenced_by_other_wardrobe_item'));
  assert.ok(plan.preservedReasons.includes('thumbnail_referenced_by_other_wardrobe_item'));
});

test('1c. Wardrobe main image referenced by a saved experiment (originalUri, workingUri, or resultUri) is preserved while unreferenced thumbnail is deleted', () => {
  const target = { id: 'w-1', imageUri: DOC_WARDROBE_1, thumbnailUri: DOC_THUMB_1 };

  for (const field of ['originalUri', 'workingUri', 'resultUri']) {
    const exp = {
      id: `exp-${field}`,
      sourceType: 'wardrobe',
      wardrobeItemId: 'w-1',
      originalUri: field === 'originalUri' ? DOC_WARDROBE_1 : DOC_WARDROBE_2,
      workingUri: field === 'workingUri' ? DOC_WARDROBE_1 : DOC_WARDROBE_2,
      resultUri: field === 'resultUri' ? DOC_WARDROBE_1 : DOC_EXP_RESULT,
    };

    const plan = mediaStore.planSafeWardrobeDeletion(target, [target], [exp]);
    assert.deepEqual(plan.urisToDelete, [DOC_THUMB_1]);
    assert.ok(plan.preservedReasons.includes('image_referenced_by_recolor_experiment'));
  }
});

// ---------------------------------------------------------------------------
// 2. Experiment deletion safety & backward compatibility
// ---------------------------------------------------------------------------

test('2a. planSafeExperimentDeletion remains backward-compatible with legacy 2-arg callers', () => {
  const exp = {
    id: 'exp-legacy',
    sourceAssetId: 'w-1',
    sourceType: 'wardrobe',
    wardrobeItemId: 'w-1',
    originalUri: DOC_WARDROBE_1,
    workingUri: DOC_WARDROBE_1,
    maskUri: DOC_EXP_MASK,
    resultUri: DOC_EXP_RESULT,
  };

  const plan = mediaStore.planSafeExperimentDeletion(exp, [exp]);
  assert.deepEqual(plan.urisToDelete, [DOC_EXP_RESULT, DOC_EXP_MASK]);
  assert.ok(plan.preservedReasons.includes('wardrobe_source_protected'));
  assert.ok(!plan.urisToDelete.includes(DOC_WARDROBE_1));
});

test('2b. Experiment deletion preserves images referenced by active wardrobe items', () => {
  const activeWardrobe = [{ id: 'w-1', imageUri: DOC_WARDROBE_1, thumbnailUri: DOC_THUMB_1 }];
  const exp = {
    id: 'exp-1',
    sourceAssetId: 'w-1',
    sourceType: 'wardrobe',
    wardrobeItemId: 'w-1',
    originalUri: DOC_WARDROBE_1,
    workingUri: DOC_WARDROBE_1,
    maskUri: DOC_EXP_MASK,
    resultUri: DOC_EXP_RESULT,
  };

  const plan = mediaStore.planSafeExperimentDeletion(exp, [exp], activeWardrobe);
  assert.deepEqual(plan.urisToDelete, [DOC_EXP_RESULT, DOC_EXP_MASK]);
  assert.ok(plan.preservedReasons.includes('wardrobe_source_protected'));
  assert.ok(!plan.urisToDelete.includes(DOC_WARDROBE_1));
});

test('2c. Orphaned former-wardrobe image is reclaimed when its final referencing experiment is deleted', () => {
  const exp1 = {
    id: 'exp-1',
    sourceAssetId: 'w-deleted',
    sourceType: 'wardrobe',
    wardrobeItemId: 'w-deleted',
    originalUri: DOC_WARDROBE_1,
    workingUri: DOC_WARDROBE_1,
    maskUri: DOC_EXP_MASK,
    resultUri: DOC_EXP_RESULT,
  };
  const exp2 = {
    ...exp1,
    id: 'exp-2',
    resultUri: 'file:///documents/stylestudio/media/experiments/exp-2.jpg',
    maskUri: 'file:///documents/stylestudio/media/masks/exp-2-mask.png',
  };

  // While exp2 still references DOC_WARDROBE_1, deleting exp1 must keep it
  const planFirst = mediaStore.planSafeExperimentDeletion(exp1, [exp1, exp2], []);
  assert.ok(!planFirst.urisToDelete.includes(DOC_WARDROBE_1));
  assert.ok(planFirst.preservedReasons.includes('original_referenced_by_other_experiment'));

  // Once exp2 is the final experiment and no wardrobe item references DOC_WARDROBE_1, reclaim it
  const planLast = mediaStore.planSafeExperimentDeletion(exp2, [exp2], []);
  assert.ok(planLast.urisToDelete.includes(DOC_WARDROBE_1));
  assert.ok(planLast.urisToDelete.includes(exp2.resultUri));
  assert.ok(planLast.urisToDelete.includes(exp2.maskUri));
});

// ---------------------------------------------------------------------------
// 3. Wardrobe photo import pipeline, thumbnailing & rollback
// ---------------------------------------------------------------------------

test('3a. Successful import persists normalized main JPEG + thumbnail and cleans temp cache files', async () => {
  const sourceUri = 'file:///var/mobile/DCIM/IMG_001.HEIC';
  const tempMain = 'file:///Library/Caches/ImageManipulator/main-tmp.jpg';
  const tempThumb = 'file:///Library/Caches/ImageManipulator/thumb-tmp.jpg';
  const cleaned = [];
  let thumbInputUri = null;

  const res = await inputService.finalizeWardrobePhotoAsset(
    { uri: sourceUri, width: 3024, height: 4032, mimeType: 'image/heic' },
    'gallery',
    {
      generateAssetId: () => 'wardrobe-test-1',
      preprocessGarmentImage: async (opts) => {
        assert.equal(opts.uri, sourceUri);
        assert.equal(opts.maxDimension, preprocessor.WARDROBE_MAIN_MAX_DIMENSION);
        assert.equal(opts.quality, preprocessor.WARDROBE_MAIN_JPEG_QUALITY);
        return { workingUri: tempMain, width: 1152, height: 1536 };
      },
      persistWardrobeImage: async (uri, assetId) => {
        assert.equal(uri, tempMain);
        return `file:///documents/stylestudio/media/wardrobe/${assetId}.jpg`;
      },
      generateWardrobeThumbnail: async (opts) => {
        thumbInputUri = opts.uri;
        return { workingUri: tempThumb, width: 360, height: 480 };
      },
      persistWardrobeThumbnail: async (uri, assetId) => {
        assert.equal(uri, tempThumb);
        return `file:///documents/stylestudio/media/thumbnails/${assetId}-thumb.jpg`;
      },
      cleanupTempFiles: (uris) => {
        cleaned.push(...uris);
        return uris.length;
      },
    }
  );

  assert.equal(res.status, 'ok');
  assert.equal(res.error, null);
  assert.equal(res.warning, null);
  assert.equal(res.asset.imageUri, 'file:///documents/stylestudio/media/wardrobe/wardrobe-test-1.jpg');
  assert.equal(res.asset.thumbnailUri, 'file:///documents/stylestudio/media/thumbnails/wardrobe-test-1-thumb.jpg');
  // Thumbnail must be generated from the normalized persistent JPEG, not the raw source
  assert.equal(thumbInputUri, res.asset.imageUri);
  // Temp files cleaned, source URI never touched
  assert.deepEqual(cleaned, [tempMain, tempThumb]);
  assert.ok(!cleaned.includes(sourceUri));
});

test('3b. Thumbnail generation failure does not invalidate the persistent main image', async () => {
  const sourceUri = 'file:///var/mobile/DCIM/IMG_002.jpg';
  const tempMain = 'file:///Library/Caches/ImageManipulator/main-tmp-2.jpg';
  const cleaned = [];

  const res = await inputService.finalizeWardrobePhotoAsset(
    { uri: sourceUri, width: 1200, height: 1600, mimeType: 'image/jpeg' },
    'camera',
    {
      generateAssetId: () => 'wardrobe-test-2',
      preprocessGarmentImage: async () => ({ workingUri: tempMain, width: 1200, height: 1600 }),
      persistWardrobeImage: async (_uri, assetId) =>
        `file:///documents/stylestudio/media/wardrobe/${assetId}.jpg`,
      generateWardrobeThumbnail: async () => {
        throw new Error('Thumbnail decode error');
      },
      cleanupTempFiles: (uris) => {
        cleaned.push(...uris);
        return uris.length;
      },
    }
  );

  assert.equal(res.status, 'ok');
  assert.equal(res.asset.imageUri, 'file:///documents/stylestudio/media/wardrobe/wardrobe-test-2.jpg');
  assert.equal(res.asset.thumbnailUri, null);
  assert.ok(typeof res.warning === 'string' && res.warning.length > 0);
  assert.deepEqual(cleaned, [tempMain]);
  assert.ok(!cleaned.includes(sourceUri));
});

test('3c. Failed import rolls back created persistent files, cleans temp files, and never deletes original source', async () => {
  const sourceUri = 'file:///documents/stylestudio/media/experiments/existing-source.jpg';
  const tempMain = 'file:///Library/Caches/ImageManipulator/main-tmp-3.jpg';
  const badNonPersistentUri = 'file:///Library/Caches/stylestudio/bad-copy.jpg';
  const cleaned = [];

  const res = await inputService.importWardrobePhotoFromUri(
    { uri: sourceUri, width: 1000, height: 1400, mimeType: 'image/jpeg' },
    {
      generateAssetId: () => 'wardrobe-test-3',
      preprocessGarmentImage: async () => ({ workingUri: tempMain, width: 1000, height: 1400 }),
      persistWardrobeImage: async () => badNonPersistentUri,
      cleanupTempFiles: (uris) => {
        cleaned.push(...uris);
        return uris.length;
      },
    }
  );

  assert.equal(res.status, 'error');
  assert.equal(res.asset, null);
  assert.ok(cleaned.includes(badNonPersistentUri));
  assert.ok(cleaned.includes(tempMain));
  assert.ok(!cleaned.includes(sourceUri));
});

// ---------------------------------------------------------------------------
// 4. Phase 1 fixes, persistent-URI validation & prepareWardrobeGarmentRef
// ---------------------------------------------------------------------------

test('4a. Cache/temporary URIs and near-zero dimensions are rejected; valid persistent URIs pass', () => {
  assert.equal(
    mediaStore.isPersistentDocumentUri('file:///documents/stylestudio/media/wardrobe/a.jpg'),
    true
  );
  assert.equal(
    mediaStore.isPersistentDocumentUri('file:///Library/Caches/ImageManipulator/a.jpg'),
    false
  );

  // Cache URI rejected by wardrobe model
  assert.equal(
    wardrobeModel.createWardrobeItem({
      assetId: 'a-1',
      imageUri: 'file:///Library/Caches/ImageManipulator/temp.jpg',
      width: 1000,
      height: 1200,
      category: 'tops',
      garmentType: 'Shirt',
      mainColor: { hex: '#F5F0E8' },
    }),
    null
  );

  // Near-zero fractional dimensions rejected (0.1 and 0.49 must not round to 0)
  assert.equal(
    wardrobeModel.createWardrobeItem({
      assetId: 'a-2',
      imageUri: DOC_WARDROBE_1,
      width: 0.1,
      height: 1200,
      category: 'tops',
      garmentType: 'Shirt',
      mainColor: { hex: '#F5F0E8' },
    }),
    null
  );
  assert.equal(
    wardrobeModel.createWardrobeItem({
      assetId: 'a-3',
      imageUri: DOC_WARDROBE_1,
      width: 1000,
      height: 0.49,
      category: 'tops',
      garmentType: 'Shirt',
      mainColor: { hex: '#F5F0E8' },
    }),
    null
  );

  // Existing Phase 1 persistent document URI remains valid in sanitizeWardrobeItems
  const validItem = wardrobeModel.createWardrobeItem({
    assetId: 'a-4',
    imageUri: DOC_WARDROBE_1,
    thumbnailUri: DOC_THUMB_1,
    width: 1152,
    height: 1536,
    category: 'outerwear',
    garmentType: 'Blazer',
    mainColor: { hex: '#604638' },
  });
  assert.ok(validItem);
  assert.equal(localStorage.sanitizeWardrobeItems([validItem]).length, 1);
});

test('4b. prepareWardrobeGarmentRef reads imageUri primarily and supports originalUri fallback', async () => {
  const fromImageUri = await inputService.prepareWardrobeGarmentRef(
    {
      id: 'w-1',
      assetId: 'garment-w-1',
      imageUri: DOC_WARDROBE_1,
      width: 1152,
      height: 1536,
    },
    {
      preprocessGarmentImage: async ({ uri, width, height }) => ({
        workingUri: uri,
        width,
        height,
      }),
    }
  );
  assert.equal(fromImageUri.status, 'ok');
  assert.equal(fromImageUri.asset.originalUri, DOC_WARDROBE_1);
  assert.equal(fromImageUri.asset.wardrobeItemId, 'w-1');
  assert.equal(fromImageUri.asset.source, 'wardrobe');

  const fromLegacyOriginal = await inputService.prepareWardrobeGarmentRef(
    {
      id: 'w-legacy',
      originalUri: DOC_WARDROBE_2,
      width: 900,
      height: 1200,
    },
    {
      preprocessGarmentImage: async ({ uri, width, height }) => ({
        workingUri: uri,
        width,
        height,
      }),
    }
  );
  assert.equal(fromLegacyOriginal.status, 'ok');
  assert.equal(fromLegacyOriginal.asset.originalUri, DOC_WARDROBE_2);
});

test('4c. Synchronous ref-backed update pattern (MainTabShell handleUpdateWardrobeItem) returns deterministic booleans across rapid calls', () => {
  // Mirrors MainTabShell.handleUpdateWardrobeItem without mutating inside a React updater
  let state = [
    wardrobeModel.createWardrobeItem({
      id: 'w-sync-1',
      assetId: 'a-sync-1',
      imageUri: DOC_WARDROBE_1,
      width: 1152,
      height: 1536,
      category: 'tops',
      garmentType: 'Knit',
      mainColor: { hex: '#604638' },
    }),
  ];
  const ref = { current: state };
  const persisted = [];

  const handleUpdate = (itemId, patch) => {
    const prev = ref.current;
    const idx = prev.findIndex((i) => i.id === itemId);
    if (idx === -1) return false;
    const updated = wardrobeModel.updateWardrobeItem(prev[idx], patch);
    if (!updated) return false;
    const next = [...prev];
    next[idx] = updated;
    ref.current = next;
    state = next;
    persisted.push(next);
    return true;
  };

  assert.equal(handleUpdate('w-sync-1', { brand: 'Studio A' }), true);
  assert.equal(handleUpdate('w-sync-1', { notes: 'Cashmere' }), true);
  assert.equal(handleUpdate('missing-id', { brand: 'X' }), false);
  assert.equal(handleUpdate('w-sync-1', { width: 0.1 }), false);
  assert.equal(state[0].brand, 'Studio A');
  assert.equal(state[0].notes, 'Cashmere');
  assert.equal(persisted.length, 2);
});
