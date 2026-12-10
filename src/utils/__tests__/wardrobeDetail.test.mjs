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

const detailHelper = await import('../wardrobeDetailHelper.js');
const formHelper = await import('../wardrobeFormHelper.js');
const wardrobeModel = await import('../wardrobeModel.js');
const mediaStore = await import('../../services/imageProcessing/localMediaStore.js');

const DOC_MAIN_1 = 'file:///documents/stylestudio/media/wardrobe/piece-1.jpg';
const DOC_THUMB_1 = 'file:///documents/stylestudio/media/thumbnails/piece-1-thumb.jpg';
const DOC_MAIN_2 = 'file:///documents/stylestudio/media/wardrobe/piece-2.jpg';

function makeMinimalItem(overrides = {}) {
  return wardrobeModel.createWardrobeItem({
    id: 'w-min-1',
    assetId: 'asset-min-1',
    imageUri: DOC_MAIN_1,
    width: 1152,
    height: 1536,
    category: 'tops',
    garmentType: 'Cashmere Knit',
    mainColor: { hex: '#F5F0E8' },
    createdAt: '2026-12-06T10:00:00.000Z',
    updatedAt: '2026-12-06T10:00:00.000Z',
    ...overrides,
  });
}

test('1. Detail formatting handles missing optional fields gracefully and displays full imageUri', () => {
  const minimal = makeMinimalItem();
  const vm = detailHelper.formatWardrobeDetailViewModel(minimal);

  assert.ok(vm);
  assert.equal(vm.id, 'w-min-1');
  assert.equal(vm.fullImageUri, DOC_MAIN_1);
  assert.equal(vm.categoryLabel, 'Tops');
  assert.equal(vm.garmentType, 'Cashmere Knit');
  assert.equal(vm.mainColor.hex, '#F5F0E8');
  assert.deepEqual(vm.secondaryColors, []);
  assert.equal(vm.brand, null);
  assert.equal(vm.subcategory, null);
  assert.deepEqual(vm.seasons, []);
  assert.deepEqual(vm.tags, []);
  assert.equal(vm.notes, null);
  assert.equal(vm.isFavorite, false);
  assert.ok(vm.addedDateLabel);

  // Full optional fields format cleanly
  const rich = makeMinimalItem({
    title: 'Ivory Atelier Knit',
    thumbnailUri: DOC_THUMB_1,
    brand: 'Loro Piana',
    subcategory: 'Knitwear',
    secondaryColors: [{ hex: '#604638', name: 'Espresso' }],
    seasons: ['autumn', 'winter'],
    tags: ['capsule', 'soft'],
    notes: 'Hand wash cold',
    isFavorite: true,
  });
  const richVm = detailHelper.formatWardrobeDetailViewModel(rich);
  assert.equal(richVm.displayTitle, 'Ivory Atelier Knit');
  assert.equal(richVm.fullImageUri, DOC_MAIN_1);
  assert.equal(richVm.brand, 'Loro Piana');
  assert.equal(richVm.subcategory, 'Knitwear');
  assert.deepEqual(richVm.seasons, ['Autumn', 'Winter']);
  assert.deepEqual(richVm.tags, ['capsule', 'soft']);
  assert.equal(richVm.notes, 'Hand wash cold');
  assert.equal(richVm.isFavorite, true);

  assert.equal(detailHelper.formatWardrobeDetailViewModel(null), null);
});

test('2. Edit action opens existing form prefilled with item and keeps detail synchronized after edit', () => {
  const item = makeMinimalItem({
    thumbnailUri: DOC_THUMB_1,
    brand: 'Original Brand',
  });

  // Opening WardrobeItemFormModal in Edit mode prefills exact item
  const editState = formHelper.createInitialWardrobeFormState(item);
  assert.equal(editState.asset.assetId, item.assetId);
  assert.equal(editState.asset.imageUri, item.imageUri);
  assert.equal(editState.brand, 'Original Brand');

  // Submitting edited metadata preserves id, createdAt, assetId, and imageUri
  const patch = formHelper.buildWardrobeSubmitPayload(
    { ...editState, brand: 'Updated Atelier', notes: 'Tailored fit' },
    item
  );
  const updated = wardrobeModel.updateWardrobeItem(item, patch);
  assert.equal(updated.id, item.id);
  assert.equal(updated.createdAt, item.createdAt);
  assert.equal(updated.assetId, item.assetId);
  assert.equal(updated.imageUri, item.imageUri);

  // Detail view model derived from updated parent list reflects changes immediately
  const refreshedVm = detailHelper.formatWardrobeDetailViewModel(updated);
  assert.equal(refreshedVm.brand, 'Updated Atelier');
  assert.equal(refreshedVm.notes, 'Tailored fit');
});

test('3. Favorite toggle updates item state and synchronizes detail view model', () => {
  const item = makeMinimalItem({ isFavorite: false });
  const toggledOn = wardrobeModel.toggleWardrobeItemFavorite(item);
  assert.equal(toggledOn.isFavorite, true);
  assert.equal(
    detailHelper.formatWardrobeDetailViewModel(toggledOn).isFavorite,
    true
  );

  const toggledOff = wardrobeModel.toggleWardrobeItemFavorite(toggledOn);
  assert.equal(toggledOff.isFavorite, false);
  assert.equal(
    detailHelper.formatWardrobeDetailViewModel(toggledOff).isFavorite,
    false
  );
});

