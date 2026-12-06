// Pure formatting and confirmation helpers for WardrobeDetailModal.

import {
  getWardrobeCategoryLabel,
  WARDROBE_SEASONS,
} from '../data/wardrobeTaxonomy';
import { getGarmentDisplayTitle } from './wardrobeModel';

const SEASON_LABEL_MAP = WARDROBE_SEASONS.reduce((acc, s) => {
  acc[s.id] = s.label;
  return acc;
}, {});

export function formatArchiveDate(isoString) {
  if (typeof isoString !== 'string' || !isoString.trim()) {
    return null;
  }
  const timestamp = Date.parse(isoString);
  if (Number.isNaN(timestamp)) {
    return null;
  }
  try {
    return new Date(timestamp).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return isoString.slice(0, 10);
  }
}

/**
 * Formats a wardrobe item into a safe, display-ready view model for
 * WardrobeDetailModal, handling missing optional fields gracefully.
 */
export function formatWardrobeDetailViewModel(item) {
  if (!item || typeof item !== 'object') {
    return null;
  }

  const displayTitle = getGarmentDisplayTitle(item);
  const categoryLabel = getWardrobeCategoryLabel(item.category) || 'Wardrobe';
  const garmentType =
    typeof item.garmentType === 'string' && item.garmentType.trim()
      ? item.garmentType.trim()
      : null;

  const mainColor =
    item.mainColor && typeof item.mainColor === 'object'
      ? {
          hex: item.mainColor.hex || '#D5C5B2',
          name: item.mainColor.name || item.mainColor.hex || 'Color',
          temperature: item.mainColor.temperature || 'neutral',
          isNeutral: Boolean(item.mainColor.isNeutral),
        }
      : null;

  const secondaryColors = Array.isArray(item.secondaryColors)
    ? item.secondaryColors.filter(
        (c) => c && typeof c.hex === 'string' && c.hex.trim().length > 0
      )
    : [];

  const brand =
    typeof item.brand === 'string' && item.brand.trim().length > 0
      ? item.brand.trim()
      : null;

  const subcategory =
    typeof item.subcategory === 'string' && item.subcategory.trim().length > 0
      ? item.subcategory.trim()
      : null;

  const seasons = Array.isArray(item.seasons)
    ? item.seasons
        .map((id) => SEASON_LABEL_MAP[id] || null)
        .filter(Boolean)
    : [];

  const tags = Array.isArray(item.tags)
    ? item.tags.filter((t) => typeof t === 'string' && t.trim().length > 0)
    : [];

  const notes =
    typeof item.notes === 'string' && item.notes.trim().length > 0
      ? item.notes.trim()
      : null;

  return {
    id: item.id,
    displayTitle,
    fullImageUri: item.imageUri || item.thumbnailUri || null,
    categoryLabel,
    garmentType,
    mainColor,
    secondaryColors,
    brand,
    subcategory,
    seasons,
    tags,
    notes,
    isFavorite: Boolean(item.isFavorite),
    addedDateLabel: formatArchiveDate(item.createdAt),
    updatedDateLabel: formatArchiveDate(item.updatedAt),
  };
}

/**
 * Builds the native Alert.alert confirmation configuration for deleting a
 * wardrobe piece. Never performs direct file deletion.
 */
export function createDeleteConfirmationConfig(
  item,
  { onConfirm, onCancel } = {}
) {
  const title = getGarmentDisplayTitle(item);
  return {
    title: 'Delete Piece?',
    message: `Remove "${title}" from My Wardrobe? Any saved recolor experiments using this photo will remain safe.`,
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
        text: 'Delete Piece',
        style: 'destructive',
        onPress: () => {
          if (onConfirm && item && item.id) {
            onConfirm(item.id);
          }
        },
      },
    ],
  };
}
