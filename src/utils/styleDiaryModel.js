// Pure local-first data model, validation, sanitization, and CRUD utilities
// for StyleStudio's My Style Diary feature (schemaVersion: 1).
// Stores metadata and persistent local file URIs only — never base64 image data.

export const STYLE_DIARY_SCHEMA_VERSION = 1;
export const STYLE_DIARY_MAX_TITLE_LENGTH = 80;
export const STYLE_DIARY_MAX_NOTE_LENGTH = 300;
export const STYLE_DIARY_MAX_ENTRIES = 200;

export const STYLE_DIARY_SOURCE_TYPES = Object.freeze({
  CAMERA: 'camera',
  GALLERY: 'gallery',
});

export const DEFAULT_STYLE_DIARY_STATE = Object.freeze({
  schemaVersion: STYLE_DIARY_SCHEMA_VERSION,
  entries: Object.freeze([]),
});

const ALLOWED_SOURCE_TYPES = new Set(Object.values(STYLE_DIARY_SOURCE_TYPES));

const CACHE_OR_TEMP_URI_PATTERNS = [
  '/library/caches/',
  '/caches/',
  '/cache/',
  '/imagemanipulator/',
  '/imagepicker/',
  '/stylestudio/tmp/',
  '/tmp/',
  '/temp/',
];

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export function generateStyleDiaryEntryId(prefix = 'diary') {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

const STYLE_DIARY_PERSISTENT_URI_RE =
  /\/stylestudio\/media\/(style-diary|style-diary-thumbs)\/([A-Za-z0-9._-]+)$/;

/**
 * Rejects empty values, embedded base64/data URIs, remote HTTP(S) URLs,
 * platform content URIs, cache/temporary paths, encoded or literal traversal,
 * backslashes, query strings, fragments, and any path outside StyleStudio's
 * isolated style-diary / style-diary-thumbs directories.
 */
export function isSafeStyleDiaryFileUri(uri) {
  if (typeof uri !== 'string') {
    return false;
  }
  const trimmed = uri.trim();
  if (!trimmed) {
    return false;
  }
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('data:') ||
    lower.startsWith('http://') ||
    lower.startsWith('https://') ||
    lower.startsWith('blob:')
  ) {
    return false;
  }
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
  if (CACHE_OR_TEMP_URI_PATTERNS.some((pattern) => lower.includes(pattern))) {
    return false;
  }

  const match = STYLE_DIARY_PERSISTENT_URI_RE.exec(trimmed);
  if (!match) {
    return false;
  }
  const filename = match[2];
  if (!filename || filename === '.' || filename === '..') {
    return false;
  }

  return true;
}

/**
 * Validates and normalizes a local calendar date in YYYY-MM-DD format.
 * Returns null for empty, malformed, or non-existent calendar dates (e.g. 2025-02-29).
 */
export function normalizeStyleDiaryDate(value) {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return `${match[1]}-${match[2]}-${match[3]}`;
}

/**
 * Formats a validated YYYY-MM-DD date string into a human-readable editorial label
 * (e.g. "Oct 18, 2026") without timezone drift.
 */
export function formatStyleDiaryDateLabel(dateKey) {
  const clean = normalizeStyleDiaryDate(dateKey);
  if (!clean) {
    return '';
  }
  const [yearStr, monthStr, dayStr] = clean.split('-');
  const monthLabel = SHORT_MONTHS[Number(monthStr) - 1] || '';
  const dayNum = Number(dayStr);
  return `${monthLabel} ${dayNum}, ${yearStr}`;
}

function normalizePositiveDimension(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return null;
  }
  const rounded = Math.round(value);
  return rounded >= 1 ? rounded : null;
}

function normalizeIsoTimestamp(value) {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  const parsed = Date.parse(trimmed);
  if (Number.isNaN(parsed)) {
    return null;
  }
  return new Date(parsed).toISOString();
}

