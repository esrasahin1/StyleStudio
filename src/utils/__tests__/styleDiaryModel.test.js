import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const MOCK_DOC_URI = 'file:///app/Documents';
const MOCK_CACHE_URI = 'file:///app/Library/Caches';

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === '@react-native-async-storage/async-storage') {
      return {
        shortCircuit: true,
        url: 'data:text/javascript,export default { async getItem() { return null; }, async setItem() {}, async removeItem() {} };',
      };
    }

    if (specifier === 'expo-file-system') {
      return {
        shortCircuit: true,
        url: `data:text/javascript,export const Paths = { document: { uri: '${MOCK_DOC_URI}' }, cache: { uri: '${MOCK_CACHE_URI}' } }; export class Directory { constructor(base, ...parts) { const root = typeof base === 'string' ? base : base.uri; this.uri = [root, ...parts].join('/'); } create() {} } export class File { constructor(base, name) { this.uri = name ? (typeof base === 'string' ? base : base.uri) + '/' + name : base; this.exists = !String(this.uri).includes('missing-file'); } async copy() {} delete() { if (!this.exists) { throw new Error('ENOENT'); } this.exists = false; } async write() {} async base64() { return ''; } }`,
      };
    }

    if (specifier === 'expo-image-picker') {
      return {
        shortCircuit: true,
        url: 'data:text/javascript,export async function requestMediaLibraryPermissionsAsync() { return { granted: false }; } export async function requestCameraPermissionsAsync() { return { granted: false }; } export async function launchImageLibraryAsync() { return { canceled: true, assets: [] }; } export async function launchCameraAsync() { return { canceled: true, assets: [] }; }',
      };
    }

    if (specifier === 'expo-image-manipulator') {
      return {
        shortCircuit: true,
        url: 'data:text/javascript,export const SaveFormat = { JPEG: "jpeg", PNG: "png" }; export const ImageManipulator = { manipulate() { return { resize() {}, async renderAsync() { return { width: 1000, height: 1200, async saveAsync() { return { uri: "file:///app/Library/Caches/manipulated.jpg", width: 1000, height: 1200 }; } }; } }; } };',
      };
    }

    if (
      (specifier.startsWith('./') || specifier.startsWith('../')) &&
      !path.extname(specifier) &&
      context.parentURL &&
      context.parentURL.startsWith('file:')
    ) {
      const parentDir = path.dirname(fileURLToPath(context.parentURL));
      const candidate = path.resolve(parentDir, `${specifier}.js`);
      if (fs.existsSync(candidate)) {
        return {
          shortCircuit: true,
          url: pathToFileURL(candidate).href,
        };
      }
    }

    return nextResolve(specifier, context);
  },
});

const diaryModel = await import('../styleDiaryModel.js');
const storage = await import('../localStorage.js');
const mediaStore = await import('../../services/imageProcessing/localMediaStore.js');
const imageInput = await import('../../services/imageProcessing/imageInputService.js');

const SAMPLE_MAIN_URI = `${MOCK_DOC_URI}/stylestudio/media/style-diary/diary-1.jpg`;
const SAMPLE_THUMB_URI = `${MOCK_DOC_URI}/stylestudio/media/style-diary-thumbs/diary-1-thumb.jpg`;

function createMemoryStorage(initial = {}, { failWrites = false } = {}) {
  const map = new Map(Object.entries(initial));
  return {
    _map: map,
    async getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    async setItem(key, value) {
      if (failWrites) {
        throw new Error('Simulated storage write failure');
      }
      map.set(key, value);
    },
    async removeItem(key) {
      map.delete(key);
    },
  };
}

