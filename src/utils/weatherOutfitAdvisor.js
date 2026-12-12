// Pure, deterministic Weather-Aware Alternative Outfit Advisor for StyleStudio (Stage 2).
// Connects Stage 1 weather-event detection & deduplication with Outfit Planner,
// Suitcase packed-item constraints, and the Local Rule-Based AI Stylist engine.
//
// CRITICAL PRODUCT RULE:
// Never modifies an Outfit Planner entry automatically. Only explicit user
// confirmation (`Apply Alternative`) may update a planned outfit; `Keep Original`
// preserves every field of the original planned entry untouched.

import { normalizeWardrobeCategory } from '../data/wardrobeTaxonomy.js';
import { generateOutfitRecommendations } from './aiStylistEngine.js';
import {
  NOTIFICATION_PROVIDERS,
  NOTIFICATION_RECORD_STATUSES,
  hasActiveNotificationDedupeKey,
  recordNotificationEntry,
} from './notificationHistoryModel.js';
import { NOTIFICATION_CATEGORIES } from './notificationPreferencesModel.js';
import {
  WEATHER_OUTFIT_DECISIONS,
  buildOutfitPlanEntityKey,
  buildWeatherAlertDedupeKey,
  classifyWeatherCondition,
  createWeatherOutfitAlertPayload,
  detectMeaningfulWeatherEvent,
  recordWeatherOutfitDecision,
} from './notificationSchedulerCore.js';
import { buildGarmentSetSignature } from './aiStylistScreenHelper.js';
import { createOutfit, resolveOutfitGarments } from './outfitModel.js';
import {
  getPlannedEntriesForDate,
  hasOutfitPlannedOnDate,
  replacePlannedOutfit,
} from './outfitPlannerModel.js';
import {
  isValidDateKey,
  parseDateKeyToDayNumber,
} from './suitcaseModel.js';
import { getGarmentDisplayTitle } from './wardrobeModel.js';

const RAIN_READY_OUTERWEAR_KEYWORDS = [
  'rain',
  'waterproof',
  'trench',
  'anorak',
  'parka',
  'coat',
  'jacket',
  'windbreaker',
  'leather jacket',
  'bomber',
];

const RAIN_UNSUITABLE_SHOE_KEYWORDS = [
  'sandals',
  'flip flop',
  'espadrille',
  'ballet flats',
  'suede',
  'open toe',
];

const WARM_LAYER_KEYWORDS = [
  'coat',
  'puffer',
  'parka',
  'wool',
  'cashmere',
  'knit',
  'sweater',
  'turtleneck',
  'cardigan',
  'fleece',
  'sweatshirt',
  'hoodie',
  'blazer',
  'jacket',
  'thermal',
];

const HEAVY_WINTER_KEYWORDS = [
  'wool coat',
  'puffer',
  'parka',
  'heavy coat',
  'overcoat',
  'cashmere',
  'turtleneck',
  'fleece',
  'thermal',
  'snow boots',
  'knee-high boots',
];

const SUMMER_LIGHT_KEYWORDS = [
  'tank',
  'camisole',
  'shorts',
  'sandals',
  'sleeveless',
  'crop',
  'linen',
  'slip dress',
];

function isActualLiveSnapshot(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') {
    return false;
  }
  return (
    snapshot.status === 'forecast' || snapshot.status === 'partial_forecast'
  );
}

function getGarmentCorpus(garment) {
  return [
    garment?.title,
    garment?.name,
    garment?.garmentType,
    garment?.subcategory,
    garment?.subCategory,
    garment?.sleeveLength,
    garment?.garmentLength,
    garment?.topLength,
    ...(Array.isArray(garment?.tags) ? garment.tags : []),
    ...(Array.isArray(garment?.styleTags) ? garment.styleTags : []),
  ]
    .filter((v) => typeof v === 'string' && v.trim().length > 0)
    .join(' ')
    .toLowerCase();
}

function getGarmentSeasons(garment) {
  const out = new Set();
  if (typeof garment?.season === 'string' && garment.season.trim()) {
    out.add(garment.season.trim().toLowerCase());
  }
  if (Array.isArray(garment?.seasons)) {
    for (const s of garment.seasons) {
      if (typeof s === 'string' && s.trim()) {
        out.add(s.trim().toLowerCase());
      }
    }
  }
  return out;
}

function hasAnyKeyword(corpus, keywords) {
  return keywords.some((kw) => corpus.includes(kw));
}

function formatShortCity(name) {
  if (typeof name !== 'string' || !name.trim()) {
    return 'Destination';
  }
  return name.split(',')[0].trim();
}

/**
 * Evaluates whether a concrete set of garments is suitable for the updated
 * weather condition and meaningful weather event.
 */
