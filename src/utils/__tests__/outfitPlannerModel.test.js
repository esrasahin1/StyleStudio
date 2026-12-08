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

const plannerModel = await import('../outfitPlannerModel.js');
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

test('1. Date validation and local YYYY-MM-DD formatting reject invalid calendar dates', () => {
  assert.equal(plannerModel.isValidDateKey('2026-12-08'), true);
  assert.equal(plannerModel.isValidDateKey('2024-02-29'), true); // leap year
  assert.equal(plannerModel.isValidDateKey('2026-02-29'), false); // non-leap year
  assert.equal(plannerModel.isValidDateKey('2026-02-30'), false);
  assert.equal(plannerModel.isValidDateKey('2026-13-01'), false);
  assert.equal(plannerModel.isValidDateKey('2026-2-8'), false);
  assert.equal(plannerModel.isValidDateKey('invalid'), false);
  assert.equal(plannerModel.isValidDateKey(null), false);

  const localLateNight = new Date(2026, 11, 8, 23, 55, 0, 0);
  assert.equal(plannerModel.formatLocalDateKey(localLateNight), '2026-12-08');
  const localEarlyMorning = new Date(2026, 0, 1, 0, 5, 0, 0);
  assert.equal(plannerModel.formatLocalDateKey(localEarlyMorning), '2026-01-01');
  assert.equal(plannerModel.formatLocalDateKey(new Date('invalid')), null);
});

test('2. Monday–Sunday week boundaries and week range labels are accurate', () => {
  assert.equal(plannerModel.getWeekStartDateKey('2026-12-07'), '2026-12-07');
  assert.equal(plannerModel.getWeekStartDateKey('2026-12-08'), '2026-12-07');
  assert.equal(plannerModel.getWeekStartDateKey('2026-12-13'), '2026-12-07');

  const week = plannerModel.getWeekDays('2026-12-08', '2026-12-08');
  assert.equal(week.length, 7);
  assert.equal(week[0].shortLabel, 'Mon');
  assert.equal(week[0].dateKey, '2026-12-07');
  assert.equal(week[1].dateKey, '2026-12-08');
  assert.equal(week[1].isToday, true);
  assert.equal(week[6].shortLabel, 'Sun');
  assert.equal(week[6].dateKey, '2026-12-13');
  assert.equal(
    plannerModel.formatWeekRangeLabel('2026-12-08'),
    'Dec 7 – 13, 2026'
  );

  const crossYear = plannerModel.getWeekDays('2026-12-31', '2026-12-31');
  assert.equal(crossYear[0].dateKey, '2026-12-28');
  assert.equal(crossYear[6].dateKey, '2027-01-03');
  assert.equal(
    plannerModel.formatWeekRangeLabel('2026-12-31'),
    'Dec 28, 2026 – Jan 3, 2027'
  );
});

test('3. Previous and next week navigation shifts cleanly by 7 days', () => {
  assert.equal(plannerModel.getPreviousWeekDateKey('2026-12-08'), '2026-11-30');
  assert.equal(plannerModel.getNextWeekDateKey('2026-12-08'), '2026-12-14');
  assert.equal(plannerModel.getPreviousWeekDateKey('bad-date'), null);
  assert.equal(plannerModel.getNextWeekDateKey('bad-date'), null);
});

