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

const suitcaseModel = await import('../suitcaseModel.js');
const lookHelper = await import('../suitcaseTravelLookHelper.js');

const SAMPLE_WARDROBE = [
  {
    id: 'w-top-1',
    title: 'Ivory Silk Blouse',
    garmentType: 'Blouse',
    category: 'tops',
    mainColor: { hex: '#F5F0E8', name: 'Ivory' },
    seasons: ['spring', 'summer', 'autumn'],
    styleTags: ['classic', 'old-money'],
    imageUri: 'file:///docs/top1.jpg',
  },
  {
    id: 'w-top-2',
    title: 'Camel Knit Sweater',
    garmentType: 'Knit Sweater',
    category: 'tops',
    mainColor: { hex: '#C8A986', name: 'Camel' },
    seasons: ['autumn', 'winter'],
    styleTags: ['old-money', 'classic'],
    imageUri: 'file:///docs/top2.jpg',
  },
  {
    id: 'w-bot-1',
    title: 'Espresso Tailored Trousers',
    garmentType: 'Tailored Pants',
    category: 'bottoms',
    mainColor: { hex: '#604638', name: 'Espresso' },
    seasons: ['spring', 'autumn', 'winter'],
    styleTags: ['classic', 'old-money'],
    imageUri: 'file:///docs/bot1.jpg',
  },
  {
    id: 'w-bot-2',
    title: 'Indigo Straight Jeans',
    garmentType: 'Jeans',
    category: 'bottoms',
    mainColor: { hex: '#233044', name: 'Navy' },
    seasons: ['spring', 'autumn', 'winter'],
    styleTags: ['casual', 'classic'],
    imageUri: 'file:///docs/bot2.jpg',
  },
  {
    id: 'w-shoe-1',
    title: 'Burgundy Loafers',
    garmentType: 'Loafers',
    category: 'shoes',
    mainColor: { hex: '#792F3D', name: 'Burgundy' },
    seasons: ['spring', 'autumn'],
    styleTags: ['old-money'],
    imageUri: 'file:///docs/shoe1.jpg',
  },
  {
    id: 'w-unpacked-top',
    title: 'Neon Unpacked Tank',
    garmentType: 'Tank Top',
    category: 'tops',
    mainColor: { hex: '#39FF14', name: 'Neon' },
    seasons: ['summer'],
    styleTags: ['casual'],
    imageUri: 'file:///docs/unpacked.jpg',
  },
];

function createTwoStopTripState() {
  let state = suitcaseModel.createEmptySuitcaseState('2026-12-09T00:00:00.000Z');
  const created = suitcaseModel.createTrip(
    state,
    {
      title: 'Italy Loop',
      tripType: 'city_break',
      destinations: [
        {
          destinationId: 'dest-rome',
          destinationName: 'Rome, Italy',
          latitude: 41.9028,
          longitude: 12.4964,
          arrivalDate: '2026-06-15',
          departureDate: '2026-06-18',
          weatherSnapshot: {
            status: 'forecast',
            tempMinC: 18,
            tempMaxC: 28,
            climateBand: 'warm',
            isRainLikely: false,
          },
        },
        {
          destinationId: 'dest-milan',
          destinationName: 'Milan, Italy',
          latitude: 45.4642,
          longitude: 9.19,
          arrivalDate: '2026-06-18',
          departureDate: '2026-06-21',
          weatherSnapshot: {
            status: 'forecast',
            tempMinC: 14,
            tempMaxC: 23,
            climateBand: 'mild',
            isRainLikely: false,
          },
        },
      ],
    },
    '2026-12-09T00:00:00.000Z'
  );
  state = created.state;
  const tripId = created.trip.id;

  // Add 5 packed garments (excluding w-unpacked-top) + 1 custom essential
  for (const g of SAMPLE_WARDROBE.slice(0, 5)) {
    state = suitcaseModel.addWardrobeItemToTrip(state, tripId, g).state;
  }
  state = suitcaseModel.addCustomItemToTrip(state, tripId, {
    label: 'Passport',
    category: 'essentials',
  }).state;

  return { state, tripId };
}

test('1. Legacy trips without travelLooks normalize cleanly to travelLooks: []', () => {
  const normalized = suitcaseModel.normalizeTrip({
    id: 'legacy-trip-1',
    title: 'Legacy Rome',
    destinations: [
      {
        destinationId: 'dest-rome',
        destinationName: 'Rome',
        arrivalDate: '2026-06-15',
        departureDate: '2026-06-18',
      },
    ],
    items: [],
  });
  assert.deepEqual(normalized.travelLooks, []);
});

