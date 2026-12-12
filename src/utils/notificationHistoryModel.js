// Pure, versioned Notification History & Deduplication Ledger for StyleStudio (Stage 1).
// Tracks logical notification deliveries, scheduled entries, cancellations, and
// weather-event decisions in a provider-agnostic format suitable for both local
// notifications and future remote push backends. Never stores secrets or URIs.

import { NOTIFICATION_CATEGORY_IDS } from './notificationPreferencesModel.js';

export const NOTIFICATION_HISTORY_SCHEMA_VERSION = 1;
export const MAX_NOTIFICATION_HISTORY_RECORDS = 200;

export const NOTIFICATION_RECORD_STATUSES = {
  SCHEDULED: 'scheduled',
  DELIVERED: 'delivered',
  CANCELLED: 'cancelled',
};

export const NOTIFICATION_PROVIDERS = {
  LOCAL: 'local',
  EXPO_PUSH: 'expo_push',
  REMOTE_PUSH: 'remote_push',
  IN_APP: 'in_app',
};

const VALID_CATEGORIES = new Set(NOTIFICATION_CATEGORY_IDS);
const VALID_STATUSES = new Set(Object.values(NOTIFICATION_RECORD_STATUSES));
const VALID_PROVIDERS = new Set(Object.values(NOTIFICATION_PROVIDERS));
const VALID_WEATHER_DECISIONS = new Set([
  'pending',
  'apply_alternative',
  'keep_original',
]);

function isUnsafeToken(value) {
  const lower = value.toLowerCase();
  return (
    lower.startsWith('data:') ||
    lower.startsWith('file://') ||
    lower.startsWith('content://') ||
    lower.startsWith('ph://') ||
    lower.startsWith('http://') ||
    lower.startsWith('https://')
  );
}

function normalizeSafeKey(value, maxLength = 160) {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > maxLength || isUnsafeToken(trimmed)) {
    return null;
  }
  return trimmed;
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

function sanitizeHistoryRecord(raw, fallbackIso) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }

  const category =
    typeof raw.category === 'string' ? raw.category.trim() : '';
  if (!VALID_CATEGORIES.has(category)) {
    return null;
  }

  const dedupeKey = normalizeSafeKey(raw.dedupeKey, 180);
  if (!dedupeKey) {
    return null;
  }

  const entityKey = normalizeSafeKey(raw.entityKey, 140);
  const providerNotificationId = normalizeSafeKey(
    raw.providerNotificationId,
    140
  );
  const weatherEventId = normalizeSafeKey(raw.weatherEventId, 160);

  const rawStatus =
    typeof raw.status === 'string' ? raw.status.trim().toLowerCase() : '';
  const status = VALID_STATUSES.has(rawStatus)
    ? rawStatus
    : NOTIFICATION_RECORD_STATUSES.SCHEDULED;

  const rawProvider =
    typeof raw.provider === 'string' ? raw.provider.trim().toLowerCase() : '';
  const provider = VALID_PROVIDERS.has(rawProvider)
    ? rawProvider
    : NOTIFICATION_PROVIDERS.LOCAL;

  const recordedAt = normalizeIsoTimestamp(raw.recordedAt) || fallbackIso;
  const scheduledFor = normalizeIsoTimestamp(raw.scheduledFor);
  const deliveredAt = normalizeIsoTimestamp(raw.deliveredAt);
  const cancelledAt = normalizeIsoTimestamp(raw.cancelledAt);

  const rawDecision =
    typeof raw.userDecision === 'string'
      ? raw.userDecision.trim().toLowerCase()
      : '';
  const userDecision = VALID_WEATHER_DECISIONS.has(rawDecision)
    ? rawDecision
    : null;

  const id = normalizeSafeKey(raw.id, 180) || `nh_${dedupeKey}`;

  return {
    id,
    category,
    dedupeKey,
    entityKey,
    provider,
    providerNotificationId,
    status,
    scheduledFor,
    recordedAt,
    deliveredAt,
    cancelledAt,
    weatherEventId,
    userDecision,
  };
}

