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

const sync = await import('../travelLookPlannerSync.js');
const plannerModel = await import('../outfitPlannerModel.js');
const suitcaseModel = await import('../suitcaseModel.js');

const WARDROBE = [
  { id: 'g-top-1', title: 'Camel Knit', category: 'tops' },
  { id: 'g-bot-1', title: 'Wool Trousers', category: 'bottoms' },
  { id: 'g-dress-1', title: 'Black Midi Dress', category: 'dresses' },
];

const DEST = {
  destinationId: 'd-ank',
  destinationName: 'Ankara, Turkey',
  arrivalDate: '2026-12-14',
  departureDate: '2026-12-16',
};

const TRIP = {
  id: 'trip-ank',
  destinations: [DEST],
  travelLooks: [],
};

test('1. getDestinationDateKeys returns inclusive trip dates', () => {
  assert.deepEqual(sync.getDestinationDateKeys(DEST), [
    '2026-12-14',
    '2026-12-15',
    '2026-12-16',
  ]);
});

test('2. Multiple Travel Looks (Daytime & Evening) sync to same date without duplicating outfits or overwriting existing entries', () => {
  let planner = plannerModel.createEmptyOutfitPlanner('2026-12-12T10:00:00.000Z');
  const existing = plannerModel.addOutfitToDate(planner, {
    dateKey: '2026-12-14',
    outfitId: 'saved-outfit-1',
    planTitle: 'Existing Morning Plan',
    occasion: 'Casual',
    note: 'Keep this note intact',
  });
  planner = existing.planner;

  const dayLook = {
    lookId: 'tlook-day',
    destinationId: 'd-ank',
    assignedDate: '2026-12-14',
    name: 'Ankara Day Look',
    garmentIds: ['g-top-1', 'g-bot-1'],
    occasion: 'Daytime',
    note: 'Sightseeing',
  };
  const eveLook = {
    lookId: 'tlook-eve',
    destinationId: 'd-ank',
    assignedDate: '2026-12-14',
    name: 'Ankara Dinner Look',
    garmentIds: ['g-dress-1'],
    occasion: 'Evening',
    note: 'Restaurant reservation',
  };

  const r1 = sync.syncCreatedTravelLookToPlanner(planner, TRIP, dayLook);
  assert.equal(r1.ok, true);
  assert.equal(r1.status, 'added');
  planner = r1.planner;

  // Duplicate sync call for same look is suppressed
  const dup = sync.syncCreatedTravelLookToPlanner(planner, TRIP, dayLook);
  assert.equal(dup.ok, true);
  assert.equal(dup.status, 'already_linked');
  assert.equal(plannerModel.getPlannedEntriesForDate(dup.planner, '2026-12-14').length, 2);

  const r2 = sync.syncCreatedTravelLookToPlanner(planner, TRIP, eveLook);
  assert.equal(r2.ok, true);
  planner = r2.planner;

  const entries = plannerModel.getPlannedEntriesForDate(planner, '2026-12-14');
  assert.equal(entries.length, 3);
  assert.equal(entries[0].planTitle, 'Existing Morning Plan');
  assert.equal(entries[0].note, 'Keep this note intact');

  // Resolve directly from suitcaseTrips without needing savedOutfits duplicates
  const tripWithLooks = { ...TRIP, travelLooks: [dayLook, eveLook] };
  const resolved = plannerModel.resolvePlannedDay(
    planner,
    '2026-12-14',
    [{ id: 'saved-outfit-1', name: 'Existing Outfit', garmentIds: ['g-top-1'] }],
    WARDROBE,
    [tripWithLooks]
  );
  assert.equal(resolved.count, 3);
  const resolvedDay = resolved.items.find((i) => i.entry.travelLookId === 'tlook-day');
  const resolvedEve = resolved.items.find((i) => i.entry.travelLookId === 'tlook-eve');
  assert.equal(resolvedDay.isTravelLook, true);
  assert.equal(resolvedDay.entry.occasion, 'Daytime');
  assert.equal(resolvedDay.status, 'planned');
  assert.equal(resolvedEve.isTravelLook, true);
  assert.equal(resolvedEve.entry.occasion, 'Evening');
  assert.equal(resolvedEve.status, 'planned');
});

