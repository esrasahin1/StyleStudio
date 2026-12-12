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

const advisor = await import('../weatherOutfitAdvisor.js');
const plannerModel = await import('../outfitPlannerModel.js');
const historyModel = await import('../notificationHistoryModel.js');
const scheduler = await import('../notificationSchedulerCore.js');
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

const SAMPLE_WARDROBE = [
  {
    id: 'w-linen-tank',
    title: 'Ivory Linen Tank Top',
    garmentType: 'Tank Top',
    category: 'tops',
    mainColor: { hex: '#F5F0E8', name: 'Ivory' },
    seasons: ['summer'],
    sleeveLength: 'sleeveless',
    styleTags: ['minimalist'],
  },
  {
    id: 'w-sand-shorts',
    title: 'Sand Linen Shorts',
    garmentType: 'Shorts',
    category: 'bottoms',
    mainColor: { hex: '#D5C5B2', name: 'Sand' },
    seasons: ['summer'],
    styleTags: ['minimalist'],
  },
  {
    id: 'w-sandals',
    title: 'Tan Leather Sandals',
    garmentType: 'Sandals',
    category: 'shoes',
    mainColor: { hex: '#B58D67', name: 'Tan' },
    seasons: ['summer'],
    styleTags: ['minimalist'],
  },
  {
    id: 'w-knit-sweater',
    title: 'Camel Knit Sweater',
    garmentType: 'Knit Sweater',
    category: 'tops',
    mainColor: { hex: '#C8A986', name: 'Camel' },
    seasons: ['autumn', 'winter'],
    sleeveLength: 'long',
    styleTags: ['classic'],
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
    id: 'w-trench-coat',
    title: 'Waterproof Camel Trench Coat',
    garmentType: 'Trench Coat',
    category: 'outerwear',
    mainColor: { hex: '#C2A88B', name: 'Camel' },
    seasons: ['spring', 'autumn', 'winter'],
    styleTags: ['classic'],
  },
  {
    id: 'w-ankle-boots',
    title: 'Espresso Leather Ankle Boots',
    garmentType: 'Ankle Boots',
    category: 'shoes',
    mainColor: { hex: '#604638', name: 'Espresso' },
    seasons: ['autumn', 'winter'],
    styleTags: ['classic'],
  },
  {
    id: 'w-unpacked-parka',
    title: 'Unpacked Waterproof Rain Parka',
    garmentType: 'Parka',
    category: 'outerwear',
    mainColor: { hex: '#252525', name: 'Charcoal' },
    seasons: ['winter'],
    styleTags: ['casual'],
  },
];

const SAVED_OUTFITS = [
  {
    id: 'outfit-sunny-1',
    name: 'Summer Gallery Walk',
    garmentIds: ['w-linen-tank', 'w-sand-shorts', 'w-sandals'],
    occasion: 'weekend_brunch',
    season: 'summer',
    styleId: 'minimalist',
  },
  {
    id: 'outfit-rain-ready',
    name: 'Rain-Ready Classic',
    garmentIds: [
      'w-knit-sweater',
      'w-tailored-trousers',
      'w-trench-coat',
      'w-ankle-boots',
    ],
    occasion: 'weekend_brunch',
    season: 'autumn',
    styleId: 'classic',
  },
  {
    id: 'outfit-evening-sibling',
    name: 'Evening Dinner Look',
    garmentIds: ['w-knit-sweater', 'w-tailored-trousers'],
    occasion: 'evening_dinner',
    season: 'autumn',
    styleId: 'classic',
  },
];

function makePlannerWithEntries() {
  let planner = plannerModel.createEmptyOutfitPlanner('2026-12-11T08:00:00.000Z');
  const first = plannerModel.addOutfitToDate(planner, {
    dateKey: '2026-12-16',
    outfitId: 'outfit-sunny-1',
    planTitle: 'Louvre Morning',
    occasion: 'weekend_brunch',
    season: 'summer',
    note: 'Meet at 10am near courtyard',
  });
  planner = first.planner;
  const second = plannerModel.addOutfitToDate(planner, {
    dateKey: '2026-12-16',
    outfitId: 'outfit-evening-sibling',
    planTitle: 'Seine Dinner',
    occasion: 'evening_dinner',
    season: 'autumn',
    note: 'Reservation under Esra',
  });
  return {
    planner: second.planner,
    morningEntry: first.entry,
    eveningEntry: second.entry,
  };
}

function makeDestination(snapshot) {
  return {
    destinationId: 'dest-paris',
    destinationName: 'Paris, France',
    arrivalDate: '2026-12-15',
    departureDate: '2026-12-18',
    weatherSnapshot: snapshot,
  };
}

