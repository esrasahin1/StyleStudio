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

const approval = await import('../suitcaseWeatherApproval.js');

const SAMPLE_WARDROBE = [
  { id: 'w-trench', name: 'Waterproof Trench Coat', category: 'outerwear', subCategory: 'Trench Coat', season: 'autumn' },
  { id: 'w-wool-coat', name: 'Espresso Wool Coat', category: 'outerwear', subCategory: 'Wool Coat', season: 'winter' },
  { id: 'w-sweater', name: 'Camel Knit Sweater', category: 'tops', subCategory: 'Knit Sweater', season: 'winter', sleeveLength: 'long' },
  { id: 'w-linen-tank', name: 'Ivory Linen Tank Top', category: 'tops', subCategory: 'Tank Top', season: 'summer', sleeveLength: 'sleeveless' },
  { id: 'w-sandals', name: 'Leather Sandals', category: 'shoes', subCategory: 'Sandals', season: 'summer' },
  { id: 'w-boots', name: 'Leather Ankle Boots', category: 'shoes', subCategory: 'Ankle Boots', season: 'winter' },
];

test('1. Initial Weather Alerts trigger for notable rain, cold, or heat on first live forecast, but stay quiet for mild dry weather', () => {
  const prevDests = [
    { destinationId: 'd-lon', destinationName: 'London, UK', weatherSnapshot: null },
    { destinationId: 'd-nice', destinationName: 'Nice, France', weatherSnapshot: null },
  ];
  const nextDests = [
    {
      destinationId: 'd-lon',
      destinationName: 'London, UK',
      weatherSnapshot: { status: 'forecast', tempMinC: 4, tempMaxC: 10, precipitationProbMax: 75, isRainLikely: true, climateBand: 'cold' },
    },
    {
      destinationId: 'd-nice',
      destinationName: 'Nice, France',
      weatherSnapshot: { status: 'forecast', tempMinC: 15, tempMaxC: 21, precipitationProbMax: 10, isRainLikely: false, climateBand: 'mild' },
    },
  ];

  const recs = approval.detectMaterialWeatherChanges(prevDests, nextDests, [], SAMPLE_WARDROBE);
  assert.equal(recs.length, 1);
  assert.equal(recs[0].destinationId, 'd-lon');
  assert.equal(recs[0].alertType, approval.WEATHER_ALERT_TYPES.INITIAL_ALERT);
  assert.equal(recs[0].triggerType, approval.WEATHER_TRIGGER_TYPES.RAIN);
  assert.equal(recs[0].recommendedGarmentId, 'w-trench');
  assert.ok(recs[0].availableActions.includes(approval.WEATHER_APPROVAL_ACTIONS.ADD_ITEM));
  assert.ok(recs[0].availableActions.includes(approval.WEATHER_APPROVAL_ACTIONS.KEEP_CURRENT));
  assert.equal(recs[0].packingListNotice, "Your current packing list hasn't been changed.");
});

test('2. Material rain change triggers when isRainLikely flips on or precip jumps >=25% across 45%', () => {
  // Case A: false -> true
  const flipEval = approval.evaluateDestinationWeatherChange(
    { status: 'forecast', tempMinC: 12, tempMaxC: 18, precipitationProbMax: 20, isRainLikely: false, climateBand: 'mild' },
    { status: 'forecast', tempMinC: 12, tempMaxC: 17, precipitationProbMax: 65, isRainLikely: true, climateBand: 'mild' }
  );
  assert.equal(flipEval.alertType, approval.WEATHER_ALERT_TYPES.WEATHER_CHANGE);
  assert.equal(flipEval.triggerType, approval.WEATHER_TRIGGER_TYPES.RAIN);

  // Case B: precip jump +30% crossing 45% (even if isRainLikely was already true)
  const jumpEval = approval.evaluateDestinationWeatherChange(
    { status: 'forecast', tempMinC: 12, tempMaxC: 18, precipitationProbMax: 30, isRainLikely: true, climateBand: 'mild' },
    { status: 'forecast', tempMinC: 12, tempMaxC: 18, precipitationProbMax: 60, isRainLikely: true, climateBand: 'mild' }
  );
  assert.equal(jumpEval.alertType, approval.WEATHER_ALERT_TYPES.WEATHER_CHANGE);
  assert.equal(jumpEval.triggerType, approval.WEATHER_TRIGGER_TYPES.RAIN);
});

