// Deterministic Local Rule-Based Packing Assistant for StyleStudio's
// Multi-Destination Suitcase feature.
// Uses ONLY actual saved wardrobeItems — never invents garments, never makes
// network calls, and never claims generative AI.

import { normalizeWardrobeCategory } from '../data/wardrobeTaxonomy.js';
import {
  getDestinationDurationDays,
  getTripDateSpan,
  isValidDateKey,
} from './suitcaseModel.js';

export const PACKING_ASSISTANT_LABEL = 'Local Rule-Based Packing Assistant';

const HEAVY_WINTER_KEYWORDS = [
  'wool coat',
  'wool',
  'puffer',
  'parka',
  'overcoat',
  'down coat',
  'knit sweater',
  'sweater',
  'turtleneck',
  'fleece',
  'sweatshirt',
  'hoodie',
  'thermal',
  'cashmere',
  'gloves',
  'beanie',
  'knee-high boots',
  'snow',
];

const LIGHT_LAYER_KEYWORDS = [
  'cardigan',
  'denim jacket',
  'tailored blazer',
  'blazer',
  'trench',
  'light jacket',
  'overshirt',
  'windbreaker',
  'shirt',
  'blouse',
];

const COLD_KEYWORDS = [
  ...HEAVY_WINTER_KEYWORDS,
  'coat',
  'knit',
  'scarf',
  'boots',
  'ankle boots',
];

const PASS2_MIN_SUITABILITY_SCORE = 6;

const WARM_KEYWORDS = [
  'linen',
  'tank',
  'camisole',
  'crop',
  'shorts',
  'mini skirt',
  'sandals',
  'slip dress',
  'maxi dress',
  'sleeveless',
  'sunglasses',
  't-shirt',
  'tee',
  'capri',
];

const RAIN_KEYWORDS = [
  'trench',
  'rain',
  'waterproof',
  'anorak',
  'parka',
  'leather jacket',
  'bomber',
  'boots',
  'ankle boots',
  'knee-high boots',
];

const FORMAL_BUSINESS_KEYWORDS = [
  'blazer',
  'tailored',
  'trousers',
  'shirt',
  'blouse',
  'loafers',
  'heels',
  'evening dress',
  'midi dress',
  'clutch',
  'structured handbag',
  'watch',
  'belt',
  'trench',
  'wool coat',
];

const CASUAL_CITY_KEYWORDS = [
  'jeans',
  'sneakers',
  't-shirt',
  'cardigan',
  'denim jacket',
  'crossbody',
  'tote',
  'joggers',
  'ballet flats',
  'loafers',
];

const BEACH_KEYWORDS = [
  'sandals',
  'shorts',
  'tank',
  'camisole',
  'linen',
  'maxi dress',
  'slip dress',
  'sunglasses',
  'hat',
  'tote',
  't-shirt',
];

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function getGarmentTextCorpus(garment) {
  const parts = [
    garment?.title,
    garment?.name,
    garment?.garmentType,
    garment?.subcategory,
    garment?.subCategory,
    garment?.colorName,
    garment?.mainColor?.name,
    garment?.fit,
    garment?.sleeveLength,
    garment?.garmentLength,
    garment?.topLength,
    ...(Array.isArray(garment?.tags) ? garment.tags : []),
    ...(Array.isArray(garment?.styleTags) ? garment.styleTags : []),
  ];
  return parts
    .filter((p) => typeof p === 'string' && p.trim().length > 0)
    .join(' ')
    .toLowerCase();
}

function countKeywordMatches(corpus, keywords) {
  let count = 0;
  for (const kw of keywords) {
    if (corpus.includes(kw)) {
      count += 1;
    }
  }
  return count;
}

function getGarmentSeasons(garment) {
  const seasons = new Set();
  if (typeof garment?.season === 'string' && garment.season.trim()) {
    seasons.add(garment.season.trim().toLowerCase());
  }
  if (Array.isArray(garment?.seasons)) {
    for (const s of garment.seasons) {
      if (typeof s === 'string' && s.trim()) {
        seasons.add(s.trim().toLowerCase());
      }
    }
  }
  return seasons;
}