export function evaluateOutfitWeatherSuitability(
  garments = [],
  nextWeather = null,
  weatherEvent = null
) {
  const list = Array.isArray(garments) ? garments.filter(Boolean) : [];
  if (list.length === 0) {
    return {
      suitable: false,
      severity: 'unsuitable',
      mismatchReasons: ['The planned outfit currently has no available garments.'],
    };
  }

  const summary = classifyWeatherCondition(nextWeather);
  const eventTypes = Array.isArray(weatherEvent?.eventTypes)
    ? weatherEvent.eventTypes
    : [];

  const hasRainOuterwear = list.some((g) => {
    const cat = normalizeWardrobeCategory(g.category);
    const corpus = getGarmentCorpus(g);
    return (
      cat === 'outerwear' &&
      (hasAnyKeyword(corpus, RAIN_READY_OUTERWEAR_KEYWORDS) ||
        !corpus.includes('linen'))
    );
  });

  const hasRainUnsuitableShoes = list.some((g) => {
    const cat = normalizeWardrobeCategory(g.category);
    return (
      cat === 'shoes' &&
      hasAnyKeyword(getGarmentCorpus(g), RAIN_UNSUITABLE_SHOE_KEYWORDS)
    );
  });

  const hasWarmLayer = list.some((g) => {
    const cat = normalizeWardrobeCategory(g.category);
    const corpus = getGarmentCorpus(g);
    const seasons = getGarmentSeasons(g);
    return (
      cat === 'outerwear' ||
      hasAnyKeyword(corpus, WARM_LAYER_KEYWORDS) ||
      seasons.has('winter') ||
      g.sleeveLength === 'long'
    );
  });

  const hasColdVulnerablePieces = list.some((g) => {
    const corpus = getGarmentCorpus(g);
    const seasons = getGarmentSeasons(g);
    const isSummerOnly =
      seasons.has('summer') && !seasons.has('winter') && !seasons.has('autumn');
    return (
      isSummerOnly ||
      g.sleeveLength === 'sleeveless' ||
      g.sleeveLength === 'spaghetti_straps' ||
      hasAnyKeyword(corpus, SUMMER_LIGHT_KEYWORDS)
    );
  });

  const hasHeavyWinterPieces = list.some((g) => {
    const cat = normalizeWardrobeCategory(g.category);
    const corpus = getGarmentCorpus(g);
    const seasons = getGarmentSeasons(g);
    const isWinterOnly =
      seasons.has('winter') && !seasons.has('summer') && !seasons.has('spring');
    return (
      isWinterOnly ||
      hasAnyKeyword(corpus, HEAVY_WINTER_KEYWORDS) ||
      (cat === 'outerwear' &&
        (corpus.includes('coat') ||
          corpus.includes('wool') ||
          corpus.includes('puffer')))
    );
  });

  const mismatchReasons = [];

  const isWetEvent =
    summary.isRainy ||
    summary.bucket === 'rain' ||
    summary.bucket === 'storm' ||
    eventTypes.includes('clear_to_rain') ||
    eventTypes.includes('rain_escalated') ||
    eventTypes.includes('severe_thunderstorm') ||
    eventTypes.includes('severe_heavy_rain') ||
    eventTypes.includes('severe_freezing_rain');

  const isColdEvent =
    summary.bucket === 'snow' ||
    (summary.tempMinC !== null && summary.tempMinC <= 9) ||
    eventTypes.some((t) => t.startsWith('temp_drop_')) ||
    eventTypes.includes('to_snow') ||
    eventTypes.includes('severe_extreme_cold') ||
    eventTypes.includes('severe_heavy_snow');

  const isHeatEvent =
    (summary.tempMaxC !== null && summary.tempMaxC >= 27) ||
    eventTypes.some((t) => t.startsWith('temp_rise_')) ||
    eventTypes.includes('severe_extreme_heat');

  if (isWetEvent) {
    if (!hasRainOuterwear) {
      mismatchReasons.push(
        'Planned look has no rain-ready outer layer for wet conditions.'
      );
    }
    if (hasRainUnsuitableShoes) {
      mismatchReasons.push(
        'Planned footwear is not well-suited for rain.'
      );
    }
  }

  if (isColdEvent) {
    if (!hasWarmLayer) {
      mismatchReasons.push(
        'Planned look lacks a warm layer for the drop in temperature.'
      );
    } else if (hasColdVulnerablePieces && !hasRainOuterwear) {
      mismatchReasons.push(
        'Planned look includes lightweight warm-weather pieces for cooler temperatures.'
      );
    }
  }

  if (isHeatEvent && hasHeavyWinterPieces) {
    mismatchReasons.push(
      'Planned look includes heavy or winter-weight pieces for warmer temperatures.'
    );
  }

  return {
    suitable: mismatchReasons.length === 0,
    severity: mismatchReasons.length === 0 ? 'none' : 'unsuitable',
    mismatchReasons,
  };
}

function deriveTargetSeasonForWeather(nextWeather, fallbackSeason = null) {
  const summary = classifyWeatherCondition(nextWeather);
  if (
    summary.bucket === 'snow' ||
    (summary.tempMinC !== null && summary.tempMinC <= 6)
  ) {
    return 'winter';
  }
  if (summary.tempMaxC !== null && summary.tempMaxC >= 26) {
    return 'summer';
  }
  if (summary.isRainy || (summary.tempMaxC !== null && summary.tempMaxC <= 16)) {
    return 'autumn';
  }
  return fallbackSeason || 'spring';
}