test('create, update, delete, and normalize Style Diary entries', () => {
  let state = diaryModel.createEmptyStyleDiaryState();
  assert.equal(state.schemaVersion, diaryModel.STYLE_DIARY_SCHEMA_VERSION);
  assert.deepEqual(state.entries, []);

  const addRes = diaryModel.addStyleDiaryEntry(
    state,
    {
      id: 'diary-1',
      imageUri: SAMPLE_MAIN_URI,
      thumbnailUri: SAMPLE_THUMB_URI,
      width: 1080.4,
      height: 1440.6,
      title: '  Autumn Trench & Loafers  ',
      wornDate: '2026-10-18',
      note: '  Layered over cream knit.  ',
      sourceType: 'camera',
    },
    { now: '2026-10-18T12:00:00.000Z' }
  );

  assert.equal(addRes.ok, true);
  assert.equal(addRes.entry.id, 'diary-1');
  assert.equal(addRes.entry.title, 'Autumn Trench & Loafers');
  assert.equal(addRes.entry.note, 'Layered over cream knit.');
  assert.equal(addRes.entry.wornDate, '2026-10-18');
  assert.equal(addRes.entry.width, 1080);
  assert.equal(addRes.entry.height, 1441);
  assert.equal(addRes.entry.sourceType, 'camera');
  assert.equal(addRes.entry.createdAt, '2026-10-18T12:00:00.000Z');
  assert.equal(addRes.entry.updatedAt, '2026-10-18T12:00:00.000Z');
  state = addRes.state;

  const updateRes = diaryModel.updateStyleDiaryEntry(
    state,
    'diary-1',
    {
      title: 'Updated Trench Look',
      wornDate: '2026-10-20',
      note: 'Added burgundy scarf.',
    },
    { now: '2026-10-20T09:30:00.000Z' }
  );

  assert.equal(updateRes.ok, true);
  assert.equal(updateRes.entry.id, 'diary-1');
  assert.equal(updateRes.entry.createdAt, '2026-10-18T12:00:00.000Z');
  assert.equal(updateRes.entry.updatedAt, '2026-10-20T09:30:00.000Z');
  assert.equal(updateRes.entry.title, 'Updated Trench Look');
  assert.equal(updateRes.entry.wornDate, '2026-10-20');
  assert.equal(updateRes.entry.note, 'Added burgundy scarf.');
  state = updateRes.state;

  // Reject malformed wornDate patch without mutating state
  const badDateUpdate = diaryModel.updateStyleDiaryEntry(state, 'diary-1', {
    wornDate: '2025-02-29',
  });
  assert.equal(badDateUpdate.ok, false);
  assert.equal(badDateUpdate.state.entries[0].wornDate, '2026-10-20');

  // Delete entry
  const deleteRes = diaryModel.deleteStyleDiaryEntry(state, 'diary-1');
  assert.equal(deleteRes.ok, true);
  assert.equal(deleteRes.deletedEntry.id, 'diary-1');
  assert.equal(deleteRes.state.entries.length, 0);
});

test('date validation, formatting, and newest-first sorting', () => {
  assert.equal(diaryModel.normalizeStyleDiaryDate('2024-02-29'), '2024-02-29'); // leap year
  assert.equal(diaryModel.normalizeStyleDiaryDate('2025-02-29'), null); // non-leap year
  assert.equal(diaryModel.normalizeStyleDiaryDate('2026-02-30'), null);
  assert.equal(diaryModel.normalizeStyleDiaryDate('2026-13-01'), null);
  assert.equal(diaryModel.normalizeStyleDiaryDate('10/18/2026'), null);
  assert.equal(diaryModel.normalizeStyleDiaryDate(''), null);
  assert.equal(diaryModel.formatStyleDiaryDateLabel('2026-10-18'), 'Oct 18, 2026');
  assert.equal(diaryModel.formatStyleDiaryDateLabel('invalid'), '');

  let state = diaryModel.createEmptyStyleDiaryState();
  state = diaryModel.addStyleDiaryEntry(
    state,
    {
      id: 'older',
      imageUri: `${MOCK_DOC_URI}/stylestudio/media/style-diary/older.jpg`,
      wornDate: '2026-09-01',
    },
    { now: '2026-10-01T10:00:00.000Z' }
  ).state;

  state = diaryModel.addStyleDiaryEntry(
    state,
    {
      id: 'newest-worn',
      imageUri: `${MOCK_DOC_URI}/stylestudio/media/style-diary/newest.jpg`,
      wornDate: '2026-11-05',
    },
    { now: '2026-10-02T10:00:00.000Z' }
  ).state;

  state = diaryModel.addStyleDiaryEntry(
    state,
    {
      id: 'no-worn-date',
      imageUri: `${MOCK_DOC_URI}/stylestudio/media/style-diary/middle.jpg`,
      wornDate: null,
    },
    { now: '2026-10-15T10:00:00.000Z' }
  ).state;

  assert.deepEqual(
    state.entries.map((e) => e.id),
    ['newest-worn', 'no-worn-date', 'older']
  );
});