test('4. Assign, replace, update, and remove planned outfits preserve invariants in v2 arrays', () => {
  const empty = plannerModel.createEmptyOutfitPlanner('2026-12-08T10:00:00.000Z');
  assert.equal(empty.schemaVersion, plannerModel.OUTFIT_PLANNER_SCHEMA_VERSION);
  assert.equal(empty.schemaVersion, 2);
  assert.deepEqual(empty.entriesByDate, {});

  const assigned = plannerModel.assignOutfitToDate(empty, {
    dateKey: '2026-12-08',
    outfitId: 'outfit-001',
    occasion: 'work_office',
    season: 'winter',
    note: 'Client presentation',
  });
  assert.ok(assigned);
  const firstList = plannerModel.getPlannedEntriesForDate(assigned, '2026-12-08');
  assert.equal(firstList.length, 1);
  assert.equal(firstList[0].outfitId, 'outfit-001');
  assert.equal(firstList[0].occasion, 'work_office');
  assert.equal(firstList[0].season, 'winter');
  assert.equal(firstList[0].note, 'Client presentation');
  assert.ok(firstList[0].entryId);

  // Replace outfit preserves occasion, season, note, entryId, and createdAt
  const replaced = plannerModel.replacePlannedOutfit(
    assigned,
    '2026-12-08',
    'outfit-002',
    firstList[0].entryId
  );
  assert.ok(replaced);
  const replacedEntry = plannerModel.getPlannedEntriesForDate(
    replaced,
    '2026-12-08'
  )[0];
  assert.equal(replacedEntry.outfitId, 'outfit-002');
  assert.equal(replacedEntry.entryId, firstList[0].entryId);
  assert.equal(replacedEntry.occasion, 'work_office');
  assert.equal(replacedEntry.season, 'winter');
  assert.equal(replacedEntry.note, 'Client presentation');
  assert.equal(replacedEntry.createdAt, firstList[0].createdAt);

  // Update entry metadata
  const updated = plannerModel.updatePlannedEntry(
    replaced,
    '2026-12-08',
    {
      note: 'Updated dinner note',
      occasion: 'evening_dinner',
    },
    firstList[0].entryId
  );
  assert.ok(updated);
  const updatedEntry = plannerModel.getPlannedEntriesForDate(
    updated,
    '2026-12-08'
  )[0];
  assert.equal(updatedEntry.note, 'Updated dinner note');
  assert.equal(updatedEntry.occasion, 'evening_dinner');

  // Reject URI tokens or invalid dates
  assert.equal(
    plannerModel.assignOutfitToDate(updated, {
      dateKey: '2026-12-09',
      outfitId: 'file:///tmp/image.jpg',
    }),
    null
  );
  assert.equal(
    plannerModel.assignOutfitToDate(updated, {
      dateKey: '2026-02-30',
      outfitId: 'outfit-003',
    }),
    null
  );

  // Remove without entryId clears entire date
  const removed = plannerModel.removeOutfitFromDate(updated, '2026-12-08');
  assert.ok(removed);
  assert.equal(removed.entriesByDate['2026-12-08'], undefined);
});