function buildAlternativeReason(weatherEvent, nextWeather, packedOnly) {
  const summary = classifyWeatherCondition(nextWeather);
  const scope = packedOnly ? 'from your packed suitcase items' : 'from your wardrobe';

  if (summary.bucket === 'storm' || weatherEvent?.isSevere) {
    return `Selected ${scope} with protective layering for severe weather conditions.`;
  }
  if (summary.isRainy || summary.bucket === 'rain') {
    return `Selected ${scope} with rain-appropriate coverage and footwear.`;
  }
  if (
    summary.bucket === 'snow' ||
    (summary.tempMinC !== null && summary.tempMinC <= 9) ||
    (weatherEvent?.eventTypes || []).some((t) => t.startsWith('temp_drop_'))
  ) {
    return `Selected ${scope} for better warmth in cooler temperatures.`;
  }
  if (
    (summary.tempMaxC !== null && summary.tempMaxC >= 27) ||
    (weatherEvent?.eventTypes || []).some((t) => t.startsWith('temp_rise_'))
  ) {
    return `Selected ${scope} with lighter, breathable pieces for warmer weather.`;
  }
  return `Selected ${scope} to better match the updated forecast.`;
}

/**
 * Generates a complete alternative outfit from real wardrobe items (or strictly
 * packed suitcase wardrobe items on travel dates).
 * Never invents garments or silently pulls unpacked items for travel dates.
 */
export function recommendWeatherAlternativeOutfit({
  entry,
  originalOutfit = null,
  originalGarments = [],
  weatherEvent,
  nextWeather,
  wardrobeItems = [],
  savedOutfits = [],
  trip = null,
  destination = null,
  userStyleProfile = null,
  personalColorProfile = null,
}) {
  const allWardrobe = Array.isArray(wardrobeItems) ? wardrobeItems : [];
  const isTravelConstrained = Boolean(trip && Array.isArray(trip.items));

  let eligibleWardrobe = allWardrobe;
  if (isTravelConstrained) {
    const packedIds = new Set(
      trip.items
        .filter((i) => i && i.source === 'wardrobe' && typeof i.garmentId === 'string')
        .map((i) => i.garmentId)
    );
    eligibleWardrobe = allWardrobe.filter((g) => g && packedIds.has(g.id));
  }

  if (eligibleWardrobe.length === 0) {
    return {
      available: false,
      isTravelConstrained,
      packedOnly: isTravelConstrained,
      reason: isTravelConstrained
        ? 'No packed wardrobe garments are available to build a weather-ready alternative for this trip.'
        : 'No wardrobe garments are available to build a weather-ready alternative.',
    };
  }

  const targetSeason = deriveTargetSeasonForWeather(
    nextWeather,
    entry?.season || originalOutfit?.season || null
  );
  const targetOccasion =
    (typeof entry?.occasion === 'string' && entry.occasion.trim()) ||
    (typeof originalOutfit?.occasion === 'string' && originalOutfit.occasion.trim()) ||
    null;

  const originalSig = buildGarmentSetSignature(
    Array.isArray(originalOutfit?.garmentIds)
      ? originalOutfit.garmentIds
      : originalGarments.map((g) => g.id)
  );

  const stylistResult = generateOutfitRecommendations({
    wardrobeItems: eligibleWardrobe,
    userStyleProfile,
    personalColorProfile,
    occasion: targetOccasion,
    season: targetSeason,
    maxRecommendations: 8,
  });

  const recs = Array.isArray(stylistResult?.recommendations)
    ? stylistResult.recommendations
    : [];
  const wardrobeById = new Map(eligibleWardrobe.map((g) => [g.id, g]));

  let bestCandidate = null;

  for (const rec of recs) {
    const ids = Array.isArray(rec?.garmentIds)
      ? rec.garmentIds.filter((id) => wardrobeById.has(id))
      : [];
    if (ids.length === 0) {
      continue;
    }
    const sig = buildGarmentSetSignature(ids);
    if (!sig || (originalSig && sig === originalSig)) {
      continue;
    }
    const recGarments = ids.map((id) => wardrobeById.get(id)).filter(Boolean);
    const suitability = evaluateOutfitWeatherSuitability(
      recGarments,
      nextWeather,
      weatherEvent
    );
    if (!suitability.suitable) {
      continue;
    }
    bestCandidate = {
      rec,
      garmentIds: ids,
      garments: recGarments,
      signature: sig,
    };
    break;
  }

  if (!bestCandidate) {
    return {
      available: false,
      isTravelConstrained,
      packedOnly: isTravelConstrained,
      reason: isTravelConstrained
        ? 'No suitable weather-ready alternative outfit is currently available from your packed suitcase items.'
        : 'No suitable weather-ready alternative outfit is currently available in your wardrobe.',
    };
  }

  // Reuse an existing saved outfit if its garment set matches exactly.
  const matchingSaved = (Array.isArray(savedOutfits) ? savedOutfits : []).find(
    (o) =>
      o &&
      typeof o.id === 'string' &&
      buildGarmentSetSignature(o.garmentIds) === bestCandidate.signature
  );

  const cityLabel = destination?.destinationName
    ? formatShortCity(destination.destinationName)
    : null;
  const baseName =
    matchingSaved?.name ||
    (cityLabel ? `${cityLabel} Weather-Ready Look` : 'Weather-Ready Alternative');

  return {
    available: true,
    isTravelConstrained,
    packedOnly: isTravelConstrained,
    garmentIds: bestCandidate.garmentIds,
    garments: bestCandidate.garments.map((g) => ({
      id: g.id,
      title: getGarmentDisplayTitle(g),
      category: normalizeWardrobeCategory(g.category) || g.category,
      imageUri: g.imageUri || null,
      thumbnailUri: g.thumbnailUri || null,
      mainColor: g.mainColor || null,
    })),
    matchedSavedOutfitId: matchingSaved ? matchingSaved.id : null,
    suggestedName: baseName,
    styleId: bestCandidate.rec.styleId || originalOutfit?.styleId || null,
    occasion: targetOccasion || bestCandidate.rec.occasion || '',
    season: targetSeason,
    score:
      typeof bestCandidate.rec.overallScore === 'number'
        ? bestCandidate.rec.overallScore
        : 0,
    reason: buildAlternativeReason(weatherEvent, nextWeather, isTravelConstrained),
  };
}