test('security: rejects base64, HTTP(S), cache, traversal, backslash, directory-only, nested, sibling, query, fragment, and foreign-directory URIs in model and media store', () => {
  const maliciousUris = [
    '',
    '   ',
    'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
    'https://example.com/stylestudio/media/style-diary/outfit.jpg',
    'http://example.com/stylestudio/media/style-diary/outfit.jpg',
    'content://media/external/images/media/123',
    // Cache & temporary paths
    `${MOCK_CACHE_URI}/stylestudio/media/style-diary/diary-1.jpg`,
    'file:///app/Library/Caches/ImagePicker/abc.jpg',
    'file:///app/Caches/stylestudio/photo.jpg',
    'file:///app/cache/ImageManipulator/out.jpg',
    'file:///var/tmp/stylestudio/media/style-diary/photo.jpg',
    'file:///app/temp/stylestudio/media/style-diary/photo.jpg',
    // Foreign persistent directories
    `${MOCK_DOC_URI}/stylestudio/media/wardrobe/garment-1.jpg`,
    `${MOCK_DOC_URI}/stylestudio/media/thumbnails/garment-1-thumb.jpg`,
    `${MOCK_DOC_URI}/stylestudio/media/experiments/exp-1.jpg`,
    `${MOCK_DOC_URI}/stylestudio/media/originals/orig-1.jpg`,
    `${MOCK_DOC_URI}/stylestudio/media/masks/mask-1.png`,
    `${MOCK_DOC_URI}/private-file.jpg`,
    // Literal traversal
    `${MOCK_DOC_URI}/stylestudio/media/style-diary/../wardrobe/garment-1.jpg`,
    `${MOCK_DOC_URI}/stylestudio/media/style-diary/..`,
    `${MOCK_DOC_URI}/stylestudio/media/style-diary/.`,
    // Percent-encoded traversal & encoded characters
    `${MOCK_DOC_URI}/stylestudio/media/style-diary/%2e%2e/wardrobe/garment-1.jpg`,
    `${MOCK_DOC_URI}/stylestudio/media/style-diary/%2e%2e%2fwardrobe%2fgarment-1.jpg`,
    `${MOCK_DOC_URI}/stylestudio/media/style-diary/diary%201.jpg`,
    // Backslash traversal
    `${MOCK_DOC_URI}/stylestudio/media/style-diary/..\\wardrobe\\garment-1.jpg`,
    `${MOCK_DOC_URI}/stylestudio/media/style-diary\\diary-1.jpg`,
    // Directory-only URIs (empty filename)
    `${MOCK_DOC_URI}/stylestudio/media/style-diary/`,
    `${MOCK_DOC_URI}/stylestudio/media/style-diary-thumbs/`,
    // Nested subdirectories
    `${MOCK_DOC_URI}/stylestudio/media/style-diary/sub/diary-1.jpg`,
    `${MOCK_DOC_URI}/stylestudio/media/style-diary-thumbs/nested/thumb.jpg`,
    // Sibling prefix directory
    `${MOCK_DOC_URI}/stylestudio/media/style-diary-evil/diary-1.jpg`,
    `${MOCK_DOC_URI}/stylestudio/media/style-diary-thumbs-evil/thumb.jpg`,
    // Query strings, fragments, null bytes
    `${MOCK_DOC_URI}/stylestudio/media/style-diary/diary-1.jpg?delete=1`,
    `${MOCK_DOC_URI}/stylestudio/media/style-diary/diary-1.jpg#frag`,
    `${MOCK_DOC_URI}/stylestudio/media/style-diary/diary-1.jpg\0.png`,
  ];

  for (const uri of maliciousUris) {
    assert.equal(
      mediaStore.isStyleDiaryMediaUri(uri),
      false,
      `isStyleDiaryMediaUri must reject: ${uri}`
    );
    assert.equal(
      diaryModel.isSafeStyleDiaryFileUri(uri),
      false,
      `isSafeStyleDiaryFileUri must reject: ${uri}`
    );
    const created = diaryModel.createStyleDiaryEntry({ imageUri: uri });
    assert.equal(created, null, `createStyleDiaryEntry must reject: ${uri}`);
  }

  // Valid flat files directly inside the two isolated directories pass both checks
  assert.equal(mediaStore.isStyleDiaryMediaUri(SAMPLE_MAIN_URI), true);
  assert.equal(mediaStore.isStyleDiaryMediaUri(SAMPLE_THUMB_URI), true);
  assert.equal(diaryModel.isSafeStyleDiaryFileUri(SAMPLE_MAIN_URI), true);
  assert.equal(diaryModel.isSafeStyleDiaryFileUri(SAMPLE_THUMB_URI), true);

  // Valid main URI with unsafe thumbnailUri drops thumbnailUri to null instead of failing
  const entry = diaryModel.createStyleDiaryEntry({
    id: 'safe-main',
    imageUri: SAMPLE_MAIN_URI,
    thumbnailUri: 'data:image/jpeg;base64,AAAA',
  });
  assert.ok(entry);
  assert.equal(entry.imageUri, SAMPLE_MAIN_URI);
  assert.equal(entry.thumbnailUri, null);
});