function normalizeOptionalText(value, maxLength) {
  if (typeof value !== 'string') {
    return '';
  }
  return value.trim().slice(0, maxLength);
}

export function normalizeStyleDiarySourceType(value) {
  if (typeof value === 'string') {
    const clean = value.trim().toLowerCase();
    if (ALLOWED_SOURCE_TYPES.has(clean)) {
      return clean;
    }
  }
  return STYLE_DIARY_SOURCE_TYPES.GALLERY;
}

function getEntrySortDateKey(entry) {
  if (entry && typeof entry.wornDate === 'string' && entry.wornDate.length === 10) {
    return entry.wornDate;
  }
  if (entry && typeof entry.createdAt === 'string' && entry.createdAt.length >= 10) {
    return entry.createdAt.slice(0, 10);
  }
  return '';
}

/**
 * Returns a new array sorted newest-first by wornDate (falling back to createdAt date),
 * then createdAt timestamp, then id.
 */
export function sortStyleDiaryEntries(entries = []) {
  if (!Array.isArray(entries)) {
    return [];
  }
  return [...entries].sort((a, b) => {
    const dateA = getEntrySortDateKey(a);
    const dateB = getEntrySortDateKey(b);
    if (dateA !== dateB) {
      return dateB.localeCompare(dateA);
    }
    const createdA = (a && a.createdAt) || '';
    const createdB = (b && b.createdAt) || '';
    if (createdA !== createdB) {
      return createdB.localeCompare(createdA);
    }
    const idA = (a && a.id) || '';
    const idB = (b && b.id) || '';
    return idB.localeCompare(idA);
  });
}

/**
 * Validates and normalizes a single Style Diary entry.
 * Rejects entries without a valid persistent local imageUri.
 */
export function validateAndNormalizeStyleDiaryEntry(raw, options = {}) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, error: 'Style Diary entry must be an object.', entry: null };
  }

  const id =
    typeof raw.id === 'string' && raw.id.trim().length > 0
      ? raw.id.trim().slice(0, 120)
      : options.generateId
        ? generateStyleDiaryEntryId()
        : '';

  if (!id) {
    return { valid: false, error: 'Style Diary entry id is required.', entry: null };
  }

  if (!isSafeStyleDiaryFileUri(raw.imageUri)) {
    return {
      valid: false,
      error: 'Style Diary entry requires a valid persistent local image URI.',
      entry: null,
    };
  }
  const imageUri = raw.imageUri.trim();

  const thumbnailUri = isSafeStyleDiaryFileUri(raw.thumbnailUri)
    ? raw.thumbnailUri.trim()
    : null;

  const fallbackNow =
    options.defaultTimestamp === false
      ? '1970-01-01T00:00:00.000Z'
      : options.now || new Date().toISOString();

  const createdAt = normalizeIsoTimestamp(raw.createdAt) || fallbackNow;
  const updatedAt = normalizeIsoTimestamp(raw.updatedAt) || createdAt;

  const entry = {
    id,
    imageUri,
    thumbnailUri,
    width: normalizePositiveDimension(raw.width),
    height: normalizePositiveDimension(raw.height),
    title: normalizeOptionalText(raw.title, STYLE_DIARY_MAX_TITLE_LENGTH),
    wornDate: normalizeStyleDiaryDate(raw.wornDate),
    note: normalizeOptionalText(raw.note, STYLE_DIARY_MAX_NOTE_LENGTH),
    sourceType: normalizeStyleDiarySourceType(raw.sourceType),
    createdAt,
    updatedAt,
  };

  return { valid: true, error: null, entry };
}

/**
 * Validates and normalizes the persisted Style Diary container state.
 * Accepts either `{ schemaVersion, entries }` or a raw entries array.
 * Drops malformed entries, deduplicates by id, sorts newest-first, and enforces
 * STYLE_DIARY_MAX_ENTRIES (200).
 */