function resolveDaySnapshotPair(prevDest, nextDest, dateKey) {
  const prevSnap = prevDest?.weatherSnapshot || null;
  const nextSnap = nextDest?.weatherSnapshot || null;

  if (!isActualLiveSnapshot(nextSnap)) {
    return null;
  }

  const nextDaily =
    nextSnap.dailyByDate && typeof nextSnap.dailyByDate === 'object'
      ? nextSnap.dailyByDate[dateKey] || null
      : null;
  const prevDaily =
    isActualLiveSnapshot(prevSnap) &&
    prevSnap.dailyByDate &&
    typeof prevSnap.dailyByDate === 'object'
      ? prevSnap.dailyByDate[dateKey] || null
      : null;

  // If the destination is partial_forecast and this specific date has no daily
  // record, it is outside the live forecast window (seasonal estimate) -> skip!
  if (
    nextSnap.status === 'partial_forecast' &&
    !nextDaily &&
    nextSnap.dailyByDate &&
    Object.keys(nextSnap.dailyByDate).length > 0
  ) {
    return null;
  }

  const nextDay = nextDaily
    ? { ...nextDaily, status: 'forecast' }
    : nextSnap;
  const prevDay = prevDaily
    ? { ...prevDaily, status: 'forecast' }
    : isActualLiveSnapshot(prevSnap)
      ? prevSnap
      : null;

  return { prevDay, nextDay };
}

function getPlannedDatesInRange(outfitPlanner, arrivalDate, departureDate) {
  const start = parseDateKeyToDayNumber(arrivalDate);
  const end = parseDateKeyToDayNumber(departureDate);
  if (start === null || end === null || end < start) {
    return [];
  }
  const map = outfitPlanner?.entriesByDate;
  if (!map || typeof map !== 'object') {
    return [];
  }
  return Object.keys(map)
    .filter((dateKey) => {
      if (!isValidDateKey(dateKey)) return false;
      const dayNum = parseDateKeyToDayNumber(dateKey);
      return dayNum !== null && dayNum >= start && dayNum <= end;
    })
    .sort();
}

/**
 * Evaluates refreshed destination weather against planned outfits in
 * `outfitPlanner`, returning user-approvable Weather-to-Outfit alerts.
 *
 * Guarantees:
 * - Ignores seasonal_fallback and unavailable snapshots.
 * - Ignores minor forecast jitter via Stage 1 `detectMeaningfulWeatherEvent`.
 * - Suppresses duplicate events already present in `notificationHistory`.
 * - Only raises alerts when a planned outfit is actually unsuitable.
 * - Respects packed-item constraints on travel dates.
 * - NEVER mutates `outfitPlanner`, `trip`, `savedOutfits`, or `notificationHistory`.
 */