test('3. Daily Planner capacity limit keeps existing entries untouched and returns clear conflict', () => {
  let planner = plannerModel.createEmptyOutfitPlanner('2026-12-12T10:00:00.000Z');
  for (let i = 1; i <= plannerModel.MAX_ENTRIES_PER_DATE; i += 1) {
    planner = plannerModel.addOutfitToDate(planner, {
      dateKey: '2026-12-15',
      outfitId: `saved-${i}`,
      planTitle: `Look ${i}`,
    }).planner;
  }

  const extraLook = {
    lookId: 'tlook-overflow',
    destinationId: 'd-ank',
    assignedDate: '2026-12-15',
    name: 'Extra Look',
    garmentIds: ['g-top-1'],
    occasion: 'Dinner',
  };
  const res = sync.syncCreatedTravelLookToPlanner(planner, TRIP, extraLook);
  assert.equal(res.ok, false);
  assert.equal(res.status, 'daily_limit_reached');
  assert.match(res.message, /maximum/i);
  assert.equal(plannerModel.getPlannedEntriesForDate(res.planner, '2026-12-15').length, plannerModel.MAX_ENTRIES_PER_DATE);
});

test('4. Editing updates only the linked entry and deleting a Travel Look preserves Planner metadata safely', () => {
  let planner = plannerModel.createEmptyOutfitPlanner('2026-12-12T10:00:00.000Z');
  const look = {
    lookId: 'tlook-edit',
    destinationId: 'd-ank',
    assignedDate: '2026-12-14',
    name: 'Original Name',
    garmentIds: ['g-top-1'],
    occasion: 'Daytime',
    note: 'Museum',
  };
  planner = sync.syncCreatedTravelLookToPlanner(planner, TRIP, look).planner;

  // Edit title, occasion, and move to 2026-12-15
  const updatedLook = {
    ...look,
    name: 'Business Meeting Look',
    occasion: 'Business',
    assignedDate: '2026-12-15',
  };
  const editRes = sync.syncUpdatedTravelLookToPlanner(planner, TRIP, updatedLook);
  assert.equal(editRes.ok, true);
  assert.equal(editRes.status, 'moved');
  planner = editRes.planner;
  assert.equal(plannerModel.getPlannedEntriesForDate(planner, '2026-12-14').length, 0);
  const moved = plannerModel.getPlannedEntriesForDate(planner, '2026-12-15')[0];
  assert.equal(moved.planTitle, ''); // Leaves planTitle empty so live Travel Look name drives display
  assert.equal(moved.note, 'Museum'); // User-authored note preserved
  assert.equal(moved.occasion, 'Business');

  // Simulate deleted Travel Look: Planner entry & metadata stay intact, flagged safely
  const resolvedAfterDelete = plannerModel.resolvePlannedDay(
    planner,
    '2026-12-15',
    [],
    WARDROBE,
    [{ ...TRIP, travelLooks: [] }]
  );
  assert.equal(resolvedAfterDelete.count, 1);
  assert.equal(resolvedAfterDelete.items[0].isTravelLook, true);
  assert.equal(resolvedAfterDelete.items[0].isOutfitMissing, true);
  assert.equal(resolvedAfterDelete.items[0].entry.note, 'Museum');

  // Suitcase model preserves assignedDate on create & update
  const st = suitcaseModel.createTrip(suitcaseModel.createEmptySuitcaseState(), {
    title: 'Ankara',
    destinations: [DEST],
  }).state;
  const tripId = st.trips[0].id;
  const created = suitcaseModel.createTravelLook(st, tripId, {
    destinationId: 'd-ank',
    assignedDate: '2026-12-14',
    name: 'Test Look',
    garmentIds: ['g-top-1'],
    occasion: 'Casual',
  });
  assert.equal(created.look.assignedDate, '2026-12-14');
  const updated = suitcaseModel.updateTravelLook(created.state, tripId, created.look.lookId, {
    assignedDate: '2026-12-16',
  });
  assert.equal(updated.look.assignedDate, '2026-12-16');
});