test('5. Persistence round trip uses @stylestudio/outfitPlanner (v2) and isolates existing keys', async () => {
  assert.equal(
    storage.STORAGE_KEYS.OUTFIT_PLANNER,
    '@stylestudio/outfitPlanner'
  );

  const mem = createMemoryStorage({
    [storage.STORAGE_KEYS.WARDROBE_ITEMS]: JSON.stringify([{ id: 'w-keep' }]),
    [storage.STORAGE_KEYS.SAVED_OUTFITS]: JSON.stringify([{ id: 'o-keep' }]),
    [storage.STORAGE_KEYS.USER_STYLE_PROFILE]: JSON.stringify({
      preferredStyles: ['classic'],
    }),
  });

  assert.equal(await storage.loadOutfitPlanner(mem), null);

  let planner = plannerModel.createEmptyOutfitPlanner();
  planner = plannerModel.addOutfitToDate(planner, {
    dateKey: '2026-12-08',
    outfitId: 'outfit-alpha',
    occasion: 'everyday',
    season: 'autumn',
    note: 'Morning errands',
  }).planner;
  planner = plannerModel.addOutfitToDate(planner, {
    dateKey: '2026-12-08',
    outfitId: 'outfit-evening',
    occasion: 'evening_dinner',
    season: 'autumn',
    note: 'Dinner reservation',
  }).planner;
  planner = plannerModel.addOutfitToDate(planner, {
    dateKey: '2026-12-10',
    outfitId: 'outfit-alpha', // same outfit allowed on different date
  }).planner;

  assert.equal(await storage.saveOutfitPlanner(planner, mem), true);

  const restored = await storage.loadOutfitPlanner(mem);
  assert.ok(restored);
  assert.equal(restored.schemaVersion, 2);
  const dec8 = plannerModel.getPlannedEntriesForDate(restored, '2026-12-08');
  assert.equal(dec8.length, 2);
  assert.equal(dec8[0].outfitId, 'outfit-alpha');
  assert.equal(dec8[0].note, 'Morning errands');
  assert.equal(dec8[1].outfitId, 'outfit-evening');
  assert.equal(dec8[1].note, 'Dinner reservation');
  const dec10 = plannerModel.getPlannedEntriesForDate(restored, '2026-12-10');
  assert.equal(dec10.length, 1);
  assert.equal(dec10[0].outfitId, 'outfit-alpha');

  // Existing storage keys remain untouched
  assert.equal(
    mem._map.get(storage.STORAGE_KEYS.WARDROBE_ITEMS),
    JSON.stringify([{ id: 'w-keep' }])
  );
  assert.equal(
    mem._map.get(storage.STORAGE_KEYS.SAVED_OUTFITS),
    JSON.stringify([{ id: 'o-keep' }])
  );
  assert.equal(
    mem._map.get(storage.STORAGE_KEYS.USER_STYLE_PROFILE),
    JSON.stringify({ preferredStyles: ['classic'] })
  );

  // Corrupted JSON loads safely as null
  mem._map.set(storage.STORAGE_KEYS.OUTFIT_PLANNER, '{not-valid-json');
  assert.equal(await storage.loadOutfitPlanner(mem), null);

  // Write failure returns false safely
  const failMem = createMemoryStorage({}, { failWrites: true });
  assert.equal(await storage.saveOutfitPlanner(planner, failMem), false);
});

test('6. Resolving planned days handles normal, deleted outfits, deleted garments, and mixed multi-entry days', () => {
  const wardrobe = [
    { id: 'w-top', category: 'tops', garmentType: 'Blouse' },
    { id: 'w-bottom', category: 'bottoms', garmentType: 'Trousers' },
  ];
  const savedOutfits = [
    { id: 'outfit-complete', name: 'Office Look', garmentIds: ['w-top', 'w-bottom'] },
    { id: 'outfit-partial', name: 'Partial Look', garmentIds: ['w-top', 'w-deleted-shoe'] },
  ];

  let planner = plannerModel.createEmptyOutfitPlanner();
  planner = plannerModel.addOutfitToDate(planner, {
    dateKey: '2026-12-08',
    outfitId: 'outfit-complete',
  }).planner;
  planner = plannerModel.addOutfitToDate(planner, {
    dateKey: '2026-12-09',
    outfitId: 'outfit-deleted',
  }).planner;
  planner = plannerModel.addOutfitToDate(planner, {
    dateKey: '2026-12-10',
    outfitId: 'outfit-partial',
  }).planner;

  // Mixed day with 3 entries: planned + missing_outfit + partial_garments
  planner = plannerModel.addOutfitToDate(planner, {
    dateKey: '2026-12-12',
    outfitId: 'outfit-complete',
  }).planner;
  planner = plannerModel.addOutfitToDate(planner, {
    dateKey: '2026-12-12',
    outfitId: 'outfit-deleted',
  }).planner;
  planner = plannerModel.addOutfitToDate(planner, {
    dateKey: '2026-12-12',
    outfitId: 'outfit-partial',
  }).planner;

  // Single planned day preserves legacy convenience aliases
  const dayComplete = plannerModel.resolvePlannedDay(
    planner,
    '2026-12-08',
    savedOutfits,
    wardrobe
  );
  assert.equal(dayComplete.status, 'planned');
  assert.equal(dayComplete.count, 1);
  assert.equal(dayComplete.items.length, 1);
  assert.equal(dayComplete.outfit.id, 'outfit-complete');
  assert.equal(dayComplete.resolvedItems.length, 2);
  assert.equal(dayComplete.missingGarmentCount, 0);

  // Deleted outfit
  const dayDeletedOutfit = plannerModel.resolvePlannedDay(
    planner,
    '2026-12-09',
    savedOutfits,
    wardrobe
  );
  assert.equal(dayDeletedOutfit.status, 'missing_outfit');
  assert.equal(dayDeletedOutfit.isOutfitMissing, true);
  assert.equal(dayDeletedOutfit.outfit, null);
  assert.equal(dayDeletedOutfit.entry.outfitId, 'outfit-deleted');

  // Deleted garment
  const dayPartial = plannerModel.resolvePlannedDay(
    planner,
    '2026-12-10',
    savedOutfits,
    wardrobe
  );
  assert.equal(dayPartial.status, 'partial_garments');
  assert.equal(dayPartial.resolvedItems.length, 1);
  assert.deepEqual(dayPartial.missingGarmentIds, ['w-deleted-shoe']);

  // Mixed multi-outfit day resolves each item independently
  const dayMixed = plannerModel.resolvePlannedDay(
    planner,
    '2026-12-12',
    savedOutfits,
    wardrobe
  );
  assert.equal(dayMixed.count, 3);
  assert.equal(dayMixed.status, 'partial_garments');
  assert.equal(dayMixed.items[0].status, 'planned');
  assert.equal(dayMixed.items[1].status, 'missing_outfit');
  assert.equal(dayMixed.items[2].status, 'partial_garments');
  assert.equal(dayMixed.outfit.id, 'outfit-complete'); // convenience alias points to first entry

  // Empty day & invalid date
  const emptyDay = plannerModel.resolvePlannedDay(
    planner,
    '2026-12-11',
    savedOutfits,
    wardrobe
  );
  assert.equal(emptyDay.status, 'empty');
  assert.equal(emptyDay.count, 0);
  assert.deepEqual(emptyDay.items, []);
  assert.equal(
    plannerModel.resolvePlannedDay(planner, 'bad-date', savedOutfits, wardrobe)
      .status,
    'invalid_date'
  );
});

