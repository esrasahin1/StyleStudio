// Pure, deterministic Weather Change Approval helper for StyleStudio's
// Multi-Destination Suitcase feature (Phase 3A).
// Compares refreshed destination weather snapshots, distinguishes Initial
// Weather Alerts from Material Weather Changes, and recommends real items
// from My Wardrobe for explicit user approval — NEVER mutating packing items.

import { normalizeWardrobeCategory } from '../data/wardrobeTaxonomy.js';
import { getGarmentDisplayTitle } from './wardrobeModel.js';
import { RAIN_PROBABILITY_THRESHOLD } from './suitcaseWeatherService.js';

export const WEATHER_ALERT_TYPES = {
  INITIAL_ALERT: 'initial_alert',
  WEATHER_CHANGE: 'weather_change',
};

export const WEATHER_TRIGGER_TYPES = {
  RAIN: 'rain',
  COLD: 'cold',
  HEAT: 'heat',
};

export const WEATHER_APPROVAL_ACTIONS = {
  ADD_ITEM: 'add_item',
  REPLACE_ITEM: 'replace_item',
  ADD_CUSTOM: 'add_custom',
  KEEP_CURRENT: 'keep_current',
};

export const PRECIP_INCREASE_THRESHOLD = 25;
export const TEMP_CHANGE_THRESHOLD_C = 5;
export const INITIAL_COLD_MIN_THRESHOLD_C = 5;
export const INITIAL_HEAT_MAX_THRESHOLD_C = 28;

const CLIMATE_BAND_RANK = {
  freezing: 0,
  cold: 1,
  mild: 2,
  warm: 3,
  hot: 4,
};

const RAIN_GARMENT_KEYWORDS = [
  'waterproof',
  'rain',
  'trench',
  'anorak',
  'parka',
  'leather jacket',
  'bomber',
  'ankle boots',
  'knee-high boots',
  'boots',
];

const COLD_GARMENT_KEYWORDS = [
  'wool coat',
  'puffer',
  'parka',
  'coat',
  'cashmere',
  'knit',
  'sweater',
  'turtleneck',
  'fleece',
  'sweatshirt',
  'thermal',
  'boots',
  'scarf',
  'gloves',
];

const HEAT_GARMENT_KEYWORDS = [
  'linen',
  'tank',
  'camisole',
  't-shirt',
  'tee',
  'shorts',
  'sandals',
  'slip dress',
  'maxi dress',
  'sleeveless',
  'sunglasses',
  'hat',
];

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

/**
 * Returns true only for snapshots backed by actual Open-Meteo forecast data
 * ('forecast' or 'partial_forecast'). Excludes 'seasonal_fallback',
 * 'unavailable', and null snapshots.
 */
export function isActualForecastSnapshot(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') {
    return false;
  }
  return (
    snapshot.status === 'forecast' || snapshot.status === 'partial_forecast'
  );
}

function getClimateBandRank(band) {
  return Object.prototype.hasOwnProperty.call(CLIMATE_BAND_RANK, band)
    ? CLIMATE_BAND_RANK[band]
    : null;
}

function formatTempRange(snapshot) {
  const hasMin = isFiniteNumber(snapshot?.tempMinC);
  const hasMax = isFiniteNumber(snapshot?.tempMaxC);
  if (hasMin && hasMax) {
    return `${Math.round(snapshot.tempMinC)}–${Math.round(snapshot.tempMaxC)}°C`;
  }
  if (hasMax) return `${Math.round(snapshot.tempMaxC)}°C`;
  if (hasMin) return `${Math.round(snapshot.tempMinC)}°C`;
  return '';
}

/**
 * Evaluates a single destination's previous vs. refreshed weather snapshot.
 * Returns null if the refreshed snapshot is unavailable/seasonal or if no
 * material change / notable initial condition occurred.
 */