test('5. Two same-date Travel Looks preserve distinct Daytime and Evening occasion values across sync and resolution', () => {
  const st0 = suitcaseModel.createTrip(suitcaseModel.createEmptySuitcaseState(), {
    title: 'Ankara',
    tripType: 'city_break',
    destinations: [DEST],
  }).state;
  const tripId = st0.trips[0].id;

  const c1 = suitcaseModel.createTravelLook(st0, tripId, {
    destinationId: 'd-ank',
    assignedDate: '2026-12-14',
    name: 'Ankara Look 1',
    garmentIds: ['g-top-1', 'g-bot-1'],
    occasion: 'Daytime',
  });
  const c2 = suitcaseModel.createTravelLook(c1.state, tripId, {
    destinationId: 'd-ank',
    assignedDate: '2026-12-14',
    name: 'Ankara Look 2',
    garmentIds: ['g-dress-1'],
    occasion: 'Evening',
  });
  const trip = c2.state.trips[0];

  let planner = plannerModel.createEmptyOutfitPlanner('2026-12-12T10:00:00.000Z');
  planner = sync.syncCreatedTravelLookToPlanner(planner, trip, c1.look).planner;
  planner = sync.syncCreatedTravelLookToPlanner(planner, trip, c2.look).planner;

  const resolved = plannerModel.resolvePlannedDay(planner, '2026-12-14', [], WARDROBE, [trip]);
  assert.equal(resolved.count, 2);

  const first = resolved.items.find((i) => i.entry.travelLookId === c1.look.lookId);
  const second = resolved.items.find((i) => i.entry.travelLookId === c2.look.lookId);

  assert.equal(first.outfit.occasion, 'Daytime');
  assert.equal(first.entry.occasion, 'Daytime');
  assert.equal(first.outfit.name, 'Ankara Look 1');

  assert.equal(second.outfit.occasion, 'Evening');
  assert.equal(second.entry.occasion, 'Evening');
  assert.equal(second.outfit.name, 'Ankara Look 2');
});

