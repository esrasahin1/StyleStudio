// Pure, versioned Notification Preferences model for StyleStudio (Stage 1).
// Provider-agnostic: supports future local notifications and remote push
// without storing secrets, API keys, or implying OS permission is granted.

export const NOTIFICATION_PREFERENCES_SCHEMA_VERSION = 1;

export const NOTIFICATION_CATEGORIES = {
  WEATHER_ALERTS: 'weather_alerts',
  OUTFIT_REMINDERS: 'outfit_reminders',
  STYLE_RECOMMENDATIONS: 'style_recommendations',
  TRAVEL_PACKING_REMINDERS: 'travel_packing_reminders',
};

export const NOTIFICATION_CATEGORY_IDS = Object.values(NOTIFICATION_CATEGORIES);

export const NOTIFICATION_CATEGORY_META = [
  {
    id: NOTIFICATION_CATEGORIES.WEATHER_ALERTS,
    label: 'Weather Alerts',
    description:
      'Alerts when forecast changes may affect your planned outfits or trips.',
  },
  {
    id: NOTIFICATION_CATEGORIES.OUTFIT_REMINDERS,
    label: 'Outfit Reminders',
    description: 'Timely reminders for outfits scheduled in your Outfit Planner.',
  },
  {
    id: NOTIFICATION_CATEGORIES.STYLE_RECOMMENDATIONS,
    label: 'Style Recommendations',
    description: 'Occasional wardrobe outfit ideas tailored to your style profile.',
  },
  {
    id: NOTIFICATION_CATEGORIES.TRAVEL_PACKING_REMINDERS,
    label: 'Travel & Packing Reminders',
    description: 'Helpful reminders before upcoming trips and unfinished packing lists.',
  },
];

export const NOTIFICATION_FREQUENCIES = {
  MINIMAL: 'minimal',
  BALANCED: 'balanced',
  FREQUENT: 'frequent',
};

const VALID_FREQUENCIES = new Set(Object.values(NOTIFICATION_FREQUENCIES));

export const DEFAULT_QUIET_HOURS = Object.freeze({
  enabled: true,
  startHour: 22,
  startMinute: 0,
  endHour: 8,
  endMinute: 0,
});

export const DEFAULT_NOTIFICATION_CATEGORIES = Object.freeze({
  [NOTIFICATION_CATEGORIES.WEATHER_ALERTS]: true,
  [NOTIFICATION_CATEGORIES.OUTFIT_REMINDERS]: true,
  [NOTIFICATION_CATEGORIES.STYLE_RECOMMENDATIONS]: true,
  [NOTIFICATION_CATEGORIES.TRAVEL_PACKING_REMINDERS]: true,
});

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

function isValidHour(value) {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= 23
  );
}

function isValidMinute(value) {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= 59
  );
}

/**
 * Safely resolves the device's local IANA timezone identifier without using
 * fixed UTC offsets. Returns null if unavailable in the current runtime.
 */
export function getLocalTimeZone() {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (typeof tz === 'string' && tz.trim().length > 0 && tz.trim().length <= 100) {
      return tz.trim();
    }
  } catch {
    // Ignore Intl errors in restricted runtimes
  }
  return null;
}

function normalizeTimeZone(value) {
  if (typeof value !== 'string') {
    return getLocalTimeZone();
  }
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 100) {
    return getLocalTimeZone();
  }
  // Reject URI/data tokens or fixed offset strings like "UTC+3"
  if (/^(https?:|file:|data:|utc[+-]|gmt[+-])/i.test(trimmed)) {
    return getLocalTimeZone();
  }
  return trimmed;
}

export function normalizeQuietHours(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_QUIET_HOURS };
  }

  const enabled =
    typeof raw.enabled === 'boolean' ? raw.enabled : DEFAULT_QUIET_HOURS.enabled;
  const startHour = isValidHour(raw.startHour)
    ? raw.startHour
    : DEFAULT_QUIET_HOURS.startHour;
  const startMinute = isValidMinute(raw.startMinute)
    ? raw.startMinute
    : DEFAULT_QUIET_HOURS.startMinute;
  const endHour = isValidHour(raw.endHour)
    ? raw.endHour
    : DEFAULT_QUIET_HOURS.endHour;
  const endMinute = isValidMinute(raw.endMinute)
    ? raw.endMinute
    : DEFAULT_QUIET_HOURS.endMinute;

  // Reject degenerate zero-length quiet window by falling back to defaults.
  if (startHour === endHour && startMinute === endMinute) {
    return { ...DEFAULT_QUIET_HOURS, enabled };
  }

  return {
    enabled,
    startHour,
    startMinute,
    endHour,
    endMinute,
  };
}