test('1. Sunny -> significant rain detects event, flags unsuitable outfit, and recommends a complete weather-ready alternative from real wardrobe', () => {
  const { planner, morningEntry } = makePlannerWithEntries();
  const prevDest = makeDestination({
    status: 'forecast',
    dailyByDate: {
      '2026-12-16': {
        dateKey: '2026-12-16',
        weatherCode: 0,
        tempMinC: 15,
        tempMaxC: 23,
        precipitationProbMax: 5,
        isRainLikely: false,
      },
    },
  });
  const nextDest = makeDestination({
    status: 'forecast',
    dailyByDate: {
      '2026-12-16': {
        dateKey: '2026-12-16',
        weatherCode: 63,
        tempMinC: 11,
        tempMaxC: 15,
        precipitationProbMax: 85,
        isRainLikely: true,
      },
    },
  });

  const alerts = advisor.evaluateWeatherAlertsForPlannedOutfits({
    previousDestinations: [prevDest],
    nextDestinations: [nextDest],
    trip: null,
    outfitPlanner: planner,
    savedOutfits: SAVED_OUTFITS,
    wardrobeItems: SAMPLE_WARDROBE,
  });

  const morningAlert = alerts.find(
    (a) => a.affectedPlanEntryId === morningEntry.entryId
  );
  assert.ok(morningAlert);
  assert.equal(morningAlert.destinationId, 'dest-paris');
  assert.equal(morningAlert.dateKey, '2026-12-16');
  assert.equal(morningAlert.requiresExplicitConfirmation, true);
  assert.equal(morningAlert.autoApplyAllowed, false);
  assert.equal(morningAlert.userDecision, scheduler.WEATHER_OUTFIT_DECISIONS.PENDING);
  assert.ok(morningAlert.originalSuitabilityReasons.length >= 1);
  assert.equal(morningAlert.alternative.available, true);
  assert.ok(morningAlert.alternative.garmentIds.length >= 2);

  // All recommended garment IDs must exist in the real wardrobe
  const realIds = new Set(SAMPLE_WARDROBE.map((g) => g.id));
  for (const id of morningAlert.alternative.garmentIds) {
    assert.equal(realIds.has(id), true);
  }
});

test('2. Minor forecast jitter and seasonal fallback estimates are ignored without generating alerts', () => {
  const { planner } = makePlannerWithEntries();
  const sunny = makeDestination({
    status: 'forecast',
    dailyByDate: {
      '2026-12-16': {
        dateKey: '2026-12-16',
        weatherCode: 0,
        tempMinC: 16,
        tempMaxC: 24,
        precipitationProbMax: 10,
        isRainLikely: false,
      },
    },
  });
  const slightJitter = makeDestination({
    status: 'forecast',
    dailyByDate: {
      '2026-12-16': {
        dateKey: '2026-12-16',
        weatherCode: 1,
        tempMinC: 15,
        tempMaxC: 23,
        precipitationProbMax: 15,
        isRainLikely: false,
      },
    },
  });
  const seasonalFallback = makeDestination({
    status: 'seasonal_fallback',
    tempMinC: null,
    tempMaxC: null,
    dailyByDate: {},
  });

  const jitterAlerts = advisor.evaluateWeatherAlertsForPlannedOutfits({
    previousDestinations: [sunny],
    nextDestinations: [slightJitter],
    outfitPlanner: planner,
    savedOutfits: SAVED_OUTFITS,
    wardrobeItems: SAMPLE_WARDROBE,
  });
  assert.deepEqual(jitterAlerts, []);

  const seasonalAlerts = advisor.evaluateWeatherAlertsForPlannedOutfits({
    previousDestinations: [sunny],
    nextDestinations: [seasonalFallback],
    outfitPlanner: planner,
    savedOutfits: SAVED_OUTFITS,
    wardrobeItems: SAMPLE_WARDROBE,
  });
  assert.deepEqual(seasonalAlerts, []);
});

test('3. Material temperature drop and unexpected heat rise both trigger accurate suitability checks', () => {
  const { planner } = makePlannerWithEntries();
  const mild = makeDestination({
    status: 'forecast',
    dailyByDate: {
      '2026-12-16': {
        dateKey: '2026-12-16',
        weatherCode: 1,
        tempMinC: 14,
        tempMaxC: 20,
        precipitationProbMax: 10,
        isRainLikely: false,
      },
    },
  });
  const coldSnap = makeDestination({
    status: 'forecast',
    dailyByDate: {
      '2026-12-16': {
        dateKey: '2026-12-16',
        weatherCode: 3,
        tempMinC: 4,
        tempMaxC: 10,
        precipitationProbMax: 10,
        isRainLikely: false,
      },
    },
  });

  const coldAlerts = advisor.evaluateWeatherAlertsForPlannedOutfits({
    previousDestinations: [mild],
    nextDestinations: [coldSnap],
    outfitPlanner: planner,
    savedOutfits: SAVED_OUTFITS,
    wardrobeItems: SAMPLE_WARDROBE,
  });
  assert.ok(coldAlerts.length >= 1);
  assert.ok(
    coldAlerts.some((a) => a.weatherEventType.includes('temp_drop_'))
  );

  // Unexpected heat makes heavy winter outfit unsuitable
  const winterSuitability = advisor.evaluateOutfitWeatherSuitability(
    [
      SAMPLE_WARDROBE.find((g) => g.id === 'w-knit-sweater'),
      SAMPLE_WARDROBE.find((g) => g.id === 'w-tailored-trousers'),
      SAMPLE_WARDROBE.find((g) => g.id === 'w-trench-coat'),
      SAMPLE_WARDROBE.find((g) => g.id === 'w-ankle-boots'),
    ],
    { status: 'forecast', weatherCode: 0, tempMinC: 22, tempMaxC: 33 },
    { eventTypes: ['temp_rise_10c'] }
  );
  assert.equal(winterSuitability.suitable, false);
});

