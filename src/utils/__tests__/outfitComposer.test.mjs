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

const composer = await import('../outfitComposerHelper.js');
const outfitModel = await import('../outfitModel.js');
const wardrobeModel = await import('../wardrobeModel.js');

function makeItem(id, overrides = {}) {
  return wardrobeModel.createWardrobeItem({
    id,
    assetId: `asset-${id}`,
    imageUri: `file:///documents/stylestudio/media/wardrobe/${id}.jpg`,
    thumbnailUri: `file:///documents/stylestudio/media/thumbnails/${id}-thumb.jpg`,
    width: 1152,
    height: 1536,
    category: 'tops',
    garmentType: 'Blouse',
    mainColor: { hex: '#F5F0E8' },
    ...overrides,
  });
}

test('1. Multi-selection, deselection, and duplicate ID prevention work cleanly', () => {
  let ids = [];
  ids = composer.toggleGarmentSelection(ids, 'w-1');
  ids = composer.toggleGarmentSelection(ids, 'w-2');
  assert.deepEqual(ids, ['w-1', 'w-2']);

  // Duplicate IDs passed in are deduplicated and toggling an existing ID deselects it
  assert.deepEqual(
    composer.toggleGarmentSelection(['w-1', 'w-1', ' w-2 '], 'w-3'),
    ['w-1', 'w-2', 'w-3']
  );
  ids = composer.toggleGarmentSelection(ids, 'w-1');
  assert.deepEqual(ids, ['w-2']);

  // Removing a single garment
  assert.deepEqual(
    composer.removeGarmentFromSelection(['w-1', 'w-2', 'w-3'], 'w-2'),
    ['w-1', 'w-3']
  );

  // Invalid / URI tokens are ignored
  assert.deepEqual(
    composer.toggleGarmentSelection(['w-1'], 'file:///documents/bad.jpg'),
    ['w-1']
  );
});

test('2. Missing wardrobe item handling reconciles selection and reports clear validation message', () => {
  const wardrobe = [makeItem('w-1')];
  const reconciled = composer.reconcileGarmentSelection(
    ['w-1', 'w-deleted'],
    wardrobe
  );
  assert.deepEqual(reconciled.validIds, ['w-1']);
  assert.deepEqual(reconciled.removedIds, ['w-deleted']);
  assert.equal(reconciled.removedCount, 1);

  // Validation surfaces useful message when a selected piece was deleted
  const check = composer.validateOutfitComposerState(
    { name: 'Morning Look', garmentIds: ['w-1', 'w-deleted'] },
    wardrobe
  );
  assert.equal(check.valid, false);
  assert.ok(check.errors.garments.includes('removed from My Wardrobe'));

  // When all pieces were deleted
  const checkNone = composer.validateOutfitComposerState(
    { name: 'Orphaned Look', garmentIds: ['w-deleted'] },
    wardrobe
  );
  assert.equal(checkNone.valid, false);
  assert.ok(checkNone.errors.garments.includes('no longer available'));
});

test('3. Create mode preserves selectedStyle inspiration and validates required fields', () => {
  const wardrobe = [makeItem('w-1'), makeItem('w-2')];
  const style = { id: 'old-money', name: 'Old Money' };

  const initial = composer.createInitialOutfitComposerState({
    selectedStyle: style,
    wardrobeItems: wardrobe,
  });
  assert.equal(initial.styleId, 'old-money');
  assert.equal(initial.styleName, 'Old Money');
  assert.deepEqual(initial.garmentIds, []);

  // Empty state fails validation
  const bad = composer.validateOutfitComposerState(initial, wardrobe);
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.name);
  assert.ok(bad.errors.garments);

  // Valid create builds clean schema-compliant payload with no media URIs
  const payload = composer.buildOutfitSubmitPayload(
    {
      ...initial,
      name: '  Classic Weekend  ',
      garmentIds: ['w-1', 'w-2'],
      occasion: 'Weekend',
      season: 'autumn',
      notes: 'Add loafers',
      isFavorite: true,
    },
    wardrobe
  );
  assert.ok(payload);
  assert.equal(payload.name, 'Classic Weekend');
  assert.deepEqual(payload.garmentIds, ['w-1', 'w-2']);
  assert.equal(payload.styleId, 'old-money');
  assert.equal(payload.styleName, 'Old Money');
  assert.equal(payload.occasion, 'Weekend');
  assert.equal(payload.season, 'autumn');
  assert.equal(payload.notes, 'Add loafers');
  assert.equal(payload.isFavorite, true);

  const created = outfitModel.createOutfit(payload);
  assert.ok(created);
  assert.equal('imageUri' in created, false);
  assert.equal('thumbnailUri' in created, false);
});

test('4. Edit mode prefills existing outfit, tracks missing pieces, and updates cleanly', () => {
  const wardrobe = [makeItem('w-1'), makeItem('w-3')];
  const existing = outfitModel.createOutfit({
    id: 'outfit-edit-1',
    name: 'Studio Monochrome',
    garmentIds: ['w-1', 'w-deleted'],
    styleId: 'minimalist',
    styleName: 'Minimalist',
    occasion: 'Office',
    season: 'winter',
    notes: 'Structured coat',
    isFavorite: true,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
  });

  const editState = composer.createInitialOutfitComposerState({
    initialOutfit: existing,
    wardrobeItems: wardrobe,
  });

  assert.equal(editState.name, 'Studio Monochrome');
  assert.deepEqual(editState.garmentIds, ['w-1']);
  assert.equal(editState.missingGarmentCount, 1);
  assert.equal(editState.styleId, 'minimalist');
  assert.equal(editState.styleName, 'Minimalist');
  assert.equal(editState.occasion, 'Office');
  assert.equal(editState.season, 'winter');
  assert.equal(editState.notes, 'Structured coat');
  assert.equal(editState.isFavorite, true);

  // User adds w-3 and saves
  const nextIds = composer.toggleGarmentSelection(editState.garmentIds, 'w-3');
  const patch = composer.buildOutfitSubmitPayload(
    { ...editState, garmentIds: nextIds, occasion: 'Gallery' },
    wardrobe
  );
  assert.ok(patch);
  const updated = outfitModel.updateOutfit(existing, patch);
  assert.equal(updated.id, existing.id);
  assert.equal(updated.createdAt, existing.createdAt);
  assert.deepEqual(updated.garmentIds, ['w-1', 'w-3']);
  assert.equal(updated.occasion, 'Gallery');
  assert.equal(updated.styleId, 'minimalist');
});
