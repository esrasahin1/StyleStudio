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
const storage = await import('../localStorage.js');

function createMemoryStorage(initial = {}, { failWrites = false } = {}) {
  const map = new Map(Object.entries(initial));
  return {
    _map: map,
    async getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    async setItem(key, value) {
      if (failWrites) {
        throw new Error('Simulated storage write failure');
      }
      map.set(key, value);
    },
    async removeItem(key) {
      map.delete(key);
    },
  };
}

const SAMPLE_WEATHER = {
  provider: 'open-meteo',
  status: 'forecast',
  fetchedAt: '2026-12-08T12:00:00.000Z',
  tempMinC: 3,
  tempMaxC: 10,
  precipitationProbMax: 65,
  weatherCode: 61,
  conditionLabel: 'Light Rain',
  climateBand: 'cold',
  isRainLikely: true,
  coveredDays: 3,
  totalDays: 3,
  note: 'Forecast for Dec 10–12',
};

test('1. Date key validation rejects malformed and impossible calendar dates', () => {
  assert.equal(suitcaseModel.isValidDateKey('2026-12-10'), true);
  assert.equal(suitcaseModel.isValidDateKey('2024-02-29'), true);
  assert.equal(suitcaseModel.isValidDateKey('2026-02-29'), false);
  assert.equal(suitcaseModel.isValidDateKey('2026-02-30'), false);
  assert.equal(suitcaseModel.isValidDateKey('2026-13-01'), false);
  assert.equal(suitcaseModel.isValidDateKey('2026-1-5'), false);
  assert.equal(suitcaseModel.isValidDateKey(''), false);
  assert.equal(suitcaseModel.isValidDateKey(null), false);

  const invalidRange = suitcaseModel.validateDestinationDates({
    arrivalDate: '2026-12-15',
    departureDate: '2026-12-12',
  });
  assert.equal(invalidRange.valid, false);
  assert.ok(invalidRange.errors[0].includes('earlier'));

  const sameDay = suitcaseModel.validateDestinationDates({
    arrivalDate: '2026-12-12',
    departureDate: '2026-12-12',
  });
  assert.equal(sameDay.valid, true);
});

test('2. Chronology validation allows same-day transit and rejects overlaps or backwards stops', () => {
  // Same-day transit is valid
  const sameDayTransit = suitcaseModel.validateTripChronology([
    { destinationName: 'Paris', arrivalDate: '2026-12-10', departureDate: '2026-12-12' },
    { destinationName: 'Milan', arrivalDate: '2026-12-12', departureDate: '2026-12-15' },
  ]);
  assert.equal(sameDayTransit.valid, true);
  assert.equal(sameDayTransit.errors.length, 0);
  assert.equal(sameDayTransit.warnings.length, 0);

  // Overlapping stops rejected
  const overlapping = suitcaseModel.validateTripChronology([
    { destinationName: 'Paris', arrivalDate: '2026-12-10', departureDate: '2026-12-14' },
    { destinationName: 'Milan', arrivalDate: '2026-12-13', departureDate: '2026-12-16' },
  ]);
  assert.equal(overlapping.valid, false);
  assert.ok(overlapping.errors.some((e) => e.includes('overlaps')));

  // Backwards chronology rejected
  const backwards = suitcaseModel.validateTripChronology([
    { destinationName: 'Milan', arrivalDate: '2026-12-15', departureDate: '2026-12-17' },
    { destinationName: 'Paris', arrivalDate: '2026-12-10', departureDate: '2026-12-12' },
  ]);
  assert.equal(backwards.valid, false);
  assert.ok(backwards.errors.some((e) => e.includes('cannot be earlier')));

  // Gap days are valid and surfaced as an informational warning
  const withGap = suitcaseModel.validateTripChronology([
    { destinationName: 'Paris', arrivalDate: '2026-12-10', departureDate: '2026-12-12' },
    { destinationName: 'Milan', arrivalDate: '2026-12-15', departureDate: '2026-12-17' },
  ]);
  assert.equal(withGap.valid, true);
  assert.equal(withGap.warnings.length, 1);
  assert.ok(withGap.warnings[0].includes('2 unassigned travel days'));
});