test('4. Duplicate event suppression blocks repeated refreshes while a genuinely new weather event remains eligible', () => {
  const { planner, morningEntry } = makePlannerWithEntries();
  const sunny = makeDestination({
    status: 'forecast',
    dailyByDate: {
      '2026-12-16': {
        dateKey: '2026-12-16',
        weatherCode: 0,
        tempMinC: 15,
        tempMaxC: 23,
        precipitationProbMax: 5,
        isRainLikely: false,
      },
    },
  });
  const rainy = makeDestination({
    status: 'forecast',
    dailyByDate: {
      '2026-12-16': {
        dateKey: '2026-12-16',
        weatherCode: 63,
        tempMinC: 12,
        tempMaxC: 18,
        precipitationProbMax: 80,
        isRainLikely: true,
      },
    },
  });
  const thunderstorm = makeDestination({
    status: 'forecast',
    dailyByDate: {
      '2026-12-16': {
        dateKey: '2026-12-16',
        weatherCode: 95,
        tempMinC: 11,
        tempMaxC: 17,
        precipitationProbMax: 95,
        isRainLikely: true,
      },
    },
  });

  const firstAlerts = advisor.evaluateWeatherAlertsForPlannedOutfits({
    previousDestinations: [sunny],
    nextDestinations: [rainy],
    outfitPlanner: planner,
    savedOutfits: SAVED_OUTFITS,
    wardrobeItems: SAMPLE_WARDROBE,
  });
  const rainAlert = firstAlerts.find(
    (a) => a.affectedPlanEntryId === morningEntry.entryId
  );
  assert.ok(rainAlert);

  // User chooses Keep Original -> recorded in notificationHistory
  const kept = advisor.keepOriginalPlannedOutfit({
    alert: rainAlert,
    notificationHistory: historyModel.createEmptyNotificationHistory(
      '2026-12-11T10:00:00.000Z'
    ),
    nowIso: '2026-12-11T10:05:00.000Z',
  });
  assert.equal(kept.ok, true);

  // Re-evaluating the same sunny -> rainy event is suppressed
  const duplicateAlerts = advisor.evaluateWeatherAlertsForPlannedOutfits({
    previousDestinations: [sunny],
    nextDestinations: [rainy],
    outfitPlanner: planner,
    savedOutfits: SAVED_OUTFITS,
    wardrobeItems: SAMPLE_WARDROBE,
    notificationHistory: kept.history,
  });
  assert.equal(
    duplicateAlerts.some((a) => a.affectedPlanEntryId === morningEntry.entryId),
    false
  );

  // A genuinely new severe thunderstorm event IS eligible
  const stormAlerts = advisor.evaluateWeatherAlertsForPlannedOutfits({
    previousDestinations: [rainy],
    nextDestinations: [thunderstorm],
    outfitPlanner: planner,
    savedOutfits: SAVED_OUTFITS,
    wardrobeItems: SAMPLE_WARDROBE,
    notificationHistory: kept.history,
  });
  const stormAlert = stormAlerts.find(
    (a) => a.affectedPlanEntryId === morningEntry.entryId
  );
  assert.ok(stormAlert);
  assert.notEqual(stormAlert.dedupeKey, rainAlert.dedupeKey);
});

test('5. Travel dates enforce packed-item constraints and return unavailable when no packed alternative fits', () => {
  const { planner, morningEntry } = makePlannerWithEntries();
  const sunny = makeDestination({
    status: 'forecast',
    dailyByDate: {
      '2026-12-16': {
        dateKey: '2026-12-16',
        weatherCode: 0,
        tempMinC: 16,
        tempMaxC: 24,
        precipitationProbMax: 5,
        isRainLikely: false,
      },
    },
  });
  const rainy = makeDestination({
    status: 'forecast',
    dailyByDate: {
      '2026-12-16': {
        dateKey: '2026-12-16',
        weatherCode: 63,
        tempMinC: 10,
        tempMaxC: 15,
        precipitationProbMax: 85,
        isRainLikely: true,
      },
    },
  });

  // Trip with packed rain-ready garments (excluding w-unpacked-parka)
  const packedTrip = {
    id: 'trip-paris-1',
    items: [
      { entryId: 'p1', source: 'wardrobe', garmentId: 'w-linen-tank', isPacked: true },
      { entryId: 'p2', source: 'wardrobe', garmentId: 'w-sand-shorts', isPacked: true },
      { entryId: 'p3', source: 'wardrobe', garmentId: 'w-knit-sweater', isPacked: true },
      { entryId: 'p4', source: 'wardrobe', garmentId: 'w-tailored-trousers', isPacked: true },
      { entryId: 'p5', source: 'wardrobe', garmentId: 'w-trench-coat', isPacked: true },
      { entryId: 'p6', source: 'wardrobe', garmentId: 'w-ankle-boots', isPacked: true },
    ],
  };

  const packedAlerts = advisor.evaluateWeatherAlertsForPlannedOutfits({
    previousDestinations: [sunny],
    nextDestinations: [rainy],
    trip: packedTrip,
    outfitPlanner: planner,
    savedOutfits: SAVED_OUTFITS,
    wardrobeItems: SAMPLE_WARDROBE,
  });
  const alert = packedAlerts.find(
    (a) => a.affectedPlanEntryId === morningEntry.entryId
  );
  assert.ok(alert);
  assert.equal(alert.alternative.packedOnly, true);
  assert.equal(alert.alternative.available, true);
  assert.equal(
    alert.alternative.garmentIds.includes('w-unpacked-parka'),
    false
  );

  // Trip with ONLY summer items packed -> must NOT silently pull unpacked trench coat
  const summerOnlyTrip = {
    id: 'trip-paris-summer-only',
    items: [
      { entryId: 'p1', source: 'wardrobe', garmentId: 'w-linen-tank', isPacked: true },
      { entryId: 'p2', source: 'wardrobe', garmentId: 'w-sand-shorts', isPacked: true },
      { entryId: 'p3', source: 'wardrobe', garmentId: 'w-sandals', isPacked: true },
    ],
  };
  const noAltAlerts = advisor.evaluateWeatherAlertsForPlannedOutfits({
    previousDestinations: [sunny],
    nextDestinations: [rainy],
    trip: summerOnlyTrip,
    outfitPlanner: planner,
    savedOutfits: SAVED_OUTFITS,
    wardrobeItems: SAMPLE_WARDROBE,
  });
  const noAltAlert = noAltAlerts.find(
    (a) => a.affectedPlanEntryId === morningEntry.entryId
  );
  assert.ok(noAltAlert);
  assert.equal(noAltAlert.alternative.available, false);
  assert.match(noAltAlert.alternative.reason, /packed suitcase items/i);
});