function inferClimateBandFromTemps(tempMinC, tempMaxC) {
  const hasMin = typeof tempMinC === 'number' && Number.isFinite(tempMinC);
  const hasMax = typeof tempMaxC === 'number' && Number.isFinite(tempMaxC);

  if (hasMin && hasMax) {
    if (tempMaxC <= 4 || tempMinC <= 0) return 'freezing';
    if (tempMaxC <= 13 || tempMinC < 8) return 'cold';
    if (tempMaxC <= 22) return 'mild';
    if (tempMaxC <= 29) return 'warm';
    return 'hot';
  }
  const single = hasMax ? tempMaxC : hasMin ? tempMinC : null;
  if (single === null) return 'mild';
  if (single <= 4) return 'freezing';
  if (single <= 13) return 'cold';
  if (single <= 22) return 'mild';
  if (single <= 29) return 'warm';
  return 'hot';
}

function inferSeasonalProfileFromDateAndLat(dateKey, latitude) {
  const month = isValidDateKey(dateKey)
    ? Number(dateKey.trim().split('-')[1])
    : 6;

  // Tropical band: consistently warm year-round
  if (typeof latitude === 'number' && Number.isFinite(latitude) && Math.abs(latitude) < 20) {
    return { season: 'summer', climateBand: 'warm' };
  }

  const isSouthernHemisphere =
    typeof latitude === 'number' && Number.isFinite(latitude) && latitude < -15;

  let season;
  if (month === 12 || month === 1 || month === 2) {
    season = isSouthernHemisphere ? 'summer' : 'winter';
  } else if (month >= 3 && month <= 5) {
    season = isSouthernHemisphere ? 'autumn' : 'spring';
  } else if (month >= 6 && month <= 8) {
    season = isSouthernHemisphere ? 'winter' : 'summer';
  } else {
    season = isSouthernHemisphere ? 'spring' : 'autumn';
  }

  const climateBandBySeason = {
    winter: 'cold',
    spring: 'mild',
    autumn: 'mild',
    summer: 'warm',
  };

  return {
    season,
    climateBand: climateBandBySeason[season] || 'mild',
  };
}

function mapClimateBandToSeason(climateBand, arrivalDate) {
  if (climateBand === 'freezing' || climateBand === 'cold') {
    return 'winter';
  }
  if (climateBand === 'warm' || climateBand === 'hot') {
    return 'summer';
  }
  const month = isValidDateKey(arrivalDate)
    ? Number(arrivalDate.trim().split('-')[1])
    : 4;
  return month >= 8 && month <= 11 ? 'autumn' : 'spring';
}

/**
 * Derives a normalized climate profile for a single actual destination.
 * Clearly separates real forecast data ('forecast' | 'partial_forecast')
 * from seasonal estimates ('seasonal_estimate').
 */