test('3. getTripDateSpan computes inclusive totalDays, unique destinationDays, and gapDays accurately', () => {
  // With gap days: Dec 10–12 (3 days) + Dec 15–17 (3 days) => Dec 10–17 = 8 total, 6 destination, 2 gap
  const gapTrip = {
    destinations: [
      { destinationId: 'd1', destinationName: 'Paris', arrivalDate: '2026-12-10', departureDate: '2026-12-12' },
      { destinationId: 'd2', destinationName: 'Milan', arrivalDate: '2026-12-15', departureDate: '2026-12-17' },
    ],
  };
  assert.deepEqual(suitcaseModel.getTripDateSpan(gapTrip), {
    startDate: '2026-12-10',
    endDate: '2026-12-17',
    totalDays: 8,
    destinationDays: 6,
    gapDays: 2,
  });

  // Same-day transit: Dec 10–12 + Dec 12–14 => Dec 10–14 = 5 total, 5 unique destination days, 0 gap
  const transitTrip = {
    destinations: [
      { destinationId: 'd1', destinationName: 'Paris', arrivalDate: '2026-12-10', departureDate: '2026-12-12' },
      { destinationId: 'd2', destinationName: 'Lyon', arrivalDate: '2026-12-12', departureDate: '2026-12-14' },
    ],
  };
  assert.deepEqual(suitcaseModel.getTripDateSpan(transitTrip), {
    startDate: '2026-12-10',
    endDate: '2026-12-14',
    totalDays: 5,
    destinationDays: 5,
    gapDays: 0,
  });

  // Empty trip
  assert.deepEqual(suitcaseModel.getTripDateSpan({ destinations: [] }), {
    startDate: null,
    endDate: null,
    totalDays: 0,
    destinationDays: 0,
    gapDays: 0,
  });
});

test('4. Trip CRUD: create, update, delete, and derived default titles', () => {
  let state = suitcaseModel.createEmptySuitcaseState('2026-12-08T10:00:00.000Z');
  assert.equal(state.schemaVersion, 1);
  assert.deepEqual(state.trips, []);

  // Create multi-destination trip with derived title
  const created = suitcaseModel.createTrip(
    state,
    {
      tripType: 'city_break',
      notes: 'Carry-on only',
      destinations: [
        { destinationName: 'Paris, France', latitude: 48.8566, longitude: 2.3522, arrivalDate: '2026-12-10', departureDate: '2026-12-12' },
        { destinationName: 'Milan, Italy', latitude: 45.4642, longitude: 9.19, arrivalDate: '2026-12-13', departureDate: '2026-12-15' },
      ],
    },
    '2026-12-08T10:05:00.000Z'
  );
  assert.equal(created.validation.valid, true);
  assert.equal(created.trip.title, 'Paris & Milan');
  assert.equal(created.trip.destinations.length, 2);
  state = created.state;

  // Update trip metadata without disturbing destinations or items
  const updated = suitcaseModel.updateTrip(
    state,
    created.trip.id,
    { title: 'Winter Europe Loop', tripType: 'business', notes: 'Meetings in Milan' },
    '2026-12-08T10:10:00.000Z'
  );
  assert.equal(updated.validation.valid, true);
  assert.equal(updated.trip.title, 'Winter Europe Loop');
  assert.equal(updated.trip.tripType, 'business');
  assert.equal(updated.trip.notes, 'Meetings in Milan');
  assert.equal(updated.trip.destinations.length, 2);
  state = updated.state;

  // Reject creating trip with overlapping destinations
  const invalidCreate = suitcaseModel.createTrip(state, {
    title: 'Invalid Overlap',
    destinations: [
      { destinationName: 'Rome', arrivalDate: '2026-12-10', departureDate: '2026-12-14' },
      { destinationName: 'Venice', arrivalDate: '2026-12-12', departureDate: '2026-12-15' },
    ],
  });
  assert.equal(invalidCreate.validation.valid, false);
  assert.equal(invalidCreate.trip, null);
  assert.equal(invalidCreate.state.trips.length, 1);

  // Delete trip
  const deleted = suitcaseModel.deleteTrip(state, created.trip.id);
  assert.equal(deleted.deleted, true);
  assert.equal(deleted.state.trips.length, 0);
});