test('2. Valid Travel Look creation, length limits (80/40/200), and default nullable fields', () => {
  const { state, tripId } = createTwoStopTripState();

  const created = suitcaseModel.createTravelLook(
    state,
    tripId,
    {
      destinationId: 'dest-rome',
      name: 'R'.repeat(100),
      garmentIds: ['w-top-1', 'w-bot-1', 'w-shoe-1'],
      occasion: 'O'.repeat(60),
      note: 'N'.repeat(260),
      source: 'manual',
    },
    '2026-12-09T00:05:00.000Z'
  );

  assert.equal(created.validation.valid, true);
  assert.equal(created.look.destinationId, 'dest-rome');
  assert.equal(created.look.name.length, 80);
  assert.equal(created.look.occasion.length, 40);
  assert.equal(created.look.note.length, 200);
  assert.equal(created.look.source, 'manual');
  assert.deepEqual(created.look.garmentIds, ['w-top-1', 'w-bot-1', 'w-shoe-1']);

  // Omitting optional occasion/note defaults them to null and derives default name
  const minimal = suitcaseModel.createTravelLook(created.state, tripId, {
    destinationId: 'dest-rome',
    garmentIds: ['w-top-2', 'w-bot-2'],
  });
  assert.equal(minimal.validation.valid, true);
  assert.equal(minimal.look.name, 'Rome Look 2');
  assert.equal(minimal.look.occasion, null);
  assert.equal(minimal.look.note, null);

  // Rejects look referencing non-existent destination
  const badDest = suitcaseModel.createTravelLook(state, tripId, {
    destinationId: 'dest-unknown',
    garmentIds: ['w-top-1'],
  });
  assert.equal(badDest.validation.valid, false);
  assert.equal(badDest.look, null);
});

test('3. Duplicate garmentIds, URI/base64 tokens, and max 12 garments are strictly enforced', () => {
  const { state, tripId } = createTwoStopTripState();
  const fifteenIds = Array.from({ length: 15 }, (_, i) => `garment-${i + 1}`);

  const created = suitcaseModel.createTravelLook(state, tripId, {
    destinationId: 'dest-rome',
    name: 'Sanitized Look',
    garmentIds: [
      'w-top-1',
      'w-top-1', // duplicate
      'data:image/png;base64,AAAA', // disallowed base64
      'file:///tmp/photo.jpg', // disallowed file URI
      'https://example.com/img.png', // disallowed http URI
      '',
      null,
      ...fifteenIds,
    ],
  });

  assert.equal(created.validation.valid, true);
  assert.equal(created.look.garmentIds.length, 12);
  assert.equal(new Set(created.look.garmentIds).size, 12);
  assert.equal(created.look.garmentIds[0], 'w-top-1');
  assert.ok(!created.look.garmentIds.some((id) => id.includes(':')));

  // Look containing ONLY invalid tokens is rejected
  const allInvalid = suitcaseModel.createTravelLook(state, tripId, {
    destinationId: 'dest-rome',
    garmentIds: ['data:image/jpeg;base64,xyz', 'file:///a.jpg', '   '],
  });
  assert.equal(allInvalid.validation.valid, false);
});

test('4. Multiple looks can reuse the same garment while shared packing list remains unique; delete & update isolation', () => {
  let { state, tripId } = createTwoStopTripState();
  const itemsBefore = state.trips[0].items;
  const itemsBeforeSnapshot = structuredClone(itemsBefore);

  const look1 = suitcaseModel.createTravelLook(state, tripId, {
    destinationId: 'dest-rome',
    name: 'Rome Look 1',
    garmentIds: ['w-top-1', 'w-bot-1', 'w-shoe-1'],
  });
  state = look1.state;

  const look2 = suitcaseModel.createTravelLook(state, tripId, {
    destinationId: 'dest-milan',
    name: 'Milan Look 1',
    garmentIds: ['w-top-2', 'w-bot-1', 'w-shoe-1'], // reuses w-bot-1 and w-shoe-1
  });
  state = look2.state;

  // Shared packing list still has exactly 1 entry per garmentId and was not mutated
  const wardrobeEntries = state.trips[0].items.filter((i) => i.source === 'wardrobe');
  assert.equal(wardrobeEntries.filter((i) => i.garmentId === 'w-bot-1').length, 1);
  assert.strictEqual(state.trips[0].items, itemsBefore);

  // Updating look1 does NOT affect look2
  const updated = suitcaseModel.updateTravelLook(state, tripId, look1.look.lookId, {
    name: 'Rome Evening',
    note: 'Piazza Navona',
  });
  assert.equal(updated.validation.valid, true);
  assert.equal(updated.look.name, 'Rome Evening');
  assert.equal(updated.look.note, 'Piazza Navona');
  const look2After = updated.state.trips[0].travelLooks.find(
    (l) => l.lookId === look2.look.lookId
  );
  assert.deepEqual(look2After, look2.look);
  state = updated.state;

  // Deleting look1 NEVER removes garments from trip.items[]
  const deleted = suitcaseModel.deleteTravelLook(state, tripId, look1.look.lookId);
  assert.equal(deleted.deleted, true);
  assert.equal(deleted.state.trips[0].travelLooks.length, 1);
  assert.deepEqual(deleted.state.trips[0].items, itemsBeforeSnapshot);
});