export function createEmptyNotificationHistory(
  nowIso = new Date().toISOString()
) {
  const safeIso = normalizeIsoTimestamp(nowIso) || new Date().toISOString();
  return {
    schemaVersion: NOTIFICATION_HISTORY_SCHEMA_VERSION,
    records: [],
    updatedAt: safeIso,
    syncStatus: 'local_only',
  };
}

/**
 * Validates and normalizes persisted notification history.
 * - Drops malformed entries and unsafe URI/data tokens.
 * - Deduplicates records sharing the same `dedupeKey` (keeping latest).
 * - Caps length to MAX_NOTIFICATION_HISTORY_RECORDS.
 */
export function validateAndNormalizeNotificationHistory(
  raw,
  { defaultTimestamp = false, nowIso = new Date().toISOString() } = {}
) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      valid: false,
      history: null,
      error: 'Notification history must be an object.',
    };
  }

  const hasRecords = Array.isArray(raw.records);
  if (!defaultTimestamp && !hasRecords) {
    return {
      valid: false,
      history: null,
      error: 'Notification history is missing a valid records array.',
    };
  }

  const safeFallbackIso =
    normalizeIsoTimestamp(nowIso) || new Date().toISOString();
  const updatedAt = normalizeIsoTimestamp(raw.updatedAt) || safeFallbackIso;

  const byDedupeKey = new Map();
  for (const item of hasRecords ? raw.records : []) {
    const clean = sanitizeHistoryRecord(item, updatedAt);
    if (!clean) {
      continue;
    }
    const existing = byDedupeKey.get(clean.dedupeKey);
    if (
      !existing ||
      Date.parse(clean.recordedAt) >= Date.parse(existing.recordedAt)
    ) {
      byDedupeKey.set(clean.dedupeKey, clean);
    }
  }

  const records = [...byDedupeKey.values()]
    .sort((a, b) => Date.parse(b.recordedAt) - Date.parse(a.recordedAt))
    .slice(0, MAX_NOTIFICATION_HISTORY_RECORDS);

  return {
    valid: true,
    history: {
      schemaVersion: NOTIFICATION_HISTORY_SCHEMA_VERSION,
      records,
      updatedAt,
      syncStatus:
        typeof raw.syncStatus === 'string' && raw.syncStatus.trim().length > 0
          ? raw.syncStatus.trim().slice(0, 40)
          : 'local_only',
    },
    error: null,
  };
}

/**
 * Safely resolves missing or corrupted notification history into a valid ledger.
 */
export function resolveNotificationHistory(
  raw,
  { nowIso = new Date().toISOString() } = {}
) {
  const result = validateAndNormalizeNotificationHistory(raw, {
    defaultTimestamp: false,
    nowIso,
  });
  return result.valid ? result.history : createEmptyNotificationHistory(nowIso);
}

/**
 * Returns true if an active (scheduled or delivered) notification already exists
 * for `dedupeKey`. Cancelled records do NOT block future re-scheduling.
 */
export function hasActiveNotificationDedupeKey(history, dedupeKey) {
  const cleanKey = normalizeSafeKey(dedupeKey, 180);
  if (!cleanKey) {
    return false;
  }
  const resolved = resolveNotificationHistory(history);
  return resolved.records.some(
    (r) =>
      r.dedupeKey === cleanKey &&
      r.status !== NOTIFICATION_RECORD_STATUSES.CANCELLED
  );
}

/**
 * Returns the latest active timestamp (ms) for a given category, used for
 * category-level cooldown enforcement. Ignores cancelled notifications.
 */
