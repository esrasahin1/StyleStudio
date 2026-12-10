// Deterministic Local Rule-Based Travel Look Suggestion helper for
// StyleStudio's Multi-Destination Suitcase feature (Phase TL2).
// Thin wrapper reusing:
// - generateOutfitRecommendations (aiStylistEngine.js)
// - buildGarmentSetSignature (aiStylistScreenHelper.js)
// - deriveDestinationClimateProfile (suitcasePackingEngine.js)
// Strictly uses ONLY real wardrobe garments already in the trip's shared
// packing list — never custom essentials, never unpacked garments, and
// never claims generative AI.

import { normalizeWardrobeCategory } from '../data/wardrobeTaxonomy.js';
import {
  generateOutfitRecommendations,
  STYLIST_ENGINE_LABEL,
} from './aiStylistEngine.js';
import { buildGarmentSetSignature } from './aiStylistScreenHelper.js';
import {
  MAX_GARMENTS_PER_TRAVEL_LOOK,
  TRAVEL_LOOK_NAME_MAX_LENGTH,
  TRAVEL_LOOK_NOTE_MAX_LENGTH,
  TRAVEL_LOOK_OCCASION_MAX_LENGTH,
} from './suitcaseModel.js';
import { deriveDestinationClimateProfile } from './suitcasePackingEngine.js';

export const TRAVEL_LOOK_STYLIST_LABEL = STYLIST_ENGINE_LABEL;

const TRIP_TYPE_TO_OCCASION = {
  business: 'work_office',
  formal_event: 'evening_dinner',
  city_break: 'travel',
  leisure: 'travel',
  beach: 'travel',
  weekend: 'weekend_brunch',
};

function formatShortCity(name) {
  if (typeof name !== 'string' || !name.trim()) {
    return 'Travel';
  }
  return name.split(',')[0].trim();
}

export function mapTripTypeToStylistOccasion(tripType) {
  if (typeof tripType === 'string' && TRIP_TYPE_TO_OCCASION[tripType]) {
    return TRIP_TYPE_TO_OCCASION[tripType];
  }
  return 'travel';
}

/**
 * Extracts ONLY real wardrobe garments whose IDs are currently in the trip's
 * shared packing list (trip.items[] with source === 'wardrobe').
 * Excludes custom essentials and unpacked wardrobe garments.
 */
export function getPackedWardrobeGarmentsForTrip(trip, wardrobeItems = []) {
  const tripItems = Array.isArray(trip?.items) ? trip.items : [];
  const wardrobeList = Array.isArray(wardrobeItems) ? wardrobeItems : [];

  const wardrobeById = new Map();
  for (const item of wardrobeList) {
    if (item && typeof item.id === 'string' && item.id.trim().length > 0) {
      wardrobeById.set(item.id, item);
    }
  }

  const seenIds = new Set();
  const packedGarments = [];

  for (const entry of tripItems) {
    if (
      !entry ||
      entry.source !== 'wardrobe' ||
      typeof entry.garmentId !== 'string' ||
      seenIds.has(entry.garmentId)
    ) {
      continue;
    }
    const garment = wardrobeById.get(entry.garmentId);
    if (!garment) {
      continue;
    }
    seenIds.add(garment.id);
    packedGarments.push(garment);
  }

  return packedGarments;
}

/**
 * Generates deterministic, editable destination-specific Travel Look drafts
 * using ONLY real wardrobe garments already in trip.items[].
 * Avoids repeating combinations already saved in that destination's travelLooks.
 */
