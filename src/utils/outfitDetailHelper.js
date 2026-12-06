// Pure formatting and delete-confirmation helpers for OutfitDetailModal.

import { WARDROBE_SEASONS } from '../data/wardrobeTaxonomy';
import { resolveOutfitGarments } from './outfitModel';

const SEASON_LABEL_MAP = WARDROBE_SEASONS.reduce((acc, s) => {
  acc[s.id] = s.label;
  return acc;
}, {});

export function formatOutfitArchiveDate(isoString) {
  if (typeof isoString !== 'string' || !isoString.trim()) {
    return null;
  }
  const ts = Date.parse(isoString);
  if (Number.isNaN(ts)) {
    return null;
  }
  try {
    return new Date(ts).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return isoString.slice(0, 10);
  }
}

/**
 * Formats an outfit + live wardrobeItems into a safe display view model.
 * Never mutates wardrobe records, never silently discards missing garmentIds,
 * and never crashes when all referenced garments are missing.
 */
export function formatOutfitDetailViewModel(outfit, wardrobeItems = []) {
  if (!outfit || typeof outfit !== 'object') {
    return null;
  }

  const { resolvedItems, missingIds, missingCount, isComplete } =
    resolveOutfitGarments(outfit, wardrobeItems);

  const name =
    typeof outfit.name === 'string' && outfit.name.trim().length > 0
      ? outfit.name.trim()
      : 'Untitled Outfit';

  const styleName =
    typeof outfit.styleName === 'string' && outfit.styleName.trim().length > 0
      ? outfit.styleName.trim()
      : null;

  const occasion =
    typeof outfit.occasion === 'string' && outfit.occasion.trim().length > 0
      ? outfit.occasion.trim()
      : null;

  const seasonLabel =
    typeof outfit.season === 'string' && SEASON_LABEL_MAP[outfit.season]
      ? SEASON_LABEL_MAP[outfit.season]
      : null;

  const notes =
    typeof outfit.notes === 'string' && outfit.notes.trim().length > 0
      ? outfit.notes.trim()
      : null;

  return {
    id: outfit.id,
    name,
    garmentIds: Array.isArray(outfit.garmentIds) ? [...outfit.garmentIds] : [],
    resolvedItems,
    missingIds,
    missingCount,
    isComplete,
    totalPieceCount: Array.isArray(outfit.garmentIds)
      ? outfit.garmentIds.length
      : 0,
    styleId: outfit.styleId || null,
    styleName,
    occasion,
    seasonLabel,
    notes,
    isFavorite: Boolean(outfit.isFavorite),
    addedDateLabel: formatOutfitArchiveDate(outfit.createdAt),
  };
}

/**
 * Builds the native Alert.alert confirmation config for deleting a saved outfit.
 * Deleting an outfit never modifies or deletes My Wardrobe items or image files.
 */
export function createOutfitDeleteConfirmationConfig(
  outfit,
  { onConfirm, onCancel } = {}
) {
  const name =
    outfit && typeof outfit.name === 'string' && outfit.name.trim()
      ? outfit.name.trim()
      : 'this outfit';

  return {
    title: 'Delete Outfit?',
    message: `Remove "${name}" from Outfit Studio? Your original garments in My Wardrobe will remain untouched.`,
    buttons: [
      {
        text: 'Cancel',
        style: 'cancel',
        onPress: () => {
          if (onCancel) {
            onCancel();
          }
        },
      },
      {
        text: 'Delete Outfit',
        style: 'destructive',
        onPress: () => {
          if (onConfirm && outfit && outfit.id) {
            onConfirm(outfit.id);
          }
        },
      },
    ],
  };
}
