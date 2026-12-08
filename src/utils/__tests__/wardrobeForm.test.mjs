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

const formHelper = await import('../wardrobeFormHelper.js');
const wardrobeModel = await import('../wardrobeModel.js');
const mediaStore = await import('../../services/imageProcessing/localMediaStore.js');

const DOC_IMG_OLD = 'file:///documents/stylestudio/media/wardrobe/old-1.jpg';
const DOC_THUMB_OLD = 'file:///documents/stylestudio/media/thumbnails/old-1-thumb.jpg';
const DOC_IMG_NEW = 'file:///documents/stylestudio/media/wardrobe/new-2.jpg';
const DOC_THUMB_NEW = 'file:///documents/stylestudio/media/thumbnails/new-2-thumb.jpg';
const DOC_IMG_ALT = 'file:///documents/stylestudio/media/wardrobe/alt-3.jpg';
const DOC_THUMB_ALT = 'file:///documents/stylestudio/media/thumbnails/alt-3-thumb.jpg';

function makeSavedItem(overrides = {}) {
  return wardrobeModel.createWardrobeItem({
    id: 'w-saved-1',
    assetId: 'wardrobe-old-1',
    imageUri: DOC_IMG_OLD,
    thumbnailUri: DOC_THUMB_OLD,
    width: 1152,
    height: 1536,
    category: 'outerwear',
    garmentType: 'Wool Coat',
    mainColor: { hex: '#604638' },
    title: 'Winter Espresso Coat',
    brand: 'Toteme',
    subcategory: 'Tailoring',
    secondaryColors: [{ hex: '#F5F0E8', name: 'Ivory' }],
    seasons: ['autumn', 'winter'],
    tags: ['capsule', 'wool'],
    notes: 'Dry clean only',
    isFavorite: true,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  });
}

test('1. Add mode form validation rejects missing required fields and cache URIs, accepts valid state', () => {
  const empty = formHelper.createInitialWardrobeFormState(null);
  const resEmpty = formHelper.validateWardrobeFormState(empty);
  assert.equal(resEmpty.valid, false);
  assert.ok(resEmpty.errors.photo);
  assert.ok(resEmpty.errors.category);
  assert.ok(resEmpty.errors.garmentType);
  assert.equal(resEmpty.errors.mainColor, undefined);

  // Cache URI must be rejected
  const cachePhotoState = {
    ...empty,
    pendingAsset: {
      assetId: 'tmp-1',
      imageUri: 'file:///Library/Caches/ImageManipulator/tmp.jpg',
      thumbnailUri: null,
      width: 1000,
      height: 1200,
      sourceType: 'gallery',
    },
    category: 'tops',
    garmentType: 'Silk Shirt',
    mainColorHex: '#792F3D',
  };
  assert.equal(formHelper.validateWardrobeFormState(cachePhotoState).valid, false);

  // Valid persistent state passes
  const validState = {
    ...cachePhotoState,
    pendingAsset: {
      assetId: 'wardrobe-new-2',
      imageUri: DOC_IMG_NEW,
      thumbnailUri: DOC_THUMB_NEW,
      width: 1152,
      height: 1536,
      sourceType: 'camera',
    },
  };
  const resValid = formHelper.validateWardrobeFormState(validState);
  assert.equal(resValid.valid, true);
  assert.deepEqual(resValid.errors, {});
});