export function generateDestinationTravelLookSuggestions({
  trip,
  destinationId,
  wardrobeItems = [],
  userStyleProfile = null,
  personalColorProfile = null,
  requestedStyle = null,
  requestedOccasion = null,
  maxSuggestions = 3,
} = {}) {
  const destinations = Array.isArray(trip?.destinations)
    ? trip.destinations
    : [];
  const targetDest = destinations.find(
    (d) => d && d.destinationId === destinationId
  );

  if (!targetDest) {
    return {
      engineLabel: TRAVEL_LOOK_STYLIST_LABEL,
      status: 'destination_not_found',
      emptyReason: 'Destination not found on this trip.',
      climateProfile: null,
      suggestions: [],
    };
  }

  const climateProfile = deriveDestinationClimateProfile(targetDest);
  const packedGarments = getPackedWardrobeGarmentsForTrip(trip, wardrobeItems);

  if (packedGarments.length === 0) {
    return {
      engineLabel: TRAVEL_LOOK_STYLIST_LABEL,
      status: 'empty_packing_list',
      emptyReason:
        'Add wardrobe garments to your shared packing list first to suggest destination looks.',
      climateProfile,
      suggestions: [],
    };
  }

  const existingLooks = Array.isArray(trip?.travelLooks)
    ? trip.travelLooks
    : [];
  const existingForDest = existingLooks.filter(
    (l) => l.destinationId === destinationId
  );
  const existingSignatures = new Set(
    existingForDest
      .map((l) => buildGarmentSetSignature(l.garmentIds))
      .filter(Boolean)
  );

  const effectiveOccasion =
    typeof requestedOccasion === 'string' && requestedOccasion.trim()
      ? requestedOccasion.trim().slice(0, TRAVEL_LOOK_OCCASION_MAX_LENGTH)
      : mapTripTypeToStylistOccasion(trip?.tripType);

  const safeLimit = Math.max(1, Math.min(6, Math.round(Number(maxSuggestions) || 3)));

  // Request extra candidates when looks already exist so we can skip duplicates cleanly.
  const engineResult = generateOutfitRecommendations({
    wardrobeItems: packedGarments,
    userStyleProfile,
    personalColorProfile,
    requestedStyle,
    occasion: effectiveOccasion,
    season: climateProfile.season,
    maxRecommendations: Math.min(10, safeLimit + existingSignatures.size),
  });

  if (
    !engineResult ||
    !Array.isArray(engineResult.recommendations) ||
    engineResult.recommendations.length === 0
  ) {
    return {
      engineLabel: TRAVEL_LOOK_STYLIST_LABEL,
      status: 'insufficient_packed_garments',
      emptyReason:
        engineResult?.emptyReason ||
        'Pack at least a top and bottom, or a dress, to suggest complete destination looks.',
      climateProfile,
      suggestions: [],
    };
  }

  const shortCity = formatShortCity(targetDest.destinationName);
  const packedIdSet = new Set(packedGarments.map((g) => g.id));
  const seenResultSigs = new Set();
  const suggestions = [];

  for (const rec of engineResult.recommendations) {
    if (suggestions.length >= safeLimit) {
      break;
    }
    const cleanGarmentIds = (Array.isArray(rec.garmentIds) ? rec.garmentIds : [])
      .filter((id) => packedIdSet.has(id))
      .slice(0, MAX_GARMENTS_PER_TRAVEL_LOOK);

    if (cleanGarmentIds.length === 0) {
      continue;
    }

    const signature = buildGarmentSetSignature(cleanGarmentIds);
    if (
      !signature ||
      existingSignatures.has(signature) ||
      seenResultSigs.has(signature)
    ) {
      continue;
    }
    seenResultSigs.add(signature);

    const lookIndex = existingForDest.length + suggestions.length + 1;
    const defaultName = `${shortCity} Look ${lookIndex}`.slice(
      0,
      TRAVEL_LOOK_NAME_MAX_LENGTH
    );
    const primaryNote =
      Array.isArray(rec.explanations) && rec.explanations.length > 0
        ? String(rec.explanations[0]).trim().slice(0, TRAVEL_LOOK_NOTE_MAX_LENGTH)
        : null;

    suggestions.push({
      destinationId,
      name: defaultName,
      garmentIds: cleanGarmentIds,
      occasion: effectiveOccasion,
      note: primaryNote,
      source: 'rule_based',
      signature,
      score:
        typeof rec.overallScore === 'number'
          ? rec.overallScore
          : typeof rec.score === 'number'
            ? rec.score
            : 0,
      explanations: Array.isArray(rec.explanations) ? rec.explanations : [],
    });
  }

  if (suggestions.length === 0) {
    return {
      engineLabel: TRAVEL_LOOK_STYLIST_LABEL,
      status: 'no_new_combinations',
      emptyReason:
        'All top combinations from your current packing list are already saved for this destination.',
      climateProfile,
      suggestions: [],
    };
  }

  return {
    engineLabel: TRAVEL_LOOK_STYLIST_LABEL,
    status: 'ok',
    emptyReason: null,
    climateProfile,
    suggestions,
  };
}

// ---------------------------------------------------------------------------
// Replace Piece Helpers (Pure, Deterministic, Packed-List Scoped)
// ---------------------------------------------------------------------------

function getGarmentSortLabel(garment) {
  return String(
    garment?.title ||
      garment?.name ||
      garment?.garmentType ||
      garment?.subcategory ||
      garment?.subCategory ||
      ''
  )
    .trim()
    .toLowerCase();
}

function compareGarmentsDeterministically(a, b) {
  const labelCmp = getGarmentSortLabel(a).localeCompare(getGarmentSortLabel(b));
  if (labelCmp !== 0) {
    return labelCmp;
  }
  return String(a?.id || '').localeCompare(String(b?.id || ''));
}

/**
 * Returns deterministic replacement candidates for a single garment in a
 * Travel Look, strictly scoped to real wardrobe garments currently in
 * trip.items[] (excluding custom essentials, unpacked garments,
 * targetGarmentId, and any garmentId already in look.garmentIds).
 *
 * When the target garment was deleted from My Wardrobe (unknown category),
 * all otherwise eligible packed garments are returned.
 */