export function evaluateDestinationWeatherChange(
  previousSnapshot,
  nextSnapshot
) {
  // Never raise alerts for failed/unavailable refreshes or seasonal estimates.
  if (!isActualForecastSnapshot(nextSnapshot)) {
    return null;
  }

  const nextRain =
    Boolean(nextSnapshot.isRainLikely) ||
    (isFiniteNumber(nextSnapshot.precipitationProbMax) &&
      nextSnapshot.precipitationProbMax >= RAIN_PROBABILITY_THRESHOLD);
  const nextRank = getClimateBandRank(nextSnapshot.climateBand);
  const tempRange = formatTempRange(nextSnapshot);

  // Case 1: Initial Weather Alert (no previous actual forecast to compare against).
  if (!isActualForecastSnapshot(previousSnapshot)) {
    const triggers = [];
    const clauses = [];

    if (nextRain) {
      triggers.push(WEATHER_TRIGGER_TYPES.RAIN);
      const probText = isFiniteNumber(nextSnapshot.precipitationProbMax)
        ? ` (${Math.round(nextSnapshot.precipitationProbMax)}% chance)`
        : '';
      clauses.push(`rain is likely during your stay${probText}`);
    }

    const isNotableCold =
      nextSnapshot.climateBand === 'freezing' ||
      nextSnapshot.climateBand === 'cold' ||
      (isFiniteNumber(nextSnapshot.tempMinC) &&
        nextSnapshot.tempMinC <= INITIAL_COLD_MIN_THRESHOLD_C);

    if (isNotableCold) {
      triggers.push(WEATHER_TRIGGER_TYPES.COLD);
      clauses.push(
        `cold temperatures are forecast${tempRange ? ` (${tempRange})` : ''}`
      );
    }

    const isNotableHeat =
      nextSnapshot.climateBand === 'hot' ||
      (isFiniteNumber(nextSnapshot.tempMaxC) &&
        nextSnapshot.tempMaxC >= INITIAL_HEAT_MAX_THRESHOLD_C);

    if (isNotableHeat) {
      triggers.push(WEATHER_TRIGGER_TYPES.HEAT);
      clauses.push(
        `warm to hot temperatures are forecast${tempRange ? ` (${tempRange})` : ''}`
      );
    }

    if (triggers.length === 0) {
      return null;
    }

    const sentence =
      clauses[0].charAt(0).toUpperCase() +
      clauses[0].slice(1) +
      (clauses.length > 1 ? ` and ${clauses.slice(1).join(', ')}` : '') +
      '.';

    return {
      alertType: WEATHER_ALERT_TYPES.INITIAL_ALERT,
      triggerType: triggers[0],
      triggers,
      changeDescription: sentence,
    };
  }

  // Case 2: Material Weather Change comparing two actual forecast snapshots.
  const triggers = [];
  const clauses = [];

  const prevRain = Boolean(previousSnapshot.isRainLikely);
  const prevPrecip = isFiniteNumber(previousSnapshot.precipitationProbMax)
    ? previousSnapshot.precipitationProbMax
    : null;
  const nextPrecip = isFiniteNumber(nextSnapshot.precipitationProbMax)
    ? nextSnapshot.precipitationProbMax
    : null;

  const rainFlippedOn = !prevRain && nextRain;
  const precipJumpedAcrossThreshold =
    prevPrecip !== null &&
    nextPrecip !== null &&
    nextPrecip >= RAIN_PROBABILITY_THRESHOLD &&
    nextPrecip - prevPrecip >= PRECIP_INCREASE_THRESHOLD;

  if (rainFlippedOn || precipJumpedAcrossThreshold) {
    triggers.push(WEATHER_TRIGGER_TYPES.RAIN);
    const detail =
      nextPrecip !== null
        ? ` (${Math.round(nextPrecip)}% chance)`
        : '';
    clauses.push(`rain is now more likely during your stay${detail}`);
  }

  const prevMin = isFiniteNumber(previousSnapshot.tempMinC)
    ? previousSnapshot.tempMinC
    : null;
  const nextMin = isFiniteNumber(nextSnapshot.tempMinC)
    ? nextSnapshot.tempMinC
    : null;
  const prevMax = isFiniteNumber(previousSnapshot.tempMaxC)
    ? previousSnapshot.tempMaxC
    : null;
  const nextMax = isFiniteNumber(nextSnapshot.tempMaxC)
    ? nextSnapshot.tempMaxC
    : null;
  const prevRank = getClimateBandRank(previousSnapshot.climateBand);

  const tempDroppedMaterially =
    prevMin !== null &&
    nextMin !== null &&
    prevMin - nextMin >= TEMP_CHANGE_THRESHOLD_C;
  const bandShiftedColder =
    prevRank !== null &&
    nextRank !== null &&
    ((nextRank < prevRank && nextRank <= CLIMATE_BAND_RANK.cold) ||
      prevRank - nextRank >= 2);

  if (tempDroppedMaterially || bandShiftedColder) {
    triggers.push(WEATHER_TRIGGER_TYPES.COLD);
    const detail =
      prevMin !== null && nextMin !== null
        ? ` (lows shifted from ${Math.round(prevMin)}°C to ${Math.round(nextMin)}°C)`
        : tempRange
          ? ` (${tempRange})`
          : '';
    clauses.push(`temperatures dropped noticeably${detail}`);
  }

  const tempRoseMaterially =
    prevMax !== null &&
    nextMax !== null &&
    nextMax - prevMax >= TEMP_CHANGE_THRESHOLD_C;
  const bandShiftedWarmer =
    prevRank !== null &&
    nextRank !== null &&
    ((nextRank > prevRank && nextRank >= CLIMATE_BAND_RANK.warm) ||
      nextRank - prevRank >= 2);

  if (tempRoseMaterially || bandShiftedWarmer) {
    triggers.push(WEATHER_TRIGGER_TYPES.HEAT);
    const detail =
      prevMax !== null && nextMax !== null
        ? ` (highs rose from ${Math.round(prevMax)}°C to ${Math.round(nextMax)}°C)`
        : tempRange
          ? ` (${tempRange})`
          : '';
    clauses.push(`temperatures rose noticeably${detail}`);
  }

  if (triggers.length === 0) {
    return null;
  }

  const sentence =
    clauses[0].charAt(0).toUpperCase() +
    clauses[0].slice(1) +
    (clauses.length > 1 ? ` and ${clauses.slice(1).join(', ')}` : '') +
    '.';

  return {
    alertType: WEATHER_ALERT_TYPES.WEATHER_CHANGE,
    triggerType: triggers[0],
    triggers,
    changeDescription: sentence,
  };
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
  const set = new Set();
  if (typeof garment?.season === 'string' && garment.season.trim()) {
    set.add(garment.season.trim().toLowerCase());
  }
  if (Array.isArray(garment?.seasons)) {
    for (const s of garment.seasons) {
      if (typeof s === 'string' && s.trim()) {
        set.add(s.trim().toLowerCase());
      }
    }
  }
  return set;
}

