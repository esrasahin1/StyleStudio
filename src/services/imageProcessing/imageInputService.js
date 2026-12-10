// Unified image input service for Gallery, Camera, and future My Wardrobe references.
// Requests permissions strictly on explicit user action.

import * as ImagePicker from 'expo-image-picker';
import { createImageAssetRef, IMAGE_SOURCES } from './contracts';
import {
  generateWardrobeThumbnail,
  preprocessGarmentImage,
  validateImageCandidate,
  WARDROBE_MAIN_JPEG_QUALITY,
  WARDROBE_MAIN_MAX_DIMENSION,
} from './imagePreprocessor';
import {
  cleanupTempFiles,
  isPersistentDocumentUri,
  isStyleDiaryMediaUri,
  persistImmutableOriginal,
  persistRecolorWorkingImage,
  persistStyleDiaryImage,
  persistStyleDiaryThumbnail,
  persistWardrobeImage,
  persistWardrobeThumbnail,
} from './localMediaStore';

export const STYLE_DIARY_MAIN_MAX_DIMENSION = 1440;
export const STYLE_DIARY_MAIN_JPEG_QUALITY = 0.85;

function generateAssetId(prefix = 'asset') {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Imports a gallery/camera garment photo for Try Different Colors:
 * - Persists a format-preserving immutable copy in Paths.document/.../originals/
 * - Generates a normalized 1536px JPEG (q=0.95) and persists it in Paths.document/.../working/
 * - Cleans up temporary ImageManipulator cache files in finally
 * - Rolls back created persistent files if any step fails without touching caller's source URI
 */
export async function finalizePickedAsset(
  pickedAsset,
  source = IMAGE_SOURCES.GALLERY,
  deps = {}
) {
  const validate = deps.validateImageCandidate || validateImageCandidate;
  const saveOriginal = deps.persistImmutableOriginal || persistImmutableOriginal;
  const preprocess = deps.preprocessGarmentImage || preprocessGarmentImage;
  const saveWorking =
    deps.persistRecolorWorkingImage || persistRecolorWorkingImage;
  const checkPersistent =
    deps.isPersistentDocumentUri || isPersistentDocumentUri;
  const cleanup = deps.cleanupTempFiles || cleanupTempFiles;
  const makeAssetId = deps.generateAssetId || generateAssetId;

  if (!pickedAsset || typeof pickedAsset !== 'object') {
    return { status: 'error', error: 'No image file was provided.', asset: null };
  }

  const validation = validate({
    uri: pickedAsset.uri,
    width: pickedAsset.width,
    height: pickedAsset.height,
    mimeType: pickedAsset.mimeType,
  });

  if (!validation.valid) {
    return { status: 'error', error: validation.error, asset: null };
  }

  const assetId = makeAssetId('garment');
  const createdPersistentUris = [];
  const tempFilesToClean = [];

  try {
    const immutableOriginalUri = await saveOriginal(
      pickedAsset.uri,
      assetId,
      pickedAsset.mimeType
    );
    if (!immutableOriginalUri || !checkPersistent(immutableOriginalUri)) {
      if (immutableOriginalUri && immutableOriginalUri !== pickedAsset.uri) {
        createdPersistentUris.push(immutableOriginalUri);
      }
      throw new Error(
        'Failed to store original garment photo in persistent local storage.'
      );
    }
    createdPersistentUris.push(immutableOriginalUri);

    const processed = await preprocess({
      uri: immutableOriginalUri,
      width: pickedAsset.width,
      height: pickedAsset.height,
    });

    if (
      processed &&
      processed.workingUri &&
      processed.workingUri !== pickedAsset.uri &&
      processed.workingUri !== immutableOriginalUri
    ) {
      tempFilesToClean.push(processed.workingUri);
    }

    if (
      !processed ||
      !processed.workingUri ||
      !Number.isFinite(processed.width) ||
      !Number.isFinite(processed.height) ||
      processed.width < 1 ||
      processed.height < 1
    ) {
      throw new Error('Could not process this garment photo.');
    }

    const persistentWorkingUri = await saveWorking(
      processed.workingUri,
      assetId
    );
    if (!persistentWorkingUri || !checkPersistent(persistentWorkingUri)) {
      if (
        persistentWorkingUri &&
        persistentWorkingUri !== pickedAsset.uri &&
        persistentWorkingUri !== immutableOriginalUri
      ) {
        createdPersistentUris.push(persistentWorkingUri);
      }
      throw new Error(
        'Failed to store normalized working image in persistent local storage.'
      );
    }
    createdPersistentUris.push(persistentWorkingUri);

    const asset = createImageAssetRef({
      id: assetId,
      originalUri: immutableOriginalUri,
      workingUri: persistentWorkingUri,
      width: processed.width,
      height: processed.height,
      source,
    });

    return { status: 'ok', error: null, asset };
  } catch (err) {
    const rollbackUris = createdPersistentUris.filter(
      (uri) => uri && uri !== pickedAsset.uri
    );
    if (rollbackUris.length > 0) {
      cleanup(rollbackUris);
    }
    return {
      status: 'error',
      error:
        err && err.message
          ? err.message
          : 'Unable to prepare this photo. Please try another image.',
      asset: null,
    };
  } finally {
    const safeTempUris = tempFilesToClean.filter(
      (uri) => uri && uri !== pickedAsset.uri
    );
    if (safeTempUris.length > 0) {
      cleanup(safeTempUris);
    }
  }
}

export async function pickGarmentFromGallery() {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    return {
      status: 'denied',
      error:
        'Photo library permission is needed to choose a clothing photo. You can enable it in Settings.',
      asset: null,
    };
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: false,
    quality: 1,
    exif: false,
  });

  if (result.canceled || !result.assets || result.assets.length === 0) {
    return { status: 'canceled', error: null, asset: null };
  }

  return finalizePickedAsset(result.assets[0], IMAGE_SOURCES.GALLERY);
}

