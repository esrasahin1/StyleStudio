import assert from 'node:assert/strict';
import test from 'node:test';
import * as suitcaseModel from '../suitcaseModel.js';
import * as packingEngine from '../suitcasePackingEngine.js';

const SAMPLE_WARDROBE = [
  // Tops
  { id: 'top-wool-sweater', name: 'Camel Knit Sweater', category: 'tops', subCategory: 'Knit Sweater', season: 'winter', sleeveLength: 'long', styleTags: ['old-money', 'classic'] },
  { id: 'top-turtleneck', name: 'Black Cashmere Turtleneck', category: 'tops', subCategory: 'Turtleneck', season: 'winter', sleeveLength: 'long', styleTags: ['minimalist'] },
  { id: 'top-linen-tank', name: 'Ivory Linen Tank Top', category: 'tops', subCategory: 'Tank Top', season: 'summer', sleeveLength: 'sleeveless', styleTags: ['casual'] },
  { id: 'top-white-tee', name: 'Organic Cotton T-Shirt', category: 'tops', subCategory: 'T-Shirt', season: 'summer', sleeveLength: 'short', styleTags: ['basic', 'casual'] },
  { id: 'top-silk-blouse', name: 'Tailored Silk Blouse', category: 'tops', subCategory: 'Blouse', season: 'spring', sleeveLength: 'long', styleTags: ['classic'] },
  { id: 'top-fleece', name: 'Charcoal Fleece Sweatshirt', category: 'tops', subCategory: 'Fleece / Sweatshirt', season: 'autumn', sleeveLength: 'long', styleTags: ['casual'] },
  { id: 'top-stripe-shirt', name: 'Poplin Button Shirt', category: 'tops', subCategory: 'Shirt', season: 'spring', sleeveLength: 'long', styleTags: ['classic'] },
  { id: 'top-camisole', name: 'Summer Silk Camisole', category: 'tops', subCategory: 'Camisole', season: 'summer', sleeveLength: 'spaghetti_straps', styleTags: ['casual'] },

  // Bottoms
  { id: 'bot-wool-trousers', name: 'Tailored Wool Trousers', category: 'bottoms', subCategory: 'Trousers', season: 'winter', styleTags: ['classic'] },
  { id: 'bot-jeans', name: 'Straight Indigo Jeans', category: 'bottoms', subCategory: 'Jeans', season: 'autumn', styleTags: ['casual'] },
  { id: 'bot-linen-shorts', name: 'Beige Linen Shorts', category: 'bottoms', subCategory: 'Shorts', season: 'summer', styleTags: ['casual'] },
  { id: 'bot-midi-skirt', name: 'Pleated Midi Skirt', category: 'bottoms', subCategory: 'Midi Skirt', season: 'spring', styleTags: ['classic'] },

  // Outerwear
  { id: 'out-wool-coat', name: 'Espresso Wool Coat', category: 'outerwear', subCategory: 'Wool Coat', season: 'winter', styleTags: ['old-money'] },
  { id: 'out-trench', name: 'Waterproof Trench Coat', category: 'outerwear', subCategory: 'Trench Coat', season: 'autumn', styleTags: ['classic'] },
  { id: 'out-blazer', name: 'Tailored Navy Blazer', category: 'outerwear', subCategory: 'Tailored Blazer', season: 'spring', styleTags: ['classic'] },

  // Shoes
  { id: 'shoe-boots', name: 'Leather Ankle Boots', category: 'shoes', subCategory: 'Ankle Boots', season: 'winter', styleTags: ['classic'] },
  { id: 'shoe-sandals', name: 'Strappy Leather Sandals', category: 'shoes', subCategory: 'Sandals', season: 'summer', styleTags: ['casual'] },
  { id: 'shoe-sneakers', name: 'Minimalist White Sneakers', category: 'shoes', subCategory: 'Sneakers', season: 'spring', styleTags: ['casual'] },
  { id: 'shoe-loafers', name: 'Burgundy Leather Loafers', category: 'shoes', subCategory: 'Loafers', season: 'autumn', styleTags: ['old-money'] },

  // Dresses, Bags, Accessories
  { id: 'dress-slip', name: 'Summer Slip Dress', category: 'dresses', subCategory: 'Slip Dress', season: 'summer', styleTags: ['casual'] },
  { id: 'bag-crossbody', name: 'Tan Crossbody Bag', category: 'bags', subCategory: 'Crossbody Bag', season: 'spring', styleTags: ['casual'] },
  { id: 'acc-sunglasses', name: 'Tortoise Sunglasses', category: 'accessories', subCategory: 'Sunglasses', season: 'summer', styleTags: ['classic'] },
  { id: 'acc-gloves', name: 'Cashmere Gloves', category: 'accessories', subCategory: 'Gloves', season: 'winter', styleTags: ['classic'] },
];

