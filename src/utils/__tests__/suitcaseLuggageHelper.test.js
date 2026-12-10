import assert from 'node:assert/strict';
import test from 'node:test';
import * as luggageHelper from '../suitcaseLuggageHelper.js';
import * as suitcaseModel from '../suitcaseModel.js';

const WARDROBE = [
  { id: 't1', name: 'White Tee', category: 'tops', subCategory: 'T-Shirt' },
  { id: 't2', name: 'Silk Blouse', category: 'tops', subCategory: 'Blouse' },
  { id: 't3', name: 'Knit Sweater', category: 'tops', subCategory: 'Knit Sweater' },
  { id: 't4', name: 'Poplin Shirt', category: 'tops', subCategory: 'Shirt' },
  { id: 't5', name: 'Cashmere Turtleneck', category: 'tops', subCategory: 'Turtleneck' },
  { id: 't6', name: 'Linen Tank', category: 'tops', subCategory: 'Tank Top' },
  { id: 'b1', name: 'Indigo Jeans', category: 'bottoms', subCategory: 'Jeans' },
  { id: 'b2', name: 'Wool Trousers', category: 'bottoms', subCategory: 'Trousers' },
  { id: 'b3', name: 'Midi Skirt', category: 'bottoms', subCategory: 'Midi Skirt' },
  { id: 'd1', name: 'Evening Dress', category: 'dresses', subCategory: 'Evening Dress' },
  { id: 'o1', name: 'Espresso Wool Coat', category: 'outerwear', subCategory: 'Wool Coat' },
  { id: 'o2', name: 'Waterproof Trench Coat', category: 'outerwear', subCategory: 'Trench Coat' },
  { id: 'o3', name: 'Tailored Blazer', category: 'outerwear', subCategory: 'Tailored Blazer' },
  { id: 's1', name: 'White Sneakers', category: 'shoes', subCategory: 'Sneakers' },
  { id: 's2', name: 'Leather Ankle Boots', category: 'shoes', subCategory: 'Ankle Boots' },
  { id: 's3', name: 'Burgundy Loafers', category: 'shoes', subCategory: 'Loafers' },
  { id: 'bag1', name: 'Crossbody Bag', category: 'bags', subCategory: 'Crossbody Bag' },
  { id: 'acc1', name: 'Silk Scarf', category: 'accessories', subCategory: 'Silk Scarf' },
];

function makeWardrobeEntries(ids) {
  return ids.map((garmentId, idx) => {
    const found = WARDROBE.find((w) => w.id === garmentId);
    return {
      entryId: `pack-${idx + 1}`,
      source: 'wardrobe',
      garmentId,
      customLabel: '',
      category: found ? found.category : 'tops',
      isPacked: false,
      addedBy: 'rule_based',
      recommendedForDestinationIds: [],
      reason: '',
    };
  });
}

