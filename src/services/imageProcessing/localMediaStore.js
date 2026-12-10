// Local disk storage for immutable originals, garment masks, and recolored variants.
// Uses Expo SDK 58 File / Directory / Paths API from expo-file-system.
// Never stores image binaries in AsyncStorage.

import { Directory, File, Paths } from 'expo-file-system';
import { IMAGE_SOURCES, SUPPORTED_IMAGE_EXTENSIONS } from './contracts';

const ROOT_FOLDER = 'stylestudio';
const MEDIA_FOLDER = 'media';

const PERSISTENT_MEDIA_CATEGORIES = new Set([
  'originals',
  'working',
  'masks',
  'experiments',
  'wardrobe',
  'thumbnails',
  'style-diary',
  'style-diary-thumbs',
]);

const MIME_TO_EXTENSION = Object.freeze({
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'image/heif': 'heif',
});

const SUPPORTED_EXT_SET = new Set(SUPPORTED_IMAGE_EXTENSIONS);

/**
 * Derives a safe, supported image extension from mimeType or sourceUri so
 * immutable originals preserve their real format (jpg, png, webp, heic, heif).
 */
export function resolveSafeOriginalExtension(sourceUri, mimeType = null) {
  if (typeof mimeType === 'string' && mimeType.trim()) {
    const cleanMime = mimeType.split(';')[0].trim().toLowerCase();
    if (MIME_TO_EXTENSION[cleanMime]) {
      return MIME_TO_EXTENSION[cleanMime];
    }
  }
  if (typeof sourceUri === 'string' && sourceUri.trim()) {
    const cleanPath = sourceUri.trim().split(/[?#]/)[0];
    const lastSegment = cleanPath.split('/').pop() || '';
    const dotIdx = lastSegment.lastIndexOf('.');
    if (dotIdx > 0 && dotIdx < lastSegment.length - 1) {
      const ext = lastSegment.slice(dotIdx + 1).toLowerCase();
      if (SUPPORTED_EXT_SET.has(ext)) {
        return ext === 'jpeg' ? 'jpg' : ext;
      }
    }
  }
  return 'jpg';
}

export const STYLE_DIARY_MEDIA_CATEGORIES = Object.freeze({
  MAIN: 'style-diary',
  THUMB: 'style-diary-thumbs',
});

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

export function getStyleDiaryMediaDirectoryUri(
  category = STYLE_DIARY_MEDIA_CATEGORIES.MAIN
) {
  const safeCategory =
    category === STYLE_DIARY_MEDIA_CATEGORIES.THUMB
      ? STYLE_DIARY_MEDIA_CATEGORIES.THUMB
      : STYLE_DIARY_MEDIA_CATEGORIES.MAIN;
  return getCategoryDirectory(safeCategory).uri;
}

const SAFE_FLAT_FILENAME_RE = /^[A-Za-z0-9._-]+$/;

/**
 * Returns true ONLY when the URI is a valid file:// URI pointing to a flat file
 * directly inside StyleStudio's isolated persistent My Style Diary directories:
 *   - <Paths.document>/stylestudio/media/style-diary/<filename>
 *   - <Paths.document>/stylestudio/media/style-diary-thumbs/<filename>
 * Rejects empty filenames, directory-only URIs, nested subdirectories, sibling
 * directories, percent-encoded characters, backslashes, query strings, fragments,
 * null bytes, and literal or encoded path traversal.
 * Does not accept caller overrides that could weaken the Paths.document boundary.
 */
export function isStyleDiaryMediaUri(uri) {
  if (typeof uri !== 'string') return false;
  const trimmed = uri.trim();
  if (!trimmed) return false;

  if (!trimmed.startsWith('file://')) {
    return false;
  }
  if (
    trimmed.includes('\0') ||
    trimmed.includes('\\') ||
    trimmed.includes('%') ||
    trimmed.includes('?') ||
    trimmed.includes('#') ||
    trimmed.includes('..')
  ) {
    return false;
  }

  const docPrefix = normalizeUriPrefix(Paths.document && Paths.document.uri);
  const cachePrefix = normalizeUriPrefix(Paths.cache && Paths.cache.uri);

  if (!docPrefix || !docPrefix.startsWith('file://')) {
    return false;
  }
  if (cachePrefix && trimmed.startsWith(cachePrefix)) {
    return false;
  }

  const mainPrefix = `${docPrefix}/${ROOT_FOLDER}/${MEDIA_FOLDER}/${STYLE_DIARY_MEDIA_CATEGORIES.MAIN}/`;
  const thumbPrefix = `${docPrefix}/${ROOT_FOLDER}/${MEDIA_FOLDER}/${STYLE_DIARY_MEDIA_CATEGORIES.THUMB}/`;

  let filename = '';
  if (trimmed.startsWith(mainPrefix)) {
    filename = trimmed.slice(mainPrefix.length);
  } else if (trimmed.startsWith(thumbPrefix)) {
    filename = trimmed.slice(thumbPrefix.length);
  } else {
    return false;
  }

  if (!filename || filename === '.' || filename === '..') {
    return false;
  }

  return SAFE_FLAT_FILENAME_RE.test(filename);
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
 * Copies a gallery/camera photo into an immutable originals directory while
 * preserving its real supported extension (jpg, png, webp, heic, heif).
 * Never modifies the copied file afterward.
 */
export async function persistImmutableOriginal(
  sourceUri,
  assetId,
  mimeType = null
) {
  const ext = resolveSafeOriginalExtension(sourceUri, mimeType);
  const dir = getCategoryDirectory('originals');
  const dest = new File(dir, `${assetId}.${ext}`);
  const src = new File(sourceUri);
  await src.copy(dest);
  if (!dest.exists) {
    throw new Error('Failed to persist original image to document storage.');
  }
  return dest.uri;
}

/**
 * Copies a normalized 1536px JPEG working image into persistent Paths.document
 * storage (stylestudio/media/working/<assetId>-working.jpg) so saved experiments
 * do not rely on volatile OS cache files.
 */
export async function persistRecolorWorkingImage(sourceUri, assetId) {
  const dir = getCategoryDirectory('working');
  const dest = new File(dir, `${assetId}-working.jpg`);
  const src = new File(sourceUri);
  await src.copy(dest);
  if (!dest.exists) {
    throw new Error(
      'Failed to persist normalized working image to document storage.'
    );
  }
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
 * Copies a normalized JPEG outfit photo into isolated persistent My Style Diary
 * document storage (stylestudio/media/style-diary/<entryId>.jpg).
 */
export async function persistStyleDiaryImage(sourceUri, entryId) {
  const dir = getCategoryDirectory(STYLE_DIARY_MEDIA_CATEGORIES.MAIN);
  const dest = new File(dir, `${entryId}.jpg`);
  const src = new File(sourceUri);
  await src.copy(dest);
  if (!dest.exists) {
    throw new Error('Failed to persist Style Diary photo to document storage.');
  }
  return dest.uri;
}

/**
 * Copies a generated JPEG thumbnail into isolated persistent My Style Diary
 * thumbnail storage (stylestudio/media/style-diary-thumbs/<entryId>-thumb.jpg).
 */
export async function persistStyleDiaryThumbnail(sourceUri, entryId) {
  const dir = getCategoryDirectory(STYLE_DIARY_MEDIA_CATEGORIES.THUMB);
  const dest = new File(dir, `${entryId}-thumb.jpg`);
  const src = new File(sourceUri);
  await src.copy(dest);
  if (!dest.exists) {
    throw new Error(
      'Failed to persist Style Diary thumbnail to document storage.'
    );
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

/**
 * Pure reference-aware cleanup planner for an unsaved Try Different Colors
 * session asset (when replaced or unmounted without saving).
 * Never deletes any URI referenced by a saved experiment or active wardrobe item,
 * and never touches wardrobe-sourced assets.
 */
export function planUnsavedRecolorSessionCleanup(
  unsavedAsset,
  savedExperiments = [],
  wardrobeItems = []
) {
  if (!unsavedAsset || typeof unsavedAsset !== 'object') {
    return { urisToDelete: [], preservedReasons: [] };
  }

  const experiments = Array.isArray(savedExperiments) ? savedExperiments : [];
  const wardrobe = Array.isArray(wardrobeItems) ? wardrobeItems : [];
  const isWardrobeSource =
    unsavedAsset.source === IMAGE_SOURCES.WARDROBE ||
    Boolean(unsavedAsset.wardrobeItemId);

  const originalUri =
    typeof unsavedAsset.originalUri === 'string'
      ? unsavedAsset.originalUri.trim()
      : '';
  const workingUri =
    typeof unsavedAsset.workingUri === 'string'
      ? unsavedAsset.workingUri.trim()
      : '';

  const urisToDelete = [];
  const preservedReasons = [];

  if (isWardrobeSource) {
    // Always protect the wardrobe item's original image unconditionally
    preservedReasons.push('wardrobe_source_protected');

    // Reclaim only a separate persistent workingUri if unreferenced
    if (workingUri && workingUri !== originalUri) {
      if (isUriReferencedByExperiments(workingUri, experiments)) {
        preservedReasons.push('referenced_by_saved_experiment');
      } else if (isUriReferencedByWardrobe(workingUri, wardrobe)) {
        preservedReasons.push('referenced_by_wardrobe_item');
      } else {
        urisToDelete.push(workingUri);
      }
    }

    return { urisToDelete, preservedReasons };
  }

  const candidates = Array.from(
    new Set([originalUri, workingUri].filter((u) => u.length > 0))
  );

  for (const uri of candidates) {
    if (isUriReferencedByExperiments(uri, experiments)) {
      if (!preservedReasons.includes('referenced_by_saved_experiment')) {
        preservedReasons.push('referenced_by_saved_experiment');
      }
      continue;
    }
    if (isUriReferencedByWardrobe(uri, wardrobe)) {
      if (!preservedReasons.includes('referenced_by_wardrobe_item')) {
        preservedReasons.push('referenced_by_wardrobe_item');
      }
      continue;
    }
    urisToDelete.push(uri);
  }

  return { urisToDelete, preservedReasons };
}

function isUriReferencedByStyleDiary(uri, diaryEntries) {
  if (!uri || !Array.isArray(diaryEntries)) return false;
  const cleanTarget = uri.trim();
  return diaryEntries.some((entry) => {
    if (!entry || typeof entry !== 'object') return false;
    const entryMain =
      typeof entry.imageUri === 'string' ? entry.imageUri.trim() : '';
    const entryThumb =
      typeof entry.thumbnailUri === 'string' ? entry.thumbnailUri.trim() : '';
    return entryMain === cleanTarget || entryThumb === cleanTarget;
  });
}

/**
 * Pure isolated deletion planner for My Style Diary entries.
 * Guarantees:
 * - ONLY ever schedules flat files directly inside stylestudio/media/style-diary/
 *   or stylestudio/media/style-diary-thumbs/.
 * - Never deletes My Wardrobe, Recolor Experiments, or any external file.
 * - Never deletes a URI still referenced by another Style Diary entry.
 */
export function planSafeStyleDiaryDeletion(
  targetEntry,
  allDiaryEntries = []
) {
  if (!targetEntry || typeof targetEntry !== 'object') {
    return { urisToDelete: [], preservedReasons: [] };
  }

  const remainingEntries = Array.isArray(allDiaryEntries)
    ? allDiaryEntries.filter((entry) => entry && entry.id !== targetEntry.id)
    : [];

  const urisToDelete = [];
  const preservedReasons = [];

  const candidateUris = [targetEntry.imageUri, targetEntry.thumbnailUri].filter(
    (uri) => typeof uri === 'string' && uri.trim().length > 0
  );

  for (const rawUri of candidateUris) {
    const uri = rawUri.trim();
    if (!isStyleDiaryMediaUri(uri)) {
      preservedReasons.push('outside_style_diary_directory');
      continue;
    }
    if (isUriReferencedByStyleDiary(uri, remainingEntries)) {
      preservedReasons.push('referenced_by_other_diary_entry');
      continue;
    }
    urisToDelete.push(uri);
  }

  return {
    urisToDelete: Array.from(new Set(urisToDelete)),
    preservedReasons: Array.from(new Set(preservedReasons)),
  };
}

/**
 * Executes Style Diary media deletion with independent executor-level
 * revalidation of every target URI before invoking deleteFn.
 * Never trusts plan.urisToDelete blindly and handles missing files safely.
 */
export function executeSafeStyleDiaryDeletion(
  targetEntry,
  allDiaryEntries = [],
  deleteFn = deleteFileSafe,
  plannerFn = planSafeStyleDiaryDeletion
) {
  const plan =
    typeof plannerFn === 'function'
      ? plannerFn(targetEntry, allDiaryEntries)
      : planSafeStyleDiaryDeletion(targetEntry, allDiaryEntries);

  const plannedUris =
    plan && Array.isArray(plan.urisToDelete) ? plan.urisToDelete : [];
  const preservedReasons =
    plan && Array.isArray(plan.preservedReasons)
      ? [...plan.preservedReasons]
      : [];

  const deletedUris = [];
  const skippedInvalidUris = [];
  const missingUris = [];

  for (const rawUri of plannedUris) {
    if (typeof rawUri !== 'string' || !isStyleDiaryMediaUri(rawUri)) {
      skippedInvalidUris.push(rawUri);
      if (!preservedReasons.includes('executor_rejected_invalid_uri')) {
        preservedReasons.push('executor_rejected_invalid_uri');
      }
      continue;
    }
    const uri = rawUri.trim();
    try {
      if (deleteFn(uri)) {
        deletedUris.push(uri);
      } else {
        missingUris.push(uri);
      }
    } catch {
      missingUris.push(uri);
    }
  }

  return {
    urisToDelete: plannedUris.filter(
      (u) => typeof u === 'string' && isStyleDiaryMediaUri(u)
    ),
    preservedReasons,
    deletedUris,
    skippedInvalidUris,
    missingUris,
  };
}
