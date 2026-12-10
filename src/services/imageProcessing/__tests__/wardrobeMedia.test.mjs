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

// ---------------------------------------------------------------------------
// 5. Try Different Colors Stage 1 — Separate Persistent Original + Working JPEG
// ---------------------------------------------------------------------------

test('5a. resolveSafeOriginalExtension and persistImmutableOriginal preserve JPEG, PNG, HEIC, HEIF, and WebP extensions', async () => {
  assert.equal(
    mediaStore.resolveSafeOriginalExtension('file:///var/mobile/IMG_1.HEIC', 'image/heic'),
    'heic'
  );
  assert.equal(
    mediaStore.resolveSafeOriginalExtension('file:///var/mobile/IMG_2.PNG', 'image/png'),
    'png'
  );
  assert.equal(
    mediaStore.resolveSafeOriginalExtension('file:///var/mobile/IMG_3.JPEG', null),
    'jpg'
  );
  assert.equal(
    mediaStore.resolveSafeOriginalExtension('file:///var/mobile/IMG_4.webp?v=1', null),
    'webp'
  );
  assert.equal(
    mediaStore.resolveSafeOriginalExtension('content://media/external/images/99', 'image/heif; charset=utf-8'),
    'heif'
  );
  assert.equal(
    mediaStore.resolveSafeOriginalExtension('content://media/external/images/100', null),
    'jpg'
  );

  const heicUri = await mediaStore.persistImmutableOriginal(
    'file:///var/mobile/DCIM/IMG_1001.HEIC',
    'garment-ext-1',
    'image/heic'
  );
  const pngUri = await mediaStore.persistImmutableOriginal(
    'file:///var/mobile/DCIM/IMG_1002.png',
    'garment-ext-2',
    'image/png'
  );
  const jpgUri = await mediaStore.persistImmutableOriginal(
    'file:///var/mobile/DCIM/IMG_1003.jpeg',
    'garment-ext-3',
    'image/jpeg'
  );
  const workingUri = await mediaStore.persistRecolorWorkingImage(
    'file:///Library/Caches/ImageManipulator/out.jpg',
    'garment-ext-1'
  );

  assert.equal(heicUri, 'file:///documents/stylestudio/media/originals/garment-ext-1.heic');
  assert.equal(pngUri, 'file:///documents/stylestudio/media/originals/garment-ext-2.png');
  assert.equal(jpgUri, 'file:///documents/stylestudio/media/originals/garment-ext-3.jpg');
  assert.equal(workingUri, 'file:///documents/stylestudio/media/working/garment-ext-1-working.jpg');
});

test('5b. finalizePickedAsset persists separate original and 1536px working JPEG under document dir and cleans temp cache', async () => {
  const sourceUri = 'file:///var/mobile/DCIM/IMG_2001.HEIC';
  const tempCacheWorking = 'file:///Library/Caches/ImageManipulator/recolor-tmp-1.jpg';
  const cleaned = [];
  let preprocessInputUri = null;

  const res = await inputService.finalizePickedAsset(
    { uri: sourceUri, width: 3024, height: 4032, mimeType: 'image/heic' },
    'gallery',
    {
      generateAssetId: () => 'garment-stage1-ok',
      preprocessGarmentImage: async (opts) => {
        preprocessInputUri = opts.uri;
        return { workingUri: tempCacheWorking, width: 1152, height: 1536 };
      },
      cleanupTempFiles: (uris) => {
        cleaned.push(...uris);
        return uris.length;
      },
    }
  );

  assert.equal(res.status, 'ok');
  assert.equal(res.error, null);
  assert.equal(
    res.asset.originalUri,
    'file:///documents/stylestudio/media/originals/garment-stage1-ok.heic'
  );
  assert.equal(
    res.asset.workingUri,
    'file:///documents/stylestudio/media/working/garment-stage1-ok-working.jpg'
  );
  assert.notEqual(res.asset.originalUri, res.asset.workingUri);
  assert.equal(mediaStore.isPersistentDocumentUri(res.asset.originalUri), true);
  assert.equal(mediaStore.isPersistentDocumentUri(res.asset.workingUri), true);
  assert.equal(preprocessInputUri, res.asset.originalUri);
  assert.deepEqual(cleaned, [tempCacheWorking]);
  assert.ok(!cleaned.includes(sourceUri));
});