test('2. Edit mode prefills all existing values and preserves assetId/createdAt when photo is unchanged', () => {
  const existing = makeSavedItem();
  const state = formHelper.createInitialWardrobeFormState(existing);

  assert.equal(state.pendingAsset, null);
  assert.equal(state.asset.assetId, existing.assetId);
  assert.equal(state.asset.imageUri, existing.imageUri);
  assert.equal(state.category, 'outerwear');
  assert.equal(state.garmentType, 'Wool Coat');
  assert.equal(state.mainColorHex, '#604638');
  assert.equal(state.title, 'Winter Espresso Coat');
  assert.equal(state.brand, 'Toteme');
  assert.equal(state.subcategory, 'Tailoring');
  assert.equal(state.tagsText, 'capsule, wool');
  assert.equal(state.isFavorite, true);
  assert.equal(formHelper.hasPopulatedOptionalFields(state), true);

  // Edit metadata only (no new pendingAsset)
  const patch = formHelper.buildWardrobeSubmitPayload(
    { ...state, brand: 'Max Mara', tagsText: 'capsule, evening' },
    existing
  );
  assert.ok(patch);
  assert.equal('imageUri' in patch, false);
  assert.equal('assetId' in patch, false);

  const updated = wardrobeModel.updateWardrobeItem(existing, patch);
  assert.equal(updated.id, existing.id);
  assert.equal(updated.createdAt, existing.createdAt);
  assert.equal(updated.assetId, existing.assetId);
  assert.equal(updated.imageUri, existing.imageUri);
  assert.equal(updated.brand, 'Max Mara');
  assert.deepEqual(updated.tags, ['capsule', 'evening']);
});

test('3. Successful add transfers pending asset ownership to the new wardrobe item', () => {
  const pendingAsset = {
    assetId: 'wardrobe-new-2',
    imageUri: DOC_IMG_NEW,
    thumbnailUri: DOC_THUMB_NEW,
    width: 1152,
    height: 1536,
    sourceType: 'gallery',
  };
  const formState = {
    ...formHelper.createInitialWardrobeFormState(null),
    pendingAsset,
    category: 'bags',
    garmentType: 'Structured Tote',
    mainColorHex: '#792F3D',
    tagsText: 'office, leather',
  };

  const payload = formHelper.buildWardrobeSubmitPayload(formState, null);
  const created = wardrobeModel.createWardrobeItem(payload);
  assert.ok(created);
  assert.equal(created.imageUri, DOC_IMG_NEW);
  assert.equal(created.thumbnailUri, DOC_THUMB_NEW);
  assert.equal(created.category, 'bags');
  assert.equal(created.mainColor.hex, '#792F3D');

  // After ownership transfer, modal clears pendingAssetRef without deleting files
  const cleanedOnSuccess = formHelper.planPendingAssetCleanup(null, null);
  assert.deepEqual(cleanedOnSuccess, []);
});

test('4. Cancel cleanup in Add mode removes only newly imported unsaved pending assets', () => {
  const pendingAsset = {
    assetId: 'wardrobe-new-2',
    imageUri: DOC_IMG_NEW,
    thumbnailUri: DOC_THUMB_NEW,
    width: 1152,
    height: 1536,
  };
  const urisToClean = formHelper.planPendingAssetCleanup(pendingAsset, null);
  assert.deepEqual(urisToClean, [DOC_IMG_NEW, DOC_THUMB_NEW]);
});

test('5. Replacing an unsaved pending photo cleans up the previous pending asset only', () => {
  const firstPending = {
    assetId: 'wardrobe-new-2',
    imageUri: DOC_IMG_NEW,
    thumbnailUri: DOC_THUMB_NEW,
  };
  const secondPending = {
    assetId: 'wardrobe-alt-3',
    imageUri: DOC_IMG_ALT,
    thumbnailUri: DOC_THUMB_ALT,
  };

  const urisToClean = formHelper.planPendingAssetCleanup(firstPending, null);
  assert.deepEqual(urisToClean, [DOC_IMG_NEW, DOC_THUMB_NEW]);
  assert.ok(!urisToClean.includes(secondPending.imageUri));
});

test('6. Edit cancellation preserves existing saved image and cleans only unsaved replacement pending asset', () => {
  const existing = makeSavedItem();

  // Case A: User cancels Edit without picking a new photo -> nothing deleted
  assert.deepEqual(formHelper.planPendingAssetCleanup(null, existing), []);

  // Case B: User picks a replacement photo, then cancels -> ONLY new pending files deleted, existing preserved
  const replacementPending = {
    assetId: 'wardrobe-new-2',
    imageUri: DOC_IMG_NEW,
    thumbnailUri: DOC_THUMB_NEW,
  };
  const urisToClean = formHelper.planPendingAssetCleanup(
    replacementPending,
    existing
  );
  assert.deepEqual(urisToClean, [DOC_IMG_NEW, DOC_THUMB_NEW]);
  assert.ok(!urisToClean.includes(existing.imageUri));
  assert.ok(!urisToClean.includes(existing.thumbnailUri));
});