export function evaluateWeatherAlertsForPlannedOutfits({
  previousDestinations = [],
  nextDestinations = [],
  trip = null,
  outfitPlanner = null,
  savedOutfits = [],
  wardrobeItems = [],
  userStyleProfile = null,
  personalColorProfile = null,
  notificationHistory = null,
}) {
  const prevById = new Map();
  for (const d of Array.isArray(previousDestinations) ? previousDestinations : []) {
    if (d && typeof d.destinationId === 'string') {
      prevById.set(d.destinationId, d);
    }
  }

  const outfitsById = new Map(
    (Array.isArray(savedOutfits) ? savedOutfits : [])
      .filter((o) => o && typeof o.id === 'string')
      .map((o) => [o.id, o])
  );

  const alerts = [];

  for (const nextDest of Array.isArray(nextDestinations) ? nextDestinations : []) {
    if (!nextDest || typeof nextDest.destinationId !== 'string') {
      continue;
    }
    const prevDest = prevById.get(nextDest.destinationId) || null;
    const plannedDates = getPlannedDatesInRange(
      outfitPlanner,
      nextDest.arrivalDate,
      nextDest.departureDate
    );

    for (const dateKey of plannedDates) {
      const pair = resolveDaySnapshotPair(prevDest, nextDest, dateKey);
      if (!pair) {
        continue;
      }

      const weatherEvent = detectMeaningfulWeatherEvent(pair.prevDay, pair.nextDay);
      if (!weatherEvent) {
        continue;
      }

      const entries = getPlannedEntriesForDate(outfitPlanner, dateKey);
      for (const entry of entries) {
        const eventIdForEntry = `${weatherEvent.weatherEventId}__${entry.entryId}`;
        const dedupeKey = buildWeatherAlertDedupeKey({
          destinationId: nextDest.destinationId,
          dateKey,
          weatherEventId: eventIdForEntry,
        });

        if (hasActiveNotificationDedupeKey(notificationHistory, dedupeKey)) {
          continue;
        }

        const originalOutfit = outfitsById.get(entry.outfitId) || null;
        if (!originalOutfit) {
          continue;
        }

        const resolvedOriginal = resolveOutfitGarments(
          originalOutfit,
          wardrobeItems
        );
        const originalGarments = resolvedOriginal.garments || [];
        const suitability = evaluateOutfitWeatherSuitability(
          originalGarments,
          pair.nextDay,
          weatherEvent
        );

        if (suitability.suitable) {
          continue;
        }

        const alternative = recommendWeatherAlternativeOutfit({
          entry,
          originalOutfit,
          originalGarments,
          weatherEvent,
          nextWeather: pair.nextDay,
          wardrobeItems,
          savedOutfits,
          trip,
          destination: nextDest,
          userStyleProfile,
          personalColorProfile,
        });

        const basePayload = createWeatherOutfitAlertPayload({
          destinationId: nextDest.destinationId,
          destinationName: nextDest.destinationName,
          dateKey,
          previousWeather: pair.prevDay,
          nextWeather: pair.nextDay,
          affectedPlanEntryId: entry.entryId,
          affectedOutfitId: entry.outfitId,
          suggestedAlternativeOutfitId: alternative.matchedSavedOutfitId || null,
          weatherEventId: eventIdForEntry,
        });

        if (!basePayload) {
          continue;
        }

        alerts.push({
          ...basePayload,
          entityKey: buildOutfitPlanEntityKey(dateKey, entry.entryId),
          tripId: trip?.id || null,
          isForecastLive: true,
          weatherEventType: weatherEvent.weatherEventId,
          changeReasons: weatherEvent.reasons,
          changeSummary: weatherEvent.reasons.join('. ') + '.',
          originalOutfitName: entry.planTitle || originalOutfit.name || 'Planned Outfit',
          originalSuitabilityReasons: suitability.mismatchReasons,
          alternative,
        });
      }
    }
  }

  return alerts;
}

/**
 * Applies an explicitly approved alternative outfit to the affected Planner
 * entry ONLY. Preserves planTitle, dateKey, note, occasion, season, and all
 * sibling entries without creating duplicates.
 */
export function applyWeatherAlternativeToPlanner({
  outfitPlanner,
  alert,
  replacementOutfitId,
  notificationHistory = null,
  nowIso = new Date().toISOString(),
}) {
  if (!alert || !alert.dateKey || !alert.affectedPlanEntryId || !replacementOutfitId) {
    return {
      ok: false,
      planner: null,
      history: null,
      decisionPayload: null,
      error: 'Missing required alert or replacement outfit details.',
    };
  }

  const updatedPlanner = replacePlannedOutfit(
    outfitPlanner,
    alert.dateKey,
    replacementOutfitId,
    alert.affectedPlanEntryId
  );

  if (!updatedPlanner) {
    return {
      ok: false,
      planner: null,
      history: null,
      decisionPayload: null,
      error:
        'Could not update the planned outfit (the alternative may already be planned on this date).',
    };
  }

  const decisionPayload = recordWeatherOutfitDecision(
    {
      ...alert,
      suggestedAlternativeOutfitId: replacementOutfitId,
    },
    WEATHER_OUTFIT_DECISIONS.APPLY_ALTERNATIVE
  );

  const nextHistory = recordNotificationEntry(
    notificationHistory,
    {
      category: NOTIFICATION_CATEGORIES.WEATHER_ALERTS,
      dedupeKey: alert.dedupeKey,
      entityKey: alert.entityKey || buildOutfitPlanEntityKey(alert.dateKey, alert.affectedPlanEntryId),
      provider: NOTIFICATION_PROVIDERS.IN_APP,
      status: NOTIFICATION_RECORD_STATUSES.DELIVERED,
      deliveredAt: nowIso,
      weatherEventId: alert.weatherEventId,
      userDecision: WEATHER_OUTFIT_DECISIONS.APPLY_ALTERNATIVE,
    },
    nowIso
  );

  return {
    ok: true,
    planner: updatedPlanner,
    history: nextHistory,
    decisionPayload,
    error: null,
  };
}