function scoreGarmentForTrigger(garment, triggerType) {
  const category = normalizeWardrobeCategory(garment?.category);
  if (!category) {
    return -100;
  }
  const corpus = getGarmentCorpus(garment);
  const seasons = getGarmentSeasons(garment);
  let score = 0;

  if (triggerType === WEATHER_TRIGGER_TYPES.RAIN) {
    if (category === 'outerwear') score += 20;
    else if (category === 'shoes') score += 12;
    else return -50;

    for (const kw of RAIN_GARMENT_KEYWORDS) {
      if (corpus.includes(kw)) score += 15;
    }
    if (corpus.includes('sandals') || corpus.includes('ballet flats')) {
      score -= 25;
    }
    if (seasons.has('autumn') || seasons.has('winter') || seasons.has('spring')) {
      score += 4;
    }
    return score;
  }

  if (triggerType === WEATHER_TRIGGER_TYPES.COLD) {
    if (category === 'outerwear') score += 22;
    else if (category === 'tops') score += 14;
    else if (category === 'accessories') score += 8;
    else if (category === 'shoes') score += 8;
    else return -50;

    for (const kw of COLD_GARMENT_KEYWORDS) {
      if (corpus.includes(kw)) score += 12;
    }
    if (seasons.has('winter')) score += 14;
    else if (seasons.has('autumn')) score += 6;
    if (seasons.has('summer') && !seasons.has('winter')) score -= 18;
    if (garment?.sleeveLength === 'long') score += 6;
    if (
      garment?.sleeveLength === 'sleeveless' ||
      garment?.sleeveLength === 'spaghetti_straps'
    ) {
      score -= 18;
    }
    return score;
  }

  if (triggerType === WEATHER_TRIGGER_TYPES.HEAT) {
    if (category === 'tops') score += 16;
    else if (category === 'bottoms') score += 14;
    else if (category === 'dresses') score += 14;
    else if (category === 'shoes') score += 10;
    else if (category === 'accessories') score += 8;
    else return -50;

    for (const kw of HEAT_GARMENT_KEYWORDS) {
      if (corpus.includes(kw)) score += 12;
    }
    if (seasons.has('summer')) score += 14;
    else if (seasons.has('spring')) score += 6;
    if (seasons.has('winter') && !seasons.has('summer')) score -= 18;
    if (
      garment?.sleeveLength === 'short' ||
      garment?.sleeveLength === 'sleeveless' ||
      garment?.sleeveLength === 'spaghetti_straps'
    ) {
      score += 6;
    }
    return score;
  }

  return -100;
}