test('5. resolveTravelLookGarments reports in_suitcase, not_in_suitcase, and deleted_from_wardrobe without mutating garmentIds', () => {
  let { state, tripId } = createTwoStopTripState();
  const created = suitcaseModel.createTravelLook(state, tripId, {
    destinationId: 'dest-rome',
    name: 'Resolution Check',
    garmentIds: ['w-top-1', 'w-bot-1', 'w-deleted-999'],
  });
  state = created.state;

  // Remove w-bot-1 from the shared packing list
  const botEntry = state.trips[0].items.find((i) => i.garmentId === 'w-bot-1');
  state = suitcaseModel.removePackingItem(state, tripId, botEntry.entryId).state;

  const trip = state.trips[0];
  const savedLook = trip.travelLooks[0];
  const savedIdsBefore = [...savedLook.garmentIds];

  const resolved = suitcaseModel.resolveTravelLookGarments(
    savedLook,
    trip,
    SAMPLE_WARDROBE
  );

  // Saved garmentIds array must NOT be silently altered
  assert.deepEqual(savedLook.garmentIds, savedIdsBefore);
  assert.equal(resolved.items[0].status, suitcaseModel.TRAVEL_LOOK_GARMENT_STATUSES.IN_SUITCASE);
  assert.equal(resolved.items[1].status, suitcaseModel.TRAVEL_LOOK_GARMENT_STATUSES.NOT_IN_SUITCASE);
  assert.equal(resolved.items[2].status, suitcaseModel.TRAVEL_LOOK_GARMENT_STATUSES.DELETED_FROM_WARDROBE);
  assert.equal(resolved.items[2].displayName, 'Unavailable Garment');
  assert.deepEqual(resolved.summary, {
    totalCount: 3,
    inSuitcaseCount: 1,
    notInSuitcaseCount: 1,
    deletedCount: 1,
  });
});

test('6. Removing a destination deletes only its looks, preserves other looks & packing items; normalization prunes orphaned looks', () => {
  let { state, tripId } = createTwoStopTripState();
  state = suitcaseModel.createTravelLook(state, tripId, {
    destinationId: 'dest-rome',
    name: 'Rome Look 1',
    garmentIds: ['w-top-1', 'w-bot-1'],
  }).state;
  state = suitcaseModel.createTravelLook(state, tripId, {
    destinationId: 'dest-milan',
    name: 'Milan Look 1',
    garmentIds: ['w-top-2', 'w-bot-2'],
  }).state;

  const itemCountBefore = state.trips[0].items.length;
  const removed = suitcaseModel.removeDestination(state, tripId, 'dest-rome');
  assert.equal(removed.removed, true);

  const tripAfter = removed.state.trips[0];
  // Shared packing list preserved completely
  assert.equal(tripAfter.items.length, itemCountBefore);
  // Only Milan look remains
  assert.equal(tripAfter.travelLooks.length, 1);
  assert.equal(tripAfter.travelLooks[0].destinationId, 'dest-milan');

  // Orphaned look pruned during normalizeTrip
  const normalized = suitcaseModel.normalizeTrip({
    id: 'trip-orphan',
    title: 'Orphan Test',
    destinations: [
      { destinationId: 'dest-milan', destinationName: 'Milan', arrivalDate: '2026-06-18', departureDate: '2026-06-21' },
    ],
    items: [],
    travelLooks: [
      { lookId: 'l-orphan', destinationId: 'dest-deleted', name: 'Ghost Look', garmentIds: ['w-top-1'] },
      { lookId: 'l-valid', destinationId: 'dest-milan', name: 'Milan Valid', garmentIds: ['w-top-2'] },
    ],
  });
  assert.equal(normalized.travelLooks.length, 1);
  assert.equal(normalized.travelLooks[0].lookId, 'l-valid');
});

