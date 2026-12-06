// Pure state, selection, validation, and payload helpers for
// WardrobePickerModal and OutfitComposerModal.
// Stores only wardrobe garment IDs and structured outfit metadata — never image URIs.

import { WARDROBE_SEASON_IDS } from '../data/wardrobeTaxonomy';
import {
  normalizeOutfitGarmentIds,
  resolveOutfitGarments,
} from './outfitModel';

const ALLOWED_SEASONS = new Set(WARDROBE_SEASON_IDS);

/**
 * Toggles a wardrobe garment ID in a selection list while guaranteeing
 * unique, trimmed, non-empty IDs.
 */
export function toggleGarmentSelection(selectedIds, garmentId) {
  const cleanCurrent = normalizeOutfitGarmentIds(selectedIds);
  if (typeof garmentId !== 'string' || !garmentId.trim()) {
    return cleanCurrent;
  }
  const targetId = garmentId.trim();
  if (cleanCurrent.includes(targetId)) {
    return cleanCurrent.filter((id) => id !== targetId);
  }
  return normalizeOutfitGarmentIds([...cleanCurrent, targetId]);
}

/**
 * Removes a single garment ID from a selection list.
 */
export function removeGarmentFromSelection(selectedIds, garmentId) {
  const cleanCurrent = normalizeOutfitGarmentIds(selectedIds);
  if (typeof garmentId !== 'string' || !garmentId.trim()) {
    return cleanCurrent;
  }
  const targetId = garmentId.trim();
  return cleanCurrent.filter((id) => id !== targetId);
}

/**
 * Reconciles selected garment IDs against live My Wardrobe items.
 * Never mutates wardrobe items or files; surfaces any deleted garment IDs cleanly.
 */
export function reconcileGarmentSelection(selectedIds, wardrobeItems = []) {
  const cleanIds = normalizeOutfitGarmentIds(selectedIds);
  const { resolvedItems, missingIds, missingCount, isComplete } =
    resolveOutfitGarments({ garmentIds: cleanIds }, wardrobeItems);

  const validIds = resolvedItems.map((item) => item.id);
  return {
    validIds,
    resolvedItems,
    removedIds: missingIds,
    removedCount: missingCount,
    isComplete,
  };
}

export function createInitialOutfitComposerState({
  initialOutfit = null,
  selectedStyle = null,
  wardrobeItems = [],
} = {}) {
  if (initialOutfit && typeof initialOutfit === 'object') {
    const reconciled = reconcileGarmentSelection(
      initialOutfit.garmentIds,
      wardrobeItems
    );

    return {
      name: typeof initialOutfit.name === 'string' ? initialOutfit.name : '',
      garmentIds: reconciled.validIds,
      styleId:
        typeof initialOutfit.styleId === 'string' && initialOutfit.styleId.trim()
          ? initialOutfit.styleId.trim()
          : null,
      styleName:
        typeof initialOutfit.styleName === 'string' &&
        initialOutfit.styleName.trim()
          ? initialOutfit.styleName.trim()
          : null,
      occasion:
        typeof initialOutfit.occasion === 'string'
          ? initialOutfit.occasion
          : '',
      season:
        typeof initialOutfit.season === 'string' &&
        ALLOWED_SEASONS.has(initialOutfit.season.trim().toLowerCase())
          ? initialOutfit.season.trim().toLowerCase()
          : null,
      notes: typeof initialOutfit.notes === 'string' ? initialOutfit.notes : '',
      isFavorite: Boolean(initialOutfit.isFavorite),
      missingGarmentCount: reconciled.removedCount,
    };
  }

  return {
    name: '',
    garmentIds: [],
    styleId:
      selectedStyle && typeof selectedStyle.id === 'string' && selectedStyle.id.trim()
        ? selectedStyle.id.trim()
        : null,
    styleName:
      selectedStyle &&
      typeof selectedStyle.name === 'string' &&
      selectedStyle.name.trim()
        ? selectedStyle.name.trim()
        : null,
    occasion: '',
    season: null,
    notes: '',
    isFavorite: false,
    missingGarmentCount: 0,
  };
}

export function validateOutfitComposerState(formState, wardrobeItems = []) {
  const errors = {};
  const trimmedName =
    formState && typeof formState.name === 'string'
      ? formState.name.trim()
      : '';

  if (!trimmedName) {
    errors.name = 'Please give this outfit a name.';
  }

  const reconciled = reconcileGarmentSelection(
    formState ? formState.garmentIds : [],
    wardrobeItems
  );

  if (reconciled.validIds.length === 0) {
    errors.garments =
      reconciled.removedCount > 0
        ? 'The previously selected wardrobe pieces are no longer available. Please select at least one piece from My Wardrobe.'
        : 'Please select at least one piece from My Wardrobe.';
  } else if (reconciled.removedCount > 0) {
    errors.garments =
      reconciled.removedCount === 1
        ? '1 selected piece was removed from My Wardrobe. Review your pieces and save again.'
        : `${reconciled.removedCount} selected pieces were removed from My Wardrobe. Review your pieces and save again.`;
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    validGarmentIds: reconciled.validIds,
    removedCount: reconciled.removedCount,
  };
}

/**
 * Builds a clean, schema-compliant outfit create/update payload.
 * Preserves structured outfit context (garmentIds, styleId, styleName,
 * occasion, season, notes, isFavorite) with zero image URIs or binaries.
 */
export function buildOutfitSubmitPayload(formState, wardrobeItems = []) {
  const validation = validateOutfitComposerState(formState, wardrobeItems);
  if (!validation.valid) {
    return null;
  }

  const normalizedSeason =
    typeof formState.season === 'string' &&
    ALLOWED_SEASONS.has(formState.season.trim().toLowerCase())
      ? formState.season.trim().toLowerCase()
      : null;

  return {
    name: formState.name.trim(),
    garmentIds: validation.validGarmentIds,
    styleId:
      typeof formState.styleId === 'string' && formState.styleId.trim()
        ? formState.styleId.trim()
        : null,
    styleName:
      typeof formState.styleName === 'string' && formState.styleName.trim()
        ? formState.styleName.trim()
        : null,
    occasion:
      typeof formState.occasion === 'string' ? formState.occasion.trim() : '',
    season: normalizedSeason,
    notes: typeof formState.notes === 'string' ? formState.notes.trim() : '',
    isFavorite: Boolean(formState.isFavorite),
  };
}
