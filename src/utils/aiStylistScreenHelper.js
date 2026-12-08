// Pure screen-integration helpers for AiStylistScreen:
// - Discover style handoff initialization (preserving user profile preferences)
// - Stable outfit signature & duplicate-save prevention for Outfit Studio
// - Outfit Studio createOutfit payload builder (strictly real garment IDs)
// - Swap alternative listing and targeted swap execution via swapOutfitPiece

import {
  STYLIST_ENGINE_LABEL,
  swapOutfitPiece,
} from './aiStylistEngine.js';
import {
  createUserStyleProfile,
  OCCASION_PREFERENCE_OPTIONS,
  STYLE_PREFERENCE_OPTIONS,
} from './userStyleProfileModel.js';
import { WARDROBE_SEASON_IDS } from '../data/wardrobeTaxonomy.js';

const VALID_STYLE_SET = new Set(STYLE_PREFERENCE_OPTIONS.map((s) => s.id));
const VALID_OCCASION_SET = new Set(
  OCCASION_PREFERENCE_OPTIONS.map((o) => o.id)
);
const VALID_SEASON_SET = new Set(WARDROBE_SEASON_IDS);

const STYLE_NAME_MAP = Object.fromEntries(
  STYLE_PREFERENCE_OPTIONS.map((s) => [s.id, s.name])
);
const OCCASION_LABEL_MAP = Object.fromEntries(
  OCCASION_PREFERENCE_OPTIONS.map((o) => [o.id, o.label])
);

const STYLE_CONFLICTING_OCCASIONS = {
  sporty: new Set(['work_office', 'formal_events', 'evening_dinner']),
  streetwear: new Set(['work_office', 'formal_events']),
  'old-money': new Set(['active_leisure']),
  classic: new Set(['active_leisure']),
};

/**
 * Resolves the initial filter state for AiStylistScreen.
 * When launched from a Discover style card ("Create an Outfit in This Style"),
 * preselects that style while preserving non-conflicting user profile preferences
 * (e.g., avoids inheriting work_office into a Sporty or Streetwear handoff).
 */
export function resolveInitialStylistState({
  initialStyleId = null,
  userStyleProfile = null,
} = {}) {
  const profile = createUserStyleProfile(userStyleProfile);
  const normalizedInitialStyle =
    typeof initialStyleId === 'string' &&
    VALID_STYLE_SET.has(initialStyleId.trim().toLowerCase())
      ? initialStyleId.trim().toLowerCase()
      : null;

  const selectedStyle =
    normalizedInitialStyle ||
    (profile.preferredStyles.length > 0 ? profile.preferredStyles[0] : null);

  const conflictingOccasions = normalizedInitialStyle
    ? STYLE_CONFLICTING_OCCASIONS[normalizedInitialStyle] || null
    : null;

  const compatibleProfileOccasion =
    profile.occasions.find(
      (occ) =>
        VALID_OCCASION_SET.has(occ) &&
        (!conflictingOccasions || !conflictingOccasions.has(occ))
    ) || null;

  const selectedOccasion = compatibleProfileOccasion;

  const selectedSeason =
    profile.preferredSeasons.length > 0 &&
    VALID_SEASON_SET.has(profile.preferredSeasons[0])
      ? profile.preferredSeasons[0]
      : null;

  return {
    selectedStyle,
    selectedOccasion,
    selectedSeason,
    fromDiscoverStyle: Boolean(normalizedInitialStyle),
  };
}

/**
 * Canonical order-independent garment set signature for duplicate detection.
 */
export function buildGarmentSetSignature(garmentIds) {
  if (!Array.isArray(garmentIds) || garmentIds.length === 0) {
    return '';
  }
  return [...new Set(garmentIds.filter((id) => typeof id === 'string' && id.trim()))]
    .sort()
    .join('|');
}

/**
 * Returns true if an outfit with the exact same set of garment IDs already
 * exists in savedOutfits (preventing accidental duplicate saves).
 */
export function isRecommendationAlreadySaved(recommendation, savedOutfits = []) {
  if (
    !recommendation ||
    !Array.isArray(recommendation.garmentIds) ||
    recommendation.garmentIds.length === 0 ||
    !Array.isArray(savedOutfits)
  ) {
    return false;
  }

  const targetSig = buildGarmentSetSignature(recommendation.garmentIds);
  if (!targetSig) {
    return false;
  }

  return savedOutfits.some(
    (outfit) =>
      outfit &&
      Array.isArray(outfit.garmentIds) &&
      buildGarmentSetSignature(outfit.garmentIds) === targetSig
  );
}