test('7. Rule-based suggestions use ONLY packed garments, exclude custom essentials, avoid duplicates, and are deterministic', () => {
  let { state, tripId } = createTwoStopTripState();
  const trip = state.trips[0];

  const run1 = lookHelper.generateDestinationTravelLookSuggestions({
    trip,
    destinationId: 'dest-rome',
    wardrobeItems: SAMPLE_WARDROBE,
    maxSuggestions: 3,
  });
  const run2 = lookHelper.generateDestinationTravelLookSuggestions({
    trip,
    destinationId: 'dest-rome',
    wardrobeItems: [...SAMPLE_WARDROBE].reverse(),
    maxSuggestions: 3,
  });

  assert.equal(run1.engineLabel, 'Local Rule-Based Stylist');
  assert.equal(run1.status, 'ok');
  assert.ok(run1.suggestions.length >= 1);
  // Deterministic across input ordering
  assert.deepEqual(run1.suggestions, run2.suggestions);

  // Every suggested garmentId MUST be in packed wardrobe items (never w-unpacked-top, never custom Passport)
  const packedIds = new Set(['w-top-1', 'w-top-2', 'w-bot-1', 'w-bot-2', 'w-shoe-1']);
  for (const suggestion of run1.suggestions) {
    assert.equal(suggestion.source, 'rule_based');
    assert.equal(suggestion.destinationId, 'dest-rome');
    for (const id of suggestion.garmentIds) {
      assert.ok(packedIds.has(id), `Unexpected garment ${id}`);
      assert.notEqual(id, 'w-unpacked-top');
    }
  }

  // Save the first suggestion, then re-run: duplicate combination must be skipped!
  const firstSig = run1.suggestions[0].signature;
  state = suitcaseModel.createTravelLook(state, tripId, run1.suggestions[0]).state;

  const afterSave = lookHelper.generateDestinationTravelLookSuggestions({
    trip: state.trips[0],
    destinationId: 'dest-rome',
    wardrobeItems: SAMPLE_WARDROBE,
    maxSuggestions: 3,
  });
  assert.ok(
    afterSave.suggestions.every((s) => s.signature !== firstSig),
    'Saved combination must not be suggested again'
  );
});

// ---------------------------------------------------------------------------
// TL4A: Replace Piece Helpers Tests
// ---------------------------------------------------------------------------

test('8. getTravelLookReplacementCandidates returns deterministic same-category packed alternatives and excludes target, in-look, custom, and unpacked items', () => {
  let { state, tripId } = createTwoStopTripState();
  const lookRes = suitcaseModel.createTravelLook(state, tripId, {
    destinationId: 'dest-rome',
    name: 'Rome Look 1',
    garmentIds: ['w-top-1', 'w-bot-1', 'w-shoe-1'],
  });
  state = lookRes.state;
  const trip = state.trips[0];
  const look = lookRes.look;

  const result1 = lookHelper.getTravelLookReplacementCandidates({
    look,
    targetGarmentId: 'w-top-1',
    trip,
    wardrobeItems: SAMPLE_WARDROBE,
  });
  const result2 = lookHelper.getTravelLookReplacementCandidates({
    look,
    targetGarmentId: 'w-top-1',
    trip,
    wardrobeItems: [...SAMPLE_WARDROBE].reverse(),
  });

  // Deterministic across input order
  assert.deepEqual(
    result1.sameCategoryCandidates.map((g) => g.id),
    result2.sameCategoryCandidates.map((g) => g.id)
  );
  assert.equal(result1.targetCategory, 'tops');
  assert.equal(result1.isTargetDeletedFromWardrobe, false);

  // Only packed top not already in look is w-top-2 (excludes w-top-1 target & w-unpacked-top)
  assert.deepEqual(
    result1.sameCategoryCandidates.map((g) => g.id),
    ['w-top-2']
  );
  // Other eligible packed garments not already in look: only w-bot-2 (excludes w-bot-1, w-shoe-1, Passport custom essential)
  assert.deepEqual(
    result1.otherPackedCandidates.map((g) => g.id),
    ['w-bot-2']
  );
  assert.deepEqual(
    result1.candidates.map((g) => g.id),
    ['w-top-2', 'w-bot-2']
  );
});

test('9. getTravelLookReplacementCandidates handles deleted_from_wardrobe target by returning all eligible packed garments', () => {
  let { state, tripId } = createTwoStopTripState();
  const lookRes = suitcaseModel.createTravelLook(state, tripId, {
    destinationId: 'dest-rome',
    name: 'Broken Slot Look',
    garmentIds: ['w-deleted-missing', 'w-bot-1', 'w-shoe-1'],
  });
  state = lookRes.state;

  const res = lookHelper.getTravelLookReplacementCandidates({
    look: lookRes.look,
    targetGarmentId: 'w-deleted-missing',
    trip: state.trips[0],
    wardrobeItems: SAMPLE_WARDROBE,
  });

  assert.equal(res.isTargetDeletedFromWardrobe, true);
  assert.equal(res.targetCategory, null);
  assert.deepEqual(res.sameCategoryCandidates, []);
  // Eligible packed garments not already in look: w-top-1, w-top-2, w-bot-2 (sorted by title)
  assert.deepEqual(
    res.candidates.map((g) => g.id),
    ['w-top-2', 'w-bot-2', 'w-top-1']
  );
});

