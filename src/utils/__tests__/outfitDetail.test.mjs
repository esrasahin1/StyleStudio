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

const detailHelper = await import('../outfitDetailHelper.js');
const composerHelper = await import('../outfitComposerHelper.js');
const outfitModel = await import('../outfitModel.js');
const wardrobeModel = await import('../wardrobeModel.js');

function makeGarment(id, overrides = {}) {
  return wardrobeModel.createWardrobeItem({
    id,
    assetId: `asset-${id}`,
    imageUri: `file:///documents/stylestudio/media/wardrobe/${id}.jpg`,
    thumbnailUri: `file:///documents/stylestudio/media/thumbnails/${id}-thumb.jpg`,
    width: 1152,
    height: 1536,
    category: 'outerwear',
    garmentType: 'Blazer',
    mainColor: { hex: '#604638' },
    ...overrides,
  });
}

test('1. Detail formatting handles full metadata and missing optional fields cleanly', () => {
  const wardrobe = [makeGarment('w-1'), makeGarment('w-2', { category: 'bottoms', garmentType: 'Trousers' })];

  const minimal = outfitModel.createOutfit({
    id: 'o-min',
    name: 'Simple Pairing',
    garmentIds: ['w-1'],
    createdAt: '2026-12-06T10:00:00.000Z',
    updatedAt: '2026-12-06T10:00:00.000Z',
  });

  const minVm = detailHelper.formatOutfitDetailViewModel(minimal, wardrobe);
  assert.ok(minVm);
  assert.equal(minVm.name, 'Simple Pairing');
  assert.equal(minVm.resolvedItems.length, 1);
  assert.equal(minVm.missingCount, 0);
  assert.equal(minVm.isComplete, true);
  assert.equal(minVm.styleName, null);
  assert.equal(minVm.occasion, null);
  assert.equal(minVm.seasonLabel, null);
  assert.equal(minVm.notes, null);
  assert.equal(minVm.isFavorite, false);

  const rich = outfitModel.createOutfit({
    id: 'o-rich',
    name: 'Milan Gallery',
    garmentIds: ['w-1', 'w-2'],
    styleId: 'old-money',
    styleName: 'Old Money',
    occasion: 'Evening',
    season: 'autumn',
    notes: 'Gold watch & loafers',
    isFavorite: true,
    createdAt: '2026-12-06T10:00:00.000Z',
    updatedAt: '2026-12-06T10:00:00.000Z',
  });

  const richVm = detailHelper.formatOutfitDetailViewModel(rich, wardrobe);
  assert.equal(richVm.resolvedItems.length, 2);
  assert.equal(richVm.styleName, 'Old Money');
  assert.equal(richVm.occasion, 'Evening');
  assert.equal(richVm.seasonLabel, 'Autumn');
  assert.equal(richVm.notes, 'Gold watch & loafers');
  assert.equal(richVm.isFavorite, true);
  assert.ok(richVm.addedDateLabel);
  assert.equal(detailHelper.formatOutfitDetailViewModel(null, wardrobe), null);
});

test('2. Outfit with zero or partial available garments does not crash and preserves garmentIds', () => {
  const wardrobe = [makeGarment('w-1')];

  const allMissing = outfitModel.createOutfit({
    id: 'o-none',
    name: 'Archived Look',
    garmentIds: ['w-deleted-1', 'w-deleted-2'],
  });
  const vmNone = detailHelper.formatOutfitDetailViewModel(allMissing, wardrobe);
  assert.equal(vmNone.resolvedItems.length, 0);
  assert.equal(vmNone.missingCount, 2);
  assert.deepEqual(vmNone.garmentIds, ['w-deleted-1', 'w-deleted-2']);
  assert.equal(vmNone.isComplete, false);

  const partial = outfitModel.createOutfit({
    id: 'o-part',
    name: 'Partial Look',
    garmentIds: ['w-1', 'w-deleted-1'],
  });
  const vmPart = detailHelper.formatOutfitDetailViewModel(partial, wardrobe);
  assert.equal(vmPart.resolvedItems.length, 1);
  assert.equal(vmPart.missingCount, 1);
  assert.deepEqual(vmPart.missingIds, ['w-deleted-1']);
  assert.deepEqual(vmPart.garmentIds, ['w-1', 'w-deleted-1']);
});

test('3. Delete confirmation requires explicit confirmation and leaves wardrobe intact', () => {
  const outfit = outfitModel.createOutfit({
    id: 'o-del',
    name: 'Weekend Espresso',
    garmentIds: ['w-1'],
  });

  let confirmedId = null;
  let canceled = false;

  const config = detailHelper.createOutfitDeleteConfirmationConfig(outfit, {
    onConfirm: (id) => {
      confirmedId = id;
    },
    onCancel: () => {
      canceled = true;
    },
  });

  assert.equal(config.title, 'Delete Outfit?');
  assert.ok(config.message.includes('Weekend Espresso'));
  assert.ok(config.message.includes('My Wardrobe will remain untouched'));

  const cancelBtn = config.buttons.find((b) => b.style === 'cancel');
  cancelBtn.onPress();
  assert.equal(canceled, true);
  assert.equal(confirmedId, null);

  const deleteBtn = config.buttons.find((b) => b.style === 'destructive');
  deleteBtn.onPress();
  assert.equal(confirmedId, 'o-del');
});

test('4. End-to-end Discover style -> create -> detail -> favorite -> edit flow stays synchronized', () => {
  const wardrobe = [makeGarment('w-1'), makeGarment('w-2')];
  const selectedStyle = { id: 'classic', name: 'Classic' };

  // Create from Discover style
  const createState = composerHelper.createInitialOutfitComposerState({
    selectedStyle,
    wardrobeItems: wardrobe,
  });
  const createPayload = composerHelper.buildOutfitSubmitPayload(
    { ...createState, name: 'Classic Office', garmentIds: ['w-1'] },
    wardrobe
  );
  const created = outfitModel.createOutfit(createPayload);
  assert.equal(created.styleId, 'classic');
  assert.equal(created.styleName, 'Classic');

  // Toggle favorite
  const favorited = outfitModel.toggleOutfitFavorite(created);
  assert.equal(
    detailHelper.formatOutfitDetailViewModel(favorited, wardrobe).isFavorite,
    true
  );

  // Edit via OutfitComposerModal preserving id/createdAt/style
  const editState = composerHelper.createInitialOutfitComposerState({
    initialOutfit: favorited,
    wardrobeItems: wardrobe,
  });
  const editPayload = composerHelper.buildOutfitSubmitPayload(
    { ...editState, garmentIds: ['w-1', 'w-2'], occasion: 'Office' },
    wardrobe
  );
  const updated = outfitModel.updateOutfit(favorited, editPayload);
  const updatedVm = detailHelper.formatOutfitDetailViewModel(updated, wardrobe);
  assert.equal(updatedVm.resolvedItems.length, 2);
  assert.equal(updatedVm.occasion, 'Office');
  assert.equal(updatedVm.styleName, 'Classic');
});