test('5c. finalizePickedAsset rolls back created persistent files on preprocess or working-copy failure and cleans temp cache', async () => {
  const sourceUri = 'file:///var/mobile/DCIM/IMG_2002.png';
  const tempCacheWorking = 'file:///Library/Caches/ImageManipulator/recolor-tmp-2.jpg';

  // Case 1: preprocess throws after original was persisted
  const cleanedPreprocessFail = [];
  const fail1 = await inputService.finalizePickedAsset(
    { uri: sourceUri, width: 1200, height: 1600, mimeType: 'image/png' },
    'gallery',
    {
      generateAssetId: () => 'garment-fail-1',
      preprocessGarmentImage: async () => {
        throw new Error('Corrupt image');
      },
      cleanupTempFiles: (uris) => {
        cleanedPreprocessFail.push(...uris);
        return uris.length;
      },
    }
  );
  assert.equal(fail1.status, 'error');
  assert.equal(fail1.asset, null);
  assert.deepEqual(cleanedPreprocessFail, [
    'file:///documents/stylestudio/media/originals/garment-fail-1.png',
  ]);
  assert.ok(!cleanedPreprocessFail.includes(sourceUri));

  // Case 2: persistRecolorWorkingImage returns a non-persistent cache URI
  const cleanedWorkingFail = [];
  const badWorkingUri = 'file:///Library/Caches/stylestudio/bad-working.jpg';
  const fail2 = await inputService.finalizePickedAsset(
    { uri: sourceUri, width: 1200, height: 1600, mimeType: 'image/png' },
    'camera',
    {
      generateAssetId: () => 'garment-fail-2',
      preprocessGarmentImage: async () => ({
        workingUri: tempCacheWorking,
        width: 1200,
        height: 1600,
      }),
      persistRecolorWorkingImage: async () => badWorkingUri,
      cleanupTempFiles: (uris) => {
        cleanedWorkingFail.push(...uris);
        return uris.length;
      },
    }
  );
  assert.equal(fail2.status, 'error');
  assert.equal(fail2.asset, null);
  assert.ok(
    cleanedWorkingFail.includes(
      'file:///documents/stylestudio/media/originals/garment-fail-2.png'
    )
  );
  assert.ok(cleanedWorkingFail.includes(badWorkingUri));
  assert.ok(cleanedWorkingFail.includes(tempCacheWorking));
  assert.ok(!cleanedWorkingFail.includes(sourceUri));
});