/**
 * Records explicit user `Keep Original` decision, leaving `outfitPlanner`
 * 100% untouched and suppressing repeated prompts for the same weather event.
 */
export function keepOriginalPlannedOutfit({
  alert,
  notificationHistory = null,
  nowIso = new Date().toISOString(),
}) {
  if (!alert || !alert.dedupeKey) {
    return {
      ok: false,
      history: null,
      decisionPayload: null,
    };
  }

  const decisionPayload = recordWeatherOutfitDecision(
    alert,
    WEATHER_OUTFIT_DECISIONS.KEEP_ORIGINAL
  );

  const nextHistory = recordNotificationEntry(
    notificationHistory,
    {
      category: NOTIFICATION_CATEGORIES.WEATHER_ALERTS,
      dedupeKey: alert.dedupeKey,
      entityKey:
        alert.entityKey ||
        (alert.dateKey && alert.affectedPlanEntryId
          ? buildOutfitPlanEntityKey(alert.dateKey, alert.affectedPlanEntryId)
          : null),
      provider: NOTIFICATION_PROVIDERS.IN_APP,
      status: NOTIFICATION_RECORD_STATUSES.DELIVERED,
      deliveredAt: nowIso,
      weatherEventId: alert.weatherEventId,
      userDecision: WEATHER_OUTFIT_DECISIONS.KEEP_ORIGINAL,
    },
    nowIso
  );

  return {
    ok: true,
    history: nextHistory,
    decisionPayload,
  };
}

/**
 * Runs `taskFn` after every previously queued task on `queueHolder.current`
 * (a ref-like `{ current: Promise }`). A rejected earlier task never blocks later
 * ones, and `queueHolder.current` always stays a non-rejecting promise.
 * Returns a promise for this task's own result (rejecting if the task throws).
 */
export function enqueueSerialTask(queueHolder, taskFn) {
  const previous =
    queueHolder && queueHolder.current ? queueHolder.current : Promise.resolve();
  const task = previous.catch(() => undefined).then(() => taskFn());
  queueHolder.current = task.then(
    () => undefined,
    () => undefined
  );
  return task;
}

/**
 * Removes all pending weather advisories targeting a specific (dateKey, entryId)
 * pair — or all advisories on dateKey when entryId is omitted — while keeping
 * advisories for sibling entries and other dates untouched.
 */
export function clearPendingAdvisoriesForEntry(
  advisories = [],
  dateKey,
  entryId = null
) {
  if (!Array.isArray(advisories) || !dateKey) {
    return Array.isArray(advisories) ? advisories : [];
  }
  return advisories.filter(
    (item) =>
      !(
        item &&
        item.dateKey === dateKey &&
        (!entryId || item.affectedPlanEntryId === entryId)
      )
  );
}

/**
 * Executes an explicit user-confirmed "Apply Alternative" flow with:
 * 1. Pre-validation against the latest Planner state (target entry exists,
 *    no duplicate outfit on the same date) BEFORE creating any saved outfit.
 * 2. Reuse of an already-saved matching outfit when present.
 * 3. Rollback-safe persistence: if a new outfit is created and Planner
 *    persistence fails, the newly created outfit is rolled back without
 *    touching any pre-existing saved outfits, and rollback errors are surfaced.
 * 4. State commits happen ONLY after persistence succeeds.
 *
 * Designed to run inside the serialized Planner write queue so stale Planner
 * snapshots can never overwrite newer mutations.
 */