test('10. buildReplacedTravelLookGarmentIds replaces only target in-place, preserves order, and rejects invalid/duplicate/custom/unpacked replacements', () => {
  let { state, tripId } = createTwoStopTripState();
  const lookRes = suitcaseModel.createTravelLook(state, tripId, {
    destinationId: 'dest-rome',
    name: 'Order Check',
    garmentIds: ['w-top-1', 'w-bot-1', 'w-shoe-1'],
  });
  state = lookRes.state;
  const trip = state.trips[0];
  const look = lookRes.look;

  const lookSnap = structuredClone(look);
  const tripSnap = structuredClone(trip);
  const wardrobeSnap = structuredClone(SAMPLE_WARDROBE);

  // Valid replacement of middle item preserves exact order
  const ok = lookHelper.buildReplacedTravelLookGarmentIds(
    look,
    'w-bot-1',
    'w-bot-2',
    trip,
    SAMPLE_WARDROBE
  );
  assert.equal(ok.valid, true);
  assert.equal(ok.error, null);
  assert.deepEqual(ok.garmentIds, ['w-top-1', 'w-bot-2', 'w-shoe-1']);

  // Rejects non-existent target in look
  assert.equal(
    lookHelper.buildReplacedTravelLookGarmentIds(look, 'w-top-2', 'w-bot-2', trip, SAMPLE_WARDROBE).valid,
    false
  );
  // Rejects same garment as target
  assert.equal(
    lookHelper.buildReplacedTravelLookGarmentIds(look, 'w-top-1', 'w-top-1', trip, SAMPLE_WARDROBE).valid,
    false
  );
  // Rejects duplicate already in look
  assert.equal(
    lookHelper.buildReplacedTravelLookGarmentIds(look, 'w-top-1', 'w-shoe-1', trip, SAMPLE_WARDROBE).valid,
    false
  );
  // Rejects unpacked wardrobe garment
  assert.equal(
    lookHelper.buildReplacedTravelLookGarmentIds(look, 'w-top-1', 'w-unpacked-top', trip, SAMPLE_WARDROBE).valid,
    false
  );
  // Rejects custom essential entryId / label
  const customEntry = trip.items.find((i) => i.source === 'custom');
  assert.equal(
    lookHelper.buildReplacedTravelLookGarmentIds(look, 'w-top-1', customEntry.entryId, trip, SAMPLE_WARDROBE).valid,
    false
  );
  assert.equal(
    lookHelper.buildReplacedTravelLookGarmentIds(look, 'w-top-1', 'Passport', trip, SAMPLE_WARDROBE).valid,
    false
  );

  // Strict non-mutation of original inputs
  assert.deepEqual(look, lookSnap);
  assert.deepEqual(trip, tripSnap);
  assert.deepEqual(SAMPLE_WARDROBE, wardrobeSnap);
});