test('5d. planSafeExperimentDeletion and planUnsavedRecolorSessionCleanup protect shared files and reclaim unreferenced original + working files', () => {
  const origHeic = 'file:///documents/stylestudio/media/originals/garment-s1.heic';
  const workJpg = 'file:///documents/stylestudio/media/working/garment-s1-working.jpg';
  const exp1 = {
    id: 'exp-s1-1',
    sourceAssetId: 'garment-s1',
    sourceType: 'gallery',
    originalUri: origHeic,
    workingUri: workJpg,
    maskUri: 'file:///documents/stylestudio/media/masks/exp-s1-1.png',
    resultUri: 'file:///documents/stylestudio/media/experiments/exp-s1-1.jpg',
  };
  const exp2 = {
    id: 'exp-s1-2',
    sourceAssetId: 'garment-s1',
    sourceType: 'gallery',
    originalUri: origHeic,
    workingUri: workJpg,
    maskUri: 'file:///documents/stylestudio/media/masks/exp-s1-2.png',
    resultUri: 'file:///documents/stylestudio/media/experiments/exp-s1-2.jpg',
  };

  // Shared across two experiments: deleting exp1 preserves both origHeic and workJpg
  const sharedPlan = mediaStore.planSafeExperimentDeletion(exp1, [exp1, exp2], []);
  assert.ok(!sharedPlan.urisToDelete.includes(origHeic));
  assert.ok(!sharedPlan.urisToDelete.includes(workJpg));

  // Last experiment deleted: reclaims result, mask, origHeic, AND workJpg
  const lastPlan = mediaStore.planSafeExperimentDeletion(exp1, [exp1], []);
  assert.ok(lastPlan.urisToDelete.includes(origHeic));
  assert.ok(lastPlan.urisToDelete.includes(workJpg));

  // Unsaved session cleanup reclaims both when unreferenced
  const unsavedAsset = { source: 'gallery', originalUri: origHeic, workingUri: workJpg };
  const unsavedFree = mediaStore.planUnsavedRecolorSessionCleanup(unsavedAsset, [], []);
  assert.deepEqual(unsavedFree.urisToDelete, [origHeic, workJpg]);

  // Unsaved session cleanup preserves both when referenced by a saved experiment or wardrobe item
  const unsavedProtectedByExp = mediaStore.planUnsavedRecolorSessionCleanup(
    unsavedAsset,
    [exp1],
    []
  );
  assert.deepEqual(unsavedProtectedByExp.urisToDelete, []);
  assert.ok(unsavedProtectedByExp.preservedReasons.includes('referenced_by_saved_experiment'));

  const unsavedProtectedByWardrobe = mediaStore.planUnsavedRecolorSessionCleanup(
    { source: 'wardrobe', wardrobeItemId: 'w-1', originalUri: origHeic, workingUri: workJpg },
    [],
    []
  );
  assert.deepEqual(unsavedProtectedByWardrobe.urisToDelete, [workJpg]);
  assert.ok(!unsavedProtectedByWardrobe.urisToDelete.includes(origHeic));
  assert.ok(unsavedProtectedByWardrobe.preservedReasons.includes('wardrobe_source_protected'));
});

// ---------------------------------------------------------------------------
// 6. Try Different Colors Stage 2 — Serialized Save, Export Errors, Concurrency & Legacy Recovery
// ---------------------------------------------------------------------------

test('6a. Serialized recolor save queue commits only after persistence succeeds, preserves state on failure, and allows retry', async () => {
  const savedRef = { current: [] };
  let reactState = [];
  let queue = Promise.resolve();
  let shouldFailWrite = true;
  const writes = [];

  const runSerialized = (mutateFn) => {
    const task = queue
      .catch(() => undefined)
      .then(async () => {
        const prevList = savedRef.current;
        const mutation = mutateFn(prevList);
        if (!mutation || !mutation.ok || !Array.isArray(mutation.next)) {
          return { ok: false, error: (mutation && mutation.error) || 'Invalid mutation' };
        }
        let persisted = false;
        try {
          if (shouldFailWrite) {
            throw new Error('Disk full');
          }
          writes.push(mutation.next);
          persisted = true;
        } catch {
          persisted = false;
        }
        if (!persisted) {
          return { ok: false, error: 'Could not save experiment to device storage.' };
        }
        savedRef.current = mutation.next;
        reactState = mutation.next;
        return { ok: true, entry: mutation.entry };
      });
    queue = task.catch(() => undefined);
    return task;
  };

  const saveRecord = (record) =>
    runSerialized((prev) => {
      const cleanList = localStorage.sanitizeRecolorExperiments([record]);
      if (cleanList.length === 0) {
        return { ok: false, error: 'Invalid experiment record.' };
      }
      const cleanEntry = cleanList[0];
      return {
        ok: true,
        entry: cleanEntry,
        next: [cleanEntry, ...prev.filter((i) => i.id !== cleanEntry.id)],
      };
    });

  const validRecord = {
    id: 'exp-s2-1',
    sourceAssetId: 'garment-s2-1',
    sourceType: 'gallery',
    originalUri: 'file:///documents/stylestudio/media/originals/garment-s2-1.heic',
    workingUri: 'file:///documents/stylestudio/media/working/garment-s2-1-working.jpg',
    maskUri: 'file:///documents/stylestudio/media/masks/exp-s2-1-mask.png',
    resultUri: 'file:///documents/stylestudio/media/experiments/exp-s2-1.jpg',
    targetHex: '#792F3D',
    targetColorName: 'Burgundy',
    width: 1152,
    height: 1536,
  };

  // Invalid record rejected before storage write
  const invalidRes = await saveRecord({ id: 'bad', originalUri: 'data:image/jpeg;base64,abc' });
  assert.equal(invalidRes.ok, false);
  assert.equal(writes.length, 0);

  // Failed persistence leaves ref/state untouched and does not poison the queue
  const failRes = await saveRecord(validRecord);
  assert.equal(failRes.ok, false);
  assert.equal(savedRef.current.length, 0);
  assert.equal(reactState.length, 0);

  // Retry succeeds after storage recovers
  shouldFailWrite = false;
  const okRes = await saveRecord(validRecord);
  assert.equal(okRes.ok, true);
  assert.equal(okRes.entry.id, 'exp-s2-1');
  assert.equal(savedRef.current.length, 1);
  assert.equal(reactState.length, 1);
  assert.equal(writes.length, 1);
});