test('enforces title (80), note (300), and max entries (200) limits', () => {
  const longTitle = 'A'.repeat(120);
  const longNote = 'B'.repeat(400);

  const entry = diaryModel.createStyleDiaryEntry({
    id: 'limits-1',
    imageUri: SAMPLE_MAIN_URI,
    title: longTitle,
    note: longNote,
  });

  assert.equal(entry.title.length, diaryModel.STYLE_DIARY_MAX_TITLE_LENGTH);
  assert.equal(entry.note.length, diaryModel.STYLE_DIARY_MAX_NOTE_LENGTH);

  const rawMany = Array.from({ length: 205 }, (_, i) => ({
    id: `diary-${String(i).padStart(3, '0')}`,
    imageUri: `${MOCK_DOC_URI}/stylestudio/media/style-diary/diary-${i}.jpg`,
    createdAt: new Date(Date.UTC(2026, 0, 1) + i * 60000).toISOString(),
    updatedAt: new Date(Date.UTC(2026, 0, 1) + i * 60000).toISOString(),
  }));

  const normalized = diaryModel.validateAndNormalizeStyleDiaryState({
    schemaVersion: 1,
    entries: rawMany,
  });
  assert.equal(normalized.valid, true);
  assert.equal(normalized.state.entries.length, diaryModel.STYLE_DIARY_MAX_ENTRIES);
  assert.equal(normalized.state.entries[0].id, 'diary-204');

  const overflow = diaryModel.addStyleDiaryEntry(normalized.state, {
    id: 'diary-overflow',
    imageUri: `${MOCK_DOC_URI}/stylestudio/media/style-diary/overflow.jpg`,
  });
  assert.equal(overflow.ok, false);
  assert.equal(overflow.state.entries.length, diaryModel.STYLE_DIARY_MAX_ENTRIES);
});