test('11. Replacing not_in_suitcase and deleted_from_wardrobe targets works cleanly and preserves metadata, sibling looks, packing list, and sequential swaps', () => {
  let { state, tripId } = createTwoStopTripState();

  const look1Res = suitcaseModel.createTravelLook(
    state,
    tripId,
    {
      destinationId: 'dest-rome',
      name: 'Rome Day 1',
      occasion: 'sightseeing',
      note: 'Morning walk',
      source: 'rule_based',
      garmentIds: ['w-top-1', 'w-bot-1', 'w-deleted-999'],
    },
    '2026-12-09T01:00:00.000Z'
  );
  state = look1Res.state;

  // Second look sharing w-bot-1
  const look2Res = suitcaseModel.createTravelLook(state, tripId, {
    destinationId: 'dest-milan',
    name: 'Milan Day 1',
    garmentIds: ['w-top-2', 'w-bot-1', 'w-shoe-1'],
  });
  state = look2Res.state;

  // Remove w-bot-1 from shared packing list -> becomes not_in_suitcase in look1
  const botEntry = state.trips[0].items.find((i) => i.garmentId === 'w-bot-1');
  state = suitcaseModel.removePackingItem(state, tripId, botEntry.entryId).state;

  const itemsSnapshot = structuredClone(state.trips[0].items);
  const look2Snapshot = structuredClone(
    state.trips[0].travelLooks.find((l) => l.lookId === look2Res.look.lookId)
  );

  // Swap 1: replace not_in_suitcase target (w-bot-1) with packed w-bot-2
  const swap1 = lookHelper.buildReplacedTravelLookGarmentIds(
    state.trips[0].travelLooks[0],
    'w-bot-1',
    'w-bot-2',
    state.trips[0],
    SAMPLE_WARDROBE
  );
  assert.equal(swap1.valid, true);
  assert.deepEqual(swap1.garmentIds, ['w-top-1', 'w-bot-2', 'w-deleted-999']);

  const afterSwap1 = suitcaseModel.updateTravelLook(
    state,
    tripId,
    look1Res.look.lookId,
    { garmentIds: swap1.garmentIds }
  );
  assert.equal(afterSwap1.validation.valid, true);
  state = afterSwap1.state;

  // Swap 2 (sequential): replace deleted_from_wardrobe target (w-deleted-999) with packed w-shoe-1
  const swap2 = lookHelper.buildReplacedTravelLookGarmentIds(
    state.trips[0].travelLooks[0],
    'w-deleted-999',
    'w-shoe-1',
    state.trips[0],
    SAMPLE_WARDROBE
  );
  assert.equal(swap2.valid, true);
  assert.deepEqual(swap2.garmentIds, ['w-top-1', 'w-bot-2', 'w-shoe-1']);

  const afterSwap2 = suitcaseModel.updateTravelLook(
    state,
    tripId,
    look1Res.look.lookId,
    { garmentIds: swap2.garmentIds }
  );
  assert.equal(afterSwap2.validation.valid, true);
  state = afterSwap2.state;

  // Verify Look 1 metadata untouched
  const look1Final = state.trips[0].travelLooks.find(
    (l) => l.lookId === look1Res.look.lookId
  );
  assert.equal(look1Final.destinationId, 'dest-rome');
  assert.equal(look1Final.name, 'Rome Day 1');
  assert.equal(look1Final.occasion, 'sightseeing');
  assert.equal(look1Final.note, 'Morning walk');
  assert.equal(look1Final.source, 'rule_based');
  assert.equal(look1Final.createdAt, '2026-12-09T01:00:00.000Z');
  assert.deepEqual(look1Final.garmentIds, ['w-top-1', 'w-bot-2', 'w-shoe-1']);

  // Sibling look sharing w-bot-1 and shared packing list remain completely unchanged
  const look2Final = state.trips[0].travelLooks.find(
    (l) => l.lookId === look2Res.look.lookId
  );
  assert.deepEqual(look2Final, look2Snapshot);
  assert.deepEqual(state.trips[0].items, itemsSnapshot);
});

test('12. buildReplacedTravelLookGarmentIds respects the 12-garment maximum', () => {
  const thirteenGarments = Array.from({ length: 13 }, (_, idx) => ({
    id: `g-${idx + 1}`,
    title: `Garment ${idx + 1}`,
    category: 'tops',
  }));
  const trip = {
    id: 'trip-max',
    destinations: [{ destinationId: 'd1', destinationName: 'Rome', arrivalDate: '2026-06-15', departureDate: '2026-06-18' }],
    items: thirteenGarments.map((g, i) => ({
      entryId: `p-${i}`,
      source: 'wardrobe',
      garmentId: g.id,
      category: 'tops',
      isPacked: false,
    })),
  };
  const fullLook = {
    lookId: 'look-12',
    destinationId: 'd1',
    name: 'Max 12 Look',
    garmentIds: thirteenGarments.slice(0, 12).map((g) => g.id),
  };

  const replaced = lookHelper.buildReplacedTravelLookGarmentIds(
    fullLook,
    'g-1',
    'g-13',
    trip,
    thirteenGarments
  );
  assert.equal(replaced.valid, true);
  assert.equal(replaced.garmentIds.length, 12);
  assert.equal(replaced.garmentIds[0], 'g-13');
  assert.equal(replaced.garmentIds[11], 'g-12');
});

test('13. getTravelLookReplacementCandidates sorts canonical subcategory, garmentType-only, legacy subCategory, and sparse records deterministically', () => {
  const garments = [
    { id: 'g-target', title: 'Base Top', garmentType: 'Shirt', category: 'tops' },
    { id: 'g-sub-z', title: '', garmentType: '', subcategory: 'Zebra Knit', category: 'tops' },
    { id: 'g-sub-a', title: '', garmentType: '', subcategory: 'Alpaca Knit', category: 'tops' },
    { id: 'g-type-b', title: '', garmentType: 'Blouse', subcategory: null, category: 'tops' },
    { id: 'g-legacy-m', subCategory: 'Merino Crew', category: 'tops' },
    { id: 'g-sparse', category: 'tops' },
  ];

  const trip = {
    id: 'trip-sort-check',
    destinations: [
      { destinationId: 'd1', destinationName: 'Rome', arrivalDate: '2026-06-15', departureDate: '2026-06-18' },
    ],
    items: garments.map((g, idx) => ({
      entryId: `p-${idx}`,
      source: 'wardrobe',
      garmentId: g.id,
      category: 'tops',
      isPacked: false,
    })),
  };

  const look = {
    lookId: 'look-sort',
    destinationId: 'd1',
    name: 'Sort Check',
    garmentIds: ['g-target'],
  };

  const result = lookHelper.getTravelLookReplacementCandidates({
    look,
    targetGarmentId: 'g-target',
    trip,
    wardrobeItems: garments,
  });

  assert.deepEqual(
    result.sameCategoryCandidates.map((g) => g.id),
    ['g-sparse', 'g-sub-a', 'g-type-b', 'g-legacy-m', 'g-sub-z']
  );
});