test('6. Keep Original leaves Planner untouched, Apply Alternative updates only target entry without duplicates, and persistence errors preserve original', async () => {
  const { planner, morningEntry, eveningEntry } = makePlannerWithEntries();
  const originalSnapshot = JSON.stringify(planner);

  const mockAlert = {
    dedupeKey: 'weather_alert:dest-paris:2026-12-16:clear_to_rain__plan-2026-12-16-1',
    entityKey: `outfit_plan:2026-12-16:${morningEntry.entryId}`,
    dateKey: '2026-12-16',
    affectedPlanEntryId: morningEntry.entryId,
    affectedOutfitId: morningEntry.outfitId,
    weatherEventId: `clear_to_rain__${morningEntry.entryId}`,
    requiresExplicitConfirmation: true,
    autoApplyAllowed: false,
    userDecision: scheduler.WEATHER_OUTFIT_DECISIONS.PENDING,
  };

  // Keep Original leaves Planner 100% unchanged
  const kept = advisor.keepOriginalPlannedOutfit({
    alert: mockAlert,
    notificationHistory: null,
    nowIso: '2026-12-11T10:10:00.000Z',
  });
  assert.equal(kept.ok, true);
  assert.equal(
    kept.decisionPayload.userDecision,
    scheduler.WEATHER_OUTFIT_DECISIONS.KEEP_ORIGINAL
  );
  assert.equal(JSON.stringify(planner), originalSnapshot);

  // Duplicate prevention: cannot replace morning entry with sibling's already-planned outfitId
  const dupAttempt = advisor.applyWeatherAlternativeToPlanner({
    outfitPlanner: planner,
    alert: mockAlert,
    replacementOutfitId: eveningEntry.outfitId,
    nowIso: '2026-12-11T10:15:00.000Z',
  });
  assert.equal(dupAttempt.ok, false);
  assert.equal(dupAttempt.planner, null);

  // Valid Apply Alternative updates ONLY morningEntry and preserves title, note, occasion, season, and sibling
  const applied = advisor.applyWeatherAlternativeToPlanner({
    outfitPlanner: planner,
    alert: mockAlert,
    replacementOutfitId: 'outfit-rain-ready',
    nowIso: '2026-12-11T10:20:00.000Z',
  });
  assert.equal(applied.ok, true);
  const updatedEntries = plannerModel.getPlannedEntriesForDate(
    applied.planner,
    '2026-12-16'
  );
  assert.equal(updatedEntries.length, 2); // No duplicate Planner entry created
  const updatedMorning = updatedEntries.find(
    (e) => e.entryId === morningEntry.entryId
  );
  const untouchedEvening = updatedEntries.find(
    (e) => e.entryId === eveningEntry.entryId
  );
  assert.equal(updatedMorning.outfitId, 'outfit-rain-ready');
  assert.equal(updatedMorning.planTitle, 'Louvre Morning');
  assert.equal(updatedMorning.occasion, 'weekend_brunch');
  assert.equal(updatedMorning.season, 'summer');
  assert.equal(updatedMorning.note, 'Meet at 10am near courtyard');
  assert.equal(untouchedEvening.outfitId, eveningEntry.outfitId);
  assert.equal(untouchedEvening.planTitle, 'Seine Dinner');

  // Persistence round-trip succeeds on healthy storage
  const mem = createMemoryStorage();
  assert.equal(await storage.saveOutfitPlanner(applied.planner, mem), true);
  assert.equal(await storage.saveNotificationHistory(applied.history, mem), true);
  const reloadedPlanner = await storage.loadOutfitPlanner(mem);
  assert.equal(
    plannerModel.getPlannedEntriesForDate(reloadedPlanner, '2026-12-16')[0].outfitId,
    'outfit-rain-ready'
  );

  // Failed persistence returns false without corrupting previously saved original planner
  const failingMem = createMemoryStorage(
    { [storage.STORAGE_KEYS.OUTFIT_PLANNER]: JSON.stringify(planner) },
    { failWrites: true }
  );
  assert.equal(await storage.saveOutfitPlanner(applied.planner, failingMem), false);
  const preservedOriginal = await storage.loadOutfitPlanner(failingMem);
  assert.equal(
    plannerModel.getPlannedEntriesForDate(preservedOriginal, '2026-12-16')[0].outfitId,
    'outfit-sunny-1'
  );
});


// ---------------------------------------------------------------------------
// Stage 2.1 reliability regression tests
// ---------------------------------------------------------------------------

