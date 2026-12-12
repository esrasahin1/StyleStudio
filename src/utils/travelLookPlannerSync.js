// Pure, deterministic Travel Look <-> Weekly Schedule sync helper (Stage 5.5).
// Links Planner entries directly to actual Suitcase Travel Looks (`travel_look:<lookId>`)
// without creating duplicate saved outfits or duplicate garment records.
// NEVER silently replaces, deletes, or overwrites an existing Planner entry.

import {
  addDaysToDateKey,
  addOutfitToDate,
  isValidDateKey,
  MAX_ENTRIES_PER_DATE,
} from './outfitPlannerModel.js';

export const TRAVEL_LOOK_OUTFIT_PREFIX = 'travel_look:';

export function isDefaultTravelLookTitle(title) {
  return typeof title === 'string' && /^.+ Look \d+$/.test(title.trim());
}

export const TRAVEL_LOOK_TIME_OF_DAY_OPTIONS = Object.freeze([
  'Daytime',
  'Evening',
]);

export const TRAVEL_LOOK_TIME_OCCASION_OPTIONS = Object.freeze([
  'Casual',
  'Business',
  'Dinner',
  'Special Event',
]);

export function buildTravelLookOutfitRef(lookId) {
  if (typeof lookId !== 'string' || !lookId.trim()) {
    return null;
  }
  return `${TRAVEL_LOOK_OUTFIT_PREFIX}${lookId.trim()}`;
}

export function isTravelLookOutfitRef(outfitId) {
  return (
    typeof outfitId === 'string' &&
    outfitId.startsWith(TRAVEL_LOOK_OUTFIT_PREFIX)
  );
}

export function extractTravelLookId(outfitId) {
  if (!isTravelLookOutfitRef(outfitId)) {
    return null;
  }
  const id = outfitId.slice(TRAVEL_LOOK_OUTFIT_PREFIX.length).trim();
  return id || null;
}

/**
 * Returns every YYYY-MM-DD date inside [arrivalDate, departureDate] (capped at 31 days).
 */
export function getDestinationDateKeys(destination) {
  if (!destination || !isValidDateKey(destination.arrivalDate) || !isValidDateKey(destination.departureDate)) {
    return [];
  }
  const out = [];
  let cursor = destination.arrivalDate.trim();
  const end = destination.departureDate.trim();
  let guard = 0;
  while (cursor && cursor <= end && guard < 31) {
    out.push(cursor);
    cursor = addDaysToDateKey(cursor, 1);
    guard += 1;
  }
  return out;
}

function findLinkedEntryLocation(planner, lookId) {
  const targetRef = buildTravelLookOutfitRef(lookId);
  const map = planner?.entriesByDate;
  if (!targetRef || !map || typeof map !== 'object') {
    return null;
  }
  for (const [dateKey, entries] of Object.entries(map)) {
    if (!Array.isArray(entries)) continue;
    const idx = entries.findIndex(
      (e) => e && (e.travelLookId === lookId || e.outfitId === targetRef)
    );
    if (idx !== -1) {
      return { dateKey, entry: entries[idx], index: idx };
    }
  }
  return null;
}

/**
 * Automatically adds a newly created Travel Look to its assigned date in
 * Outfit Planner without overwriting existing entries or duplicating links.
 */