test('1. Cabin, Medium, and Large suitcase estimates scale accurately and include honest disclaimers', () => {
  // Short 3-day weekend -> Cabin
  const cabinTrip = {
    id: 'trip-cabin',
    destinations: [
      { destinationId: 'dest1', destinationName: 'Rome', arrivalDate: '2026-05-10', departureDate: '2026-05-12' },
    ],
    items: makeWardrobeEntries(['t1', 't2', 'b1', 's1', 'acc1']),
  };
  const cabinRes = luggageHelper.calculateLuggageRecommendation(cabinTrip, WARDROBE);
  assert.equal(cabinRes.recommendedSize, 'cabin');
  assert.equal(cabinRes.recommendedLabel, 'Cabin Suitcase');
  assert.equal(cabinRes.isEstimate, true);
  assert.ok(cabinRes.explanation.includes('3-day trip'));
  assert.ok(cabinRes.explanation.includes('3 clothing items'));
  assert.ok(cabinRes.explanation.includes('1 pair of shoes'));
  assert.ok(cabinRes.disclaimer.toLowerCase().includes('estimate only'));

  // 7-day trip with 2 shoes & 1 coat -> Medium
  const mediumTrip = {
    id: 'trip-medium',
    destinations: [
      { destinationId: 'dest1', destinationName: 'Paris', arrivalDate: '2026-10-10', departureDate: '2026-10-16' },
    ],
    items: makeWardrobeEntries(['t1', 't2', 't3', 't4', 'b1', 'b2', 'o1', 's1', 's2']),
  };
  const mediumRes = luggageHelper.calculateLuggageRecommendation(mediumTrip, WARDROBE);
  assert.equal(mediumRes.recommendedSize, 'medium');
  assert.equal(mediumRes.recommendedLabel, 'Medium Suitcase');
  assert.ok(mediumRes.explanation.includes('7-day trip'));
  assert.ok(mediumRes.explanation.includes('2 pairs of shoes'));

  // 12-day multi-stop trip with bulky outerwear & 3 pairs of shoes -> Large
  const largeTrip = {
    id: 'trip-large',
    destinations: [
      { destinationId: 'dest1', destinationName: 'Zurich', arrivalDate: '2026-12-01', departureDate: '2026-12-05' },
      { destinationId: 'dest2', destinationName: 'Paris', arrivalDate: '2026-12-06', departureDate: '2026-12-09' },
      { destinationId: 'dest3', destinationName: 'Milan', arrivalDate: '2026-12-10', departureDate: '2026-12-12' },
    ],
    items: makeWardrobeEntries([
      't1', 't2', 't3', 't4', 't5', 't6',
      'b1', 'b2', 'b3', 'd1',
      'o1', 'o2', 'o3',
      's1', 's2', 's3',
      'bag1',
    ]),
  };
  const largeRes = luggageHelper.calculateLuggageRecommendation(largeTrip, WARDROBE);
  assert.equal(largeRes.recommendedSize, 'large');
  assert.equal(largeRes.recommendedLabel, 'Large Suitcase');
  assert.ok(largeRes.explanation.includes('12-day trip across 3 destinations'));
});

test('2. Bulky outerwear and additional shoes escalate luggage size even on shorter trips', () => {
  const baseTrip = {
    id: 'trip-short',
    destinations: [
      { destinationId: 'dest1', destinationName: 'Berlin', arrivalDate: '2026-12-10', departureDate: '2026-12-12' },
    ],
    items: makeWardrobeEntries(['t1', 't2', 'b1', 's1']),
  };
  const baseRes = luggageHelper.calculateLuggageRecommendation(baseTrip, WARDROBE);
  assert.equal(baseRes.recommendedSize, 'cabin');

  // Adding 2 bulky coats + boots escalates to medium
  const escalatedTrip = {
    ...baseTrip,
    items: makeWardrobeEntries(['t1', 't2', 'b1', 'o1', 'o2', 's1', 's2']),
  };
  const escalatedRes = luggageHelper.calculateLuggageRecommendation(escalatedTrip, WARDROBE);
  assert.equal(escalatedRes.recommendedSize, 'medium');
  assert.ok(escalatedRes.score > baseRes.score);
  assert.equal(escalatedRes.breakdown.bulkyOuterwearCount, 2);
  assert.equal(escalatedRes.breakdown.shoesCount, 2);
});

test('3. Gap days and multiple destinations are reflected via getTripDateSpan', () => {
  // Dec 10–11 + Dec 16–17 => 8 total days (4 destinationDays + 4 gapDays)
  const gapTrip = {
    id: 'trip-gap',
    destinations: [
      { destinationId: 'd1', destinationName: 'Paris', arrivalDate: '2026-05-10', departureDate: '2026-05-11' },
      { destinationId: 'd2', destinationName: 'Nice', arrivalDate: '2026-05-16', departureDate: '2026-05-17' },
    ],
    items: makeWardrobeEntries(['t1', 't2', 'b1', 's1']),
  };

  const res = luggageHelper.calculateLuggageRecommendation(gapTrip, WARDROBE);
  assert.equal(res.breakdown.totalDays, 8);
  assert.equal(res.breakdown.destinationDays, 4);
  assert.equal(res.breakdown.gapDays, 4);
  assert.equal(res.breakdown.destinationCount, 2);
  // 8-day span escalates beyond Cabin
  assert.equal(res.recommendedSize, 'medium');
});