function makeApplyHarness({
  failPlannerSave = false,
  failOutfitSaveOnCall = null,
  plannerDelayMs = 0,
  extraOutfits = [],
} = {}) {
  const base = makePlannerWithEntries();
  const state = {
    planner: base.planner,
    outfits: [...SAVED_OUTFITS, ...extraOutfits],
    history: historyModel.createEmptyNotificationHistory('2026-12-11T09:00:00.000Z'),
    advisories: [],
    storagePlanner: base.planner,
    storageOutfits: [...SAVED_OUTFITS, ...extraOutfits],
    outfitSaveCalls: 0,
    committedOutfits: 0,
  };
  const deps = {
    getLatestPlanner: () => state.planner,
    getLatestSavedOutfits: () => state.outfits,
    getLatestNotificationHistory: () => state.history,
    saveOutfits: async (list) => {
      state.outfitSaveCalls += 1;
      if (failOutfitSaveOnCall && state.outfitSaveCalls >= failOutfitSaveOnCall) {
        return false;
      }
      state.storageOutfits = list;
      return true;
    },
    savePlanner: async (planner) => {
      if (plannerDelayMs) {
        await new Promise((r) => setTimeout(r, plannerDelayMs));
      }
      if (failPlannerSave) return false;
      state.storagePlanner = planner;
      return true;
    },
    commitOutfits: (_list, created) => {
      state.committedOutfits += 1;
      state.outfits = [created, ...state.outfits.filter((o) => o.id !== created.id)];
    },
    commitPlanner: (planner) => {
      state.planner = planner;
    },
    commitNotificationHistory: (history) => {
      state.history = history;
    },
    clearAdvisoriesForTarget: (dateKey, entryId) => {
      state.advisories = advisor.clearPendingAdvisoriesForEntry(
        state.advisories,
        dateKey,
        entryId
      );
    },
    nowIso: '2026-12-11T10:30:00.000Z',
  };
  return { state, deps, ...base };
}

function makeApplyAlert(entry, alternative, suffix = '') {
  return {
    dedupeKey: `weather_alert:dest-paris:2026-12-16:evt__${entry.entryId}${suffix}`,
    entityKey: `outfit_plan:2026-12-16:${entry.entryId}`,
    destinationId: 'dest-paris',
    dateKey: '2026-12-16',
    affectedPlanEntryId: entry.entryId,
    affectedOutfitId: entry.outfitId,
    weatherEventId: `evt__${entry.entryId}${suffix}`,
    requiresExplicitConfirmation: true,
    autoApplyAllowed: false,
    alternative,
  };
}

const NEW_ALTERNATIVE = {
  available: true,
  garmentIds: ['w-linen-tank', 'w-trench-coat'],
  matchedSavedOutfitId: null,
  suggestedName: 'Paris Weather-Ready Look',
  styleId: 'classic',
  occasion: 'weekend_brunch',
  season: 'autumn',
  reason: 'Selected from your wardrobe with rain-appropriate coverage.',
};

test('7. Serialized Planner writes never overwrite one another and a rejected task does not block the queue', async () => {
  const h = makeApplyHarness({
    plannerDelayMs: 8,
    extraOutfits: [
      { id: 'outfit-extra', name: 'Extra', garmentIds: ['w-knit-sweater', 'w-trench-coat'] },
    ],
  });
  const holder = { current: Promise.resolve() };

  const alertA = makeApplyAlert(h.morningEntry, {
    available: true,
    garmentIds: ['w-knit-sweater', 'w-tailored-trousers', 'w-trench-coat', 'w-ankle-boots'],
    matchedSavedOutfitId: 'outfit-rain-ready',
  });
  const alertB = makeApplyAlert(h.eveningEntry, {
    available: true,
    garmentIds: ['w-knit-sweater', 'w-trench-coat'],
    matchedSavedOutfitId: 'outfit-extra',
  });

  // A poisoned earlier task must not block later queued work.
  const poisoned = advisor
    .enqueueSerialTask(holder, async () => {
      throw new Error('boom');
    })
    .catch((e) => e.message);

  const [pRes, resA, resB] = await Promise.all([
    poisoned,
    advisor.enqueueSerialTask(holder, () =>
      advisor.executeSerializedWeatherAlternativeApply({ alert: alertA, ...h.deps })
    ),
    advisor.enqueueSerialTask(holder, () =>
      advisor.executeSerializedWeatherAlternativeApply({ alert: alertB, ...h.deps })
    ),
  ]);

  assert.equal(pRes, 'boom');
  assert.equal(resA.ok, true);
  assert.equal(resB.ok, true);
  const entries = plannerModel.getPlannedEntriesForDate(h.state.planner, '2026-12-16');
  assert.equal(entries.find((e) => e.entryId === h.morningEntry.entryId).outfitId, 'outfit-rain-ready');
  assert.equal(entries.find((e) => e.entryId === h.eveningEntry.entryId).outfitId, 'outfit-extra');
  assert.equal(entries.length, 2);
  // Persisted storage matches final state (second write built on the first).
  assert.equal(JSON.stringify(h.state.storagePlanner), JSON.stringify(h.state.planner));
});