test('security: deletion isolation blocks foreign directories, revalidates malicious plans in executor, protects shared files, and handles missing files safely', () => {
  const wardrobeUri = `${MOCK_DOC_URI}/stylestudio/media/wardrobe/garment-1.jpg`;
  const experimentUri = `${MOCK_DOC_URI}/stylestudio/media/experiments/exp-1.jpg`;
  const encodedTraversalUri = `${MOCK_DOC_URI}/stylestudio/media/style-diary/%2e%2e/wardrobe/garment-1.jpg`;
  const dirOnlyUri = `${MOCK_DOC_URI}/stylestudio/media/style-diary/`;
  const siblingUri = `${MOCK_DOC_URI}/stylestudio/media/style-diary-evil/diary-9.jpg`;
  const diaryMainUri = `${MOCK_DOC_URI}/stylestudio/media/style-diary/diary-9.jpg`;
  const diaryThumbUri = `${MOCK_DOC_URI}/stylestudio/media/style-diary-thumbs/diary-9-thumb.jpg`;

  // 1. Foreign directory deletion rejection via planner + executor
  const deletedByMock = [];
  const fakeDelete = (uri) => {
    deletedByMock.push(uri);
    return true;
  };

  const hostileEntry = {
    id: 'hostile',
    imageUri: wardrobeUri,
    thumbnailUri: experimentUri,
  };
  const hostileResult = mediaStore.executeSafeStyleDiaryDeletion(
    hostileEntry,
    [hostileEntry],
    fakeDelete
  );
  assert.deepEqual(hostileResult.urisToDelete, []);
  assert.deepEqual(hostileResult.deletedUris, []);
  assert.deepEqual(deletedByMock, []);
  assert.ok(
    hostileResult.preservedReasons.includes('outside_style_diary_directory')
  );

  // 2. Executor-level independent revalidation against a malicious planner
  const executorCalls = [];
  const maliciousPlanner = () => ({
    urisToDelete: [
      wardrobeUri,
      encodedTraversalUri,
      dirOnlyUri,
      siblingUri,
      diaryMainUri,
    ],
    preservedReasons: [],
  });
  const executorRes = mediaStore.executeSafeStyleDiaryDeletion(
    { id: 'diary-9', imageUri: diaryMainUri },
    [],
    (uri) => {
      executorCalls.push(uri);
      return true;
    },
    maliciousPlanner
  );
  assert.deepEqual(executorCalls, [diaryMainUri]);
  assert.deepEqual(executorRes.deletedUris, [diaryMainUri]);
  assert.deepEqual(executorRes.skippedInvalidUris, [
    wardrobeUri,
    encodedTraversalUri,
    dirOnlyUri,
    siblingUri,
  ]);
  assert.ok(
    executorRes.preservedReasons.includes('executor_rejected_invalid_uri')
  );

  // 3. Legitimate diary entry deletes ONLY its own isolated files
  const validEntry = {
    id: 'diary-9',
    imageUri: diaryMainUri,
    thumbnailUri: diaryThumbUri,
  };
  const validResult = mediaStore.executeSafeStyleDiaryDeletion(
    validEntry,
    [validEntry],
    fakeDelete
  );
  assert.deepEqual(validResult.deletedUris, [diaryMainUri, diaryThumbUri]);
  assert.deepEqual(deletedByMock, [diaryMainUri, diaryThumbUri]);

  // 4. Shared file reference protection (even with whitespace padding)
  const sharedResult = mediaStore.planSafeStyleDiaryDeletion(validEntry, [
    validEntry,
    { id: 'diary-10', imageUri: ` ${diaryMainUri} `, thumbnailUri: null },
  ]);
  assert.deepEqual(sharedResult.urisToDelete, [diaryThumbUri]);
  assert.ok(
    sharedResult.preservedReasons.includes('referenced_by_other_diary_entry')
  );

  // 5. Missing-file deletion does not throw (exercising real deleteFileSafe with exists=false)
  const missingMainUri = `${MOCK_DOC_URI}/stylestudio/media/style-diary/missing-file.jpg`;
  const missingEntry = {
    id: 'diary-missing',
    imageUri: missingMainUri,
    thumbnailUri: null,
  };
  assert.equal(mediaStore.deleteFileSafe(missingMainUri), false);
  const missingRes = mediaStore.executeSafeStyleDiaryDeletion(
    missingEntry,
    [missingEntry]
  );
  assert.deepEqual(missingRes.deletedUris, []);
  assert.deepEqual(missingRes.missingUris, [missingMainUri]);
  assert.deepEqual(missingRes.skippedInvalidUris, []);
});