test('1. Cold & rainy destination selects warm/rain-ready real garments and cites forecast honestly', () => {
  const trip = {
    id: 'trip-cold-rain',
    title: 'London Winter',
    tripType: 'city_break',
    destinations: [
      {
        destinationId: 'd-lon',
        destinationName: 'London, UK',
        latitude: 51.5074,
        longitude: -0.1278,
        arrivalDate: '2026-12-10',
        departureDate: '2026-12-12',
        weatherSnapshot: {
          status: 'forecast',
          tempMinC: 2,
          tempMaxC: 8,
          precipitationProbMax: 80,
          isRainLikely: true,
          climateBand: 'cold',
        },
      },
    ],
    items: [],
  };

  const result = packingEngine.generateTripPackingSuggestions(trip, SAMPLE_WARDROBE);
  assert.equal(result.assistantLabel, 'Local Rule-Based Packing Assistant');
  assert.equal(result.destinationProfiles[0].dataSource, 'forecast');
  assert.equal(result.destinationProfiles[0].isRainLikely, true);

  const ids = result.suggestions.map((s) => s.garmentId);
  // No duplicate garmentIds
  assert.equal(new Set(ids).size, ids.length);
  // Every suggested garmentId must come from SAMPLE_WARDROBE
  const wardrobeIdSet = new Set(SAMPLE_WARDROBE.map((g) => g.id));
  for (const id of ids) {
    assert.ok(wardrobeIdSet.has(id));
  }

  // Should pick winter/rain outerwear & boots, NOT sandals or linen shorts
  assert.ok(ids.includes('out-wool-coat') || ids.includes('out-trench'));
  assert.ok(ids.includes('shoe-boots'));
  assert.equal(ids.includes('shoe-sandals'), false);
  assert.equal(ids.includes('bot-linen-shorts'), false);

  // Reason clearly cites forecast
  assert.ok(result.suggestions.every((s) => s.reason.includes('forecast:')));
});

test('2. Warm & sunny destination selects light garments and skips heavy winter coats', () => {
  const trip = {
    id: 'trip-warm',
    title: 'Nice Beach',
    tripType: 'beach',
    destinations: [
      {
        destinationId: 'd-nice',
        destinationName: 'Nice, France',
        latitude: 43.7102,
        longitude: 7.262,
        arrivalDate: '2026-07-10',
        departureDate: '2026-07-12',
        weatherSnapshot: {
          status: 'forecast',
          tempMinC: 22,
          tempMaxC: 30,
          precipitationProbMax: 5,
          isRainLikely: false,
          climateBand: 'warm',
        },
      },
    ],
    items: [],
  };

  const result = packingEngine.generateTripPackingSuggestions(trip, SAMPLE_WARDROBE);
  const ids = result.suggestions.map((s) => s.garmentId);

  assert.equal(result.targets.outerwear, 0);
  assert.equal(ids.includes('out-wool-coat'), false);
  assert.ok(ids.includes('shoe-sandals'));
  assert.ok(ids.includes('bot-linen-shorts'));
  assert.ok(ids.includes('top-linen-tank') || ids.includes('top-white-tee'));
});

test('3. Contrasting multi-destination climates cover both stops without duplicating garmentIds', () => {
  const trip = {
    id: 'trip-contrast',
    title: 'Alps to Riviera',
    tripType: 'leisure',
    destinations: [
      {
        destinationId: 'd-zurich',
        destinationName: 'Zurich, Switzerland',
        latitude: 47.3769,
        longitude: 8.5417,
        arrivalDate: '2026-12-10',
        departureDate: '2026-12-12',
        weatherSnapshot: {
          status: 'forecast',
          tempMinC: -1,
          tempMaxC: 4,
          precipitationProbMax: 30,
          isRainLikely: false,
          climateBand: 'freezing',
        },
      },
      {
        destinationId: 'd-dubai',
        destinationName: 'Dubai, UAE',
        latitude: 25.2048,
        longitude: 55.2708,
        arrivalDate: '2026-12-13',
        departureDate: '2026-12-15',
        weatherSnapshot: {
          status: 'forecast',
          tempMinC: 21,
          tempMaxC: 29,
          precipitationProbMax: 0,
          isRainLikely: false,
          climateBand: 'warm',
        },
      },
    ],
    items: [],
  };

  const result = packingEngine.generateTripPackingSuggestions(trip, SAMPLE_WARDROBE);
  const ids = result.suggestions.map((s) => s.garmentId);
  assert.equal(new Set(ids).size, ids.length);

  // Must cover BOTH cold stop and warm stop
  assert.ok(ids.includes('out-wool-coat'));
  assert.ok(ids.includes('shoe-boots'));
  assert.ok(ids.includes('shoe-sandals'));
  assert.ok(ids.includes('top-wool-sweater') || ids.includes('top-turtleneck'));
  assert.ok(ids.includes('top-linen-tank') || ids.includes('top-white-tee'));

  // Every suggestion attributes at least one actual destinationId
  for (const s of result.suggestions) {
    assert.ok(s.recommendedForDestinationIds.length >= 1);
    for (const destId of s.recommendedForDestinationIds) {
      assert.ok(destId === 'd-zurich' || destId === 'd-dubai');
    }
  }
});