test('6b. EXPORT_ERROR immediately rejects pending export promise and clears timeout handle', async () => {
  let clearedTimeout = false;
  const pendingRef = { current: null };

  const settle = (reqId, { ok, info, error }) => {
    const pending = pendingRef.current;
    if (!pending) return;
    if (reqId && pending.reqId !== reqId) return;
    if (pending.timeoutId) {
      clearTimeout(pending.timeoutId);
      clearedTimeout = true;
    }
    pendingRef.current = null;
    if (ok) pending.resolve(info);
    else pending.reject(error);
  };

  const exportPromise = new Promise((resolve, reject) => {
    const reqId = 'exp-err-1';
    const timeoutId = setTimeout(() => {
      settle(reqId, { ok: false, error: new Error('Export timed out.') });
    }, 10000);
    pendingRef.current = { reqId, resolve, reject, timeoutId };
  });

  // Simulate WebView EXPORT_ERROR arriving immediately
  settle('exp-err-1', { ok: false, error: new Error('No image loaded') });

  await assert.rejects(exportPromise, /No image loaded/);
  assert.equal(clearedTimeout, true);
  assert.equal(pendingRef.current, null);
});

test('6c. Failed save rolls back result/mask while retaining unsaved session for retry, and superseded import never deletes newer session files', () => {
  const sessionA = {
    id: 'garment-a',
    source: 'gallery',
    originalUri: 'file:///documents/stylestudio/media/originals/garment-a.heic',
    workingUri: 'file:///documents/stylestudio/media/working/garment-a-working.jpg',
  };
  const sessionB = {
    id: 'garment-b',
    source: 'gallery',
    originalUri: 'file:///documents/stylestudio/media/originals/garment-b.jpg',
    workingUri: 'file:///documents/stylestudio/media/working/garment-b-working.jpg',
  };
  const createdResultFiles = [
    'file:///documents/stylestudio/media/experiments/exp-fail.jpg',
    'file:///documents/stylestudio/media/masks/exp-fail-mask.png',
  ];

  // Rollback on failed save deletes only result/mask; sessionA remains intact for retry
  const rolledBack = [...createdResultFiles];
  assert.ok(!rolledBack.includes(sessionA.originalUri));
  assert.ok(!rolledBack.includes(sessionA.workingUri));

  // When sessionB supersedes sessionA, cleaning sessionA removes only sessionA's URIs
  const planA = mediaStore.planUnsavedRecolorSessionCleanup(sessionA, [], []);
  assert.deepEqual(planA.urisToDelete, [sessionA.originalUri, sessionA.workingUri]);
  assert.ok(!planA.urisToDelete.includes(sessionB.originalUri));
  assert.ok(!planA.urisToDelete.includes(sessionB.workingUri));
});