test('7. Legacy v1 single-object entriesByDate and flat entries arrays migrate with zero data loss', () => {
  // v1 single-object format (no entryId)
  const legacyV1 = {
    schemaVersion: 1,
    entriesByDate: {
      '2026-12-08': {
        dateKey: '2026-12-08',
        outfitId: 'outfit-morning',
        occasion: 'work_office',
        season: 'winter',
        note: 'Board meeting',
        createdAt: '2026-12-01T08:00:00.000Z',
        updatedAt: '2026-12-02T09:00:00.000Z',
      },
    },
    updatedAt: '2026-12-02T09:00:00.000Z',
    syncStatus: 'local_only',
  };

  const migratedV1 = storage.sanitizeOutfitPlanner(legacyV1);
  assert.ok(migratedV1);
  assert.equal(migratedV1.schemaVersion, 2);
  const migratedEntries = migratedV1.entriesByDate['2026-12-08'];
  assert.ok(Array.isArray(migratedEntries));
  assert.equal(migratedEntries.length, 1);
  assert.equal(migratedEntries[0].entryId, 'plan-2026-12-08-1');
  assert.equal(migratedEntries[0].outfitId, 'outfit-morning');
  assert.equal(migratedEntries[0].occasion, 'work_office');
  assert.equal(migratedEntries[0].season, 'winter');
  assert.equal(migratedEntries[0].note, 'Board meeting');
  assert.equal(migratedEntries[0].createdAt, '2026-12-01T08:00:00.000Z');
  assert.equal(migratedEntries[0].updatedAt, '2026-12-02T09:00:00.000Z');

  // Legacy flat entries array with duplicate outfitId on same date, URI injection, invalid date, and entryId collision
  const sanitizedLegacy = storage.sanitizeOutfitPlanner({
    entries: [
      {
        entryId: 'dup-id',
        dateKey: '2026-12-08',
        outfitId: 'outfit-same',
        note: 'Older',
        updatedAt: '2026-12-01T10:00:00.000Z',
        imageUri: 'file:///should-be-dropped.jpg',
      },
      {
        entryId: 'dup-id',
        dateKey: '2026-12-08',
        outfitId: 'outfit-same',
        note: 'Newer',
        season: 'WINTER',
        updatedAt: '2026-12-05T10:00:00.000Z',
      },
      {
        entryId: 'dup-id', // collides with first entry's entryId -> must get collision-free fallback
        dateKey: '2026-12-08',
        outfitId: 'outfit-second',
        updatedAt: '2026-12-06T10:00:00.000Z',
      },
      {
        dateKey: '2026-02-30',
        outfitId: 'outfit-bad-date',
      },
      {
        dateKey: '2026-12-09',
        outfitId: 'data:image/png;base64,AAA',
      },
      null,
    ],
    extraUnknown: 'drop-me',
  });

  assert.ok(sanitizedLegacy);
  const dec8List = sanitizedLegacy.entriesByDate['2026-12-08'];
  assert.equal(dec8List.length, 2);
  assert.equal(dec8List[0].outfitId, 'outfit-same');
  assert.equal(dec8List[0].note, 'Newer');
  assert.equal(dec8List[0].season, 'winter');
  assert.equal(dec8List[0].imageUri, undefined);
  assert.equal(dec8List[1].outfitId, 'outfit-second');
  assert.notEqual(dec8List[0].entryId, dec8List[1].entryId);
  assert.equal(sanitizedLegacy.extraUnknown, undefined);

  assert.equal(storage.sanitizeOutfitPlanner(null), null);
  assert.equal(storage.sanitizeOutfitPlanner([]), null);
  assert.equal(storage.sanitizeOutfitPlanner('corrupted'), null);
  assert.equal(storage.sanitizeOutfitPlanner({ randomKey: 1 }), null);
});