test('5. Destination CRUD: add, edit (resets stale weatherSnapshot), reorder, and chronology guard', () => {
  let state = suitcaseModel.createEmptySuitcaseState('2026-12-08T10:00:00.000Z');
  const created = suitcaseModel.createTrip(state, {
    title: 'Europe',
    destinations: [
      {
        destinationId: 'dest-paris',
        destinationName: 'Paris',
        latitude: 48.8566,
        longitude: 2.3522,
        arrivalDate: '2026-12-10',
        departureDate: '2026-12-12',
        weatherSnapshot: SAMPLE_WEATHER,
      },
    ],
  });
  state = created.state;
  const tripId = created.trip.id;

  // Add second stop
  const added = suitcaseModel.addDestination(state, tripId, {
    destinationId: 'dest-nice',
    destinationName: 'Nice',
    latitude: 43.7102,
    longitude: 7.262,
    arrivalDate: '2026-12-12',
    departureDate: '2026-12-14',
  });
  assert.equal(added.validation.valid, true);
  state = added.state;
  assert.equal(state.trips[0].destinations.length, 2);

  // Editing dates resets stale weatherSnapshot to null
  const editedDates = suitcaseModel.updateDestination(state, tripId, 'dest-paris', {
    arrivalDate: '2026-12-09',
    departureDate: '2026-12-11',
  });
  assert.equal(editedDates.validation.valid, true);
  assert.equal(editedDates.destination.weatherSnapshot, null);
  state = editedDates.state;

  // Attaching fresh weather snapshot succeeds
  const withWeather = suitcaseModel.updateDestination(state, tripId, 'dest-paris', {
    weatherSnapshot: SAMPLE_WEATHER,
  });
  assert.equal(withWeather.destination.weatherSnapshot.status, 'forecast');
  state = withWeather.state;

  // Editing city name also resets stale weatherSnapshot
  const editedCity = suitcaseModel.updateDestination(state, tripId, 'dest-paris', {
    destinationName: 'Lyon',
  });
  assert.equal(editedCity.validation.valid, true);
  assert.equal(editedCity.destination.weatherSnapshot, null);
  state = editedCity.state;

  // Reordering stops into backwards chronology is rejected
  const badReorder = suitcaseModel.reorderDestinations(state, tripId, 0, 1);
  assert.equal(badReorder.validation.valid, false);
  assert.equal(badReorder.state.trips[0].destinations[0].destinationId, 'dest-paris');

  // Reordering same-date stops (day-trip pair on identical date) succeeds
  const sameDayTrip = suitcaseModel.createTrip(state, {
    title: 'Day Stops',
    destinations: [
      { destinationId: 's1', destinationName: 'Stop A', arrivalDate: '2026-12-20', departureDate: '2026-12-20' },
      { destinationId: 's2', destinationName: 'Stop B', arrivalDate: '2026-12-20', departureDate: '2026-12-20' },
    ],
  });
  const goodReorder = suitcaseModel.reorderDestinations(
    sameDayTrip.state,
    sameDayTrip.trip.id,
    0,
    1
  );
  assert.equal(goodReorder.validation.valid, true);
  assert.deepEqual(
    goodReorder.state.trips[0].destinations.map((d) => d.destinationId),
    ['s2', 's1']
  );
});