test('4. Custom essentials are counted separately and deleted wardrobe items are NOT counted as real garments', () => {
  const trip = {
    id: 'trip-deleted',
    destinations: [
      { destinationId: 'd1', destinationName: 'London', arrivalDate: '2026-06-10', departureDate: '2026-06-12' },
    ],
    items: [
      ...makeWardrobeEntries(['t1', 'b1']),
      // Deleted wardrobe item (garmentId does not exist in WARDROBE)
      {
        entryId: 'pack-deleted',
        source: 'wardrobe',
        garmentId: 'deleted-coat-999',
        customLabel: '',
        category: 'outerwear',
        isPacked: false,
        addedBy: 'manual',
        recommendedForDestinationIds: [],
        reason: '',
      },
      // Custom essentials
      {
        entryId: 'pack-custom-1',
        source: 'custom',
        garmentId: null,
        customLabel: 'Passport',
        category: 'essentials',
        isPacked: true,
        addedBy: 'manual',
        recommendedForDestinationIds: [],
        reason: '',
      },
      {
        entryId: 'pack-custom-2',
        source: 'custom',
        garmentId: null,
        customLabel: 'Phone Charger',
        category: 'essentials',
        isPacked: false,
        addedBy: 'manual',
        recommendedForDestinationIds: [],
        reason: '',
      },
    ],
  };

  const res = luggageHelper.calculateLuggageRecommendation(trip, WARDROBE);
  assert.equal(res.breakdown.wardrobeItemCount, 2);
  assert.equal(res.breakdown.clothingCount, 2);
  assert.equal(res.breakdown.bulkyOuterwearCount, 0); // Deleted coat was NOT counted!
  assert.equal(res.breakdown.missingWardrobeCount, 1);
  assert.equal(res.breakdown.customEssentialsCount, 2);
  assert.ok(res.explanation.includes('2 custom essentials'));
});

test('5. Empty packing list and deterministic output behave safely', () => {
  const emptyTrip = { id: 'empty', destinations: [], items: [] };
  const run1 = luggageHelper.calculateLuggageRecommendation(emptyTrip, WARDROBE);
  const run2 = luggageHelper.calculateLuggageRecommendation(emptyTrip, WARDROBE);

  assert.equal(run1.recommendedSize, 'cabin');
  assert.equal(run1.score, 0);
  assert.equal(run1.isEstimate, true);
  assert.deepEqual(run1, run2);
});

test('6. selectedLuggageSize user override normalizes legacy trips, resets cleanly, and NEVER mutates trip.items', () => {
  // Legacy trip without selectedLuggageSize normalizes to null
  const legacyNormalized = suitcaseModel.normalizeTrip({
    id: 'legacy-trip',
    title: 'Legacy Trip',
    destinations: [
      { destinationId: 'd1', destinationName: 'Rome', arrivalDate: '2026-05-10', departureDate: '2026-05-12' },
    ],
    items: makeWardrobeEntries(['t1', 'b1', 's1']),
  });
  assert.equal(legacyNormalized.selectedLuggageSize, null);

  let state = suitcaseModel.createEmptySuitcaseState('2026-12-08T10:00:00.000Z');
  const created = suitcaseModel.createTrip(state, {
    title: 'Override Trip',
    destinations: [
      { destinationId: 'd1', destinationName: 'Rome', arrivalDate: '2026-05-10', departureDate: '2026-05-12' },
    ],
    items: makeWardrobeEntries(['t1', 'b1', 's1']),
  });
  state = created.state;
  const originalItems = state.trips[0].items;
  const itemsSnapshot = structuredClone(originalItems);

  // User overrides cabin -> large
  const overridden = suitcaseModel.setTripLuggageSize(state, created.trip.id, 'large');
  assert.equal(overridden.trip.selectedLuggageSize, 'large');
  // Strict non-mutation of trip.items
  assert.strictEqual(overridden.trip.items, originalItems);
  assert.deepEqual(overridden.trip.items, itemsSnapshot);

  const recWithOverride = luggageHelper.calculateLuggageRecommendation(overridden.trip, WARDROBE);
  assert.equal(recWithOverride.recommendedSize, 'cabin');
  assert.equal(recWithOverride.effectiveSize, 'large');
  assert.equal(recWithOverride.isUserOverride, true);

  // Resetting override to null restores calculated size
  const reset = suitcaseModel.setTripLuggageSize(overridden.state, created.trip.id, null);
  assert.equal(reset.trip.selectedLuggageSize, null);
  const recAfterReset = luggageHelper.calculateLuggageRecommendation(reset.trip, WARDROBE);
  assert.equal(recAfterReset.effectiveSize, 'cabin');
  assert.equal(recAfterReset.isUserOverride, false);
});