export async function captureGarmentWithCamera() {
  const permission = await ImagePicker.requestCameraPermissionsAsync();
  if (!permission.granted) {
    return {
      status: 'denied',
      error:
        'Camera permission is needed to photograph a clothing item. You can enable it in Settings.',
      asset: null,
    };
  }

  const result = await ImagePicker.launchCameraAsync({
    mediaTypes: ['images'],
    allowsEditing: false,
    quality: 1,
    exif: false,
  });

  if (result.canceled || !result.assets || result.assets.length === 0) {
    return { status: 'canceled', error: null, asset: null };
  }

  return finalizePickedAsset(result.assets[0], IMAGE_SOURCES.CAMERA);
}

/**
 * Normalizes and persists a garment photo for My Wardrobe:
 * - Normalizes EXIF orientation and encodes JPEG (max 1536px, quality 0.95)
 * - Persists the normalized main image into Paths.document/.../wardrobe/
 * - Generates a separate 480px (quality 0.82) thumbnail from the normalized main image
 * - Cleans temporary cache files in finally and rolls back created persistent files on failure
 * - Never deletes the caller's original source URI
 */
export async function finalizeWardrobePhotoAsset(
  pickedAsset,
  source = IMAGE_SOURCES.GALLERY,
  deps = {}
) {
  const validate = deps.validateImageCandidate || validateImageCandidate;
  const preprocessMain = deps.preprocessGarmentImage || preprocessGarmentImage;
  const buildThumb = deps.generateWardrobeThumbnail || generateWardrobeThumbnail;
  const saveMain = deps.persistWardrobeImage || persistWardrobeImage;
  const saveThumb = deps.persistWardrobeThumbnail || persistWardrobeThumbnail;
  const checkPersistent =
    deps.isPersistentDocumentUri || isPersistentDocumentUri;
  const cleanup = deps.cleanupTempFiles || cleanupTempFiles;
  const makeAssetId = deps.generateAssetId || generateAssetId;

  if (!pickedAsset || typeof pickedAsset !== 'object') {
    return {
      status: 'error',
      error: 'No image file was provided.',
      warning: null,
      asset: null,
    };
  }

  const validation = validate({
    uri: pickedAsset.uri,
    width: pickedAsset.width,
    height: pickedAsset.height,
    mimeType: pickedAsset.mimeType,
  });

  if (!validation.valid) {
    return {
      status: 'error',
      error: validation.error,
      warning: null,
      asset: null,
    };
  }

  const sourceUri = pickedAsset.uri;
  const tempCacheUris = [];
  const createdPersistentUris = [];

  try {
    const assetId = makeAssetId('wardrobe');

    // 1. Normalize EXIF + encode JPEG (max 1536px, quality 0.95)
    const processedMain = await preprocessMain({
      uri: sourceUri,
      width: pickedAsset.width,
      height: pickedAsset.height,
      maxDimension: WARDROBE_MAIN_MAX_DIMENSION,
      quality: WARDROBE_MAIN_JPEG_QUALITY,
    });

    if (
      !processedMain ||
      !processedMain.workingUri ||
      !(processedMain.width > 0) ||
      !(processedMain.height > 0)
    ) {
      throw new Error('Could not normalize the selected garment photo.');
    }

    if (processedMain.workingUri !== sourceUri) {
      tempCacheUris.push(processedMain.workingUri);
    }

    // 2. Persist normalized JPEG into Paths.document/stylestudio/media/wardrobe/
    const persistedMainUri = await saveMain(processedMain.workingUri, assetId);
    if (!checkPersistent(persistedMainUri)) {
      if (persistedMainUri && persistedMainUri !== sourceUri) {
        createdPersistentUris.push(persistedMainUri);
      }
      throw new Error(
        'Wardrobe image could not be stored in persistent document storage.'
      );
    }
    createdPersistentUris.push(persistedMainUri);

    // 3. Generate separate 480px (0.82) thumbnail from the normalized main JPEG.
    //    Thumbnail failure never invalidates an otherwise valid main image.
    let thumbnailUri = null;
    let thumbnailWarning = null;
    try {
      const processedThumb = await buildThumb({
        uri: persistedMainUri,
        width: processedMain.width,
        height: processedMain.height,
      });

      if (
        processedThumb &&
        processedThumb.workingUri &&
        processedThumb.workingUri !== persistedMainUri &&
        processedThumb.workingUri !== sourceUri
      ) {
        tempCacheUris.push(processedThumb.workingUri);
      }

      if (processedThumb && processedThumb.workingUri) {
        const persistedThumbUri = await saveThumb(
          processedThumb.workingUri,
          assetId
        );
        if (checkPersistent(persistedThumbUri)) {
          thumbnailUri = persistedThumbUri;
          createdPersistentUris.push(persistedThumbUri);
        } else {
          if (
            persistedThumbUri &&
            persistedThumbUri !== persistedMainUri &&
            persistedThumbUri !== sourceUri
          ) {
            tempCacheUris.push(persistedThumbUri);
          }
          thumbnailWarning =
            'Thumbnail could not be saved persistently; using full image instead.';
        }
      } else {
        thumbnailWarning =
          'Thumbnail generation returned no file; using full image instead.';
      }
    } catch {
      thumbnailUri = null;
      thumbnailWarning =
        'Thumbnail generation failed; full wardrobe image was saved safely.';
    }

    return {
      status: 'ok',
      error: null,
      warning: thumbnailWarning,
      asset: {
        assetId,
        imageUri: persistedMainUri,
        thumbnailUri,
        width: Math.round(processedMain.width),
        height: Math.round(processedMain.height),
        sourceType: source,
        createdAt: new Date().toISOString(),
      },
    };
  } catch (err) {
    // Roll back any persistent files created during this failed import.
    // Never delete the caller's original sourceUri.
    const rollbackUris = createdPersistentUris.filter(
      (uri) => uri && uri !== sourceUri
    );
    if (rollbackUris.length > 0) {
      cleanup(rollbackUris);
    }
    return {
      status: 'error',
      error:
        err && err.message
          ? err.message
          : 'Could not import wardrobe photo. Please try again.',
      warning: null,
      asset: null,
    };
  } finally {
    const safeTempUris = tempCacheUris.filter((uri) => uri && uri !== sourceUri);
    if (safeTempUris.length > 0) {
      cleanup(safeTempUris);
    }
  }
}