test('8. Multiple outfits on same date: duplicates rejected, independent replace/update/remove, and MAX_ENTRIES_PER_DATE enforced', () => {
  let planner = plannerModel.createEmptyOutfitPlanner();

  const res1 = plannerModel.addOutfitToDate(planner, {
    dateKey: '2026-12-08',
    outfitId: 'outfit-1',
    occasion: 'work_office',
    note: 'Morning office',
  });
  assert.equal(res1.ok, true);
  planner = res1.planner;

  const res2 = plannerModel.addOutfitToDate(planner, {
    dateKey: '2026-12-08',
    outfitId: 'outfit-2',
    occasion: 'evening_dinner',
    note: 'Evening dinner',
  });
  assert.equal(res2.ok, true);
  planner = res2.planner;

  assert.equal(plannerModel.hasOutfitPlannedOnDate(planner, '2026-12-08', 'outfit-1'), true);
  assert.equal(plannerModel.hasOutfitPlannedOnDate(planner, '2026-12-08', 'outfit-2'), true);
  assert.equal(plannerModel.hasOutfitPlannedOnDate(planner, '2026-12-08', 'outfit-3'), false);

  // Duplicate outfitId on same date is rejected cleanly
  const dupRes = plannerModel.addOutfitToDate(planner, {
    dateKey: '2026-12-08',
    outfitId: 'outfit-1',
  });
  assert.equal(dupRes.ok, false);
  assert.equal(dupRes.reason, 'duplicate_outfit');
  assert.equal(dupRes.planner, null);

  // Replacing entry 2 with sibling's outfitId ('outfit-1') is rejected
  assert.equal(
    plannerModel.replacePlannedOutfit(
      planner,
      '2026-12-08',
      'outfit-1',
      res2.entry.entryId
    ),
    null
  );

  // Independent replacement of entry 2 leaves entry 1 untouched
  planner = plannerModel.replacePlannedOutfit(
    planner,
    '2026-12-08',
    'outfit-2-alt',
    res2.entry.entryId
  );
  assert.ok(planner);
  const afterReplace = plannerModel.getPlannedEntriesForDate(planner, '2026-12-08');
  assert.equal(afterReplace[0].outfitId, 'outfit-1');
  assert.equal(afterReplace[0].note, 'Morning office');
  assert.equal(afterReplace[1].outfitId, 'outfit-2-alt');
  assert.equal(afterReplace[1].note, 'Evening dinner');
  assert.equal(afterReplace[1].entryId, res2.entry.entryId);

  // Independent update of entry 1 leaves entry 2 untouched
  planner = plannerModel.updatePlannedEntry(
    planner,
    '2026-12-08',
    { note: 'Morning keynote' },
    res1.entry.entryId
  );
  const afterUpdate = plannerModel.getPlannedEntriesForDate(planner, '2026-12-08');
  assert.equal(afterUpdate[0].note, 'Morning keynote');
  assert.equal(afterUpdate[1].note, 'Evening dinner');

  // Independent removal of entry 1 leaves entry 2 intact
  planner = plannerModel.removeOutfitFromDate(
    planner,
    '2026-12-08',
    res1.entry.entryId
  );
  const afterRemoveOne = plannerModel.getPlannedEntriesForDate(planner, '2026-12-08');
  assert.equal(afterRemoveOne.length, 1);
  assert.equal(afterRemoveOne[0].entryId, res2.entry.entryId);
  assert.equal(afterRemoveOne[0].outfitId, 'outfit-2-alt');

  // Enforce MAX_ENTRIES_PER_DATE = 6
  let fullDay = plannerModel.createEmptyOutfitPlanner();
  for (let i = 1; i <= plannerModel.MAX_ENTRIES_PER_DATE; i += 1) {
    const r = plannerModel.addOutfitToDate(fullDay, {
      dateKey: '2026-12-15',
      outfitId: `outfit-max-${i}`,
    });
    assert.equal(r.ok, true);
    fullDay = r.planner;
  }
  const seventh = plannerModel.addOutfitToDate(fullDay, {
    dateKey: '2026-12-15',
    outfitId: 'outfit-max-7',
  });
  assert.equal(seventh.ok, false);
  assert.equal(seventh.reason, 'max_entries_reached');
  assert.equal(seventh.planner, null);
});