test('security: photo import verifies main+thumbnail persistence, temp cleanup, invalid-thumb cleanup, main rollback, and never deletes original source', async () => {
  // 1. Permission denied (gallery & camera) & cancellation
  const deniedGallery = await imageInput.importStyleDiaryPhotoFromGallery({
    imagePicker: {
      async requestMediaLibraryPermissionsAsync() {
        return { granted: false };
      },
    },
  });
  assert.equal(deniedGallery.status, 'denied');
  assert.equal(deniedGallery.asset, null);

  const deniedCamera = await imageInput.captureStyleDiaryPhotoWithCamera({
    imagePicker: {
      async requestCameraPermissionsAsync() {
        return { granted: false };
      },
    },
  });
  assert.equal(deniedCamera.status, 'denied');
  assert.equal(deniedCamera.asset, null);

  const canceledGallery = await imageInput.importStyleDiaryPhotoFromGallery({
    imagePicker: {
      async requestMediaLibraryPermissionsAsync() {
        return { granted: true };
      },
      async launchImageLibraryAsync() {
        return { canceled: true, assets: [] };
      },
    },
  });
  assert.equal(canceledGallery.status, 'canceled');
  assert.equal(canceledGallery.asset, null);

  // 2. Full happy-path: main + thumbnail persisted in isolated directories,
  //    BOTH main and thumbnail temp files cleaned, sourceUri NEVER deleted
  const happySourceUri = `${MOCK_CACHE_URI}/ImagePicker/happy-source.jpg`;
  const happyTempMain = `${MOCK_CACHE_URI}/ImageManipulator/happy-main.jpg`;
  const happyTempThumb = `${MOCK_CACHE_URI}/ImageManipulator/happy-thumb.jpg`;
  const happyMainDest = `${MOCK_DOC_URI}/stylestudio/media/style-diary/diary-happy.jpg`;
  const happyThumbDest = `${MOCK_DOC_URI}/stylestudio/media/style-diary-thumbs/diary-happy-thumb.jpg`;
  const happyCleaned = [];

  const happyRes = await imageInput.finalizeStyleDiaryPhotoAsset(
    {
      uri: happySourceUri,
      width: 2400,
      height: 3200,
      mimeType: 'image/jpeg',
    },
    'gallery',
    {
      generateAssetId: () => 'diary-happy',
      preprocessGarmentImage: async () => ({
        workingUri: happyTempMain,
        width: 1080,
        height: 1440,
      }),
      persistStyleDiaryImage: async () => happyMainDest,
      generateWardrobeThumbnail: async () => ({
        workingUri: happyTempThumb,
        width: 360,
        height: 480,
      }),
      persistStyleDiaryThumbnail: async () => happyThumbDest,
      cleanupTempFiles: (uris) => {
        happyCleaned.push(...uris);
        return uris.length;
      },
    }
  );
  assert.equal(happyRes.status, 'ok');
  assert.equal(happyRes.warning, null);
  assert.equal(happyRes.asset.imageUri, happyMainDest);
  assert.equal(happyRes.asset.thumbnailUri, happyThumbDest);
  assert.equal(happyRes.asset.sourceType, 'gallery');
  assert.deepEqual(happyCleaned, [happyTempMain, happyTempThumb]);
  assert.equal(happyCleaned.includes(happySourceUri), false);

  // 3. Invalid thumbnail persistence location (e.g. wardrobe/thumbnails) is rejected & cleaned up
  //    while preserving the valid main image and never deleting sourceUri
  const badThumbSource = `${MOCK_CACHE_URI}/ImagePicker/thumb-source.jpg`;
  const badThumbTempMain = `${MOCK_CACHE_URI}/ImageManipulator/thumb-main.jpg`;
  const badThumbTempThumb = `${MOCK_CACHE_URI}/ImageManipulator/thumb-temp.jpg`;
  const validMainUri = `${MOCK_DOC_URI}/stylestudio/media/style-diary/diary-thumb-fallback.jpg`;
  const wrongThumbDest = `${MOCK_DOC_URI}/stylestudio/media/thumbnails/wrong-thumb.jpg`;
  const badThumbCleaned = [];

  const badThumbRes = await imageInput.finalizeStyleDiaryPhotoAsset(
    {
      uri: badThumbSource,
      width: 2000,
      height: 3000,
      mimeType: 'image/jpeg',
    },
    'camera',
    {
      generateAssetId: () => 'diary-thumb-fallback',
      preprocessGarmentImage: async () => ({
        workingUri: badThumbTempMain,
        width: 960,
        height: 1440,
      }),
      persistStyleDiaryImage: async () => validMainUri,
      generateWardrobeThumbnail: async () => ({
        workingUri: badThumbTempThumb,
        width: 320,
        height: 480,
      }),
      persistStyleDiaryThumbnail: async () => wrongThumbDest,
      cleanupTempFiles: (uris) => {
        badThumbCleaned.push(...uris);
        return uris.length;
      },
    }
  );
  assert.equal(badThumbRes.status, 'ok');
  assert.equal(badThumbRes.asset.imageUri, validMainUri);
  assert.equal(badThumbRes.asset.thumbnailUri, null);
  assert.ok(badThumbRes.warning);
  assert.ok(badThumbCleaned.includes(badThumbTempMain));
  assert.ok(badThumbCleaned.includes(badThumbTempThumb));
  assert.ok(badThumbCleaned.includes(wrongThumbDest));
  assert.equal(badThumbCleaned.includes(validMainUri), false);
  assert.equal(badThumbCleaned.includes(badThumbSource), false);

  // 4. Main persistence failure into a non-Style-Diary document directory (e.g. wardrobe/)
  //    is rejected by isStyleDiaryMediaUri, rolled back, temp cleaned, sourceUri never deleted
  const failSourceUri = `${MOCK_CACHE_URI}/ImagePicker/original-source.jpg`;
  const failTempMain = `${MOCK_CACHE_URI}/ImageManipulator/temp-main.jpg`;
  const wrongMainDest = `${MOCK_DOC_URI}/stylestudio/media/wardrobe/diary-misrouted.jpg`;
  const cleanedOnFailure = [];

  const failRes = await imageInput.finalizeStyleDiaryPhotoAsset(
    {
      uri: failSourceUri,
      width: 1200,
      height: 1600,
      mimeType: 'image/jpeg',
    },
    'gallery',
    {
      generateAssetId: () => 'diary-fail',
      preprocessGarmentImage: async () => ({
        workingUri: failTempMain,
        width: 1080,
        height: 1440,
      }),
      persistStyleDiaryImage: async () => wrongMainDest,
      cleanupTempFiles: (uris) => {
        cleanedOnFailure.push(...uris);
        return uris.length;
      },
    }
  );
  assert.equal(failRes.status, 'error');
  assert.equal(failRes.asset, null);
  assert.ok(cleanedOnFailure.includes(wrongMainDest));
  assert.ok(cleanedOnFailure.includes(failTempMain));
  assert.equal(cleanedOnFailure.includes(failSourceUri), false);
});