test('6. Safe destination removal strips destinationId from attribution without deleting any packing items', () => {
  let state = suitcaseModel.createEmptySuitcaseState();
  const created = suitcaseModel.createTrip(state, {
    title: 'Two Stops',
    destinations: [
      { destinationId: 'd-paris', destinationName: 'Paris', arrivalDate: '2026-12-10', departureDate: '2026-12-12' },
      { destinationId: 'd-milan', destinationName: 'Milan', arrivalDate: '2026-12-12', departureDate: '2026-12-14' },
    ],
  });
  state = created.state;
  const tripId = created.trip.id;

  state = suitcaseModel.addWardrobeItemToTrip(state, tripId, { id: 'g-coat', category: 'outerwear' }, {
    addedBy: 'rule_based',
    isPacked: true,
    recommendedForDestinationIds: ['d-paris', 'd-milan'],
  }).state;
  state = suitcaseModel.addWardrobeItemToTrip(state, tripId, { id: 'g-scarf', category: 'accessories' }, {
    addedBy: 'rule_based',
    isPacked: false,
    recommendedForDestinationIds: ['d-paris'],
  }).state;
  state = suitcaseModel.addCustomItemToTrip(state, tripId, { label: 'Passport', isPacked: true }).state;

  const removed = suitcaseModel.removeDestination(state, tripId, 'd-paris');
  assert.equal(removed.removed, true);

  const trip = removed.state.trips[0];
  assert.deepEqual(
    trip.destinations.map((d) => d.destinationId),
    ['d-milan']
  );
  // All 3 packing items are preserved!
  assert.equal(trip.items.length, 3);
  const coat = trip.items.find((i) => i.garmentId === 'g-coat');
  const scarf = trip.items.find((i) => i.garmentId === 'g-scarf');
  const passport = trip.items.find((i) => i.source === 'custom');

  assert.deepEqual(coat.recommendedForDestinationIds, ['d-milan']);
  assert.equal(coat.isPacked, true);
  assert.deepEqual(scarf.recommendedForDestinationIds, []);
  assert.equal(passport.customLabel, 'Passport');
  assert.equal(passport.isPacked, true);
});

test('7. Shared packing list prevents duplicate garmentIds, handles custom essentials, packed toggle, and deleted wardrobe items', () => {
  let state = suitcaseModel.createEmptySuitcaseState();
  const created = suitcaseModel.createTrip(state, {
    title: 'Weekend',
    destinations: [
      { destinationId: 'd1', destinationName: 'Rome', arrivalDate: '2026-12-10', departureDate: '2026-12-12' },
    ],
  });
  state = created.state;
  const tripId = created.trip.id;

  const first = suitcaseModel.addWardrobeItemToTrip(state, tripId, { id: 'g-1', category: 'tops' });
  assert.equal(first.added, true);
  assert.equal(first.duplicate, false);
  state = first.state;

  // Adding same garmentId again is prevented
  const second = suitcaseModel.addWardrobeItemToTrip(state, tripId, { id: 'g-1', category: 'tops' }, {
    recommendedForDestinationIds: ['d1'],
  });
  assert.equal(second.added, false);
  assert.equal(second.duplicate, true);
  assert.equal(second.state.trips[0].items.length, 1);
  assert.deepEqual(second.item.recommendedForDestinationIds, ['d1']);
  state = second.state;

  // Custom essential + case-insensitive duplicate prevention
  const custom1 = suitcaseModel.addCustomItemToTrip(state, tripId, { label: 'EU Power Adapter' });
  assert.equal(custom1.added, true);
  state = custom1.state;

  const customDup = suitcaseModel.addCustomItemToTrip(state, tripId, { label: 'eu power adapter' });
  assert.equal(customDup.added, false);
  assert.equal(customDup.duplicate, true);

  // Toggle packed & progress
  const toggled = suitcaseModel.togglePackingItemPacked(state, tripId, first.item.entryId);
  assert.equal(toggled.item.isPacked, true);
  state = toggled.state;
  assert.deepEqual(suitcaseModel.getTripPackingProgress(state.trips[0]), {
    packedCount: 1,
    totalCount: 2,
    percent: 50,
  });

  // Deleted-wardrobe-item resilience
  const resolved = suitcaseModel.resolveTripPackingItems(state.trips[0], []);
  const missingWardrobe = resolved.find((r) => r.garmentId === 'g-1');
  const customResolved = resolved.find((r) => r.source === 'custom');
  assert.equal(missingWardrobe.isMissingWardrobeItem, true);
  assert.equal(missingWardrobe.wardrobeItem, null);
  assert.equal(missingWardrobe.displayName, 'Unavailable Wardrobe Item');
  assert.equal(customResolved.isMissingWardrobeItem, false);
  assert.equal(customResolved.displayName, 'EU Power Adapter');

  // Remove item
  const removed = suitcaseModel.removePackingItem(state, tripId, custom1.item.entryId);
  assert.equal(removed.removed, true);
  assert.equal(removed.state.trips[0].items.length, 1);
});