/**
 * Builds a clean, outfitModel-compatible payload for handleCreateOutfit
 * using strictly the recommendation's real garment IDs and styling rationale.
 */
export function buildOutfitPayloadFromRecommendation(
  recommendation,
  lookIndex = 0
) {
  if (
    !recommendation ||
    !Array.isArray(recommendation.garmentIds) ||
    recommendation.garmentIds.length === 0
  ) {
    return null;
  }

  const styleId =
    recommendation.requestedStyle ||
    recommendation.appliedPreferences?.effectiveStyles?.[0] ||
    null;
  const styleName = styleId ? STYLE_NAME_MAP[styleId] || null : null;
  const occasionId =
    recommendation.occasion || recommendation.appliedPreferences?.occasion || null;
  const occasionLabel = occasionId ? OCCASION_LABEL_MAP[occasionId] || '' : '';
  const season =
    recommendation.season || recommendation.appliedPreferences?.season || null;

  const baseTitle = styleName
    ? `${styleName} Look`
    : occasionLabel
      ? `${occasionLabel} Look`
      : 'Curated Look';
  const name = `${baseTitle} #${lookIndex + 1}`;

  const explanationText = Array.isArray(recommendation.explanations)
    ? recommendation.explanations.join(' ')
    : '';
  const notes = `${STYLIST_ENGINE_LABEL}: ${explanationText}`.trim().slice(0, 500);

  return {
    name,
    garmentIds: [...recommendation.garmentIds],
    styleId,
    styleName,
    occasion: occasionLabel,
    season,
    notes,
  };
}

/**
 * Returns suitable same-category replacement candidates from the actual
 * wardrobe for a specific garment inside a recommendation.
 */
export function getSwapAlternativesForGarment(
  recommendation,
  targetGarmentId,
  wardrobeItems = []
) {
  if (
    !recommendation ||
    !Array.isArray(recommendation.garmentIds) ||
    typeof targetGarmentId !== 'string' ||
    !Array.isArray(wardrobeItems)
  ) {
    return { targetItem: null, alternatives: [] };
  }

  const byId = new Map(
    wardrobeItems
      .filter((item) => item && typeof item.id === 'string')
      .map((item) => [item.id, item])
  );

  const targetItem = byId.get(targetGarmentId) || null;
  if (!targetItem) {
    return { targetItem: null, alternatives: [] };
  }

  const usedIds = new Set(recommendation.garmentIds);
  const alternatives = wardrobeItems.filter(
    (item) =>
      item &&
      typeof item.id === 'string' &&
      item.category === targetItem.category &&
      item.id !== targetItem.id &&
      !usedIds.has(item.id)
  );

  return { targetItem, alternatives };
}

/**
 * Applies a targeted replacement (or smart best-fit swap when preferredReplacementId
 * is omitted) strictly through swapOutfitPiece so all invariants and scoring stay unified.
 */
export function applyRecommendationPieceSwap({
  recommendation,
  targetGarmentId,
  preferredReplacementId = null,
  wardrobeItems = [],
  userStyleProfile = null,
  personalColorProfile = null,
  requestedStyle = null,
  occasion = null,
  season = null,
  instructions = [],
  rejectedGarmentIds = [],
}) {
  const { alternatives } = getSwapAlternativesForGarment(
    recommendation,
    targetGarmentId,
    wardrobeItems
  );

  // If the user explicitly picked a specific alternative from the tray,
  // exclude the other alternatives via rejectedGarmentIds so swapOutfitPiece
  // validates, preserves unaffected IDs, and rescores cleanly.
  const effectiveRejected = [...rejectedGarmentIds];
  if (
    typeof preferredReplacementId === 'string' &&
    preferredReplacementId.trim()
  ) {
    for (const alt of alternatives) {
      if (alt.id !== preferredReplacementId) {
        effectiveRejected.push(alt.id);
      }
    }
  }

  return swapOutfitPiece({
    recommendation,
    targetGarmentId,
    wardrobeItems,
    userStyleProfile,
    personalColorProfile,
    requestedStyle,
    occasion,
    season,
    instructions,
    rejectedGarmentIds: effectiveRejected,
  });
}