export function validateAndNormalizeStyleDiaryState(raw, options = {}) {
  if (!raw || typeof raw !== 'object') {
    return { valid: false, error: 'Style Diary state must be an object or array.', state: null };
  }

  let rawEntries = null;
  if (Array.isArray(raw)) {
    rawEntries = raw;
  } else if (Array.isArray(raw.entries)) {
    rawEntries = raw.entries;
  } else {
    return { valid: false, error: 'Style Diary state is missing an entries array.', state: null };
  }

  const seenIds = new Set();
  const normalized = [];

  for (const item of rawEntries) {
    const result = validateAndNormalizeStyleDiaryEntry(item, options);
    if (!result.valid || !result.entry) {
      continue;
    }
    if (seenIds.has(result.entry.id)) {
      continue;
    }
    seenIds.add(result.entry.id);
    normalized.push(result.entry);
  }

  const sorted = sortStyleDiaryEntries(normalized).slice(0, STYLE_DIARY_MAX_ENTRIES);

  return {
    valid: true,
    error: null,
    state: {
      schemaVersion: STYLE_DIARY_SCHEMA_VERSION,
      entries: sorted,
    },
  };
}

export function createEmptyStyleDiaryState() {
  return {
    schemaVersion: STYLE_DIARY_SCHEMA_VERSION,
    entries: [],
  };
}

/**
 * Creates a validated Style Diary entry from user/import input.
 * Returns null if the input (for example imageUri) is invalid.
 */
export function createStyleDiaryEntry(input, options = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return null;
  }
  const now = options.now || new Date().toISOString();
  const result = validateAndNormalizeStyleDiaryEntry(
    {
      ...input,
      id:
        typeof input.id === 'string' && input.id.trim().length > 0
          ? input.id.trim()
          : generateStyleDiaryEntryId(),
      createdAt: input.createdAt || now,
      updatedAt: input.updatedAt || now,
    },
    { now }
  );
  return result.valid ? result.entry : null;
}

/**
 * Adds a new entry to the Style Diary state, keeping entries newest-first
 * and enforcing STYLE_DIARY_MAX_ENTRIES (200).
 */
export function addStyleDiaryEntry(state, input, options = {}) {
  const baseResult = validateAndNormalizeStyleDiaryState(
    state || createEmptyStyleDiaryState(),
    { defaultTimestamp: false }
  );
  const currentState = baseResult.valid
    ? baseResult.state
    : createEmptyStyleDiaryState();

  const created = createStyleDiaryEntry(input, options);
  if (!created) {
    return {
      ok: false,
      error: 'Could not save outfit photo. Please provide a valid local photo.',
      state: currentState,
      entry: null,
    };
  }

  const withoutDuplicate = currentState.entries.filter((e) => e.id !== created.id);
  if (withoutDuplicate.length >= STYLE_DIARY_MAX_ENTRIES) {
    return {
      ok: false,
      error: `My Style Diary can hold up to ${STYLE_DIARY_MAX_ENTRIES} outfit photos.`,
      state: currentState,
      entry: null,
    };
  }

  const nextEntries = sortStyleDiaryEntries([created, ...withoutDuplicate]);
  return {
    ok: true,
    error: null,
    state: {
      schemaVersion: STYLE_DIARY_SCHEMA_VERSION,
      entries: nextEntries,
    },
    entry: created,
  };
}

/**
 * Updates metadata (title, wornDate, note) or photo fields on an existing entry.
 * Preserves id and createdAt, updates updatedAt, and re-sorts newest-first.
 */