test('8. Failed Planner persistence preserves the original Planner, history, and leaves no orphaned outfit', async () => {
  const h = makeApplyHarness({ failPlannerSave: true });
  const before = JSON.stringify(h.state.planner);
  const originalIds = h.state.outfits.map((o) => o.id);
  const alert = makeApplyAlert(h.morningEntry, NEW_ALTERNATIVE);

  const res = await advisor.executeSerializedWeatherAlternativeApply({ alert, ...h.deps });

  assert.equal(res.ok, false);
  assert.equal(res.rolledBackOutfit, true);
  assert.equal(JSON.stringify(h.state.planner), before);
  assert.equal(JSON.stringify(h.state.storagePlanner), before);
  assert.equal(h.state.committedOutfits, 0);
  assert.deepEqual(h.state.outfits.map((o) => o.id), originalIds);
  // Storage was rolled back to exactly the pre-existing outfits (no orphan).
  assert.deepEqual(h.state.storageOutfits.map((o) => o.id), originalIds);
  assert.equal(h.state.history.records.length, 0);
});

test('9. Rollback keeps every pre-existing outfit untouched and surfaces a rollback failure', async () => {
  const ok = makeApplyHarness({ failPlannerSave: true });
  const snapshot = JSON.stringify(ok.state.outfits);
  await advisor.executeSerializedWeatherAlternativeApply({
    alert: makeApplyAlert(ok.morningEntry, NEW_ALTERNATIVE),
    ...ok.deps,
  });
  assert.equal(JSON.stringify(ok.state.storageOutfits), snapshot);

  // Second outfit save (the rollback) fails -> reported, Planner still preserved.
  const bad = makeApplyHarness({ failPlannerSave: true, failOutfitSaveOnCall: 2 });
  const plannerBefore = JSON.stringify(bad.state.planner);
  const res = await advisor.executeSerializedWeatherAlternativeApply({
    alert: makeApplyAlert(bad.morningEntry, NEW_ALTERNATIVE),
    ...bad.deps,
  });
  assert.equal(res.ok, false);
  assert.equal(res.rollbackFailed, true);
  assert.equal(res.rolledBackOutfit, false);
  assert.ok(res.createdOutfitId);
  assert.match(res.error, /cleanup/i);
  assert.equal(JSON.stringify(bad.state.planner), plannerBefore);
});

test('10. Successful apply clears advisories only for the exact (dateKey, entryId); siblings and other dates remain', async () => {
  const h = makeApplyHarness();
  const target = makeApplyAlert(h.morningEntry, {
    available: true,
    garmentIds: ['w-knit-sweater', 'w-tailored-trousers', 'w-trench-coat', 'w-ankle-boots'],
    matchedSavedOutfitId: 'outfit-rain-ready',
  });
  const targetOlder = makeApplyAlert(h.morningEntry, target.alternative, '_older');
  const sibling = makeApplyAlert(h.eveningEntry, target.alternative);
  const otherDate = { ...makeApplyAlert(h.morningEntry, target.alternative, '_d2'), dateKey: '2026-12-17' };
  h.state.advisories = [target, targetOlder, sibling, otherDate];

  // Not cleared when persistence fails
  const failing = makeApplyHarness({ failPlannerSave: true });
  failing.state.advisories = [target, targetOlder, sibling, otherDate];
  await advisor.executeSerializedWeatherAlternativeApply({ alert: target, ...failing.deps });
  assert.equal(failing.state.advisories.length, 4);

  const res = await advisor.executeSerializedWeatherAlternativeApply({ alert: target, ...h.deps });
  assert.equal(res.ok, true);
  assert.deepEqual(
    h.state.advisories.map((a) => a.dedupeKey).sort(),
    [sibling.dedupeKey, otherDate.dedupeKey].sort()
  );
  assert.equal(
    h.state.history.records.some((r) => r.dedupeKey === target.dedupeKey),
    true
  );
});

test('11. Entry deletion clears matching pending advisories only', () => {
  const { morningEntry, eveningEntry } = makePlannerWithEntries();
  const mk = (entry, dateKey) => ({
    dedupeKey: `k-${entry.entryId}-${dateKey}`,
    dateKey,
    affectedPlanEntryId: entry.entryId,
  });
  const list = [
    mk(morningEntry, '2026-12-16'),
    mk(eveningEntry, '2026-12-16'),
    mk(morningEntry, '2026-12-17'),
  ];
  const afterEntry = advisor.clearPendingAdvisoriesForEntry(list, '2026-12-16', morningEntry.entryId);
  assert.deepEqual(afterEntry.map((a) => a.dedupeKey), [list[1].dedupeKey, list[2].dedupeKey]);
  const afterDate = advisor.clearPendingAdvisoriesForEntry(list, '2026-12-16');
  assert.deepEqual(afterDate.map((a) => a.dedupeKey), [list[2].dedupeKey]);
  assert.equal(list.length, 3);
});

test('12. Apply fails safely when the target entry no longer exists or the outfit is already planned on that date', async () => {
  const h = makeApplyHarness();
  const removed = plannerModel.removeOutfitFromDate(h.state.planner, '2026-12-16', h.morningEntry.entryId);
  h.state.planner = removed;
  const missing = await advisor.executeSerializedWeatherAlternativeApply({
    alert: makeApplyAlert(h.morningEntry, NEW_ALTERNATIVE),
    ...h.deps,
  });
  assert.equal(missing.ok, false);
  assert.equal(h.state.outfitSaveCalls, 0);

  const h2 = makeApplyHarness();
  const dup = await advisor.executeSerializedWeatherAlternativeApply({
    alert: makeApplyAlert(h2.morningEntry, {
      available: true,
      garmentIds: ['w-knit-sweater', 'w-tailored-trousers'],
      matchedSavedOutfitId: 'outfit-evening-sibling',
    }),
    ...h2.deps,
  });
  assert.equal(dup.ok, false);
  assert.equal(h2.state.outfitSaveCalls, 0);
});