test('9. Optional custom planTitle normalizes, stays independent from note/siblings, survives replace, and persists', async () => {
  // 1. Legacy v1/v2 records without planTitle default safely to ''
  const legacyV1 = {
    schemaVersion: 1,
    entriesByDate: {
      '2026-12-08': {
        dateKey: '2026-12-08',
        outfitId: 'outfit-legacy',
        occasion: 'work_office',
        note: 'Existing note',
        createdAt: '2026-12-01T08:00:00.000Z',
        updatedAt: '2026-12-01T08:00:00.000Z',
      },
    },
  };
  const migrated = storage.sanitizeOutfitPlanner(legacyV1);
  assert.ok(migrated);
  assert.equal(migrated.entriesByDate['2026-12-08'][0].planTitle, '');
  assert.equal(migrated.entriesByDate['2026-12-08'][0].note, 'Existing note');

  // 2. Adding with planTitle trims whitespace and enforces 80-character limit
  const longTitle = `  ${'A'.repeat(95)}  `;
  let planner = plannerModel.createEmptyOutfitPlanner();
  const add1 = plannerModel.addOutfitToDate(planner, {
    dateKey: '2026-12-08',
    outfitId: 'outfit-morning',
    planTitle: longTitle,
    occasion: 'work_office',
    season: 'winter',
    note: 'Bring umbrella',
  });
  assert.equal(add1.ok, true);
  assert.equal(add1.entry.planTitle.length, 80);
  assert.equal(add1.entry.planTitle, 'A'.repeat(80));
  planner = add1.planner;

  const add2 = plannerModel.addOutfitToDate(planner, {
    dateKey: '2026-12-08',
    outfitId: 'outfit-evening',
    planTitle: '  Evening Dinner  ',
    note: 'Reserve table',
  });
  assert.equal(add2.ok, true);
  assert.equal(add2.entry.planTitle, 'Evening Dinner');
  planner = add2.planner;

  // 3. Independent planTitle and note editing (siblings untouched)
  planner = plannerModel.updatePlannedEntry(
    planner,
    '2026-12-08',
    { planTitle: 'Morning Office' },
    add1.entry.entryId
  );
  let entries = plannerModel.getPlannedEntriesForDate(planner, '2026-12-08');
  assert.equal(entries[0].planTitle, 'Morning Office');
  assert.equal(entries[0].note, 'Bring umbrella');
  assert.equal(entries[1].planTitle, 'Evening Dinner');
  assert.equal(entries[1].note, 'Reserve table');

  // Updating note does not modify planTitle
  planner = plannerModel.updatePlannedEntry(
    planner,
    '2026-12-08',
    { note: 'Updated office note' },
    add1.entry.entryId
  );
  entries = plannerModel.getPlannedEntriesForDate(planner, '2026-12-08');
  assert.equal(entries[0].planTitle, 'Morning Office');
  assert.equal(entries[0].note, 'Updated office note');

  // 4. Replacing outfit preserves planTitle, note, occasion, season, createdAt, entryId
  const beforeReplace = entries[0];
  planner = plannerModel.replacePlannedOutfit(
    planner,
    '2026-12-08',
    'outfit-morning-v2',
    beforeReplace.entryId
  );
  entries = plannerModel.getPlannedEntriesForDate(planner, '2026-12-08');
  assert.equal(entries[0].outfitId, 'outfit-morning-v2');
  assert.equal(entries[0].planTitle, 'Morning Office');
  assert.equal(entries[0].note, 'Updated office note');
  assert.equal(entries[0].occasion, 'work_office');
  assert.equal(entries[0].season, 'winter');
  assert.equal(entries[0].createdAt, beforeReplace.createdAt);
  assert.equal(entries[0].entryId, beforeReplace.entryId);

  // 5. Persistence round trip preserves planTitle across restarts
  const mem = createMemoryStorage();
  assert.equal(await storage.saveOutfitPlanner(planner, mem), true);
  const reloaded = await storage.loadOutfitPlanner(mem);
  assert.ok(reloaded);
  const reloadedEntries = plannerModel.getPlannedEntriesForDate(
    reloaded,
    '2026-12-08'
  );
  assert.equal(reloadedEntries[0].planTitle, 'Morning Office');
  assert.equal(reloadedEntries[1].planTitle, 'Evening Dinner');

  // 6. Clearing custom title normalizes whitespace to ''
  const cleared = plannerModel.updatePlannedEntry(
    reloaded,
    '2026-12-08',
    { planTitle: '    ' },
    beforeReplace.entryId
  );
  assert.equal(
    plannerModel.getPlannedEntriesForDate(cleared, '2026-12-08')[0].planTitle,
    ''
  );
});