export function getTravelLookReplacementCandidates({
  look,
  targetGarmentId,
  trip,
  wardrobeItems = [],
} = {}) {
  const lookIds = Array.isArray(look?.garmentIds) ? look.garmentIds : [];
  const usedIdSet = new Set(lookIds);

  if (
    !look ||
    typeof targetGarmentId !== 'string' ||
    !targetGarmentId.trim() ||
    !usedIdSet.has(targetGarmentId)
  ) {
    return {
      targetGarment: null,
      targetCategory: null,
      isTargetDeletedFromWardrobe: false,
      sameCategoryCandidates: [],
      otherPackedCandidates: [],
      candidates: [],
    };
  }

  const wardrobeList = Array.isArray(wardrobeItems) ? wardrobeItems : [];
  const targetGarment =
    wardrobeList.find((g) => g && g.id === targetGarmentId) || null;
  const targetCategory = targetGarment
    ? normalizeWardrobeCategory(targetGarment.category)
    : null;
  const isTargetDeletedFromWardrobe = !targetGarment;

  const packedGarments = getPackedWardrobeGarmentsForTrip(trip, wardrobeList);
  const eligiblePacked = packedGarments.filter(
    (g) => g.id !== targetGarmentId && !usedIdSet.has(g.id)
  );

  if (!targetCategory) {
    const sortedAll = [...eligiblePacked].sort(compareGarmentsDeterministically);
    return {
      targetGarment: null,
      targetCategory: null,
      isTargetDeletedFromWardrobe,
      sameCategoryCandidates: [],
      otherPackedCandidates: sortedAll,
      candidates: sortedAll,
    };
  }

  const sameCategoryCandidates = eligiblePacked
    .filter((g) => normalizeWardrobeCategory(g.category) === targetCategory)
    .sort(compareGarmentsDeterministically);

  const otherPackedCandidates = eligiblePacked
    .filter((g) => normalizeWardrobeCategory(g.category) !== targetCategory)
    .sort(compareGarmentsDeterministically);

  return {
    targetGarment,
    targetCategory,
    isTargetDeletedFromWardrobe: false,
    sameCategoryCandidates,
    otherPackedCandidates,
    candidates: [...sameCategoryCandidates, ...otherPackedCandidates],
  };
}

/**
 * Pure, non-mutating builder that replaces ONLY targetGarmentId in-place with
 * replacementGarmentId while preserving exact order of all other garments,
 * enforcing uniqueness, max 12 garments, and strict packed-wardrobe membership.
 */
export function buildReplacedTravelLookGarmentIds(
  look,
  targetGarmentId,
  replacementGarmentId,
  trip,
  wardrobeItems = []
) {
  if (!look || !Array.isArray(look.garmentIds)) {
    return {
      valid: false,
      garmentIds: [],
      error: 'Travel Look is required.',
    };
  }

  if (typeof targetGarmentId !== 'string' || !targetGarmentId.trim()) {
    return {
      valid: false,
      garmentIds: [...look.garmentIds],
      error: 'Target garment ID is required.',
    };
  }

  const targetIdx = look.garmentIds.indexOf(targetGarmentId);
  if (targetIdx === -1) {
    return {
      valid: false,
      garmentIds: [...look.garmentIds],
      error: 'Target garment does not exist in this Travel Look.',
    };
  }

  if (
    typeof replacementGarmentId !== 'string' ||
    !replacementGarmentId.trim()
  ) {
    return {
      valid: false,
      garmentIds: [...look.garmentIds],
      error: 'Replacement garment ID is required.',
    };
  }

  const cleanReplacementId = replacementGarmentId.trim();

  if (cleanReplacementId === targetGarmentId) {
    return {
      valid: false,
      garmentIds: [...look.garmentIds],
      error: 'Replacement garment must be different from the current garment.',
    };
  }

  if (look.garmentIds.includes(cleanReplacementId)) {
    return {
      valid: false,
      garmentIds: [...look.garmentIds],
      error: 'Replacement garment is already included in this Travel Look.',
    };
  }

  // Strictly verify replacement is a real wardrobe garment currently in trip.items[]
  const packedGarments = getPackedWardrobeGarmentsForTrip(trip, wardrobeItems);
  const isPackedWardrobeGarment = packedGarments.some(
    (g) => g.id === cleanReplacementId
  );

  if (!isPackedWardrobeGarment) {
    return {
      valid: false,
      garmentIds: [...look.garmentIds],
      error:
        'Replacement must be an existing wardrobe garment in this trip’s shared packing list.',
    };
  }

  const replaced = look.garmentIds.map((id) =>
    id === targetGarmentId ? cleanReplacementId : id
  );

  const uniqueReplaced = Array.from(new Set(replaced)).slice(
    0,
    MAX_GARMENTS_PER_TRAVEL_LOOK
  );

  if (uniqueReplaced.length > MAX_GARMENTS_PER_TRAVEL_LOOK) {
    return {
      valid: false,
      garmentIds: [...look.garmentIds],
      error: `A Travel Look cannot exceed ${MAX_GARMENTS_PER_TRAVEL_LOOK} garments.`,
    };
  }

  return {
    valid: true,
    garmentIds: uniqueReplaced,
    error: null,
  };
}