export function getLatestCategoryActivityMs(history, category) {
  if (!VALID_CATEGORIES.has(category)) {
    return null;
  }
  const resolved = resolveNotificationHistory(history);
  let latest = null;
  for (const r of resolved.records) {
    if (
      r.category !== category ||
      r.status === NOTIFICATION_RECORD_STATUSES.CANCELLED
    ) {
      continue;
    }
    const candidateIso = r.deliveredAt || r.scheduledFor || r.recordedAt;
    const ms = Date.parse(candidateIso);
    if (!Number.isNaN(ms) && (latest === null || ms > latest)) {
      latest = ms;
    }
  }
  return latest;
}

/**
 * Upserts a notification record by `dedupeKey` (so editing a planned outfit
 * updates the existing reminder entry rather than creating a duplicate).
 */
export function recordNotificationEntry(
  history,
  entry,
  nowIso = new Date().toISOString()
) {
  const safeIso = normalizeIsoTimestamp(nowIso) || new Date().toISOString();
  const base = resolveNotificationHistory(history, { nowIso: safeIso });
  const clean = sanitizeHistoryRecord(
    {
      ...entry,
      recordedAt: entry?.recordedAt || safeIso,
    },
    safeIso
  );
  if (!clean) {
    return null;
  }

  const filtered = base.records.filter((r) => r.dedupeKey !== clean.dedupeKey);
  const nextRecords = [clean, ...filtered]
    .sort((a, b) => Date.parse(b.recordedAt) - Date.parse(a.recordedAt))
    .slice(0, MAX_NOTIFICATION_HISTORY_RECORDS);

  return {
    ...base,
    records: nextRecords,
    updatedAt: safeIso,
  };
}

/**
 * Marks all pending scheduled notifications associated with a deleted entity
 * (such as a planned outfit or suitcase trip) as cancelled, returning both
 * the updated history and any providerNotificationIds that must be cancelled
 * in Stage 3 / remote push integration.
 */
export function cancelPendingNotificationsForEntity(
  history,
  entityKey,
  nowIso = new Date().toISOString()
) {
  const safeIso = normalizeIsoTimestamp(nowIso) || new Date().toISOString();
  const base = resolveNotificationHistory(history, { nowIso: safeIso });
  const cleanEntity = normalizeSafeKey(entityKey, 140);
  if (!cleanEntity) {
    return {
      history: base,
      cancelledCount: 0,
      cancelledProviderIds: [],
    };
  }

  let cancelledCount = 0;
  const cancelledProviderIds = [];

  const nextRecords = base.records.map((record) => {
    if (
      record.entityKey === cleanEntity &&
      record.status === NOTIFICATION_RECORD_STATUSES.SCHEDULED
    ) {
      cancelledCount += 1;
      if (record.providerNotificationId) {
        cancelledProviderIds.push(record.providerNotificationId);
      }
      return {
        ...record,
        status: NOTIFICATION_RECORD_STATUSES.CANCELLED,
        cancelledAt: safeIso,
        recordedAt: safeIso,
      };
    }
    return record;
  });

  return {
    history:
      cancelledCount > 0
        ? { ...base, records: nextRecords, updatedAt: safeIso }
        : base,
    cancelledCount,
    cancelledProviderIds,
  };
}

/**
 * Prunes history records older than `maxAgeDays` relative to `nowIso`.
 */
export function pruneNotificationHistory(
  history,
  nowIso,
  maxAgeDays = 90
) {
  const safeIso = normalizeIsoTimestamp(nowIso);
  if (!safeIso) {
    return resolveNotificationHistory(history);
  }
  const base = resolveNotificationHistory(history, { nowIso: safeIso });
  const nowMs = Date.parse(safeIso);
  const safeDays =
    typeof maxAgeDays === 'number' && Number.isFinite(maxAgeDays) && maxAgeDays > 0
      ? maxAgeDays
      : 90;
  const cutoffMs = nowMs - safeDays * 24 * 60 * 60 * 1000;

  const nextRecords = base.records.filter((r) => {
    const ms = Date.parse(r.recordedAt);
    return !Number.isNaN(ms) && ms >= cutoffMs;
  });

  return {
    ...base,
    records: nextRecords,
    updatedAt: safeIso,
  };
}