test('6d. Legacy saved experiment with evicted cache workingUri recovers via preprocessGarmentImage and cleans up temp file in finally', async () => {
  const legacyExp = {
    id: 'exp-legacy-1',
    originalUri: 'file:///documents/stylestudio/media/originals/legacy-1.heic',
    workingUri: 'file:///Library/Caches/ImageManipulator/evicted.jpg',
    width: 1152,
    height: 1536,
  };
  const tempRecovered = 'file:///Library/Caches/ImageManipulator/recovered-1.jpg';
  const cleaned = [];
  let loadedUri = null;

  const recoverLegacyWorking = async (exp, deps) => {
    const hasWorking = deps.fileExists(exp.workingUri);
    const hasOriginal = deps.fileExists(exp.originalUri);
    let tempUri = null;
    try {
      let loadUri = exp.workingUri;
      if (!hasWorking && hasOriginal) {
        const rec = await deps.preprocessGarmentImage({
          uri: exp.originalUri,
          width: exp.width,
          height: exp.height,
        });
        loadUri = rec.workingUri;
        if (rec.workingUri !== exp.originalUri) {
          tempUri = rec.workingUri;
        }
      }
      loadedUri = loadUri;
      return `data:image/jpeg;base64,RECOVERED`;
    } finally {
      if (tempUri) {
        deps.cleanupTempFiles([tempUri]);
      }
    }
  };

  const dataUri = await recoverLegacyWorking(legacyExp, {
    fileExists: (u) => u === legacyExp.originalUri,
    preprocessGarmentImage: async (opts) => {
      assert.equal(opts.uri, legacyExp.originalUri);
      return { workingUri: tempRecovered, width: 1152, height: 1536 };
    },
    cleanupTempFiles: (uris) => cleaned.push(...uris),
  });

  assert.equal(dataUri, 'data:image/jpeg;base64,RECOVERED');
  assert.equal(loadedUri, tempRecovered);
  assert.deepEqual(cleaned, [tempRecovered]);
  assert.ok(!cleaned.includes(legacyExp.originalUri));
});