test('4. Gap days between destinations count toward quantity targets without fabricating gap weather', () => {
  // 4-day back-to-back trip (no gap): Dec 10–11 + Dec 12–13 => totalDays = 4
  const backToBackTrip = {
    id: 'trip-no-gap',
    tripType: 'leisure',
    destinations: [
      {
        destinationId: 'd1',
        destinationName: 'Rome',
        latitude: 41.9028,
        longitude: 12.4964,
        arrivalDate: '2026-05-10',
        departureDate: '2026-05-11',
        weatherSnapshot: { status: 'forecast', tempMinC: 14, tempMaxC: 21, climateBand: 'mild', isRainLikely: false },
      },
      {
        destinationId: 'd2',
        destinationName: 'Florence',
        latitude: 43.7696,
        longitude: 11.2558,
        arrivalDate: '2026-05-12',
        departureDate: '2026-05-13',
        weatherSnapshot: { status: 'forecast', tempMinC: 13, tempMaxC: 20, climateBand: 'mild', isRainLikely: false },
      },
    ],
    items: [],
  };

  // Same 2 stops with 3 gap days between them: Dec 10–11 + Dec 15–16 => totalDays = 7, gapDays = 3
  const tripWithGap = {
    ...backToBackTrip,
    id: 'trip-with-gap',
    destinations: [
      backToBackTrip.destinations[0],
      {
        ...backToBackTrip.destinations[1],
        arrivalDate: '2026-05-15',
        departureDate: '2026-05-16',
      },
    ],
  };

  const noGapResult = packingEngine.generateTripPackingSuggestions(backToBackTrip, SAMPLE_WARDROBE);
  const gapResult = packingEngine.generateTripPackingSuggestions(tripWithGap, SAMPLE_WARDROBE);

  assert.equal(noGapResult.tripSpan.totalDays, 4);
  assert.equal(noGapResult.tripSpan.gapDays, 0);
  assert.equal(gapResult.tripSpan.totalDays, 7);
  assert.equal(gapResult.tripSpan.destinationDays, 4);
  assert.equal(gapResult.tripSpan.gapDays, 3);

  // Quantity targets scale up for the gap days
  assert.ok(gapResult.targets.tops > noGapResult.targets.tops);
  assert.ok(gapResult.targets.bottoms > noGapResult.targets.bottoms);

  // Weather profiles exist ONLY for actual destinations (2 stops, never synthetic gap entries)
  assert.equal(gapResult.destinationProfiles.length, 2);
  assert.ok(gapResult.notes.some((n) => n.includes('3 unassigned travel days')));
});

test('5. Clearly distinguishes seasonal estimates from live forecast and partial forecast', () => {
  const trip = {
    id: 'trip-mixed-sources',
    tripType: 'leisure',
    destinations: [
      {
        destinationId: 'd-forecast',
        destinationName: 'Paris',
        latitude: 48.8566,
        longitude: 2.3522,
        arrivalDate: '2026-12-10',
        departureDate: '2026-12-12',
        weatherSnapshot: { status: 'partial_forecast', tempMinC: 4, tempMaxC: 9, climateBand: 'cold', isRainLikely: false },
      },
      {
        destinationId: 'd-estimate',
        destinationName: 'Sydney',
        latitude: -33.8688,
        longitude: 151.2093,
        arrivalDate: '2027-01-10',
        departureDate: '2027-01-13',
        weatherSnapshot: null, // Beyond 16-day window -> Southern Hemisphere summer estimate
      },
    ],
    items: [],
  };

  const result = packingEngine.generateTripPackingSuggestions(trip, SAMPLE_WARDROBE);
  assert.equal(result.destinationProfiles[0].dataSource, 'partial_forecast');
  assert.equal(result.destinationProfiles[1].dataSource, 'seasonal_estimate');
  assert.equal(result.destinationProfiles[1].season, 'summer');
  assert.ok(result.notes.some((n) => n.includes('seasonal estimates')));
  assert.ok(
    result.suggestions.some((s) => s.reason.includes('partial forecast:'))
  );
  assert.ok(
    result.suggestions.some((s) => s.reason.includes('seasonal estimate: summer'))
  );
});

test('6. Empty and sparse wardrobes never invent garments and return helpful English guidance', () => {
  const trip = {
    id: 'trip-sparse',
    tripType: 'leisure',
    destinations: [
      {
        destinationId: 'd1',
        destinationName: 'Berlin',
        latitude: 52.52,
        longitude: 13.405,
        arrivalDate: '2026-12-10',
        departureDate: '2026-12-14',
        weatherSnapshot: null,
      },
    ],
    items: [],
  };

  // Empty wardrobe
  const emptyRes = packingEngine.generateTripPackingSuggestions(trip, []);
  assert.deepEqual(emptyRes.suggestions, []);
  assert.ok(emptyRes.notes.some((n) => n.includes('My Wardrobe')));

  // Sparse wardrobe (only 1 garment)
  const sparseRes = packingEngine.generateTripPackingSuggestions(trip, [
    SAMPLE_WARDROBE[0],
  ]);
  assert.equal(sparseRes.suggestions.length, 1);
  assert.equal(sparseRes.suggestions[0].garmentId, SAMPLE_WARDROBE[0].id);
  assert.ok(sparseRes.notes.some((n) => n.includes('fewer items')));
});

test('7. Recommendations are strictly deterministic across repeated runs and merge cleanly with suitcaseModel', () => {
  let state = suitcaseModel.createEmptySuitcaseState('2026-12-08T10:00:00.000Z');
  const created = suitcaseModel.createTrip(state, {
    title: 'Deterministic Trip',
    tripType: 'business',
    destinations: [
      {
        destinationId: 'd1',
        destinationName: 'Paris',
        latitude: 48.8566,
        longitude: 2.3522,
        arrivalDate: '2026-12-10',
        departureDate: '2026-12-12',
        weatherSnapshot: { status: 'forecast', tempMinC: 4, tempMaxC: 10, climateBand: 'cold', isRainLikely: true },
      },
      {
        destinationId: 'd2',
        destinationName: 'Milan',
        latitude: 45.4642,
        longitude: 9.19,
        arrivalDate: '2026-12-13',
        departureDate: '2026-12-15',
        weatherSnapshot: { status: 'forecast', tempMinC: 6, tempMaxC: 13, climateBand: 'cold', isRainLikely: false },
      },
    ],
  });
  state = created.state;

  const run1 = packingEngine.generateTripPackingSuggestions(state.trips[0], SAMPLE_WARDROBE);
  const run2 = packingEngine.generateTripPackingSuggestions(state.trips[0], [...SAMPLE_WARDROBE].reverse());
  assert.deepEqual(run1.suggestions, run2.suggestions);

  // Merge into suitcase model
  const merged = suitcaseModel.mergeSuggestedPackingItems(
    state,
    created.trip.id,
    run1.suggestions
  );
  assert.equal(merged.summary.addedCount, run1.suggestions.length);
  assert.equal(merged.state.trips[0].items.length, run1.suggestions.length);
});