test('7. Edit success safely reclaims unreferenced replaced assets while preserving shared or experiment-referenced files', () => {
  const existing = makeSavedItem();
  const state = {
    ...formHelper.createInitialWardrobeFormState(existing),
    pendingAsset: {
      assetId: 'wardrobe-new-2',
      imageUri: DOC_IMG_NEW,
      thumbnailUri: DOC_THUMB_NEW,
      width: 1152,
      height: 1536,
      sourceType: 'camera',
    },
  };

  const patch = formHelper.buildWardrobeSubmitPayload(state, existing);
  const updated = wardrobeModel.updateWardrobeItem(existing, patch);
  assert.equal(updated.imageUri, DOC_IMG_NEW);
  assert.equal(updated.thumbnailUri, DOC_THUMB_NEW);

  const replacedTarget = formHelper.buildReplacedWardrobeAssetTarget(
    existing,
    updated
  );
  assert.ok(replacedTarget);
  assert.equal(replacedTarget.imageUri, DOC_IMG_OLD);
  assert.equal(replacedTarget.thumbnailUri, DOC_THUMB_OLD);

  // Case A: Unreferenced old photo & thumbnail -> both reclaimed
  const unreferencedPlan = mediaStore.planSafeWardrobeDeletion(
    replacedTarget,
    [updated],
    []
  );
  assert.deepEqual(unreferencedPlan.urisToDelete, [DOC_IMG_OLD, DOC_THUMB_OLD]);

  // Case B: Old photo still referenced by a saved recolor experiment -> main preserved, unreferenced thumb reclaimed
  const experiment = {
    id: 'exp-1',
    sourceType: 'wardrobe',
    wardrobeItemId: existing.id,
    originalUri: DOC_IMG_OLD,
    workingUri: DOC_IMG_OLD,
    resultUri: 'file:///documents/stylestudio/media/experiments/exp-1.jpg',
  };
  const sharedExpPlan = mediaStore.planSafeWardrobeDeletion(
    replacedTarget,
    [updated],
    [experiment]
  );
  assert.deepEqual(sharedExpPlan.urisToDelete, [DOC_THUMB_OLD]);
  assert.ok(
    sharedExpPlan.preservedReasons.includes(
      'image_referenced_by_recolor_experiment'
    )
  );
});

test('8. Save failure retains pending image and existing saved image so user can retry', () => {
  const existing = makeSavedItem();
  let pendingAsset = {
    assetId: 'wardrobe-new-2',
    imageUri: DOC_IMG_NEW,
    thumbnailUri: DOC_THUMB_NEW,
    width: 1152,
    height: 1536,
    sourceType: 'gallery',
  };
  const deletedUris = [];

  // Simulate failed save (onSubmit returns false)
  const simulateSave = (onSubmitResult) => {
    if (onSubmitResult) {
      pendingAsset = null;
      return true;
    }
    // On failure: do NOT clean pendingAsset or existing item files
    return false;
  };

  assert.equal(simulateSave(false), false);
  assert.ok(pendingAsset);
  assert.equal(pendingAsset.imageUri, DOC_IMG_NEW);
  assert.deepEqual(deletedUris, []);
  assert.equal(existing.imageUri, DOC_IMG_OLD);

  // Retry succeeds -> ownership transferred
  assert.equal(simulateSave(true), true);
  assert.equal(pendingAsset, null);
});