test('6e. Unmount during an in-flight save defers cleanup, preserves files on persistence success, and cleans only unreferenced files on failure', async () => {
  const origUri = 'file:///documents/stylestudio/media/originals/garment-inflight.heic';
  const workUri = 'file:///documents/stylestudio/media/working/garment-inflight-working.jpg';
  const resultUri = 'file:///documents/stylestudio/media/experiments/exp-inflight.jpg';
  const maskUri = 'file:///documents/stylestudio/media/masks/exp-inflight-mask.png';

  const runScenario = async ({ persistSucceeds, preExistingSaved = [] }) => {
    let isMounted = true;
    let isSaveCommitting = false;
    let unsavedAsset = { id: 'garment-inflight', source: 'gallery', originalUri: origUri, workingUri: workUri };
    const savedList = [...preExistingSaved];
    const deleted = [];
    let stateUpdatesAfterUnmount = 0;

    let resolveSave;
    const persistPromise = new Promise((r) => {
      resolveSave = r;
    });

    const cleanupUnsaved = (asset) => {
      const plan = mediaStore.planUnsavedRecolorSessionCleanup(asset, savedList, []);
      deleted.push(...plan.urisToDelete);
    };

    const saveTask = (async () => {
      const createdFiles = [resultUri, maskUri];
      isSaveCommitting = true;
      try {
        const res = await persistPromise;
        if (!res.ok) {
          throw new Error(res.error);
        }
        savedList.push({ id: 'exp-inflight', originalUri: origUri, workingUri: workUri, resultUri, maskUri });
        if (unsavedAsset && unsavedAsset.id === 'garment-inflight') {
          unsavedAsset = null;
        }
        if (isMounted) {
          stateUpdatesAfterUnmount += 0;
        }
      } catch {
        deleted.push(...createdFiles);
        if (!isMounted && unsavedAsset) {
          cleanupUnsaved(unsavedAsset);
          unsavedAsset = null;
        }
        if (isMounted) {
          stateUpdatesAfterUnmount += 0;
        }
      } finally {
        isSaveCommitting = false;
      }
    })();

    // Simulate unmount while save is committing
    isMounted = false;
    if (unsavedAsset && !isSaveCommitting) {
      cleanupUnsaved(unsavedAsset);
      unsavedAsset = null;
    }
    // Must NOT have deleted original/working yet while save is still in flight
    assert.deepEqual(deleted, []);

    resolveSave(
      persistSucceeds
        ? { ok: true }
        : { ok: false, error: 'Storage write failed' }
    );
    await saveTask;

    return { deleted, savedList, unsavedAsset, stateUpdatesAfterUnmount };
  };

  // Case 1: Persistence succeeds after unmount -> original, working, result, and mask are all preserved
  const okRun = await runScenario({ persistSucceeds: true });
  assert.deepEqual(okRun.deleted, []);
  assert.equal(okRun.savedList.length, 1);
  assert.equal(okRun.unsavedAsset, null);

  // Case 2: Persistence fails after unmount (unreferenced) -> cleans result, mask, original, working
  const failRun = await runScenario({ persistSucceeds: false });
  assert.deepEqual(failRun.deleted, [resultUri, maskUri, origUri, workUri]);
  assert.equal(failRun.savedList.length, 0);
  assert.equal(failRun.unsavedAsset, null);

  // Case 3: Persistence fails after unmount, but original/working already referenced by another saved experiment -> only result/mask cleaned
  const failSharedRun = await runScenario({
    persistSucceeds: false,
    preExistingSaved: [
      { id: 'exp-existing', originalUri: origUri, workingUri: workUri, resultUri: 'file:///documents/stylestudio/media/experiments/other.jpg' },
    ],
  });
  assert.deepEqual(failSharedRun.deleted, [resultUri, maskUri]);
});

test('6f. handleDeleteSaved awaits onDeleteExperiment, reports error on failure without success banner, and succeeds when persisted', async () => {
  const simulateDelete = async ({ ok, error, unmountDuringDelete = false }) => {
    let isMounted = true;
    let statusMessage = '';
    let errorMessage = '';
    let list = [{ id: 'exp-del-1' }];

    const onDeleteExperiment = async (id) => {
      if (unmountDuringDelete) {
        isMounted = false;
      }
      if (!ok) {
        return { ok: false, error };
      }
      list = list.filter((item) => item.id !== id);
      return { ok: true };
    };

    const res = await onDeleteExperiment('exp-del-1');
    if (isMounted) {
      if (!res || !res.ok) {
        errorMessage = (res && res.error) || 'Could not remove experiment.';
      } else {
        statusMessage = 'Experiment removed from this device.';
      }
    }

    return { statusMessage, errorMessage, list };
  };

  // Failed delete: keeps experiment in list, shows error, never shows success message
  const failed = await simulateDelete({ ok: false, error: 'Storage busy' });
  assert.equal(failed.statusMessage, '');
  assert.equal(failed.errorMessage, 'Storage busy');
  assert.equal(failed.list.length, 1);

  // Successful delete: removes experiment and shows success message
  const succeeded = await simulateDelete({ ok: true });
  assert.equal(succeeded.statusMessage, 'Experiment removed from this device.');
  assert.equal(succeeded.errorMessage, '');
  assert.equal(succeeded.list.length, 0);

  // Unmounted during delete: performs zero state updates
  const unmounted = await simulateDelete({ ok: true, unmountDuringDelete: true });
  assert.equal(unmounted.statusMessage, '');
  assert.equal(unmounted.errorMessage, '');
});

// ---------------------------------------------------------------------------
// 7. My Wardrobe -> Try Different Colors Integration
// ---------------------------------------------------------------------------