// ---------------------------------------------------------------------------
// Seasonal Packing Intelligence Tests
// ---------------------------------------------------------------------------

test('8. Summer Italy with insufficient summer tops does NOT force-pack sweatshirts or heavy winter garments (canonical title/garmentType fields)', () => {
  const summerItalyWardrobe = [
    { id: 'sum-tee', title: 'White Cotton Tee', garmentType: 'T-Shirt', category: 'tops', seasons: ['summer'], sleeveLength: 'short' },
    { id: 'sum-tank', title: 'Ivory Linen Tank', garmentType: 'Tank Top', category: 'tops', seasons: ['summer'], sleeveLength: 'sleeveless' },
    { id: 'win-sweatshirt', title: 'Grey Heavy Sweatshirt', garmentType: 'Fleece / Sweatshirt', category: 'tops', seasons: ['winter', 'autumn'], sleeveLength: 'long' },
    { id: 'win-sweater', title: 'Chunky Wool Knit Sweater', garmentType: 'Knit Sweater', category: 'tops', seasons: ['winter'], sleeveLength: 'long' },
    { id: 'sum-shorts', title: 'Beige Linen Shorts', garmentType: 'Shorts', category: 'bottoms', seasons: ['summer'] },
    { id: 'sum-sandals', title: 'Tan Leather Sandals', garmentType: 'Sandals', category: 'shoes', seasons: ['summer'] },
    { id: 'win-coat', title: 'Heavy Wool Coat', garmentType: 'Wool Coat', category: 'outerwear', seasons: ['winter'] },
  ];

  // 6-day summer Italy trip -> targets.tops = 6, but user only has 2 summer tops!
  const trip = {
    id: 'trip-summer-italy',
    tripType: 'city_break',
    destinations: [
      {
        destinationId: 'd-rome',
        destinationName: 'Rome, Italy',
        latitude: 41.9028,
        longitude: 12.4964,
        arrivalDate: '2026-07-10',
        departureDate: '2026-07-15',
        weatherSnapshot: {
          status: 'forecast',
          tempMinC: 21,
          tempMaxC: 31,
          precipitationProbMax: 5,
          isRainLikely: false,
          climateBand: 'hot',
        },
      },
    ],
    items: [],
  };

  const result = packingEngine.generateTripPackingSuggestions(trip, summerItalyWardrobe);
  const ids = result.suggestions.map((s) => s.garmentId);

  assert.ok(ids.includes('sum-tee'));
  assert.ok(ids.includes('sum-tank'));
  assert.ok(ids.includes('sum-shorts'));
  assert.ok(ids.includes('sum-sandals'));
  // Sweatshirt, winter sweater, and wool coat MUST NOT be force-packed!
  assert.equal(ids.includes('win-sweatshirt'), false);
  assert.equal(ids.includes('win-sweater'), false);
  assert.equal(ids.includes('win-coat'), false);
});

test('9. Summer with cool evenings or rain preserves lightweight layers while still excluding heavy winter garments', () => {
  const mixedLayersWardrobe = [
    { id: 't-tee', title: 'Cotton T-Shirt', garmentType: 'T-Shirt', category: 'tops', seasons: ['summer'], sleeveLength: 'short' },
    { id: 't-sweatshirt', title: 'Fleece Sweatshirt', garmentType: 'Fleece / Sweatshirt', category: 'tops', seasons: ['winter'], sleeveLength: 'long' },
    { id: 'b-trousers', title: 'Light Linen Trousers', garmentType: 'Trousers', category: 'bottoms', seasons: ['summer', 'spring'] },
    { id: 'o-cardigan', title: 'Lightweight Cotton Cardigan', garmentType: 'Cardigan', category: 'outerwear', seasons: ['spring', 'summer'] },
    { id: 'o-trench', title: 'Lightweight Rain Trench', garmentType: 'Trench Coat', category: 'outerwear', seasons: ['spring', 'autumn'] },
    { id: 'o-puffer', title: 'Winter Down Puffer', garmentType: 'Puffer', category: 'outerwear', seasons: ['winter'] },
    { id: 's-sneakers', title: 'White Sneakers', garmentType: 'Sneakers', category: 'shoes', seasons: ['spring', 'summer'] },
  ];

  // Cool evenings (14°C low, 27°C high)
  const coolEveningTrip = {
    id: 'trip-cool-eve',
    tripType: 'leisure',
    destinations: [
      {
        destinationId: 'd-florence',
        destinationName: 'Florence, Italy',
        latitude: 43.7696,
        longitude: 11.2558,
        arrivalDate: '2026-06-15',
        departureDate: '2026-06-18',
        weatherSnapshot: {
          status: 'forecast',
          tempMinC: 14,
          tempMaxC: 27,
          precipitationProbMax: 10,
          isRainLikely: false,
          climateBand: 'warm',
        },
      },
    ],
    items: [],
  };
  const coolRes = packingEngine.generateTripPackingSuggestions(coolEveningTrip, mixedLayersWardrobe);
  const coolIds = coolRes.suggestions.map((s) => s.garmentId);
  assert.equal(coolRes.destinationProfiles[0].hasCoolEvenings, true);
  assert.equal(coolRes.targets.outerwear, 1);
  assert.ok(coolIds.includes('o-cardigan') || coolIds.includes('o-trench'));
  assert.equal(coolIds.includes('o-puffer'), false);
  assert.equal(coolIds.includes('t-sweatshirt'), false);

  // Summer with rain
  const summerRainTrip = {
    id: 'trip-summer-rain',
    tripType: 'city_break',
    destinations: [
      {
        destinationId: 'd-milan',
        destinationName: 'Milan, Italy',
        latitude: 45.4642,
        longitude: 9.19,
        arrivalDate: '2026-07-10',
        departureDate: '2026-07-12',
        weatherSnapshot: {
          status: 'forecast',
          tempMinC: 19,
          tempMaxC: 26,
          precipitationProbMax: 75,
          isRainLikely: true,
          climateBand: 'warm',
        },
      },
    ],
    items: [],
  };
  const rainRes = packingEngine.generateTripPackingSuggestions(summerRainTrip, mixedLayersWardrobe);
  const rainIds = rainRes.suggestions.map((s) => s.garmentId);
  assert.ok(rainIds.includes('o-trench'));
  assert.equal(rainIds.includes('o-puffer'), false);
  assert.equal(rainIds.includes('t-sweatshirt'), false);
});