test('6. Separate occasion (Business/Local) and timeOfDay (Daytime/Evening) persist independently, and legacy looks stay null', () => {
  const st0 = suitcaseModel.createTrip(suitcaseModel.createEmptySuitcaseState(), {
    title: 'Ankara',
    tripType: 'business',
    destinations: [DEST],
  }).state;
  const tripId = st0.trips[0].id;

  const dayBiz = suitcaseModel.createTravelLook(st0, tripId, {
    destinationId: 'd-ank',
    assignedDate: '2026-12-14',
    name: 'Ankara Look 1',
    garmentIds: ['g-top-1', 'g-bot-1'],
    occasion: 'Business',
    timeOfDay: 'Daytime',
  });
  const eveDinner = suitcaseModel.createTravelLook(dayBiz.state, tripId, {
    destinationId: 'd-ank',
    assignedDate: '2026-12-14',
    name: 'Ankara Look 2',
    garmentIds: ['g-dress-1'],
    occasion: 'Dinner',
    timeOfDay: 'Evening',
  });
  const legacyNoTime = suitcaseModel.createTravelLook(eveDinner.state, tripId, {
    destinationId: 'd-ank',
    assignedDate: '2026-12-14',
    name: 'Legacy Look',
    garmentIds: ['g-top-1'],
    occasion: 'Local',
  });

  assert.equal(dayBiz.look.occasion, 'Business');
  assert.equal(dayBiz.look.timeOfDay, 'Daytime');
  assert.equal(eveDinner.look.occasion, 'Dinner');
  assert.equal(eveDinner.look.timeOfDay, 'Evening');
  // Never auto-assigns Daytime/Evening to legacy records
  assert.equal(legacyNoTime.look.timeOfDay, null);
  assert.equal(legacyNoTime.look.occasion, 'Local');

  const trip = legacyNoTime.state.trips[0];
  let planner = plannerModel.createEmptyOutfitPlanner('2026-12-12T10:00:00.000Z');
  planner = sync.syncCreatedTravelLookToPlanner(planner, trip, dayBiz.look).planner;
  planner = sync.syncCreatedTravelLookToPlanner(planner, trip, eveDinner.look).planner;
  planner = sync.syncCreatedTravelLookToPlanner(planner, trip, legacyNoTime.look).planner;

  const resolved = plannerModel.resolvePlannedDay(planner, '2026-12-14', [], WARDROBE, [trip]);
  const r1 = resolved.items.find((i) => i.entry.travelLookId === dayBiz.look.lookId);
  const r2 = resolved.items.find((i) => i.entry.travelLookId === eveDinner.look.lookId);
  const r3 = resolved.items.find((i) => i.entry.travelLookId === legacyNoTime.look.lookId);

  assert.equal(r1.outfit.timeOfDay, 'Daytime');
  assert.equal(r1.outfit.occasion, 'Business');
  assert.equal(r2.outfit.timeOfDay, 'Evening');
  assert.equal(r2.outfit.occasion, 'Dinner');
  assert.equal(r3.outfit.timeOfDay, null);
  assert.equal(r3.outfit.occasion, 'Local');
});

