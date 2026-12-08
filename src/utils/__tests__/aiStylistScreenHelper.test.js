import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

registerHooks({
  resolve(specifier, context, nextResolve) {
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

const engine = await import('../aiStylistEngine.js');
const helper = await import('../aiStylistScreenHelper.js');
const outfitModel = await import('../outfitModel.js');

const SAMPLE_WARDROBE = [
  {
    id: 'top-1',
    category: 'tops',
    garmentType: 'Silk Blouse',
    title: 'Ivory Blouse',
    mainColor: { hex: '#F5F0E8', name: 'Ivory' },
    seasons: ['spring', 'autumn'],
  },
  {
    id: 'top-2',
    category: 'tops',
    garmentType: 'Knit Sweater',
    title: 'Navy Knit',
    mainColor: { hex: '#233044', name: 'Navy' },
    seasons: ['autumn', 'winter'],
  },
  {
    id: 'bottom-1',
    category: 'bottoms',
    garmentType: 'Tailored Trousers',
    title: 'Camel Trousers',
    mainColor: { hex: '#C8A986', name: 'Camel' },
    seasons: ['autumn', 'winter'],
  },
  {
    id: 'shoes-1',
    category: 'shoes',
    garmentType: 'Loafers',
    title: 'Espresso Loafers',
    mainColor: { hex: '#604638', name: 'Espresso' },
    seasons: ['spring', 'autumn'],
  },
];

test('1. Discover style handoff preselects chosen style while preserving profile preferences', () => {
  const state = helper.resolveInitialStylistState({
    initialStyleId: 'old-money',
    userStyleProfile: {
      preferredStyles: ['minimalist'],
      occasions: ['work_office'],
      preferredSeasons: ['autumn'],
    },
  });

  assert.equal(state.selectedStyle, 'old-money');
  assert.equal(state.selectedOccasion, 'work_office');
  assert.equal(state.selectedSeason, 'autumn');
  assert.equal(state.fromDiscoverStyle, true);

  // Without Discover style, falls back to user's saved preferred style
  const fallbackState = helper.resolveInitialStylistState({
    initialStyleId: null,
    userStyleProfile: {
      preferredStyles: ['minimalist'],
      occasions: ['evening_dinner'],
      preferredSeasons: ['winter'],
    },
  });
  assert.equal(fallbackState.selectedStyle, 'minimalist');
  assert.equal(fallbackState.fromDiscoverStyle, false);
});

test('2. Save payload produces a valid outfitModel record and detects duplicate saves', () => {
  const result = engine.generateOutfitRecommendations({
    wardrobeItems: SAMPLE_WARDROBE,
    requestedStyle: 'old-money',
    occasion: 'work_office',
    season: 'autumn',
  });
  const rec = result.recommendations[0];
  assert.ok(rec);

  const payload = helper.buildOutfitPayloadFromRecommendation(rec, 0);
  assert.ok(payload);
  assert.deepEqual(payload.garmentIds, rec.garmentIds);
  assert.equal(payload.styleId, 'old-money');
  assert.equal(payload.styleName, 'Old Money');
  assert.ok(payload.notes.includes('Local Rule-Based Stylist'));

  // Must pass real outfitModel.createOutfit validation
  const createdOutfit = outfitModel.createOutfit(payload);
  assert.ok(createdOutfit);
  assert.deepEqual(createdOutfit.garmentIds, rec.garmentIds);

  // Duplicate save detection recognizes same garment set even in different order
  assert.equal(helper.isRecommendationAlreadySaved(rec, []), false);
  assert.equal(helper.isRecommendationAlreadySaved(rec, [createdOutfit]), true);
  assert.equal(
    helper.isRecommendationAlreadySaved(rec, [
      { ...createdOutfit, garmentIds: [...createdOutfit.garmentIds].reverse() },
    ]),
    true
  );
});

test('3. Targeted piece swap routes through swapOutfitPiece and preserves unaffected IDs', () => {
  const result = engine.generateOutfitRecommendations({
    wardrobeItems: SAMPLE_WARDROBE,
    requestedStyle: 'old-money',
    occasion: 'work_office',
    season: 'autumn',
  });
  const rec = result.recommendations[0];
  const currentTopId = rec.garmentIds.find((id) => id.startsWith('top-'));

  const { targetItem, alternatives } = helper.getSwapAlternativesForGarment(
    rec,
    currentTopId,
    SAMPLE_WARDROBE
  );
  assert.equal(targetItem.id, currentTopId);
  assert.equal(alternatives.length, 1);

  const swapped = helper.applyRecommendationPieceSwap({
    recommendation: rec,
    targetGarmentId: currentTopId,
    preferredReplacementId: alternatives[0].id,
    wardrobeItems: SAMPLE_WARDROBE,
    requestedStyle: 'old-money',
    occasion: 'work_office',
    season: 'autumn',
  });

  assert.equal(swapped.success, true);
  assert.equal(swapped.newGarmentId, alternatives[0].id);
  assert.ok(swapped.recommendation.garmentIds.includes('bottom-1'));
  assert.ok(swapped.recommendation.garmentIds.includes('shoes-1'));
  assert.ok(!swapped.recommendation.garmentIds.includes(currentTopId));
});

test('4. Discover style handoff does not inherit conflicting Profile occasions', () => {
  // User's Profile has work_office, but they tap Sporty from Discover
  const sportyFromDiscover = helper.resolveInitialStylistState({
    initialStyleId: 'sporty',
    userStyleProfile: {
      preferredStyles: ['classic'],
      occasions: ['work_office'],
      preferredSeasons: ['autumn'],
    },
  });
  assert.equal(sportyFromDiscover.selectedStyle, 'sporty');
  assert.equal(sportyFromDiscover.selectedOccasion, null);
  assert.equal(sportyFromDiscover.selectedSeason, 'autumn');

  // If Profile also has a compatible occasion (e.g. everyday), it picks that one
  const streetFromDiscover = helper.resolveInitialStylistState({
    initialStyleId: 'streetwear',
    userStyleProfile: {
      occasions: ['work_office', 'everyday'],
      preferredSeasons: ['spring'],
    },
  });
  assert.equal(streetFromDiscover.selectedStyle, 'streetwear');
  assert.equal(streetFromDiscover.selectedOccasion, 'everyday');
  assert.equal(streetFromDiscover.selectedSeason, 'spring');
});