export function deriveDestinationClimateProfile(destination) {
  const shortName =
    (typeof destination?.destinationName === 'string'
      ? destination.destinationName.split(',')[0].trim()
      : '') || 'Destination';
  const durationDays = Math.max(1, getDestinationDurationDays(destination));
  const snapshot = destination?.weatherSnapshot || null;

  const hasForecastTemps =
    snapshot &&
    (snapshot.status === 'forecast' || snapshot.status === 'partial_forecast') &&
    ((typeof snapshot.tempMinC === 'number' && Number.isFinite(snapshot.tempMinC)) ||
      (typeof snapshot.tempMaxC === 'number' && Number.isFinite(snapshot.tempMaxC)));

  if (hasForecastTemps) {
    const climateBand =
      snapshot.climateBand ||
      inferClimateBandFromTemps(snapshot.tempMinC, snapshot.tempMaxC);
    const isRainLikely = Boolean(
      snapshot.isRainLikely ||
        (typeof snapshot.precipitationProbMax === 'number' &&
          snapshot.precipitationProbMax >= 45)
    );
    const season = mapClimateBandToSeason(climateBand, destination?.arrivalDate);
    const dataSource =
      snapshot.status === 'partial_forecast' ? 'partial_forecast' : 'forecast';

    // Detect cool evenings from daily forecast lows (or snapshot tempMinC) without inventing values.
    let lowestForecastMinC =
      typeof snapshot.tempMinC === 'number' && Number.isFinite(snapshot.tempMinC)
        ? snapshot.tempMinC
        : null;
    if (
      snapshot.dailyByDate &&
      typeof snapshot.dailyByDate === 'object' &&
      !Array.isArray(snapshot.dailyByDate)
    ) {
      for (const dayEntry of Object.values(snapshot.dailyByDate)) {
        if (
          dayEntry &&
          typeof dayEntry.tempMinC === 'number' &&
          Number.isFinite(dayEntry.tempMinC)
        ) {
          lowestForecastMinC =
            lowestForecastMinC === null
              ? dayEntry.tempMinC
              : Math.min(lowestForecastMinC, dayEntry.tempMinC);
        }
      }
    }
    const hasCoolEvenings =
      lowestForecastMinC !== null && lowestForecastMinC <= 17;

    const tempRangeText =
      typeof snapshot.tempMinC === 'number' &&
      typeof snapshot.tempMaxC === 'number'
        ? `${Math.round(snapshot.tempMinC)}–${Math.round(snapshot.tempMaxC)}°C`
        : typeof snapshot.tempMaxC === 'number'
          ? `${Math.round(snapshot.tempMaxC)}°C`
          : `${Math.round(snapshot.tempMinC)}°C`;

    const summaryTag = `${
      dataSource === 'partial_forecast' ? 'partial forecast' : 'forecast'
    }: ${climateBand}, ${tempRangeText}${isRainLikely ? ', rain likely' : ''}`;

    return {
      destinationId: destination.destinationId,
      destinationName: destination.destinationName,
      shortName,
      durationDays,
      dataSource,
      climateBand,
      season,
      isRainLikely,
      hasCoolEvenings,
      tempMinC: snapshot.tempMinC ?? null,
      tempMaxC: snapshot.tempMaxC ?? null,
      summaryTag,
    };
  }

  const seasonal = inferSeasonalProfileFromDateAndLat(
    destination?.arrivalDate,
    destination?.latitude
  );

  return {
    destinationId: destination.destinationId,
    destinationName: destination.destinationName,
    shortName,
    durationDays,
    dataSource: 'seasonal_estimate',
    climateBand: seasonal.climateBand,
    season: seasonal.season,
    isRainLikely: false,
    hasCoolEvenings: false,
    tempMinC: null,
    tempMaxC: null,
    summaryTag: `seasonal estimate: ${seasonal.season}`,
  };
}

/**
 * Computes whole-trip packing quantity targets based on the full inclusive
 * trip duration (including gap days between destinations), all actual
 * destination climates, and tripType.
 */
export function computePackingQuantityTargets(
  trip,
  destinationProfiles = []
) {
  const span = getTripDateSpan(trip);
  const totalDays = span.totalDays;

  if (totalDays <= 0 || destinationProfiles.length === 0) {
    return {
      tops: 0,
      bottoms: 0,
      outerwear: 0,
      shoes: 0,
      dresses: 0,
      bags: 0,
      accessories: 0,
    };
  }

  const tripType = trip?.tripType || 'leisure';
  const hasCold = destinationProfiles.some(
    (p) => p.climateBand === 'freezing' || p.climateBand === 'cold'
  );
  const hasMild = destinationProfiles.some((p) => p.climateBand === 'mild');
  const hasWarm = destinationProfiles.some(
    (p) => p.climateBand === 'warm' || p.climateBand === 'hot'
  );
  const hasRain = destinationProfiles.some((p) => p.isRainLikely);
  const hasCoolEvenings = destinationProfiles.some((p) => p.hasCoolEvenings);
  const hasContrastingClimates = hasCold && hasWarm;

  const tops = clamp(totalDays, 2, 8);
  const bottoms = clamp(Math.ceil(totalDays / 2), 1, 5);

  let outerwear = 0;
  if (hasContrastingClimates || (hasCold && hasRain)) {
    outerwear = 2;
  } else if (
    hasCold ||
    hasMild ||
    hasRain ||
    hasCoolEvenings ||
    tripType === 'business' ||
    tripType === 'formal_event'
  ) {
    outerwear = 1;
  }

  let shoes = 1;
  if (
    totalDays >= 4 ||
    hasContrastingClimates ||
    (hasRain && hasWarm) ||
    tripType === 'business' ||
    tripType === 'formal_event'
  ) {
    shoes = 2;
  }

  let dresses = 0;
  if (tripType === 'formal_event' || tripType === 'beach') {
    dresses = totalDays >= 5 ? 2 : 1;
  } else if (hasWarm || hasMild) {
    dresses = 1;
  }

  const bags = 1;
  const accessories = hasCold && hasWarm ? 2 : hasCold || hasWarm ? 1 : 1;

  return {
    tops,
    bottoms,
    outerwear,
    shoes,
    dresses,
    bags,
    accessories,
  };
}