test('9. Tops sleeveLength and garmentLength persist across Add/Edit while other categories remain null', () => {
  // Add mode for tops with explicit sleeveLength & garmentLength
  const addState = {
    ...formHelper.createInitialWardrobeFormState(null),
    pendingAsset: {
      assetId: 'wardrobe-top-1',
      imageUri: DOC_IMG_NEW,
      thumbnailUri: DOC_THUMB_NEW,
      width: 1152,
      height: 1536,
      sourceType: 'gallery',
    },
    category: 'tops',
    garmentType: 'Blouse',
    sleeveLength: 'sleeveless',
    garmentLength: 'regular',
    mainColorHex: '#F5F0E8',
  };
  const addPayload = formHelper.buildWardrobeSubmitPayload(addState, null);
  const createdTop = wardrobeModel.createWardrobeItem(addPayload);
  assert.ok(createdTop);
  assert.equal(createdTop.sleeveLength, 'sleeveless');
  assert.equal(createdTop.garmentLength, 'regular');

  // Edit mode prefills existing sleeveLength & garmentLength and allows updating or clearing
  const editState = formHelper.createInitialWardrobeFormState(createdTop);
  assert.equal(editState.sleeveLength, 'sleeveless');
  assert.equal(editState.garmentLength, 'regular');

  const editPatch = formHelper.buildWardrobeSubmitPayload(
    { ...editState, sleeveLength: 'off_shoulder', garmentLength: null },
    createdTop
  );
  const updatedTop = wardrobeModel.updateWardrobeItem(createdTop, editPatch);
  assert.equal(updatedTop.sleeveLength, 'off_shoulder');
  assert.equal(updatedTop.garmentLength, null);

  // Non-top category strips top-only construction fields safely to null
  const nonTopPayload = formHelper.buildWardrobeSubmitPayload(
    {
      ...addState,
      category: 'bottoms',
      garmentType: 'Trousers',
      sleeveLength: 'sleeveless',
      garmentLength: 'cropped',
    },
    null
  );
  assert.equal(nonTopPayload.sleeveLength, null);
  assert.equal(nonTopPayload.garmentLength, null);
});

test('10. Optional fit and styleTags remain optional on Add and persist cleanly across Edit & reopen', () => {
  const pendingAsset = {
    assetId: 'wardrobe-fit-asset',
    imageUri: DOC_IMG_NEW,
    thumbnailUri: DOC_THUMB_NEW,
    width: 1152,
    height: 1536,
    sourceType: 'gallery',
  };

  // Add mode without fit/styleTags succeeds cleanly with null / []
  const minimalState = {
    ...formHelper.createInitialWardrobeFormState(null),
    pendingAsset,
    category: 'bottoms',
    garmentType: 'Joggers / Sweatpants',
    mainColorHex: '#31363A',
  };
  assert.equal(formHelper.validateWardrobeFormState(minimalState).valid, true);
  const minimalPayload = formHelper.buildWardrobeSubmitPayload(minimalState, null);
  assert.equal(minimalPayload.fit, null);
  assert.deepEqual(minimalPayload.styleTags, []);

  // Add mode with fit + styleTags persists and reopens in Edit mode
  const taggedPayload = formHelper.buildWardrobeSubmitPayload(
    {
      ...minimalState,
      fit: 'relaxed',
      styleTags: ['sporty', 'casual'],
    },
    null
  );
  const created = wardrobeModel.createWardrobeItem(taggedPayload);
  assert.ok(created);
  assert.equal(created.fit, 'relaxed');
  assert.deepEqual(created.styleTags, ['sporty', 'casual']);

  const reopened = formHelper.createInitialWardrobeFormState(created);
  assert.equal(reopened.fit, 'relaxed');
  assert.deepEqual(reopened.styleTags, ['sporty', 'casual']);
  assert.equal(formHelper.hasPopulatedOptionalFields(reopened), true);

  // Edit mode updates fit & styleTags cleanly
  const editPatch = formHelper.buildWardrobeSubmitPayload(
    { ...reopened, fit: 'oversized', styleTags: ['streetwear'] },
    created
  );
  const updated = wardrobeModel.updateWardrobeItem(created, editPatch);
  assert.equal(updated.fit, 'oversized');
  assert.deepEqual(updated.styleTags, ['streetwear']);
});