export function syncCreatedTravelLookToPlanner(planner, trip, look) {
  if (!look || !look.lookId) {
    return {
      ok: false,
      status: 'invalid',
      planner,
      message: 'Travel Look could not be linked to the schedule.',
    };
  }
  if (!isValidDateKey(look.assignedDate)) {
    return {
      ok: false,
      status: 'no_date',
      planner,
      message: 'No travel date was assigned.',
    };
  }

  // Prevent duplicate scheduling if called more than once for the same look.
  const existing = findLinkedEntryLocation(planner, look.lookId);
  if (existing) {
    return {
      ok: true,
      status: 'already_linked',
      planner,
      entry: existing.entry,
      message: null,
    };
  }

  const outfitRef = buildTravelLookOutfitRef(look.lookId);
  const res = addOutfitToDate(planner, {
    dateKey: look.assignedDate,
    outfitId: outfitRef,
    // Leave planTitle empty so the live Travel Look name (`item.outfit.name`)
    // is the single source of truth unless the user sets a custom title in Planner.
    planTitle: '',
    occasion: look.occasion || '',
    note: look.note || '',
    travelTripId: trip?.id || null,
    travelLookId: look.lookId,
    timeOfDay: look.timeOfDay || null,
  });

  if (!res.ok) {
    if (res.reason === 'max_entries_reached') {
      return {
        ok: false,
        status: 'daily_limit_reached',
        planner,
        message: `Travel Look saved in Suitcase, but ${look.assignedDate} already has the maximum of ${MAX_ENTRIES_PER_DATE} planned outfits. You can free a slot in Weekly Schedule to add it.`,
      };
    }
    return {
      ok: false,
      status: res.reason || 'failed',
      planner,
      message:
        'Travel Look saved in Suitcase, but could not be added to Weekly Schedule.',
    };
  }

  return {
    ok: true,
    status: 'added',
    planner: res.planner,
    entry: res.entry,
    message: null,
  };
}

/**
 * Updates the Planner entry linked to an edited Travel Look without touching
 * unrelated entries. If the assignedDate changed and the target date is at
 * capacity, keeps the entry safely on its previous date and reports conflict.
 */
export function syncUpdatedTravelLookToPlanner(
  planner,
  trip,
  updatedLook,
  nowIso = new Date().toISOString(),
  previousLook = null
) {
  if (!planner || !updatedLook || !updatedLook.lookId) {
    return { ok: false, status: 'invalid', planner, message: null };
  }
  const existing = findLinkedEntryLocation(planner, updatedLook.lookId);
  if (!existing) {
    // If the look now has a valid date and wasn't linked yet, try adding it safely.
    if (isValidDateKey(updatedLook.assignedDate)) {
      return syncCreatedTravelLookToPlanner(planner, trip, updatedLook);
    }
    return { ok: true, status: 'unlinked', planner, message: null };
  }

  const nextDate = isValidDateKey(updatedLook.assignedDate)
    ? updatedLook.assignedDate.trim()
    : existing.dateKey;

  const nextTimeOfDay =
    updatedLook.timeOfDay === 'Daytime' || updatedLook.timeOfDay === 'Evening'
      ? updatedLook.timeOfDay
      : null;

  // Keep a user-customized Plan Title in Planner untouched.
  // If planTitle still mirrors the previous Travel Look name (legacy copy),
  // update it to the renamed Travel Look name so Weekly Schedule stays in sync.
  const prevName =
    previousLook && typeof previousLook.name === 'string'
      ? previousLook.name.trim()
      : '';
  const currentPlanTitle =
    typeof existing.entry.planTitle === 'string'
      ? existing.entry.planTitle.trim()
      : '';
  const shouldSyncTitle =
    Boolean(updatedLook.name) &&
    currentPlanTitle.length > 0 &&
    (currentPlanTitle === prevName ||
      (isDefaultTravelLookTitle(currentPlanTitle) &&
        currentPlanTitle !== updatedLook.name.trim()));

  const updatedEntry = {
    ...existing.entry,
    dateKey: nextDate,
    planTitle: shouldSyncTitle ? '' : existing.entry.planTitle,
    occasion:
      updatedLook.occasion !== undefined
        ? updatedLook.occasion || ''
        : existing.entry.occasion,
    travelTripId: trip?.id || existing.entry.travelTripId || null,
    travelLookId: updatedLook.lookId,
    updatedAt: nowIso,
  };
  if (nextTimeOfDay) {
    updatedEntry.timeOfDay = nextTimeOfDay;
  } else {
    delete updatedEntry.timeOfDay;
  }

  if (nextDate === existing.dateKey) {
    const nextList = planner.entriesByDate[existing.dateKey].map((e) =>
      e.entryId === existing.entry.entryId ? updatedEntry : e
    );
    return {
      ok: true,
      status: 'updated',
      planner: {
        ...planner,
        entriesByDate: {
          ...planner.entriesByDate,
          [existing.dateKey]: nextList,
        },
        updatedAt: nowIso,
      },
      entry: updatedEntry,
      message: null,
    };
  }

  // Moving to a new date: enforce daily capacity without overwriting anything.
  const destList = Array.isArray(planner.entriesByDate[nextDate])
    ? planner.entriesByDate[nextDate]
    : [];
  if (destList.length >= MAX_ENTRIES_PER_DATE) {
    // Keep on old date with updated metadata rather than forcing into a full day.
    const oldUpdated = planner.entriesByDate[existing.dateKey].map((e) =>
      e.entryId === existing.entry.entryId
        ? { ...updatedEntry, dateKey: existing.dateKey }
        : e
    );
    return {
      ok: false,
      status: 'daily_limit_reached',
      planner: {
        ...planner,
        entriesByDate: {
          ...planner.entriesByDate,
          [existing.dateKey]: oldUpdated,
        },
        updatedAt: nowIso,
      },
      message: `Travel Look updated, but ${nextDate} is full (${MAX_ENTRIES_PER_DATE} outfits max). Kept on ${existing.dateKey}.`,
    };
  }

  const remainingOld = planner.entriesByDate[existing.dateKey].filter(
    (e) => e.entryId !== existing.entry.entryId
  );
  const nextEntriesByDate = {
    ...planner.entriesByDate,
    [nextDate]: [...destList, updatedEntry],
  };
  if (remainingOld.length > 0) {
    nextEntriesByDate[existing.dateKey] = remainingOld;
  } else {
    delete nextEntriesByDate[existing.dateKey];
  }

  return {
    ok: true,
    status: 'moved',
    planner: {
      ...planner,
      entriesByDate: nextEntriesByDate,
      updatedAt: nowIso,
    },
    entry: updatedEntry,
    message: null,
  };
}

