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

const previewHelper = await import('../outfitPreviewHelper.js');
const outfitModel = await import('../outfitModel.js');
const wardrobeModel = await import('../wardrobeModel.js');

function makeGarment(id, category, garmentType, hex = '#604638') {
  return wardrobeModel.createWardrobeItem({
    id,
    assetId: `asset-${id}`,
    imageUri: `file:///documents/stylestudio/media/wardrobe/${id}.jpg`,
    thumbnailUri: `file:///documents/stylestudio/media/thumbnails/${id}-thumb.jpg`,
    width: 1152,
    height: 1536,
    category,
    garmentType,
    mainColor: { hex },
  });
}

test('1. Dress outfit groups full-body dress into mainLook along with outerwear, shoes, bags, and accessories', () => {
  const dress = makeGarment('w-dress', 'dresses', 'Silk Slip Dress', '#792F3D');
  const coat = makeGarment('w-coat', 'outerwear', 'Wool Coat', '#604638');
  const heels = makeGarment('w-shoes', 'shoes', 'Heels', '#252525');
  const clutch = makeGarment('w-bag', 'bags', 'Clutch', '#D5C5B2');
  const scarf = makeGarment('w-acc', 'accessories', 'Silk Scarf', '#F5F0E8');

  const outfit = outfitModel.createOutfit({
    id: 'o-evening',
    name: 'Evening Silk',
    garmentIds: ['w-acc', 'w-coat', 'w-dress', 'w-shoes', 'w-bag'],
  });

  const slots = previewHelper.organizeOutfitPreviewSlots(outfit, [
    dress,
    coat,
    heels,
    clutch,
    scarf,
  ]);

  assert.equal(slots.hasDress, true);
  assert.equal(slots.isEmpty, false);
  assert.equal(slots.isComplete, true);
  // Preserves exact original object references
  assert.equal(slots.dresses[0], dress);
  assert.equal(slots.outerwear[0], coat);
  assert.equal(slots.shoes[0], heels);
  assert.equal(slots.bags[0], clutch);
  assert.equal(slots.accessories[0], scarf);
  assert.deepEqual(slots.mainLook, [dress]);
  // Bags always precede accessories in finishingTouches deterministically
  assert.deepEqual(slots.finishingTouches, [clutch, scarf]);
});

test('2. Top + bottom outfit and multiple items in the same category preserve deterministic order', () => {
  const top1 = makeGarment('w-top-1', 'tops', 'Camisole', '#F5F0E8');
  const top2 = makeGarment('w-top-2', 'tops', 'Cardigan', '#D5C5B2');
  const bottom = makeGarment('w-bot-1', 'bottoms', 'Tailored Trousers', '#604638');
  const acc1 = makeGarment('w-acc-1', 'accessories', 'Belt', '#252525');
  const acc2 = makeGarment('w-acc-2', 'accessories', 'Watch', '#C8A986');

  const outfit = outfitModel.createOutfit({
    id: 'o-layered',
    name: 'Layered Tailoring',
    garmentIds: ['w-bot-1', 'w-top-1', 'w-top-2', 'w-acc-1', 'w-acc-2'],
  });

  const slots = previewHelper.organizeOutfitPreviewSlots(outfit, [
    top1,
    top2,
    bottom,
    acc1,
    acc2,
  ]);

  assert.equal(slots.hasDress, false);
  assert.deepEqual(
    slots.tops.map((i) => i.id),
    ['w-top-1', 'w-top-2']
  );
  assert.deepEqual(
    slots.bottoms.map((i) => i.id),
    ['w-bot-1']
  );
  // mainLook puts tops before bottoms deterministically
  assert.deepEqual(
    slots.mainLook.map((i) => i.id),
    ['w-top-1', 'w-top-2', 'w-bot-1']
  );
  assert.deepEqual(
    slots.finishingTouches.map((i) => i.id),
    ['w-acc-1', 'w-acc-2']
  );
});