export async function importWardrobePhotoFromGallery(deps = {}) {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    return {
      status: 'denied',
      error:
        'Photo library permission is needed to add a garment photo to My Wardrobe. You can enable it in Settings.',
      warning: null,
      asset: null,
    };
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: false,
    quality: 1,
    exif: false,
  });

  if (result.canceled || !result.assets || result.assets.length === 0) {
    return { status: 'canceled', error: null, warning: null, asset: null };
  }

  return finalizeWardrobePhotoAsset(
    result.assets[0],
    IMAGE_SOURCES.GALLERY,
    deps
  );
}

export async function captureWardrobePhotoWithCamera(deps = {}) {
  const permission = await ImagePicker.requestCameraPermissionsAsync();
  if (!permission.granted) {
    return {
      status: 'denied',
      error:
        'Camera permission is needed to photograph a garment for My Wardrobe. You can enable it in Settings.',
      warning: null,
      asset: null,
    };
  }

  const result = await ImagePicker.launchCameraAsync({
    mediaTypes: ['images'],
    allowsEditing: false,
    quality: 1,
    exif: false,
  });

  if (result.canceled || !result.assets || result.assets.length === 0) {
    return { status: 'canceled', error: null, warning: null, asset: null };
  }

  return finalizeWardrobePhotoAsset(
    result.assets[0],
    IMAGE_SOURCES.CAMERA,
    deps
  );
}