/**
 * Snapshots a deleted Travel Look's current name into its linked Planner entry's
 * `planTitle` ONLY when `planTitle` is empty or holds a stale default Travel Look
 * name (e.g. "Ankara Look 4"). Never deletes the entry, never alters `note` or
 * unrelated entries, and never overwrites a user-customized Plan Title.
 */
export function preserveLinkedTravelLookTitleOnDelete(
  planner,
  deletedLook,
  nowIso = new Date().toISOString()
) {
  if (!planner || !deletedLook || !deletedLook.lookId) {
    return planner;
  }
  const existing = findLinkedEntryLocation(planner, deletedLook.lookId);
  if (!existing) {
    return planner;
  }
  const currentTitle =
    typeof existing.entry.planTitle === 'string'
      ? existing.entry.planTitle.trim()
      : '';
  const lookName =
    typeof deletedLook.name === 'string' ? deletedLook.name.trim() : '';
  if (!lookName) {
    return planner;
  }

  // Snapshot the look's current name when planTitle is empty or is a stale
  // auto-generated default name that no longer matches the renamed look.
  const shouldSnapshot =
    currentTitle.length === 0 ||
    (isDefaultTravelLookTitle(currentTitle) && currentTitle !== lookName);

  if (!shouldSnapshot) {
    return planner;
  }

  const updatedEntry = {
    ...existing.entry,
    planTitle: lookName,
    updatedAt: nowIso,
  };
  const nextList = planner.entriesByDate[existing.dateKey].map((e) =>
    e.entryId === existing.entry.entryId ? updatedEntry : e
  );
  return {
    ...planner,
    entriesByDate: {
      ...planner.entriesByDate,
      [existing.dateKey]: nextList,
    },
    updatedAt: nowIso,
  };
}

/**
 * Applies `preserveLinkedTravelLookTitleOnDelete` for every Travel Look in a
 * deleted trip without deleting any Planner entry.
 */
export function preserveLinkedTripTravelLookTitlesOnDelete(
  planner,
  deletedTrip,
  nowIso = new Date().toISOString()
) {
  const looks = Array.isArray(deletedTrip?.travelLooks)
    ? deletedTrip.travelLooks
    : [];
  let nextPlanner = planner;
  for (const look of looks) {
    nextPlanner = preserveLinkedTravelLookTitleOnDelete(
      nextPlanner,
      look,
      nowIso
    );
  }
  return nextPlanner;
}