export function updateStyleDiaryEntry(state, entryId, patch, options = {}) {
  const baseResult = validateAndNormalizeStyleDiaryState(
    state || createEmptyStyleDiaryState(),
    { defaultTimestamp: false }
  );
  const currentState = baseResult.valid
    ? baseResult.state
    : createEmptyStyleDiaryState();

  if (typeof entryId !== 'string' || !entryId.trim()) {
    return { ok: false, error: 'Entry id is required.', state: currentState, entry: null };
  }
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
    return { ok: false, error: 'Update patch must be an object.', state: currentState, entry: null };
  }

  const idx = currentState.entries.findIndex((e) => e.id === entryId);
  if (idx === -1) {
    return { ok: false, error: 'Style Diary entry not found.', state: currentState, entry: null };
  }

  const existing = currentState.entries[idx];
  const now = options.now || new Date().toISOString();

  // Reject invalid wornDate if caller explicitly passed a non-empty malformed string
  if (
    Object.prototype.hasOwnProperty.call(patch, 'wornDate') &&
    patch.wornDate !== null &&
    patch.wornDate !== undefined &&
    patch.wornDate !== '' &&
    normalizeStyleDiaryDate(patch.wornDate) === null
  ) {
    return {
      ok: false,
      error: 'Worn date must be a valid YYYY-MM-DD calendar date.',
      state: currentState,
      entry: null,
    };
  }

  const candidate = {
    ...existing,
    ...(Object.prototype.hasOwnProperty.call(patch, 'title')
      ? { title: patch.title }
      : {}),
    ...(Object.prototype.hasOwnProperty.call(patch, 'wornDate')
      ? { wornDate: patch.wornDate }
      : {}),
    ...(Object.prototype.hasOwnProperty.call(patch, 'note')
      ? { note: patch.note }
      : {}),
    ...(Object.prototype.hasOwnProperty.call(patch, 'imageUri')
      ? { imageUri: patch.imageUri }
      : {}),
    ...(Object.prototype.hasOwnProperty.call(patch, 'thumbnailUri')
      ? { thumbnailUri: patch.thumbnailUri }
      : {}),
    ...(Object.prototype.hasOwnProperty.call(patch, 'width')
      ? { width: patch.width }
      : {}),
    ...(Object.prototype.hasOwnProperty.call(patch, 'height')
      ? { height: patch.height }
      : {}),
    ...(Object.prototype.hasOwnProperty.call(patch, 'sourceType')
      ? { sourceType: patch.sourceType }
      : {}),
    id: existing.id,
    createdAt: existing.createdAt,
    updatedAt: now,
  };

  const validated = validateAndNormalizeStyleDiaryEntry(candidate, { now });
  if (!validated.valid || !validated.entry) {
    return {
      ok: false,
      error: validated.error || 'Updated Style Diary entry is invalid.',
      state: currentState,
      entry: null,
    };
  }

  const nextEntries = sortStyleDiaryEntries(
    currentState.entries.map((item, i) => (i === idx ? validated.entry : item))
  );

  return {
    ok: true,
    error: null,
    state: {
      schemaVersion: STYLE_DIARY_SCHEMA_VERSION,
      entries: nextEntries,
    },
    entry: validated.entry,
  };
}

/**
 * Deletes an entry by id from the Style Diary state.
 * Returns the deleted entry so callers can safely clean up isolated media files.
 */
export function deleteStyleDiaryEntry(state, entryId) {
  const baseResult = validateAndNormalizeStyleDiaryState(
    state || createEmptyStyleDiaryState(),
    { defaultTimestamp: false }
  );
  const currentState = baseResult.valid
    ? baseResult.state
    : createEmptyStyleDiaryState();

  if (typeof entryId !== 'string' || !entryId.trim()) {
    return { ok: false, state: currentState, deletedEntry: null };
  }

  const target = currentState.entries.find((e) => e.id === entryId) || null;
  if (!target) {
    return { ok: false, state: currentState, deletedEntry: null };
  }

  const nextEntries = currentState.entries.filter((e) => e.id !== entryId);
  return {
    ok: true,
    state: {
      schemaVersion: STYLE_DIARY_SCHEMA_VERSION,
      entries: nextEntries,
    },
    deletedEntry: target,
  };
}