test('10. Mild spring/autumn favors lightweight layers over extreme puffers or sandals; seasonal fallback excludes winter sweatshirts in summer without fabricating temps', () => {
  const transitionalWardrobe = [
    { id: 't-blouse', title: 'Silk Blouse', garmentType: 'Blouse', category: 'tops', seasons: ['spring', 'autumn'], sleeveLength: 'long' },
    { id: 't-sweatshirt', title: 'Heavy Fleece Sweatshirt', garmentType: 'Fleece / Sweatshirt', category: 'tops', seasons: ['winter'], sleeveLength: 'long' },
    { id: 'o-blazer', title: 'Tailored Blazer', garmentType: 'Tailored Blazer', category: 'outerwear', seasons: ['spring', 'autumn'] },
    { id: 'o-puffer', title: 'Arctic Puffer Parka', garmentType: 'Parka', category: 'outerwear', seasons: ['winter'] },
    { id: 's-loafers', title: 'Leather Loafers', garmentType: 'Loafers', category: 'shoes', seasons: ['spring', 'autumn'] },
    { id: 's-sandals', title: 'Beach Sandals', garmentType: 'Sandals', category: 'shoes', seasons: ['summer'] },
  ];

  // Mild spring trip
  const springTrip = {
    id: 'trip-spring',
    tripType: 'city_break',
    destinations: [
      {
        destinationId: 'd-paris',
        destinationName: 'Paris, France',
        latitude: 48.8566,
        longitude: 2.3522,
        arrivalDate: '2026-04-15',
        departureDate: '2026-04-17',
        weatherSnapshot: {
          status: 'forecast',
          tempMinC: 11,
          tempMaxC: 18,
          precipitationProbMax: 15,
          isRainLikely: false,
          climateBand: 'mild',
        },
      },
    ],
    items: [],
  };
  const springRes = packingEngine.generateTripPackingSuggestions(springTrip, transitionalWardrobe);
  const springIds = springRes.suggestions.map((s) => s.garmentId);
  assert.ok(springIds.includes('t-blouse'));
  assert.ok(springIds.includes('o-blazer'));
  assert.ok(springIds.includes('s-loafers'));
  assert.equal(springIds.includes('o-puffer'), false);

  // Seasonal fallback (null weatherSnapshot) for July Italy -> no fabricated temps, excludes sweatshirt
  const seasonalSummerTrip = {
    id: 'trip-seasonal-italy',
    tripType: 'leisure',
    destinations: [
      {
        destinationId: 'd-rome',
        destinationName: 'Rome, Italy',
        latitude: 41.9028,
        longitude: 12.4964,
        arrivalDate: '2027-07-15',
        departureDate: '2027-07-20',
        weatherSnapshot: null,
      },
    ],
    items: [],
  };
  const seasonalRes = packingEngine.generateTripPackingSuggestions(seasonalSummerTrip, transitionalWardrobe);
  assert.equal(seasonalRes.destinationProfiles[0].dataSource, 'seasonal_estimate');
  assert.equal(seasonalRes.destinationProfiles[0].tempMinC, null);
  assert.equal(seasonalRes.destinationProfiles[0].tempMaxC, null);
  assert.equal(
    seasonalRes.suggestions.some((s) => s.garmentId === 't-sweatshirt'),
    false
  );
});