function normalizeCategoryMap(rawCategories) {
  const source =
    rawCategories &&
    typeof rawCategories === 'object' &&
    !Array.isArray(rawCategories)
      ? rawCategories
      : {};

  const categories = {};
  for (const categoryId of NOTIFICATION_CATEGORY_IDS) {
    categories[categoryId] =
      typeof source[categoryId] === 'boolean'
        ? source[categoryId]
        : DEFAULT_NOTIFICATION_CATEGORIES[categoryId];
  }
  return categories;
}

function normalizeDeliveryChannels(rawChannels) {
  const source =
    rawChannels &&
    typeof rawChannels === 'object' &&
    !Array.isArray(rawChannels)
      ? rawChannels
      : {};

  return {
    local: typeof source.local === 'boolean' ? source.local : true,
    remotePush:
      typeof source.remotePush === 'boolean' ? source.remotePush : false,
  };
}

/**
 * Creates default notification preferences.
 * Note: `enabled` represents the user's in-app preference only and NEVER
 * implies that OS notification permission has been granted.
 */
export function createDefaultNotificationPreferences(
  nowIso = new Date().toISOString()
) {
  const safeIso = normalizeIsoTimestamp(nowIso) || new Date().toISOString();
  return {
    schemaVersion: NOTIFICATION_PREFERENCES_SCHEMA_VERSION,
    enabled: true,
    categories: { ...DEFAULT_NOTIFICATION_CATEGORIES },
    frequency: NOTIFICATION_FREQUENCIES.BALANCED,
    quietHours: { ...DEFAULT_QUIET_HOURS },
    timezoneMode: 'local',
    timeZone: getLocalTimeZone(),
    deliveryChannels: {
      local: true,
      remotePush: false,
    },
    updatedAt: safeIso,
    syncStatus: 'local_only',
  };
}

const KNOWN_PREF_KEYS = [
  'schemaVersion',
  'enabled',
  'categories',
  'frequency',
  'quietHours',
  'timezoneMode',
  'timeZone',
  'deliveryChannels',
  'updatedAt',
];

/**
 * Validates and normalizes stored or incoming notification preferences.
 * Strips unknown fields (including any accidental secrets/tokens) and safely
 * recovers missing or malformed subfields to defaults.
 */
export function validateAndNormalizeNotificationPreferences(
  raw,
  { defaultTimestamp = false, nowIso = new Date().toISOString() } = {}
) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      valid: false,
      preferences: null,
      error: 'Notification preferences must be an object.',
    };
  }

  const hasAnyKnownKey = KNOWN_PREF_KEYS.some((key) =>
    Object.prototype.hasOwnProperty.call(raw, key)
  );
  if (!defaultTimestamp && !hasAnyKnownKey) {
    return {
      valid: false,
      preferences: null,
      error: 'Notification preferences contain no recognizable fields.',
    };
  }

  const safeFallbackIso =
    normalizeIsoTimestamp(nowIso) || new Date().toISOString();
  const updatedAt = normalizeIsoTimestamp(raw.updatedAt) || safeFallbackIso;

  const rawFreq =
    typeof raw.frequency === 'string' ? raw.frequency.trim().toLowerCase() : '';
  const frequency = VALID_FREQUENCIES.has(rawFreq)
    ? rawFreq
    : NOTIFICATION_FREQUENCIES.BALANCED;

  const preferences = {
    schemaVersion: NOTIFICATION_PREFERENCES_SCHEMA_VERSION,
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : true,
    categories: normalizeCategoryMap(raw.categories),
    frequency,
    quietHours: normalizeQuietHours(raw.quietHours),
    timezoneMode: 'local',
    timeZone: normalizeTimeZone(raw.timeZone),
    deliveryChannels: normalizeDeliveryChannels(raw.deliveryChannels),
    updatedAt,
    syncStatus:
      typeof raw.syncStatus === 'string' && raw.syncStatus.trim().length > 0
        ? raw.syncStatus.trim().slice(0, 40)
        : 'local_only',
  };

  return {
    valid: true,
    preferences,
    error: null,
  };
}