test('14. generateDestinationTravelLookSuggestions applies destination season and trip occasion and propagates non-zero overallScore', () => {
  const seasonalWardrobe = [
    {
      id: 'w-winter-sweater',
      title: 'Camel Knit Sweater',
      garmentType: 'Knit Sweater',
      category: 'tops',
      mainColor: { hex: '#C8A986', name: 'Camel' },
      seasons: ['winter'],
      sleeveLength: 'long',
      styleTags: ['classic'],
    },
    {
      id: 'w-summer-tank',
      title: 'Ivory Linen Tank Top',
      garmentType: 'Tank Top',
      category: 'tops',
      mainColor: { hex: '#F5F0E8', name: 'Ivory' },
      seasons: ['summer'],
      sleeveLength: 'sleeveless',
      styleTags: ['casual'],
    },
    {
      id: 'w-business-shirt',
      title: 'Tailored Silk Blouse',
      garmentType: 'Blouse',
      category: 'tops',
      mainColor: { hex: '#F5F0E8', name: 'Ivory' },
      seasons: ['spring', 'autumn'],
      sleeveLength: 'long',
      styleTags: ['classic', 'elegant'],
    },
    {
      id: 'w-tailored-trousers',
      title: 'Espresso Tailored Trousers',
      garmentType: 'Tailored Pants',
      category: 'bottoms',
      mainColor: { hex: '#604638', name: 'Espresso' },
      seasons: ['spring', 'autumn', 'winter'],
      styleTags: ['classic'],
    },
    {
      id: 'w-linen-shorts',
      title: 'Sand Linen Shorts',
      garmentType: 'Shorts',
      category: 'bottoms',
      mainColor: { hex: '#D5C5B2', name: 'Sand' },
      seasons: ['summer'],
      styleTags: ['casual'],
    },
    {
      id: 'w-unpacked-dress',
      title: 'Unpacked Evening Dress',
      garmentType: 'Evening Dress',
      category: 'dresses',
      mainColor: { hex: '#252525', name: 'Charcoal' },
      seasons: ['winter', 'summer'],
    },
  ];

  const packedItems = seasonalWardrobe
    .filter((g) => g.id !== 'w-unpacked-dress')
    .map((g, idx) => ({
      entryId: `p-${idx + 1}`,
      source: 'wardrobe',
      garmentId: g.id,
      category: g.category,
      isPacked: false,
    }));

  const multiSeasonTrip = {
    id: 'trip-season-occasion',
    tripType: 'business',
    destinations: [
      {
        destinationId: 'd-zurich',
        destinationName: 'Zurich, Switzerland',
        arrivalDate: '2026-01-10',
        departureDate: '2026-01-13',
        weatherSnapshot: {
          status: 'forecast',
          tempMinC: -1,
          tempMaxC: 4,
          precipitationProbMax: 20,
          isRainLikely: false,
          climateBand: 'freezing',
        },
      },
      {
        destinationId: 'd-rome',
        destinationName: 'Rome, Italy',
        arrivalDate: '2026-07-10',
        departureDate: '2026-07-13',
        weatherSnapshot: {
          status: 'forecast',
          tempMinC: 23,
          tempMaxC: 33,
          precipitationProbMax: 5,
          isRainLikely: false,
          climateBand: 'hot',
        },
      },
    ],
    items: packedItems,
    travelLooks: [],
  };

  // Winter destination ranks winter sweater + trousers #1 with positive overallScore
  const winterRes = lookHelper.generateDestinationTravelLookSuggestions({
    trip: multiSeasonTrip,
    destinationId: 'd-zurich',
    wardrobeItems: seasonalWardrobe,
    maxSuggestions: 3,
  });
  assert.equal(winterRes.status, 'ok');
  assert.ok(winterRes.suggestions.length >= 1);
  assert.ok(winterRes.suggestions[0].score > 0);
  assert.equal(winterRes.suggestions[0].occasion, 'work_office');
  assert.ok(winterRes.suggestions[0].garmentIds.includes('w-winter-sweater'));
  assert.ok(winterRes.suggestions[0].garmentIds.includes('w-tailored-trousers'));
  assert.equal(
    winterRes.suggestions.some((s) => s.garmentIds.includes('w-unpacked-dress')),
    false
  );

  // Summer destination (weekend trip) ranks summer tank + shorts #1 with positive overallScore
  const weekendSummerTrip = { ...multiSeasonTrip, tripType: 'weekend' };
  const summerRes = lookHelper.generateDestinationTravelLookSuggestions({
    trip: weekendSummerTrip,
    destinationId: 'd-rome',
    wardrobeItems: seasonalWardrobe,
    maxSuggestions: 3,
  });
  assert.equal(summerRes.status, 'ok');
  assert.ok(summerRes.suggestions.length >= 1);
  assert.ok(summerRes.suggestions[0].score > 0);
  assert.equal(summerRes.suggestions[0].occasion, 'weekend_brunch');
  assert.ok(summerRes.suggestions[0].garmentIds.includes('w-summer-tank'));
  assert.ok(summerRes.suggestions[0].garmentIds.includes('w-linen-shorts'));

  // Duplicate prevention still skips already-saved combinations
  const withSaved = {
    ...multiSeasonTrip,
    travelLooks: [
      {
        lookId: 'saved-1',
        destinationId: 'd-zurich',
        name: 'Zurich Look 1',
        garmentIds: winterRes.suggestions[0].garmentIds,
      },
    ],
  };
  const nextWinterRes = lookHelper.generateDestinationTravelLookSuggestions({
    trip: withSaved,
    destinationId: 'd-zurich',
    wardrobeItems: seasonalWardrobe,
    maxSuggestions: 2,
  });
  if (nextWinterRes.status === 'ok') {
    assert.ok(
      nextWinterRes.suggestions.every(
        (s) => s.signature !== winterRes.suggestions[0].signature
      )
    );
  }
});