test('11. Manual and already-packed sweatshirts are strictly preserved when regenerating improved summer suggestions', () => {
  let state = suitcaseModel.createEmptySuitcaseState('2026-12-09T01:00:00.000Z');
  const created = suitcaseModel.createTrip(state, {
    title: 'Summer Italy',
    tripType: 'leisure',
    destinations: [
      {
        destinationId: 'd-rome',
        destinationName: 'Rome, Italy',
        latitude: 41.9028,
        longitude: 12.4964,
        arrivalDate: '2026-07-10',
        departureDate: '2026-07-14',
        weatherSnapshot: { status: 'forecast', tempMinC: 22, tempMaxC: 31, isRainLikely: false, climateBand: 'hot' },
      },
    ],
  });
  state = created.state;
  const tripId = created.trip.id;

  // User manually added a sweatshirt & packed an auto-suggested coat
  state = suitcaseModel.addWardrobeItemToTrip(
    state,
    tripId,
    { id: 'win-sweatshirt', category: 'tops' },
    { addedBy: 'manual', isPacked: false }
  ).state;
  state = suitcaseModel.addWardrobeItemToTrip(
    state,
    tripId,
    { id: 'win-coat', category: 'outerwear' },
    { addedBy: 'rule_based', isPacked: true }
  ).state;

  const wardrobe = [
    { id: 'sum-tee', title: 'White Tee', garmentType: 'T-Shirt', category: 'tops', seasons: ['summer'] },
    { id: 'win-sweatshirt', title: 'Grey Sweatshirt', garmentType: 'Fleece / Sweatshirt', category: 'tops', seasons: ['winter'] },
    { id: 'win-coat', title: 'Wool Coat', garmentType: 'Wool Coat', category: 'outerwear', seasons: ['winter'] },
  ];

  const regen = packingEngine.generateTripPackingSuggestions(state.trips[0], wardrobe);
  assert.equal(regen.suggestions.some((s) => s.garmentId === 'win-sweatshirt'), false);

  const merged = suitcaseModel.mergeSuggestedPackingItems(state, tripId, regen.suggestions);
  const finalIds = merged.state.trips[0].items.map((i) => i.garmentId);
  // Both manual sweatshirt and already-packed coat are preserved untouched!
  assert.ok(finalIds.includes('win-sweatshirt'));
  assert.ok(finalIds.includes('win-coat'));
  assert.ok(finalIds.includes('sum-tee'));
});

test('12. Dry Cold Winter (0–6°C) with canonical title/garmentType ranks and recommends sweatshirt, knit sweater, and wool coat above summer garments', () => {
  const canonicalWardrobe = [
    { id: 'win-sweatshirt', title: 'Charcoal Fleece Sweatshirt', garmentType: 'Fleece / Sweatshirt', category: 'tops', seasons: ['winter'], sleeveLength: 'long' },
    { id: 'win-sweater', title: 'Camel Knit Sweater', garmentType: 'Knit Sweater', category: 'tops', seasons: ['winter'], sleeveLength: 'long' },
    { id: 'sum-tank', title: 'Ivory Linen Tank Top', garmentType: 'Tank Top', category: 'tops', seasons: ['summer'], sleeveLength: 'sleeveless' },
    { id: 'win-trousers', title: 'Tailored Wool Trousers', garmentType: 'Trousers', category: 'bottoms', seasons: ['winter'] },
    { id: 'sum-shorts', title: 'Beige Linen Shorts', garmentType: 'Shorts', category: 'bottoms', seasons: ['summer'] },
    { id: 'win-coat', title: 'Espresso Wool Coat', garmentType: 'Wool Coat', category: 'outerwear', seasons: ['winter'] },
    { id: 'win-boots', title: 'Leather Ankle Boots', garmentType: 'Ankle Boots', category: 'shoes', seasons: ['winter'] },
    { id: 'sum-sandals', title: 'Strappy Leather Sandals', garmentType: 'Sandals', category: 'shoes', seasons: ['summer'] },
  ];

  const winterTrip = {
    id: 'trip-dry-winter',
    tripType: 'city_break',
    destinations: [
      {
        destinationId: 'd-vienna',
        destinationName: 'Vienna, Austria',
        latitude: 48.2082,
        longitude: 16.3738,
        arrivalDate: '2026-12-10',
        departureDate: '2026-12-12',
        weatherSnapshot: {
          status: 'forecast',
          tempMinC: 0,
          tempMaxC: 6,
          precipitationProbMax: 10,
          isRainLikely: false,
          climateBand: 'cold',
        },
      },
    ],
    items: [],
  };

  const result = packingEngine.generateTripPackingSuggestions(winterTrip, canonicalWardrobe);
  const profile = result.destinationProfiles[0];
  const ids = result.suggestions.map((s) => s.garmentId);

  // Explicit score ranking assertions
  const sweatshirtScore = packingEngine.scoreGarmentForDestination(canonicalWardrobe[0], profile, 'city_break');
  const sweaterScore = packingEngine.scoreGarmentForDestination(canonicalWardrobe[1], profile, 'city_break');
  const tankScore = packingEngine.scoreGarmentForDestination(canonicalWardrobe[2], profile, 'city_break');
  assert.ok(sweatshirtScore > tankScore);
  assert.ok(sweaterScore > tankScore);

  // Recommended winter items included; unsuitable summer items excluded
  assert.ok(ids.includes('win-sweatshirt'));
  assert.ok(ids.includes('win-sweater'));
  assert.ok(ids.includes('win-coat'));
  assert.ok(ids.includes('win-boots'));
  assert.equal(ids.includes('sum-tank'), false);
  assert.equal(ids.includes('sum-shorts'), false);
  assert.equal(ids.includes('sum-sandals'), false);
});

