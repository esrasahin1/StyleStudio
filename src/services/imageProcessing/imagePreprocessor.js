// Image validation, EXIF orientation normalization, and working-copy resizing
// (max longest edge = 1536px, JPEG quality = 0.95) while keeping the original file immutable.

import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import {
  MAX_IMAGE_DIMENSION,
  MIN_IMAGE_DIMENSION,
  SUPPORTED_IMAGE_EXTENSIONS,
} from './contracts';

export const WORKING_IMAGE_MAX_DIMENSION = 1536;
export const WORKING_IMAGE_JPEG_QUALITY = 0.95;
export const WARDROBE_MAIN_MAX_DIMENSION = WORKING_IMAGE_MAX_DIMENSION;
export const WARDROBE_MAIN_JPEG_QUALITY = WORKING_IMAGE_JPEG_QUALITY;
export const WARDROBE_THUMBNAIL_MAX_DIMENSION = 480;
export const WARDROBE_THUMBNAIL_JPEG_QUALITY = 0.82;

export function validateImageCandidate({ uri, width, height, mimeType }) {
  if (!uri || typeof uri !== 'string') {
    return { valid: false, error: 'No image file was provided.' };
  }

  if (mimeType && typeof mimeType === 'string' && !mimeType.startsWith('image/')) {
    return {
      valid: false,
      error: 'Please choose a valid image file (JPEG, PNG, HEIC, or WebP).',
    };
  }

  const lower = uri.split('?')[0].toLowerCase();
  const hasKnownExt = SUPPORTED_IMAGE_EXTENSIONS.some((ext) =>
    lower.endsWith(`.${ext}`)
  );
  // Allow content:// or ph:// URIs without file extensions when mimeType is image/* or omitted
  const isNativeContentUri =
    lower.startsWith('content://') ||
    lower.startsWith('ph://') ||
    lower.startsWith('assets-library://');

  if (!hasKnownExt && !isNativeContentUri && !mimeType) {
    return {
      valid: false,
      error: 'Unsupported image format. Use JPEG, PNG, HEIC, or WebP.',
    };
  }

  if (width && height) {
    if (width < MIN_IMAGE_DIMENSION || height < MIN_IMAGE_DIMENSION) {
      return {
        valid: false,
        error: `Image is too small. Please use a photo at least ${MIN_IMAGE_DIMENSION}×${MIN_IMAGE_DIMENSION} px.`,
      };
    }
    if (width > MAX_IMAGE_DIMENSION || height > MAX_IMAGE_DIMENSION) {
      return {
        valid: false,
        error: 'Image dimensions exceed supported limits.',
      };
    }
  }

  return { valid: true, error: null };
}

export function computeWorkingDimensions(
  width,
  height,
  maxEdge = WORKING_IMAGE_MAX_DIMENSION
) {
  if (!width || !height) {
    return { width: maxEdge, height: null };
  }
  const longest = Math.max(width, height);
  if (longest <= maxEdge) {
    return { width, height };
  }
  const scale = maxEdge / longest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/**
 * Normalizes EXIF orientation and creates a separate high-quality JPEG working copy
 * (default: max longest edge = 1536px, JPEG 0.95) using Expo SDK 58 ImageIO
 * downsampling (maxWidth / maxHeight). Original file is never modified.
 */
export async function preprocessGarmentImage({
  uri,
  width,
  height,
  maxDimension = WORKING_IMAGE_MAX_DIMENSION,
  quality = WORKING_IMAGE_JPEG_QUALITY,
}) {
  const effectiveMaxEdge =
    typeof maxDimension === 'number' && Number.isFinite(maxDimension) && maxDimension > 0
      ? Math.round(maxDimension)
      : WORKING_IMAGE_MAX_DIMENSION;
  const effectiveQuality =
    typeof quality === 'number' && Number.isFinite(quality) && quality > 0 && quality <= 1
      ? quality
      : WORKING_IMAGE_JPEG_QUALITY;

  const target = computeWorkingDimensions(width, height, effectiveMaxEdge);
  const needsDownsample =
    !width || !height || Math.max(width, height) > effectiveMaxEdge;

  const context = needsDownsample
    ? ImageManipulator.manipulate(uri, {
        maxWidth: effectiveMaxEdge,
        maxHeight: effectiveMaxEdge,
      })
    : ImageManipulator.manipulate(uri);

  let imageRef = await context.renderAsync();
  let actualW = imageRef.width || 0;
  let actualH = imageRef.height || 0;

  // Fallback for platform-specific cases where decoded dimensions still exceed target max edge
  if (actualW > effectiveMaxEdge || actualH > effectiveMaxEdge) {
    const fallbackTarget = computeWorkingDimensions(
      actualW,
      actualH,
      effectiveMaxEdge
    );
    const fallbackContext = ImageManipulator.manipulate(imageRef);
    if (actualW >= actualH) {
      fallbackContext.resize({ width: fallbackTarget.width });
    } else {
      fallbackContext.resize({ height: fallbackTarget.height });
    }
    imageRef = await fallbackContext.renderAsync();
    actualW = imageRef.width || fallbackTarget.width;
    actualH = imageRef.height || fallbackTarget.height;
  }

  const saved = await imageRef.saveAsync({
    format: SaveFormat.JPEG,
    compress: effectiveQuality,
  });

  return {
    workingUri: saved.uri,
    width: saved.width || actualW || target.width || 0,
    height: saved.height || actualH || target.height || 0,
  };
}

/**
 * Generates a lightweight JPEG thumbnail (max 480px, quality 0.82) from an
 * already-normalized wardrobe JPEG without modifying or degrading the main file.
 */
export async function generateWardrobeThumbnail({ uri, width, height }) {
  return preprocessGarmentImage({
    uri,
    width,
    height,
    maxDimension: WARDROBE_THUMBNAIL_MAX_DIMENSION,
    quality: WARDROBE_THUMBNAIL_JPEG_QUALITY,
  });
}
