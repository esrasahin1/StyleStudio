// Pure form state, validation, payload builder, and pending-asset lifecycle
// helpers for WardrobeItemFormModal (Add & Edit modes).

import {
  isValidWardrobeCategory,
  normalizeWardrobeCategory,
  normalizeWardrobeFit,
  normalizeWardrobeSleeveLength,
  normalizeWardrobeStyleTags,
  normalizeWardrobeTopLength,
} from '../data/wardrobeTaxonomy';
import { describeHexColor } from './colorHarmonyGenerator';
import {
  canonicalizeWardrobeHex,
  isSafeWardrobeFileUri,
  normalizeWardrobeSeasons,
  normalizeWardrobeSecondaryColors,
  normalizeWardrobeTags,
} from './wardrobeModel';

export const DEFAULT_WARDROBE_COLOR_HEX = '#604638';
export const MAX_SECONDARY_COLORS = 3;

export function parseTagsInput(tagsText) {
  if (typeof tagsText !== 'string') {
    return [];
  }
  const parts = tagsText.split(',');
  return normalizeWardrobeTags(parts);
}

export function createInitialWardrobeFormState(initialItem = null) {
  if (!initialItem || typeof initialItem !== 'object') {
    return {
      asset: null,
      pendingAsset: null,
      category: '',
      garmentType: '',
      sleeveLength: null,
      garmentLength: null,
      fit: null,
      styleTags: [],
      mainColorHex: DEFAULT_WARDROBE_COLOR_HEX,
      title: '',
      brand: '',
      subcategory: '',
      secondaryColors: [],
      seasons: [],
      tagsText: '',
      notes: '',
      isFavorite: false,
    };
  }

  return {
    asset: {
      assetId: initialItem.assetId || '',
      imageUri: initialItem.imageUri || '',
      thumbnailUri: initialItem.thumbnailUri || null,
      width: initialItem.width || 0,
      height: initialItem.height || 0,
      sourceType: initialItem.sourceType || 'gallery',
    },
    pendingAsset: null,
    category: normalizeWardrobeCategory(initialItem.category) || '',
    garmentType:
      typeof initialItem.garmentType === 'string'
        ? initialItem.garmentType
        : '',
    sleeveLength: normalizeWardrobeSleeveLength(initialItem.sleeveLength),
    garmentLength: normalizeWardrobeTopLength(initialItem.garmentLength),
    fit: normalizeWardrobeFit(initialItem.fit),
    styleTags: normalizeWardrobeStyleTags(initialItem.styleTags),
    mainColorHex:
      canonicalizeWardrobeHex(
        initialItem.mainColor && initialItem.mainColor.hex
      ) || DEFAULT_WARDROBE_COLOR_HEX,
    title: typeof initialItem.title === 'string' ? initialItem.title : '',
    brand: typeof initialItem.brand === 'string' ? initialItem.brand : '',
    subcategory:
      typeof initialItem.subcategory === 'string'
        ? initialItem.subcategory
        : '',
    secondaryColors: normalizeWardrobeSecondaryColors(
      initialItem.secondaryColors
    ),
    seasons: normalizeWardrobeSeasons(initialItem.seasons),
    tagsText: Array.isArray(initialItem.tags)
      ? initialItem.tags.join(', ')
      : '',
    notes: typeof initialItem.notes === 'string' ? initialItem.notes : '',
    isFavorite: Boolean(initialItem.isFavorite),
  };
}

export function hasPopulatedOptionalFields(formState) {
  if (!formState || typeof formState !== 'object') {
    return false;
  }
  return Boolean(
    (formState.title && formState.title.trim()) ||
      (formState.brand && formState.brand.trim()) ||
      (formState.subcategory && formState.subcategory.trim()) ||
      Boolean(formState.fit) ||
      (Array.isArray(formState.styleTags) && formState.styleTags.length > 0) ||
      (Array.isArray(formState.secondaryColors) &&
        formState.secondaryColors.length > 0) ||
      (Array.isArray(formState.seasons) && formState.seasons.length > 0) ||
      (formState.tagsText && formState.tagsText.trim()) ||
      (formState.notes && formState.notes.trim()) ||
      formState.isFavorite
  );
}

export function getActiveFormAsset(formState) {
  if (!formState || typeof formState !== 'object') {
    return null;
  }
  return formState.pendingAsset || formState.asset || null;
}