// ---------------------------------------------------------------------------
// Stage 2.2 pending advisory persistence tests
// ---------------------------------------------------------------------------

const advisoryModel = await import('../pendingWeatherAdvisoryModel.js');

function makeDayDest(day) {
  return makeDestination({ status: 'forecast', dailyByDate: { '2026-12-16': { dateKey: '2026-12-16', ...day } } });
}
const SUNNY_DAY = { weatherCode: 0, tempMinC: 15, tempMaxC: 23, precipitationProbMax: 5, isRainLikely: false };
const RAINY_DAY = { weatherCode: 63, tempMinC: 11, tempMaxC: 15, precipitationProbMax: 85, isRainLikely: true };
const STORM_DAY = { weatherCode: 95, tempMinC: 10, tempMaxC: 14, precipitationProbMax: 95, isRainLikely: true };

function buildPendingFixture() {
  const { planner, morningEntry, eveningEntry } = makePlannerWithEntries();
  const trip = {
    id: 'trip-paris-1',
    items: ['w-knit-sweater', 'w-tailored-trousers', 'w-trench-coat', 'w-ankle-boots', 'w-linen-tank'].map(
      (g, i) => ({ entryId: `p${i}`, source: 'wardrobe', garmentId: g, isPacked: true })
    ),
  };
  const prevDest = makeDayDest(SUNNY_DAY);
  const nextDest = makeDayDest(RAINY_DAY);
  const alerts = advisor.evaluateWeatherAlertsForPlannedOutfits({
    previousDestinations: [prevDest],
    nextDestinations: [nextDest],
    trip,
    outfitPlanner: planner,
    savedOutfits: SAVED_OUTFITS,
    wardrobeItems: SAMPLE_WARDROBE,
  });
  const alert = alerts.find((a) => a.affectedPlanEntryId === morningEntry.entryId);
  return {
    planner, morningEntry, eveningEntry, alert, alerts, nextDest,
    trips: [{ id: 'trip-paris-1', destinations: [nextDest], items: trip.items }],
  };
}

test('13. Pending advisories persist and restore with full content; image URIs and unsafe flags are never stored', async () => {
  const f = buildPendingFixture();
  assert.ok(f.alert);
  const dirty = {
    ...f.alert,
    autoApplyAllowed: true,
    userDecision: 'apply_alternative',
    alternative: {
      ...f.alert.alternative,
      garments: f.alert.alternative.garments.map((g) => ({ ...g, imageUri: 'file:///x.jpg', thumbnailUri: 'file:///t.jpg' })),
    },
  };
  const mem = createMemoryStorage({ [storage.STORAGE_KEYS.OUTFIT_PLANNER]: JSON.stringify(f.planner) });
  assert.equal(await storage.savePendingWeatherAdvisories([dirty], mem), true);
  const raw = await mem.getItem(storage.STORAGE_KEYS.PENDING_WEATHER_ADVISORIES);
  assert.equal(raw.includes('file://'), false);

  const restored = (await storage.loadPendingWeatherAdvisories(mem)).advisories;
  assert.equal(restored.length, 1);
  const r = restored[0];
  assert.equal(r.dedupeKey, f.alert.dedupeKey);
  assert.equal(r.dateKey, '2026-12-16');
  assert.equal(r.affectedPlanEntryId, f.morningEntry.entryId);
  assert.equal(r.weatherEventId, f.alert.weatherEventId);
  assert.deepEqual(r.alternative.garmentIds, f.alert.alternative.garmentIds);
  assert.equal(r.alternative.reason, f.alert.alternative.reason);
  assert.deepEqual(r.originalSuitabilityReasons, f.alert.originalSuitabilityReasons);
  assert.equal(r.autoApplyAllowed, false);
  assert.equal(r.requiresExplicitConfirmation, true);
  assert.equal(r.userDecision, 'pending');
  // Unrelated planner data untouched
  assert.equal(await mem.getItem(storage.STORAGE_KEYS.OUTFIT_PLANNER), JSON.stringify(f.planner));
});

test('14. Corrupted or incompatible stored advisory data is handled safely', async () => {
  const key = storage.STORAGE_KEYS.PENDING_WEATHER_ADVISORIES;
  for (const bad of ['{not json', JSON.stringify([1, 2]), JSON.stringify({ schemaVersion: 99, advisories: [] }), JSON.stringify({ schemaVersion: 1, advisories: 'x' })]) {
    const mem = createMemoryStorage({ [key]: bad });
    const loaded = await storage.loadPendingWeatherAdvisories(mem);
    assert.deepEqual(loaded.advisories, []);
  }
  const mem = createMemoryStorage({
    [key]: JSON.stringify({ schemaVersion: 1, advisories: [null, 5, { dedupeKey: 'only-key' }, { dateKey: 'bad' }], updatedAt: 'nope' }),
  });
  assert.deepEqual((await storage.loadPendingWeatherAdvisories(mem)).advisories, []);
  // A failed write reports false and does not throw
  assert.equal(await storage.savePendingWeatherAdvisories([], createMemoryStorage({}, { failWrites: true })), false);
});