/**
 * Deterministic scoring of a single wardrobe garment against a single
 * destination climate profile, tripType, and optional userStyleProfile.
 */
export function scoreGarmentForDestination(
  garment,
  profile,
  tripType = 'leisure',
  userStyleProfile = null
) {
  const category = normalizeWardrobeCategory(garment?.category);
  if (!category) {
    return -100;
  }

  let score = 20;
  const corpus = getGarmentTextCorpus(garment);
  const seasons = getGarmentSeasons(garment);
  const heavyWinterMatches = countKeywordMatches(corpus, HEAVY_WINTER_KEYWORDS);
  const lightLayerMatches = countKeywordMatches(corpus, LIGHT_LAYER_KEYWORDS);
  const coldMatches = countKeywordMatches(corpus, COLD_KEYWORDS);
  const warmMatches = countKeywordMatches(corpus, WARM_KEYWORDS);
  const rainMatches = countKeywordMatches(corpus, RAIN_KEYWORDS);

  // 1. Season alignment
  if (seasons.size > 0) {
    if (seasons.has(profile.season)) {
      score += 18;
    } else if (
      (profile.climateBand === 'mild' &&
        (seasons.has('spring') || seasons.has('autumn'))) ||
      (profile.climateBand === 'cold' && seasons.has('autumn')) ||
      (profile.climateBand === 'warm' && seasons.has('spring'))
    ) {
      score += 8;
    } else if (
      (profile.climateBand === 'freezing' || profile.climateBand === 'cold') &&
      seasons.has('summer') &&
      !seasons.has('winter')
    ) {
      score -= 14;
    } else if (
      (profile.climateBand === 'warm' || profile.climateBand === 'hot') &&
      seasons.has('winter') &&
      !seasons.has('summer') &&
      !seasons.has('spring')
    ) {
      score -= 20;
    }
  }

  // 2. Climate & thermal alignment
  if (profile.climateBand === 'freezing' || profile.climateBand === 'cold') {
    score += heavyWinterMatches * 12;
    score += coldMatches * 6;
    score -= warmMatches * 9;
    if (garment?.sleeveLength === 'long') score += 8;
    if (
      garment?.sleeveLength === 'sleeveless' ||
      garment?.sleeveLength === 'spaghetti_straps' ||
      garment?.sleeveLength === 'strapless'
    ) {
      score -= 12;
    }
  } else if (profile.climateBand === 'warm' || profile.climateBand === 'hot') {
    score += warmMatches * 10;
    // Strongly deprioritize heavy winter garments (sweatshirts, fleeces, wool coats, puffers) in warm/hot climates
    score -= heavyWinterMatches * 22;
    if (heavyWinterMatches === 0) {
      score -= coldMatches * 8;
    }
    // Preserve lightweight layers when cool evenings or rain make them useful
    if (
      heavyWinterMatches === 0 &&
      lightLayerMatches > 0 &&
      (profile.hasCoolEvenings || profile.isRainLikely)
    ) {
      score += 10;
    }
    if (
      garment?.sleeveLength === 'short' ||
      garment?.sleeveLength === 'sleeveless' ||
      garment?.sleeveLength === 'spaghetti_straps'
    ) {
      score += 8;
    }
    if (garment?.sleeveLength === 'long' && category === 'tops' && !profile.hasCoolEvenings) {
      score -= 4;
    }
  } else {
    // Mild spring/autumn climate favors lightweight layers and balanced pieces
    if (lightLayerMatches > 0 && heavyWinterMatches === 0) {
      score += 6;
    }
    if (
      corpus.includes('puffer') ||
      corpus.includes('parka') ||
      corpus.includes('snow') ||
      corpus.includes('sandals') ||
      corpus.includes('shorts')
    ) {
      score -= 8;
    }
    if (
      garment?.sleeveLength === 'long' ||
      garment?.sleeveLength === 'three_quarter' ||
      garment?.sleeveLength === 'short'
    ) {
      score += 4;
    }
  }

  // 3. Rain signal
  if (profile.isRainLikely) {
    if (category === 'outerwear' || category === 'shoes') {
      score += rainMatches * 12;
      if (corpus.includes('sandals') || corpus.includes('ballet flats')) {
        score -= 12;
      }
    }
  }

  // 4. Trip type alignment
  if (tripType === 'business' || tripType === 'formal_event') {
    score += countKeywordMatches(corpus, FORMAL_BUSINESS_KEYWORDS) * 7;
    if (corpus.includes('joggers') || corpus.includes('shorts') || corpus.includes('sandals')) {
      score -= 10;
    }
  } else if (tripType === 'beach') {
    score += countKeywordMatches(corpus, BEACH_KEYWORDS) * 8;
  } else {
    score += countKeywordMatches(corpus, CASUAL_CITY_KEYWORDS) * 5;
  }

  // 5. Optional user style profile soft bonus
  if (userStyleProfile && typeof userStyleProfile === 'object') {
    const prefStyles = Array.isArray(userStyleProfile.preferredStyles)
      ? userStyleProfile.preferredStyles.map((s) => String(s).toLowerCase())
      : [];
    const garmentStyles = Array.isArray(garment?.styleTags)
      ? garment.styleTags.map((s) => String(s).toLowerCase())
      : [];
    if (prefStyles.length > 0 && garmentStyles.some((t) => prefStyles.includes(t))) {
      score += 5;
    }
  }

  return score;
}