/**
 * Imports an existing local image URI (for example, a saved recolor result)
 * into persistent My Wardrobe storage without modifying or deleting the source.
 */
export async function importWardrobePhotoFromUri(
  { uri, width, height, mimeType, source = IMAGE_SOURCES.GALLERY } = {},
  deps = {}
) {
  return finalizeWardrobePhotoAsset(
    { uri, width, height, mimeType },
    source,
    deps
  );
}

/**
 * My Wardrobe adapter for Try Different Colors:
 * - References the existing wardrobe image URI directly as immutable originalUri
 *   without duplicating or modifying the wardrobe file.
 * - Generates a separate normalized 1536px JPEG working copy and persists it
 *   under Paths.document/stylestudio/media/working/ with a unique session ID.
 * - Cleans temporary ImageManipulator cache files in finally.
 * - Rolls back only newly created working files on failure; never deletes sourceUri.
 */
export async function prepareWardrobeGarmentRef(wardrobeItem, deps = {}) {
  const preprocess = deps.preprocessGarmentImage || preprocessGarmentImage;
  const saveWorking =
    deps.persistRecolorWorkingImage || persistRecolorWorkingImage;
  const checkPersistent =
    deps.isPersistentDocumentUri || isPersistentDocumentUri;
  const cleanup = deps.cleanupTempFiles || cleanupTempFiles;
  const makeAssetId = deps.generateAssetId || generateAssetId;

  const sourceUri =
    wardrobeItem && (wardrobeItem.imageUri || wardrobeItem.originalUri);

  if (!wardrobeItem || typeof sourceUri !== 'string' || !sourceUri.trim()) {
    return {
      status: 'error',
      error: 'Selected wardrobe item does not have a valid image.',
      asset: null,
    };
  }

  const cleanSourceUri = sourceUri.trim();
  const workingSessionId = makeAssetId('wardrobe-work');
  const createdPersistentUris = [];
  const tempFilesToClean = [];

  try {
    const processed = await preprocess({
      uri: cleanSourceUri,
      width: wardrobeItem.width,
      height: wardrobeItem.height,
    });

    if (
      processed &&
      processed.workingUri &&
      processed.workingUri !== cleanSourceUri
    ) {
      tempFilesToClean.push(processed.workingUri);
    }

    if (
      !processed ||
      !processed.workingUri ||
      !Number.isFinite(processed.width) ||
      !Number.isFinite(processed.height) ||
      processed.width < 1 ||
      processed.height < 1
    ) {
      throw new Error('Could not process this wardrobe photo for recoloring.');
    }

    const persistentWorkingUri = await saveWorking(
      processed.workingUri,
      workingSessionId
    );
    if (!persistentWorkingUri || !checkPersistent(persistentWorkingUri)) {
      if (persistentWorkingUri && persistentWorkingUri !== cleanSourceUri) {
        createdPersistentUris.push(persistentWorkingUri);
      }
      throw new Error(
        'Failed to store normalized working image in persistent local storage.'
      );
    }
    createdPersistentUris.push(persistentWorkingUri);

    const asset = createImageAssetRef({
      id: wardrobeItem.assetId || `wardrobe-${wardrobeItem.id}`,
      originalUri: cleanSourceUri,
      workingUri: persistentWorkingUri,
      width: processed.width,
      height: processed.height,
      source: IMAGE_SOURCES.WARDROBE,
      wardrobeItemId: wardrobeItem.id,
    });

    return { status: 'ok', error: null, asset };
  } catch (err) {
    const rollbackUris = createdPersistentUris.filter(
      (uri) => uri && uri !== cleanSourceUri
    );
    if (rollbackUris.length > 0) {
      cleanup(rollbackUris);
    }
    return {
      status: 'error',
      error:
        err && err.message
          ? err.message
          : 'Could not prepare this wardrobe photo for recoloring.',
      asset: null,
    };
  } finally {
    const safeTempUris = tempFilesToClean.filter(
      (uri) => uri && uri !== cleanSourceUri
    );
    if (safeTempUris.length > 0) {
      cleanup(safeTempUris);
    }
  }
}

