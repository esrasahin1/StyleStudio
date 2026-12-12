import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { getWardrobeCategoryLabel } from '../data/wardrobeTaxonomy';
import {
  generateOutfitRecommendations,
  STYLIST_ENGINE_LABEL,
} from '../utils/aiStylistEngine';
import {
  buildGarmentSetSignature,
  buildOutfitPayloadFromRecommendation,
} from '../utils/aiStylistScreenHelper';
import { resolveOutfitGarments } from '../utils/outfitModel';
import {
  filterPlannerSavedOutfits,
  formatLocalDateKey,
  formatWeekRangeLabel,
  getAvailableSavedOutfitFilters,
  getNextWeekDateKey,
  getPlannedEntriesForDate,
  getPreviousWeekDateKey,
  getWeekDays,
  hasOutfitPlannedOnDate,
  MAX_ENTRIES_PER_DATE,
  resolvePlannedDay,
} from '../utils/outfitPlannerModel';
import {
  OCCASION_PREFERENCE_OPTIONS,
  SEASON_PREFERENCE_OPTIONS,
  STYLE_PREFERENCE_OPTIONS,
} from '../utils/userStyleProfileModel';
import { getGarmentDisplayTitle } from '../utils/wardrobeModel';
import {
  CALENDAR_WEATHER_MODES,
  getWeatherCodeDisplay,
  resolveCalendarDayWeather,
} from '../utils/weatherCalendarHelper';
import {
  PLANNER_WEATHER_MODES,
  resolvePlannerDayWeather,
} from '../utils/weatherLocationModel';

const COLORS = {
  ivory: '#F5F0E8',
  sand: '#D5C5B2',
  sandSoft: 'rgba(213, 197, 178, 0.24)',
  espresso: '#604638',
  espressoMuted: 'rgba(96, 70, 56, 0.66)',
  burgundy: '#792F3D',
  burgundyPressed: '#632531',
  burgundyTint: 'rgba(121, 47, 61, 0.10)',
  charcoal: '#252525',
  surface: '#EFE8DC',
  imageBg: '#E8DFD1',
  warning: '#7A542E',
  warningTint: 'rgba(122, 84, 46, 0.10)',
  pressedTint: 'rgba(213, 197, 178, 0.35)',
};

const SERIF_FONT = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia, serif',
});

const OCCASION_LABEL_MAP = Object.fromEntries(
  OCCASION_PREFERENCE_OPTIONS.map((o) => [o.id, o.label])
);
const SEASON_LABEL_MAP = Object.fromEntries(
  SEASON_PREFERENCE_OPTIONS.map((s) => [s.id, s.label])
);

function formatOccasionDisplay(rawOccasion) {
  if (!rawOccasion || typeof rawOccasion !== 'string') {
    return '';
  }
  const clean = rawOccasion.trim();
  return OCCASION_LABEL_MAP[clean.toLowerCase()] || clean;
}