test('localStorage persists @stylestudio/styleDiaryEntries and preserves legacy keys', async () => {
  assert.equal(
    storage.STORAGE_KEYS.STYLE_DIARY_ENTRIES,
    '@stylestudio/styleDiaryEntries'
  );
  assert.equal(storage.STORAGE_KEYS.WARDROBE_ITEMS, '@stylestudio/wardrobeItems');
  assert.equal(storage.STORAGE_KEYS.SUITCASE_TRIPS, '@stylestudio/suitcaseTrips');
  assert.equal(
    storage.STORAGE_KEYS.USER_STYLE_PROFILE,
    '@stylestudio/userStyleProfile'
  );

  const mem = createMemoryStorage({
    [storage.STORAGE_KEYS.USER_STYLE_PROFILE]: JSON.stringify({
      schemaVersion: 1,
      preferredStyles: ['minimalist'],
      favoriteColors: [],
      occasions: [],
      preferredSeasons: [],
    }),
  });

  const initialLoad = await storage.loadStyleDiaryEntries(mem);
  assert.equal(initialLoad, null);

  const saved = await storage.saveStyleDiaryEntries(
    {
      schemaVersion: 1,
      entries: [
        {
          id: 'diary-saved-1',
          imageUri: SAMPLE_MAIN_URI,
          thumbnailUri: SAMPLE_THUMB_URI,
          width: 1080,
          height: 1440,
          title: 'Evening Linen',
          wornDate: '2026-08-12',
          note: 'Dinner by the coast.',
          sourceType: 'gallery',
          createdAt: '2026-08-12T18:00:00.000Z',
          updatedAt: '2026-08-12T18:00:00.000Z',
        },
        {
          id: 'bad-base64',
          imageUri: 'data:image/jpeg;base64,/9j/4AAQ',
        },
        {
          id: 'bad-foreign-file',
          imageUri: `${MOCK_DOC_URI}/stylestudio/media/wardrobe/garment-1.jpg`,
        },
      ],
    },
    mem
  );
  assert.equal(saved, true);

  const rawPersisted = mem._map.get(storage.STORAGE_KEYS.STYLE_DIARY_ENTRIES);
  assert.ok(rawPersisted);
  assert.equal(rawPersisted.includes('data:image'), false);
  assert.equal(rawPersisted.includes('/wardrobe/'), false);

  const reloaded = await storage.loadStyleDiaryEntries(mem);
  assert.equal(reloaded.schemaVersion, 1);
  assert.equal(reloaded.entries.length, 1);
  assert.equal(reloaded.entries[0].id, 'diary-saved-1');
  assert.equal(reloaded.entries[0].title, 'Evening Linen');

  const legacyProfile = await storage.loadUserStyleProfile(mem);
  assert.deepEqual(legacyProfile.preferredStyles, ['minimalist']);
});
