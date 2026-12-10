// Transparent, deterministic Rule-Based Luggage Size Estimator for StyleStudio's
// Multi-Destination Suitcase feature (Phase 3A).
// Calculates an estimated luggage size (Cabin / Medium / Large) from the actual
// resolved packing list, trip duration (including gap days), shoes, bulky
// outerwear, custom essentials, and destination count.
// Never claims exact physical volume measurement and never mutates trip.items.

import { normalizeWardrobeCategory } from '../data/wardrobeTaxonomy.js';
import {
  getTripDateSpan,
  LUGGAGE_SIZE_LABELS,
  normalizeLuggageSize,
  resolveTripPackingItems,
} from './suitcaseModel.js';

export const LUGGAGE_ESTIMATE_DISCLAIMER =
  'Estimate only — actual luggage fit depends on fabric thickness, shoe size, and packing style.';

const HEAVY_OUTERWEAR_KEYWORDS = [
  'wool coat',
  'puffer',
  'parka',
  'overcoat',
  'down coat',
  'trench',
  'coat',
];

const BULKY_SHOE_KEYWORDS = ['boots', 'ankle boots', 'knee-high boots'];

function getGarmentCorpus(garment) {
  return [
    garment?.title,
    garment?.name,
    garment?.garmentType,
    garment?.subcategory,
    garment?.subCategory,
  ]
    .filter((v) => typeof v === 'string' && v.trim().length > 0)
    .join(' ')
    .toLowerCase();
}

function isHeavyOuterwear(garment) {
  const corpus = getGarmentCorpus(garment);
  return HEAVY_OUTERWEAR_KEYWORDS.some((kw) => corpus.includes(kw));
}

function isBulkyFootwear(garment) {
  const corpus = getGarmentCorpus(garment);
  return BULKY_SHOE_KEYWORDS.some((kw) => corpus.includes(kw));
}

function pluralize(count, singular, plural = `${singular}s`) {
  return `${count} ${count === 1 ? singular : plural}`;
}

function buildLuggageExplanation(recommendedLabel, breakdown) {
  const {
    totalDays,
    destinationCount,
    clothingCount,
    bulkyOuterwearCount,
    shoesCount,
    customEssentialsCount,
    wardrobeItemCount,
  } = breakdown;

  if (wardrobeItemCount === 0 && customEssentialsCount === 0 && totalDays === 0) {
    return `${recommendedLabel} — Default estimate until you add destinations and packing items.`;
  }

  const parts = [];
  if (totalDays > 0) {
    const destSuffix =
      destinationCount > 1
        ? ` across ${pluralize(destinationCount, 'destination')}`
        : '';
    parts.push(`your ${totalDays}-day trip${destSuffix}`);
  }
  if (clothingCount > 0) {
    parts.push(pluralize(clothingCount, 'clothing item'));
  }
  if (bulkyOuterwearCount > 0) {
    parts.push(pluralize(bulkyOuterwearCount, 'outerwear piece'));
  }
  if (shoesCount > 0) {
    parts.push(pluralize(shoesCount, 'pair of shoes', 'pairs of shoes'));
  }
  if (customEssentialsCount > 0) {
    parts.push(pluralize(customEssentialsCount, 'custom essential'));
  }

  if (parts.length === 0) {
    return `${recommendedLabel} — Estimated from your current trip setup.`;
  }

  if (parts.length === 1) {
    return `${recommendedLabel} — Based on ${parts[0]}.`;
  }

  const last = parts[parts.length - 1];
  const leading = parts.slice(0, -1).join(', ');
  return `${recommendedLabel} — Based on ${leading}, and ${last}.`;
}

/**
 * Calculates a transparent, deterministic luggage size estimate from the
 * trip's actual resolved packing list and inclusive duration (including gap days).
 *
 * - Resolves wardrobe items by garmentId.
 * - Does NOT count deleted/missing wardrobe items as real garments.
 * - Counts custom essentials separately.
 * - Never mutates trip or wardrobeItems.
 */