test('3. Material cold drop (>=5°C) and heat rise (>=5°C) trigger appropriate wardrobe recommendations', () => {
  // Cold drop
  const coldRecs = approval.detectMaterialWeatherChanges(
    [{ destinationId: 'd1', destinationName: 'Zurich', weatherSnapshot: { status: 'forecast', tempMinC: 11, tempMaxC: 18, precipitationProbMax: 10, isRainLikely: false, climateBand: 'mild' } }],
    [{ destinationId: 'd1', destinationName: 'Zurich', weatherSnapshot: { status: 'forecast', tempMinC: 4, tempMaxC: 11, precipitationProbMax: 15, isRainLikely: false, climateBand: 'cold' } }],
    [],
    SAMPLE_WARDROBE
  );
  assert.equal(coldRecs.length, 1);
  assert.equal(coldRecs[0].alertType, approval.WEATHER_ALERT_TYPES.WEATHER_CHANGE);
  assert.equal(coldRecs[0].triggerType, approval.WEATHER_TRIGGER_TYPES.COLD);
  assert.equal(coldRecs[0].recommendedGarmentId, 'w-wool-coat');

  // Heat rise
  const heatRecs = approval.detectMaterialWeatherChanges(
    [{ destinationId: 'd2', destinationName: 'Barcelona', weatherSnapshot: { status: 'forecast', tempMinC: 16, tempMaxC: 22, precipitationProbMax: 5, isRainLikely: false, climateBand: 'mild' } }],
    [{ destinationId: 'd2', destinationName: 'Barcelona', weatherSnapshot: { status: 'forecast', tempMinC: 21, tempMaxC: 29, precipitationProbMax: 5, isRainLikely: false, climateBand: 'warm' } }],
    [],
    SAMPLE_WARDROBE
  );
  assert.equal(heatRecs.length, 1);
  assert.equal(heatRecs[0].alertType, approval.WEATHER_ALERT_TYPES.WEATHER_CHANGE);
  assert.equal(heatRecs[0].triggerType, approval.WEATHER_TRIGGER_TYPES.HEAT);
  assert.equal(heatRecs[0].recommendedGarmentId, 'w-linen-tank');
});

test('4. Insignificant weather fluctuations raise NO alerts', () => {
  const minor = approval.evaluateDestinationWeatherChange(
    { status: 'forecast', tempMinC: 12, tempMaxC: 19, precipitationProbMax: 15, isRainLikely: false, climateBand: 'mild' },
    { status: 'forecast', tempMinC: 10, tempMaxC: 21, precipitationProbMax: 25, isRainLikely: false, climateBand: 'mild' }
  );
  assert.equal(minor, null);
});

test('5. Unavailable snapshots and seasonal_fallback estimates are ignored and never compared as actual forecasts', () => {
  // Refreshed snapshot is unavailable -> ignored
  assert.equal(
    approval.evaluateDestinationWeatherChange(
      { status: 'forecast', tempMinC: 15, tempMaxC: 22, isRainLikely: false, climateBand: 'mild' },
      { status: 'unavailable', tempMinC: null, tempMaxC: null, isRainLikely: false, climateBand: null }
    ),
    null
  );

  // Refreshed snapshot is seasonal_fallback -> ignored
  assert.equal(
    approval.evaluateDestinationWeatherChange(
      { status: 'forecast', tempMinC: 15, tempMaxC: 22, isRainLikely: false, climateBand: 'mild' },
      { status: 'seasonal_fallback', tempMinC: null, tempMaxC: null, isRainLikely: false, climateBand: 'cold' }
    ),
    null
  );

  // Previous was seasonal_fallback, next is actual cold forecast -> treated as INITIAL_ALERT, NOT WEATHER_CHANGE
  const fromSeasonal = approval.evaluateDestinationWeatherChange(
    { status: 'seasonal_fallback', tempMinC: null, tempMaxC: null, isRainLikely: false, climateBand: 'warm' },
    { status: 'forecast', tempMinC: 2, tempMaxC: 8, isRainLikely: false, climateBand: 'cold' }
  );
  assert.equal(fromSeasonal.alertType, approval.WEATHER_ALERT_TYPES.INITIAL_ALERT);
});