test('15. After saving 3 Travel Looks for a destination, a 4th distinct suggestion is still generated when valid combinations remain', () => {
  const richWardrobe = [
    { id: 't1', title: 'White Shirt', category: 'tops', garmentType: 'Shirt', seasons: ['spring', 'autumn'] },
    { id: 't2', title: 'Beige Knit', category: 'tops', garmentType: 'Knit Sweater', seasons: ['autumn', 'winter'] },
    { id: 't3', title: 'Black Turtleneck', category: 'tops', garmentType: 'Turtleneck', seasons: ['autumn', 'winter'] },
    { id: 'b1', title: 'Navy Trousers', category: 'bottoms', garmentType: 'Tailored Pants', seasons: ['spring', 'autumn', 'winter'] },
    { id: 'b2', title: 'Camel Skirt', category: 'bottoms', garmentType: 'Midi Skirt', seasons: ['spring', 'autumn'] },
    { id: 's1', title: 'Brown Loafers', category: 'shoes', garmentType: 'Loafers', seasons: ['spring', 'autumn'] },
  ];
  const trip = {
    id: 'trip-rich',
    tripType: 'city_break',
    destinations: [
      {
        destinationId: 'd-ank',
        destinationName: 'Ankara, Turkey',
        arrivalDate: '2026-12-14',
        departureDate: '2026-12-16',
        weatherSnapshot: null,
      },
    ],
    items: richWardrobe.map((g, i) => ({
      entryId: `p-${i}`,
      source: 'wardrobe',
      garmentId: g.id,
      category: g.category,
      isPacked: true,
    })),
    travelLooks: [],
  };

  // First call yields 3 distinct suggestions
  const firstBatch = lookHelper.generateDestinationTravelLookSuggestions({
    trip,
    destinationId: 'd-ank',
    wardrobeItems: richWardrobe,
    maxSuggestions: 3,
  });
  assert.equal(firstBatch.status, 'ok');
  assert.equal(firstBatch.suggestions.length, 3);

  // Save all 3 looks on the destination
  const tripWithThree = {
    ...trip,
    travelLooks: firstBatch.suggestions.map((s, idx) => ({
      lookId: `tlook-${idx + 1}`,
      destinationId: 'd-ank',
      assignedDate: '2026-12-14',
      name: s.name,
      garmentIds: s.garmentIds,
      occasion: idx === 0 ? 'Daytime' : 'Evening',
    })),
  };

  // Requesting again MUST yield a 4th distinct, non-duplicate combination
  const nextBatch = lookHelper.generateDestinationTravelLookSuggestions({
    trip: tripWithThree,
    destinationId: 'd-ank',
    wardrobeItems: richWardrobe,
    maxSuggestions: 3,
  });
  assert.equal(nextBatch.status, 'ok');
  assert.ok(nextBatch.suggestions.length >= 1);

  const savedSigs = new Set(firstBatch.suggestions.map((s) => s.signature));
  for (const s of nextBatch.suggestions) {
    assert.equal(savedSigs.has(s.signature), false);
  }
});