test('7. Canonical wardrobeModel fields (title, garmentType, subcategory) classify heavy outerwear and bulky footwear accurately', () => {
  const canonicalWardrobe = [
    // Heavy outerwear via title (no name, no subCategory)
    { id: 'cw-coat-title', title: 'Espresso Wool Coat', garmentType: 'Jacket', subcategory: null, category: 'outerwear' },
    // Heavy outerwear via garmentType only (empty title)
    { id: 'cw-coat-type', title: '', garmentType: 'Trench Coat', subcategory: null, category: 'outerwear' },
    // Heavy outerwear via canonical subcategory only
    { id: 'cw-coat-subcat', title: '', garmentType: 'Jacket', subcategory: 'Puffer', category: 'outerwear' },
    // Light outerwear (not heavy)
    { id: 'cw-blazer', title: 'Linen Blazer', garmentType: 'Tailored Blazer', subcategory: null, category: 'outerwear' },
    // Bulky footwear via garmentType only
    { id: 'cw-boots', title: '', garmentType: 'Ankle Boots', subcategory: null, category: 'shoes' },
    // Regular footwear
    { id: 'cw-sneakers', title: 'White Sneakers', garmentType: 'Sneakers', subcategory: null, category: 'shoes' },
    // Legacy record with missing optional metadata
    { id: 'cw-legacy-outer', category: 'outerwear' },
  ];

  const baseTrip = {
    id: 'trip-canonical-luggage',
    destinations: [
      { destinationId: 'd1', destinationName: 'Milan', arrivalDate: '2026-05-10', departureDate: '2026-05-12' },
    ],
  };

  // Heavy outerwear scores 3.0 vs light outerwear 2.2
  const heavyTitleRes = luggageHelper.calculateLuggageRecommendation(
    { ...baseTrip, items: makeWardrobeEntries(['cw-coat-title']) },
    canonicalWardrobe
  );
  const heavyTypeRes = luggageHelper.calculateLuggageRecommendation(
    { ...baseTrip, items: makeWardrobeEntries(['cw-coat-type']) },
    canonicalWardrobe
  );
  const heavySubcatRes = luggageHelper.calculateLuggageRecommendation(
    { ...baseTrip, items: makeWardrobeEntries(['cw-coat-subcat']) },
    canonicalWardrobe
  );
  const lightRes = luggageHelper.calculateLuggageRecommendation(
    { ...baseTrip, items: makeWardrobeEntries(['cw-blazer']) },
    canonicalWardrobe
  );
  const legacyRes = luggageHelper.calculateLuggageRecommendation(
    { ...baseTrip, items: makeWardrobeEntries(['cw-legacy-outer']) },
    canonicalWardrobe
  );

  assert.equal(heavyTitleRes.score, 3);
  assert.equal(heavyTypeRes.score, 3);
  assert.equal(heavySubcatRes.score, 3);
  assert.equal(lightRes.score, 2.2);
  assert.equal(legacyRes.score, 2.2);

  // Bulky footwear scores 2.5 vs regular sneakers 2.0
  const bootsRes = luggageHelper.calculateLuggageRecommendation(
    { ...baseTrip, items: makeWardrobeEntries(['cw-boots']) },
    canonicalWardrobe
  );
  const sneakersRes = luggageHelper.calculateLuggageRecommendation(
    { ...baseTrip, items: makeWardrobeEntries(['cw-sneakers']) },
    canonicalWardrobe
  );
  assert.equal(bootsRes.score, 2.5);
  assert.equal(sneakersRes.score, 2);
});