test('13. Cold Zurich + Warm Rome with canonical title/garmentType keeps winter garments for Zurich, summer garments for Rome, accurate attribution, and zero duplicates', () => {
  const canonicalWardrobe = [
    { id: 'win-sweatshirt', title: 'Grey Fleece Sweatshirt', garmentType: 'Fleece / Sweatshirt', category: 'tops', seasons: ['winter'], sleeveLength: 'long' },
    { id: 'sum-tank', title: 'Ivory Linen Tank Top', garmentType: 'Tank Top', category: 'tops', seasons: ['summer'], sleeveLength: 'sleeveless' },
    { id: 'sum-tee', title: 'Organic Cotton T-Shirt', garmentType: 'T-Shirt', category: 'tops', seasons: ['summer'], sleeveLength: 'short' },
    { id: 'win-trousers', title: 'Wool Tailored Trousers', garmentType: 'Trousers', category: 'bottoms', seasons: ['winter'] },
    { id: 'sum-shorts', title: 'Linen Shorts', garmentType: 'Shorts', category: 'bottoms', seasons: ['summer'] },
    { id: 'win-coat', title: 'Heavy Wool Coat', garmentType: 'Wool Coat', category: 'outerwear', seasons: ['winter'] },
    { id: 'win-boots', title: 'Leather Ankle Boots', garmentType: 'Ankle Boots', category: 'shoes', seasons: ['winter'] },
    { id: 'sum-sandals', title: 'Leather Sandals', garmentType: 'Sandals', category: 'shoes', seasons: ['summer'] },
  ];

  const multiTrip = {
    id: 'trip-zurich-rome',
    tripType: 'leisure',
    destinations: [
      {
        destinationId: 'd-zurich',
        destinationName: 'Zurich, Switzerland',
        latitude: 47.3769,
        longitude: 8.5417,
        arrivalDate: '2026-06-10',
        departureDate: '2026-06-12',
        weatherSnapshot: {
          status: 'forecast',
          tempMinC: 0,
          tempMaxC: 5,
          precipitationProbMax: 20,
          isRainLikely: false,
          climateBand: 'freezing',
        },
      },
      {
        destinationId: 'd-rome',
        destinationName: 'Rome, Italy',
        latitude: 41.9028,
        longitude: 12.4964,
        arrivalDate: '2026-06-13',
        departureDate: '2026-06-15',
        weatherSnapshot: {
          status: 'forecast',
          tempMinC: 21,
          tempMaxC: 30,
          precipitationProbMax: 5,
          isRainLikely: false,
          climateBand: 'hot',
        },
      },
    ],
    items: [],
  };

  const result = packingEngine.generateTripPackingSuggestions(multiTrip, canonicalWardrobe);
  const ids = result.suggestions.map((s) => s.garmentId);
  assert.equal(new Set(ids).size, ids.length);

  // Heavy winter garments kept for Zurich + summer garments kept for Rome
  assert.ok(ids.includes('win-sweatshirt'));
  assert.ok(ids.includes('win-coat'));
  assert.ok(ids.includes('win-boots'));
  assert.ok(ids.includes('sum-tank') || ids.includes('sum-tee'));
  assert.ok(ids.includes('sum-shorts'));
  assert.ok(ids.includes('sum-sandals'));

  const coatSuggestion = result.suggestions.find((s) => s.garmentId === 'win-coat');
  const sweatshirtSuggestion = result.suggestions.find((s) => s.garmentId === 'win-sweatshirt');
  const sandalsSuggestion = result.suggestions.find((s) => s.garmentId === 'sum-sandals');
  assert.deepEqual(coatSuggestion.recommendedForDestinationIds, ['d-zurich']);
  assert.deepEqual(sweatshirtSuggestion.recommendedForDestinationIds, ['d-zurich']);
  assert.deepEqual(sandalsSuggestion.recommendedForDestinationIds, ['d-rome']);
});

test('14. Rainy destination prioritizes rain outerwear and boots over non-rain alternatives with explicit score assertions', () => {
  const rainyWardrobe = [
    { id: 't-shirt', title: 'Poplin Button Shirt', garmentType: 'Shirt', category: 'tops', seasons: ['spring', 'autumn'], sleeveLength: 'long' },
    { id: 'b-jeans', title: 'Straight Indigo Jeans', garmentType: 'Jeans', category: 'bottoms', seasons: ['spring', 'autumn'] },
    { id: 'out-trench', title: 'Waterproof Trench Coat', garmentType: 'Trench Coat', category: 'outerwear', seasons: ['spring', 'autumn'] },
    { id: 'out-cardigan', title: 'Cotton Cardigan', garmentType: 'Cardigan', category: 'outerwear', seasons: ['spring', 'autumn'] },
    { id: 'shoe-boots', title: 'Waterproof Ankle Boots', garmentType: 'Ankle Boots', category: 'shoes', seasons: ['spring', 'autumn'] },
    { id: 'shoe-flats', title: 'Suede Ballet Flats', garmentType: 'Ballet Flats', category: 'shoes', seasons: ['spring', 'autumn'] },
  ];

  const rainyTrip = {
    id: 'trip-rainy-london',
    tripType: 'city_break',
    destinations: [
      {
        destinationId: 'd-london',
        destinationName: 'London, UK',
        latitude: 51.5074,
        longitude: -0.1278,
        arrivalDate: '2026-04-10',
        departureDate: '2026-04-12',
        weatherSnapshot: {
          status: 'forecast',
          tempMinC: 10,
          tempMaxC: 16,
          precipitationProbMax: 85,
          isRainLikely: true,
          climateBand: 'mild',
        },
      },
    ],
    items: [],
  };

  const result = packingEngine.generateTripPackingSuggestions(rainyTrip, rainyWardrobe);
  const profile = result.destinationProfiles[0];
  const ids = result.suggestions.map((s) => s.garmentId);

  // Explicit score comparisons on rainy stop
  const trenchScore = packingEngine.scoreGarmentForDestination(rainyWardrobe[2], profile, 'city_break');
  const cardiganScore = packingEngine.scoreGarmentForDestination(rainyWardrobe[3], profile, 'city_break');
  const bootsScore = packingEngine.scoreGarmentForDestination(rainyWardrobe[4], profile, 'city_break');
  const flatsScore = packingEngine.scoreGarmentForDestination(rainyWardrobe[5], profile, 'city_break');

  assert.ok(trenchScore > cardiganScore);
  assert.ok(bootsScore > flatsScore);

  // Rain-appropriate outerwear and boots selected over non-rain alternatives
  assert.ok(ids.includes('out-trench'));
  assert.equal(ids.includes('out-cardigan'), false);
  assert.ok(ids.includes('shoe-boots'));
  assert.equal(ids.includes('shoe-flats'), false);
});