export function validateWardrobeFormState(formState) {
  const errors = {};
  const activeAsset = getActiveFormAsset(formState);

  if (
    !activeAsset ||
    !activeAsset.assetId ||
    !isSafeWardrobeFileUri(activeAsset.imageUri) ||
    !(Math.round(Number(activeAsset.width)) >= 1) ||
    !(Math.round(Number(activeAsset.height)) >= 1)
  ) {
    errors.photo = 'Please choose or take a garment photo.';
  }

  if (!isValidWardrobeCategory(formState && formState.category)) {
    errors.category = 'Please select a category.';
  }

  const trimmedType =
    formState && typeof formState.garmentType === 'string'
      ? formState.garmentType.trim()
      : '';
  if (!trimmedType) {
    errors.garmentType = 'Please choose or enter a garment type.';
  }

  const normalizedHex = canonicalizeWardrobeHex(
    formState && formState.mainColorHex
  );
  if (!normalizedHex) {
    errors.mainColor = 'Please select a valid main color.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

/**
 * Builds the create or update payload from validated form state.
 * - Add mode (initialItem = null): includes full required asset + metadata fields.
 * - Edit mode (initialItem != null): preserves existing assetId/image references
 *   unless a new pendingAsset was imported; never mutates id or createdAt.
 */
export function buildWardrobeSubmitPayload(formState, initialItem = null) {
  const validation = validateWardrobeFormState(formState);
  if (!validation.valid) {
    return null;
  }

  const normalizedHex = canonicalizeWardrobeHex(formState.mainColorHex);
  const described = describeHexColor(normalizedHex);
  const mainColor = {
    hex: normalizedHex,
    name: described.name,
    temperature: described.temperature,
    isNeutral: Boolean(described.isNeutral),
  };

  const category = normalizeWardrobeCategory(formState.category);
  const metadata = {
    category,
    garmentType: formState.garmentType.trim(),
    sleeveLength:
      category === 'tops'
        ? normalizeWardrobeSleeveLength(formState.sleeveLength)
        : null,
    garmentLength:
      category === 'tops'
        ? normalizeWardrobeTopLength(formState.garmentLength)
        : null,
    fit: normalizeWardrobeFit(formState.fit),
    styleTags: normalizeWardrobeStyleTags(formState.styleTags),
    mainColor,
    title: typeof formState.title === 'string' ? formState.title.trim() : '',
    brand: typeof formState.brand === 'string' ? formState.brand.trim() : '',
    subcategory:
      typeof formState.subcategory === 'string' &&
      formState.subcategory.trim().length > 0
        ? formState.subcategory.trim()
        : null,
    secondaryColors: normalizeWardrobeSecondaryColors(
      formState.secondaryColors
    ),
    seasons: normalizeWardrobeSeasons(formState.seasons),
    tags: parseTagsInput(formState.tagsText),
    notes: typeof formState.notes === 'string' ? formState.notes.trim() : '',
    isFavorite: Boolean(formState.isFavorite),
  };

  if (!initialItem) {
    const activeAsset = getActiveFormAsset(formState);
    const safeThumb =
      activeAsset.thumbnailUri &&
      isSafeWardrobeFileUri(activeAsset.thumbnailUri)
        ? activeAsset.thumbnailUri
        : null;

    return {
      assetId: activeAsset.assetId,
      imageUri: activeAsset.imageUri,
      thumbnailUri: safeThumb,
      width: Math.round(activeAsset.width),
      height: Math.round(activeAsset.height),
      sourceType: activeAsset.sourceType || 'gallery',
      ...metadata,
    };
  }

  // Edit mode: only include image fields if the user imported a replacement photo
  if (formState.pendingAsset) {
    const replacement = formState.pendingAsset;
    const safeThumb =
      replacement.thumbnailUri &&
      isSafeWardrobeFileUri(replacement.thumbnailUri)
        ? replacement.thumbnailUri
        : null;

    return {
      assetId: replacement.assetId,
      imageUri: replacement.imageUri,
      thumbnailUri: safeThumb,
      width: Math.round(replacement.width),
      height: Math.round(replacement.height),
      sourceType: replacement.sourceType || 'gallery',
      ...metadata,
    };
  }

  return metadata;
}

/**
 * Returns URIs from an unsaved pendingAsset that are safe to delete when
 * canceling the modal or replacing a pending photo with another photo.
 * Never includes any URI belonging to an existing saved initialItem.
 */
export function planPendingAssetCleanup(pendingAsset, initialItem = null) {
  if (!pendingAsset || typeof pendingAsset !== 'object') {
    return [];
  }

  const protectedUris = new Set();
  if (initialItem && typeof initialItem === 'object') {
    if (initialItem.imageUri) protectedUris.add(initialItem.imageUri);
    if (initialItem.thumbnailUri) protectedUris.add(initialItem.thumbnailUri);
  }

  const uris = [];
  if (pendingAsset.imageUri && !protectedUris.has(pendingAsset.imageUri)) {
    uris.push(pendingAsset.imageUri);
  }
  if (
    pendingAsset.thumbnailUri &&
    !protectedUris.has(pendingAsset.thumbnailUri)
  ) {
    uris.push(pendingAsset.thumbnailUri);
  }

  return Array.from(new Set(uris));
}

/**
 * Builds a synthetic deletion target for an old wardrobe image/thumbnail that
 * was replaced during an Edit save, so planSafeWardrobeDeletion can reclaim
 * unreferenced old files while preserving any shared or experiment-referenced files.
 */
export function buildReplacedWardrobeAssetTarget(previousItem, updatedItem) {
  if (!previousItem || !updatedItem) {
    return null;
  }

  const replacedMainUri =
    previousItem.imageUri && previousItem.imageUri !== updatedItem.imageUri
      ? previousItem.imageUri
      : null;
  const replacedThumbUri =
    previousItem.thumbnailUri &&
    previousItem.thumbnailUri !== updatedItem.thumbnailUri
      ? previousItem.thumbnailUri
      : null;

  if (!replacedMainUri && !replacedThumbUri) {
    return null;
  }

  return {
    id: `__replaced__-${previousItem.id}`,
    imageUri: replacedMainUri,
    thumbnailUri: replacedThumbUri,
  };
}