export async function executeSerializedWeatherAlternativeApply({
  alert,
  getLatestPlanner,
  getLatestSavedOutfits,
  getLatestNotificationHistory,
  saveOutfits,
  savePlanner,
  commitOutfits,
  commitPlanner,
  commitNotificationHistory,
  clearAdvisoriesForTarget,
  nowIso = new Date().toISOString(),
}) {
  if (!alert || !alert.alternative || !alert.alternative.available) {
    return {
      ok: false,
      error: 'No suitable alternative outfit is available to apply.',
      createdOutfitId: null,
      rolledBackOutfit: false,
    };
  }

  const latestPlanner = getLatestPlanner();
  const latestOutfits = Array.isArray(getLatestSavedOutfits())
    ? getLatestSavedOutfits()
    : [];
  const latestHistory = getLatestNotificationHistory();

  // 1. Pre-validate target entry still exists in latest Planner state.
  const dateEntries = getPlannedEntriesForDate(latestPlanner, alert.dateKey);
  const targetEntry = dateEntries.find(
    (e) => e && e.entryId === alert.affectedPlanEntryId
  );
  if (!targetEntry) {
    return {
      ok: false,
      error:
        'This planned outfit entry is no longer on the selected date. Your plan is unchanged.',
      createdOutfitId: null,
      rolledBackOutfit: false,
    };
  }

  // 2. Resolve existing matching outfit or prepare a new pure outfit candidate
  //    (without mutating savedOutfits state yet).
  const altSig = buildGarmentSetSignature(alert.alternative.garmentIds);
  const existingById = alert.alternative.matchedSavedOutfitId
    ? latestOutfits.find((o) => o && o.id === alert.alternative.matchedSavedOutfitId)
    : null;
  const existingBySig =
    !existingById && altSig
      ? latestOutfits.find(
          (o) => o && buildGarmentSetSignature(o.garmentIds) === altSig
        )
      : null;
  const reusedOutfit = existingById || existingBySig || null;

  let createdOutfit = null;
  let replacementOutfitId = reusedOutfit ? reusedOutfit.id : null;

  if (replacementOutfitId) {
    if (
      hasOutfitPlannedOnDate(latestPlanner, alert.dateKey, replacementOutfitId, {
        excludeEntryId: alert.affectedPlanEntryId,
      })
    ) {
      return {
        ok: false,
        error:
          'This alternative outfit is already planned for another slot on this date.',
        createdOutfitId: null,
        rolledBackOutfit: false,
      };
    }
  } else {
    createdOutfit = createOutfit({
      name: alert.alternative.suggestedName || 'Weather-Ready Alternative',
      garmentIds: alert.alternative.garmentIds,
      styleId: alert.alternative.styleId || null,
      occasion: alert.alternative.occasion || '',
      season: alert.alternative.season || null,
      notes: alert.alternative.reason || '',
    });
    if (!createdOutfit || !createdOutfit.id) {
      return {
        ok: false,
        error:
          'Could not prepare the alternative outfit. Your original plan is unchanged.',
        createdOutfitId: null,
        rolledBackOutfit: false,
      };
    }
    replacementOutfitId = createdOutfit.id;
  }

  // 3. Compute the updated Planner & notification history purely before any I/O.
  const applyResult = applyWeatherAlternativeToPlanner({
    outfitPlanner: latestPlanner,
    alert,
    replacementOutfitId,
    notificationHistory: latestHistory,
    nowIso,
  });

  if (!applyResult.ok || !applyResult.planner) {
    return {
      ok: false,
      error:
        applyResult.error ||
        'Could not update your planned outfit. Your original plan is unchanged.',
      createdOutfitId: null,
      rolledBackOutfit: false,
    };
  }

  // 4. Persist newly created outfit (if any) BEFORE persisting Planner,
  //    with explicit rollback of ONLY the newly created outfit if Planner save fails.
  let nextOutfits = null;
  if (createdOutfit) {
    // Re-read the latest outfit list immediately before writing so a concurrent
    // outfit save is never overwritten by a stale snapshot.
    const freshBeforeSave = Array.isArray(getLatestSavedOutfits())
      ? getLatestSavedOutfits()
      : latestOutfits;
    nextOutfits = [
      createdOutfit,
      ...freshBeforeSave.filter((o) => o && o.id !== createdOutfit.id),
    ];
    let outfitSaved = false;
    try {
      outfitSaved = Boolean(await saveOutfits(nextOutfits));
    } catch {
      outfitSaved = false;
    }
    if (!outfitSaved) {
      return {
        ok: false,
        error:
          'Could not save the alternative outfit. Your original plan is unchanged.',
        createdOutfitId: null,
        rolledBackOutfit: false,
      };
    }
  }

  let plannerSaved = false;
  try {
    plannerSaved = Boolean(await savePlanner(applyResult.planner));
  } catch {
    plannerSaved = false;
  }

  if (!plannerSaved) {
    if (createdOutfit) {
      // Roll back ONLY the newly created outfit; never delete pre-existing outfits.
      let rolledBack = false;
      try {
        // Roll back by re-saving the CURRENT committed list (which never contains
        // the draft outfit). Pre-existing and concurrently added outfits are kept;
        // only the draft outfit disappears from storage.
        const currentCommitted = (
          Array.isArray(getLatestSavedOutfits()) ? getLatestSavedOutfits() : latestOutfits
        ).filter((o) => o && o.id !== createdOutfit.id);
        rolledBack = Boolean(await saveOutfits(currentCommitted));
      } catch {
        rolledBack = false;
      }
      if (!rolledBack) {
        return {
          ok: false,
          error:
            'Could not save the updated plan, and cleanup of the draft alternative outfit did not complete. Your original plan is preserved.',
          createdOutfitId: createdOutfit.id,
          rolledBackOutfit: false,
          rollbackFailed: true,
        };
      }
      return {
        ok: false,
        error:
          'Could not save the updated plan right now. Your original outfit is preserved.',
        createdOutfitId: null,
        rolledBackOutfit: true,
      };
    }

    return {
      ok: false,
      error:
        'Could not save the updated plan right now. Your original outfit is preserved.',
      createdOutfitId: null,
      rolledBackOutfit: false,
    };
  }

  // 5. Commit in-memory/React state ONLY after persistence has succeeded.
  if (createdOutfit && nextOutfits && typeof commitOutfits === 'function') {
    commitOutfits(nextOutfits, createdOutfit);
  }
  if (typeof commitPlanner === 'function') {
    commitPlanner(applyResult.planner);
  }
  if (applyResult.history && typeof commitNotificationHistory === 'function') {
    commitNotificationHistory(applyResult.history);
  }
  if (typeof clearAdvisoriesForTarget === 'function') {
    clearAdvisoriesForTarget(alert.dateKey, alert.affectedPlanEntryId);
  }

  return {
    ok: true,
    error: null,
    createdOutfitId: createdOutfit ? createdOutfit.id : null,
    rolledBackOutfit: false,
  };
}