/**
 * Resolves any raw/missing/corrupt preferences payload into a guaranteed valid
 * preferences object, falling back to safe defaults.
 */
export function resolveNotificationPreferences(
  raw,
  { nowIso = new Date().toISOString() } = {}
) {
  const result = validateAndNormalizeNotificationPreferences(raw, {
    defaultTimestamp: false,
    nowIso,
  });
  return result.valid
    ? result.preferences
    : createDefaultNotificationPreferences(nowIso);
}

function advanceTimestamp(prevIso, nowIso) {
  const prevMs = Date.parse(prevIso);
  const nowMs = Date.parse(normalizeIsoTimestamp(nowIso) || new Date().toISOString());
  const nextMs = Number.isFinite(prevMs) && nowMs <= prevMs ? prevMs + 1 : nowMs;
  return new Date(nextMs).toISOString();
}

/**
 * Toggles the master notifications switch WITHOUT mutating or clearing any
 * individual category preferences. Re-enabling restores previous choices.
 */
export function setMasterNotificationsEnabled(
  preferences,
  enabled,
  nowIso = new Date().toISOString()
) {
  if (typeof enabled !== 'boolean') {
    return null;
  }
  const base = resolveNotificationPreferences(preferences, { nowIso });
  return {
    ...base,
    enabled,
    categories: { ...base.categories },
    quietHours: { ...base.quietHours },
    deliveryChannels: { ...base.deliveryChannels },
    updatedAt: advanceTimestamp(base.updatedAt, nowIso),
  };
}

/**
 * Toggles a single notification category independently without affecting other
 * categories or the master switch.
 */
export function setNotificationCategoryEnabled(
  preferences,
  categoryId,
  enabled,
  nowIso = new Date().toISOString()
) {
  if (
    typeof enabled !== 'boolean' ||
    !NOTIFICATION_CATEGORY_IDS.includes(categoryId)
  ) {
    return null;
  }
  const base = resolveNotificationPreferences(preferences, { nowIso });
  return {
    ...base,
    categories: {
      ...base.categories,
      [categoryId]: enabled,
    },
    quietHours: { ...base.quietHours },
    deliveryChannels: { ...base.deliveryChannels },
    updatedAt: advanceTimestamp(base.updatedAt, nowIso),
  };
}

/**
 * Updates notification frequency ('minimal' | 'balanced' | 'frequent') or
 * quiet hours configuration safely.
 */
export function updateNotificationPreferences(
  preferences,
  patch,
  nowIso = new Date().toISOString()
) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
    return null;
  }
  const base = resolveNotificationPreferences(preferences, { nowIso });
  const merged = {
    ...base,
    ...patch,
    categories:
      patch.categories && typeof patch.categories === 'object'
        ? { ...base.categories, ...patch.categories }
        : { ...base.categories },
    quietHours:
      patch.quietHours && typeof patch.quietHours === 'object'
        ? { ...base.quietHours, ...patch.quietHours }
        : { ...base.quietHours },
    deliveryChannels:
      patch.deliveryChannels && typeof patch.deliveryChannels === 'object'
        ? { ...base.deliveryChannels, ...patch.deliveryChannels }
        : { ...base.deliveryChannels },
    updatedAt: advanceTimestamp(base.updatedAt, nowIso),
  };
  const result = validateAndNormalizeNotificationPreferences(merged, {
    defaultTimestamp: true,
    nowIso,
  });
  return result.valid ? result.preferences : null;
}

/**
 * Returns true if a category is effectively enabled in user preferences.
 * When `osPermissionGranted` is passed as false (default when checking actual
 * OS delivery), delivery is blocked so preferences never imply OS permission.
 */
export function isCategoryEffectivelyEnabled(
  preferences,
  categoryId,
  { requireOsPermission = false, osPermissionGranted = false } = {}
) {
  if (!NOTIFICATION_CATEGORY_IDS.includes(categoryId)) {
    return false;
  }
  const resolved = resolveNotificationPreferences(preferences);
  if (!resolved.enabled) {
    return false;
  }
  if (!resolved.categories[categoryId]) {
    return false;
  }
  if (requireOsPermission && !osPermissionGranted) {
    return false;
  }
  return true;
}