test('6. Replacement candidates only include unpacked same-category items, and empty wardrobe falls back safely', () => {
  const tripItems = [
    { entryId: 'e-packed-coat', source: 'wardrobe', garmentId: 'w-wool-coat', category: 'outerwear', isPacked: true },
    { entryId: 'e-unpacked-blazer', source: 'wardrobe', garmentId: 'w-other-blazer', category: 'outerwear', isPacked: false },
  ];

  const recs = approval.detectMaterialWeatherChanges(
    [{ destinationId: 'd1', destinationName: 'Paris', weatherSnapshot: { status: 'forecast', tempMinC: 12, tempMaxC: 18, precipitationProbMax: 10, isRainLikely: false, climateBand: 'mild' } }],
    [{ destinationId: 'd1', destinationName: 'Paris', weatherSnapshot: { status: 'forecast', tempMinC: 10, tempMaxC: 16, precipitationProbMax: 75, isRainLikely: true, climateBand: 'mild' } }],
    tripItems,
    SAMPLE_WARDROBE
  );

  assert.equal(recs[0].recommendedGarmentId, 'w-trench');
  // Only unpacked same-category outerwear is offered for replacement (packed coat is protected!)
  assert.deepEqual(recs[0].replaceableEntryIds, ['e-unpacked-blazer']);
  assert.ok(recs[0].availableActions.includes(approval.WEATHER_APPROVAL_ACTIONS.REPLACE_ITEM));

  // Empty wardrobe fallback never invents garments
  const emptyRecs = approval.detectMaterialWeatherChanges(
    [{ destinationId: 'd1', destinationName: 'Paris', weatherSnapshot: null }],
    [{ destinationId: 'd1', destinationName: 'Paris', weatherSnapshot: { status: 'forecast', tempMinC: 8, tempMaxC: 14, precipitationProbMax: 80, isRainLikely: true, climateBand: 'mild' } }],
    [],
    []
  );
  assert.equal(emptyRecs.length, 1);
  assert.equal(emptyRecs[0].recommendedGarmentId, null);
  assert.deepEqual(emptyRecs[0].availableActions, [
    approval.WEATHER_APPROVAL_ACTIONS.ADD_CUSTOM,
    approval.WEATHER_APPROVAL_ACTIONS.KEEP_CURRENT,
  ]);
});

test('7. detectMaterialWeatherChanges strictly never mutates inputs', () => {
  const prevDests = [
    { destinationId: 'd1', destinationName: 'Paris', weatherSnapshot: { status: 'forecast', tempMinC: 14, tempMaxC: 20, precipitationProbMax: 10, isRainLikely: false, climateBand: 'mild' } },
  ];
  const nextDests = [
    { destinationId: 'd1', destinationName: 'Paris', weatherSnapshot: { status: 'forecast', tempMinC: 6, tempMaxC: 12, precipitationProbMax: 70, isRainLikely: true, climateBand: 'cold' } },
  ];
  const tripItems = [
    { entryId: 'e1', source: 'wardrobe', garmentId: 'w-sweater', category: 'tops', isPacked: true },
  ];

  const prevSnap = structuredClone(prevDests);
  const nextSnap = structuredClone(nextDests);
  const itemsSnap = structuredClone(tripItems);
  const wardrobeSnap = structuredClone(SAMPLE_WARDROBE);

  approval.detectMaterialWeatherChanges(prevDests, nextDests, tripItems, SAMPLE_WARDROBE);

  assert.deepEqual(prevDests, prevSnap);
  assert.deepEqual(nextDests, nextSnap);
  assert.deepEqual(tripItems, itemsSnap);
  assert.deepEqual(SAMPLE_WARDROBE, wardrobeSnap);
});