/**
 * Merges newly detected advisories into the pending list. An incoming advisory
 * replaces any older pending advisory for the same destination, date and
 * planned entry (a newer forecast supersedes the older event), and duplicates
 * by dedupeKey are collapsed with the incoming one winning.
 */
export function mergePendingAdvisories(existing = [], incoming = []) {
  const inc = Array.isArray(incoming) ? incoming.filter(Boolean) : [];
  const triple = (a) =>
    `${a.destinationId}|${a.dateKey}|${a.affectedPlanEntryId}`;
  const incomingTriples = new Set(inc.map(triple));
  const byKey = new Map();
  for (const a of Array.isArray(existing) ? existing : []) {
    if (a && !incomingTriples.has(triple(a))) {
      byKey.set(a.dedupeKey, a);
    }
  }
  for (const a of inc) {
    byKey.set(a.dedupeKey, a);
  }
  return [...byKey.values()];
}

/**
 * Validates restored/pending advisories against current app state. An advisory
 * is kept only if: it was not already handled (notification history), its
 * planned entry still exists with the same outfit, its trip/destination/date is
 * still valid, the destination still has a live forecast for that date whose
 * meaningful event is the SAME event (not superseded), and (when wardrobe is
 * provided) every suggested garment still exists. Never mutates any input.
 */
export function validateRestoredWeatherAdvisories({
  advisories = [],
  outfitPlanner = null,
  trips = [],
  notificationHistory = null,
  wardrobeItems = null,
}) {
  const valid = [];
  const dropped = [];
  const tripList = Array.isArray(trips) ? trips : [];
  const wardrobeIds = Array.isArray(wardrobeItems)
    ? new Set(wardrobeItems.filter((g) => g && g.id).map((g) => g.id))
    : null;

  for (const a of Array.isArray(advisories) ? advisories : []) {
    const drop = (reason) => dropped.push({ dedupeKey: a?.dedupeKey, reason });
    if (!a || !a.dedupeKey) {
      drop('malformed');
      continue;
    }
    if (hasActiveNotificationDedupeKey(notificationHistory, a.dedupeKey)) {
      drop('already_handled');
      continue;
    }

    const entry = getPlannedEntriesForDate(outfitPlanner, a.dateKey).find(
      (e) => e && e.entryId === a.affectedPlanEntryId
    );
    if (!entry) {
      drop('entry_missing');
      continue;
    }
    if (a.affectedOutfitId && entry.outfitId !== a.affectedOutfitId) {
      drop('entry_changed');
      continue;
    }

    const candidateTrips = a.tripId
      ? tripList.filter((t) => t && t.id === a.tripId)
      : tripList;
    if (candidateTrips.length === 0) {
      drop('trip_missing');
      continue;
    }
    let dest = null;
    for (const t of candidateTrips) {
      const found = (Array.isArray(t.destinations) ? t.destinations : []).find(
        (d) => d && d.destinationId === a.destinationId
      );
      if (found) {
        dest = found;
        break;
      }
    }
    const day = parseDateKeyToDayNumber(a.dateKey);
    const start = dest ? parseDateKeyToDayNumber(dest.arrivalDate) : null;
    const end = dest ? parseDateKeyToDayNumber(dest.departureDate) : null;
    if (
      !dest ||
      day === null ||
      start === null ||
      end === null ||
      day < start ||
      day > end
    ) {
      drop('trip_invalid');
      continue;
    }

    const pair = resolveDaySnapshotPair(null, dest, a.dateKey);
    if (!pair) {
      drop('forecast_not_live');
      continue;
    }
    const event = detectMeaningfulWeatherEvent(a.previousWeather, pair.nextDay);
    if (!event || `${event.weatherEventId}__${a.affectedPlanEntryId}` !== a.weatherEventId) {
      drop('superseded');
      continue;
    }

    if (
      wardrobeIds &&
      a.alternative &&
      a.alternative.available &&
      (a.alternative.garmentIds || []).some((id) => !wardrobeIds.has(id))
    ) {
      drop('alternative_garment_missing');
      continue;
    }
    valid.push(a);
  }

  return { valid, dropped };
}