test('8. mergeSuggestedPackingItems follows exact preservation, attribution update, and cleanup semantics', () => {
  let state = suitcaseModel.createEmptySuitcaseState();
  const created = suitcaseModel.createTrip(state, {
    title: 'Regen Test',
    destinations: [
      { destinationId: 'd1', destinationName: 'Paris', arrivalDate: '2026-12-10', departureDate: '2026-12-12' },
      { destinationId: 'd2', destinationName: 'Nice', arrivalDate: '2026-12-13', departureDate: '2026-12-15' },
    ],
  });
  state = created.state;
  const tripId = created.trip.id;

  // Seed 5 distinct existing items:
  // A) Custom essential (packed)
  const customRes = suitcaseModel.addCustomItemToTrip(state, tripId, { label: 'Passport', isPacked: true });
  state = customRes.state;
  // B) Manual wardrobe item (unpacked) — NOT in new suggestions
  const manualRes = suitcaseModel.addWardrobeItemToTrip(state, tripId, { id: 'g-manual', category: 'bags' }, {
    addedBy: 'manual',
    isPacked: false,
  });
  state = manualRes.state;
  // C) Auto-suggested item STILL in new suggestions (packed)
  const keptPackedRes = suitcaseModel.addWardrobeItemToTrip(state, tripId, { id: 'g-keep-packed', category: 'tops' }, {
    addedBy: 'rule_based',
    isPacked: true,
    recommendedForDestinationIds: ['d1'],
    reason: 'Old reason',
  });
  state = keptPackedRes.state;
  // D) Auto-suggested item NO LONGER in new suggestions, BUT packed
  const obsoletePackedRes = suitcaseModel.addWardrobeItemToTrip(state, tripId, { id: 'g-obsolete-packed', category: 'outerwear' }, {
    addedBy: 'rule_based',
    isPacked: true,
    recommendedForDestinationIds: ['d1'],
    reason: 'Old coat reason',
  });
  state = obsoletePackedRes.state;
  // E) Auto-suggested item NO LONGER in new suggestions AND unpacked -> MUST be removed
  const obsoleteUnpackedRes = suitcaseModel.addWardrobeItemToTrip(state, tripId, { id: 'g-obsolete-unpacked', category: 'shoes' }, {
    addedBy: 'rule_based',
    isPacked: false,
    recommendedForDestinationIds: ['d1'],
    reason: 'Old shoe reason',
  });
  state = obsoleteUnpackedRes.state;

  // Regenerate with new suggestions (including duplicate garmentId in input to test dedupe)
  const merged = suitcaseModel.mergeSuggestedPackingItems(state, tripId, [
    {
      garmentId: 'g-keep-packed',
      category: 'tops',
      recommendedForDestinationIds: ['d1', 'd2'],
      reason: 'Updated multi-stop reason',
    },
    {
      garmentId: 'g-new',
      category: 'bottoms',
      recommendedForDestinationIds: ['d2'],
      reason: 'New pick for Nice',
    },
    {
      garmentId: 'g-new',
      category: 'bottoms',
      recommendedForDestinationIds: ['d1'],
      reason: 'Duplicate input should merge cleanly',
    },
  ]);

  const items = merged.state.trips[0].items;
  assert.equal(merged.summary.removedCount, 1);
  assert.equal(merged.summary.preservedPackedCount, 1);
  assert.equal(merged.summary.updatedCount, 1);
  assert.equal(merged.summary.addedCount, 1);

  // Check every retained item's entryId and isPacked
  const customAfter = items.find((i) => i.source === 'custom');
  assert.equal(customAfter.entryId, customRes.item.entryId);
  assert.equal(customAfter.isPacked, true);

  const manualAfter = items.find((i) => i.garmentId === 'g-manual');
  assert.equal(manualAfter.entryId, manualRes.item.entryId);
  assert.equal(manualAfter.addedBy, 'manual');
  assert.equal(manualAfter.isPacked, false);

  const keptPackedAfter = items.find((i) => i.garmentId === 'g-keep-packed');
  assert.equal(keptPackedAfter.entryId, keptPackedRes.item.entryId);
  assert.equal(keptPackedAfter.isPacked, true); // Never reset!
  assert.deepEqual(keptPackedAfter.recommendedForDestinationIds, ['d1', 'd2']);
  assert.equal(keptPackedAfter.reason, 'Updated multi-stop reason');

  const obsoletePackedAfter = items.find((i) => i.garmentId === 'g-obsolete-packed');
  assert.equal(obsoletePackedAfter.entryId, obsoletePackedRes.item.entryId);
  assert.equal(obsoletePackedAfter.isPacked, true);
  assert.ok(obsoletePackedAfter.reason.includes('already packed'));

  // Obsolete unpacked item removed
  assert.equal(
    items.find((i) => i.garmentId === 'g-obsolete-unpacked'),
    undefined
  );

  // Net-new item added once with merged destinationIds
  const newItems = items.filter((i) => i.garmentId === 'g-new');
  assert.equal(newItems.length, 1);
  assert.equal(newItems[0].isPacked, false);
  assert.equal(newItems[0].addedBy, 'rule_based');
  assert.deepEqual(newItems[0].recommendedForDestinationIds, ['d2', 'd1']);

  // No duplicate garmentIds overall
  const wardrobeGarmentIds = items
    .filter((i) => i.source === 'wardrobe')
    .map((i) => i.garmentId);
  assert.equal(new Set(wardrobeGarmentIds).size, wardrobeGarmentIds.length);
});