function buildRecommendationReason(triggerType, garmentName, shortCityName) {
  if (!garmentName) {
    if (triggerType === WEATHER_TRIGGER_TYPES.RAIN) {
      return `No rain-ready piece was found in My Wardrobe for ${shortCityName}. You can add a custom item or keep your current list.`;
    }
    if (triggerType === WEATHER_TRIGGER_TYPES.COLD) {
      return `No warm layer was found in My Wardrobe for ${shortCityName}. You can add a custom item or keep your current list.`;
    }
    return `No lightweight warm-weather piece was found in My Wardrobe for ${shortCityName}. You can add a custom item or keep your current list.`;
  }

  if (triggerType === WEATHER_TRIGGER_TYPES.RAIN) {
    return `Consider adding ${garmentName} from My Wardrobe for wet weather in ${shortCityName}.`;
  }
  if (triggerType === WEATHER_TRIGGER_TYPES.COLD) {
    return `Consider adding ${garmentName} from My Wardrobe for colder weather in ${shortCityName}.`;
  }
  return `Consider adding ${garmentName} from My Wardrobe for warmer weather in ${shortCityName}.`;
}

/**
 * Recommends the best real, not-yet-packed wardrobe item for a weather trigger.
 * Never invents garments; returns null garment fields when no match exists.
 */
export function recommendWardrobeItemForWeather(
  triggerType,
  wardrobeItems = [],
  existingTripItems = []
) {
  const alreadyInSuitcase = new Set(
    (Array.isArray(existingTripItems) ? existingTripItems : [])
      .filter((i) => i?.source === 'wardrobe' && typeof i.garmentId === 'string')
      .map((i) => i.garmentId)
  );

  const candidates = (Array.isArray(wardrobeItems) ? wardrobeItems : [])
    .filter(
      (g) =>
        g &&
        typeof g === 'object' &&
        typeof g.id === 'string' &&
        g.id.trim().length > 0 &&
        !alreadyInSuitcase.has(g.id)
    )
    .map((garment) => ({
      garment,
      category: normalizeWardrobeCategory(garment.category),
      score: scoreGarmentForTrigger(garment, triggerType),
    }))
    .filter((c) => c.score >= 16)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return String(a.garment.id).localeCompare(String(b.garment.id));
    });

  if (candidates.length === 0) {
    return {
      recommendedGarmentId: null,
      recommendedGarmentName: null,
      recommendedCategory: null,
    };
  }

  const best = candidates[0];
  return {
    recommendedGarmentId: best.garment.id,
    recommendedGarmentName: getGarmentDisplayTitle(best.garment),
    recommendedCategory: best.category,
  };
}

