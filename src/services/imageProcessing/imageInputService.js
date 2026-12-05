// Unified image input service for Gallery, Camera, and future My Wardrobe references.
// Requests permissions strictly on explicit user action.

import * as ImagePicker from 'expo-image-picker';
import { createImageAssetRef, IMAGE_SOURCES } from './contracts';
import {
  preprocessGarmentImage,
  validateImageCandidate,
} from './imagePreprocessor';
import { persistImmutableOriginal } from './localMediaStore';

function generateAssetId(prefix = 'asset') {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

async function finalizePickedAsset(pickedAsset, source) {
  const validation = validateImageCandidate({
    uri: pickedAsset.uri,
    width: pickedAsset.width,
    height: pickedAsset.height,
    mimeType: pickedAsset.mimeType,
  });

  if (!validation.valid) {
    return { status: 'error', error: validation.error, asset: null };
  }

  const assetId = generateAssetId('garment');
  const immutableOriginalUri = await persistImmutableOriginal(
    pickedAsset.uri,
    assetId
  );

  const processed = await preprocessGarmentImage({
    uri: immutableOriginalUri,
    width: pickedAsset.width,
    height: pickedAsset.height,
  });

  const asset = createImageAssetRef({
    id: assetId,
    originalUri: immutableOriginalUri,
    workingUri: processed.workingUri,
    width: processed.width,
    height: processed.height,
    source,
  });

  return { status: 'ok', error: null, asset };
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
 * Future My Wardrobe adapter: references the existing wardrobe image URI
 * directly without duplicating the original file on disk.
 */
export async function prepareWardrobeGarmentRef(wardrobeItem) {
  if (!wardrobeItem || !wardrobeItem.originalUri) {
    return {
      status: 'error',
      error: 'Selected wardrobe item does not have a valid image.',
      asset: null,
    };
  }

  const processed = await preprocessGarmentImage({
    uri: wardrobeItem.originalUri,
    width: wardrobeItem.width,
    height: wardrobeItem.height,
  });

  const asset = createImageAssetRef({
    id: wardrobeItem.assetId || `wardrobe-${wardrobeItem.id}`,
    originalUri: wardrobeItem.originalUri,
    workingUri: processed.workingUri,
    width: processed.width,
    height: processed.height,
    source: IMAGE_SOURCES.WARDROBE,
    wardrobeItemId: wardrobeItem.id,
  });

  return { status: 'ok', error: null, asset };
}