export function calculateLuggageRecommendation(trip, wardrobeItems = []) {
  const span = getTripDateSpan(trip);
  const destinationCount = Array.isArray(trip?.destinations)
    ? trip.destinations.length
    : 0;
  const resolvedItems = resolveTripPackingItems(trip, wardrobeItems);

  let wardrobeItemCount = 0;
  let clothingCount = 0;
  let bulkyOuterwearCount = 0;
  let shoesCount = 0;
  let bagsCount = 0;
  let accessoriesCount = 0;
  let customEssentialsCount = 0;
  let missingWardrobeCount = 0;

  let itemUnits = 0;

  for (const entry of resolvedItems) {
    if (entry.source === 'custom') {
      customEssentialsCount += 1;
      itemUnits += 0.35;
      continue;
    }

    // Do not count deleted wardrobe garments as real clothing items.
    if (entry.isMissingWardrobeItem || !entry.wardrobeItem) {
      missingWardrobeCount += 1;
      continue;
    }

    wardrobeItemCount += 1;
    const category =
      normalizeWardrobeCategory(entry.wardrobeItem.category) ||
      normalizeWardrobeCategory(entry.category) ||
      'tops';

    if (category === 'tops' || category === 'bottoms' || category === 'dresses') {
      clothingCount += 1;
      itemUnits += category === 'dresses' ? 1.2 : 1.0;
    } else if (category === 'outerwear') {
      bulkyOuterwearCount += 1;
      itemUnits += isHeavyOuterwear(entry.wardrobeItem) ? 3.0 : 2.2;
    } else if (category === 'shoes') {
      shoesCount += 1;
      itemUnits += isBulkyFootwear(entry.wardrobeItem) ? 2.5 : 2.0;
    } else if (category === 'bags') {
      bagsCount += 1;
      itemUnits += 1.0;
    } else {
      accessoriesCount += 1;
      itemUnits += 0.35;
    }
  }

  // Duration buffer accounts for unmodeled daily basics across full inclusive span (incl. gap days).
  const durationUnits =
    span.totalDays > 5 ? (span.totalDays - 5) * 0.45 : 0;
  const multiDestinationUnits =
    destinationCount > 2 ? (destinationCount - 2) * 0.6 : 0;

  const score = Math.round((itemUnits + durationUnits + multiDestinationUnits) * 10) / 10;

  let recommendedSize = 'cabin';
  if (
    wardrobeItemCount === 0 &&
    customEssentialsCount === 0 &&
    span.totalDays === 0
  ) {
    recommendedSize = 'cabin';
  } else if (
    score > 26 ||
    span.totalDays >= 11 ||
    (shoesCount >= 3 && bulkyOuterwearCount >= 1) ||
    bulkyOuterwearCount >= 3
  ) {
    recommendedSize = 'large';
  } else if (
    score > 13 ||
    span.totalDays >= 5 ||
    shoesCount >= 2 ||
    bulkyOuterwearCount >= 2
  ) {
    recommendedSize = 'medium';
  }

  const recommendedLabel = LUGGAGE_SIZE_LABELS[recommendedSize];
  const userOverride = normalizeLuggageSize(trip?.selectedLuggageSize);
  const effectiveSize = userOverride || recommendedSize;
  const effectiveLabel = LUGGAGE_SIZE_LABELS[effectiveSize];

  const breakdown = {
    totalDays: span.totalDays,
    destinationDays: span.destinationDays,
    gapDays: span.gapDays,
    destinationCount,
    wardrobeItemCount,
    clothingCount,
    bulkyOuterwearCount,
    shoesCount,
    bagsCount,
    accessoriesCount,
    customEssentialsCount,
    missingWardrobeCount,
  };

  return {
    recommendedSize,
    recommendedLabel,
    effectiveSize,
    effectiveLabel,
    isUserOverride: Boolean(userOverride),
    score,
    explanation: buildLuggageExplanation(recommendedLabel, breakdown),
    disclaimer: LUGGAGE_ESTIMATE_DISCLAIMER,
    breakdown,
    isEstimate: true,
  };
}