/**
 * Normalizes and persists an outfit photo for My Style Diary:
 * - Normalizes EXIF orientation and encodes JPEG (max 1440px, quality 0.85)
 * - Persists the normalized main image into Paths.document/.../style-diary/
 * - Generates a separate 480px thumbnail into Paths.document/.../style-diary-thumbs/
 * - Cleans temporary cache files in finally and rolls back created persistent files on failure
 * - Never modifies or deletes My Wardrobe, Recolor Experiments, or the caller's source URI
 */
export async function finalizeStyleDiaryPhotoAsset(
  pickedAsset,
  source = IMAGE_SOURCES.GALLERY,
  deps = {}
) {
  const validate = deps.validateImageCandidate || validateImageCandidate;
  const preprocessMain = deps.preprocessGarmentImage || preprocessGarmentImage;
  const buildThumb = deps.generateWardrobeThumbnail || generateWardrobeThumbnail;
  const saveMain = deps.persistStyleDiaryImage || persistStyleDiaryImage;
  const saveThumb =
    deps.persistStyleDiaryThumbnail || persistStyleDiaryThumbnail;
  const checkStyleDiaryUri =
    deps.isStyleDiaryMediaUri || isStyleDiaryMediaUri;
  const cleanup = deps.cleanupTempFiles || cleanupTempFiles;
  const makeAssetId = deps.generateAssetId || generateAssetId;

  if (!pickedAsset || typeof pickedAsset !== 'object') {
    return {
      status: 'error',
      error: 'No image file was provided.',
      warning: null,
      asset: null,
    };
  }

  const validation = validate({
    uri: pickedAsset.uri,
    width: pickedAsset.width,
    height: pickedAsset.height,
    mimeType: pickedAsset.mimeType,
  });

  if (!validation.valid) {
    return {
      status: 'error',
      error: validation.error,
      warning: null,
      asset: null,
    };
  }

  const sourceUri = pickedAsset.uri;
  const tempCacheUris = [];
  const createdPersistentUris = [];

  try {
    const assetId = makeAssetId('diary');

    // 1. Normalize EXIF + encode JPEG (max 1440px, quality 0.85)
    const processedMain = await preprocessMain({
      uri: sourceUri,
      width: pickedAsset.width,
      height: pickedAsset.height,
      maxDimension: STYLE_DIARY_MAIN_MAX_DIMENSION,
      quality: STYLE_DIARY_MAIN_JPEG_QUALITY,
    });

    if (
      !processedMain ||
      !processedMain.workingUri ||
      !(processedMain.width > 0) ||
      !(processedMain.height > 0)
    ) {
      throw new Error('Could not process the selected outfit photo.');
    }

    if (processedMain.workingUri !== sourceUri) {
      tempCacheUris.push(processedMain.workingUri);
    }

    // 2. Persist normalized JPEG into Paths.document/stylestudio/media/style-diary/
    const persistedMainUri = await saveMain(processedMain.workingUri, assetId);
    if (!checkStyleDiaryUri(persistedMainUri)) {
      if (persistedMainUri && persistedMainUri !== sourceUri) {
        createdPersistentUris.push(persistedMainUri);
      }
      throw new Error(
        'Style Diary photo could not be stored in isolated Style Diary storage.'
      );
    }
    createdPersistentUris.push(persistedMainUri);

    // 3. Generate separate 480px thumbnail into Paths.document/stylestudio/media/style-diary-thumbs/
    //    Thumbnail failure never invalidates an otherwise valid main photo.
    let thumbnailUri = null;
    let thumbnailWarning = null;
    try {
      const processedThumb = await buildThumb({
        uri: persistedMainUri,
        width: processedMain.width,
        height: processedMain.height,
      });

      if (
        processedThumb &&
        processedThumb.workingUri &&
        processedThumb.workingUri !== persistedMainUri &&
        processedThumb.workingUri !== sourceUri
      ) {
        tempCacheUris.push(processedThumb.workingUri);
      }

      if (processedThumb && processedThumb.workingUri) {
        const persistedThumbUri = await saveThumb(
          processedThumb.workingUri,
          assetId
        );
        if (checkStyleDiaryUri(persistedThumbUri)) {
          thumbnailUri = persistedThumbUri;
          createdPersistentUris.push(persistedThumbUri);
        } else {
          if (
            persistedThumbUri &&
            persistedThumbUri !== persistedMainUri &&
            persistedThumbUri !== sourceUri
          ) {
            tempCacheUris.push(persistedThumbUri);
          }
          thumbnailWarning =
            'Thumbnail could not be saved in isolated Style Diary storage; using full image instead.';
        }
      } else {
        thumbnailWarning =
          'Thumbnail generation returned no file; using full image instead.';
      }
    } catch {
      thumbnailUri = null;
      thumbnailWarning =
        'Thumbnail generation failed; full outfit photo was saved safely.';
    }

    return {
      status: 'ok',
      error: null,
      warning: thumbnailWarning,
      asset: {
        assetId,
        imageUri: persistedMainUri,
        thumbnailUri,
        width: Math.round(processedMain.width),
        height: Math.round(processedMain.height),
        sourceType:
          source === IMAGE_SOURCES.CAMERA
            ? IMAGE_SOURCES.CAMERA
            : IMAGE_SOURCES.GALLERY,
        createdAt: new Date().toISOString(),
      },
    };
  } catch (err) {
    // Roll back any persistent files created during this failed import.
    // Never delete the caller's original sourceUri.
    const rollbackUris = createdPersistentUris.filter(
      (uri) => uri && uri !== sourceUri
    );
    if (rollbackUris.length > 0) {
      cleanup(rollbackUris);
    }
    return {
      status: 'error',
      error:
        err && err.message
          ? err.message
          : 'Could not save outfit photo. Please try again.',
      warning: null,
      asset: null,
    };
  } finally {
    const safeTempUris = tempCacheUris.filter((uri) => uri && uri !== sourceUri);
    if (safeTempUris.length > 0) {
      cleanup(safeTempUris);
    }
  }
}