test('4. Delete confirmation requires explicit confirmation; Cancel does not delete', () => {
  const item = makeMinimalItem({ title: 'Signature Knit' });
  let confirmedId = null;
  let canceled = false;

  const config = detailHelper.createDeleteConfirmationConfig(item, {
    onConfirm: (id) => {
      confirmedId = id;
    },
    onCancel: () => {
      canceled = true;
    },
  });

  assert.equal(config.title, 'Delete Piece?');
  assert.ok(config.message.includes('Signature Knit'));
  assert.equal(config.buttons.length, 2);

  // Tap Cancel
  const cancelBtn = config.buttons.find((b) => b.style === 'cancel');
  assert.ok(cancelBtn);
  cancelBtn.onPress();
  assert.equal(canceled, true);
  assert.equal(confirmedId, null);

  // Tap Delete Piece
  const deleteBtn = config.buttons.find((b) => b.style === 'destructive');
  assert.ok(deleteBtn);
  deleteBtn.onPress();
  assert.equal(confirmedId, item.id);
});

test('5. Successful deletion removes unreferenced media via safe deletion planner', () => {
  const target = makeMinimalItem({ thumbnailUri: DOC_THUMB_1 });
  const deletedFiles = [];
  const res = mediaStore.executeSafeWardrobeDeletion(
    target,
    [target],
    [],
    (uri) => {
      deletedFiles.push(uri);
      return true;
    }
  );

  assert.deepEqual(res.urisToDelete, [DOC_MAIN_1, DOC_THUMB_1]);
  assert.deepEqual(deletedFiles, [DOC_MAIN_1, DOC_THUMB_1]);
});

test('6. Shared media protection preserves files referenced by another wardrobe item', () => {
  const itemA = makeMinimalItem({ id: 'w-a', thumbnailUri: DOC_THUMB_1 });
  const itemB = makeMinimalItem({ id: 'w-b', thumbnailUri: DOC_THUMB_1 });
  const deletedFiles = [];

  const res = mediaStore.executeSafeWardrobeDeletion(
    itemA,
    [itemA, itemB],
    [],
    (uri) => {
      deletedFiles.push(uri);
      return true;
    }
  );

  assert.deepEqual(res.urisToDelete, []);
  assert.deepEqual(deletedFiles, []);
  assert.ok(res.preservedReasons.includes('image_referenced_by_other_wardrobe_item'));
  assert.ok(
    res.preservedReasons.includes('thumbnail_referenced_by_other_wardrobe_item')
  );
});

test('7. Recolor experiment media protection preserves main photo referenced by saved experiment', () => {
  const target = makeMinimalItem({ thumbnailUri: DOC_THUMB_1 });
  const experiment = {
    id: 'exp-wardrobe-1',
    sourceType: 'wardrobe',
    wardrobeItemId: target.id,
    originalUri: DOC_MAIN_1,
    workingUri: DOC_MAIN_1,
    resultUri: DOC_MAIN_2,
  };
  const deletedFiles = [];

  const res = mediaStore.executeSafeWardrobeDeletion(
    target,
    [target],
    [experiment],
    (uri) => {
      deletedFiles.push(uri);
      return true;
    }
  );

  assert.deepEqual(res.urisToDelete, [DOC_THUMB_1]);
  assert.deepEqual(deletedFiles, [DOC_THUMB_1]);
  assert.ok(res.preservedReasons.includes('image_referenced_by_recolor_experiment'));
});

test('8. Detail view model formats fit, styleTags, sleeveLength, and garmentLength and omits absent values', () => {
  const minimal = makeMinimalItem();
  const minimalVm = detailHelper.formatWardrobeDetailViewModel(minimal);
  assert.equal(minimalVm.fitLabel, null);
  assert.equal(minimalVm.sleeveLengthLabel, null);
  assert.equal(minimalVm.garmentLengthLabel, null);
  assert.deepEqual(minimalVm.styleTagLabels, []);

  const rich = makeMinimalItem({
    fit: 'relaxed',
    sleeveLength: 'three_quarter',
    garmentLength: 'cropped',
    styleTags: ['old-money', 'classic'],
  });
  const richVm = detailHelper.formatWardrobeDetailViewModel(rich);
  assert.equal(richVm.fitLabel, 'Relaxed');
  assert.equal(richVm.sleeveLengthLabel, 'Three-quarter');
  assert.equal(richVm.garmentLengthLabel, 'Cropped');
  assert.deepEqual(richVm.styleTagLabels, ['Old Money', 'Classic']);
});

test('9. getWardrobeImageCandidates orders and deduplicates fallback URIs for cards, pickers, and form previews', () => {
  const withBoth = { thumbnailUri: DOC_THUMB_1, imageUri: DOC_MAIN_1 };
  assert.deepEqual(
    wardrobeModel.getWardrobeImageCandidates(withBoth, { preferThumbnail: true }),
    [DOC_THUMB_1, DOC_MAIN_1]
  );
  assert.deepEqual(
    wardrobeModel.getWardrobeImageCandidates(withBoth, { preferThumbnail: false }),
    [DOC_MAIN_1, DOC_THUMB_1]
  );

  // Deduplicates when thumbnailUri and imageUri are identical
  const identical = { thumbnailUri: DOC_MAIN_1, imageUri: DOC_MAIN_1 };
  assert.deepEqual(
    wardrobeModel.getWardrobeImageCandidates(identical, { preferThumbnail: true }),
    [DOC_MAIN_1]
  );

  // Handles missing thumbnailUri, missing imageUri, and null safely
  assert.deepEqual(
    wardrobeModel.getWardrobeImageCandidates({ imageUri: DOC_MAIN_1 }),
    [DOC_MAIN_1]
  );
  assert.deepEqual(
    wardrobeModel.getWardrobeImageCandidates({ thumbnailUri: DOC_THUMB_1 }),
    [DOC_THUMB_1]
  );
  assert.deepEqual(wardrobeModel.getWardrobeImageCandidates(null), []);
});