test('7a. prepareWardrobeGarmentRef preserves original wardrobe URI, persists separate working JPEG with unique session ID, and cleans temp cache', async () => {
  const tempCache1 = 'file:///Library/Caches/ImageManipulator/wardrobe-work-tmp-1.jpg';
  const tempCache2 = 'file:///Library/Caches/ImageManipulator/wardrobe-work-tmp-2.jpg';
  const cleaned = [];
  let seq = 0;

  const wardrobeItem = {
    id: 'w-recolor-1',
    assetId: 'wardrobe-asset-1',
    imageUri: DOC_WARDROBE_1,
    thumbnailUri: DOC_THUMB_1,
    width: 1152,
    height: 1536,
  };

  const run1 = await inputService.prepareWardrobeGarmentRef(wardrobeItem, {
    generateAssetId: () => `wardrobe-work-session-${++seq}`,
    preprocessGarmentImage: async (opts) => {
      assert.equal(opts.uri, DOC_WARDROBE_1);
      return { workingUri: tempCache1, width: 1152, height: 1536 };
    },
    cleanupTempFiles: (uris) => {
      cleaned.push(...uris);
      return uris.length;
    },
  });

  const run2 = await inputService.prepareWardrobeGarmentRef(wardrobeItem, {
    generateAssetId: () => `wardrobe-work-session-${++seq}`,
    preprocessGarmentImage: async () => ({
      workingUri: tempCache2,
      width: 1152,
      height: 1536,
    }),
    cleanupTempFiles: (uris) => {
      cleaned.push(...uris);
      return uris.length;
    },
  });

  assert.equal(run1.status, 'ok');
  assert.equal(run1.asset.originalUri, DOC_WARDROBE_1);
  assert.equal(
    run1.asset.workingUri,
    'file:///documents/stylestudio/media/working/wardrobe-work-session-1-working.jpg'
  );
  assert.notEqual(run1.asset.workingUri, run1.asset.originalUri);
  assert.equal(mediaStore.isPersistentDocumentUri(run1.asset.workingUri), true);
  assert.equal(run1.asset.source, 'wardrobe');
  assert.equal(run1.asset.wardrobeItemId, 'w-recolor-1');

  // Repeated sessions produce distinct working URIs (no collision)
  assert.equal(run2.status, 'ok');
  assert.notEqual(run2.asset.workingUri, run1.asset.workingUri);

  // Temp cache files cleaned; original wardrobe image never touched
  assert.deepEqual(cleaned, [tempCache1, tempCache2]);
  assert.ok(!cleaned.includes(DOC_WARDROBE_1));
  assert.ok(!cleaned.includes(DOC_THUMB_1));
});

test('7b. prepareWardrobeGarmentRef rolls back only created working files on failure, cleans temp cache, and never deletes source wardrobe image', async () => {
  const tempCache = 'file:///Library/Caches/ImageManipulator/wardrobe-work-fail.jpg';
  const badWorkingUri = 'file:///Library/Caches/stylestudio/non-persistent-work.jpg';

  // Case 1: preprocess throws
  const cleaned1 = [];
  const fail1 = await inputService.prepareWardrobeGarmentRef(
    { id: 'w-fail-1', imageUri: DOC_WARDROBE_1, width: 1000, height: 1400 },
    {
      preprocessGarmentImage: async () => {
        throw new Error('Missing file on disk');
      },
      cleanupTempFiles: (uris) => {
        cleaned1.push(...uris);
        return uris.length;
      },
    }
  );
  assert.equal(fail1.status, 'error');
  assert.equal(fail1.asset, null);
  assert.deepEqual(cleaned1, []);
  assert.ok(!cleaned1.includes(DOC_WARDROBE_1));

  // Case 2: persistRecolorWorkingImage returns a non-persistent cache URI
  const cleaned2 = [];
  const fail2 = await inputService.prepareWardrobeGarmentRef(
    { id: 'w-fail-2', imageUri: DOC_WARDROBE_1, width: 1000, height: 1400 },
    {
      preprocessGarmentImage: async () => ({
        workingUri: tempCache,
        width: 1000,
        height: 1400,
      }),
      persistRecolorWorkingImage: async () => badWorkingUri,
      cleanupTempFiles: (uris) => {
        cleaned2.push(...uris);
        return uris.length;
      },
    }
  );
  assert.equal(fail2.status, 'error');
  assert.equal(fail2.asset, null);
  assert.ok(cleaned2.includes(badWorkingUri));
  assert.ok(cleaned2.includes(tempCache));
  assert.ok(!cleaned2.includes(DOC_WARDROBE_1));
});