test('15. Restored advisories are kept only when entry, trip/date, live forecast, and event still match', () => {
  const f = buildPendingFixture();
  const base = { advisories: [f.alert], outfitPlanner: f.planner, trips: f.trips, notificationHistory: null };

  assert.equal(advisor.validateRestoredWeatherAdvisories(base).valid.length, 1);

  const reason = (override) => advisor.validateRestoredWeatherAdvisories({ ...base, ...override }).dropped[0]?.reason;

  // Deleted target entry
  assert.equal(
    reason({ outfitPlanner: plannerModel.removeOutfitFromDate(f.planner, '2026-12-16', f.morningEntry.entryId) }),
    'entry_missing'
  );
  // Entry now holds a different outfit
  assert.equal(
    reason({ outfitPlanner: plannerModel.replacePlannedOutfit(f.planner, '2026-12-16', 'outfit-rain-ready', f.morningEntry.entryId) }),
    'entry_changed'
  );
  // Trip deleted / destination removed / date outside the stay
  assert.equal(reason({ trips: [] }), 'trip_missing');
  assert.equal(reason({ trips: [{ ...f.trips[0], destinations: [] }] }), 'trip_invalid');
  assert.equal(
    reason({ trips: [{ ...f.trips[0], destinations: [{ ...f.nextDest, departureDate: '2026-12-15' }] }] }),
    'trip_invalid'
  );
  // Seasonal fallback is never a live advisory
  assert.equal(
    reason({ trips: [{ ...f.trips[0], destinations: [{ ...f.nextDest, weatherSnapshot: { status: 'seasonal_fallback' } }] }] }),
    'forecast_not_live'
  );
  // Previously handled event never reappears
  const handled = advisor.keepOriginalPlannedOutfit({ alert: f.alert, notificationHistory: null, nowIso: '2026-12-12T10:00:00.000Z' });
  assert.equal(reason({ notificationHistory: handled.history }), 'already_handled');
  // Suggested garment deleted from wardrobe
  assert.equal(reason({ wardrobeItems: SAMPLE_WARDROBE.filter((g) => g.id !== f.alert.alternative.garmentIds[0]) }), 'alternative_garment_missing');
  // Input untouched
  assert.equal(base.advisories[0], f.alert);
});

test('16. A superseded forecast drops the stale advisory while the newer event replaces it without duplicates', () => {
  const f = buildPendingFixture();
  const stormDest = makeDayDest(STORM_DAY);
  const stormTrips = [{ ...f.trips[0], destinations: [stormDest] }];

  // Forecast moved from "rain" event to a different (severe) event -> old one superseded
  const check = advisor.validateRestoredWeatherAdvisories({
    advisories: [f.alert], outfitPlanner: f.planner, trips: stormTrips, notificationHistory: null,
  });
  assert.equal(check.valid.length, 0);
  assert.equal(check.dropped[0].reason, 'superseded');

  const stormAlerts = advisor.evaluateWeatherAlertsForPlannedOutfits({
    previousDestinations: [makeDayDest(SUNNY_DAY)],
    nextDestinations: [stormDest],
    trip: { id: 'trip-paris-1', items: stormTrips[0].items },
    outfitPlanner: f.planner,
    savedOutfits: SAVED_OUTFITS,
    wardrobeItems: SAMPLE_WARDROBE,
  });
  const storm = stormAlerts.find((a) => a.affectedPlanEntryId === f.morningEntry.entryId);
  assert.ok(storm);
  const merged = advisor.mergePendingAdvisories([f.alert], [storm]);
  const forEntry = merged.filter((a) => a.affectedPlanEntryId === f.morningEntry.entryId);
  assert.equal(forEntry.length, 1);
  assert.equal(forEntry[0].dedupeKey, storm.dedupeKey);
  // Re-merging the same advisory never duplicates
  assert.equal(advisor.mergePendingAdvisories(merged, [storm]).length, merged.length);
});

test('17. Apply and Keep Original remove the persisted advisory; an older hydration cannot resurrect a decided one', async () => {
  const f = buildPendingFixture();
  const mem = createMemoryStorage();
  const key = storage.STORAGE_KEYS.PENDING_WEATHER_ADVISORIES;
  await storage.savePendingWeatherAdvisories(f.alerts, mem);
  const stored = (await storage.loadPendingWeatherAdvisories(mem)).advisories;
  assert.equal(stored.length, f.alerts.length);

  // Simulated shell: ref-first state + queued writer that saves the LATEST ref value.
  const ref = { list: stored };
  const queue = { current: Promise.resolve() };
  const update = (fn) => {
    ref.list = fn(ref.list);
    return advisor.enqueueSerialTask(queue, async () => {
      await new Promise((r) => setTimeout(r, 3));
      return storage.savePendingWeatherAdvisories(ref.list, mem);
    });
  };

  // Two rapid decisions: Keep Original (history) + removal of the other entry's advisory.
  const keepRes = advisor.keepOriginalPlannedOutfit({ alert: f.alert, notificationHistory: null, nowIso: '2026-12-12T10:00:00.000Z' });
  const p1 = update((l) => advisor.clearPendingAdvisoriesForEntry(l, f.alert.dateKey, f.alert.affectedPlanEntryId));
  const p2 = update((l) => l.filter((a) => a.affectedPlanEntryId !== f.eveningEntry.entryId));
  await Promise.all([p1, p2]);
  assert.deepEqual((await storage.loadPendingWeatherAdvisories(mem)).advisories, []);

  // A late hydration with the stale pre-decision list is re-validated against history.
  const stale = advisor.validateRestoredWeatherAdvisories({
    advisories: stored, outfitPlanner: f.planner, trips: f.trips, notificationHistory: keepRes.history,
  });
  assert.equal(stale.valid.some((a) => a.dedupeKey === f.alert.dedupeKey), false);

  assert.ok(key); // Apply-Alternative advisory cleanup after success is covered by test 10.
});