function buildSuggestionReason(garment, matchedProfiles, allProfiles) {
  const profilesToCite =
    matchedProfiles.length > 0 ? matchedProfiles : allProfiles;

  if (profilesToCite.length === 0) {
    return 'Versatile wardrobe pick for this trip';
  }

  if (profilesToCite.length === 1) {
    const p = profilesToCite[0];
    return `Recommended for ${p.shortName} (${p.summaryTag})`;
  }

  if (profilesToCite.length === 2) {
    const [a, b] = profilesToCite;
    return `Versatile pick for ${a.shortName} (${a.summaryTag}) & ${b.shortName} (${b.summaryTag})`;
  }

  const firstTwo = profilesToCite.slice(0, 2);
  const remaining = profilesToCite.length - 2;
  return `Versatile pick for ${firstTwo[0].shortName} (${firstTwo[0].summaryTag}), ${firstTwo[1].shortName} & ${remaining} more ${remaining === 1 ? 'stop' : 'stops'}`;
}

function compareCandidatesDeterministically(a, b) {
  if (b.score !== a.score) {
    return b.score - a.score;
  }
  return String(a.garment.id).localeCompare(String(b.garment.id));
}

/**
 * Generates deterministic, deduplicated packing suggestions from actual
 * wardrobeItems across ALL destinations of a trip (counting gap days in
 * quantity targets while keeping weather tied only to actual destinations).
 */