test('3. Missing or deleted wardrobe garments and empty outfits are handled safely', () => {
  const top = makeGarment('w-top', 'tops', 'Blouse', '#F5F0E8');
  const partialOutfit = outfitModel.createOutfit({
    id: 'o-partial',
    name: 'Partial Look',
    garmentIds: ['w-top', 'w-deleted-1', 'w-deleted-2'],
  });

  const partialSlots = previewHelper.organizeOutfitPreviewSlots(partialOutfit, [top]);
  assert.equal(partialSlots.isEmpty, false);
  assert.equal(partialSlots.isComplete, false);
  assert.equal(partialSlots.missingCount, 2);
  assert.deepEqual(partialSlots.missingIds, ['w-deleted-1', 'w-deleted-2']);
  assert.equal(partialSlots.mainLook.length, 1);

  const emptySlots = previewHelper.organizeOutfitPreviewSlots(null, [top]);
  assert.equal(emptySlots.isEmpty, true);
  assert.deepEqual(emptySlots.mainLook, []);
  assert.deepEqual(emptySlots.finishingTouches, []);
  assert.equal(emptySlots.missingCount, 0);
});

test('4. Color story extraction deduplicates canonical HEX, tracks counts, and ignores invalid/missing colors', () => {
  const items = [
    makeGarment('w-1', 'tops', 'Shirt', '#f5f0e8'),
    makeGarment('w-2', 'outerwear', 'Coat', '#792f3d'),
    makeGarment('w-3', 'bags', 'Tote', '#F5F0E8'), // duplicate canonical hex
    { id: 'bad-1', mainColor: { hex: 'not-a-hex' } },
    { id: 'bad-2', mainColor: null },
    null,
  ];

  const story = previewHelper.extractOutfitColorStory(items);
  assert.equal(story.length, 2);
  assert.equal(story[0].hex, '#F5F0E8');
  assert.equal(story[0].count, 2);
  assert.ok(story[0].name.length > 0);
  assert.equal(story[1].hex, '#792F3D');
  assert.equal(story[1].count, 1);

  assert.deepEqual(previewHelper.extractOutfitColorStory([]), []);
  assert.deepEqual(previewHelper.extractOutfitColorStory(null), []);
});

test('5. Preview integration preserves saved outfit/wardrobe data and enforces single-modal visibility transitions', () => {
  const top = makeGarment('w-1', 'tops', 'Silk Blouse', '#F5F0E8');
  const bottom = makeGarment('w-2', 'bottoms', 'Trousers', '#604638');
  const wardrobe = [top, bottom];
  const outfit = outfitModel.createOutfit({
    id: 'o-int-1',
    name: 'Editorial Workday',
    garmentIds: ['w-1', 'w-2'],
    isFavorite: true,
  });
  const outfitBefore = JSON.stringify(outfit);
  const wardrobeBefore = JSON.stringify(wardrobe);

  // Mirrors OutfitStudioScreen mutually exclusive modal visibility rules
  const computeModalVisibility = ({ selectedOutfit, previewVisible, composerVisible }) => ({
    detail: Boolean(selectedOutfit) && !composerVisible && !previewVisible,
    preview: Boolean(selectedOutfit) && previewVisible && !composerVisible,
    composer: Boolean(composerVisible),
  });

  // 1. Open detail
  let state = { selectedOutfit: outfit, previewVisible: false, composerVisible: false };
  let vis = computeModalVisibility(state);
  assert.deepEqual(vis, { detail: true, preview: false, composer: false });

  // 2. Tap Preview Look -> preview opens, detail hides (never stacked)
  state = { ...state, previewVisible: true };
  vis = computeModalVisibility(state);
  assert.deepEqual(vis, { detail: false, preview: true, composer: false });

  // Previewing computes slots & color story without mutating outfit or wardrobe
  const slots = previewHelper.organizeOutfitPreviewSlots(state.selectedOutfit, wardrobe);
  const story = previewHelper.extractOutfitColorStory(slots.resolvedItems);
  assert.equal(slots.mainLook.length, 2);
  assert.equal(story.length, 2);
  assert.equal(JSON.stringify(outfit), outfitBefore);
  assert.equal(JSON.stringify(wardrobe), wardrobeBefore);

  // 3. Close preview -> returns cleanly to detail for the same outfit
  state = { ...state, previewVisible: false };
  vis = computeModalVisibility(state);
  assert.deepEqual(vis, { detail: true, preview: false, composer: false });

  // 4. Open Edit from detail -> only composer visible
  state = { ...state, previewVisible: false, composerVisible: true };
  vis = computeModalVisibility(state);
  assert.deepEqual(vis, { detail: false, preview: false, composer: true });
});
