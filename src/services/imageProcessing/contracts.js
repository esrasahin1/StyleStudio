// Shared data contracts for StyleStudio's image-processing pipeline.
// Reusable across Try Different Colors, My Wardrobe, Outfit Studio, and Virtual Try-On.

export const IMAGE_SOURCES = {
  GALLERY: 'gallery',
  CAMERA: 'camera',
  WARDROBE: 'wardrobe',
  OUTFIT: 'outfit',
};

export const SEGMENTATION_MODES = {
  SINGLE: 'single',
  MULTI: 'multi',
};

export const WORKING_MAX_DIMENSION = 1024;
export const SUPPORTED_IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif'];
export const MIN_IMAGE_DIMENSION = 120;
export const MAX_IMAGE_DIMENSION = 12000;

export function isValidHexColor(value) {
  if (typeof value !== 'string') {
    return false;
  }
  const trimmed = value.trim();
  return /^#?([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/.test(trimmed);
}

export function normalizeStrictHex(value) {
  if (!isValidHexColor(value)) {
    return null;
  }
  const clean = value.trim().replace(/^#/, '').toUpperCase();
  if (clean.length === 3) {
    return (
      '#' +
      clean
        .split('')
        .map((ch) => ch + ch)
        .join('')
    );
  }
  return `#${clean}`;
}

export function createImageAssetRef({
  id,
  originalUri,
  workingUri,
  width,
  height,
  source = IMAGE_SOURCES.GALLERY,
  wardrobeItemId = null,
  createdAt = new Date().toISOString(),
}) {
  return {
    id,
    originalUri,
    workingUri: workingUri || originalUri,
    width: Number(width) || 0,
    height: Number(height) || 0,
    source,
    wardrobeItemId,
    immutable: true,
    createdAt,
  };
}

export function createGarmentMaskRef({
  id,
  sourceAssetId,
  maskUri = null,
  label = 'Selected Garment',
  method = 'cielab_region',
  refinedByUser = false,
  coverageRatio = 0,
}) {
  return {
    id,
    sourceAssetId,
    maskUri,
    label,
    method,
    refinedByUser: Boolean(refinedByUser),
    coverageRatio: Number(coverageRatio) || 0,
  };
}

export function createExperimentRecord({
  id,
  sourceAssetId,
  sourceType = IMAGE_SOURCES.GALLERY,
  wardrobeItemId = null,
  originalUri,
  workingUri,
  maskUri = null,
  resultUri,
  targetHex,
  targetColorName = '',
  width = 0,
  height = 0,
  createdAt = new Date().toISOString(),
}) {
  const normalizedHex = normalizeStrictHex(targetHex) || '#792F3D';
  return {
    id,
    schemaVersion: 1,
    mode: SEGMENTATION_MODES.SINGLE,
    sourceAssetId,
    sourceType,
    wardrobeItemId,
    originalUri,
    workingUri: workingUri || originalUri,
    maskUri,
    resultUri,
    targetHex: normalizedHex,
    targetColorName: targetColorName || normalizedHex,
    width: Number(width) || 0,
    height: Number(height) || 0,
    createdAt,
  };
}
