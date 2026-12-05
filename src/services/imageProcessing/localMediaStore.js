// Local disk storage for immutable originals, garment masks, and recolored variants.
// Uses Expo SDK 58 File / Directory / Paths API from expo-file-system.
// Never stores image binaries in AsyncStorage.

import { Directory, File, Paths } from 'expo-file-system';
import { IMAGE_SOURCES } from './contracts';

const ROOT_FOLDER = 'stylestudio';
const MEDIA_FOLDER = 'media';

function getCategoryDirectory(category) {
  if (category === 'tmp') {
    const dir = new Directory(Paths.cache, ROOT_FOLDER, 'tmp');
    dir.create({ intermediates: true, idempotent: true });
    return dir;
  }
  const sub =
    category === 'originals' || category === 'masks' || category === 'experiments'
      ? category
      : 'experiments';
  const dir = new Directory(Paths.document, ROOT_FOLDER, MEDIA_FOLDER, sub);
  dir.create({ intermediates: true, idempotent: true });
  return dir;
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

/**
 * Pure reference-counted deletion planner.
 * Guarantees:
 * - Never deletes My Wardrobe files.
 * - Never deletes an original or working image still referenced by another experiment.
 * - Never deletes a mask still referenced by another experiment.
 */
export function planSafeExperimentDeletion(targetExperiment, allExperiments = []) {
  if (!targetExperiment || typeof targetExperiment !== 'object') {
    return { urisToDelete: [], preservedReasons: [] };
  }

  const remaining = Array.isArray(allExperiments)
    ? allExperiments.filter((item) => item && item.id !== targetExperiment.id)
    : [];

  const urisToDelete = [];
  const preservedReasons = [];

  // 1. Generated result variant is unique to this experiment unless explicitly shared
  if (
    targetExperiment.resultUri &&
    !remaining.some((e) => e.resultUri === targetExperiment.resultUri)
  ) {
    urisToDelete.push(targetExperiment.resultUri);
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

  // 3. Original & working images: NEVER delete wardrobe files or still-referenced sources
  const isWardrobeSource =
    targetExperiment.sourceType === IMAGE_SOURCES.WARDROBE ||
    Boolean(targetExperiment.wardrobeItemId);

  if (isWardrobeSource) {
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
      if (targetExperiment.originalUri) {
        urisToDelete.push(targetExperiment.originalUri);
      }
      if (
        targetExperiment.workingUri &&
        targetExperiment.workingUri !== targetExperiment.originalUri &&
        !remaining.some((e) => e.workingUri === targetExperiment.workingUri)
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

export function executeSafeExperimentDeletion(targetExperiment, allExperiments = []) {
  const plan = planSafeExperimentDeletion(targetExperiment, allExperiments);
  const deletedUris = [];
  for (const uri of plan.urisToDelete) {
    if (deleteFileSafe(uri)) {
      deletedUris.push(uri);
    }
  }
  return {
    ...plan,
    deletedUris,
  };
}