test('8. Canonical wardrobeModel fields (title, garmentType, subcategory, garmentLength, seasons) drive rain, cold, and heat recommendations across multiple destinations', () => {
  const canonicalWardrobe = [
    // Title-only + garmentType (no name, no subCategory)
    { id: 'c-cardigan', title: 'Beige Cotton Cardigan', garmentType: 'Cardigan', subcategory: null, category: 'outerwear', seasons: ['spring', 'autumn'] },
    { id: 'c-trench', title: 'Waterproof Trench Coat', garmentType: 'Trench Coat', subcategory: null, category: 'outerwear', seasons: ['spring', 'autumn'] },
    // GarmentType-only (empty title, no name, no seasons)
    { id: 'c-boots', title: '', garmentType: 'Ankle Boots', subcategory: null, category: 'shoes', seasons: [] },
    { id: 'c-sandals', title: '', garmentType: 'Sandals', subcategory: null, category: 'shoes', seasons: [] },
    // Subcategory-only keyword match
    { id: 'c-thermal-top', title: 'Base Layer', garmentType: 'Shirt', subcategory: 'Thermal Cashmere', category: 'tops', sleeveLength: 'long', garmentLength: 'regular', seasons: [] },
    // Heat-ready canonical garment
    { id: 'c-linen-tank', title: 'Ivory Linen Top', garmentType: 'Tank Top', subcategory: null, category: 'tops', sleeveLength: 'sleeveless', garmentLength: 'cropped', seasons: ['summer'] },
    // Legacy record with missing optional metadata
    { id: 'c-legacy-sparse', category: 'tops' },
  ];

  // Rain: prefers Waterproof Trench over Cotton Cardigan
  const rainPick = approval.recommendWardrobeItemForWeather(
    approval.WEATHER_TRIGGER_TYPES.RAIN,
    canonicalWardrobe,
    []
  );
  assert.equal(rainPick.recommendedGarmentId, 'c-trench');
  assert.equal(rainPick.recommendedGarmentName, 'Waterproof Trench Coat');

  // Rain with outerwear already packed: prefers garmentType-only Ankle Boots over Sandals even with empty seasons
  const rainShoesPick = approval.recommendWardrobeItemForWeather(
    approval.WEATHER_TRIGGER_TYPES.RAIN,
    canonicalWardrobe,
    [
      { source: 'wardrobe', garmentId: 'c-trench' },
      { source: 'wardrobe', garmentId: 'c-cardigan' },
    ]
  );
  assert.equal(rainShoesPick.recommendedGarmentId, 'c-boots');
  assert.equal(rainShoesPick.recommendedGarmentName, 'Ankle Boots');

  // Cold with outerwear packed: picks canonical subcategory Thermal Cashmere top over sparse legacy top
  const coldTopPick = approval.recommendWardrobeItemForWeather(
    approval.WEATHER_TRIGGER_TYPES.COLD,
    canonicalWardrobe,
    [
      { source: 'wardrobe', garmentId: 'c-trench' },
      { source: 'wardrobe', garmentId: 'c-cardigan' },
    ]
  );
  assert.equal(coldTopPick.recommendedGarmentId, 'c-thermal-top');

  // Multi-destination contrasting weather changes (rain in London + heat in Rome)
  const prevDests = [
    { destinationId: 'd-lon', destinationName: 'London, UK', weatherSnapshot: { status: 'forecast', tempMinC: 12, tempMaxC: 18, precipitationProbMax: 10, isRainLikely: false, climateBand: 'mild' } },
    { destinationId: 'd-rom', destinationName: 'Rome, Italy', weatherSnapshot: { status: 'forecast', tempMinC: 16, tempMaxC: 22, precipitationProbMax: 10, isRainLikely: false, climateBand: 'mild' } },
  ];
  const nextDests = [
    { destinationId: 'd-lon', destinationName: 'London, UK', weatherSnapshot: { status: 'forecast', tempMinC: 10, tempMaxC: 15, precipitationProbMax: 80, isRainLikely: true, climateBand: 'mild' } },
    { destinationId: 'd-rom', destinationName: 'Rome, Italy', weatherSnapshot: { status: 'forecast', tempMinC: 22, tempMaxC: 32, precipitationProbMax: 5, isRainLikely: false, climateBand: 'hot' } },
  ];

  const recs = approval.detectMaterialWeatherChanges(prevDests, nextDests, [], canonicalWardrobe);
  assert.equal(recs.length, 2);
  assert.equal(recs[0].destinationId, 'd-lon');
  assert.equal(recs[0].recommendedGarmentId, 'c-trench');
  assert.equal(recs[1].destinationId, 'd-rom');
  assert.equal(recs[1].recommendedGarmentId, 'c-linen-tank');
});