export async function importStyleDiaryPhotoFromGallery(deps = {}) {
  const picker = deps.imagePicker || ImagePicker;
  try {
    const permission = await picker.requestMediaLibraryPermissionsAsync();
    if (!permission || !permission.granted) {
      return {
        status: 'denied',
        error:
          'Photo library permission is needed to choose an outfit photo for My Style Diary. You can enable it in Settings.',
        warning: null,
        asset: null,
      };
    }

    const result = await picker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: false,
      quality: 1,
      exif: false,
    });

    if (!result || result.canceled || !result.assets || result.assets.length === 0) {
      return { status: 'canceled', error: null, warning: null, asset: null };
    }

    return finalizeStyleDiaryPhotoAsset(
      result.assets[0],
      IMAGE_SOURCES.GALLERY,
      deps
    );
  } catch (err) {
    return {
      status: 'error',
      error:
        err && err.message
          ? err.message
          : 'Could not open your photo library. Please try again.',
      warning: null,
      asset: null,
    };
  }
}

export async function captureStyleDiaryPhotoWithCamera(deps = {}) {
  const picker = deps.imagePicker || ImagePicker;
  try {
    const permission = await picker.requestCameraPermissionsAsync();
    if (!permission || !permission.granted) {
      return {
        status: 'denied',
        error:
          'Camera permission is needed to photograph an outfit for My Style Diary. You can enable it in Settings.',
        warning: null,
        asset: null,
      };
    }

    const result = await picker.launchCameraAsync({
      mediaTypes: ['images'],
      allowsEditing: false,
      quality: 1,
      exif: false,
    });

    if (!result || result.canceled || !result.assets || result.assets.length === 0) {
      return { status: 'canceled', error: null, warning: null, asset: null };
    }

    return finalizeStyleDiaryPhotoAsset(
      result.assets[0],
      IMAGE_SOURCES.CAMERA,
      deps
    );
  } catch (err) {
    return {
      status: 'error',
      error:
        err && err.message
          ? err.message
          : 'Camera is unavailable on this device. You can choose an outfit photo from your gallery instead.',
      warning: null,
      asset: null,
    };
  }
}
