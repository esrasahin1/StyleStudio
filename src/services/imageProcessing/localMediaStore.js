// Local disk storage for immutable originals, garment masks, and recolored variants.
// Uses Expo SDK 58 File / Directory / Paths API from expo-file-system.
// Never stores image binaries in AsyncStorage.

import { Directory, File, Paths } from 'expo-file-system';
import { IMAGE_SOURCES } from './contracts';

const ROOT_FOLDER = 'stylestudio';
const MEDIA_FOLDER = 'media';

const PERSISTENT_MEDIA_CATEGORIES = new Set([
  'originals',
  'masks',
  'experiments',
  'wardrobe',
  'thumbnails',
]);

function normalizeUriPrefix(uri) {
  if (typeof uri !== 'string') return '';
  return uri.trim().replace(/\/+$/, '');
}

function getCategoryDirectory(category) {
  if (category === 'tmp') {
    const dir = new Directory(Paths.cache, ROOT_FOLDER, 'tmp');
    dir.create({ intermediates: true, idempotent: true });
    return dir;
  }
  const sub = PERSISTENT_MEDIA_CATEGORIES.has(category)
    ? category
    : 'experiments';
  const dir = new Directory(Paths.document, ROOT_FOLDER, MEDIA_FOLDER, sub);
  dir.create({ intermediates: true, idempotent: true });
  return dir;
}

export function getWardrobeMediaDirectoryUri(category = 'wardrobe') {
  const safeCategory = category === 'thumbnails' ? 'thumbnails' : 'wardrobe';
  return getCategoryDirectory(safeCategory).uri;
}

/**
 * Returns true only when the URI resides under Expo's persistent Paths.document
 * directory and is not a cache URI or inline data URI.
 */
export function isPersistentDocumentUri(uri) {
  if (typeof uri !== 'string') return false;
  const trimmed = uri.trim();
  if (!trimmed || trimmed.toLowerCase().startsWith('data:')) {
    return false;
  }
  const docPrefix = normalizeUriPrefix(Paths.document && Paths.document.uri);
  const cachePrefix = normalizeUriPrefix(Paths.cache && Paths.cache.uri);
  if (!docPrefix) {
    return false;
  }
  if (cachePrefix && trimmed.startsWith(cachePrefix)) {
    return false;
  }
  return trimmed === docPrefix || trimmed.startsWith(`${docPrefix}/`);
}

function stripDataUriPrefix(input) {
  if (typeof input !== 'string') return '';
  const commaIdx = input.indexOf(',');
  return commaIdx >= 0 ? input.slice(commaIdx + 1) : input;
}

export function fileExists(uri) {
  if (!uri || typeof uri !== 'string') return false;
  try {
    const f = new File(uri);
    return Boolean(f.exists);
  } catch {
    return false;
  }
}