test('7. Renaming a linked Travel Look without Time of Day updates Weekly Schedule title while preserving custom Planner titles', () => {
  const st0 = suitcaseModel.createTrip(suitcaseModel.createEmptySuitcaseState(), {
    title: 'Ankara',
    tripType: 'city_break',
    destinations: [DEST],
  }).state;
  const tripId = st0.trips[0].id;

  // Case A: Newly linked Travel Look (planTitle stays empty -> always resolves live look.name)
  const createdNew = suitcaseModel.createTravelLook(st0, tripId, {
    destinationId: 'd-ank',
    assignedDate: '2026-12-14',
    name: 'Ankara Look 4',
    garmentIds: ['g-top-1', 'g-bot-1'],
    occasion: 'Casual',
    timeOfDay: null,
  });
  let planner = plannerModel.createEmptyOutfitPlanner('2026-12-12T10:00:00.000Z');
  planner = sync.syncCreatedTravelLookToPlanner(planner, createdNew.state.trips[0], createdNew.look).planner;

  const renamed = suitcaseModel.updateTravelLook(createdNew.state, tripId, createdNew.look.lookId, {
    name: 'Look 4',
  });
  planner = sync.syncUpdatedTravelLookToPlanner(
    planner,
    renamed.state.trips[0],
    renamed.look,
    '2026-12-12T10:05:00.000Z',
    createdNew.look
  ).planner;

  const resolvedNew = plannerModel.resolvePlannedDay(
    planner,
    '2026-12-14',
    [],
    WARDROBE,
    [renamed.state.trips[0]]
  );
  assert.equal(resolvedNew.items[0].outfit.name, 'Look 4');
  assert.equal(resolvedNew.items[0].entry.planTitle, '');
  assert.equal(resolvedNew.items[0].outfit.timeOfDay, null);

  // Case B: Legacy linked entry whose planTitle mirrored the old name "Ankara Look 4"
  let legacyPlanner = plannerModel.addOutfitToDate(
    plannerModel.createEmptyOutfitPlanner('2026-12-12T10:00:00.000Z'),
    {
      dateKey: '2026-12-14',
      outfitId: sync.buildTravelLookOutfitRef(createdNew.look.lookId),
      planTitle: 'Ankara Look 4',
      occasion: 'Casual',
      note: 'User note',
      travelTripId: tripId,
      travelLookId: createdNew.look.lookId,
    }
  ).planner;
  legacyPlanner = sync.syncUpdatedTravelLookToPlanner(
    legacyPlanner,
    renamed.state.trips[0],
    renamed.look,
    '2026-12-12T10:06:00.000Z',
    createdNew.look
  ).planner;
  const legacyEntry = plannerModel.getPlannedEntriesForDate(legacyPlanner, '2026-12-14')[0];
  assert.equal(legacyEntry.planTitle, '');
  assert.equal(legacyEntry.note, 'User note');
  const legacyResolved = plannerModel.resolvePlannedDay(
    legacyPlanner,
    '2026-12-14',
    [],
    WARDROBE,
    [renamed.state.trips[0]]
  );
  assert.equal(legacyResolved.items[0].outfit.name, 'Look 4');

  // Case B2: Already-diverged legacy record (look was already renamed to "Look 4"
  // while entry.planTitle is still stuck on "Ankara Look 4" from an earlier save)
  let stuckPlanner = plannerModel.addOutfitToDate(
    plannerModel.createEmptyOutfitPlanner('2026-12-12T10:00:00.000Z'),
    {
      dateKey: '2026-12-14',
      outfitId: sync.buildTravelLookOutfitRef(createdNew.look.lookId),
      planTitle: 'Ankara Look 4',
      occasion: 'Casual',
      note: 'Keep me',
      travelTripId: tripId,
      travelLookId: createdNew.look.lookId,
    }
  ).planner;
  // Pass previousLook ALREADY equal to renamed.look ("Look 4") -> simulates re-saving
  stuckPlanner = sync.syncUpdatedTravelLookToPlanner(
    stuckPlanner,
    renamed.state.trips[0],
    renamed.look,
    '2026-12-12T10:06:30.000Z',
    renamed.look
  ).planner;
  const unstuckEntry = plannerModel.getPlannedEntriesForDate(stuckPlanner, '2026-12-14')[0];
  assert.equal(unstuckEntry.planTitle, '');
  assert.equal(unstuckEntry.note, 'Keep me');

  // Case C: Custom Planner title ("My Custom Title") is NEVER overwritten on rename
  let customPlanner = plannerModel.addOutfitToDate(
    plannerModel.createEmptyOutfitPlanner('2026-12-12T10:00:00.000Z'),
    {
      dateKey: '2026-12-14',
      outfitId: sync.buildTravelLookOutfitRef(createdNew.look.lookId),
      planTitle: 'My Custom Title',
      occasion: 'Casual',
      travelTripId: tripId,
      travelLookId: createdNew.look.lookId,
    }
  ).planner;
  customPlanner = sync.syncUpdatedTravelLookToPlanner(
    customPlanner,
    renamed.state.trips[0],
    renamed.look,
    '2026-12-12T10:07:00.000Z',
    createdNew.look
  ).planner;
  assert.equal(
    plannerModel.getPlannedEntriesForDate(customPlanner, '2026-12-14')[0].planTitle,
    'My Custom Title'
  );
});