test('10. Saved outfit picker search, 8 style filters, dynamic occasion/season extraction, and non-mutation', () => {
  const savedOutfits = [
    {
      id: 'o-old-money',
      name: 'Autumn Heritage Look',
      styleId: 'old-money',
      styleName: 'Old Money',
      occasion: 'Work & Office',
      season: 'autumn',
      notes: 'Contains cashmere keyword in notes only',
      garmentIds: ['g1', 'g2'],
    },
    {
      id: 'o-minimalist',
      name: 'Clean Ivory Edit',
      styleId: null,
      styleName: 'Minimalist', // styleName fallback when styleId is null
      occasion: 'work & office', // case-insensitive duplicate of Work & Office
      season: 'spring',
      notes: 'Minimal everyday look',
      garmentIds: ['g3', 'g4'],
    },
    {
      id: 'o-classic',
      name: 'Classic Trench',
      styleId: 'classic',
      styleName: 'Classic',
      occasion: 'Evening Dinner',
      season: 'winter',
      notes: '',
      garmentIds: ['g5', 'g6'],
    },
    {
      id: 'o-casual',
      name: 'Weekend Denim',
      styleId: 'casual',
      styleName: 'Casual',
      occasion: 'Everyday',
      season: 'summer',
      notes: '',
      garmentIds: ['g7', 'g8'],
    },
    {
      id: 'o-streetwear',
      name: 'Urban Cargo Fit',
      styleId: 'streetwear',
      styleName: 'Streetwear',
      occasion: '',
      season: null,
      notes: '',
      garmentIds: ['g9', 'g10'],
    },
    {
      id: 'o-boho',
      name: 'Linen Drift',
      styleId: 'bohemian',
      styleName: 'Bohemian',
      occasion: '',
      season: 'summer',
      notes: '',
      garmentIds: ['g11'],
    },
    {
      id: 'o-gothic',
      name: 'Obsidian Evening',
      styleId: 'gothic',
      styleName: 'Gothic',
      occasion: 'Evening Dinner',
      season: 'winter',
      notes: '',
      garmentIds: ['g12'],
    },
    {
      id: 'o-sporty',
      name: 'Tracksuit Run',
      styleId: 'sporty',
      styleName: 'Sporty',
      occasion: 'Active & Leisure',
      season: 'autumn',
      notes: '',
      garmentIds: ['g13', 'g14'],
    },
    {
      id: 'o-sparse',
      name: 'Untitled Manual Look',
      styleId: null,
      styleName: null,
      occasion: '',
      season: null,
      notes: '',
      garmentIds: ['g15', 'g16'],
    },
  ];
  const snapshotBefore = JSON.stringify(savedOutfits);

  // 1. Dynamic occasion extraction (deduped case-insensitively) & canonical season extraction
  const available = plannerModel.getAvailableSavedOutfitFilters(savedOutfits);
  assert.deepEqual(available.occasions, [
    'Active & Leisure',
    'Evening Dinner',
    'Everyday',
    'Work & Office',
  ]);
  assert.deepEqual(available.seasons, ['spring', 'summer', 'autumn', 'winter']);

  // Sparse-only list does not invent occasions or seasons
  const sparseAvail = plannerModel.getAvailableSavedOutfitFilters([
    savedOutfits[8],
  ]);
  assert.deepEqual(sparseAvail, { occasions: [], seasons: [] });

  // 2. Empty filters return all outfits including missing-metadata records
  assert.equal(
    plannerModel.filterPlannerSavedOutfits(savedOutfits, {}).length,
    savedOutfits.length
  );

  // 3. Case-insensitive partial name search with trimmed whitespace; ignores notes
  assert.deepEqual(
    plannerModel
      .filterPlannerSavedOutfits(savedOutfits, { query: '  HERITAGE  ' })
      .map((o) => o.id),
    ['o-old-money']
  );
  assert.deepEqual(
    plannerModel.filterPlannerSavedOutfits(savedOutfits, {
      query: 'cashmere', // only in notes, NOT in outfit.name
    }),
    []
  );

  // 4. All 8 style filters (including styleName fallback when styleId is null)
  const expectedByStyle = [
    ['old-money', 'o-old-money'],
    ['minimalist', 'o-minimalist'],
    ['classic', 'o-classic'],
    ['casual', 'o-casual'],
    ['streetwear', 'o-streetwear'],
    ['bohemian', 'o-boho'],
    ['gothic', 'o-gothic'],
    ['sporty', 'o-sporty'],
  ];
  for (const [styleId, expectedId] of expectedByStyle) {
    assert.deepEqual(
      plannerModel
        .filterPlannerSavedOutfits(savedOutfits, { styleId })
        .map((o) => o.id),
      [expectedId]
    );
  }

  // 5. Combined AND filters: query + styleId + occasion + season
  const combined = plannerModel.filterPlannerSavedOutfits(savedOutfits, {
    query: 'heritage',
    styleId: 'old-money',
    occasion: 'work & office',
    season: 'autumn',
  });
  assert.deepEqual(
    combined.map((o) => o.id),
    ['o-old-money']
  );

  // Non-matching combination returns empty array
  assert.deepEqual(
    plannerModel.filterPlannerSavedOutfits(savedOutfits, {
      styleId: 'old-money',
      season: 'summer',
    }),
    []
  );

  // 6. Original input array and objects are never mutated
  assert.equal(JSON.stringify(savedOutfits), snapshotBefore);
});