export function deleteFileSafe(uri) {
  if (!uri || typeof uri !== 'string') return false;
  try {
    const f = new File(uri);
    if (f.exists) {
      f.delete();
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Copies a gallery/camera photo into an immutable originals directory.
 * Never modifies the copied file afterward.
 */
export async function persistImmutableOriginal(sourceUri, assetId) {
  const dir = getCategoryDirectory('originals');
  const dest = new File(dir, `${assetId}.jpg`);
  const src = new File(sourceUri);
  await src.copy(dest);
  return dest.uri;
}

/**
 * Copies a normalized JPEG garment image into persistent Paths.document
 * wardrobe storage (stylestudio/media/wardrobe/<assetId>.jpg).
 */
export async function persistWardrobeImage(sourceUri, assetId) {
  const dir = getCategoryDirectory('wardrobe');
  const dest = new File(dir, `${assetId}.jpg`);
  const src = new File(sourceUri);
  await src.copy(dest);
  if (!dest.exists) {
    throw new Error('Failed to persist wardrobe image to document storage.');
  }
  return dest.uri;
}

/**
 * Copies a generated JPEG thumbnail into persistent Paths.document
 * thumbnail storage (stylestudio/media/thumbnails/<assetId>-thumb.jpg).
 */
export async function persistWardrobeThumbnail(sourceUri, assetId) {
  const dir = getCategoryDirectory('thumbnails');
  const dest = new File(dir, `${assetId}-thumb.jpg`);
  const src = new File(sourceUri);
  await src.copy(dest);
  if (!dest.exists) {
    throw new Error('Failed to persist wardrobe thumbnail to document storage.');
  }
  return dest.uri;
}

/**
 * Writes a base64-encoded JPEG/PNG image to a categorized local directory.
 */
export async function saveBase64ImageFile(base64OrDataUri, category, filename) {
  const dir = getCategoryDirectory(category);
  const dest = new File(dir, filename);
  const rawBase64 = stripDataUriPrefix(base64OrDataUri);
  await dest.write(rawBase64, { encoding: 'base64' });
  return dest.uri;
}

/**
 * Reads a local image file as a data URI for offline WebView Canvas processing.
 */
export async function readFileAsDataUri(uri, mimeType = 'image/jpeg') {
  const f = new File(uri);
  const b64 = await f.base64();
  return `data:${mimeType};base64,${b64}`;
}

export function cleanupTempFiles(uris = []) {
  if (!Array.isArray(uris)) return 0;
  let removed = 0;
  for (const uri of uris) {
    if (deleteFileSafe(uri)) {
      removed += 1;
    }
  }
  return removed;
}

function isUriReferencedByWardrobe(uri, wardrobeItems) {
  if (!uri || !Array.isArray(wardrobeItems)) return false;
  return wardrobeItems.some(
    (item) =>
      item &&
      (item.imageUri === uri ||
        item.originalUri === uri ||
        item.thumbnailUri === uri)
  );
}

function isUriReferencedByExperiments(uri, experiments) {
  if (!uri || !Array.isArray(experiments)) return false;
  return experiments.some(
    (exp) =>
      exp &&
      (exp.originalUri === uri ||
        exp.workingUri === uri ||
        exp.resultUri === uri)
  );
}

/**
 * Pure reference-counted deletion planner for My Wardrobe items.
 * Guarantees:
 * - Never deletes a main image still referenced by another wardrobe item
 *   or by any saved recolor experiment (originalUri, workingUri, resultUri).
 * - Never deletes a thumbnail still referenced by another wardrobe item.
 */
export function planSafeWardrobeDeletion(
  targetItem,
  allWardrobeItems = [],
  allExperiments = []
) {
  if (!targetItem || typeof targetItem !== 'object') {
    return { urisToDelete: [], preservedReasons: [] };
  }

  const remainingWardrobe = Array.isArray(allWardrobeItems)
    ? allWardrobeItems.filter((item) => item && item.id !== targetItem.id)
    : [];
  const experiments = Array.isArray(allExperiments) ? allExperiments : [];

  const urisToDelete = [];
  const preservedReasons = [];

  const mainUri = targetItem.imageUri || targetItem.originalUri || null;
  if (mainUri) {
    const usedByOtherWardrobe = isUriReferencedByWardrobe(
      mainUri,
      remainingWardrobe
    );
    const usedByExperiment = isUriReferencedByExperiments(mainUri, experiments);

    if (usedByOtherWardrobe) {
      preservedReasons.push('image_referenced_by_other_wardrobe_item');
    } else if (usedByExperiment) {
      preservedReasons.push('image_referenced_by_recolor_experiment');
    } else {
      urisToDelete.push(mainUri);
    }
  }

  const thumbUri = targetItem.thumbnailUri || null;
  if (thumbUri && thumbUri !== mainUri) {
    const thumbUsedByOtherWardrobe = isUriReferencedByWardrobe(
      thumbUri,
      remainingWardrobe
    );
    if (thumbUsedByOtherWardrobe) {
      preservedReasons.push('thumbnail_referenced_by_other_wardrobe_item');
    } else {
      urisToDelete.push(thumbUri);
    }
  }

  return {
    urisToDelete: Array.from(new Set(urisToDelete)),
    preservedReasons,
  };
}

export function executeSafeWardrobeDeletion(
  targetItem,
  allWardrobeItems = [],
  allExperiments = [],
  deleteFn = deleteFileSafe
) {
  const plan = planSafeWardrobeDeletion(
    targetItem,
    allWardrobeItems,
    allExperiments
  );
  const deletedUris = [];
  for (const uri of plan.urisToDelete) {
    if (deleteFn(uri)) {
      deletedUris.push(uri);
    }
  }
  return {
    ...plan,
    deletedUris,
  };
}

/**
 * Pure reference-counted deletion planner for Try Different Colors experiments.
 * Guarantees:
 * - Never deletes files still referenced by an active My Wardrobe item.
 * - Backward-compatible: when allWardrobeItems is omitted (null), preserves
 *   any wardrobe-sourced experiment's original/working URIs conservatively.
 * - When allWardrobeItems is provided as an array, allows reclaiming an
 *   orphaned image whose wardrobe item was already deleted once the last
 *   referencing experiment is removed.
 * - Never deletes an original, working, mask, or result image still referenced
 *   by another experiment.
 */
export function planSafeExperimentDeletion(
  targetExperiment,
  allExperiments = [],
  allWardrobeItems = null
) {
  if (!targetExperiment || typeof targetExperiment !== 'object') {
    return { urisToDelete: [], preservedReasons: [] };
  }

  const remaining = Array.isArray(allExperiments)
    ? allExperiments.filter((item) => item && item.id !== targetExperiment.id)
    : [];
  const hasWardrobeList = Array.isArray(allWardrobeItems);
  const activeWardrobe = hasWardrobeList ? allWardrobeItems : [];

  const urisToDelete = [];
  const preservedReasons = [];

  // 1. Generated result variant is unique to this experiment unless shared
  if (targetExperiment.resultUri) {
    const resultUsedByOtherExp = remaining.some(
      (e) => e.resultUri === targetExperiment.resultUri
    );
    const resultUsedByWardrobe =
      hasWardrobeList &&
      isUriReferencedByWardrobe(targetExperiment.resultUri, activeWardrobe);

    if (resultUsedByWardrobe) {
      preservedReasons.push('result_referenced_by_wardrobe_item');
    } else if (!resultUsedByOtherExp) {
      urisToDelete.push(targetExperiment.resultUri);
    }
  }

  // 2. Mask file: delete only if no other experiment references it
  if (targetExperiment.maskUri) {
    const maskInUse = remaining.some(
      (e) => e.maskUri === targetExperiment.maskUri
    );
    if (maskInUse) {
      preservedReasons.push('mask_referenced_by_other_experiment');
    } else {
      urisToDelete.push(targetExperiment.maskUri);
    }
  }

  // 3. Original & working images: protect active wardrobe references and other experiments
  const isWardrobeSource =
    targetExperiment.sourceType === IMAGE_SOURCES.WARDROBE ||
    Boolean(targetExperiment.wardrobeItemId);

  const referencedByActiveWardrobe = hasWardrobeList
    ? (targetExperiment.wardrobeItemId &&
        activeWardrobe.some(
          (w) => w && w.id === targetExperiment.wardrobeItemId
        )) ||
      isUriReferencedByWardrobe(targetExperiment.originalUri, activeWardrobe) ||
      isUriReferencedByWardrobe(targetExperiment.workingUri, activeWardrobe)
    : isWardrobeSource;

  if (referencedByActiveWardrobe) {
    preservedReasons.push('wardrobe_source_protected');
  } else {
    const sourceStillReferenced = remaining.some(
      (e) =>
        (targetExperiment.sourceAssetId &&
          e.sourceAssetId === targetExperiment.sourceAssetId) ||
        (targetExperiment.originalUri &&
          e.originalUri === targetExperiment.originalUri)
    );

    if (sourceStillReferenced) {
      preservedReasons.push('original_referenced_by_other_experiment');
    } else {
      if (
        targetExperiment.originalUri &&
        !(
          hasWardrobeList &&
          isUriReferencedByWardrobe(targetExperiment.originalUri, activeWardrobe)
        )
      ) {
        urisToDelete.push(targetExperiment.originalUri);
      }
      if (
        targetExperiment.workingUri &&
        targetExperiment.workingUri !== targetExperiment.originalUri &&
        !remaining.some((e) => e.workingUri === targetExperiment.workingUri) &&
        !(
          hasWardrobeList &&
          isUriReferencedByWardrobe(targetExperiment.workingUri, activeWardrobe)
        )
      ) {
        urisToDelete.push(targetExperiment.workingUri);
      }
    }
  }

  return {
    urisToDelete: Array.from(new Set(urisToDelete)),
    preservedReasons,
  };
}

export function executeSafeExperimentDeletion(
  targetExperiment,
  allExperiments = [],
  allWardrobeItems = null,
  deleteFn = deleteFileSafe
) {
  const plan = planSafeExperimentDeletion(
    targetExperiment,
    allExperiments,
    allWardrobeItems
  );
  const deletedUris = [];
  for (const uri of plan.urisToDelete) {
    if (deleteFn(uri)) {
      deletedUris.push(uri);
    }
  }
  return {
    ...plan,
    deletedUris,
  };
}