export function generateTripPackingSuggestions(
  trip,
  wardrobeItems = [],
  options = {}
) {
  const tripSpan = getTripDateSpan(trip);
  const destinations = Array.isArray(trip?.destinations)
    ? trip.destinations
    : [];
  const destinationProfiles = destinations.map(deriveDestinationClimateProfile);
  const targets = computePackingQuantityTargets(trip, destinationProfiles);
  const notes = [];

  if (destinations.length === 0 || tripSpan.totalDays === 0) {
    notes.push(
      'Add at least one destination with valid dates to generate packing suggestions.'
    );
    return {
      assistantLabel: PACKING_ASSISTANT_LABEL,
      tripSpan,
      targets,
      destinationProfiles,
      suggestions: [],
      notes,
    };
  }

  if (tripSpan.gapDays > 0) {
    notes.push(
      `Trip spans ${tripSpan.totalDays} days total, including ${tripSpan.gapDays} unassigned travel ${tripSpan.gapDays === 1 ? 'day' : 'days'} counted toward packing quantities.`
    );
  }

  const hasSeasonalEstimates = destinationProfiles.some(
    (p) => p.dataSource === 'seasonal_estimate'
  );
  if (hasSeasonalEstimates) {
    notes.push(
      'Some stops use seasonal estimates because live forecast data is unavailable or outside the forecast window.'
    );
  }

  const validGarments = (Array.isArray(wardrobeItems) ? wardrobeItems : []).filter(
    (g) => g && typeof g === 'object' && typeof g.id === 'string' && g.id.trim().length > 0
  );

  if (validGarments.length === 0) {
    notes.push(
      'Add items to My Wardrobe to get outfit packing suggestions, or add custom packing essentials.'
    );
    return {
      assistantLabel: PACKING_ASSISTANT_LABEL,
      tripSpan,
      targets,
      destinationProfiles,
      suggestions: [],
      notes,
    };
  }

  const tripType = trip?.tripType || 'leisure';
  const userStyleProfile = options.userStyleProfile || null;

  // Group valid garments by canonical wardrobe category.
  const garmentsByCategory = {
    tops: [],
    bottoms: [],
    outerwear: [],
    shoes: [],
    dresses: [],
    bags: [],
    accessories: [],
  };

  for (const garment of validGarments) {
    const cat = normalizeWardrobeCategory(garment.category);
    if (cat && garmentsByCategory[cat]) {
      garmentsByCategory[cat].push(garment);
    }
  }

  // Precompute per-destination scores for each garment.
  const garmentScores = new Map();
  for (const garment of validGarments) {
    const perDest = new Map();
    let totalScore = 0;
    let strongMatchCount = 0;
    let maxDestScore = -Infinity;

    for (const profile of destinationProfiles) {
      const s = scoreGarmentForDestination(
        garment,
        profile,
        tripType,
        userStyleProfile
      );
      perDest.set(profile.destinationId, s);
      totalScore += s;
      if (s >= 22) {
        strongMatchCount += 1;
      }
      if (s > maxDestScore) {
        maxDestScore = s;
      }
    }

    const avgScore = totalScore / destinationProfiles.length;
    // Versatility bonus rewards items that work across multiple destinations.
    const versatilityBonus = strongMatchCount > 1 ? (strongMatchCount - 1) * 5 : 0;

    garmentScores.set(garment.id, {
      perDest,
      avgScore,
      maxDestScore,
      aggregateScore: avgScore + versatilityBonus,
    });
  }

  const selectedByGarmentId = new Map();
  const orderedSelectedIds = [];

  const recordSelection = (garment, category, destinationIdsForPick) => {
    const existing = selectedByGarmentId.get(garment.id);
    if (existing) {
      for (const destId of destinationIdsForPick) {
        existing.matchedDestIdSet.add(destId);
      }
      return false;
    }
    const scoreInfo = garmentScores.get(garment.id);
    const matchedDestIdSet = new Set(destinationIdsForPick);

    // Also credit any other destination where this garment scored strongly.
    for (const profile of destinationProfiles) {
      const s = scoreInfo.perDest.get(profile.destinationId);
      if (s >= 24 && s >= scoreInfo.maxDestScore - 8) {
        matchedDestIdSet.add(profile.destinationId);
      }
    }

    selectedByGarmentId.set(garment.id, {
      garment,
      category,
      matchedDestIdSet,
      score: Math.round(scoreInfo.aggregateScore),
    });
    orderedSelectedIds.push(garment.id);
    return true;
  };

  const categoryOrder = [
    'tops',
    'bottoms',
    'outerwear',
    'shoes',
    'dresses',
    'bags',
    'accessories',
  ];

  // Identify distinct climate groups so contrasting stops each get represented.
  const climateRepresentativeProfiles = [];
  const seenClimateBuckets = new Set();
  for (const profile of destinationProfiles) {
    const bucket = `${profile.climateBand}:${profile.isRainLikely ? 'rain' : 'dry'}`;
    if (!seenClimateBuckets.has(bucket)) {
      seenClimateBuckets.add(bucket);
      climateRepresentativeProfiles.push(profile);
    }
  }

  for (const category of categoryOrder) {
    const targetCount = targets[category] || 0;
    const pool = garmentsByCategory[category] || [];
    if (targetCount <= 0 || pool.length === 0) {
      continue;
    }

    let pickedInCategory = 0;

    // Pass 1: Guarantee representation for each distinct climate stop (up to targetCount).
    for (const profile of climateRepresentativeProfiles) {
      if (pickedInCategory >= targetCount) {
        break;
      }
      const rankedForStop = pool
        .filter((g) => !selectedByGarmentId.has(g.id))
        .map((g) => ({
          garment: g,
          score: garmentScores.get(g.id).perDest.get(profile.destinationId),
        }))
        .sort(compareCandidatesDeterministically);

      if (rankedForStop.length > 0 && rankedForStop[0].score >= 8) {
        if (recordSelection(rankedForStop[0].garment, category, [profile.destinationId])) {
          pickedInCategory += 1;
        }
      }
    }

    // Pass 2: Fill remaining slots (including gap-day quantities) with highest
    // aggregate multi-destination versatility score.
    if (pickedInCategory < targetCount) {
      const rankedOverall = pool
        .filter((g) => !selectedByGarmentId.has(g.id))
        .map((g) => ({
          garment: g,
          score: garmentScores.get(g.id).aggregateScore,
        }))
        .sort(compareCandidatesDeterministically);

      for (const candidate of rankedOverall) {
        if (pickedInCategory >= targetCount) {
          break;
        }
        const scoreInfo = garmentScores.get(candidate.garment.id);
        // Never force-pack unsuitable off-season garments just to pad target slots.
        if (scoreInfo.maxDestScore < PASS2_MIN_SUITABILITY_SCORE) {
          continue;
        }
        // Find the best-matching destinations for this candidate.
        const matchingDestIds = destinationProfiles
          .filter((p) => {
            const s = scoreInfo.perDest.get(p.destinationId);
            return s >= 20 || s >= scoreInfo.maxDestScore - 6;
          })
          .map((p) => p.destinationId);

        const fallbackDestIds =
          matchingDestIds.length > 0
            ? matchingDestIds
            : [destinationProfiles[0].destinationId];

        if (recordSelection(candidate.garment, category, fallbackDestIds)) {
          pickedInCategory += 1;
        }
      }
    }
  }

  // Sparse wardrobe note if key essentials (tops/bottoms/shoes) fell short of targets.
  const selectedCountsByCategory = {};
  for (const id of orderedSelectedIds) {
    const entry = selectedByGarmentId.get(id);
    selectedCountsByCategory[entry.category] =
      (selectedCountsByCategory[entry.category] || 0) + 1;
  }
  if (
    (selectedCountsByCategory.tops || 0) < targets.tops ||
    (selectedCountsByCategory.bottoms || 0) < targets.bottoms ||
    (selectedCountsByCategory.shoes || 0) < targets.shoes
  ) {
    notes.push(
      'Your wardrobe has fewer items than the recommended count for this trip length — add more items to My Wardrobe or add custom essentials.'
    );
  }

  const profileById = new Map(
    destinationProfiles.map((p) => [p.destinationId, p])
  );

  const suggestions = orderedSelectedIds.map((garmentId) => {
    const entry = selectedByGarmentId.get(garmentId);
    // Preserve trip destination order in recommendedForDestinationIds.
    const orderedDestIds = destinationProfiles
      .map((p) => p.destinationId)
      .filter((id) => entry.matchedDestIdSet.has(id));
    const matchedProfiles = orderedDestIds
      .map((id) => profileById.get(id))
      .filter(Boolean);

    return {
      garmentId: entry.garment.id,
      category: entry.category,
      recommendedForDestinationIds: orderedDestIds,
      reason: buildSuggestionReason(
        entry.garment,
        matchedProfiles,
        destinationProfiles
      ),
      score: entry.score,
    };
  });

  return {
    assistantLabel: PACKING_ASSISTANT_LABEL,
    tripSpan,
    targets,
    destinationProfiles,
    suggestions,
    notes,
  };
}