export default function OutfitPlannerScreen({
  outfitPlanner = null,
  suitcaseTrips = [],
  wardrobeItems = [],
  savedOutfits = [],
  userStyleProfile = null,
  personalColorProfile = null,
  homeWeatherLocation = null,
  homeWeatherSnapshot = null,
  homeWeatherLoading = false,
  homeWeatherError = '',
  weatherOutfitAlerts = [],
  onApplyWeatherAlternative,
  onKeepOriginalWeatherAlert,
  onAssignPlannedOutfit,
  onUpdatePlannedOutfit,
  onRemovePlannedOutfit,
  onCreateOutfit,
  onOpenOutfitStudio,
  onOpenWardrobe,
  onOpenProfile,
  onEnsureTripWeather,
}) {
  const todayKey = useMemo(() => formatLocalDateKey(new Date()), []);
  const [selectedDateKey, setSelectedDateKey] = useState(todayKey);
  const [weekAnchorKey, setWeekAnchorKey] = useState(todayKey);

  const [activePanel, setActivePanel] = useState(null); // 'picker' | 'stylist' | null
  // null => picker is in ADD mode; string entryId => picker is in REPLACE mode for that card only
  const [pickerTargetEntryId, setPickerTargetEntryId] = useState(null);

  // Local Saved Outfit Picker search & filter state (ephemeral, reset on close/reopen)
  const [pickerSearchQuery, setPickerSearchQuery] = useState('');
  const [pickerStyleId, setPickerStyleId] = useState(null);
  const [pickerOccasion, setPickerOccasion] = useState(null);
  const [pickerSeason, setPickerSeason] = useState(null);

  const [editingTitleEntryId, setEditingTitleEntryId] = useState(null);
  const [titleDraft, setTitleDraft] = useState('');

  const [editingNoteEntryId, setEditingNoteEntryId] = useState(null);
  const [noteDraft, setNoteDraft] = useState('');

  const [applyingAlertKey, setApplyingAlertKey] = useState(null);
  const [alertErrorByKey, setAlertErrorByKey] = useState({});
  const isMountedRef = useRef(true);
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Local Rule-Based Stylist suggestion state
  const [suggestOccasion, setSuggestOccasion] = useState(
    userStyleProfile?.occasions?.[0] || null
  );
  const [suggestSeason, setSuggestSeason] = useState(
    userStyleProfile?.preferredSeasons?.[0] || null
  );
  const [suggestionIndex, setSuggestionIndex] = useState(0);
  const [statusFeedback, setStatusFeedback] = useState('');

  const weekDays = useMemo(
    () => getWeekDays(weekAnchorKey, todayKey),
    [weekAnchorKey, todayKey]
  );

  const weekRangeLabel = useMemo(
    () => formatWeekRangeLabel(weekAnchorKey),
    [weekAnchorKey]
  );

  const selectedDayInfo = useMemo(() => {
    const found = weekDays.find((d) => d.dateKey === selectedDateKey);
    if (found) {
      return found;
    }
    const fallbackWeek = getWeekDays(selectedDateKey, todayKey);
    return (
      fallbackWeek.find((d) => d.dateKey === selectedDateKey) || {
        dateKey: selectedDateKey,
        shortLabel: '',
        monthLabel: '',
        dayOfMonth: '',
        isToday: selectedDateKey === todayKey,
      }
    );
  }, [weekDays, selectedDateKey, todayKey]);

  const plannedDay = useMemo(
    () =>
      resolvePlannedDay(
        outfitPlanner,
        selectedDateKey,
        savedOutfits,
        wardrobeItems,
        suitcaseTrips
      ),
    [outfitPlanner, selectedDateKey, savedOutfits, wardrobeItems, suitcaseTrips]
  );

  const isDayAtLimit = plannedDay.count >= MAX_ENTRIES_PER_DATE;

  const wardrobeById = useMemo(
    () =>
      new Map(
        wardrobeItems
          .filter((item) => item && typeof item.id === 'string')
          .map((item) => [item.id, item])
      ),
    [wardrobeItems]
  );

  const stylistResult = useMemo(() => {
    if (activePanel !== 'stylist') {
      return null;
    }
    return generateOutfitRecommendations({
      wardrobeItems,
      userStyleProfile,
      personalColorProfile,
      occasion: suggestOccasion,
      season: suggestSeason,
      maxRecommendations: 3,
    });
  }, [
    activePanel,
    wardrobeItems,
    userStyleProfile,
    personalColorProfile,
    suggestOccasion,
    suggestSeason,
  ]);

  const suggestions = stylistResult?.recommendations || [];
  const activeSuggestion =
    suggestions.length > 0
      ? suggestions[suggestionIndex % suggestions.length]
      : null;

  const existingMatchingOutfit = useMemo(() => {
    if (!activeSuggestion || !Array.isArray(savedOutfits)) {
      return null;
    }
    const sig = buildGarmentSetSignature(activeSuggestion.garmentIds);
    if (!sig) {
      return null;
    }
    return (
      savedOutfits.find(
        (outfit) =>
          outfit &&
          Array.isArray(outfit.garmentIds) &&
          buildGarmentSetSignature(outfit.garmentIds) === sig
      ) || null
    );
  }, [activeSuggestion, savedOutfits]);

  const isSuggestionAlreadyPlannedToday = useMemo(() => {
    if (!existingMatchingOutfit) {
      return false;
    }
    return hasOutfitPlannedOnDate(
      outfitPlanner,
      selectedDateKey,
      existingMatchingOutfit.id
    );
  }, [outfitPlanner, selectedDateKey, existingMatchingOutfit]);

  const resetPickerFilters = () => {
    setPickerSearchQuery('');
    setPickerStyleId(null);
    setPickerOccasion(null);
    setPickerSeason(null);
  };

  const resetDayTransientState = () => {
    setEditingTitleEntryId(null);
    setTitleDraft('');
    setEditingNoteEntryId(null);
    setNoteDraft('');
    setPickerTargetEntryId(null);
    resetPickerFilters();
    setStatusFeedback('');
  };

  const handleSelectDay = (dateKey) => {
    setSelectedDateKey(dateKey);
    resetDayTransientState();
  };

  const handlePrevWeek = () => {
    const prevMonday = getPreviousWeekDateKey(weekAnchorKey);
    if (prevMonday) {
      setWeekAnchorKey(prevMonday);
      setSelectedDateKey(prevMonday);
      resetDayTransientState();
    }
  };

  const handleNextWeek = () => {
    const nextMonday = getNextWeekDateKey(weekAnchorKey);
    if (nextMonday) {
      setWeekAnchorKey(nextMonday);
      setSelectedDateKey(nextMonday);
      resetDayTransientState();
    }
  };

  const handleJumpToday = () => {
    setWeekAnchorKey(todayKey);
    setSelectedDateKey(todayKey);
    resetDayTransientState();
  };

  const handleOpenAddPicker = () => {
    if (isDayAtLimit) {
      setStatusFeedback(
        `Daily limit reached (${MAX_ENTRIES_PER_DATE} outfits maximum per day).`
      );
      return;
    }
    resetPickerFilters();
    setPickerTargetEntryId(null);
    setActivePanel((prev) =>
      prev === 'picker' && pickerTargetEntryId === null ? null : 'picker'
    );
    setStatusFeedback('');
  };

  const handleOpenReplacePicker = (entryId) => {
    resetPickerFilters();
    setPickerTargetEntryId(entryId);
    setActivePanel('picker');
    setStatusFeedback('');
  };

  const handleOpenStylist = () => {
    if (isDayAtLimit) {
      setStatusFeedback(
        `Daily limit reached (${MAX_ENTRIES_PER_DATE} outfits maximum per day).`
      );
      return;
    }
    setPickerTargetEntryId(null);
    setSuggestionIndex(0);
    setActivePanel((prev) => (prev === 'stylist' ? null : 'stylist'));
    setStatusFeedback('');
  };

  const handleSelectSavedOutfitFromPicker = (outfit) => {
    if (!onAssignPlannedOutfit || !outfit || !outfit.id) {
      return;
    }

    const isReplaceMode = Boolean(pickerTargetEntryId);
    const res = onAssignPlannedOutfit(
      isReplaceMode
        ? {
            dateKey: selectedDateKey,
            outfitId: outfit.id,
            entryId: pickerTargetEntryId,
          }
        : {
            dateKey: selectedDateKey,
            outfitId: outfit.id,
            occasion: outfit.occasion || '',
            season: outfit.season || null,
            note: '',
          }
    );

    if (!res || !res.ok) {
      if (res?.reason === 'duplicate_outfit') {
        setStatusFeedback('Already planned for this day.');
      } else if (res?.reason === 'max_entries_reached') {
        setStatusFeedback(
          `Daily limit reached (${MAX_ENTRIES_PER_DATE} outfits maximum per day).`
        );
      } else {
        setStatusFeedback('Could not update this day. Please try again.');
      }
      return;
    }

    setActivePanel(null);
    setPickerTargetEntryId(null);
    resetPickerFilters();
    setStatusFeedback(
      isReplaceMode
        ? `Replaced look with "${outfit.name}".`
        : `Added "${outfit.name}" to this day.`
    );
  };

  const handleRemoveEntry = (entryId) => {
    if (!onRemovePlannedOutfit || !entryId) {
      return;
    }
    onRemovePlannedOutfit(selectedDateKey, entryId);
    if (editingTitleEntryId === entryId) {
      setEditingTitleEntryId(null);
      setTitleDraft('');
    }
    if (editingNoteEntryId === entryId) {
      setEditingNoteEntryId(null);
      setNoteDraft('');
    }
    if (pickerTargetEntryId === entryId) {
      setPickerTargetEntryId(null);
      setActivePanel(null);
    }
    setStatusFeedback('Removed outfit from this day.');
  };

  const handleStartEditTitle = (entry) => {
    setEditingTitleEntryId(entry.entryId);
    setTitleDraft(entry.planTitle || '');
  };

  const handleSaveTitle = (entryId) => {
    if (!onUpdatePlannedOutfit || !entryId) {
      return;
    }
    const cleanTitle = titleDraft.trim();
    onUpdatePlannedOutfit(selectedDateKey, { planTitle: cleanTitle }, entryId);
    setEditingTitleEntryId(null);
    setTitleDraft('');
    setStatusFeedback(
      cleanTitle
        ? 'Saved custom plan title.'
        : 'Cleared custom title; displaying saved outfit name.'
    );
  };

  const handleStartEditNote = (entry) => {
    setEditingNoteEntryId(entry.entryId);
    setNoteDraft(entry.note || '');
  };

  const handleSaveNote = (entryId) => {
    if (!onUpdatePlannedOutfit || !entryId) {
      return;
    }
    onUpdatePlannedOutfit(selectedDateKey, { note: noteDraft.trim() }, entryId);
    setEditingNoteEntryId(null);
    setNoteDraft('');
    setStatusFeedback('Saved look note.');
  };

  const handleSaveAndAddSuggestion = () => {
    if (!activeSuggestion || !onAssignPlannedOutfit) {
      return;
    }

    if (isDayAtLimit) {
      setStatusFeedback(
        `Daily limit reached (${MAX_ENTRIES_PER_DATE} outfits maximum per day).`
      );
      return;
    }

    // If an identical saved outfit already exists, reuse it without duplicating Outfit Studio
    if (existingMatchingOutfit) {
      if (isSuggestionAlreadyPlannedToday) {
        setStatusFeedback('Already planned for this day.');
        return;
      }
      const res = onAssignPlannedOutfit({
        dateKey: selectedDateKey,
        outfitId: existingMatchingOutfit.id,
        occasion: suggestOccasion || existingMatchingOutfit.occasion || '',
        season: suggestSeason || existingMatchingOutfit.season || null,
        note: '',
      });
      if (!res || !res.ok) {
        setStatusFeedback(
          res?.reason === 'duplicate_outfit'
            ? 'Already planned for this day.'
            : `Daily limit reached (${MAX_ENTRIES_PER_DATE} outfits maximum per day).`
        );
        return;
      }
      setActivePanel(null);
      setStatusFeedback(
        `Added saved look "${existingMatchingOutfit.name}" to this day.`
      );
      return;
    }

    if (!onCreateOutfit) {
      return;
    }
    const payload = buildOutfitPayloadFromRecommendation(
      activeSuggestion,
      suggestionIndex
    );
    if (!payload) {
      return;
    }
    const created = onCreateOutfit(payload);
    if (!created || !created.id) {
      return;
    }
    const res = onAssignPlannedOutfit({
      dateKey: selectedDateKey,
      outfitId: created.id,
      occasion: suggestOccasion || created.occasion || '',
      season: suggestSeason || created.season || null,
      note: '',
    });
    if (!res || !res.ok) {
      setStatusFeedback(
        res?.reason === 'duplicate_outfit'
          ? 'Already planned for this day.'
          : `Daily limit reached (${MAX_ENTRIES_PER_DATE} outfits maximum per day).`
      );
      return;
    }
    setActivePanel(null);
    setStatusFeedback(
      `Saved "${created.name}" to Outfit Studio and added it to this day.`
    );
  };

  // Compute weekly planned days and total looks from real planner data
  const weekStats = useMemo(() => {
    let plannedDays = 0;
    let totalLooks = 0;
    const countByDate = {};
    for (const day of weekDays) {
      const count = getPlannedEntriesForDate(outfitPlanner, day.dateKey).length;
      countByDate[day.dateKey] = count;
      if (count > 0) {
        plannedDays += 1;
        totalLooks += count;
      }
    }
    return { plannedDays, totalLooks, countByDate };
  }, [weekDays, outfitPlanner]);

  // Resolve weather for the visible 7-day strip and selected date.
  // Travel destination weather ALWAYS takes priority over home/device location.
  const weekWeatherByDate = useMemo(() => {
    const map = {};
    for (const day of weekDays) {
      map[day.dateKey] = resolvePlannerDayWeather(
        day.dateKey,
        suitcaseTrips,
        homeWeatherLocation,
        homeWeatherSnapshot
      );
    }
    return map;
  }, [weekDays, suitcaseTrips, homeWeatherLocation, homeWeatherSnapshot]);

  const selectedDayWeather = useMemo(
    () =>
      resolvePlannerDayWeather(
        selectedDateKey,
        suitcaseTrips,
        homeWeatherLocation,
        homeWeatherSnapshot
      ),
    [selectedDateKey, suitcaseTrips, homeWeatherLocation, homeWeatherSnapshot]
  );

  // Automatically fetch missing/stale forecasts for visible trip destinations
  // within the 16-day window so users don't have to open Suitcase first.
  useEffect(() => {
    if (typeof onEnsureTripWeather !== 'function') {
      return;
    }
    const keys = weekDays.map((d) => d.dateKey);
    if (selectedDateKey && !keys.includes(selectedDateKey)) {
      keys.push(selectedDateKey);
    }
    onEnsureTripWeather(keys);
  }, [weekDays, selectedDateKey, suitcaseTrips]);

  const selectedDayWeatherAlerts = useMemo(
    () =>
      (Array.isArray(weatherOutfitAlerts) ? weatherOutfitAlerts : []).filter(
        (alert) => alert && alert.dateKey === selectedDateKey
      ),
    [weatherOutfitAlerts, selectedDateKey]
  );

  const otherDateWeatherAlert = useMemo(
    () =>
      (Array.isArray(weatherOutfitAlerts) ? weatherOutfitAlerts : []).find(
        (alert) => alert && alert.dateKey && alert.dateKey !== selectedDateKey
      ) || null,
    [weatherOutfitAlerts, selectedDateKey]
  );

  const handleConfirmApplyWeatherAlternative = async (alert) => {
    if (!alert || !onApplyWeatherAlternative || applyingAlertKey) {
      return;
    }
    setApplyingAlertKey(alert.dedupeKey);
    setAlertErrorByKey((prev) => {
      const next = { ...prev };
      delete next[alert.dedupeKey];
      return next;
    });
    try {
      const res = await onApplyWeatherAlternative(alert);
      if (!isMountedRef.current) {
        return;
      }
      if (res && res.ok) {
        setStatusFeedback(
          `Updated "${alert.originalOutfitName}" with the weather-ready alternative.`
        );
      } else {
        setAlertErrorByKey((prev) => ({
          ...prev,
          [alert.dedupeKey]:
            res?.error ||
            'Could not apply the alternative outfit. Your original plan is unchanged.',
        }));
      }
    } catch {
      if (!isMountedRef.current) {
        return;
      }
      setAlertErrorByKey((prev) => ({
        ...prev,
        [alert.dedupeKey]:
          'Could not apply the alternative outfit. Your original plan is unchanged.',
      }));
    } finally {
      if (isMountedRef.current) {
        setApplyingAlertKey(null);
      }
    }
  };

  const handleConfirmKeepOriginalWeatherAlert = (alert) => {
    if (!alert || applyingAlertKey === alert.dedupeKey) {
      return;
    }
    if (typeof onKeepOriginalWeatherAlert === 'function') {
      onKeepOriginalWeatherAlert(alert);
    }
    setStatusFeedback(`Kept your original planned outfit for this day.`);
  };

  const renderDestinationWeatherBlock = (entry, roleLabel = null) => {
    if (!entry) {
      return null;
    }
    const isLive = entry.mode === CALENDAR_WEATHER_MODES.DAILY_FORECAST;
    const isSeasonal = entry.mode === CALENDAR_WEATHER_MODES.SEASONAL_ESTIMATE;
    const isNeedsRefresh = entry.mode === CALENDAR_WEATHER_MODES.NEEDS_REFRESH;
    const isNoLocation = entry.mode === PLANNER_WEATHER_MODES.NO_LOCATION;
    const isHome = entry.source === 'home';
    const codeDisplay = isLive
      ? getWeatherCodeDisplay(entry.weatherCode)
      : null;

    const hasMin = typeof entry.tempMinC === 'number';
    const hasMax = typeof entry.tempMaxC === 'number';
    const tempRangeText =
      isLive && hasMin && hasMax
        ? `${Math.round(entry.tempMinC)}–${Math.round(entry.tempMaxC)}°C`
        : isLive && hasMax
          ? `${Math.round(entry.tempMaxC)}°C`
          : isLive && hasMin
            ? `${Math.round(entry.tempMinC)}°C`
            : '';

    const badgeLabel = isLive
      ? 'Live Forecast'
      : isNoLocation
        ? 'Not Set'
        : isSeasonal
          ? 'Seasonal Estimate'
          : isNeedsRefresh
            ? 'Daily Forecast Not Available'
            : 'Unavailable';

    return (
      <View
        key={`${entry.tripId || 'trip'}-${entry.destinationId || entry.shortName}-${roleLabel || 'stop'}`}
        style={styles.weatherStopBlock}
      >
        <View style={styles.weatherStopTopRow}>
          <View style={styles.weatherCityGroup}>
            {roleLabel ? (
              <Text style={styles.weatherRoleTag}>{roleLabel}</Text>
            ) : null}
            <Text style={styles.weatherCityName} numberOfLines={1}>
              {entry.destinationName || entry.shortName}
            </Text>
          </View>
          <View
            style={[
              styles.weatherStatusPill,
              !isLive && styles.weatherStatusPillMuted,
            ]}
          >
            <Text
              style={[
                styles.weatherStatusPillText,
                !isLive && styles.weatherStatusPillTextMuted,
              ]}
            >
              {badgeLabel}
            </Text>
          </View>
        </View>

        {isLive ? (
          <View style={styles.weatherMetricsRow}>
            <Text style={styles.weatherIconLarge}>
              {codeDisplay?.icon || entry.icon || '•'}
            </Text>
            <Text style={styles.weatherTempRange}>{tempRangeText}</Text>
            <Text style={styles.weatherConditionText} numberOfLines={1}>
              {entry.conditionLabel || codeDisplay?.label || 'Forecast'}
            </Text>
            {typeof entry.precipitationProbMax === 'number' ? (
              <Text style={styles.weatherRainText}>
                · {entry.precipitationProbMax}% rain
              </Text>
            ) : null}
          </View>
        ) : isNoLocation ? (
          <View style={{ gap: 8 }}>
            <Text style={styles.weatherFallbackNote}>
              Select a Weather Location in Profile to view daily forecasts for
              non-travel dates.
            </Text>
            {typeof onOpenProfile === 'function' ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Select Weather Location in Profile"
                onPress={onOpenProfile}
                style={styles.weatherStatusPill}
              >
                <Text style={styles.weatherStatusPillText}>
                  Open Profile Settings
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : isSeasonal ? (
          <Text style={styles.weatherFallbackNote}>
            Live daily forecast is unavailable for this travel date — seasonal
            estimate only.
          </Text>
        ) : isNeedsRefresh ? (
          <Text style={styles.weatherFallbackNote}>
            Refresh weather in My Suitcase to load the daily forecast for this
            stop.
          </Text>
        ) : (
          <Text style={styles.weatherFallbackNote}>
            {isHome && homeWeatherLoading
              ? 'Loading daily forecast…'
              : isHome && homeWeatherError
                ? homeWeatherError
                : isHome
                  ? 'Daily forecast is unavailable for this date.'
                  : 'Weather details are currently unavailable for this destination.'}
          </Text>
        )}
      </View>
    );
  };

  const pickerTargetEntry = useMemo(() => {
    if (!pickerTargetEntryId) {
      return null;
    }
    return (
      plannedDay.items.find((item) => item.entryId === pickerTargetEntryId) ||
      null
    );
  }, [plannedDay.items, pickerTargetEntryId]);

  const availablePickerFilters = useMemo(
    () => getAvailableSavedOutfitFilters(savedOutfits),
    [savedOutfits]
  );

  const filteredSavedOutfits = useMemo(
    () =>
      filterPlannerSavedOutfits(savedOutfits, {
        query: pickerSearchQuery,
        styleId: pickerStyleId,
        occasion: pickerOccasion,
        season: pickerSeason,
      }),
    [
      savedOutfits,
      pickerSearchQuery,
      pickerStyleId,
      pickerOccasion,
      pickerSeason,
    ]
  );

  const hasActivePickerFilters = Boolean(
    pickerSearchQuery.trim() || pickerStyleId || pickerOccasion || pickerSeason
  );

  return (
    <ScrollView
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.container}>
        <View style={styles.headerRow}>
          <View style={styles.headerTitleGroup}>
            <Text style={styles.eyebrow}>WEEKLY SCHEDULE</Text>
            <Text style={styles.title}>Outfit Planner</Text>
          </View>
          <View style={styles.weekCountBadge}>
            <Text style={styles.weekCountText}>
              {weekStats.plannedDays} / 7 Days · {weekStats.totalLooks}{' '}
              {weekStats.totalLooks === 1 ? 'Look' : 'Looks'}
            </Text>
          </View>
        </View>

        {/* Interactive Weekly Calendar Card */}
        <View style={styles.calendarCard}>
          <View style={styles.weekNavRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Previous Week"
              onPress={handlePrevWeek}
              hitSlop={8}
              style={({ pressed }) => [
                styles.navBtn,
                pressed && styles.pressedTint,
              ]}
            >
              <Text style={styles.navBtnText}>← Prev</Text>
            </Pressable>

            <View style={styles.weekRangeCenter}>
              <Text style={styles.weekRangeText}>{weekRangeLabel}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Jump to Today"
                onPress={handleJumpToday}
                hitSlop={6}
              >
                <Text style={styles.todayLink}>Today</Text>
              </Pressable>
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Next Week"
              onPress={handleNextWeek}
              hitSlop={8}
              style={({ pressed }) => [
                styles.navBtn,
                pressed && styles.pressedTint,
              ]}
            >
              <Text style={styles.navBtnText}>Next →</Text>
            </Pressable>
          </View>

          <View style={styles.weekRow}>
            {weekDays.map((day) => {
              const isSelected = day.dateKey === selectedDateKey;
              const dayCount = weekStats.countByDate[day.dateKey] || 0;
              const dayWeather = weekWeatherByDate[day.dateKey] || null;
              const primaryWeather = dayWeather?.primary || null;
              const isLiveDaily =
                primaryWeather?.mode === CALENDAR_WEATHER_MODES.DAILY_FORECAST;
              const compactHighTemp =
                isLiveDaily && typeof primaryWeather.tempMaxC === 'number'
                  ? `${Math.round(primaryWeather.tempMaxC)}°`
                  : isLiveDaily && typeof primaryWeather.tempMinC === 'number'
                    ? `${Math.round(primaryWeather.tempMinC)}°`
                    : '';
              const compactIcon = isLiveDaily
                ? getWeatherCodeDisplay(primaryWeather.weatherCode).icon
                : dayWeather?.isTransitDay
                  ? '⇄'
                  : primaryWeather?.mode ===
                      CALENDAR_WEATHER_MODES.SEASONAL_ESTIMATE
                    ? '✦'
                    : dayWeather
                      ? '•'
                      : '';

              return (
                <Pressable
                  key={day.dateKey}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  accessibilityLabel={`${day.shortLabel} ${day.monthLabel} ${day.dayOfMonth}${day.isToday ? ', today' : ''}${dayCount > 0 ? `, ${dayCount} ${dayCount === 1 ? 'outfit' : 'outfits'} planned` : ''}${dayWeather ? `, ${dayWeather.displayDestinationLabel}` : ''}`}
                  onPress={() => handleSelectDay(day.dateKey)}
                  style={({ pressed }) => [
                    styles.dayCell,
                    day.isToday && !isSelected && styles.dayCellToday,
                    isSelected && styles.dayCellSelected,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text
                    style={[
                      styles.dayLabel,
                      isSelected && styles.dayLabelSelected,
                    ]}
                  >
                    {day.shortLabel}
                  </Text>
                  <Text
                    style={[
                      styles.dayNumber,
                      isSelected && styles.dayNumberSelected,
                    ]}
                  >
                    {day.dayOfMonth}
                  </Text>
                  {dayWeather && dayWeather.source !== 'none' ? (
                    <View style={styles.dayWeatherSlot}>
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.dayWeatherText,
                          isSelected && styles.dayWeatherTextSelected,
                        ]}
                      >
                        {compactIcon}
                        {compactHighTemp ? ` ${compactHighTemp}` : ''}
                      </Text>
                    </View>
                  ) : null}
                  <View style={styles.dayIndicatorSlot}>
                    {dayCount === 0 ? null : dayCount <= 3 ? (
                      <View style={styles.dayDotsRow}>
                        {Array.from({ length: dayCount }).map((_, dotIdx) => (
                          <View
                            key={`${day.dateKey}-dot-${dotIdx}`}
                            style={[
                              styles.dayDotPlanned,
                              isSelected && styles.dayDotPlannedSelected,
                            ]}
                          />
                        ))}
                      </View>
                    ) : (
                      <Text
                        style={[
                          styles.dayCountMini,
                          isSelected && styles.dayCountMiniSelected,
                        ]}
                      >
                        {dayCount}
                      </Text>
                    )}
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>

        {statusFeedback ? (
          <View style={styles.feedbackBanner}>
            <Text style={styles.feedbackText}>{statusFeedback}</Text>
          </View>
        ) : null}

        {/* Selected Day Section */}
        <View style={styles.selectedDayCard}>
          <View style={styles.selectedDayHeader}>
            <View>
              <Text style={styles.sectionEyebrow}>
                SELECTED DAY
                {plannedDay.count > 0
                  ? ` · ${plannedDay.count} ${plannedDay.count === 1 ? 'LOOK' : 'LOOKS'}`
                  : ''}
              </Text>
              <Text style={styles.selectedDayTitle}>
                {selectedDayInfo.shortLabel}, {selectedDayInfo.monthLabel}{' '}
                {selectedDayInfo.dayOfMonth}
              </Text>
            </View>
            {selectedDayInfo.isToday ? (
              <View style={styles.todayPill}>
                <Text style={styles.todayPillText}>TODAY</Text>
              </View>
            ) : null}
          </View>

          {/* Travel Weather Detail Card (rendered only on destination dates) */}
          {selectedDayWeather ? (
            <View style={styles.dayWeatherCard}>
              <View style={styles.dayWeatherCardHeader}>
                <Text style={styles.dayWeatherEyebrow}>
                  {selectedDayWeather.isTransitDay
                    ? `TRANSIT DAY · ${selectedDayWeather.displayDestinationLabel}`
                    : selectedDayWeather.source === 'travel'
                      ? 'TRAVEL WEATHER'
                      : 'DAILY WEATHER'}
                </Text>
              </View>

              {selectedDayWeather.isTransitDay &&
              selectedDayWeather.departing &&
              selectedDayWeather.arriving ? (
                <View style={styles.weatherBlocksStack}>
                  {renderDestinationWeatherBlock(
                    selectedDayWeather.departing,
                    'Departing'
                  )}
                  <View style={styles.weatherBlockDivider} />
                  {renderDestinationWeatherBlock(
                    selectedDayWeather.arriving,
                    'Arriving'
                  )}
                </View>
              ) : (
                <View style={styles.weatherBlocksStack}>
                  {selectedDayWeather.matches.map((match, idx) => (
                    <View
                      key={`${match.tripId || 't'}-${match.destinationId || idx}`}
                    >
                      {idx > 0 ? (
                        <View style={styles.weatherBlockDivider} />
                      ) : null}
                      {renderDestinationWeatherBlock(match)}
                    </View>
                  ))}
                </View>
              )}
            </View>
          ) : null}

          {/* Non-intrusive jump chip if another date has a pending weather advisory */}
          {selectedDayWeatherAlerts.length === 0 && otherDateWeatherAlert ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Review weather outfit advisory for ${otherDateWeatherAlert.dateKey}`}
              onPress={() => {
                setSelectedDateKey(otherDateWeatherAlert.dateKey);
                setWeekAnchorKey(otherDateWeatherAlert.dateKey);
              }}
              style={({ pressed }) => [
                styles.weatherAdvisoryJumpBanner,
                pressed && { opacity: 0.85 },
              ]}
            >
              <Text style={styles.weatherAdvisoryJumpText}>
                Weather change detected for {otherDateWeatherAlert.destinationName} (
                {otherDateWeatherAlert.dateKey}) — Tap to review alternative outfit
              </Text>
            </Pressable>
          ) : null}

          {/* Weather-Aware Alternative Outfit Advisory (requires explicit user confirmation) */}
          {selectedDayWeatherAlerts.map((alert) => {
            const isApplying = applyingAlertKey === alert.dedupeKey;
            const alertError = alertErrorByKey[alert.dedupeKey] || '';
            const alt = alert.alternative || null;
            return (
              <View
                key={alert.dedupeKey}
                style={styles.weatherAdvisoryCard}
              >
                <View style={styles.weatherAdvisoryHeader}>
                  <Text style={styles.weatherAdvisoryEyebrow}>
                    WEATHER OUTFIT ADVISORY
                  </Text>
                  <View style={styles.weatherStatusPill}>
                    <Text style={styles.weatherStatusPillText}>Live Forecast</Text>
                  </View>
                </View>

                <Text style={styles.weatherAdvisoryTitle}>
                  Forecast shifted for {alert.destinationName}
                </Text>
                <Text style={styles.weatherAdvisoryBody}>
                  {alert.changeSummary}
                </Text>

                {Array.isArray(alert.originalSuitabilityReasons) &&
                alert.originalSuitabilityReasons.length > 0 ? (
                  <View style={styles.weatherAdvisoryReasonBox}>
                    <Text style={styles.weatherAdvisorySubhead}>
                      WHY &ldquo;{alert.originalOutfitName}&rdquo; MAY NEED AN UPDATE
                    </Text>
                    {alert.originalSuitabilityReasons.map((reason, idx) => (
                      <Text key={idx} style={styles.weatherAdvisoryReasonText}>
                        • {reason}
                      </Text>
                    ))}
                  </View>
                ) : null}

                {alt && alt.available ? (
                  <View style={styles.weatherAdvisoryAltBox}>
                    <Text style={styles.weatherAdvisorySubhead}>
                      SUGGESTED ALTERNATIVE
                      {alt.packedOnly ? ' · PACKED ITEMS ONLY' : ''}
                    </Text>
                    <Text style={styles.weatherAdvisoryAltName}>
                      {alt.suggestedName}
                    </Text>
                    <Text style={styles.weatherAdvisoryBody}>{alt.reason}</Text>
                    <View style={styles.weatherAdvisoryGarmentList}>
                      {(alt.garments || []).map((g) => (
                        <View
                          key={g.id}
                          style={styles.weatherAdvisoryGarmentChip}
                        >
                          <Text
                            style={styles.weatherAdvisoryGarmentText}
                            numberOfLines={1}
                          >
                            {g.title}
                          </Text>
                        </View>
                      ))}
                    </View>
                  </View>
                ) : (
                  <View style={styles.weatherAdvisoryAltBox}>
                    <Text style={styles.weatherAdvisorySubhead}>
                      ALTERNATIVE OUTFIT
                    </Text>
                    <Text style={styles.weatherAdvisoryBody}>
                      {alt?.reason ||
                        'No suitable weather-ready alternative outfit is currently available.'}
                    </Text>
                  </View>
                )}

                <Text style={styles.weatherAdvisoryGuarantee}>
                  Your planned outfit will not change unless you confirm below.
                </Text>

                {alertError ? (
                  <Text style={styles.weatherAdvisoryError}>{alertError}</Text>
                ) : null}

                <View style={styles.weatherAdvisoryActions}>
                  {alt && alt.available ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Apply Alternative"
                      disabled={isApplying}
                      onPress={() =>
                        handleConfirmApplyWeatherAlternative(alert)
                      }
                      style={({ pressed }) => [
                        styles.weatherAdvisoryApplyBtn,
                        (pressed || isApplying) && { opacity: 0.8 },
                      ]}
                    >
                      <Text style={styles.weatherAdvisoryApplyText}>
                        {isApplying ? 'Applying…' : 'Apply Alternative'}
                      </Text>
                    </Pressable>
                  ) : null}

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Keep Original"
                    disabled={isApplying}
                    onPress={() => handleConfirmKeepOriginalWeatherAlert(alert)}
                    style={({ pressed }) => [
                      styles.weatherAdvisoryKeepBtn,
                      pressed && { backgroundColor: COLORS.pressedTint },
                    ]}
                  >
                    <Text style={styles.weatherAdvisoryKeepText}>
                      Keep Original
                    </Text>
                  </Pressable>
                </View>
              </View>
            );
          })}

          {plannedDay.count === 0 ? (
            <View style={styles.emptyDayBox}>
              <Text style={styles.emptyDayHeading}>No Outfit Planned Yet</Text>
              <Text style={styles.emptyDayBody}>
                Assign a saved look from Outfit Studio or generate a suggestion
                from your real wardrobe for this day.
              </Text>

              <View style={styles.emptyDayActions}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Assign Saved Outfit"
                  onPress={handleOpenAddPicker}
                  style={({ pressed }) => [
                    styles.primaryButton,
                    pressed && styles.primaryButtonPressed,
                  ]}
                >
                  <Text style={styles.primaryButtonText}>
                    Assign Saved Outfit
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Suggest an Outfit for This Day"
                  onPress={handleOpenStylist}
                  style={({ pressed }) => [
                    styles.secondaryButton,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={styles.secondaryButtonText}>
                    Suggest an Outfit for This Day
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <View style={styles.lookStack}>
              {plannedDay.items.map((item, idx) => {
                const isEditingThisTitle = editingTitleEntryId === item.entryId;
                const isEditingThisNote = editingNoteEntryId === item.entryId;
                const occasionLabel = formatOccasionDisplay(
                  item.isTravelLook
                    ? item.outfit?.occasion || item.entry.occasion || ''
                    : item.entry.occasion || item.outfit?.occasion || ''
                );
                const rawPlanTitle =
                  typeof item.entry.planTitle === 'string'
                    ? item.entry.planTitle.trim()
                    : '';
                const isStaleDefaultTravelTitle =
                  item.isTravelLook &&
                  Boolean(item.outfit?.name) &&
                  /^.+ Look \d+$/.test(rawPlanTitle) &&
                  rawPlanTitle !== item.outfit.name;
                const resolvedTitle = isStaleDefaultTravelTitle
                  ? item.outfit.name
                  : rawPlanTitle || item.outfit?.name || 'Removed Saved Outfit';
                const travelTimeOfDay = item.isTravelLook
                  ? item.outfit?.timeOfDay || item.entry.timeOfDay || null
                  : null;
                const displayHeading =
                  item.isTravelLook &&
                  (travelTimeOfDay === 'Daytime' ||
                    travelTimeOfDay === 'Evening')
                    ? travelTimeOfDay
                    : resolvedTitle;

                return (
                  <View key={item.entryId} style={styles.lookCard}>
                    <View style={styles.lookCardHeader}>
                      <View style={styles.lookTitleGroup}>
                        <View style={styles.lookEyebrowRow}>
                          <Text style={styles.lookEyebrow}>LOOK {idx + 1}</Text>
                          {!isEditingThisTitle ? (
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`Edit title for Look ${idx + 1}`}
                              onPress={() => handleStartEditTitle(item.entry)}
                              hitSlop={8}
                            >
                              <Text style={styles.editTitleLink}>
                                Edit Title
                              </Text>
                            </Pressable>
                          ) : null}
                        </View>
                        {isEditingThisTitle ? (
                          <View style={styles.titleEditBox}>
                            <TextInput
                              value={titleDraft}
                              onChangeText={setTitleDraft}
                              placeholder="Custom plan title (e.g. Morning Office, Evening Dinner)"
                              placeholderTextColor={COLORS.espressoMuted}
                              maxLength={80}
                              style={styles.noteInput}
                            />
                            <View style={styles.noteEditActions}>
                              <Pressable
                                accessibilityRole="button"
                                onPress={() => {
                                  setEditingTitleEntryId(null);
                                  setTitleDraft('');
                                }}
                                style={styles.smallGhostBtn}
                              >
                                <Text style={styles.smallGhostText}>Cancel</Text>
                              </Pressable>
                              <Pressable
                                accessibilityRole="button"
                                onPress={() => handleSaveTitle(item.entryId)}
                                style={styles.smallPrimaryBtn}
                              >
                                <Text style={styles.smallPrimaryText}>
                                  Save Title
                                </Text>
                              </Pressable>
                            </View>
                          </View>
                        ) : (
                          <>
                            <Text style={styles.assignedOutfitName}>
                              {displayHeading}
                            </Text>
                            {item.isTravelLook ? (
                              <Text
                                style={styles.fromOutfitCaption}
                                numberOfLines={1}
                              >
                                {travelTimeOfDay
                                  ? `${resolvedTitle} · Linked from My Suitcase`
                                  : 'Travel Look · Linked from My Suitcase'}
                              </Text>
                            ) : item.entry.planTitle && item.outfit ? (
                              <Text
                                style={styles.fromOutfitCaption}
                                numberOfLines={1}
                              >
                                From: {item.outfit.name}
                              </Text>
                            ) : null}
                          </>
                        )}
                      </View>
                      {!isEditingThisTitle && occasionLabel ? (
                        <View style={styles.occasionPill}>
                          <Text style={styles.occasionPillText}>
                            {occasionLabel}
                          </Text>
                        </View>
                      ) : null}
                    </View>

                    {item.status === 'missing_outfit' ? (
                      <View style={styles.warningBox}>
                        <Text style={styles.warningTitle}>
                          {item.isTravelLook
                            ? 'Linked Travel Look Removed'
                            : 'Planned Outfit No Longer Available'}
                        </Text>
                        <Text style={styles.warningText}>
                          {item.isTravelLook
                            ? 'This Travel Look was removed from My Suitcase. Your plan title and note are preserved — choose a replacement look or remove this entry.'
                            : 'This outfit was deleted from Outfit Studio. Choose a replacement look or remove this entry.'}
                        </Text>
                      </View>
                    ) : (
                      <>
                        {item.status === 'partial_garments' ? (
                          <View style={styles.warningBox}>
                            <Text style={styles.warningText}>
                              {item.missingGarmentCount}{' '}
                              {item.missingGarmentCount === 1
                                ? 'piece from this outfit was'
                                : 'pieces from this outfit were'}{' '}
                              removed from My Wardrobe.
                            </Text>
                          </View>
                        ) : null}

                        {/* Real Garment Thumbnails */}
                        <View style={styles.garmentGrid}>
                          {item.resolvedItems.map((garment) => {
                            const thumbUri =
                              garment.thumbnailUri || garment.imageUri || null;
                            return (
                              <View key={garment.id} style={styles.garmentTile}>
                                <View style={styles.garmentImageBox}>
                                  {thumbUri ? (
                                    <Image
                                      source={{ uri: thumbUri }}
                                      style={styles.garmentImage}
                                      resizeMode="cover"
                                    />
                                  ) : (
                                    <View style={styles.garmentFallback}>
                                      <Text style={styles.garmentFallbackText}>
                                        {getWardrobeCategoryLabel(
                                          garment.category
                                        )}
                                      </Text>
                                    </View>
                                  )}
                                </View>
                                <Text
                                  style={styles.garmentCat}
                                  numberOfLines={1}
                                >
                                  {getWardrobeCategoryLabel(garment.category)}
                                </Text>
                                <Text
                                  style={styles.garmentName}
                                  numberOfLines={1}
                                >
                                  {getGarmentDisplayTitle(garment)}
                                </Text>
                              </View>
                            );
                          })}
                        </View>
                      </>
                    )}

                    {/* Independent Per-Entry Note */}
                    {isEditingThisNote ? (
                      <View style={styles.noteEditBox}>
                        <TextInput
                          value={noteDraft}
                          onChangeText={setNoteDraft}
                          placeholder="Add a note for this look (e.g. morning office, dinner)"
                          placeholderTextColor={COLORS.espressoMuted}
                          maxLength={240}
                          style={styles.noteInput}
                        />
                        <View style={styles.noteEditActions}>
                          <Pressable
                            accessibilityRole="button"
                            onPress={() => {
                              setEditingNoteEntryId(null);
                              setNoteDraft('');
                            }}
                            style={styles.smallGhostBtn}
                          >
                            <Text style={styles.smallGhostText}>Cancel</Text>
                          </Pressable>
                          <Pressable
                            accessibilityRole="button"
                            onPress={() => handleSaveNote(item.entryId)}
                            style={styles.smallPrimaryBtn}
                          >
                            <Text style={styles.smallPrimaryText}>
                              Save Note
                            </Text>
                          </Pressable>
                        </View>
                      </View>
                    ) : (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Edit note for Look ${idx + 1}`}
                        onPress={() => handleStartEditNote(item.entry)}
                        style={styles.noteDisplayRow}
                      >
                        <Text style={styles.noteLabel}>NOTE</Text>
                        <Text style={styles.noteText}>
                          {item.entry.note
                            ? item.entry.note
                            : 'Tap to add a note for this look'}
                        </Text>
                      </Pressable>
                    )}

                    {/* Independent Per-Entry Actions */}
                    <View style={styles.dayActionRow}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Change outfit for Look ${idx + 1}`}
                        onPress={() => handleOpenReplacePicker(item.entryId)}
                        style={({ pressed }) => [
                          styles.secondaryButton,
                          styles.flexBtn,
                          pressed && styles.pressed,
                        ]}
                      >
                        <Text style={styles.secondaryButtonText}>
                          Change Outfit
                        </Text>
                      </Pressable>

                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Remove Look ${idx + 1} from day`}
                        onPress={() => handleRemoveEntry(item.entryId)}
                        style={({ pressed }) => [
                          styles.removeButton,
                          pressed && styles.pressed,
                        ]}
                      >
                        <Text style={styles.removeButtonText}>Remove</Text>
                      </Pressable>
                    </View>
                  </View>
                );
              })}

              {/* Add Another Outfit & Local Rule-Based Stylist Actions */}
              {isDayAtLimit ? (
                <View style={styles.limitNoticeBox}>
                  <Text style={styles.limitNoticeText}>
                    Daily limit reached ({MAX_ENTRIES_PER_DATE} outfits maximum
                    per day). Remove or change an existing look to plan another.
                  </Text>
                </View>
              ) : (
                <View style={styles.addMoreActions}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Add Another Outfit"
                    onPress={handleOpenAddPicker}
                    style={({ pressed }) => [
                      styles.primaryButton,
                      pressed && styles.primaryButtonPressed,
                    ]}
                  >
                    <Text style={styles.primaryButtonText}>
                      + Add Another Outfit
                    </Text>
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Suggest an Outfit for This Day"
                    onPress={handleOpenStylist}
                    style={({ pressed }) => [
                      styles.stylistInlineTrigger,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text style={styles.stylistInlineTriggerText}>
                      {activePanel === 'stylist'
                        ? 'Hide Stylist Suggestion'
                        : 'Suggest an Outfit for This Day'}
                    </Text>
                  </Pressable>
                </View>
              )}
            </View>
          )}
        </View>

        {/* Panel A: Saved Outfit Picker (Add Mode or Replace Mode) */}
        {activePanel === 'picker' ? (
          <View style={styles.panelCard}>
            <View style={styles.panelHeader}>
              <View style={styles.panelHeaderTextGroup}>
                <Text style={styles.sectionEyebrow}>
                  {pickerTargetEntryId
                    ? 'REPLACE PLANNED LOOK'
                    : `ADD FROM OUTFIT STUDIO (${savedOutfits.length})`}
                </Text>
                {pickerTargetEntry ? (
                  <Text style={styles.panelSubNote}>
                    Replacing:{' '}
                    {pickerTargetEntry.outfit?.name || 'Removed Saved Outfit'}
                  </Text>
                ) : null}
              </View>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setActivePanel(null);
                  setPickerTargetEntryId(null);
                  resetPickerFilters();
                }}
                hitSlop={8}
              >
                <Text style={styles.panelCloseText}>Close</Text>
              </Pressable>
            </View>

            {savedOutfits.length === 0 ? (
              <View style={styles.emptyPanelBox}>
                <Text style={styles.emptyPanelText}>
                  You do not have any saved outfits in Outfit Studio yet.
                </Text>
                {onOpenOutfitStudio ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={onOpenOutfitStudio}
                    style={styles.secondaryButton}
                  >
                    <Text style={styles.secondaryButtonText}>
                      Open Outfit Studio
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ) : (
              <View>
                {/* Search by Outfit Name */}
                <View style={styles.pickerSearchRow}>
                  <TextInput
                    value={pickerSearchQuery}
                    onChangeText={setPickerSearchQuery}
                    placeholder="Search saved outfits by name..."
                    placeholderTextColor={COLORS.espressoMuted}
                    maxLength={80}
                    style={styles.pickerSearchInput}
                  />
                  {pickerSearchQuery.length > 0 ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Clear search"
                      onPress={() => setPickerSearchQuery('')}
                      hitSlop={8}
                      style={styles.searchClearBtn}
                    >
                      <Text style={styles.searchClearText}>×</Text>
                    </Pressable>
                  ) : null}
                </View>

                {/* Style Filter Chips */}
                <Text style={styles.pickerFilterLabel}>STYLE</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.horizontalChips}
                >
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected: pickerStyleId === null }}
                    onPress={() => setPickerStyleId(null)}
                    style={[
                      styles.compactChip,
                      pickerStyleId === null && styles.chipSelected,
                    ]}
                  >
                    <Text
                      style={[
                        styles.compactChipText,
                        pickerStyleId === null && styles.chipTextSelected,
                      ]}
                    >
                      All
                    </Text>
                  </Pressable>
                  {STYLE_PREFERENCE_OPTIONS.map((styleItem) => {
                    const active = pickerStyleId === styleItem.id;
                    return (
                      <Pressable
                        key={`picker-style-${styleItem.id}`}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        onPress={() =>
                          setPickerStyleId(active ? null : styleItem.id)
                        }
                        style={[
                          styles.compactChip,
                          active && styles.chipSelected,
                        ]}
                      >
                        <Text
                          style={[
                            styles.compactChipText,
                            active && styles.chipTextSelected,
                          ]}
                        >
                          {styleItem.name}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>

                {/* Dynamic Occasion Chips (actual saved metadata only) */}
                {availablePickerFilters.occasions.length > 0 ? (
                  <View style={styles.pickerFilterBlock}>
                    <Text style={styles.pickerFilterLabel}>OCCASION</Text>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.horizontalChips}
                    >
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{
                          selected: pickerOccasion === null,
                        }}
                        onPress={() => setPickerOccasion(null)}
                        style={[
                          styles.compactChip,
                          pickerOccasion === null && styles.chipSelected,
                        ]}
                      >
                        <Text
                          style={[
                            styles.compactChipText,
                            pickerOccasion === null && styles.chipTextSelected,
                          ]}
                        >
                          All
                        </Text>
                      </Pressable>
                      {availablePickerFilters.occasions.map((occ) => {
                        const active =
                          pickerOccasion !== null &&
                          pickerOccasion.toLowerCase() === occ.toLowerCase();
                        return (
                          <Pressable
                            key={`picker-occ-${occ.toLowerCase()}`}
                            accessibilityRole="button"
                            accessibilityState={{ selected: active }}
                            onPress={() =>
                              setPickerOccasion(active ? null : occ)
                            }
                            style={[
                              styles.compactChip,
                              active && styles.chipSelected,
                            ]}
                          >
                            <Text
                              style={[
                                styles.compactChipText,
                                active && styles.chipTextSelected,
                              ]}
                            >
                              {formatOccasionDisplay(occ)}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </ScrollView>
                  </View>
                ) : null}

                {/* Dynamic Season Chips (actual available seasons only) */}
                {availablePickerFilters.seasons.length > 0 ? (
                  <View style={styles.pickerFilterBlock}>
                    <Text style={styles.pickerFilterLabel}>SEASON</Text>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.horizontalChips}
                    >
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{ selected: pickerSeason === null }}
                        onPress={() => setPickerSeason(null)}
                        style={[
                          styles.compactChip,
                          pickerSeason === null && styles.chipSelected,
                        ]}
                      >
                        <Text
                          style={[
                            styles.compactChipText,
                            pickerSeason === null && styles.chipTextSelected,
                          ]}
                        >
                          All
                        </Text>
                      </Pressable>
                      {availablePickerFilters.seasons.map((seasonId) => {
                        const active = pickerSeason === seasonId;
                        return (
                          <Pressable
                            key={`picker-season-${seasonId}`}
                            accessibilityRole="button"
                            accessibilityState={{ selected: active }}
                            onPress={() =>
                              setPickerSeason(active ? null : seasonId)
                            }
                            style={[
                              styles.compactChip,
                              active && styles.chipSelected,
                            ]}
                          >
                            <Text
                              style={[
                                styles.compactChipText,
                                active && styles.chipTextSelected,
                              ]}
                            >
                              {SEASON_LABEL_MAP[seasonId] || seasonId}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </ScrollView>
                  </View>
                ) : null}

                {/* Result Count & Clear Filters Bar */}
                <View style={styles.pickerMetaBar}>
                  <Text style={styles.pickerCountText}>
                    Showing {filteredSavedOutfits.length} of{' '}
                    {savedOutfits.length}
                  </Text>
                  {hasActivePickerFilters ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Clear Filters"
                      onPress={resetPickerFilters}
                      hitSlop={8}
                    >
                      <Text style={styles.clearFiltersLink}>Clear Filters</Text>
                    </Pressable>
                  ) : null}
                </View>

                {/* Filtered Empty State vs Outfit Rows */}
                {filteredSavedOutfits.length === 0 ? (
                  <View style={styles.filteredEmptyBox}>
                    <Text style={styles.filteredEmptyText}>
                      No saved outfits match your current search or filters.
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Reset Filters"
                      onPress={resetPickerFilters}
                      style={({ pressed }) => [
                        styles.secondaryButton,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Text style={styles.secondaryButtonText}>
                        Reset Filters
                      </Text>
                    </Pressable>
                  </View>
                ) : (
                  <View style={styles.savedOutfitList}>
                    {filteredSavedOutfits.map((outfit) => {
                      const isCurrentTarget =
                        Boolean(pickerTargetEntry) &&
                        pickerTargetEntry.entry.outfitId === outfit.id;
                      const isAlreadyOnDay = hasOutfitPlannedOnDate(
                        outfitPlanner,
                        selectedDateKey,
                        outfit.id,
                        { excludeEntryId: pickerTargetEntryId }
                      );
                      const { resolvedItems } = resolveOutfitGarments(
                        outfit,
                        wardrobeItems
                      );

                      let actionText = pickerTargetEntryId ? 'Replace' : 'Add';
                      if (isCurrentTarget) {
                        actionText = 'Current Look';
                      } else if (isAlreadyOnDay) {
                        actionText = 'Planned Today ✓';
                      }

                      return (
                        <Pressable
                          key={outfit.id}
                          accessibilityRole="button"
                          accessibilityState={{
                            selected: isCurrentTarget || isAlreadyOnDay,
                            disabled: isAlreadyOnDay,
                          }}
                          disabled={isAlreadyOnDay}
                          onPress={() =>
                            handleSelectSavedOutfitFromPicker(outfit)
                          }
                          style={({ pressed }) => [
                            styles.savedOutfitRow,
                            isCurrentTarget && styles.savedOutfitRowActive,
                            isAlreadyOnDay && styles.savedOutfitRowDisabled,
                            pressed && !isAlreadyOnDay && styles.pressed,
                          ]}
                        >
                          <View style={styles.miniThumbStrip}>
                            {resolvedItems.slice(0, 3).map((garment) => {
                              const uri =
                                garment.thumbnailUri || garment.imageUri;
                              return uri ? (
                                <Image
                                  key={garment.id}
                                  source={{ uri }}
                                  style={styles.miniThumb}
                                  resizeMode="cover"
                                />
                              ) : (
                                <View
                                  key={garment.id}
                                  style={styles.miniThumb}
                                />
                              );
                            })}
                          </View>
                          <View style={styles.savedOutfitInfo}>
                            <Text
                              style={styles.savedOutfitName}
                              numberOfLines={1}
                            >
                              {outfit.name}
                            </Text>
                            <Text
                              style={styles.savedOutfitMeta}
                              numberOfLines={1}
                            >
                              {[
                                outfit.styleName,
                                formatOccasionDisplay(outfit.occasion),
                                outfit.season
                                  ? SEASON_LABEL_MAP[outfit.season] ||
                                    outfit.season
                                  : null,
                                `${outfit.garmentIds.length} pieces`,
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </Text>
                          </View>
                          <Text
                            style={[
                              styles.assignPillText,
                              isAlreadyOnDay && styles.assignPillMuted,
                            ]}
                          >
                            {actionText}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                )}
              </View>
            )}
          </View>
        ) : null}

        {/* Panel B: Local Rule-Based Stylist Day Suggestion (Always Adds) */}
        {activePanel === 'stylist' ? (
          <View style={styles.panelCard}>
            <View style={styles.panelHeader}>
              <View style={styles.panelHeaderTextGroup}>
                <Text style={styles.engineBadgeText}>
                  {STYLIST_ENGINE_LABEL.toUpperCase()}
                </Text>
                <Text style={styles.panelTitle}>
                  Suggest an Outfit for This Day
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                onPress={() => setActivePanel(null)}
                hitSlop={8}
              >
                <Text style={styles.panelCloseText}>Close</Text>
              </Pressable>
            </View>

            {/* Occasion Selector */}
            <Text style={styles.filterLabel}>OCCASION</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.horizontalChips}
            >
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setSuggestOccasion(null);
                  setSuggestionIndex(0);
                }}
                style={[
                  styles.chip,
                  suggestOccasion === null && styles.chipSelected,
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    suggestOccasion === null && styles.chipTextSelected,
                  ]}
                >
                  Any
                </Text>
              </Pressable>
              {OCCASION_PREFERENCE_OPTIONS.map((occ) => {
                const active = suggestOccasion === occ.id;
                return (
                  <Pressable
                    key={occ.id}
                    accessibilityRole="button"
                    onPress={() => {
                      setSuggestOccasion(active ? null : occ.id);
                      setSuggestionIndex(0);
                    }}
                    style={[styles.chip, active && styles.chipSelected]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        active && styles.chipTextSelected,
                      ]}
                    >
                      {occ.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* Season Selector */}
            <Text style={[styles.filterLabel, styles.filterSpacer]}>SEASON</Text>
            <View style={styles.seasonRow}>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setSuggestSeason(null);
                  setSuggestionIndex(0);
                }}
                style={[
                  styles.seasonChip,
                  suggestSeason === null && styles.chipSelected,
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    suggestSeason === null && styles.chipTextSelected,
                  ]}
                >
                  Any
                </Text>
              </Pressable>
              {SEASON_PREFERENCE_OPTIONS.map((season) => {
                const active = suggestSeason === season.id;
                return (
                  <Pressable
                    key={season.id}
                    accessibilityRole="button"
                    onPress={() => {
                      setSuggestSeason(active ? null : season.id);
                      setSuggestionIndex(0);
                    }}
                    style={[styles.seasonChip, active && styles.chipSelected]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        active && styles.chipTextSelected,
                      ]}
                    >
                      {season.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Suggestion Preview */}
            {stylistResult && stylistResult.status !== 'ok' ? (
              <View style={styles.emptyPanelBox}>
                <Text style={styles.emptyPanelText}>
                  {stylistResult.emptyReason}
                </Text>
                {onOpenWardrobe ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={onOpenWardrobe}
                    style={styles.secondaryButton}
                  >
                    <Text style={styles.secondaryButtonText}>
                      Open My Wardrobe
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ) : activeSuggestion ? (
              <View style={styles.suggestionPreview}>
                <View style={styles.suggestionHeader}>
                  <Text style={styles.suggestionRank}>
                    OPTION {(suggestionIndex % suggestions.length) + 1} OF{' '}
                    {suggestions.length} · SCORE {activeSuggestion.overallScore}
                    /100
                  </Text>
                  {suggestions.length > 1 ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() =>
                        setSuggestionIndex(
                          (prev) => (prev + 1) % suggestions.length
                        )
                      }
                    >
                      <Text style={styles.nextOptionText}>Next Option →</Text>
                    </Pressable>
                  ) : null}
                </View>

                <View style={styles.garmentGrid}>
                  {activeSuggestion.garmentIds.map((gid) => {
                    const garment = wardrobeById.get(gid);
                    if (!garment) {
                      return null;
                    }
                    const uri = garment.thumbnailUri || garment.imageUri || null;
                    return (
                      <View key={gid} style={styles.garmentTile}>
                        <View style={styles.garmentImageBox}>
                          {uri ? (
                            <Image
                              source={{ uri }}
                              style={styles.garmentImage}
                              resizeMode="cover"
                            />
                          ) : (
                            <View style={styles.garmentFallback}>
                              <Text style={styles.garmentFallbackText}>
                                {getWardrobeCategoryLabel(garment.category)}
                              </Text>
                            </View>
                          )}
                        </View>
                        <Text style={styles.garmentCat} numberOfLines={1}>
                          {getWardrobeCategoryLabel(garment.category)}
                        </Text>
                        <Text style={styles.garmentName} numberOfLines={1}>
                          {getGarmentDisplayTitle(garment)}
                        </Text>
                      </View>
                    );
                  })}
                </View>

                {Array.isArray(activeSuggestion.explanations) &&
                activeSuggestion.explanations.length > 0 ? (
                  <View style={styles.explanationList}>
                    {activeSuggestion.explanations
                      .slice(0, 3)
                      .map((line, i) => (
                        <Text
                          key={`sug-exp-${i}`}
                          style={styles.explanationLine}
                        >
                          • {line}
                        </Text>
                      ))}
                  </View>
                ) : null}

                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{
                    disabled: isDayAtLimit || isSuggestionAlreadyPlannedToday,
                  }}
                  disabled={isDayAtLimit || isSuggestionAlreadyPlannedToday}
                  onPress={handleSaveAndAddSuggestion}
                  style={({ pressed }) => [
                    styles.primaryButton,
                    (isDayAtLimit || isSuggestionAlreadyPlannedToday) &&
                      styles.buttonDisabled,
                    pressed &&
                      !isDayAtLimit &&
                      !isSuggestionAlreadyPlannedToday &&
                      styles.primaryButtonPressed,
                  ]}
                >
                  <Text style={styles.primaryButtonText}>
                    {isDayAtLimit
                      ? `Daily Limit Reached (${MAX_ENTRIES_PER_DATE} Max)`
                      : isSuggestionAlreadyPlannedToday
                        ? 'Already Planned for This Day'
                        : existingMatchingOutfit
                          ? 'Add Matching Saved Look to Day'
                          : 'Save & Add to This Day'}
                  </Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        ) : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 38,
  },
  container: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 16,
  },
  headerTitleGroup: {
    flex: 1,
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 2.2,
    color: COLORS.espresso,
    marginBottom: 4,
  },
  title: {
    fontFamily: SERIF_FONT,
    fontSize: 30,
    lineHeight: 36,
    fontWeight: '400',
    color: COLORS.charcoal,
  },
  weekCountBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.surface,
  },
  weekCountText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  calendarCard: {
    padding: 14,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.surface,
    marginBottom: 16,
  },
  weekNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  navBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
  },
  navBtnText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  weekRangeCenter: {
    alignItems: 'center',
  },
  weekRangeText: {
    fontFamily: SERIF_FONT,
    fontSize: 14.5,
    color: COLORS.charcoal,
  },
  todayLink: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.burgundy,
    marginTop: 2,
    textDecorationLine: 'underline',
  },
  weekRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 4,
  },
  dayCell: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 9,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'transparent',
    backgroundColor: COLORS.ivory,
  },
  dayCellToday: {
    borderColor: COLORS.burgundy,
  },
  dayCellSelected: {
    backgroundColor: COLORS.burgundy,
    borderColor: COLORS.burgundy,
  },
  dayLabel: {
    fontSize: 10.5,
    fontWeight: '600',
    color: COLORS.espressoMuted,
    marginBottom: 4,
  },
  dayLabelSelected: {
    color: 'rgba(245, 240, 232, 0.85)',
  },
  dayNumber: {
    fontFamily: SERIF_FONT,
    fontSize: 15,
    color: COLORS.charcoal,
    marginBottom: 4,
  },
  dayNumberSelected: {
    color: COLORS.ivory,
  },
  dayIndicatorSlot: {
    height: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayDotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2.5,
  },
  dayDotPlanned: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: COLORS.burgundy,
  },
  dayDotPlannedSelected: {
    backgroundColor: COLORS.ivory,
  },
  dayCountMini: {
    fontSize: 9.5,
    fontWeight: '700',
    color: COLORS.burgundy,
  },
  dayCountMiniSelected: {
    color: COLORS.ivory,
  },
  feedbackBanner: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: COLORS.burgundyTint,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.burgundy,
    marginBottom: 14,
  },
  feedbackText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.burgundy,
  },
  selectedDayCard: {
    padding: 16,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.surface,
    marginBottom: 16,
  },
  selectedDayHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  sectionEyebrow: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.7,
    color: COLORS.espressoMuted,
    marginBottom: 3,
  },
  selectedDayTitle: {
    fontFamily: SERIF_FONT,
    fontSize: 22,
    color: COLORS.charcoal,
  },
  todayPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 10,
    backgroundColor: COLORS.burgundyTint,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.burgundy,
  },
  todayPillText: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 1.2,
    color: COLORS.burgundy,
  },
  lookStack: {
    gap: 14,
  },
  lookCard: {
    padding: 14,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.ivory,
  },
  lookCardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 10,
  },
  lookTitleGroup: {
    flex: 1,
  },
  lookEyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 2,
  },
  lookEyebrow: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 1.5,
    color: COLORS.burgundy,
  },
  editTitleLink: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.espressoMuted,
    textDecorationLine: 'underline',
  },
  titleEditBox: {
    marginTop: 6,
    gap: 8,
  },
  fromOutfitCaption: {
    fontSize: 11.5,
    color: COLORS.espressoMuted,
    marginTop: 2,
  },
  assignedOutfitName: {
    fontFamily: SERIF_FONT,
    fontSize: 17,
    color: COLORS.charcoal,
  },
  occasionPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
  },
  occasionPillText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  warningBox: {
    padding: 11,
    borderRadius: 8,
    backgroundColor: COLORS.warningTint,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.warning,
    marginBottom: 10,
  },
  warningTitle: {
    fontFamily: SERIF_FONT,
    fontSize: 14.5,
    color: COLORS.warning,
    marginBottom: 3,
  },
  warningText: {
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.warning,
  },
  garmentGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10,
  },
  garmentTile: {
    width: '31%',
    padding: 5,
    borderRadius: 7,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.surface,
  },
  garmentImageBox: {
    width: '100%',
    aspectRatio: 0.85,
    borderRadius: 4,
    overflow: 'hidden',
    backgroundColor: COLORS.imageBg,
    marginBottom: 4,
  },
  garmentImage: {
    width: '100%',
    height: '100%',
  },
  garmentFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 4,
  },
  garmentFallbackText: {
    fontSize: 10,
    color: COLORS.espressoMuted,
    textAlign: 'center',
  },
  garmentCat: {
    fontSize: 8.5,
    fontWeight: '600',
    color: COLORS.espressoMuted,
    textTransform: 'uppercase',
  },
  garmentName: {
    fontSize: 10.5,
    fontWeight: '600',
    color: COLORS.charcoal,
    marginTop: 1,
  },
  noteDisplayRow: {
    padding: 10,
    borderRadius: 6,
    backgroundColor: COLORS.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    marginBottom: 12,
  },
  noteLabel: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1.4,
    color: COLORS.espressoMuted,
    marginBottom: 2,
  },
  noteText: {
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.espresso,
  },
  noteEditBox: {
    marginBottom: 12,
    gap: 8,
  },
  noteInput: {
    borderWidth: 1,
    borderColor: COLORS.sand,
    borderRadius: 6,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 11,
    paddingVertical: 8,
    fontSize: 12.5,
    color: COLORS.charcoal,
  },
  noteEditActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
  smallGhostBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  smallGhostText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.espressoMuted,
  },
  smallPrimaryBtn: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 4,
    backgroundColor: COLORS.burgundy,
  },
  smallPrimaryText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.ivory,
  },
  dayActionRow: {
    flexDirection: 'row',
    gap: 8,
  },
  flexBtn: {
    flex: 1,
  },
  removeButton: {
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeButtonText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  addMoreActions: {
    gap: 8,
    paddingTop: 2,
  },
  limitNoticeBox: {
    padding: 12,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.ivory,
  },
  limitNoticeText: {
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.espressoMuted,
    textAlign: 'center',
  },
  stylistInlineTrigger: {
    alignSelf: 'center',
    paddingVertical: 6,
  },
  stylistInlineTriggerText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.burgundy,
    textDecorationLine: 'underline',
  },
  emptyDayBox: {
    paddingTop: 4,
  },
  emptyDayHeading: {
    fontFamily: SERIF_FONT,
    fontSize: 18,
    color: COLORS.charcoal,
    marginBottom: 6,
  },
  emptyDayBody: {
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.espresso,
    marginBottom: 16,
  },
  emptyDayActions: {
    gap: 10,
  },
  primaryButton: {
    height: 44,
    borderRadius: 4,
    backgroundColor: COLORS.burgundy,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  primaryButtonPressed: {
    backgroundColor: COLORS.burgundyPressed,
  },
  buttonDisabled: {
    opacity: 0.55,
  },
  primaryButtonText: {
    fontSize: 13.5,
    fontWeight: '600',
    letterSpacing: 0.4,
    color: COLORS.ivory,
  },
  secondaryButton: {
    height: 40,
    borderRadius: 4,
    borderWidth: 1.2,
    borderColor: COLORS.espresso,
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  secondaryButtonText: {
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.3,
    color: COLORS.espresso,
  },
  panelCard: {
    padding: 16,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.surface,
    marginBottom: 16,
  },
  panelHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 14,
  },
  panelHeaderTextGroup: {
    flex: 1,
  },
  panelSubNote: {
    fontSize: 12,
    color: COLORS.espresso,
    marginTop: 2,
  },
  engineBadgeText: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 1.6,
    color: COLORS.burgundy,
    marginBottom: 3,
  },
  panelTitle: {
    fontFamily: SERIF_FONT,
    fontSize: 19,
    color: COLORS.charcoal,
  },
  panelCloseText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.burgundy,
  },
  emptyPanelBox: {
    gap: 12,
    paddingTop: 4,
  },
  emptyPanelText: {
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.espresso,
  },
  savedOutfitList: {
    gap: 10,
  },
  pickerSearchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.sand,
    borderRadius: 6,
    backgroundColor: COLORS.ivory,
    paddingHorizontal: 11,
    marginBottom: 10,
  },
  pickerSearchInput: {
    flex: 1,
    paddingVertical: 8,
    fontSize: 13,
    color: COLORS.charcoal,
  },
  searchClearBtn: {
    paddingLeft: 8,
    paddingVertical: 4,
  },
  searchClearText: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.espressoMuted,
  },
  pickerFilterBlock: {
    marginTop: 8,
  },
  pickerFilterLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 1.4,
    color: COLORS.espressoMuted,
    marginBottom: 5,
  },
  compactChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.ivory,
  },
  compactChipText: {
    fontSize: 11.5,
    fontWeight: '500',
    color: COLORS.charcoal,
  },
  pickerMetaBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    marginBottom: 10,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.sand,
  },
  pickerCountText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: COLORS.espressoMuted,
  },
  clearFiltersLink: {
    fontSize: 11.5,
    fontWeight: '600',
    color: COLORS.burgundy,
    textDecorationLine: 'underline',
  },
  filteredEmptyBox: {
    paddingVertical: 14,
    gap: 10,
    alignItems: 'center',
  },
  filteredEmptyText: {
    fontSize: 12.5,
    lineHeight: 18,
    color: COLORS.espresso,
    textAlign: 'center',
  },
  savedOutfitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.ivory,
  },
  savedOutfitRowActive: {
    borderColor: COLORS.burgundy,
    backgroundColor: COLORS.burgundyTint,
  },
  savedOutfitRowDisabled: {
    opacity: 0.58,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.sandSoft,
  },
  miniThumbStrip: {
    flexDirection: 'row',
    gap: 4,
  },
  miniThumb: {
    width: 34,
    height: 42,
    borderRadius: 4,
    backgroundColor: COLORS.imageBg,
  },
  savedOutfitInfo: {
    flex: 1,
  },
  savedOutfitName: {
    fontFamily: SERIF_FONT,
    fontSize: 15,
    color: COLORS.charcoal,
  },
  savedOutfitMeta: {
    fontSize: 11.5,
    color: COLORS.espressoMuted,
    marginTop: 2,
  },
  assignPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.burgundy,
  },
  assignPillMuted: {
    color: COLORS.espressoMuted,
  },
  filterLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.6,
    color: COLORS.espresso,
    marginBottom: 8,
  },
  filterSpacer: {
    marginTop: 12,
  },
  horizontalChips: {
    gap: 8,
    paddingRight: 8,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.ivory,
  },
  chipSelected: {
    borderColor: COLORS.burgundy,
    backgroundColor: COLORS.burgundy,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.charcoal,
  },
  chipTextSelected: {
    color: COLORS.ivory,
    fontWeight: '600',
  },
  seasonRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 14,
  },
  seasonChip: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.ivory,
  },
  suggestionPreview: {
    marginTop: 6,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.sand,
  },
  suggestionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  suggestionRank: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.4,
    color: COLORS.espressoMuted,
  },
  nextOptionText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.burgundy,
  },
  explanationList: {
    marginBottom: 12,
  },
  explanationLine: {
    fontSize: 12.5,
    lineHeight: 18,
    color: COLORS.espresso,
    marginBottom: 3,
  },
  pressed: {
    opacity: 0.8,
  },
  pressedTint: {
    backgroundColor: COLORS.pressedTint,
  },
  dayWeatherSlot: {
    marginTop: 2,
    minHeight: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayWeatherText: {
    fontSize: 9.5,
    fontWeight: '600',
    color: COLORS.espresso,
    letterSpacing: -0.2,
  },
  dayWeatherTextSelected: {
    color: COLORS.ivory,
  },
  dayWeatherCard: {
    backgroundColor: COLORS.ivory,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.sand,
    paddingHorizontal: 13,
    paddingVertical: 11,
    marginBottom: 14,
  },
  dayWeatherCardHeader: {
    marginBottom: 6,
  },
  dayWeatherEyebrow: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.1,
    color: COLORS.burgundy,
    textTransform: 'uppercase',
  },
  weatherBlocksStack: {
    gap: 8,
  },
  weatherBlockDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: COLORS.sand,
    marginVertical: 4,
  },
  weatherStopBlock: {
    gap: 4,
  },
  weatherStopTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  weatherCityGroup: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  weatherRoleTag: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.espressoMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  weatherCityName: {
    flex: 1,
    fontFamily: SERIF_FONT,
    fontSize: 15,
    color: COLORS.charcoal,
  },
  weatherStatusPill: {
    backgroundColor: COLORS.burgundyTint,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  weatherStatusPillMuted: {
    backgroundColor: COLORS.warningTint,
  },
  weatherStatusPillText: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.burgundy,
  },
  weatherStatusPillTextMuted: {
    color: COLORS.warning,
  },
  weatherMetricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  weatherIconLarge: {
    fontSize: 14,
  },
  weatherTempRange: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.charcoal,
  },
  weatherConditionText: {
    fontSize: 12.5,
    color: COLORS.espresso,
  },
  weatherRainText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.burgundy,
  },
  weatherFallbackNote: {
    fontSize: 12,
    color: COLORS.espressoMuted,
    lineHeight: 17,
  },
  weatherAdvisoryJumpBanner: {
    backgroundColor: COLORS.burgundyTint,
    borderWidth: 1,
    borderColor: 'rgba(121, 47, 61, 0.24)',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 14,
  },
  weatherAdvisoryJumpText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.burgundy,
    lineHeight: 18,
  },
  weatherAdvisoryCard: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.sand,
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    gap: 10,
  },
  weatherAdvisoryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  weatherAdvisoryEyebrow: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1.2,
    color: COLORS.burgundy,
  },
  weatherAdvisoryTitle: {
    fontFamily: SERIF_FONT,
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.charcoal,
  },
  weatherAdvisoryBody: {
    fontSize: 13,
    color: COLORS.espresso,
    lineHeight: 19,
  },
  weatherAdvisoryReasonBox: {
    backgroundColor: COLORS.ivory,
    borderRadius: 10,
    padding: 10,
    gap: 4,
  },
  weatherAdvisoryAltBox: {
    backgroundColor: COLORS.ivory,
    borderWidth: 1,
    borderColor: 'rgba(213, 197, 178, 0.7)',
    borderRadius: 12,
    padding: 12,
    gap: 6,
  },
  weatherAdvisorySubhead: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
    color: COLORS.espressoMuted,
  },
  weatherAdvisoryReasonText: {
    fontSize: 12.5,
    color: COLORS.espresso,
    lineHeight: 18,
  },
  weatherAdvisoryAltName: {
    fontFamily: SERIF_FONT,
    fontSize: 14.5,
    fontWeight: '700',
    color: COLORS.charcoal,
  },
  weatherAdvisoryGarmentList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
  },
  weatherAdvisoryGarmentChip: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.sand,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    maxWidth: '100%',
  },
  weatherAdvisoryGarmentText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.charcoal,
  },
  weatherAdvisoryGuarantee: {
    fontSize: 11.5,
    color: COLORS.espressoMuted,
    fontStyle: 'italic',
  },
  weatherAdvisoryError: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.burgundy,
  },
  weatherAdvisoryActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 2,
  },
  weatherAdvisoryApplyBtn: {
    flex: 1,
    backgroundColor: COLORS.burgundy,
    borderRadius: 10,
    paddingVertical: 11,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weatherAdvisoryApplyText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.ivory,
  },
  weatherAdvisoryKeepBtn: {
    flex: 1,
    backgroundColor: COLORS.ivory,
    borderWidth: 1,
    borderColor: COLORS.sand,
    borderRadius: 10,
    paddingVertical: 11,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weatherAdvisoryKeepText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.espresso,
  },
});
