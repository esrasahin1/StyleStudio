import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import SuitcaseDestinationModal from '../components/SuitcaseDestinationModal';
import SuitcaseReplacePieceModal from '../components/SuitcaseReplacePieceModal';
import SuitcaseTravelLookModal from '../components/SuitcaseTravelLookModal';
import SuitcaseWardrobePickerModal from '../components/SuitcaseWardrobePickerModal';
import { getWardrobeCategoryLabel } from '../data/wardrobeTaxonomy';
import { calculateLuggageRecommendation } from '../utils/suitcaseLuggageHelper';
import {
  compareDateKeys,
  getDestinationDurationDays,
  getTripDateSpan,
  getTripPackingProgress,
  LUGGAGE_SIZE_LABELS,
  LUGGAGE_SIZES,
  parseDateKeyToDayNumber,
  resolveTravelLookGarments,
  resolveTripPackingItems,
  TRAVEL_LOOK_GARMENT_STATUSES,
  TRIP_TYPE_LABELS,
  TRIP_TYPES,
  validateTripChronology,
} from '../utils/suitcaseModel';
import {
  generateTripPackingSuggestions,
  PACKING_ASSISTANT_LABEL,
} from '../utils/suitcasePackingEngine';
import {
  generateDestinationTravelLookSuggestions,
  TRAVEL_LOOK_STYLIST_LABEL,
} from '../utils/suitcaseTravelLookHelper';
import {
  detectMaterialWeatherChanges,
  WEATHER_ALERT_TYPES,
  WEATHER_APPROVAL_ACTIONS,
} from '../utils/suitcaseWeatherApproval';
import {
  fetchDestinationWeather,
  refreshTripWeather,
} from '../utils/suitcaseWeatherService';

const COLORS = {
  ivory: '#F5F0E8',
  sand: '#D5C5B2',
  sandSoft: 'rgba(213, 197, 178, 0.28)',
  surface: '#EFE8DC',
  imageBg: '#E8DFD1',
  espresso: '#604638',
  espressoMuted: 'rgba(96, 70, 56, 0.64)',
  burgundy: '#792F3D',
  burgundyPressed: '#632531',
  burgundyTint: 'rgba(121, 47, 61, 0.10)',
  charcoal: '#252525',
  white: '#FFFFFF',
  warning: '#7A542E',
  warningTint: 'rgba(122, 84, 46, 0.12)',
  error: '#8E2A32',
  errorTint: 'rgba(142, 42, 50, 0.10)',
  overlay: 'rgba(37, 37, 37, 0.45)',
};

const SERIF_FONT = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia, serif',
});

const LUGGAGE_OPTION_DESCRIPTIONS = {
  cabin: 'Short trips and light packing.',
  medium: 'More outfit variety and everyday essentials.',
  large: 'Longer trips, multiple destinations, and extra packing space.',
};

function formatShortCity(name) {
  if (typeof name !== 'string' || !name.trim()) {
    return 'Destination';
  }
  return name.split(',')[0].trim();
}

function getWeatherStatusBadge(status) {
  switch (status) {
    case 'forecast':
      return { label: 'Live Forecast', isWarning: false };
    case 'partial_forecast':
      return { label: 'Partial Forecast', isWarning: true };
    case 'seasonal_fallback':
      return { label: 'Seasonal Estimate', isWarning: true };
    case 'unavailable':
      return { label: 'Weather Unavailable', isWarning: true };
    default:
      return { label: 'Not Loaded', isWarning: false };
  }
}

function formatWeatherSummary(snapshot) {
  if (!snapshot) {
    return 'Tap Refresh to load weather for these dates.';
  }
  if (snapshot.status === 'unavailable') {
    return snapshot.note || 'Weather could not be loaded.';
  }
  if (snapshot.status === 'seasonal_fallback') {
    return (
      snapshot.note ||
      'Outside the 16-day forecast window — using seasonal estimate.'
    );
  }
  const hasMin = typeof snapshot.tempMinC === 'number';
  const hasMax = typeof snapshot.tempMaxC === 'number';
  const tempText =
    hasMin && hasMax
      ? `${Math.round(snapshot.tempMinC)}–${Math.round(snapshot.tempMaxC)}°C`
      : hasMax
        ? `${Math.round(snapshot.tempMaxC)}°C`
        : hasMin
          ? `${Math.round(snapshot.tempMinC)}°C`
          : '';
  const parts = [snapshot.conditionLabel, tempText].filter(Boolean);
  if (typeof snapshot.precipitationProbMax === 'number') {
    parts.push(`Up to ${snapshot.precipitationProbMax}% rain`);
  }
  return `Trip Overview\n${parts.join(' · ')}`;
}

/**
 * Luxury Editorial Multi-Destination Suitcase / Packing List screen.
 *
 * Prop & Callback Contract (connected to persistence in Phase 3C MainTabShell):
 * - suitcaseState: { schemaVersion: 1, trips: Trip[], updatedAt: string } | null
 * - wardrobeItems: WardrobeItem[]
 * - userStyleProfile: UserStyleProfile | null
 * - onCreateTrip(payload) => { trip, validation } | void
 * - onUpdateTrip(tripId, patch) => { trip, validation } | void
 * - onDeleteTrip(tripId) => void
 * - onAddDestination(tripId, destinationInput) => { destination, validation } | void
 * - onUpdateDestination(tripId, destinationId, patch) => { destination, validation } | void
 * - onRemoveDestination(tripId, destinationId) => void
 * - onReorderDestinations(tripId, fromIndex, toIndex) => { validation } | void
 * - onApplyWeatherSnapshots(tripId, nextDestinations) => void (weather-only update)
 * - onAddWardrobeItems(tripId, garments, options) => void
 * - onAddCustomItem(tripId, { label, category }) => void
 * - onTogglePackingItemPacked(tripId, entryId) => void
 * - onRemovePackingItem(tripId, entryId) => void
 * - onReplacePackingItem(tripId, entryIdToRemove, replacementGarment, options) => void
 * - onMergeSuggestedPackingItems(tripId, suggestions) => { summary } | void
 * - onSetTripLuggageSize(tripId, sizeOrNull) => void
 * - onOpenWardrobe() => void
 */