test('8. Deleting a renamed Travel Look or trip preserves "Look 4", note, missing-link warning, and custom titles', () => {
  const renamedLook = {
    lookId: 'tlook-del-4',
    destinationId: 'd-ank',
    assignedDate: '2026-12-14',
    name: 'Look 4',
    garmentIds: ['g-top-1'],
    occasion: 'Casual',
    note: 'Coffee with friends',
  };

  // Case A: Stale default entry.planTitle ("Ankara Look 4") -> snapped to "Look 4"
  let pA = plannerModel.addOutfitToDate(
    plannerModel.createEmptyOutfitPlanner('2026-12-12T10:00:00.000Z'),
    {
      dateKey: '2026-12-14',
      outfitId: sync.buildTravelLookOutfitRef('tlook-del-4'),
      planTitle: 'Ankara Look 4',
      occasion: 'Casual',
      note: 'Coffee with friends',
      travelTripId: 'trip-ank',
      travelLookId: 'tlook-del-4',
    }
  ).planner;
  // Add an unrelated entry to ensure it is untouched
  pA = plannerModel.addOutfitToDate(pA, {
    dateKey: '2026-12-14',
    outfitId: 'saved-other',
    planTitle: 'Unrelated Plan',
    note: 'Do not touch',
  }).planner;

  const afterDelA = sync.preserveLinkedTravelLookTitleOnDelete(
    pA,
    renamedLook,
    '2026-12-12T12:00:00.000Z'
  );
  const resolvedA = plannerModel.resolvePlannedDay(
    afterDelA,
    '2026-12-14',
    [],
    WARDROBE,
    [{ ...TRIP, travelLooks: [] }]
  );
  const itemA = resolvedA.items.find((i) => i.entry.travelLookId === 'tlook-del-4');
  assert.equal(itemA.isTravelLook, true);
  assert.equal(itemA.isOutfitMissing, true);
  assert.equal(itemA.status, 'missing_outfit');
  assert.equal(itemA.entry.planTitle, 'Look 4');
  assert.equal(itemA.entry.note, 'Coffee with friends');
  assert.equal(
    resolvedA.items.find((i) => i.entry.outfitId === 'saved-other').entry.planTitle,
    'Unrelated Plan'
  );

  // Case B: Empty entry.planTitle (newly linked look) -> snapped to "Look 4"
  const pB = sync.syncCreatedTravelLookToPlanner(
    plannerModel.createEmptyOutfitPlanner('2026-12-12T10:00:00.000Z'),
    TRIP,
    renamedLook
  ).planner;
  const afterDelTrip = sync.preserveLinkedTripTravelLookTitlesOnDelete(
    pB,
    { ...TRIP, travelLooks: [renamedLook] },
    '2026-12-12T12:05:00.000Z'
  );
  assert.equal(
    plannerModel.getPlannedEntriesForDate(afterDelTrip, '2026-12-14')[0].planTitle,
    'Look 4'
  );

  // Case C: Custom Planner title ("Museum Morning") is preserved untouched
  const pC = plannerModel.addOutfitToDate(
    plannerModel.createEmptyOutfitPlanner('2026-12-12T10:00:00.000Z'),
    {
      dateKey: '2026-12-14',
      outfitId: sync.buildTravelLookOutfitRef('tlook-del-4'),
      planTitle: 'Museum Morning',
      occasion: 'Casual',
      note: 'Custom note',
      travelTripId: 'trip-ank',
      travelLookId: 'tlook-del-4',
    }
  ).planner;
  const afterDelC = sync.preserveLinkedTravelLookTitleOnDelete(pC, renamedLook);
  const entryC = plannerModel.getPlannedEntriesForDate(afterDelC, '2026-12-14')[0];
  assert.equal(entryC.planTitle, 'Museum Morning');
  assert.equal(entryC.note, 'Custom note');

  // Case D: Legacy entry whose look matches its existing default name stays unchanged
  const legacyLook = { ...renamedLook, lookId: 'tlook-legacy', name: 'Ankara Look 2' };
  const pD = plannerModel.addOutfitToDate(
    plannerModel.createEmptyOutfitPlanner('2026-12-12T10:00:00.000Z'),
    {
      dateKey: '2026-12-14',
      outfitId: sync.buildTravelLookOutfitRef('tlook-legacy'),
      planTitle: 'Ankara Look 2',
      travelTripId: 'trip-ank',
      travelLookId: 'tlook-legacy',
    }
  ).planner;
  assert.equal(sync.preserveLinkedTravelLookTitleOnDelete(pD, legacyLook), pD);
});