/**
 * Pure, deterministic detector that compares previousDestinations vs.
 * nextDestinations and returns user-approvable weather recommendations.
 * Never mutates tripItems, wardrobeItems, destinations, or weather snapshots.
 */
export function detectMaterialWeatherChanges(
  previousDestinations = [],
  nextDestinations = [],
  tripItems = [],
  wardrobeItems = []
) {
  const prevList = Array.isArray(previousDestinations)
    ? previousDestinations
    : [];
  const nextList = Array.isArray(nextDestinations) ? nextDestinations : [];
  const itemsList = Array.isArray(tripItems) ? tripItems : [];

  const prevById = new Map();
  for (const dest of prevList) {
    if (dest && typeof dest.destinationId === 'string') {
      prevById.set(dest.destinationId, dest);
    }
  }

  const recommendations = [];

  for (const nextDest of nextList) {
    if (!nextDest || typeof nextDest.destinationId !== 'string') {
      continue;
    }

    const prevDest = prevById.get(nextDest.destinationId) || null;
    const evaluation = evaluateDestinationWeatherChange(
      prevDest?.weatherSnapshot || null,
      nextDest.weatherSnapshot || null
    );

    if (!evaluation) {
      continue;
    }

    const destinationName =
      typeof nextDest.destinationName === 'string'
        ? nextDest.destinationName.trim()
        : 'Destination';
    const shortCityName = destinationName.split(',')[0].trim() || destinationName;

    const pick = recommendWardrobeItemForWeather(
      evaluation.triggerType,
      wardrobeItems,
      itemsList
    );

    // Only unpacked same-category wardrobe items are eligible for user-confirmed replacement.
    const replaceableEntryIds = pick.recommendedCategory
      ? itemsList
          .filter(
            (entry) =>
              entry &&
              entry.source === 'wardrobe' &&
              !entry.isPacked &&
              normalizeWardrobeCategory(entry.category) ===
                pick.recommendedCategory
          )
          .map((entry) => entry.entryId)
      : [];

    const availableActions = [];
    if (pick.recommendedGarmentId) {
      availableActions.push(WEATHER_APPROVAL_ACTIONS.ADD_ITEM);
      if (replaceableEntryIds.length > 0) {
        availableActions.push(WEATHER_APPROVAL_ACTIONS.REPLACE_ITEM);
      }
    } else {
      availableActions.push(WEATHER_APPROVAL_ACTIONS.ADD_CUSTOM);
    }
    availableActions.push(WEATHER_APPROVAL_ACTIONS.KEEP_CURRENT);

    recommendations.push({
      destinationId: nextDest.destinationId,
      destinationName,
      alertType: evaluation.alertType,
      triggerType: evaluation.triggerType,
      triggers: evaluation.triggers,
      changeDescription: evaluation.changeDescription,
      recommendedGarmentId: pick.recommendedGarmentId,
      recommendedGarmentName: pick.recommendedGarmentName,
      recommendedCategory: pick.recommendedCategory,
      recommendationReason: buildRecommendationReason(
        evaluation.triggerType,
        pick.recommendedGarmentName,
        shortCityName
      ),
      replaceableEntryIds,
      availableActions,
      packingListNotice: "Your current packing list hasn't been changed.",
    });
  }

  return recommendations;
}