export default function SuitcaseScreen({
  suitcaseState = null,
  wardrobeItems = [],
  userStyleProfile = null,
  personalColorProfile = null,
  onCreateTrip,
  onUpdateTrip,
  onDeleteTrip,
  onAddDestination,
  onUpdateDestination,
  onRemoveDestination,
  onReorderDestinations,
  onApplyWeatherSnapshots,
  onAddWardrobeItems,
  onAddCustomItem,
  onTogglePackingItemPacked,
  onRemovePackingItem,
  onReplacePackingItem,
  onMergeSuggestedPackingItems,
  onSetTripLuggageSize,
  onCreateTravelLook,
  onUpdateTravelLook,
  onDeleteTravelLook,
  onOpenWardrobe,
}) {
  const trips = useMemo(
    () => (Array.isArray(suitcaseState?.trips) ? suitcaseState.trips : []),
    [suitcaseState]
  );

  const [selectedTripId, setSelectedTripId] = useState(null);

  // Create Trip modal state
  const [createTripVisible, setCreateTripVisible] = useState(false);
  const [newTripTitle, setNewTripTitle] = useState('');
  const [newTripType, setNewTripType] = useState('leisure');
  const [newTripNotes, setNewTripNotes] = useState('');

  // Trip detail editable metadata state
  const [editingMeta, setEditingMeta] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [tripTypeDraft, setTripTypeDraft] = useState('leisure');
  const [notesDraft, setNotesDraft] = useState('');

  // Destination modal state
  const [destModalVisible, setDestModalVisible] = useState(false);
  const [destModalMode, setDestModalMode] = useState('add');
  const [editingDestination, setEditingDestination] = useState(null);

  // Wardrobe picker modal state
  const [wardrobeModalVisible, setWardrobeModalVisible] = useState(false);

  // Travel Look modal state ('create' | 'edit' | 'review_suggestion')
  const [lookModalVisible, setLookModalVisible] = useState(false);
  const [lookModalMode, setLookModalMode] = useState('create');
  const [lookModalDestId, setLookModalDestId] = useState(null);
  const [editingTravelLook, setEditingTravelLook] = useState(null);
  const [suggestedTravelLooks, setSuggestedTravelLooks] = useState([]);

  // Replace Piece modal target state ({ lookId, targetGarmentId, targetStatus } | null)
  const [replacePieceTarget, setReplacePieceTarget] = useState(null);

  // Full-screen Travel Lookbook garment image preview ({ uri, title, aspectRatio } | null)
  const [previewGarmentImage, setPreviewGarmentImage] = useState(null);
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();

  const fullPreviewDimensions = useMemo(() => {
    const maxW = Math.max(200, screenWidth - 40);
    const maxH = Math.max(240, screenHeight * 0.72);
    const ratio =
      typeof previewGarmentImage?.aspectRatio === 'number' &&
      Number.isFinite(previewGarmentImage.aspectRatio) &&
      previewGarmentImage.aspectRatio > 0.2 &&
      previewGarmentImage.aspectRatio < 5
        ? previewGarmentImage.aspectRatio
        : 0.78;

    let fittedW = maxW;
    let fittedH = fittedW / ratio;
    if (fittedH > maxH) {
      fittedH = maxH;
      fittedW = fittedH * ratio;
    }
    return { width: Math.round(fittedW), height: Math.round(fittedH) };
  }, [previewGarmentImage?.aspectRatio, screenWidth, screenHeight]);

  // Custom essential input
  const [customEssentialInput, setCustomEssentialInput] = useState('');

  // Destination filter chip ('all' | destinationId)
  const [selectedDestFilter, setSelectedDestFilter] = useState('all');

  // Weather loading & approval alerts state (ephemeral UI state; never mutates packing list)
  const [isRefreshingAllWeather, setIsRefreshingAllWeather] = useState(false);
  const [refreshingDestId, setRefreshingDestId] = useState(null);
  const [weatherAlerts, setWeatherAlerts] = useState([]);
  const [replacingAlertKey, setReplacingAlertKey] = useState(null);

  // Inline feedback / notices
  const [statusBanner, setStatusBanner] = useState('');
  const [errorBanner, setErrorBanner] = useState('');

  const activeTrip = useMemo(
    () => trips.find((t) => t.id === selectedTripId) || null,
    [trips, selectedTripId]
  );

  // Reset detail-scoped ephemeral UI state when switching trips
  useEffect(() => {
    setEditingMeta(false);
    setSelectedDestFilter('all');
    setWeatherAlerts([]);
    setReplacingAlertKey(null);
    setStatusBanner('');
    setErrorBanner('');
    setCustomEssentialInput('');
    setReplacePieceTarget(null);
    setPreviewGarmentImage(null);
  }, [selectedTripId]);

  const tripSpan = useMemo(
    () => (activeTrip ? getTripDateSpan(activeTrip) : null),
    [activeTrip]
  );

  const packingProgress = useMemo(
    () => (activeTrip ? getTripPackingProgress(activeTrip) : null),
    [activeTrip]
  );

  const luggageRec = useMemo(
    () =>
      activeTrip
        ? calculateLuggageRecommendation(activeTrip, wardrobeItems)
        : null,
    [activeTrip, wardrobeItems]
  );

  const resolvedPackingItems = useMemo(
    () =>
      activeTrip ? resolveTripPackingItems(activeTrip, wardrobeItems) : [],
    [activeTrip, wardrobeItems]
  );

  const filteredPackingItems = useMemo(() => {
    if (selectedDestFilter === 'all') {
      return resolvedPackingItems;
    }
    return resolvedPackingItems.filter(
      (item) =>
        Array.isArray(item.recommendedForDestinationIds) &&
        item.recommendedForDestinationIds.includes(selectedDestFilter)
    );
  }, [resolvedPackingItems, selectedDestFilter]);

  const existingGarmentIds = useMemo(
    () =>
      (activeTrip?.items || [])
        .filter((i) => i.source === 'wardrobe' && i.garmentId)
        .map((i) => i.garmentId),
    [activeTrip]
  );

  const destinationNameById = useMemo(() => {
    const map = {};
    for (const d of activeTrip?.destinations || []) {
      map[d.destinationId] = formatShortCity(d.destinationName);
    }
    return map;
  }, [activeTrip]);

  // -------------------------------------------------------------------------
  // Trip Overview Handlers
  // -------------------------------------------------------------------------

  const handleOpenCreateTrip = () => {
    setNewTripTitle('');
    setNewTripType('leisure');
    setNewTripNotes('');
    setCreateTripVisible(true);
  };

  const handleConfirmCreateTrip = () => {
    const payload = {
      title: newTripTitle.trim() || 'New Trip',
      tripType: newTripType,
      notes: newTripNotes.trim(),
      destinations: [],
    };
    setCreateTripVisible(false);
    if (typeof onCreateTrip === 'function') {
      const result = onCreateTrip(payload);
      if (result?.trip?.id) {
        setSelectedTripId(result.trip.id);
      }
    }
  };

  const handleRequestDeleteTrip = (trip) => {
    Alert.alert(
      'Delete Trip',
      `Are you sure you want to delete "${trip.title}"? This removes the trip and its packing checklist.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            if (selectedTripId === trip.id) {
              setSelectedTripId(null);
            }
            if (typeof onDeleteTrip === 'function') {
              onDeleteTrip(trip.id);
            }
          },
        },
      ]
    );
  };

  // -------------------------------------------------------------------------
  // Trip Detail Metadata Handlers
  // -------------------------------------------------------------------------

  const handleStartEditMeta = () => {
    if (!activeTrip) return;
    setTitleDraft(activeTrip.title || '');
    setTripTypeDraft(activeTrip.tripType || 'leisure');
    setNotesDraft(activeTrip.notes || '');
    setEditingMeta(true);
  };

  const handleSaveMeta = () => {
    if (!activeTrip) return;
    if (typeof onUpdateTrip === 'function') {
      onUpdateTrip(activeTrip.id, {
        title: titleDraft.trim(),
        tripType: tripTypeDraft,
        notes: notesDraft.trim(),
      });
    }
    setEditingMeta(false);
    setStatusBanner('Trip details updated.');
  };

  // -------------------------------------------------------------------------
  // Destination Handlers
  // -------------------------------------------------------------------------

  const handleOpenAddDestination = () => {
    setDestModalMode('add');
    setEditingDestination(null);
    setDestModalVisible(true);
  };

  const handleOpenEditDestination = (dest) => {
    setDestModalMode('edit');
    setEditingDestination(dest);
    setDestModalVisible(true);
  };

  const validateDestinationCandidate = (candidate) => {
    if (!activeTrip) return { valid: true, errors: [] };
    const existing = activeTrip.destinations || [];
    const nextList =
      destModalMode === 'edit' && editingDestination
        ? existing.map((d) =>
            d.destinationId === editingDestination.destinationId ? candidate : d
          )
        : [...existing, candidate];
    return validateTripChronology(nextList);
  };

  const handleSaveDestination = (candidate) => {
    if (!activeTrip) return;
    setErrorBanner('');
    if (destModalMode === 'edit' && editingDestination) {
      if (typeof onUpdateDestination === 'function') {
        const res = onUpdateDestination(
          activeTrip.id,
          editingDestination.destinationId,
          candidate
        );
        if (res?.validation && !res.validation.valid) {
          setErrorBanner(res.validation.errors.join(' '));
          return;
        }
      }
      setStatusBanner('Destination updated.');
    } else {
      if (typeof onAddDestination === 'function') {
        const res = onAddDestination(activeTrip.id, candidate);
        if (res?.validation && !res.validation.valid) {
          setErrorBanner(res.validation.errors.join(' '));
          return;
        }
      }
      setStatusBanner('Destination added to itinerary.');
    }
    setDestModalVisible(false);
  };

  const handleReorderStop = (fromIndex, toIndex) => {
    if (!activeTrip || typeof onReorderDestinations !== 'function') return;
    setErrorBanner('');
    const res = onReorderDestinations(activeTrip.id, fromIndex, toIndex);
    if (res?.validation && !res.validation.valid) {
      setErrorBanner(
        res.validation.errors[0] ||
          'Cannot reorder stops because dates would conflict.'
      );
    }
  };

  const handleRemoveStop = (dest) => {
    if (!activeTrip) return;
    const destLookCount = (activeTrip.travelLooks || []).filter(
      (l) => l.destinationId === dest.destinationId
    ).length;
    const lookWarning =
      destLookCount > 0
        ? ` ${destLookCount} Travel ${destLookCount === 1 ? 'Look' : 'Looks'} belonging to this destination will also be deleted.`
        : ' Any Travel Looks belonging to this destination will also be deleted.';

    Alert.alert(
      'Remove Destination',
      `Remove ${dest.destinationName}?${lookWarning} Your shared packing-list items will be preserved.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => {
            if (selectedDestFilter === dest.destinationId) {
              setSelectedDestFilter('all');
            }
            setWeatherAlerts((prev) =>
              prev.filter((a) => a.destinationId !== dest.destinationId)
            );
            if (typeof onRemoveDestination === 'function') {
              onRemoveDestination(activeTrip.id, dest.destinationId);
            }
          },
        },
      ]
    );
  };

  // -------------------------------------------------------------------------
  // Travel Looks Handlers
  // -------------------------------------------------------------------------

  const handleOpenCreateLook = (destId) => {
    setLookModalMode('create');
    setLookModalDestId(destId);
    setEditingTravelLook(null);
    setSuggestedTravelLooks([]);
    setLookModalVisible(true);
  };

  const handleOpenEditLook = (look) => {
    setLookModalMode('edit');
    setLookModalDestId(look.destinationId);
    setEditingTravelLook(look);
    setSuggestedTravelLooks([]);
    setLookModalVisible(true);
  };

  const handleSuggestLookForDestination = (dest) => {
    if (!activeTrip) return;
    setErrorBanner('');
    const result = generateDestinationTravelLookSuggestions({
      trip: activeTrip,
      destinationId: dest.destinationId,
      wardrobeItems,
      userStyleProfile,
      personalColorProfile,
      maxSuggestions: 3,
    });

    if (result.status !== 'ok' || result.suggestions.length === 0) {
      setStatusBanner(
        result.emptyReason ||
          'Pack at least a top and bottom, or a dress, to suggest a look.'
      );
      return;
    }

    setLookModalMode('review_suggestion');
    setLookModalDestId(dest.destinationId);
    setEditingTravelLook(null);
    setSuggestedTravelLooks(result.suggestions);
    setLookModalVisible(true);
  };

  const handleSaveTravelLook = (payload) => {
    if (!activeTrip) return;
    setErrorBanner('');
    if (lookModalMode === 'edit' && payload.lookId) {
      if (typeof onUpdateTravelLook === 'function') {
        const res = onUpdateTravelLook(activeTrip.id, payload.lookId, {
          name: payload.name,
          destinationId: payload.destinationId,
          assignedDate: payload.assignedDate,
          timeOfDay: payload.timeOfDay,
          garmentIds: payload.garmentIds,
          occasion: payload.occasion,
          note: payload.note,
          source: payload.source,
        });
        if (res?.validation && !res.validation.valid) {
          setErrorBanner(res.validation.errors.join(' '));
          return;
        }
        if (res?.scheduleSync && !res.scheduleSync.ok && res.scheduleSync.message) {
          setStatusBanner(res.scheduleSync.message);
          setLookModalVisible(false);
          return;
        }
      }
      setStatusBanner('Travel Look updated.');
    } else {
      if (typeof onCreateTravelLook === 'function') {
        const res = onCreateTravelLook(activeTrip.id, {
          destinationId: payload.destinationId,
          assignedDate: payload.assignedDate,
          timeOfDay: payload.timeOfDay,
          name: payload.name,
          garmentIds: payload.garmentIds,
          occasion: payload.occasion,
          note: payload.note,
          source: payload.source,
        });
        if (res?.validation && !res.validation.valid) {
          setErrorBanner(res.validation.errors.join(' '));
          return;
        }
        if (res?.scheduleSync && !res.scheduleSync.ok && res.scheduleSync.message) {
          setStatusBanner(res.scheduleSync.message);
          setLookModalVisible(false);
          return;
        }
        if (res?.scheduleSync?.status === 'added' && payload.assignedDate) {
          setStatusBanner(
            `Saved Travel Look and added it to Weekly Schedule (${payload.assignedDate}).`
          );
          setLookModalVisible(false);
          return;
        }
      }
      setStatusBanner('Saved Travel Look.');
    }
    setLookModalVisible(false);
  };

  const handleRequestDeleteTravelLook = (look) => {
    if (!activeTrip) return;
    Alert.alert(
      'Delete Travel Look',
      `Delete "${look.name}"? Your garments will remain in the shared packing list.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            if (typeof onDeleteTravelLook === 'function') {
              onDeleteTravelLook(activeTrip.id, look.lookId);
            }
            setStatusBanner(`Deleted "${look.name}".`);
          },
        },
      ]
    );
  };

  const handleReAddMissingGarmentToSuitcase = (garment, destId) => {
    if (!activeTrip || !garment) return;
    if (typeof onAddWardrobeItems === 'function') {
      onAddWardrobeItems(activeTrip.id, [garment], {
        addedBy: 'manual',
        recommendedForDestinationIds: destId ? [destId] : [],
      });
    }
    setStatusBanner('Re-added garment to your shared packing list.');
  };

  const handleOpenReplacePiece = (lookId, gItem) => {
    if (!lookId || !gItem?.garmentId) return;
    setErrorBanner('');
    setReplacePieceTarget({
      lookId,
      targetGarmentId: gItem.garmentId,
      targetStatus: gItem.status,
    });
  };

  const handleConfirmReplacePiece = (lookId, nextGarmentIds) => {
    if (!activeTrip || !lookId || !Array.isArray(nextGarmentIds)) {
      setReplacePieceTarget(null);
      return;
    }
    setErrorBanner('');
    if (typeof onUpdateTravelLook === 'function') {
      const res = onUpdateTravelLook(activeTrip.id, lookId, {
        garmentIds: nextGarmentIds,
      });
      if (res?.validation && !res.validation.valid) {
        setErrorBanner(res.validation.errors.join(' '));
        return;
      }
    }
    setReplacePieceTarget(null);
    setStatusBanner('Replaced garment in Travel Look.');
  };

  const activeReplaceLook = useMemo(() => {
    if (!activeTrip || !replacePieceTarget?.lookId) {
      return null;
    }
    return (
      (activeTrip.travelLooks || []).find(
        (l) => l.lookId === replacePieceTarget.lookId
      ) || null
    );
  }, [activeTrip, replacePieceTarget]);

  // -------------------------------------------------------------------------
  // Weather Refresh & Approval Handlers (NEVER mutates packing items!)
  // -------------------------------------------------------------------------

  const handleRefreshAllWeather = async () => {
    if (!activeTrip || isRefreshingAllWeather) return;
    setIsRefreshingAllWeather(true);
    setErrorBanner('');
    setStatusBanner('');

    const previousDestinations = activeTrip.destinations || [];
    try {
      const refreshed = await refreshTripWeather(activeTrip);
      const nextDestinations = refreshed.trip.destinations;

      if (typeof onApplyWeatherSnapshots === 'function') {
        onApplyWeatherSnapshots(activeTrip.id, nextDestinations);
      }

      const detectedAlerts = detectMaterialWeatherChanges(
        previousDestinations,
        nextDestinations,
        activeTrip.items || [],
        wardrobeItems
      );
      if (detectedAlerts.length > 0) {
        setWeatherAlerts(detectedAlerts);
      }

      const { refreshedCount, failedCount, preservedCount } = refreshed.summary;
      if (failedCount > 0 && refreshedCount > 0) {
        setStatusBanner(
          `Updated weather for ${refreshedCount} ${refreshedCount === 1 ? 'stop' : 'stops'}. ${failedCount} failed${preservedCount > 0 ? ' (previous forecast kept)' : ''}.`
        );
      } else if (failedCount > 0) {
        setErrorBanner(
          `Could not refresh weather right now.${preservedCount > 0 ? ' Previous cached weather was preserved.' : ''}`
        );
      } else if (refreshedCount > 0) {
        setStatusBanner('Weather updated for all destinations.');
      }
    } finally {
      setIsRefreshingAllWeather(false);
    }
  };

  const handleRefreshSingleDestinationWeather = async (dest) => {
    if (!activeTrip || refreshingDestId) return;
    setRefreshingDestId(dest.destinationId);
    setErrorBanner('');
    setStatusBanner('');

    const previousDestinations = activeTrip.destinations || [];
    try {
      const outcome = await fetchDestinationWeather(dest);
      if (outcome.ok && outcome.snapshot) {
        const nextDestinations = previousDestinations.map((d) =>
          d.destinationId === dest.destinationId
            ? { ...d, weatherSnapshot: outcome.snapshot }
            : d
        );
        if (typeof onApplyWeatherSnapshots === 'function') {
          onApplyWeatherSnapshots(activeTrip.id, nextDestinations);
        }

        const detected = detectMaterialWeatherChanges(
          [dest],
          [{ ...dest, weatherSnapshot: outcome.snapshot }],
          activeTrip.items || [],
          wardrobeItems
        );
        if (detected.length > 0) {
          setWeatherAlerts((prev) => [
            ...prev.filter((a) => a.destinationId !== dest.destinationId),
            ...detected,
          ]);
        }
        setStatusBanner(`Weather updated for ${formatShortCity(dest.destinationName)}.`);
      } else {
        setErrorBanner(
          outcome.error ||
            `Unable to refresh weather for ${formatShortCity(dest.destinationName)}.`
        );
      }
    } finally {
      setRefreshingDestId(null);
    }
  };

  const dismissWeatherAlert = (destinationId) => {
    setWeatherAlerts((prev) =>
      prev.filter((a) => a.destinationId !== destinationId)
    );
    if (replacingAlertKey === destinationId) {
      setReplacingAlertKey(null);
    }
  };

  const handleApproveAddWeatherItem = (alertItem) => {
    if (!activeTrip || !alertItem.recommendedGarmentId) return;
    const garment = wardrobeItems.find(
      (g) => g.id === alertItem.recommendedGarmentId
    );
    if (!garment) return;
    if (typeof onAddWardrobeItems === 'function') {
      onAddWardrobeItems(activeTrip.id, [garment], {
        addedBy: 'manual',
        recommendedForDestinationIds: [alertItem.destinationId],
        reason: alertItem.recommendationReason,
      });
    }
    dismissWeatherAlert(alertItem.destinationId);
    setStatusBanner(`Added ${alertItem.recommendedGarmentName} to your suitcase.`);
  };

  const handleConfirmReplaceWeatherItem = (alertItem, targetEntryId) => {
    if (!activeTrip || !alertItem.recommendedGarmentId) return;
    const garment = wardrobeItems.find(
      (g) => g.id === alertItem.recommendedGarmentId
    );
    if (!garment) return;
    if (typeof onReplacePackingItem === 'function') {
      onReplacePackingItem(activeTrip.id, targetEntryId, garment, {
        addedBy: 'manual',
        recommendedForDestinationIds: [alertItem.destinationId],
        reason: alertItem.recommendationReason,
      });
    } else {
      // Safe fallback if only remove + add callbacks were wired
      if (typeof onRemovePackingItem === 'function') {
        onRemovePackingItem(activeTrip.id, targetEntryId);
      }
      if (typeof onAddWardrobeItems === 'function') {
        onAddWardrobeItems(activeTrip.id, [garment], {
          addedBy: 'manual',
          recommendedForDestinationIds: [alertItem.destinationId],
          reason: alertItem.recommendationReason,
        });
      }
    }
    dismissWeatherAlert(alertItem.destinationId);
    setStatusBanner(`Replaced item with ${alertItem.recommendedGarmentName}.`);
  };

  // -------------------------------------------------------------------------
  // Packing List Handlers
  // -------------------------------------------------------------------------

  const handleGenerateSuggestions = () => {
    if (!activeTrip) return;
    setErrorBanner('');
    const result = generateTripPackingSuggestions(activeTrip, wardrobeItems, {
      userStyleProfile,
    });

    if (result.suggestions.length === 0) {
      setStatusBanner(
        result.notes[0] ||
          'Add destinations and wardrobe items to generate packing suggestions.'
      );
      return;
    }

    if (typeof onMergeSuggestedPackingItems === 'function') {
      const merged = onMergeSuggestedPackingItems(
        activeTrip.id,
        result.suggestions
      );
      const added = merged?.summary?.addedCount ?? result.suggestions.length;
      setStatusBanner(
        `Updated packing suggestions (${added} ${added === 1 ? 'item' : 'items'} added; packed & manual items preserved).`
      );
    } else {
      setStatusBanner(
        `Generated ${result.suggestions.length} suggestions from ${PACKING_ASSISTANT_LABEL}.`
      );
    }
  };

  const handleAddCustomEssential = () => {
    if (!activeTrip) return;
    const clean = customEssentialInput.trim();
    if (!clean) return;
    if (typeof onAddCustomItem === 'function') {
      onAddCustomItem(activeTrip.id, { label: clean, category: 'essentials' });
    }
    setCustomEssentialInput('');
  };

  const handleAddWardrobeSelection = (selectedGarments) => {
    setWardrobeModalVisible(false);
    if (!activeTrip || !Array.isArray(selectedGarments) || selectedGarments.length === 0) {
      return;
    }
    if (typeof onAddWardrobeItems === 'function') {
      onAddWardrobeItems(activeTrip.id, selectedGarments, { addedBy: 'manual' });
    }
    setStatusBanner(
      `Added ${selectedGarments.length} ${selectedGarments.length === 1 ? 'item' : 'items'} from My Wardrobe.`
    );
  };

  // =========================================================================
  // VIEW 1: TRIPS OVERVIEW
  // =========================================================================

  if (!activeTrip) {
    return (
      <View style={styles.root}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.heroHeader}>
            <View style={styles.heroTextCol}>
              <Text style={styles.eyebrow}>TRAVEL PACKING</Text>
              <Text style={styles.screenTitle}>My Suitcase</Text>
              <Text style={styles.screenSubtitle}>
                Plan multi-destination trips with weather-aware packing from your
                real wardrobe.
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={handleOpenCreateTrip}
              style={({ pressed }) => [
                styles.primaryPillBtn,
                pressed && styles.primaryBtnPressed,
              ]}
            >
              <Text style={styles.primaryPillBtnText}>+ New Trip</Text>
            </Pressable>
          </View>

          {trips.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>No Trips Planned Yet</Text>
              <Text style={styles.emptyBody}>
                Create a trip with one or more destinations, check live forecast
                weather, and build a shared packing checklist from My Wardrobe.
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={handleOpenCreateTrip}
                style={({ pressed }) => [
                  styles.primaryBtn,
                  pressed && styles.primaryBtnPressed,
                ]}
              >
                <Text style={styles.primaryBtnText}>Create Your First Trip</Text>
              </Pressable>
            </View>
          ) : (
            trips.map((trip) => {
              const span = getTripDateSpan(trip);
              const progress = getTripPackingProgress(trip);
              const luggage = calculateLuggageRecommendation(trip, wardrobeItems);
              const destChain =
                trip.destinations.length > 0
                  ? trip.destinations
                      .map((d) => formatShortCity(d.destinationName))
                      .join(' → ')
                  : 'No destinations added yet';

              return (
                <Pressable
                  key={trip.id}
                  accessibilityRole="button"
                  onPress={() => setSelectedTripId(trip.id)}
                  style={({ pressed }) => [
                    styles.tripCard,
                    pressed && styles.cardPressed,
                  ]}
                >
                  <View style={styles.tripCardTop}>
                    <View style={styles.tripCardTitleWrap}>
                      <Text style={styles.tripCardTitle} numberOfLines={1}>
                        {trip.title}
                      </Text>
                      <Text style={styles.tripCardType}>
                        {TRIP_TYPE_LABELS[trip.tripType] || 'Leisure'}
                      </Text>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Delete ${trip.title}`}
                      onPress={() => handleRequestDeleteTrip(trip)}
                      style={styles.iconActionBtn}
                    >
                      <Text style={styles.deleteText}>Delete</Text>
                    </Pressable>
                  </View>

                  <Text style={styles.destChainText} numberOfLines={2}>
                    {destChain}
                  </Text>

                  <View style={styles.tripMetaRow}>
                    <Text style={styles.tripMetaText}>
                      {span.startDate && span.endDate
                        ? `${span.startDate} – ${span.endDate} · ${span.totalDays}d${span.gapDays > 0 ? ` (${span.gapDays}d transit/gap)` : ''}`
                        : 'Dates not set'}
                    </Text>
                  </View>

                  <View style={styles.tripFooterRow}>
                    <View style={styles.luggageBadge}>
                      <Text style={styles.luggageBadgeText}>
                        {luggage.effectiveLabel}
                      </Text>
                    </View>
                    <Text style={styles.progressSummaryText}>
                      {progress.packedCount}/{progress.totalCount} packed
                    </Text>
                  </View>
                </Pressable>
              );
            })
          )}
        </ScrollView>

        {/* Create Trip Modal */}
        <Modal
          visible={createTripVisible}
          transparent
          animationType="slide"
          onRequestClose={() => setCreateTripVisible(false)}
        >
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={styles.modalOverlay}
          >
            <View style={styles.modalSheet}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Create Trip</Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setCreateTripVisible(false)}
                  style={styles.iconActionBtn}
                >
                  <Text style={styles.cancelText}>Cancel</Text>
                </Pressable>
              </View>

              <Text style={styles.fieldLabel}>Trip Title</Text>
              <TextInput
                value={newTripTitle}
                onChangeText={setNewTripTitle}
                placeholder="e.g. Winter Europe Loop"
                placeholderTextColor={COLORS.espressoMuted}
                style={styles.textInput}
              />

              <Text style={styles.fieldLabel}>Trip Type</Text>
              <View style={styles.chipWrap}>
                {TRIP_TYPES.map((typeKey) => {
                  const active = newTripType === typeKey;
                  return (
                    <Pressable
                      key={typeKey}
                      accessibilityRole="button"
                      onPress={() => setNewTripType(typeKey)}
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          active && styles.chipTextActive,
                        ]}
                      >
                        {TRIP_TYPE_LABELS[typeKey]}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={styles.fieldLabel}>Notes (Optional)</Text>
              <TextInput
                value={newTripNotes}
                onChangeText={setNewTripNotes}
                placeholder="Carry-on only, evening dinner, walking…"
                placeholderTextColor={COLORS.espressoMuted}
                style={[styles.textInput, styles.notesInput]}
                multiline
              />

              <Pressable
                accessibilityRole="button"
                onPress={handleConfirmCreateTrip}
                style={({ pressed }) => [
                  styles.primaryBtn,
                  pressed && styles.primaryBtnPressed,
                ]}
              >
                <Text style={styles.primaryBtnText}>Create Trip</Text>
              </Pressable>
            </View>
          </KeyboardAvoidingView>
        </Modal>
      </View>
    );
  }

  // =========================================================================
  // VIEW 2: TRIP DETAIL
  // =========================================================================

  const lastDestination =
    activeTrip.destinations.length > 0
      ? activeTrip.destinations[activeTrip.destinations.length - 1]
      : null;

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.root}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Top Back Navigation */}
        <View style={styles.detailNavRow}>
          <Pressable
            accessibilityRole="button"
            onPress={() => setSelectedTripId(null)}
            style={styles.backBtn}
          >
            <Text style={styles.backBtnText}>← Back to Trips</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => handleRequestDeleteTrip(activeTrip)}
            style={styles.iconActionBtn}
          >
            <Text style={styles.deleteText}>Delete Trip</Text>
          </Pressable>
        </View>

        {/* Trip Header & Editable Metadata */}
        <View style={styles.sectionCard}>
          {editingMeta ? (
            <View>
              <Text style={styles.fieldLabel}>Trip Title</Text>
              <TextInput
                value={titleDraft}
                onChangeText={setTitleDraft}
                style={styles.textInput}
                placeholder="Trip title"
                placeholderTextColor={COLORS.espressoMuted}
              />

              <Text style={styles.fieldLabel}>Trip Type</Text>
              <View style={styles.chipWrap}>
                {TRIP_TYPES.map((typeKey) => {
                  const active = tripTypeDraft === typeKey;
                  return (
                    <Pressable
                      key={typeKey}
                      onPress={() => setTripTypeDraft(typeKey)}
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          active && styles.chipTextActive,
                        ]}
                      >
                        {TRIP_TYPE_LABELS[typeKey]}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={styles.fieldLabel}>Notes</Text>
              <TextInput
                value={notesDraft}
                onChangeText={setNotesDraft}
                style={[styles.textInput, styles.notesInput]}
                placeholder="Optional packing notes"
                placeholderTextColor={COLORS.espressoMuted}
                multiline
              />

              <View style={styles.inlineBtnRow}>
                <Pressable
                  accessibilityRole="button"
                  onPress={handleSaveMeta}
                  style={styles.smallPrimaryBtn}
                >
                  <Text style={styles.smallPrimaryBtnText}>Save Details</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setEditingMeta(false)}
                  style={styles.smallSecondaryBtn}
                >
                  <Text style={styles.smallSecondaryBtnText}>Cancel</Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <View>
              <View style={styles.sectionHeaderRow}>
                <View style={styles.flexOne}>
                  <Text style={styles.eyebrow}>
                    {TRIP_TYPE_LABELS[activeTrip.tripType] || 'Leisure'}
                  </Text>
                  <Text style={styles.detailTitle}>{activeTrip.title}</Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  onPress={handleStartEditMeta}
                  style={styles.smallSecondaryBtn}
                >
                  <Text style={styles.smallSecondaryBtnText}>Edit</Text>
                </Pressable>
              </View>

              {tripSpan && tripSpan.startDate ? (
                <Text style={styles.spanSummary}>
                  {tripSpan.startDate} – {tripSpan.endDate} · {tripSpan.totalDays}{' '}
                  {tripSpan.totalDays === 1 ? 'day' : 'days'} total
                  {tripSpan.gapDays > 0
                    ? ` (includes ${tripSpan.gapDays} unassigned travel ${tripSpan.gapDays === 1 ? 'day' : 'days'})`
                    : ''}
                </Text>
              ) : (
                <Text style={styles.spanSummary}>
                  Add your first destination to set trip dates.
                </Text>
              )}

              {activeTrip.notes ? (
                <Text style={styles.tripNotesText}>{activeTrip.notes}</Text>
              ) : null}
            </View>
          )}
        </View>

        {/* Inline Feedback Banners */}
        {statusBanner ? (
          <View style={styles.statusBanner}>
            <Text style={styles.statusBannerText}>{statusBanner}</Text>
          </View>
        ) : null}
        {errorBanner ? (
          <View style={styles.errorBanner}>
            <Text style={styles.errorBannerText}>{errorBanner}</Text>
          </View>
        ) : null}

        {/* ================================================================= */}
        {/* DESTINATIONS & PER-STOP WEATHER                                   */}
        {/* ================================================================= */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeaderRow}>
            <View style={styles.flexOne}>
              <Text style={styles.sectionTitle}>Destinations</Text>
              <Text style={styles.sectionSubtitle}>
                {activeTrip.destinations.length}{' '}
                {activeTrip.destinations.length === 1 ? 'stop' : 'stops'}
              </Text>
            </View>
            <View style={styles.inlineBtnRow}>
              {activeTrip.destinations.length > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  disabled={isRefreshingAllWeather}
                  onPress={handleRefreshAllWeather}
                  style={styles.smallSecondaryBtn}
                >
                  {isRefreshingAllWeather ? (
                    <ActivityIndicator size="small" color={COLORS.burgundy} />
                  ) : (
                    <Text style={styles.smallSecondaryBtnText}>
                      Refresh All Weather
                    </Text>
                  )}
                </Pressable>
              ) : null}
              <Pressable
                accessibilityRole="button"
                onPress={handleOpenAddDestination}
                style={styles.smallPrimaryBtn}
              >
                <Text style={styles.smallPrimaryBtnText}>+ Add Stop</Text>
              </Pressable>
            </View>
          </View>

          {activeTrip.destinations.length === 0 ? (
            <View style={styles.innerEmptyBox}>
              <Text style={styles.innerEmptyText}>
                No destinations yet. Add one or more cities to load weather and
                tailor your packing list.
              </Text>
            </View>
          ) : (
            activeTrip.destinations.map((dest, idx) => {
              const prevDest = idx > 0 ? activeTrip.destinations[idx - 1] : null;
              const isSameDayTransit =
                prevDest &&
                compareDateKeys(dest.arrivalDate, prevDest.departureDate) === 0;
              const gapBeforeCount =
                prevDest &&
                parseDateKeyToDayNumber(dest.arrivalDate) !== null &&
                parseDateKeyToDayNumber(prevDest.departureDate) !== null
                  ? Math.max(
                      0,
                      parseDateKeyToDayNumber(dest.arrivalDate) -
                        parseDateKeyToDayNumber(prevDest.departureDate) -
                        1
                    )
                  : 0;
              const duration = getDestinationDurationDays(dest);
              const badge = getWeatherStatusBadge(dest.weatherSnapshot?.status);
              const isRefreshingThis = refreshingDestId === dest.destinationId;

              return (
                <View key={dest.destinationId} style={styles.destBlock}>
                  {isSameDayTransit ? (
                    <View style={styles.transitBadge}>
                      <Text style={styles.transitBadgeText}>
                        Same-day transit from {formatShortCity(prevDest.destinationName)}
                      </Text>
                    </View>
                  ) : gapBeforeCount > 0 ? (
                    <View style={styles.gapBadge}>
                      <Text style={styles.gapBadgeText}>
                        {gapBeforeCount} unassigned travel{' '}
                        {gapBeforeCount === 1 ? 'day' : 'days'} between stops
                        (counted in packing quantities)
                      </Text>
                    </View>
                  ) : null}

                  <View style={styles.destCard}>
                    <View style={styles.destCardTop}>
                      <View style={styles.flexOne}>
                        <Text style={styles.destStopLabel}>STOP {idx + 1}</Text>
                        <Text style={styles.destName}>
                          {dest.destinationName}
                        </Text>
                        <Text style={styles.destDates}>
                          {dest.arrivalDate} – {dest.departureDate} ({duration}{' '}
                          {duration === 1 ? 'day' : 'days'})
                        </Text>
                      </View>

                      <View style={styles.reorderGroup}>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Move ${dest.destinationName} up`}
                          disabled={idx === 0}
                          onPress={() => handleReorderStop(idx, idx - 1)}
                          style={[
                            styles.miniIconBtn,
                            idx === 0 && styles.miniIconBtnDisabled,
                          ]}
                        >
                          <Text style={styles.miniIconText}>↑</Text>
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Move ${dest.destinationName} down`}
                          disabled={idx === activeTrip.destinations.length - 1}
                          onPress={() => handleReorderStop(idx, idx + 1)}
                          style={[
                            styles.miniIconBtn,
                            idx === activeTrip.destinations.length - 1 &&
                              styles.miniIconBtnDisabled,
                          ]}
                        >
                          <Text style={styles.miniIconText}>↓</Text>
                        </Pressable>
                      </View>
                    </View>

                    {/* Per-Destination Weather Strip */}
                    <View style={styles.weatherStrip}>
                      <View style={styles.weatherStripTop}>
                        <View
                          style={[
                            styles.weatherBadge,
                            badge.isWarning && styles.weatherBadgeWarning,
                          ]}
                        >
                          <Text
                            style={[
                              styles.weatherBadgeText,
                              badge.isWarning && styles.weatherBadgeTextWarning,
                            ]}
                          >
                            {badge.label}
                          </Text>
                        </View>
                        <Pressable
                          accessibilityRole="button"
                          disabled={isRefreshingThis}
                          onPress={() =>
                            handleRefreshSingleDestinationWeather(dest)
                          }
                          style={styles.refreshStopBtn}
                        >
                          {isRefreshingThis ? (
                            <ActivityIndicator
                              size="small"
                              color={COLORS.burgundy}
                            />
                          ) : (
                            <Text style={styles.refreshStopBtnText}>
                              Refresh
                            </Text>
                          )}
                        </Pressable>
                      </View>
                      <Text style={styles.weatherSummaryText}>
                        {formatWeatherSummary(dest.weatherSnapshot)}
                      </Text>
                    </View>

                    {/* Destination Actions */}
                    <View style={styles.destActionsRow}>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => handleOpenEditDestination(dest)}
                        style={styles.textLinkBtn}
                      >
                        <Text style={styles.textLink}>Edit Stop</Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => handleRemoveStop(dest)}
                        style={styles.textLinkBtn}
                      >
                        <Text style={styles.deleteText}>Remove</Text>
                      </Pressable>
                    </View>
                  </View>
                </View>
              );
            })
          )}
        </View>

        {/* ================================================================= */}
        {/* WEATHER CHANGE APPROVAL CARDS (NEVER AUTO-MUTATES PACKING LIST)   */}
        {/* ================================================================= */}
        {weatherAlerts.map((alertItem) => {
          const isInitial =
            alertItem.alertType === WEATHER_ALERT_TYPES.INITIAL_ALERT;
          const isPickingReplace =
            replacingAlertKey === alertItem.destinationId;
          const replaceableResolved = resolvedPackingItems.filter((item) =>
            alertItem.replaceableEntryIds.includes(item.entryId)
          );

          return (
            <View
              key={`alert-${alertItem.destinationId}`}
              style={styles.approvalCard}
            >
              <Text style={styles.approvalEyebrow}>
                {isInitial ? 'INITIAL WEATHER ALERT' : 'WEATHER UPDATE'}
              </Text>
              <Text style={styles.approvalTitle}>
                {isInitial ? 'Weather Alert' : 'Weather Update'} —{' '}
                {formatShortCity(alertItem.destinationName)}
              </Text>
              <Text style={styles.approvalBody}>
                {alertItem.changeDescription}
              </Text>

              {alertItem.recommendedGarmentName ? (
                <Text style={styles.approvalRecommendation}>
                  Recommended from My Wardrobe:{' '}
                  <Text style={styles.boldText}>
                    {alertItem.recommendedGarmentName}
                  </Text>
                </Text>
              ) : (
                <Text style={styles.approvalRecommendation}>
                  {alertItem.recommendationReason}
                </Text>
              )}

              <Text style={styles.approvalNotice}>
                {alertItem.packingListNotice}
              </Text>

              <View style={styles.approvalActionsRow}>
                {alertItem.availableActions.includes(
                  WEATHER_APPROVAL_ACTIONS.ADD_ITEM
                ) ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => handleApproveAddWeatherItem(alertItem)}
                    style={styles.smallPrimaryBtn}
                  >
                    <Text style={styles.smallPrimaryBtnText}>
                      Add to Suitcase
                    </Text>
                  </Pressable>
                ) : null}

                {alertItem.availableActions.includes(
                  WEATHER_APPROVAL_ACTIONS.REPLACE_ITEM
                ) ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() =>
                      setReplacingAlertKey(
                        isPickingReplace ? null : alertItem.destinationId
                      )
                    }
                    style={styles.smallSecondaryBtn}
                  >
                    <Text style={styles.smallSecondaryBtnText}>
                      Replace Existing Item
                    </Text>
                  </Pressable>
                ) : null}

                {alertItem.availableActions.includes(
                  WEATHER_APPROVAL_ACTIONS.ADD_CUSTOM
                ) ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      setCustomEssentialInput(
                        alertItem.triggerType === 'rain'
                          ? 'Compact Umbrella / Rain Jacket'
                          : alertItem.triggerType === 'cold'
                            ? 'Warm Layer'
                            : 'Sun Protection'
                      );
                      dismissWeatherAlert(alertItem.destinationId);
                    }}
                    style={styles.smallPrimaryBtn}
                  >
                    <Text style={styles.smallPrimaryBtnText}>
                      Add Custom Item
                    </Text>
                  </Pressable>
                ) : null}

                <Pressable
                  accessibilityRole="button"
                  onPress={() => dismissWeatherAlert(alertItem.destinationId)}
                  style={styles.smallSecondaryBtn}
                >
                  <Text style={styles.smallSecondaryBtnText}>
                    Keep Current Items
                  </Text>
                </Pressable>
              </View>

              {/* Explicit Replacement Confirmation Picker (unpacked items only) */}
              {isPickingReplace && replaceableResolved.length > 0 ? (
                <View style={styles.replacePickerBox}>
                  <Text style={styles.replacePickerTitle}>
                    Choose an unpacked item to replace with{' '}
                    {alertItem.recommendedGarmentName}:
                  </Text>
                  {replaceableResolved.map((candidate) => (
                    <Pressable
                      key={candidate.entryId}
                      accessibilityRole="button"
                      onPress={() =>
                        handleConfirmReplaceWeatherItem(
                          alertItem,
                          candidate.entryId
                        )
                      }
                      style={styles.replaceCandidateRow}
                    >
                      <Text style={styles.replaceCandidateText}>
                        Replace "{candidate.displayName}"
                      </Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}
            </View>
          );
        })}

        {/* ================================================================= */}
        {/* LUGGAGE SIZE RECOMMENDATION CARD                                  */}
        {/* ================================================================= */}
        {luggageRec ? (
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeaderRow}>
              <View style={styles.flexOne}>
                <Text style={styles.eyebrow}>ESTIMATED LUGGAGE</Text>
                <Text style={styles.sectionTitle}>
                  {luggageRec.effectiveLabel}
                </Text>
              </View>
              {luggageRec.isUserOverride ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    if (typeof onSetTripLuggageSize === 'function') {
                      onSetTripLuggageSize(activeTrip.id, null);
                    }
                  }}
                  style={styles.smallSecondaryBtn}
                >
                  <Text style={styles.smallSecondaryBtnText}>
                    Reset to Estimate
                  </Text>
                </Pressable>
              ) : null}
            </View>

            <View style={styles.luggageEstimateBox}>
              <Text style={styles.luggageEstimateLabel}>Calculated Estimate</Text>
              <Text style={styles.luggageExplanation}>
                {luggageRec.explanation}
              </Text>
            </View>

            <View style={styles.luggageOptionList}>
              {LUGGAGE_SIZES.map((sizeKey) => {
                const isActive = luggageRec.effectiveSize === sizeKey;
                const isRecommended = luggageRec.recommendedSize === sizeKey;
                const label = LUGGAGE_SIZE_LABELS[sizeKey];
                const description = LUGGAGE_OPTION_DESCRIPTIONS[sizeKey] || '';

                return (
                  <Pressable
                    key={sizeKey}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: isActive }}
                    accessibilityLabel={`${label}. ${description}${isRecommended ? ' Suggested.' : ''}`}
                    onPress={() => {
                      if (typeof onSetTripLuggageSize === 'function') {
                        onSetTripLuggageSize(activeTrip.id, sizeKey);
                      }
                    }}
                    style={({ pressed }) => [
                      styles.luggageOptionRow,
                      isActive && styles.luggageOptionRowActive,
                      pressed && styles.cardPressed,
                    ]}
                  >
                    <View
                      style={[
                        styles.luggageRadioOuter,
                        isActive && styles.luggageRadioOuterActive,
                      ]}
                    >
                      {isActive ? <View style={styles.luggageRadioInner} /> : null}
                    </View>

                    <View style={styles.flexOne}>
                      <View style={styles.luggageOptionTitleRow}>
                        <Text
                          style={[
                            styles.luggageOptionText,
                            isActive && styles.luggageOptionTextActive,
                          ]}
                        >
                          {label}
                        </Text>
                        {isRecommended ? (
                          <View
                            style={[
                              styles.luggageRecBadge,
                              isActive && styles.luggageRecBadgeActive,
                            ]}
                          >
                            <Text
                              style={[
                                styles.luggageRecTag,
                                isActive && styles.luggageRecTagActive,
                              ]}
                            >
                              Suggested
                            </Text>
                          </View>
                        ) : null}
                      </View>
                      <Text
                        style={[
                          styles.luggageOptionDesc,
                          isActive && styles.luggageOptionDescActive,
                        ]}
                      >
                        {description}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>

            <Text style={styles.disclaimerText}>{luggageRec.disclaimer}</Text>
          </View>
        ) : null}

        {/* ================================================================= */}
        {/* SHARED PACKING LIST                                               */}
        {/* ================================================================= */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeaderRow}>
            <View style={styles.flexOne}>
              <Text style={styles.eyebrow}>{PACKING_ASSISTANT_LABEL}</Text>
              <Text style={styles.sectionTitle}>Shared Packing List</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={handleGenerateSuggestions}
              style={styles.smallPrimaryBtn}
            >
              <Text style={styles.smallPrimaryBtnText}>
                Generate Suggestions
              </Text>
            </Pressable>
          </View>

          {/* Progress Bar */}
          {packingProgress ? (
            <View style={styles.progressWrap}>
              <View style={styles.progressLabelRow}>
                <Text style={styles.progressText}>
                  {packingProgress.packedCount} of {packingProgress.totalCount}{' '}
                  items packed
                </Text>
                <Text style={styles.progressPercent}>
                  {packingProgress.percent}%
                </Text>
              </View>
              <View style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    { width: `${packingProgress.percent}%` },
                  ]}
                />
              </View>
            </View>
          ) : null}

          {/* Destination Attribution Filter Chips */}
          {activeTrip.destinations.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.filterChipsRow}
            >
              <Pressable
                accessibilityRole="button"
                onPress={() => setSelectedDestFilter('all')}
                style={[
                  styles.chip,
                  selectedDestFilter === 'all' && styles.chipActive,
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    selectedDestFilter === 'all' && styles.chipTextActive,
                  ]}
                >
                  All Stops
                </Text>
              </Pressable>
              {activeTrip.destinations.map((dest) => {
                const active = selectedDestFilter === dest.destinationId;
                return (
                  <Pressable
                    key={dest.destinationId}
                    accessibilityRole="button"
                    onPress={() => setSelectedDestFilter(dest.destinationId)}
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        active && styles.chipTextActive,
                      ]}
                    >
                      {formatShortCity(dest.destinationName)}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : null}

          {/* Add from Wardrobe + Custom Essential Controls */}
          <View style={styles.packingActionRow}>
            <Pressable
              accessibilityRole="button"
              onPress={() => setWardrobeModalVisible(true)}
              style={styles.wardrobeAddBtn}
            >
              <Text style={styles.wardrobeAddBtnText}>+ Add from Wardrobe</Text>
            </Pressable>
          </View>

          <View style={styles.customInputRow}>
            <TextInput
              value={customEssentialInput}
              onChangeText={setCustomEssentialInput}
              placeholder="Add custom essential (e.g. Passport, Charger)…"
              placeholderTextColor={COLORS.espressoMuted}
              style={styles.customInput}
              returnKeyType="done"
              onSubmitEditing={handleAddCustomEssential}
            />
            <Pressable
              accessibilityRole="button"
              onPress={handleAddCustomEssential}
              style={styles.customAddBtn}
            >
              <Text style={styles.customAddBtnText}>Add</Text>
            </Pressable>
          </View>

          {/* Packing Checklist Rows */}
          {filteredPackingItems.length === 0 ? (
            <View style={styles.innerEmptyBox}>
              <Text style={styles.innerEmptyText}>
                {resolvedPackingItems.length === 0
                  ? wardrobeItems.length === 0
                    ? 'Your wardrobe is empty. Add items in My Wardrobe or add custom essentials above.'
                    : 'No items in this suitcase yet. Tap "Generate Suggestions" or add items manually.'
                  : 'No packing items are attributed to this destination yet.'}
              </Text>
              {wardrobeItems.length === 0 && typeof onOpenWardrobe === 'function' ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={onOpenWardrobe}
                  style={[styles.smallSecondaryBtn, { marginTop: 10 }]}
                >
                  <Text style={styles.smallSecondaryBtnText}>
                    Open My Wardrobe
                  </Text>
                </Pressable>
              ) : null}
            </View>
          ) : (
            filteredPackingItems.map((entry) => {
              const thumbUri =
                entry.wardrobeItem &&
                (entry.wardrobeItem.thumbnailUri || entry.wardrobeItem.imageUri);
              const categoryLabel =
                entry.source === 'custom'
                  ? 'Essential'
                  : getWardrobeCategoryLabel(entry.category) || entry.category;

              return (
                <View key={entry.entryId} style={styles.packingRow}>
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: entry.isPacked }}
                    accessibilityLabel={`Mark ${entry.displayName} as ${entry.isPacked ? 'unpacked' : 'packed'}`}
                    onPress={() => {
                      if (typeof onTogglePackingItemPacked === 'function') {
                        onTogglePackingItemPacked(activeTrip.id, entry.entryId);
                      }
                    }}
                    style={styles.checkboxHitTarget}
                  >
                    <View
                      style={[
                        styles.checkboxBox,
                        entry.isPacked && styles.checkboxBoxChecked,
                      ]}
                    >
                      {entry.isPacked ? (
                        <Text style={styles.checkboxTick}>✓</Text>
                      ) : null}
                    </View>
                  </Pressable>

                  <View style={styles.rowThumbWrap}>
                    {thumbUri ? (
                      <Image
                        source={{ uri: thumbUri }}
                        style={styles.rowThumb}
                        resizeMode="cover"
                      />
                    ) : (
                      <View style={styles.rowThumbFallback}>
                        <Text style={styles.rowThumbFallbackText}>
                          {entry.source === 'custom'
                            ? '★'
                            : entry.isMissingWardrobeItem
                              ? '!'
                              : '•'}
                        </Text>
                      </View>
                    )}
                  </View>

                  <View style={styles.rowContent}>
                    <Text
                      style={[
                        styles.rowTitle,
                        entry.isPacked && styles.rowTitlePacked,
                        entry.isMissingWardrobeItem && styles.rowTitleMissing,
                      ]}
                      numberOfLines={1}
                    >
                      {entry.displayName}
                    </Text>

                    <Text style={styles.rowCategoryMeta}>
                      {categoryLabel}
                      {entry.source === 'wardrobe' && entry.addedBy === 'manual'
                        ? ' · Added manually'
                        : ''}
                    </Text>

                    {entry.reason ? (
                      <Text style={styles.rowReason} numberOfLines={2}>
                        {entry.reason}
                      </Text>
                    ) : null}

                    {entry.recommendedForDestinationIds.length > 0 ? (
                      <View style={styles.rowDestTags}>
                        {entry.recommendedForDestinationIds.map((dId) => (
                          <View key={dId} style={styles.rowDestTag}>
                            <Text style={styles.rowDestTagText}>
                              {destinationNameById[dId] || 'Stop'}
                            </Text>
                          </View>
                        ))}
                      </View>
                    ) : null}
                  </View>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${entry.displayName}`}
                    onPress={() => {
                      if (typeof onRemovePackingItem === 'function') {
                        onRemovePackingItem(activeTrip.id, entry.entryId);
                      }
                    }}
                    style={styles.removeItemBtn}
                  >
                    <Text style={styles.removeItemBtnText}>×</Text>
                  </Pressable>
                </View>
              );
            })
          )}
        </View>

        {/* ================================================================= */}
        {/* TRAVEL LOOKS (GROUPED BY DESTINATION IN ITINERARY ORDER)          */}
        {/* ================================================================= */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeaderRow}>
            <View style={styles.flexOne}>
              <Text style={styles.eyebrow}>{TRAVEL_LOOK_STYLIST_LABEL}</Text>
              <Text style={styles.sectionTitle}>Travel Looks</Text>
            </View>
          </View>

          {activeTrip.destinations.length === 0 ? (
            <View style={styles.innerEmptyBox}>
              <Text style={styles.innerEmptyText}>
                Add a destination above to organize destination-specific Travel
                Looks.
              </Text>
            </View>
          ) : (
            activeTrip.destinations.map((dest) => {
              const destLooks = (activeTrip.travelLooks || []).filter(
                (l) => l.destinationId === dest.destinationId
              );
              const shortCity = formatShortCity(dest.destinationName);

              return (
                <View
                  key={`looks-group-${dest.destinationId}`}
                  style={styles.lookDestGroup}
                >
                  <View style={styles.lookDestHeader}>
                    <View style={styles.flexOne}>
                      <Text style={styles.lookDestHeading}>
                        {dest.destinationName}
                      </Text>
                      <Text style={styles.lookDestCount}>
                        {destLooks.length}{' '}
                        {destLooks.length === 1 ? 'look' : 'looks'}
                      </Text>
                    </View>

                    <View style={styles.inlineBtnRow}>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => handleOpenCreateLook(dest.destinationId)}
                        style={styles.smallSecondaryBtn}
                      >
                        <Text style={styles.smallSecondaryBtnText}>
                          + New Look
                        </Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => handleSuggestLookForDestination(dest)}
                        style={styles.smallPrimaryBtn}
                      >
                        <Text style={styles.smallPrimaryBtnText}>
                          Suggest Look
                        </Text>
                      </Pressable>
                    </View>
                  </View>

                  {destLooks.length === 0 ? (
                    <View style={styles.lookEmptyBox}>
                      <Text style={styles.innerEmptyText}>
                        Create your first travel look from your suitcase items.
                      </Text>
                    </View>
                  ) : (
                    destLooks.map((look) => {
                      const resolved = resolveTravelLookGarments(
                        look,
                        activeTrip,
                        wardrobeItems
                      );
                      const collageItems = resolved.items.slice(0, 4);
                      const overflowCount = Math.max(
                        0,
                        resolved.items.length - 4
                      );

                      return (
                        <View key={look.lookId} style={styles.lookCard}>
                          {/* Editorial Outfit Collage Composition */}
                          <View style={styles.lookCollageFrame}>
                            {collageItems.length === 0 ? (
                              <View style={styles.lookCollageEmpty}>
                                <Text style={styles.lookCollageEmptyEyebrow}>
                                  TRAVEL LOOKBOOK
                                </Text>
                                <Text style={styles.lookCollageEmptyText}>
                                  Pieces Unavailable
                                </Text>
                              </View>
                            ) : collageItems.length === 1 ? (
                              (() => {
                                const onlyItem = collageItems[0];
                                const thumbUri =
                                  onlyItem.wardrobeItem &&
                                  (onlyItem.wardrobeItem.thumbnailUri ||
                                    onlyItem.wardrobeItem.imageUri);
                                const fullUri =
                                  onlyItem.wardrobeItem &&
                                  (onlyItem.wardrobeItem.imageUri ||
                                    onlyItem.wardrobeItem.thumbnailUri);
                                return thumbUri ? (
                                  <Pressable
                                    accessibilityRole="button"
                                    accessibilityLabel={`Preview ${onlyItem.displayName} full screen`}
                                    onPress={() => {
                                      if (fullUri) {
                                        const w = onlyItem.wardrobeItem?.width;
                                        const h = onlyItem.wardrobeItem?.height;
                                        setPreviewGarmentImage({
                                          uri: fullUri,
                                          title: onlyItem.displayName,
                                          aspectRatio:
                                            w > 0 && h > 0 ? w / h : null,
                                        });
                                      }
                                    }}
                                    style={styles.lookCollageSingleWrap}
                                  >
                                    <Image
                                      source={{ uri: thumbUri }}
                                      style={styles.lookCollageSingle}
                                      resizeMode="contain"
                                    />
                                  </Pressable>
                                ) : (
                                  <View style={styles.lookCollagePlaceholder}>
                                    <Text style={styles.lookCollagePlaceholderText}>
                                      {onlyItem.displayName}
                                    </Text>
                                  </View>
                                );
                              })()
                            ) : (
                              <View style={styles.lookCollageGrid}>
                                {collageItems.map((cItem, cIdx) => {
                                  const thumbUri =
                                    cItem.wardrobeItem &&
                                    (cItem.wardrobeItem.thumbnailUri ||
                                      cItem.wardrobeItem.imageUri);
                                  const fullUri =
                                    cItem.wardrobeItem &&
                                    (cItem.wardrobeItem.imageUri ||
                                      cItem.wardrobeItem.thumbnailUri);
                                  const isTwoUp = collageItems.length === 2;
                                  const showOverflow =
                                    overflowCount > 0 && cIdx === 3;

                                  return (
                                    <View
                                      key={`${look.lookId}-collage-${cItem.garmentId}`}
                                      style={[
                                        styles.lookCollageCell,
                                        isTwoUp && styles.lookCollageCellHalf,
                                      ]}
                                    >
                                      {thumbUri ? (
                                        <Pressable
                                          accessibilityRole="button"
                                          accessibilityLabel={`Preview ${cItem.displayName} full screen`}
                                          onPress={() => {
                                            if (fullUri) {
                                              const w = cItem.wardrobeItem?.width;
                                              const h = cItem.wardrobeItem?.height;
                                              setPreviewGarmentImage({
                                                uri: fullUri,
                                                title: cItem.displayName,
                                                aspectRatio:
                                                  w > 0 && h > 0 ? w / h : null,
                                              });
                                            }
                                          }}
                                          style={styles.lookCollageCellPress}
                                        >
                                          <Image
                                            source={{ uri: thumbUri }}
                                            style={styles.lookCollageCellImg}
                                            resizeMode="contain"
                                          />
                                        </Pressable>
                                      ) : (
                                        <View
                                          style={styles.lookCollagePlaceholder}
                                        >
                                          <Text
                                            style={
                                              styles.lookCollagePlaceholderText
                                            }
                                            numberOfLines={2}
                                          >
                                            {cItem.displayName}
                                          </Text>
                                        </View>
                                      )}
                                      {showOverflow ? (
                                        <View
                                          style={styles.lookCollageOverflowBadge}
                                        >
                                          <Text
                                            style={
                                              styles.lookCollageOverflowText
                                            }
                                          >
                                            +{overflowCount}
                                          </Text>
                                        </View>
                                      ) : null}
                                    </View>
                                  );
                                })}
                              </View>
                            )}
                          </View>

                          {/* Lookbook Header & Metadata */}
                          <View style={styles.lookCardBody}>
                            <View style={styles.lookCardTop}>
                              <View style={styles.flexOne}>
                                <Text style={styles.lookName}>{look.name}</Text>
                                <Text style={styles.lookMetaLine}>
                                  {shortCity}
                                  {look.assignedDate ? ` · ${look.assignedDate}` : ''}
                                  {look.timeOfDay ? ` · ${look.timeOfDay}` : ''}
                                  {look.occasion ? ` · ${look.occasion}` : ''}
                                  {look.source === 'rule_based'
                                    ? ` · ${TRAVEL_LOOK_STYLIST_LABEL}`
                                    : ''}
                                </Text>
                              </View>
                              <View style={styles.lookActionsRow}>
                                <Pressable
                                  accessibilityRole="button"
                                  onPress={() => handleOpenEditLook(look)}
                                  style={styles.textLinkBtn}
                                >
                                  <Text style={styles.textLink}>Edit</Text>
                                </Pressable>
                                <Pressable
                                  accessibilityRole="button"
                                  onPress={() =>
                                    handleRequestDeleteTravelLook(look)
                                  }
                                  style={styles.textLinkBtn}
                                >
                                  <Text style={styles.deleteText}>Delete</Text>
                                </Pressable>
                              </View>
                            </View>

                            {look.note ? (
                              <Text style={styles.lookNoteText}>
                                {look.note}
                              </Text>
                            ) : null}

                            {/* Garment Breakdown + Replace Action */}
                            <View style={styles.lookGarmentsList}>
                              {resolved.items.map((gItem) => {
                                const thumbUri =
                                  gItem.wardrobeItem &&
                                  (gItem.wardrobeItem.thumbnailUri ||
                                    gItem.wardrobeItem.imageUri);
                                const isNotInSuitcase =
                                  gItem.status ===
                                  TRAVEL_LOOK_GARMENT_STATUSES.NOT_IN_SUITCASE;
                                const isDeleted =
                                  gItem.status ===
                                  TRAVEL_LOOK_GARMENT_STATUSES.DELETED_FROM_WARDROBE;
                                const statusLabel = isDeleted
                                  ? 'No Longer in Wardrobe'
                                  : isNotInSuitcase
                                    ? 'Not in Packing List'
                                    : 'In Suitcase';
                                const categoryLabel = gItem.wardrobeItem
                                  ? getWardrobeCategoryLabel(
                                      gItem.wardrobeItem.category
                                    ) || gItem.wardrobeItem.category
                                  : 'Unavailable';

                                return (
                                  <View
                                    key={`${look.lookId}-${gItem.garmentId}`}
                                    style={styles.lookGarmentRow}
                                  >
                                    <View style={styles.lookThumbWrap}>
                                      {thumbUri ? (
                                        <Image
                                          source={{ uri: thumbUri }}
                                          style={styles.rowThumb}
                                          resizeMode="cover"
                                        />
                                      ) : (
                                        <View style={styles.rowThumbFallback}>
                                          <Text
                                            style={styles.rowThumbFallbackText}
                                          >
                                            {isDeleted ? '!' : '•'}
                                          </Text>
                                        </View>
                                      )}
                                    </View>

                                    <View style={styles.flexOne}>
                                      <Text
                                        style={[
                                          styles.lookGarmentTitle,
                                          isDeleted && styles.rowTitleMissing,
                                        ]}
                                        numberOfLines={1}
                                      >
                                        {gItem.displayName}
                                      </Text>
                                      <Text
                                        style={styles.lookGarmentCategory}
                                        numberOfLines={1}
                                      >
                                        {categoryLabel}
                                      </Text>
                                      <Text
                                        style={[
                                          styles.lookGarmentStatus,
                                          (isNotInSuitcase || isDeleted) &&
                                            styles.lookGarmentStatusWarning,
                                        ]}
                                      >
                                        {statusLabel}
                                      </Text>
                                    </View>

                                    <View style={styles.lookPieceActions}>
                                      {isNotInSuitcase && gItem.wardrobeItem ? (
                                        <Pressable
                                          accessibilityRole="button"
                                          onPress={() =>
                                            handleReAddMissingGarmentToSuitcase(
                                              gItem.wardrobeItem,
                                              dest.destinationId
                                            )
                                          }
                                          style={styles.reAddBtn}
                                        >
                                          <Text style={styles.reAddBtnText}>
                                            Re-add to Suitcase
                                          </Text>
                                        </Pressable>
                                      ) : null}

                                      <Pressable
                                        accessibilityRole="button"
                                        accessibilityLabel={`Replace ${gItem.displayName}`}
                                        onPress={() =>
                                          handleOpenReplacePiece(
                                            look.lookId,
                                            gItem
                                          )
                                        }
                                        style={styles.replacePieceBtn}
                                      >
                                        <Text
                                          style={styles.replacePieceBtnText}
                                        >
                                          Replace
                                        </Text>
                                      </Pressable>
                                    </View>
                                  </View>
                                );
                              })}
                            </View>
                          </View>
                        </View>
                      );
                    })
                  )}
                </View>
              );
            })
          )}
        </View>
      </ScrollView>

      {/* Modals */}
      <SuitcaseDestinationModal
        visible={destModalVisible}
        mode={destModalMode}
        initialDestination={editingDestination}
        minArrivalDate={
          destModalMode === 'add' && lastDestination
            ? lastDestination.departureDate
            : null
        }
        validateCandidate={validateDestinationCandidate}
        onSave={handleSaveDestination}
        onClose={() => setDestModalVisible(false)}
      />

      <SuitcaseWardrobePickerModal
        visible={wardrobeModalVisible}
        wardrobeItems={wardrobeItems}
        existingGarmentIds={existingGarmentIds}
        onAddGarments={handleAddWardrobeSelection}
        onClose={() => setWardrobeModalVisible(false)}
      />

      <SuitcaseTravelLookModal
        visible={lookModalVisible}
        mode={lookModalMode}
        trip={activeTrip}
        wardrobeItems={wardrobeItems}
        initialDestinationId={lookModalDestId}
        initialLook={editingTravelLook}
        suggestions={suggestedTravelLooks}
        onSave={handleSaveTravelLook}
        onClose={() => setLookModalVisible(false)}
      />

      <SuitcaseReplacePieceModal
        visible={Boolean(replacePieceTarget && activeReplaceLook)}
        trip={activeTrip}
        look={activeReplaceLook}
        targetGarmentId={replacePieceTarget?.targetGarmentId || null}
        targetStatus={replacePieceTarget?.targetStatus}
        wardrobeItems={wardrobeItems}
        onConfirmReplace={handleConfirmReplacePiece}
        onClose={() => setReplacePieceTarget(null)}
      />

      {/* Full-Screen Travel Lookbook Garment Image Preview */}
      <Modal
        visible={Boolean(previewGarmentImage?.uri)}
        transparent
        animationType="fade"
        onRequestClose={() => setPreviewGarmentImage(null)}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close image preview"
          onPress={() => setPreviewGarmentImage(null)}
          style={styles.fullPreviewBackdrop}
        >
          <View style={styles.fullPreviewTopBar} pointerEvents="box-none">
            <View style={styles.flexOne} pointerEvents="none">
              {previewGarmentImage?.title ? (
                <Text style={styles.fullPreviewTitle} numberOfLines={1}>
                  {previewGarmentImage.title}
                </Text>
              ) : null}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close full-screen preview"
              onPress={(event) => {
                if (event && typeof event.stopPropagation === 'function') {
                  event.stopPropagation();
                }
                setPreviewGarmentImage(null);
              }}
              style={({ pressed }) => [
                styles.fullPreviewCloseBtn,
                pressed && styles.fullPreviewCloseBtnPressed,
              ]}
            >
              <Text style={styles.fullPreviewCloseText}>×</Text>
            </Pressable>
          </View>

          {previewGarmentImage?.uri ? (
            <View
              onStartShouldSetResponder={() => true}
              style={[styles.fullPreviewImageFrame, fullPreviewDimensions]}
            >
              <Image
                source={{ uri: previewGarmentImage.uri }}
                style={styles.fullPreviewImage}
                resizeMode="contain"
              />
            </View>
          ) : null}
        </Pressable>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.ivory,
  },
  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 36,
    maxWidth: 560,
    width: '100%',
    alignSelf: 'center',
  },
  flexOne: {
    flex: 1,
  },
  boldText: {
    fontWeight: '700',
    color: COLORS.charcoal,
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.2,
    color: COLORS.burgundy,
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  heroHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 18,
  },
  heroTextCol: {
    flex: 1,
  },
  screenTitle: {
    fontFamily: SERIF_FONT,
    fontSize: 28,
    color: COLORS.charcoal,
    marginBottom: 4,
  },
  screenSubtitle: {
    fontSize: 13,
    color: COLORS.espressoMuted,
    lineHeight: 19,
  },
  primaryPillBtn: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: 22,
    backgroundColor: COLORS.burgundy,
    justifyContent: 'center',
    alignItems: 'center',
  },
  primaryPillBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.white,
  },
  primaryBtn: {
    marginTop: 16,
    minHeight: 48,
    borderRadius: 14,
    backgroundColor: COLORS.burgundy,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 18,
  },
  primaryBtnPressed: {
    backgroundColor: COLORS.burgundyPressed,
  },
  primaryBtnText: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.white,
  },
  emptyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.sand,
    padding: 24,
    alignItems: 'center',
  },
  emptyTitle: {
    fontFamily: SERIF_FONT,
    fontSize: 20,
    color: COLORS.charcoal,
    marginBottom: 8,
  },
  emptyBody: {
    fontSize: 14,
    color: COLORS.espressoMuted,
    textAlign: 'center',
    lineHeight: 20,
  },
  tripCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.sand,
    padding: 16,
    marginBottom: 12,
  },
  cardPressed: {
    opacity: 0.9,
  },
  tripCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  tripCardTitleWrap: {
    flex: 1,
  },
  tripCardTitle: {
    fontFamily: SERIF_FONT,
    fontSize: 19,
    color: COLORS.charcoal,
  },
  tripCardType: {
    fontSize: 12,
    color: COLORS.burgundy,
    fontWeight: '600',
    marginTop: 2,
  },
  destChainText: {
    marginTop: 8,
    fontSize: 14,
    color: COLORS.espresso,
    fontWeight: '500',
  },
  tripMetaRow: {
    marginTop: 6,
  },
  tripMetaText: {
    fontSize: 12,
    color: COLORS.espressoMuted,
  },
  tripFooterRow: {
    marginTop: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  luggageBadge: {
    backgroundColor: COLORS.ivory,
    borderWidth: 1,
    borderColor: COLORS.sand,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  luggageBadgeText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  progressSummaryText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.espressoMuted,
  },
  iconActionBtn: {
    minHeight: 44,
    minWidth: 44,
    justifyContent: 'center',
    alignItems: 'flex-end',
    paddingHorizontal: 4,
  },
  deleteText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.error,
  },
  cancelText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  detailNavRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  backBtn: {
    minHeight: 44,
    justifyContent: 'center',
    paddingRight: 12,
  },
  backBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.burgundy,
  },
  sectionCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.sand,
    padding: 16,
    marginBottom: 14,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    marginBottom: 10,
  },
  detailTitle: {
    fontFamily: SERIF_FONT,
    fontSize: 24,
    color: COLORS.charcoal,
  },
  sectionTitle: {
    fontFamily: SERIF_FONT,
    fontSize: 19,
    color: COLORS.charcoal,
  },
  sectionSubtitle: {
    fontSize: 12,
    color: COLORS.espressoMuted,
    marginTop: 2,
  },
  spanSummary: {
    fontSize: 13,
    color: COLORS.espresso,
    marginTop: 4,
  },
  tripNotesText: {
    fontSize: 13,
    color: COLORS.espressoMuted,
    marginTop: 6,
    fontStyle: 'italic',
  },
  inlineBtnRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    alignItems: 'center',
  },
  smallPrimaryBtn: {
    minHeight: 40,
    paddingHorizontal: 13,
    borderRadius: 12,
    backgroundColor: COLORS.burgundy,
    justifyContent: 'center',
    alignItems: 'center',
  },
  smallPrimaryBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.white,
  },
  smallSecondaryBtn: {
    minHeight: 40,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.ivory,
    justifyContent: 'center',
    alignItems: 'center',
  },
  smallSecondaryBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  statusBanner: {
    backgroundColor: COLORS.burgundyTint,
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  statusBannerText: {
    fontSize: 13,
    color: COLORS.burgundy,
    fontWeight: '500',
  },
  errorBanner: {
    backgroundColor: COLORS.errorTint,
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  errorBannerText: {
    fontSize: 13,
    color: COLORS.error,
    fontWeight: '500',
  },
  innerEmptyBox: {
    paddingVertical: 16,
    alignItems: 'center',
  },
  innerEmptyText: {
    fontSize: 13,
    color: COLORS.espressoMuted,
    textAlign: 'center',
    lineHeight: 19,
  },
  destBlock: {
    marginTop: 8,
  },
  transitBadge: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.burgundyTint,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginBottom: 6,
  },
  transitBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.burgundy,
  },
  gapBadge: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.warningTint,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginBottom: 6,
  },
  gapBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.warning,
  },
  destCard: {
    backgroundColor: COLORS.ivory,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.sand,
    padding: 13,
  },
  destCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  destStopLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
    color: COLORS.espressoMuted,
  },
  destName: {
    fontFamily: SERIF_FONT,
    fontSize: 17,
    color: COLORS.charcoal,
    marginTop: 2,
  },
  destDates: {
    fontSize: 12,
    color: COLORS.espresso,
    marginTop: 3,
  },
  reorderGroup: {
    flexDirection: 'row',
    gap: 6,
  },
  miniIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.surface,
    justifyContent: 'center',
    alignItems: 'center',
  },
  miniIconBtnDisabled: {
    opacity: 0.35,
  },
  miniIconText: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.espresso,
  },
  weatherStrip: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.sand,
  },
  weatherStripTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  weatherBadge: {
    backgroundColor: COLORS.burgundyTint,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  weatherBadgeWarning: {
    backgroundColor: COLORS.warningTint,
  },
  weatherBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.burgundy,
  },
  weatherBadgeTextWarning: {
    color: COLORS.warning,
  },
  refreshStopBtn: {
    minHeight: 34,
    paddingHorizontal: 8,
    justifyContent: 'center',
  },
  refreshStopBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.burgundy,
  },
  weatherSummaryText: {
    fontSize: 12,
    color: COLORS.espresso,
    lineHeight: 17,
  },
  destActionsRow: {
    marginTop: 8,
    flexDirection: 'row',
    gap: 16,
  },
  textLinkBtn: {
    minHeight: 36,
    justifyContent: 'center',
  },
  textLink: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  approvalCard: {
    backgroundColor: COLORS.ivory,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: COLORS.burgundy,
    padding: 16,
    marginBottom: 14,
  },
  approvalEyebrow: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.1,
    color: COLORS.burgundy,
    marginBottom: 4,
  },
  approvalTitle: {
    fontFamily: SERIF_FONT,
    fontSize: 18,
    color: COLORS.charcoal,
    marginBottom: 6,
  },
  approvalBody: {
    fontSize: 14,
    color: COLORS.charcoal,
    lineHeight: 20,
    marginBottom: 6,
  },
  approvalRecommendation: {
    fontSize: 13,
    color: COLORS.espresso,
    lineHeight: 19,
    marginBottom: 6,
  },
  approvalNotice: {
    fontSize: 12,
    fontStyle: 'italic',
    color: COLORS.espressoMuted,
    marginBottom: 12,
  },
  approvalActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  replacePickerBox: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.sand,
    gap: 6,
  },
  replacePickerTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.espresso,
    marginBottom: 4,
  },
  replaceCandidateRow: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.sand,
    justifyContent: 'center',
  },
  replaceCandidateText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.charcoal,
  },
  luggageEstimateBox: {
    backgroundColor: COLORS.ivory,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.sand,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  luggageEstimateLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    color: COLORS.espressoMuted,
    marginBottom: 3,
  },
  luggageExplanation: {
    fontSize: 13,
    color: COLORS.espresso,
    lineHeight: 19,
  },
  luggageOptionList: {
    gap: 8,
    marginBottom: 12,
  },
  luggageOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 58,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.ivory,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  luggageOptionRowActive: {
    borderColor: COLORS.burgundy,
    borderWidth: 1.5,
    backgroundColor: COLORS.burgundyTint,
  },
  luggageRadioOuter: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.white,
    justifyContent: 'center',
    alignItems: 'center',
  },
  luggageRadioOuterActive: {
    borderColor: COLORS.burgundy,
  },
  luggageRadioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: COLORS.burgundy,
  },
  luggageOptionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  luggageOptionText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.charcoal,
  },
  luggageOptionTextActive: {
    color: COLORS.burgundy,
  },
  luggageRecBadge: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.sand,
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  luggageRecBadgeActive: {
    backgroundColor: COLORS.burgundy,
    borderColor: COLORS.burgundy,
  },
  luggageRecTag: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.burgundy,
    letterSpacing: 0.3,
  },
  luggageRecTagActive: {
    color: COLORS.white,
  },
  luggageOptionDesc: {
    fontSize: 12.5,
    color: COLORS.espressoMuted,
    lineHeight: 17,
    marginTop: 2,
  },
  luggageOptionDescActive: {
    color: COLORS.espresso,
  },
  disclaimerText: {
    fontSize: 11,
    color: COLORS.espressoMuted,
    fontStyle: 'italic',
  },
  progressWrap: {
    marginBottom: 12,
  },
  progressLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  progressText: {
    fontSize: 12,
    color: COLORS.espresso,
    fontWeight: '500',
  },
  progressPercent: {
    fontSize: 12,
    color: COLORS.burgundy,
    fontWeight: '700',
  },
  progressTrack: {
    height: 7,
    borderRadius: 4,
    backgroundColor: COLORS.sandSoft,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
    backgroundColor: COLORS.burgundy,
  },
  filterChipsRow: {
    gap: 8,
    paddingBottom: 10,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 6,
  },
  chip: {
    minHeight: 36,
    paddingHorizontal: 13,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.ivory,
    justifyContent: 'center',
  },
  chipActive: {
    backgroundColor: COLORS.burgundy,
    borderColor: COLORS.burgundy,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.espresso,
  },
  chipTextActive: {
    color: COLORS.white,
    fontWeight: '600',
  },
  packingActionRow: {
    marginBottom: 10,
  },
  wardrobeAddBtn: {
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.burgundy,
    backgroundColor: COLORS.ivory,
    justifyContent: 'center',
    alignItems: 'center',
  },
  wardrobeAddBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.burgundy,
  },
  customInputRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  customInput: {
    flex: 1,
    minHeight: 44,
    backgroundColor: COLORS.ivory,
    borderWidth: 1,
    borderColor: COLORS.sand,
    borderRadius: 12,
    paddingHorizontal: 12,
    fontSize: 13,
    color: COLORS.charcoal,
  },
  customAddBtn: {
    minHeight: 44,
    minWidth: 64,
    borderRadius: 12,
    backgroundColor: COLORS.espresso,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 14,
  },
  customAddBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.white,
  },
  packingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.ivory,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.sand,
    paddingVertical: 10,
    paddingHorizontal: 8,
    marginBottom: 8,
    gap: 8,
  },
  checkboxHitTarget: {
    width: 44,
    height: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  checkboxBox: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: COLORS.espresso,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.white,
  },
  checkboxBoxChecked: {
    backgroundColor: COLORS.burgundy,
    borderColor: COLORS.burgundy,
  },
  checkboxTick: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.white,
  },
  rowThumbWrap: {
    width: 44,
    height: 44,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: COLORS.imageBg,
  },
  rowThumb: {
    width: '100%',
    height: '100%',
  },
  rowThumbFallback: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  rowThumbFallbackText: {
    fontSize: 16,
    color: COLORS.espressoMuted,
    fontWeight: '700',
  },
  rowContent: {
    flex: 1,
  },
  rowTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.charcoal,
  },
  rowTitlePacked: {
    textDecorationLine: 'line-through',
    color: COLORS.espressoMuted,
  },
  rowTitleMissing: {
    color: COLORS.warning,
    fontStyle: 'italic',
  },
  rowCategoryMeta: {
    fontSize: 11,
    color: COLORS.espressoMuted,
    marginTop: 2,
  },
  rowReason: {
    fontSize: 11,
    color: COLORS.espresso,
    marginTop: 3,
    lineHeight: 15,
  },
  rowDestTags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    marginTop: 4,
  },
  rowDestTag: {
    backgroundColor: COLORS.surface,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  rowDestTagText: {
    fontSize: 10,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  removeItemBtn: {
    width: 44,
    height: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  removeItemBtnText: {
    fontSize: 22,
    color: COLORS.espressoMuted,
    lineHeight: 24,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: COLORS.overlay,
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: COLORS.ivory,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderTopWidth: 1,
    borderColor: COLORS.sand,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: Platform.OS === 'ios' ? 34 : 20,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  modalTitle: {
    fontFamily: SERIF_FONT,
    fontSize: 20,
    color: COLORS.charcoal,
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.espresso,
    textTransform: 'uppercase',
    letterSpacing: 0.7,
    marginTop: 10,
    marginBottom: 6,
  },
  textInput: {
    minHeight: 44,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.sand,
    borderRadius: 12,
    paddingHorizontal: 14,
    fontSize: 14,
    color: COLORS.charcoal,
  },
  notesInput: {
    minHeight: 68,
    paddingTop: 10,
    textAlignVertical: 'top',
  },
  lookDestGroup: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.sand,
  },
  lookDestHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 8,
  },
  lookDestHeading: {
    fontFamily: SERIF_FONT,
    fontSize: 16,
    color: COLORS.charcoal,
  },
  lookDestCount: {
    fontSize: 11.5,
    color: COLORS.espressoMuted,
    marginTop: 1,
  },
  lookEmptyBox: {
    backgroundColor: COLORS.ivory,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.sand,
    padding: 14,
  },
  lookCard: {
    backgroundColor: COLORS.ivory,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.sand,
    overflow: 'hidden',
    marginBottom: 12,
  },
  lookCollageFrame: {
    width: '100%',
    height: 196,
    backgroundColor: COLORS.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.sand,
  },
  lookCollageEmpty: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  lookCollageEmptyEyebrow: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.3,
    color: COLORS.espressoMuted,
    marginBottom: 4,
  },
  lookCollageEmptyText: {
    fontFamily: SERIF_FONT,
    fontSize: 15,
    color: COLORS.espresso,
  },
  lookCollageSingleWrap: {
    flex: 1,
    padding: 8,
    backgroundColor: COLORS.surface,
  },
  lookCollageSingle: {
    width: '100%',
    height: '100%',
  },
  lookCollageGrid: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  lookCollageCell: {
    width: '50%',
    height: '50%',
    padding: 5,
    backgroundColor: COLORS.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    position: 'relative',
  },
  lookCollageCellHalf: {
    height: '100%',
  },
  lookCollageCellPress: {
    width: '100%',
    height: '100%',
  },
  lookCollageCellImg: {
    width: '100%',
    height: '100%',
  },
  lookCollagePlaceholder: {
    flex: 1,
    backgroundColor: COLORS.imageBg,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 8,
  },
  lookCollagePlaceholderText: {
    fontSize: 11,
    color: COLORS.espressoMuted,
    textAlign: 'center',
  },
  lookCollageOverflowBadge: {
    position: 'absolute',
    right: 8,
    bottom: 8,
    backgroundColor: 'rgba(37, 37, 37, 0.78)',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  lookCollageOverflowText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.white,
  },
  lookCardBody: {
    padding: 13,
  },
  lookCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  lookName: {
    fontFamily: SERIF_FONT,
    fontSize: 17,
    color: COLORS.charcoal,
  },
  lookMetaLine: {
    fontSize: 11.5,
    color: COLORS.espressoMuted,
    marginTop: 2,
  },
  lookActionsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  lookNoteText: {
    fontSize: 12,
    color: COLORS.espresso,
    fontStyle: 'italic',
    marginTop: 6,
  },
  lookGarmentsList: {
    marginTop: 10,
    gap: 8,
  },
  lookGarmentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  lookThumbWrap: {
    width: 40,
    height: 40,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: COLORS.imageBg,
  },
  lookGarmentTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.charcoal,
  },
  lookGarmentCategory: {
    fontSize: 11,
    color: COLORS.espressoMuted,
    marginTop: 1,
  },
  lookGarmentStatus: {
    fontSize: 11,
    color: COLORS.espresso,
    marginTop: 1,
  },
  lookGarmentStatusWarning: {
    color: COLORS.warning,
    fontWeight: '600',
  },
  lookPieceActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  reAddBtn: {
    minHeight: 44,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.burgundy,
    backgroundColor: COLORS.surface,
    justifyContent: 'center',
    alignItems: 'center',
  },
  reAddBtnText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: COLORS.burgundy,
  },
  replacePieceBtn: {
    minHeight: 44,
    minWidth: 68,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.surface,
    justifyContent: 'center',
    alignItems: 'center',
  },
  replacePieceBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  fullPreviewBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(18, 15, 13, 0.94)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  fullPreviewTopBar: {
    position: 'absolute',
    top: Platform.OS === 'ios' ? 54 : 24,
    left: 18,
    right: 18,
    zIndex: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  fullPreviewTitle: {
    fontFamily: SERIF_FONT,
    fontSize: 17,
    color: COLORS.ivory,
  },
  fullPreviewCloseBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(245, 240, 232, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(213, 197, 178, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  fullPreviewCloseBtnPressed: {
    backgroundColor: 'rgba(245, 240, 232, 0.30)',
  },
  fullPreviewCloseText: {
    fontSize: 26,
    lineHeight: 28,
    color: COLORS.ivory,
    fontWeight: '400',
  },
  fullPreviewImageFrame: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  fullPreviewImage: {
    width: '100%',
    height: '100%',
  },
});