test('9. localStorage SUITCASE_TRIPS save/load/sanitize is isolated and preserves existing keys', async () => {
  assert.equal(storage.STORAGE_KEYS.SUITCASE_TRIPS, '@stylestudio/suitcaseTrips');
  assert.equal(storage.STORAGE_KEYS.OUTFIT_PLANNER, '@stylestudio/outfitPlanner');

  const mem = createMemoryStorage({
    [storage.STORAGE_KEYS.OUTFIT_PLANNER]: JSON.stringify({ schemaVersion: 2, entriesByDate: {} }),
  });

  let state = suitcaseModel.createEmptySuitcaseState('2026-12-08T10:00:00.000Z');
  const created = suitcaseModel.createTrip(state, {
    title: 'Tokyo & Kyoto',
    destinations: [
      { destinationId: 'd-tyo', destinationName: 'Tokyo', latitude: 35.6762, longitude: 139.6503, arrivalDate: '2026-12-10', departureDate: '2026-12-13' },
      { destinationId: 'd-kyo', destinationName: 'Kyoto', latitude: 35.0116, longitude: 135.7681, arrivalDate: '2026-12-13', departureDate: '2026-12-16' },
    ],
  });
  state = created.state;
  state = suitcaseModel.addWardrobeItemToTrip(state, created.trip.id, { id: 'g-1', category: 'tops' }, {
    recommendedForDestinationIds: ['d-tyo', 'd-kyo'],
  }).state;

  const savedOk = await storage.saveSuitcaseTrips(state, mem);
  assert.equal(savedOk, true);

  const loaded = await storage.loadSuitcaseTrips(mem);
  assert.equal(loaded.schemaVersion, 1);
  assert.equal(loaded.trips.length, 1);
  assert.equal(loaded.trips[0].title, 'Tokyo & Kyoto');
  assert.equal(loaded.trips[0].destinations.length, 2);
  assert.equal(loaded.trips[0].items.length, 1);

  // Outfit planner key remained completely untouched
  assert.ok(mem._map.has(storage.STORAGE_KEYS.OUTFIT_PLANNER));

  // Corrupt storage payload returns null safely
  const corruptMem = createMemoryStorage({
    [storage.STORAGE_KEYS.SUITCASE_TRIPS]: '{not-valid-json',
  });
  assert.equal(await storage.loadSuitcaseTrips(corruptMem), null);

  // Normalization deduplicates duplicate garmentIds and strips invalid URI tokens
  const sanitized = storage.sanitizeSuitcaseTrips({
    schemaVersion: 1,
    trips: [
      {
        id: 'trip-1',
        title: 'Sanitize Test',
        destinations: [
          { destinationId: 'd1', destinationName: 'Paris', arrivalDate: '2026-12-10', departureDate: '2026-12-12' },
        ],
        items: [
          { entryId: 'p1', source: 'wardrobe', garmentId: 'g-1', category: 'tops', isPacked: true, addedBy: 'manual', recommendedForDestinationIds: ['d1', 'orphan-dest'] },
          { entryId: 'p2', source: 'wardrobe', garmentId: 'g-1', category: 'tops', isPacked: false, addedBy: 'rule_based', recommendedForDestinationIds: ['d1'] },
          { entryId: 'p3', source: 'wardrobe', garmentId: 'data:image/png;base64,abc', category: 'tops' },
        ],
      },
    ],
  });
  assert.equal(sanitized.trips[0].items.length, 1);
  assert.deepEqual(sanitized.trips[0].items[0].recommendedForDestinationIds, ['d1']);
});