test('15. Canonical wardrobeModel fields (garmentLength, subcategory, title, garmentType) and legacy missing-metadata records score accurately across contrasting destinations', () => {
  const hotProfile = {
    destinationId: 'd-hot',
    shortName: 'Rome',
    climateBand: 'hot',
    season: 'summer',
    isRainLikely: false,
    hasCoolEvenings: false,
  };
  const coldRainyProfile = {
    destinationId: 'd-cold-rain',
    shortName: 'Zurich',
    climateBand: 'freezing',
    season: 'winter',
    isRainLikely: true,
    hasCoolEvenings: true,
  };

  // Top with canonical garmentLength: 'cropped' vs 'regular' (no topLength, no crop in title)
  const croppedTop = {
    id: 'top-cropped',
    title: 'Ribbed Cotton Top',
    garmentType: 'Blouse',
    category: 'tops',
    subcategory: null,
    garmentLength: 'cropped',
    sleeveLength: 'short',
    seasons: [],
    tags: [],
    styleTags: [],
  };
  const regularTop = {
    ...croppedTop,
    id: 'top-regular',
    garmentLength: 'regular',
  };
  assert.ok(
    packingEngine.scoreGarmentForDestination(croppedTop, hotProfile, 'leisure') >
      packingEngine.scoreGarmentForDestination(regularTop, hotProfile, 'leisure')
  );
  assert.ok(
    packingEngine.scoreGarmentForDestination(croppedTop, coldRainyProfile, 'leisure') <
      packingEngine.scoreGarmentForDestination(regularTop, coldRainyProfile, 'leisure')
  );

  // Legacy topLength fallback still behaves identically
  const legacyCroppedTop = {
    id: 'top-legacy-cropped',
    name: 'Ribbed Cotton Top',
    category: 'tops',
    topLength: 'cropped',
    sleeveLength: 'short',
  };
  assert.equal(
    packingEngine.scoreGarmentForDestination(legacyCroppedTop, hotProfile, 'leisure'),
    packingEngine.scoreGarmentForDestination(croppedTop, hotProfile, 'leisure')
  );

  // Canonical subcategory (no subCategory) and garmentType-only (no title/name)
  const subcatRainCoat = {
    id: 'out-subcat',
    title: 'Everyday Coat',
    garmentType: 'Jacket',
    subcategory: 'Waterproof Trench',
    category: 'outerwear',
    seasons: [],
    tags: [],
  };
  const plainJacket = {
    id: 'out-plain',
    title: 'Everyday Coat',
    garmentType: 'Jacket',
    subcategory: null,
    category: 'outerwear',
    seasons: [],
    tags: [],
  };
  assert.ok(
    packingEngine.scoreGarmentForDestination(subcatRainCoat, coldRainyProfile, 'city_break') >
      packingEngine.scoreGarmentForDestination(plainJacket, coldRainyProfile, 'city_break')
  );

  // GarmentType-only record + legacy missing-optional record in multi-destination trip
  const multiWardrobe = [
    croppedTop,
    subcatRainCoat,
    { id: 'shoe-type-only', title: '', garmentType: 'Ankle Boots', category: 'shoes', subcategory: null, seasons: [] },
    { id: 'shoe-sandals', title: '', garmentType: 'Sandals', category: 'shoes', subcategory: null, seasons: [] },
    { id: 'bot-legacy-minimal', category: 'bottoms' },
  ];
  const trip = {
    id: 'trip-canonical-multi',
    tripType: 'city_break',
    destinations: [
      {
        destinationId: 'd-cold-rain',
        destinationName: 'Zurich, Switzerland',
        latitude: 47.3769,
        longitude: 8.5417,
        arrivalDate: '2026-06-10',
        departureDate: '2026-06-12',
        weatherSnapshot: { status: 'forecast', tempMinC: 0, tempMaxC: 4, precipitationProbMax: 80, isRainLikely: true, climateBand: 'freezing' },
      },
      {
        destinationId: 'd-hot',
        destinationName: 'Rome, Italy',
        latitude: 41.9028,
        longitude: 12.4964,
        arrivalDate: '2026-06-13',
        departureDate: '2026-06-15',
        weatherSnapshot: { status: 'forecast', tempMinC: 22, tempMaxC: 31, precipitationProbMax: 5, isRainLikely: false, climateBand: 'hot' },
      },
    ],
    items: [],
  };

  const res = packingEngine.generateTripPackingSuggestions(trip, multiWardrobe);
  const pickedIds = res.suggestions.map((s) => s.garmentId);
  assert.ok(pickedIds.includes('out-subcat'));
  assert.ok(pickedIds.includes('shoe-type-only'));
  assert.ok(pickedIds.includes('shoe-sandals'));
  assert.ok(pickedIds.includes('bot-legacy-minimal'));
});