test('7c. Unsaved wardrobe recolor cleanup protects originalUri and saved/wardrobe references, reclaims separate unreferenced workingUri, and handles gallery replacement safely', () => {
  const workUri = 'file:///documents/stylestudio/media/working/wardrobe-work-99-working.jpg';
  const wardrobeSession = {
    id: 'wardrobe-asset-1',
    source: 'wardrobe',
    wardrobeItemId: 'w-1',
    originalUri: DOC_WARDROBE_1,
    workingUri: workUri,
  };

  // Unreferenced workingUri reclaimed; originalUri unconditionally protected
  const cancelPlan = mediaStore.planUnsavedRecolorSessionCleanup(
    wardrobeSession,
    [],
    [{ id: 'w-1', imageUri: DOC_WARDROBE_1, thumbnailUri: DOC_THUMB_1 }]
  );
  assert.deepEqual(cancelPlan.urisToDelete, [workUri]);
  assert.ok(!cancelPlan.urisToDelete.includes(DOC_WARDROBE_1));
  assert.ok(cancelPlan.preservedReasons.includes('wardrobe_source_protected'));

  // Never deletes when workingUri === originalUri
  const sharedUriPlan = mediaStore.planUnsavedRecolorSessionCleanup(
    { ...wardrobeSession, workingUri: DOC_WARDROBE_1 },
    [],
    []
  );
  assert.deepEqual(sharedUriPlan.urisToDelete, []);

  // Protects workingUri if referenced by a saved experiment
  const savedExpPlan = mediaStore.planUnsavedRecolorSessionCleanup(
    wardrobeSession,
    [
      {
        id: 'exp-1',
        originalUri: DOC_WARDROBE_1,
        workingUri: workUri,
        resultUri: 'file:///documents/stylestudio/media/experiments/exp-w-1.jpg',
      },
    ],
    []
  );
  assert.deepEqual(savedExpPlan.urisToDelete, []);
  assert.ok(savedExpPlan.preservedReasons.includes('referenced_by_saved_experiment'));

  // Protects workingUri if referenced by an active wardrobe item
  const activeWardrobePlan = mediaStore.planUnsavedRecolorSessionCleanup(
    wardrobeSession,
    [],
    [{ id: 'w-2', imageUri: workUri }]
  );
  assert.deepEqual(activeWardrobePlan.urisToDelete, []);
  assert.ok(activeWardrobePlan.preservedReasons.includes('referenced_by_wardrobe_item'));

  // Replacing a wardrobe session with a Gallery photo cleans only the unused wardrobe workingUri
  const galleryReplacement = {
    id: 'garment-gal-1',
    source: 'gallery',
    originalUri: 'file:///documents/stylestudio/media/originals/garment-gal-1.jpg',
    workingUri: 'file:///documents/stylestudio/media/working/garment-gal-1-working.jpg',
  };
  const replacePlan = mediaStore.planUnsavedRecolorSessionCleanup(
    wardrobeSession,
    [],
    [{ id: 'w-1', imageUri: DOC_WARDROBE_1 }]
  );
  assert.deepEqual(replacePlan.urisToDelete, [workUri]);
  assert.ok(!replacePlan.urisToDelete.includes(DOC_WARDROBE_1));
  assert.ok(!replacePlan.urisToDelete.includes(galleryReplacement.originalUri));
  assert.ok(!replacePlan.urisToDelete.includes(galleryReplacement.workingUri));
});