test('10. resolveTripPackingItems and resolveTravelLookGarments resolve canonical title, garmentType, subcategory, and legacy fallbacks cleanly', () => {
  const wardrobe = [
    { id: 'g-title', title: 'Espresso Wool Coat', garmentType: 'Wool Coat', subcategory: 'Overcoat', category: 'outerwear' },
    { id: 'g-type', title: '', garmentType: 'Ankle Boots', subcategory: null, category: 'shoes' },
    { id: 'g-subcat', title: '', garmentType: '', subcategory: 'Cashmere Knit', category: 'tops' },
    { id: 'g-legacy-name', name: 'Legacy Silk Scarf', subCategory: 'Silk Scarf', category: 'accessories' },
    { id: 'g-legacy-sub', subCategory: 'Legacy Trench', category: 'outerwear' },
    { id: 'g-empty', category: 'tops' },
  ];

  const trip = {
    id: 'trip-display-names',
    destinations: [
      { destinationId: 'd1', destinationName: 'Rome', arrivalDate: '2026-06-10', departureDate: '2026-06-12' },
    ],
    items: [
      { entryId: 'e1', source: 'wardrobe', garmentId: 'g-title', category: 'outerwear', isPacked: false },
      { entryId: 'e2', source: 'wardrobe', garmentId: 'g-type', category: 'shoes', isPacked: false },
      { entryId: 'e3', source: 'wardrobe', garmentId: 'g-subcat', category: 'tops', isPacked: false },
      { entryId: 'e4', source: 'wardrobe', garmentId: 'g-legacy-name', category: 'accessories', isPacked: false },
      { entryId: 'e5', source: 'wardrobe', garmentId: 'g-legacy-sub', category: 'outerwear', isPacked: false },
      { entryId: 'e6', source: 'wardrobe', garmentId: 'g-empty', category: 'tops', isPacked: false },
    ],
  };

  const resolvedPacking = suitcaseModel.resolveTripPackingItems(trip, wardrobe);
  assert.deepEqual(
    resolvedPacking.map((entry) => entry.displayName),
    [
      'Espresso Wool Coat',
      'Ankle Boots',
      'Cashmere Knit',
      'Legacy Silk Scarf',
      'Legacy Trench',
      'Wardrobe Item',
    ]
  );

  // Also verify resolveTravelLookGarments for both in_suitcase and not_in_suitcase items
  const partialTrip = {
    ...trip,
    items: trip.items.slice(0, 3),
  };
  const look = {
    lookId: 'look-1',
    destinationId: 'd1',
    garmentIds: ['g-title', 'g-subcat', 'g-legacy-sub', 'g-empty'],
  };
  const resolvedLook = suitcaseModel.resolveTravelLookGarments(look, partialTrip, wardrobe);
  assert.deepEqual(
    resolvedLook.items.map((item) => ({ status: item.status, displayName: item.displayName })),
    [
      { status: 'in_suitcase', displayName: 'Espresso Wool Coat' },
      { status: 'in_suitcase', displayName: 'Cashmere Knit' },
      { status: 'not_in_suitcase', displayName: 'Legacy Trench' },
      { status: 'not_in_suitcase', displayName: 'Wardrobe Item' },
    ]
  );
});
