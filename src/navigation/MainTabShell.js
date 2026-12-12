import { useEffect, useRef, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import {
  BackHandler,
  Platform,
  Pressable,
  StatusBar as RNStatusBar,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import AiStylistScreen from '../screens/AiStylistScreen';
import ColorHarmonyScreen from '../screens/ColorHarmonyScreen';
import ColorMatchChallengeScreen from '../screens/ColorMatchChallengeScreen';
import ColorStudioDetailScreen from '../screens/ColorStudioDetailScreen';
import DiscoverScreen from '../screens/DiscoverScreen';
import ExploreStylesScreen from '../screens/ExploreStylesScreen';
import MyWardrobeScreen from '../screens/MyWardrobeScreen';
import NotificationSettingsScreen from '../screens/NotificationSettingsScreen';
import OutfitPlannerScreen from '../screens/OutfitPlannerScreen';
import OutfitStudioScreen from '../screens/OutfitStudioScreen';
import PersonalColorAnalysisScreen from '../screens/PersonalColorAnalysisScreen';
import ProfileScreen from '../screens/ProfileScreen';
import SeasonalPalettesScreen from '../screens/SeasonalPalettesScreen';
import StyleDetailScreen from '../screens/StyleDetailScreen';
import StyleDiaryAlbumScreen from '../screens/StyleDiaryAlbumScreen';
import StyleDiaryDetailScreen from '../screens/StyleDiaryDetailScreen';
import SuitcaseScreen from '../screens/SuitcaseScreen';
import TryDifferentColorsScreen from '../screens/TryDifferentColorsScreen';
import {
  executeSafeExperimentDeletion,
  executeSafeWardrobeDeletion,
} from '../services/imageProcessing/localMediaStore';
import {
  configureLocalNotificationHandler,
  getLocalNotificationPermissionStatus,
  scheduleWeatherAlertLocalNotification,
  setForegroundNotificationsAllowed,
  syncLocalNotifications,
} from '../services/localNotificationService';
import { buildDesiredLocalNotifications } from '../utils/localNotificationPlanner';
import {
  createAvatarProfile,
  updateAvatarProfile,
} from '../utils/avatarProfileModel';
import {
  loadAvatarProfile,
  loadHomeWeatherCache,
  loadJson,
  loadNotificationHistory,
  loadNotificationPreferences,
  loadOutfitPlanner,
  loadPendingWeatherAdvisories,
  loadSavedOutfits,
  loadStyleDiaryEntries,
  loadSuitcaseTrips,
  loadUserStyleProfile,
  loadWardrobeItems,
  loadWeatherLocation,
  normalizeColorSignature,
  sanitizePersonalColorProfile,
  sanitizeRecolorExperiments,
  sanitizeSavedColorMatches,
  sanitizeSavedOutfits,
  sanitizeWardrobeItems,
  saveAvatarProfile,
  saveHomeWeatherCache,
  saveJson,
  saveNotificationHistory,
  saveNotificationPreferences,
  saveOutfitPlanner,
  savePendingWeatherAdvisories,
  saveSavedOutfits,
  saveStyleDiaryEntries,
  saveSuitcaseTrips,
  saveUserStyleProfile,
  saveWardrobeItems,
  saveWeatherLocation,
  STORAGE_KEYS,
} from '../utils/localStorage';
import {
  fetchDestinationWeather,
  OPEN_METEO_MAX_FORECAST_DAYS,
} from '../utils/suitcaseWeatherService';
import {
  buildLocationCacheKey,
  findDestinationsNeedingPlannerForecast,
  hasValidWeatherLocation,
  isHomeWeatherCacheFresh,
} from '../utils/weatherLocationModel';
import {
  preserveLinkedTravelLookTitleOnDelete,
  preserveLinkedTripTravelLookTitlesOnDelete,
  syncCreatedTravelLookToPlanner,
  syncUpdatedTravelLookToPlanner,
} from '../utils/travelLookPlannerSync';
import { createEmptyNotificationHistory } from '../utils/notificationHistoryModel';
import { createDefaultNotificationPreferences } from '../utils/notificationPreferencesModel';
import {
  clearPendingAdvisoriesForEntry,
  enqueueSerialTask,
  evaluateWeatherAlertsForPlannedOutfits,
  executeSerializedWeatherAlternativeApply,
  keepOriginalPlannedOutfit,
  mergePendingAdvisories,
  validateRestoredWeatherAdvisories,
} from '../utils/weatherOutfitAdvisor';
import {
  addStyleDiaryEntry,
  createEmptyStyleDiaryState,
  deleteStyleDiaryEntry,
  updateStyleDiaryEntry,
  validateAndNormalizeStyleDiaryState,
} from '../utils/styleDiaryModel';
import {
  createOutfit,
  toggleOutfitFavorite,
  updateOutfit,
} from '../utils/outfitModel';
import {
  addOutfitToDate,
  createEmptyOutfitPlanner,
  hasOutfitPlannedOnDate,
  removeOutfitFromDate,
  replacePlannedOutfit,
  updatePlannedEntry,
} from '../utils/outfitPlannerModel';
import {
  addCustomItemToTrip,
  addDestination,
  addWardrobeItemToTrip,
  createEmptySuitcaseState,
  createTravelLook,
  createTrip,
  deleteTravelLook,
  deleteTrip,
  mergeSuggestedPackingItems,
  normalizeWeatherSnapshot,
  removeDestination,
  removePackingItem,
  reorderDestinations,
  setTripLuggageSize,
  togglePackingItemPacked,
  updateDestination,
  updateTravelLook,
  updateTrip,
} from '../utils/suitcaseModel';
import {
  createUserStyleProfile,
  updateUserStyleProfile,
} from '../utils/userStyleProfileModel';
import {
  createWardrobeItem,
  toggleWardrobeItemFavorite,
  updateWardrobeItem,
} from '../utils/wardrobeModel';
import { buildReplacedWardrobeAssetTarget } from '../utils/wardrobeFormHelper';

const COLORS = {
  ivory: '#F5F0E8',
  sand: '#D5C5B2',
  espresso: '#604638',
  espressoMuted: 'rgba(96, 70, 56, 0.54)',
  burgundy: '#792F3D',
  burgundySoft: 'rgba(121, 47, 61, 0.90)',
  white: '#FFFFFF',
  charcoal: '#252525',
  guestBadgeBg: 'rgba(213, 197, 178, 0.28)',
  tabPressed: 'rgba(213, 197, 178, 0.24)',
};

const SERIF_FONT = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia, serif',
});

const TABS = [
  { key: 'discover', label: 'Discover' },
  { key: 'wardrobe', label: 'My Wardrobe' },
  { key: 'studio', label: 'Outfit Studio' },
  { key: 'planner', label: 'Outfit Planner' },
  { key: 'profile', label: 'Profile' },
];

function TabIcon({ name, color }) {
  if (name === 'discover') {
    return (
      <View style={iconStyles.box}>
        <View style={[iconStyles.compassRing, { borderColor: color }]}>
          <View style={[iconStyles.compassDiamond, { borderColor: color }]} />
        </View>
      </View>
    );
  }

  if (name === 'wardrobe') {
    return (
      <View style={iconStyles.box}>
        <View style={[iconStyles.wardrobeFrame, { borderColor: color }]}>
          <View style={[iconStyles.wardrobeDivider, { backgroundColor: color }]} />
        </View>
      </View>
    );
  }

  if (name === 'studio') {
    return (
      <View style={iconStyles.studioBox}>
        {/* Primary 4-point sparkle */}
        <View style={iconStyles.sparkleMain}>
          <View style={[iconStyles.sparkleMainV, { backgroundColor: color }]} />
          <View style={[iconStyles.sparkleMainH, { backgroundColor: color }]} />
          <View style={[iconStyles.sparkleMainCore, { backgroundColor: color }]} />
        </View>

        {/* Secondary top-right mini sparkle */}
        <View style={iconStyles.sparkleSmall}>
          <View style={[iconStyles.sparkleSmallV, { backgroundColor: color }]} />
          <View style={[iconStyles.sparkleSmallH, { backgroundColor: color }]} />
        </View>

        {/* Subtle bottom-right glint dot */}
        <View style={[iconStyles.sparkleDot, { backgroundColor: color }]} />
      </View>
    );
  }

  if (name === 'planner') {
    return (
      <View style={iconStyles.box}>
        <View style={iconStyles.calendarHooks}>
          <View style={[iconStyles.calendarHook, { backgroundColor: color }]} />
          <View style={[iconStyles.calendarHook, { backgroundColor: color }]} />
        </View>
        <View style={[iconStyles.calendarBody, { borderColor: color }]}>
          <View style={[iconStyles.calendarBar, { backgroundColor: color }]} />
        </View>
      </View>
    );
  }

  return (
    <View style={iconStyles.box}>
      <View style={[iconStyles.profileHead, { borderColor: color }]} />
      <View style={[iconStyles.profileShoulders, { borderColor: color }]} />
    </View>
  );
}

export default function MainTabShell({
  activeTab,
  onSelectTab,
  isGuest,
  onNavigateToCreateAccount,
  onNavigateToSignIn,
  onReturnToWelcome,
}) {
  const { width, height } = useWindowDimensions();
  const isCompactScreen = width < 360 || height < 720;

  const [discoverRoute, setDiscoverRoute] = useState({ screen: 'home' });
  const [wardrobeRoute, setWardrobeRoute] = useState({ screen: 'home' });
  const [profileRoute, setProfileRoute] = useState({ screen: 'profile' });
  const [selectedStudioStyle, setSelectedStudioStyle] = useState(null);
  const [savedColorMatches, setSavedColorMatches] = useState([]);
  const [personalColorProfile, setPersonalColorProfile] = useState(null);
  const [savedRecolorExperiments, setSavedRecolorExperiments] = useState([]);
  const [wardrobeItems, setWardrobeItems] = useState([]);
  const [savedOutfits, setSavedOutfits] = useState([]);
  const [avatarProfile, setAvatarProfile] = useState(null);
  const [userStyleProfile, setUserStyleProfile] = useState(() =>
    createUserStyleProfile()
  );
  const [outfitPlanner, setOutfitPlanner] = useState(() =>
    createEmptyOutfitPlanner()
  );
  const [plannerSection, setPlannerSection] = useState('weekly');
  const [suitcaseState, setSuitcaseState] = useState(() =>
    createEmptySuitcaseState()
  );
  const [styleDiaryState, setStyleDiaryState] = useState(() =>
    createEmptyStyleDiaryState()
  );
  const [pendingWeatherOutfitAlerts, setPendingWeatherOutfitAlertsState] = useState(
    []
  );
  const [notificationPreferences, setNotificationPreferences] = useState(() =>
    createDefaultNotificationPreferences()
  );
  const [notificationPermission, setNotificationPermission] = useState({
    status: 'undetermined',
    granted: false,
    canAskAgain: true,
  });
  const [notificationsReadyToSync, setNotificationsReadyToSync] = useState(false);
  const [weatherLocation, setWeatherLocation] = useState(null);
  const [homeWeatherSnapshot, setHomeWeatherSnapshot] = useState(null);
  const [homeWeatherLoading, setHomeWeatherLoading] = useState(false);
  const [homeWeatherError, setHomeWeatherError] = useState('');
  const homeWeatherCacheRef = useRef(null);
  const hasSavedWeatherLocationInSessionRef = useRef(false);
  const homeWeatherInFlightKeyRef = useRef(null);
  const tripDestWeatherInFlightRef = useRef(new Set());
  const tripDestWeatherLastAttemptRef = useRef(new Map());
  const notificationPreferencesRef = useRef(notificationPreferences);
  const notificationPermissionRef = useRef(notificationPermission);
  const hasSavedNotificationPreferencesInSessionRef = useRef(false);
  const notificationPreferencesWriteQueueRef = useRef(Promise.resolve());
  const notificationSyncQueueRef = useRef(Promise.resolve());
  const savedRecolorExperimentsRef = useRef([]);
  const wardrobeItemsRef = useRef([]);
  const savedOutfitsRef = useRef([]);
  const avatarProfileRef = useRef(null);
  const userStyleProfileRef = useRef(userStyleProfile);
  const outfitPlannerRef = useRef(outfitPlanner);
  const suitcaseStateRef = useRef(suitcaseState);
  const styleDiaryStateRef = useRef(styleDiaryState);
  const notificationHistoryRef = useRef(createEmptyNotificationHistory());
  const hasSavedNotificationHistoryInSessionRef = useRef(false);
  const notificationHistoryWriteQueueRef = useRef(Promise.resolve());
  const pendingAdvisoriesRef = useRef([]);
  const pendingAdvisoriesWriteQueueRef = useRef(Promise.resolve());
  const hasHydratedWardrobeRef = useRef(false);
  const hasHydratedOutfitsRef = useRef(false);
  const hasHydratedStyleDiaryRef = useRef(false);
  const hasSavedAvatarProfileInSessionRef = useRef(false);
  const hasSavedUserStyleProfileInSessionRef = useRef(false);
  const hasSavedOutfitPlannerInSessionRef = useRef(false);
  const hasSavedSuitcaseInSessionRef = useRef(false);
  const writeQueueRef = useRef(Promise.resolve());
  const profileWriteQueueRef = useRef(Promise.resolve());
  const recolorWriteQueueRef = useRef(Promise.resolve());
  const wardrobeWriteQueueRef = useRef(Promise.resolve());
  const outfitsWriteQueueRef = useRef(Promise.resolve());
  const avatarWriteQueueRef = useRef(Promise.resolve());
  const userStyleWriteQueueRef = useRef(Promise.resolve());
  const outfitPlannerWriteQueueRef = useRef(Promise.resolve());
  const suitcaseWriteQueueRef = useRef(Promise.resolve());
  const styleDiaryWriteQueueRef = useRef(Promise.resolve());
  const deletedIdsRef = useRef(new Set());
  const deletedRecolorIdsRef = useRef(new Set());
  const deletedWardrobeIdsRef = useRef(new Set());
  const mutatedWardrobeIdsRef = useRef(new Set());
  const deletedOutfitIdsRef = useRef(new Set());
  const mutatedOutfitIdsRef = useRef(new Set());
  const deletedStyleDiaryIdsRef = useRef(new Set());
  const mutatedStyleDiaryIdsRef = useRef(new Set());
  const hasSavedProfileInSessionRef = useRef(false);

  const persistColorMatches = (nextEntries) => {
    writeQueueRef.current = writeQueueRef.current.then(() =>
      saveJson(STORAGE_KEYS.SAVED_COLOR_MATCHES, nextEntries)
    );
  };

  const persistPersonalColorProfile = (nextProfile) => {
    profileWriteQueueRef.current = profileWriteQueueRef.current.then(() =>
      saveJson(STORAGE_KEYS.PERSONAL_COLOR_PROFILE, nextProfile)
    );
  };

  const persistRecolorExperiments = (nextEntries) => {
    recolorWriteQueueRef.current = recolorWriteQueueRef.current
      .catch(() => undefined)
      .then(() => saveJson(STORAGE_KEYS.RECOLOR_EXPERIMENTS, nextEntries))
      .catch(() => false);
  };

  /**
   * Serializes Try Different Colors experiment mutations through recolorWriteQueueRef
   * so concurrent writes never overwrite one another and failed writes never poison
   * the queue. Commits ref + React state and returns { ok: true } ONLY after
   * saveJson() confirms persistence success.
   */
  const runSerializedRecolorMutation = (mutateFn) => {
    const task = recolorWriteQueueRef.current
      .catch(() => undefined)
      .then(async () => {
        const prevList = savedRecolorExperimentsRef.current;
        const mutation = mutateFn(prevList);
        if (!mutation || !mutation.ok || !Array.isArray(mutation.next)) {
          return {
            ok: false,
            error:
              (mutation && mutation.error) ||
              'Could not update saved experiments.',
          };
        }

        let persisted = false;
        try {
          persisted = await saveJson(
            STORAGE_KEYS.RECOLOR_EXPERIMENTS,
            mutation.next
          );
        } catch {
          persisted = false;
        }

        if (!persisted) {
          return {
            ok: false,
            error:
              'Could not save experiment to device storage. Please try again.',
          };
        }

        if (typeof mutation.onPersisted === 'function') {
          mutation.onPersisted();
        }
        savedRecolorExperimentsRef.current = mutation.next;
        setSavedRecolorExperiments(mutation.next);

        return mutation.entry
          ? { ok: true, entry: mutation.entry }
          : { ok: true };
      });

    recolorWriteQueueRef.current = task.catch(() => undefined);
    return task;
  };

  const persistWardrobeItems = (nextItems) => {
    wardrobeWriteQueueRef.current = wardrobeWriteQueueRef.current
      .then(() => saveWardrobeItems(nextItems))
      .catch(() => false);
  };

  const persistSavedOutfits = (nextOutfits) => {
    outfitsWriteQueueRef.current = outfitsWriteQueueRef.current
      .then(() => saveSavedOutfits(nextOutfits))
      .catch(() => false);
  };

  const persistAvatarProfile = (nextProfile) => {
    avatarWriteQueueRef.current = avatarWriteQueueRef.current
      .then(() => saveAvatarProfile(nextProfile))
      .catch(() => false);
  };

  const persistUserStyleProfile = (nextProfile) => {
    userStyleWriteQueueRef.current = userStyleWriteQueueRef.current
      .then(() => saveUserStyleProfile(nextProfile))
      .catch(() => false);
  };

  const persistOutfitPlanner = (nextPlanner) => {
    outfitPlannerWriteQueueRef.current = outfitPlannerWriteQueueRef.current
      .then(() => saveOutfitPlanner(nextPlanner))
      .catch(() => false);
  };

  const persistSuitcaseState = (nextSuitcase) => {
    suitcaseWriteQueueRef.current = suitcaseWriteQueueRef.current
      .then(() => saveSuitcaseTrips(nextSuitcase))
      .catch(() => false);
  };

  const commitSuitcaseState = (nextSuitcase) => {
    hasSavedSuitcaseInSessionRef.current = true;
    suitcaseStateRef.current = nextSuitcase;
    setSuitcaseState(nextSuitcase);
    persistSuitcaseState(nextSuitcase);
  };

  /**
   * Serializes Style Diary metadata mutations through styleDiaryWriteQueueRef so
   * concurrent writes never overwrite one another and failed operations cannot
   * poison the queue. Commits ref + React state and returns { ok: true } ONLY
   * after saveStyleDiaryEntries() confirms persistence success.
   * MainTabShell never deletes Style Diary media files (owned by the modals).
   */
  const runSerializedStyleDiaryMutation = (mutateFn) => {
    const task = styleDiaryWriteQueueRef.current
      .catch(() => undefined)
      .then(async () => {
        const prevState = styleDiaryStateRef.current;
        const mutation = mutateFn(prevState);
        if (!mutation || !mutation.ok || !mutation.state) {
          return {
            ok: false,
            error:
              (mutation && mutation.error) ||
              'Could not update My Style Diary.',
          };
        }

        let persisted = false;
        try {
          persisted = await saveStyleDiaryEntries(mutation.state);
        } catch {
          persisted = false;
        }

        if (!persisted) {
          return {
            ok: false,
            error:
              'Could not save My Style Diary to device storage. Please try again.',
          };
        }

        if (typeof mutation.onPersisted === 'function') {
          mutation.onPersisted();
        }
        styleDiaryStateRef.current = mutation.state;
        setStyleDiaryState(mutation.state);

        return mutation.entry
          ? { ok: true, entry: mutation.entry }
          : { ok: true };
      });

    styleDiaryWriteQueueRef.current = task.catch(() => undefined);
    return task;
  };

  const handleCreateStyleDiaryEntry = (entry) =>
    runSerializedStyleDiaryMutation((prevState) => {
      if (
        entry &&
        typeof entry.id === 'string' &&
        prevState.entries.some((item) => item && item.id === entry.id)
      ) {
        return {
          ok: false,
          error: 'This outfit entry is already saved in My Style Diary.',
        };
      }

      const result = addStyleDiaryEntry(prevState, entry);
      if (!result.ok || !result.entry) {
        return {
          ok: false,
          error: result.error || 'Could not add outfit photo.',
        };
      }

      return {
        ok: true,
        state: result.state,
        entry: result.entry,
        onPersisted: () => {
          if (!hasHydratedStyleDiaryRef.current) {
            deletedStyleDiaryIdsRef.current.delete(result.entry.id);
            mutatedStyleDiaryIdsRef.current.add(result.entry.id);
          }
        },
      };
    });

  const handleUpdateStyleDiaryEntry = (entry) =>
    runSerializedStyleDiaryMutation((prevState) => {
      if (!entry || typeof entry.id !== 'string' || !entry.id.trim()) {
        return { ok: false, error: 'Outfit entry ID is required.' };
      }

      const patch = {
        title: entry.title,
        wornDate: entry.wornDate,
        note: entry.note,
        imageUri: entry.imageUri,
        thumbnailUri: entry.thumbnailUri,
        width: entry.width,
        height: entry.height,
        sourceType: entry.sourceType,
      };

      const result = updateStyleDiaryEntry(prevState, entry.id, patch);
      if (!result.ok || !result.entry) {
        return {
          ok: false,
          error: result.error || 'Could not update outfit entry.',
        };
      }

      return {
        ok: true,
        state: result.state,
        entry: result.entry,
        onPersisted: () => {
          if (!hasHydratedStyleDiaryRef.current) {
            deletedStyleDiaryIdsRef.current.delete(result.entry.id);
            mutatedStyleDiaryIdsRef.current.add(result.entry.id);
          }
        },
      };
    });

  const handleDeleteStyleDiaryEntry = (entry) =>
    runSerializedStyleDiaryMutation((prevState) => {
      const targetId =
        typeof entry === 'string'
          ? entry
          : entry && typeof entry.id === 'string'
            ? entry.id
            : '';

      if (!targetId.trim()) {
        return { ok: false, error: 'Outfit entry ID is required.' };
      }

      const result = deleteStyleDiaryEntry(prevState, targetId);
      if (!result.ok) {
        return { ok: false, error: 'Style Diary entry not found.' };
      }

      return {
        ok: true,
        state: result.state,
        onPersisted: () => {
          if (!hasHydratedStyleDiaryRef.current) {
            deletedStyleDiaryIdsRef.current.add(targetId);
            mutatedStyleDiaryIdsRef.current.delete(targetId);
          }
        },
      };
    });

  useEffect(() => {
    let isMounted = true;

    async function hydrateSavedColorMatches() {
      const stored = await loadJson(STORAGE_KEYS.SAVED_COLOR_MATCHES, []);
      const restored = sanitizeSavedColorMatches(stored);
      if (!isMounted) {
        return;
      }

      setSavedColorMatches((current) => {
        // Merge any combinations saved before hydration finished while respecting deletions.
        const filteredRestored = restored.filter(
          (item) => !deletedIdsRef.current.has(item.id)
        );
        const merged = sanitizeSavedColorMatches([
          ...current,
          ...filteredRestored,
        ]);
        if (current.length > 0 || deletedIdsRef.current.size > 0) {
          persistColorMatches(merged);
        }
        return merged;
      });
    }

    async function hydratePersonalColorProfile() {
      const storedProfile = await loadJson(
        STORAGE_KEYS.PERSONAL_COLOR_PROFILE,
        null
      );
      const restoredProfile = sanitizePersonalColorProfile(storedProfile);
      if (!isMounted || hasSavedProfileInSessionRef.current) {
        return;
      }
      if (restoredProfile) {
        setPersonalColorProfile(restoredProfile);
      }
    }

    async function hydrateRecolorExperiments() {
      const storedRecolors = await loadJson(
        STORAGE_KEYS.RECOLOR_EXPERIMENTS,
        []
      );
      const restoredRecolors = sanitizeRecolorExperiments(storedRecolors);
      if (!isMounted) {
        return;
      }
      setSavedRecolorExperiments((current) => {
        const filtered = restoredRecolors.filter(
          (item) => !deletedRecolorIdsRef.current.has(item.id)
        );
        const merged = sanitizeRecolorExperiments([...current, ...filtered]);
        savedRecolorExperimentsRef.current = merged;
        if (current.length > 0 || deletedRecolorIdsRef.current.size > 0) {
          persistRecolorExperiments(merged);
        }
        return merged;
      });
    }

    async function hydrateWardrobeItems() {
      const restoredWardrobe = await loadWardrobeItems();
      if (!isMounted) {
        return;
      }
      const current = wardrobeItemsRef.current;
      const currentIds = new Set(current.map((item) => item.id));
      const filteredRestored = restoredWardrobe.filter(
        (item) =>
          !deletedWardrobeIdsRef.current.has(item.id) &&
          !mutatedWardrobeIdsRef.current.has(item.id) &&
          !currentIds.has(item.id)
      );
      const merged = sanitizeWardrobeItems([...current, ...filteredRestored]);
      const hadPreHydrationMutations =
        current.length > 0 ||
        deletedWardrobeIdsRef.current.size > 0 ||
        mutatedWardrobeIdsRef.current.size > 0;

      wardrobeItemsRef.current = merged;
      hasHydratedWardrobeRef.current = true;
      deletedWardrobeIdsRef.current.clear();
      mutatedWardrobeIdsRef.current.clear();

      setWardrobeItems(merged);
      if (hadPreHydrationMutations) {
        persistWardrobeItems(merged);
      }
    }

    async function hydrateSavedOutfits() {
      const restoredOutfits = await loadSavedOutfits();
      if (!isMounted) {
        return;
      }
      const current = savedOutfitsRef.current;
      const currentIds = new Set(current.map((item) => item.id));
      const filteredRestored = restoredOutfits.filter(
        (item) =>
          !deletedOutfitIdsRef.current.has(item.id) &&
          !mutatedOutfitIdsRef.current.has(item.id) &&
          !currentIds.has(item.id)
      );
      const merged = sanitizeSavedOutfits([...current, ...filteredRestored]);
      const hadPreHydrationMutations =
        current.length > 0 ||
        deletedOutfitIdsRef.current.size > 0 ||
        mutatedOutfitIdsRef.current.size > 0;

      savedOutfitsRef.current = merged;
      hasHydratedOutfitsRef.current = true;
      deletedOutfitIdsRef.current.clear();
      mutatedOutfitIdsRef.current.clear();

      setSavedOutfits(merged);
      if (hadPreHydrationMutations) {
        persistSavedOutfits(merged);
      }
    }

    async function hydrateAvatarProfile() {
      const restoredAvatar = await loadAvatarProfile();
      if (!isMounted || hasSavedAvatarProfileInSessionRef.current) {
        return;
      }
      if (restoredAvatar) {
        avatarProfileRef.current = restoredAvatar;
        setAvatarProfile(restoredAvatar);
      }
    }

    async function hydrateUserStyleProfile() {
      const restoredStyleProfile = await loadUserStyleProfile();
      if (!isMounted || hasSavedUserStyleProfileInSessionRef.current) {
        return;
      }
      if (restoredStyleProfile) {
        userStyleProfileRef.current = restoredStyleProfile;
        setUserStyleProfile(restoredStyleProfile);
      }
    }

    async function hydrateOutfitPlanner() {
      const restoredPlanner = await loadOutfitPlanner();
      if (!isMounted || hasSavedOutfitPlannerInSessionRef.current) {
        return;
      }
      if (restoredPlanner) {
        outfitPlannerRef.current = restoredPlanner;
        setOutfitPlanner(restoredPlanner);
      }
    }

    async function hydrateSuitcaseTrips() {
      const restoredSuitcase = await loadSuitcaseTrips();
      if (!isMounted || hasSavedSuitcaseInSessionRef.current) {
        return;
      }
      if (restoredSuitcase) {
        suitcaseStateRef.current = restoredSuitcase;
        setSuitcaseState(restoredSuitcase);
      }
    }

    async function hydrateStyleDiaryEntries() {
      let restoredState = null;
      try {
        restoredState = await loadStyleDiaryEntries();
      } catch {
        restoredState = null;
      }
      if (!isMounted) {
        return;
      }

      const mergeTask = styleDiaryWriteQueueRef.current
        .catch(() => undefined)
        .then(async () => {
          if (!isMounted) {
            return;
          }
          const currentEntries = Array.isArray(styleDiaryStateRef.current.entries)
            ? styleDiaryStateRef.current.entries
            : [];
          const restoredEntries =
            restoredState && Array.isArray(restoredState.entries)
              ? restoredState.entries
              : [];

          const currentIds = new Set(currentEntries.map((item) => item.id));
          const filteredRestored = restoredEntries.filter(
            (item) =>
              item &&
              !deletedStyleDiaryIdsRef.current.has(item.id) &&
              !mutatedStyleDiaryIdsRef.current.has(item.id) &&
              !currentIds.has(item.id)
          );

          const normalized = validateAndNormalizeStyleDiaryState(
            {
              schemaVersion: 1,
              entries: [...currentEntries, ...filteredRestored],
            },
            { defaultTimestamp: false }
          );
          const mergedState =
            normalized.valid && normalized.state
              ? normalized.state
              : createEmptyStyleDiaryState();

          const hadPreHydrationMutations =
            currentEntries.length > 0 ||
            deletedStyleDiaryIdsRef.current.size > 0 ||
            mutatedStyleDiaryIdsRef.current.size > 0;

          styleDiaryStateRef.current = mergedState;
          hasHydratedStyleDiaryRef.current = true;
          deletedStyleDiaryIdsRef.current.clear();
          mutatedStyleDiaryIdsRef.current.clear();

          setStyleDiaryState(mergedState);
          if (hadPreHydrationMutations) {
            try {
              await saveStyleDiaryEntries(mergedState);
            } catch {
              // Keep in-memory state intact; next mutation will retry persistence.
            }
          }
        });

      styleDiaryWriteQueueRef.current = mergeTask.catch(() => undefined);
    }

    async function hydrateNotificationHistory() {
      const restoredHistory = await loadNotificationHistory();
      if (!isMounted || hasSavedNotificationHistoryInSessionRef.current) {
        return;
      }
      if (restoredHistory) {
        notificationHistoryRef.current = restoredHistory;
      }
    }

    async function hydrateNotificationPreferences() {
      const restoredPrefs = await loadNotificationPreferences();
      if (!isMounted || hasSavedNotificationPreferencesInSessionRef.current) {
        return;
      }
      if (restoredPrefs) {
        notificationPreferencesRef.current = restoredPrefs;
        setNotificationPreferences(restoredPrefs);
      }
    }

    async function hydrateWeatherLocationAndCache() {
      const [restoredLoc, restoredCache] = await Promise.all([
        loadWeatherLocation(),
        loadHomeWeatherCache(),
      ]);
      if (!isMounted) {
        return;
      }
      if (restoredCache) {
        homeWeatherCacheRef.current = restoredCache;
      }
      if (!hasSavedWeatherLocationInSessionRef.current && restoredLoc) {
        setWeatherLocation(restoredLoc);
        if (
          restoredCache &&
          restoredCache.locationKey === buildLocationCacheKey(restoredLoc)
        ) {
          setHomeWeatherSnapshot(restoredCache.snapshot);
        }
      }
    }

    async function hydratePendingWeatherAdvisories() {
      let stored = null;
      try {
        stored = await loadPendingWeatherAdvisories();
      } catch {
        stored = null;
      }
      if (!isMounted || !stored) {
        return;
      }
      // Runs only after Planner, Suitcase, history, outfits and wardrobe have
      // hydrated (see Promise.allSettled below); validates against live refs.
      const { valid } = validateRestoredWeatherAdvisories({
        advisories: stored.advisories,
        outfitPlanner: outfitPlannerRef.current,
        trips: suitcaseStateRef.current?.trips || [],
        notificationHistory: notificationHistoryRef.current,
        wardrobeItems: hasHydratedWardrobeRef.current
          ? wardrobeItemsRef.current
          : null,
      });
      // In-session advisories (newer) win over restored ones; handled events
      // are already excluded because their decisions are in notification history.
      updatePendingAdvisories((current) =>
        mergePendingAdvisories(valid, current)
      );
    }

    hydrateSavedColorMatches();
    hydratePersonalColorProfile();
    hydrateRecolorExperiments();
    const hydrationTasks = [
      hydrateWardrobeItems(),
      hydrateSavedOutfits(),
      hydrateOutfitPlanner(),
      hydrateSuitcaseTrips(),
      hydrateNotificationHistory(),
    ];
    hydrateAvatarProfile();
    hydrateUserStyleProfile();
    hydrateStyleDiaryEntries();
    hydrateWeatherLocationAndCache();
    configureLocalNotificationHandler();
    const prefTask = hydrateNotificationPreferences();
    const permTask = getLocalNotificationPermissionStatus().then((perm) => {
      if (!isMounted) return;
      notificationPermissionRef.current = perm;
      setNotificationPermission(perm);
    });
    Promise.allSettled([...hydrationTasks, prefTask, permTask]).then(() => {
      hydratePendingWeatherAdvisories();
      if (isMounted) {
        setNotificationsReadyToSync(true);
      }
    });
    return () => {
      isMounted = false;
    };
  }, []);

  // Keep foreground notification display consistent with user preferences & OS permission.
  useEffect(() => {
    setForegroundNotificationsAllowed(
      Boolean(notificationPreferences?.enabled && notificationPermission?.granted)
    );
  }, [notificationPreferences?.enabled, notificationPermission?.granted]);

  // Fetch 16-day Open-Meteo daily forecast for the saved Profile weather location
  // with local cache reuse (avoids duplicate calls for the same location & period).
  useEffect(() => {
    if (!hasValidWeatherLocation(weatherLocation)) {
      return;
    }
    const cacheKey = buildLocationCacheKey(weatherLocation);
    if (!cacheKey) {
      return;
    }
    if (isHomeWeatherCacheFresh(homeWeatherCacheRef.current, weatherLocation)) {
      setHomeWeatherSnapshot(homeWeatherCacheRef.current.snapshot);
      setHomeWeatherError('');
      return;
    }
    if (homeWeatherInFlightKeyRef.current === cacheKey) {
      return;
    }

    let cancelled = false;
    homeWeatherInFlightKeyRef.current = cacheKey;
    setHomeWeatherLoading(true);
    setHomeWeatherError('');

    const today = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const toDateKey = (d) =>
      `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const endDate = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() + (OPEN_METEO_MAX_FORECAST_DAYS - 1),
      12,
      0,
      0,
      0
    );

    fetchDestinationWeather({
      destinationId: 'home-location',
      destinationName: weatherLocation.label,
      latitude: weatherLocation.latitude,
      longitude: weatherLocation.longitude,
      arrivalDate: toDateKey(today),
      departureDate: toDateKey(endDate),
    })
      .then(async (res) => {
        if (cancelled) return;
        if (res && res.ok && res.snapshot) {
          homeWeatherCacheRef.current = {
            locationKey: cacheKey,
            snapshot: res.snapshot,
          };
          setHomeWeatherSnapshot(res.snapshot);
          setHomeWeatherError('');
          await saveHomeWeatherCache(weatherLocation, res.snapshot).catch(
            () => false
          );
        } else {
          setHomeWeatherError(
            res?.error || 'Could not load the daily forecast right now.'
          );
        }
      })
      .catch(() => {
        if (!cancelled) {
          setHomeWeatherError('Could not load the daily forecast right now.');
        }
      })
      .finally(() => {
        if (homeWeatherInFlightKeyRef.current === cacheKey) {
          homeWeatherInFlightKeyRef.current = null;
        }
        if (!cancelled) {
          setHomeWeatherLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [weatherLocation]);

  const handleSaveWeatherLocation = async (nextLocation) => {
    const ok = await saveWeatherLocation(nextLocation).catch(() => false);
    if (ok) {
      hasSavedWeatherLocationInSessionRef.current = true;
      const nextKey = buildLocationCacheKey(nextLocation);
      if (homeWeatherCacheRef.current?.locationKey !== nextKey) {
        homeWeatherCacheRef.current = null;
        setHomeWeatherSnapshot(null);
      }
      setHomeWeatherError('');
      setWeatherLocation(nextLocation);
    }
    return ok;
  };

  // Automatically refreshes missing/stale Suitcase destination forecasts for
  // visible Outfit Planner dates inside the 16-day Open-Meteo window.
  // Deduplicates concurrent requests and throttles retries after failures.
  const handleEnsurePlannerTripWeather = async (dateKeys) => {
    const trips = suitcaseStateRef.current?.trips || [];
    const nowMs = Date.now();
    const candidates = findDestinationsNeedingPlannerForecast(trips, dateKeys, {
      nowMs,
    });
    const toFetch = candidates.filter(({ tripId, destination }) => {
      const key = `${tripId}:${destination.destinationId}`;
      if (tripDestWeatherInFlightRef.current.has(key)) {
        return false;
      }
      const lastAttempt = tripDestWeatherLastAttemptRef.current.get(key) || 0;
      if (nowMs - lastAttempt < 10 * 60 * 1000) {
        return false;
      }
      return true;
    });
    if (toFetch.length === 0) {
      return;
    }

    for (const { tripId, destination } of toFetch) {
      const key = `${tripId}:${destination.destinationId}`;
      tripDestWeatherInFlightRef.current.add(key);
      tripDestWeatherLastAttemptRef.current.set(key, nowMs);
    }

    try {
      const settled = await Promise.allSettled(
        toFetch.map(({ destination }) => fetchDestinationWeather(destination))
      );
      const updatesByTripId = new Map();
      settled.forEach((outcome, idx) => {
        const { tripId, destination } = toFetch[idx];
        const key = `${tripId}:${destination.destinationId}`;
        tripDestWeatherInFlightRef.current.delete(key);
        if (
          outcome.status === 'fulfilled' &&
          outcome.value?.ok &&
          outcome.value.snapshot
        ) {
          if (!updatesByTripId.has(tripId)) {
            updatesByTripId.set(tripId, []);
          }
          updatesByTripId.get(tripId).push({
            ...destination,
            weatherSnapshot: outcome.value.snapshot,
          });
        }
      });

      for (const [tripId, updatedDests] of updatesByTripId.entries()) {
        handleApplySuitcaseWeatherSnapshots(tripId, updatedDests);
      }
    } finally {
      for (const { tripId, destination } of toFetch) {
        tripDestWeatherInFlightRef.current.delete(
          `${tripId}:${destination.destinationId}`
        );
      }
    }
  };

  // Reconcile local OS scheduled notifications whenever preferences, plans, trips, or permission change.
  useEffect(() => {
    if (!notificationsReadyToSync) {
      return;
    }
    enqueueSerialTask(notificationSyncQueueRef, async () => {
      const prefs = notificationPreferencesRef.current;
      const permGranted = Boolean(notificationPermissionRef.current?.granted);
      const desiredItems = buildDesiredLocalNotifications({
        preferences: prefs,
        outfitPlanner: outfitPlannerRef.current,
        suitcaseState: suitcaseStateRef.current,
        history: notificationHistoryRef.current,
        osPermissionGranted: permGranted,
        now: new Date(),
      });
      // Reconcile weather_alerts only when they should be cancelled (master off,
      // weather_alerts disabled, or OS permission revoked); otherwise leave
      // active weather notifications intact.
      const keepActiveWeather =
        permGranted &&
        Boolean(prefs?.enabled) &&
        Boolean(prefs?.categories?.weather_alerts);
      const includeCategories = keepActiveWeather
        ? ['outfit_reminders', 'travel_packing_reminders', 'style_recommendations']
        : null;
      const res = await syncLocalNotifications({
        desiredItems,
        history: notificationHistoryRef.current,
        includeCategories,
        nowIso: new Date().toISOString(),
      });
      if (res.changed && res.history) {
        persistNotificationHistory(res.history);
      }
    }).catch(() => undefined);
  }, [
    notificationsReadyToSync,
    notificationPreferences,
    notificationPermission.granted,
    outfitPlanner,
    suitcaseState,
  ]);

  const topInset =
    Platform.OS === 'android'
      ? (RNStatusBar.currentHeight || 24) + 12
      : isCompactScreen
        ? 44
        : 54;

  const bottomSafeInset = Platform.OS === 'ios' ? 26 : 12;

  const handleTabPress = (tabKey) => {
    if (tabKey === 'discover') {
      setDiscoverRoute({ screen: 'home' });
    }
    if (tabKey === 'wardrobe') {
      setWardrobeRoute({ screen: 'home' });
    }
    if (tabKey === 'profile') {
      setProfileRoute({ screen: 'profile' });
    }
    onSelectTab(tabKey);
  };

  useEffect(() => {
    if (Platform.OS !== 'android') {
      return undefined;
    }
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        if (
          activeTab === 'wardrobe' &&
          wardrobeRoute.screen === 'tryDifferentColors'
        ) {
          setWardrobeRoute({ screen: 'home' });
          return true;
        }
        if (activeTab !== 'profile') {
          return false;
        }
        if (profileRoute.screen === 'styleDiaryDetail') {
          setProfileRoute({ screen: 'styleDiaryAlbum' });
          return true;
        }
        if (profileRoute.screen === 'styleDiaryAlbum') {
          setProfileRoute({ screen: 'profile' });
          return true;
        }
        if (profileRoute.screen === 'notificationSettings') {
          setProfileRoute({ screen: 'profile' });
          return true;
        }
        return false;
      }
    );
    return () => subscription.remove();
  }, [activeTab, profileRoute.screen, wardrobeRoute.screen]);

  const handleCreateStyleWithWardrobe = (styleItem) => {
    setDiscoverRoute({
      screen: 'aiStylist',
      initialStyleId: styleItem && styleItem.id ? styleItem.id : null,
      fromStyleItem: styleItem || null,
      fromOrigin: discoverRoute.from || 'home',
    });
  };

  const handleSaveColorMatch = (entry) => {
    const normalizedSig = normalizeColorSignature(entry.colors);
    if (!normalizedSig) {
      return;
    }

    const normalizedEntry = {
      ...entry,
      signature: normalizedSig,
    };

    setSavedColorMatches((prev) => {
      const exists = prev.some(
        (item) => normalizeColorSignature(item.colors) === normalizedSig
      );
      if (exists) {
        return prev;
      }
      const next = [normalizedEntry, ...prev];
      persistColorMatches(next);
      return next;
    });
  };

  const handleDeleteColorMatch = (entryId) => {
    deletedIdsRef.current.add(entryId);
    setSavedColorMatches((prev) => {
      const next = prev.filter((item) => item.id !== entryId);
      persistColorMatches(next);
      return next;
    });
  };

  const handleSavePersonalColorProfile = (profileRecord) => {
    const clean = sanitizePersonalColorProfile(profileRecord);
    if (!clean) {
      return;
    }
    hasSavedProfileInSessionRef.current = true;
    setPersonalColorProfile(clean);
    persistPersonalColorProfile(clean);
  };

  const handleSaveRecolorExperiment = (record) =>
    runSerializedRecolorMutation((prev) => {
      const cleanList = sanitizeRecolorExperiments([record]);
      if (cleanList.length === 0) {
        return {
          ok: false,
          error: 'Invalid experiment record. Please try saving again.',
        };
      }
      const cleanEntry = cleanList[0];
      const next = [
        cleanEntry,
        ...prev.filter((item) => item.id !== cleanEntry.id),
      ];
      return {
        ok: true,
        next,
        entry: cleanEntry,
        onPersisted: () => {
          deletedRecolorIdsRef.current.delete(cleanEntry.id);
        },
      };
    });

  const handleDeleteRecolorExperiment = (experimentId) =>
    runSerializedRecolorMutation((prev) => {
      const target = prev.find((item) => item.id === experimentId) || null;
      const next = prev.filter((item) => item.id !== experimentId);
      return {
        ok: true,
        next,
        onPersisted: () => {
          deletedRecolorIdsRef.current.add(experimentId);
          if (target) {
            executeSafeExperimentDeletion(target, prev, wardrobeItemsRef.current);
          }
        },
      };
    });

  const handleCreateWardrobeItem = (input) => {
    const created = createWardrobeItem(input);
    if (!created) {
      return null;
    }
    if (!hasHydratedWardrobeRef.current) {
      deletedWardrobeIdsRef.current.delete(created.id);
      mutatedWardrobeIdsRef.current.add(created.id);
    }
    const prev = wardrobeItemsRef.current;
    const next = [created, ...prev.filter((item) => item.id !== created.id)];
    wardrobeItemsRef.current = next;
    setWardrobeItems(next);
    persistWardrobeItems(next);
    return created;
  };

  const handleUpdateWardrobeItem = (itemId, patch) => {
    if (typeof itemId !== 'string' || !itemId.trim()) {
      return false;
    }
    const prev = wardrobeItemsRef.current;
    const idx = prev.findIndex((item) => item.id === itemId);
    if (idx === -1) {
      return false;
    }
    const previousItem = prev[idx];
    const updated = updateWardrobeItem(previousItem, patch);
    if (!updated) {
      return false;
    }
    if (!hasHydratedWardrobeRef.current) {
      mutatedWardrobeIdsRef.current.add(itemId);
    }
    const next = [...prev];
    next[idx] = updated;
    wardrobeItemsRef.current = next;
    setWardrobeItems(next);
    persistWardrobeItems(next);

    const replacedTarget = buildReplacedWardrobeAssetTarget(
      previousItem,
      updated
    );
    if (replacedTarget) {
      executeSafeWardrobeDeletion(
        replacedTarget,
        next,
        savedRecolorExperimentsRef.current
      );
    }

    return true;
  };

  const handleDeleteWardrobeItem = (itemId) => {
    if (typeof itemId !== 'string' || !itemId.trim()) {
      return;
    }
    if (!hasHydratedWardrobeRef.current) {
      deletedWardrobeIdsRef.current.add(itemId);
      mutatedWardrobeIdsRef.current.delete(itemId);
    }
    const prev = wardrobeItemsRef.current;
    const target = prev.find((item) => item.id === itemId);
    if (target) {
      executeSafeWardrobeDeletion(
        target,
        prev,
        savedRecolorExperimentsRef.current
      );
    }
    const next = prev.filter((item) => item.id !== itemId);
    wardrobeItemsRef.current = next;
    setWardrobeItems(next);
    persistWardrobeItems(next);
  };

  const handleToggleWardrobeFavorite = (itemId) => {
    if (typeof itemId !== 'string' || !itemId.trim()) {
      return;
    }
    const prev = wardrobeItemsRef.current;
    const idx = prev.findIndex((item) => item.id === itemId);
    if (idx === -1) {
      return;
    }
    const toggled = toggleWardrobeItemFavorite(prev[idx]);
    if (!toggled) {
      return;
    }
    if (!hasHydratedWardrobeRef.current) {
      mutatedWardrobeIdsRef.current.add(itemId);
    }
    const next = [...prev];
    next[idx] = toggled;
    wardrobeItemsRef.current = next;
    setWardrobeItems(next);
    persistWardrobeItems(next);
  };

  const handleCreateOutfit = (input) => {
    const created = createOutfit(input);
    if (!created) {
      return null;
    }
    if (!hasHydratedOutfitsRef.current) {
      deletedOutfitIdsRef.current.delete(created.id);
      mutatedOutfitIdsRef.current.add(created.id);
    }
    const prev = savedOutfitsRef.current;
    const next = [created, ...prev.filter((item) => item.id !== created.id)];
    savedOutfitsRef.current = next;
    setSavedOutfits(next);
    persistSavedOutfits(next);
    return created;
  };

  const handleUpdateOutfit = (outfitId, patch) => {
    if (typeof outfitId !== 'string' || !outfitId.trim()) {
      return false;
    }
    const prev = savedOutfitsRef.current;
    const idx = prev.findIndex((item) => item.id === outfitId);
    if (idx === -1) {
      return false;
    }
    const updated = updateOutfit(prev[idx], patch);
    if (!updated) {
      return false;
    }
    if (!hasHydratedOutfitsRef.current) {
      mutatedOutfitIdsRef.current.add(outfitId);
    }
    const next = [...prev];
    next[idx] = updated;
    savedOutfitsRef.current = next;
    setSavedOutfits(next);
    persistSavedOutfits(next);
    return true;
  };

  const handleDeleteOutfit = (outfitId) => {
    if (typeof outfitId !== 'string' || !outfitId.trim()) {
      return;
    }
    if (!hasHydratedOutfitsRef.current) {
      deletedOutfitIdsRef.current.add(outfitId);
      mutatedOutfitIdsRef.current.delete(outfitId);
    }
    const prev = savedOutfitsRef.current;
    const next = prev.filter((item) => item.id !== outfitId);
    savedOutfitsRef.current = next;
    setSavedOutfits(next);
    persistSavedOutfits(next);
  };

  const handleToggleOutfitFavorite = (outfitId) => {
    if (typeof outfitId !== 'string' || !outfitId.trim()) {
      return;
    }
    const prev = savedOutfitsRef.current;
    const idx = prev.findIndex((item) => item.id === outfitId);
    if (idx === -1) {
      return;
    }
    const toggled = toggleOutfitFavorite(prev[idx]);
    if (!toggled) {
      return;
    }
    if (!hasHydratedOutfitsRef.current) {
      mutatedOutfitIdsRef.current.add(outfitId);
    }
    const next = [...prev];
    next[idx] = toggled;
    savedOutfitsRef.current = next;
    setSavedOutfits(next);
    persistSavedOutfits(next);
  };

  const handleSaveAvatarProfile = (profileOrPatch) => {
    const nextProfile = avatarProfileRef.current
      ? updateAvatarProfile(avatarProfileRef.current, profileOrPatch)
      : createAvatarProfile(profileOrPatch);
    if (!nextProfile) {
      return null;
    }
    hasSavedAvatarProfileInSessionRef.current = true;
    avatarProfileRef.current = nextProfile;
    setAvatarProfile(nextProfile);
    persistAvatarProfile(nextProfile);
    return nextProfile;
  };

  const handleSaveUserStyleProfile = (profileOrPatch) => {
    const nextProfile = userStyleProfileRef.current
      ? updateUserStyleProfile(userStyleProfileRef.current, profileOrPatch)
      : createUserStyleProfile(profileOrPatch);
    if (!nextProfile) {
      return null;
    }
    hasSavedUserStyleProfileInSessionRef.current = true;
    userStyleProfileRef.current = nextProfile;
    setUserStyleProfile(nextProfile);
    persistUserStyleProfile(nextProfile);
    return nextProfile;
  };

  const handleAssignPlannedOutfit = (assignment) => {
    if (!assignment || typeof assignment !== 'object') {
      return { ok: false, planner: null, entry: null, reason: 'invalid_input' };
    }

    if (assignment.entryId) {
      if (
        hasOutfitPlannedOnDate(
          outfitPlannerRef.current,
          assignment.dateKey,
          assignment.outfitId,
          { excludeEntryId: assignment.entryId }
        )
      ) {
        return {
          ok: false,
          planner: null,
          entry: null,
          reason: 'duplicate_outfit',
        };
      }
      const nextPlanner = replacePlannedOutfit(
        outfitPlannerRef.current,
        assignment.dateKey,
        assignment.outfitId,
        assignment.entryId
      );
      if (!nextPlanner) {
        return {
          ok: false,
          planner: null,
          entry: null,
          reason: 'invalid_input',
        };
      }
      hasSavedOutfitPlannerInSessionRef.current = true;
      outfitPlannerRef.current = nextPlanner;
      setOutfitPlanner(nextPlanner);
      persistOutfitPlanner(nextPlanner);
      return { ok: true, planner: nextPlanner, entry: null, reason: null };
    }

    const result = addOutfitToDate(outfitPlannerRef.current, assignment);
    if (!result.ok || !result.planner) {
      return {
        ok: false,
        planner: null,
        entry: null,
        reason: result.reason || 'invalid_input',
      };
    }
    hasSavedOutfitPlannerInSessionRef.current = true;
    outfitPlannerRef.current = result.planner;
    setOutfitPlanner(result.planner);
    persistOutfitPlanner(result.planner);
    return result;
  };

  const handleUpdatePlannedOutfit = (dateKey, patch, entryId = null) => {
    const nextPlanner = updatePlannedEntry(
      outfitPlannerRef.current,
      dateKey,
      patch,
      entryId
    );
    if (!nextPlanner) {
      return null;
    }
    hasSavedOutfitPlannerInSessionRef.current = true;
    outfitPlannerRef.current = nextPlanner;
    setOutfitPlanner(nextPlanner);
    persistOutfitPlanner(nextPlanner);
    return nextPlanner;
  };

  const handleRemovePlannedOutfit = (dateKey, entryId = null) => {
    const nextPlanner = removeOutfitFromDate(
      outfitPlannerRef.current,
      dateKey,
      entryId
    );
    if (!nextPlanner) {
      return null;
    }
    hasSavedOutfitPlannerInSessionRef.current = true;
    outfitPlannerRef.current = nextPlanner;
    setOutfitPlanner(nextPlanner);
    persistOutfitPlanner(nextPlanner);
    updatePendingAdvisories((prev) =>
      clearPendingAdvisoriesForEntry(prev, dateKey, entryId)
    );
    return nextPlanner;
  };

  // Single entry point for every pending-advisory change. The ref is updated
  // synchronously (so later updaters always build on the newest list) and the
  // write is serialized; the queued task saves the LATEST ref value at run
  // time, so an older write can never overwrite a newer user decision.
  const updatePendingAdvisories = (updater) => {
    const next = updater(pendingAdvisoriesRef.current);
    pendingAdvisoriesRef.current = next;
    setPendingWeatherOutfitAlertsState(next);
    enqueueSerialTask(pendingAdvisoriesWriteQueueRef, () =>
      savePendingWeatherAdvisories(pendingAdvisoriesRef.current)
    ).catch(() => false);
  };

  const handleSaveNotificationPreferences = (nextPreferences) => {
    return enqueueSerialTask(notificationPreferencesWriteQueueRef, async () => {
      const ok = await saveNotificationPreferences(nextPreferences).catch(
        () => false
      );
      if (ok) {
        hasSavedNotificationPreferencesInSessionRef.current = true;
        notificationPreferencesRef.current = nextPreferences;
        setNotificationPreferences(nextPreferences);
      }
      return ok;
    }).catch(() => false);
  };

  const persistNotificationHistory = (nextHistory) => {
    hasSavedNotificationHistoryInSessionRef.current = true;
    notificationHistoryRef.current = nextHistory;
    notificationHistoryWriteQueueRef.current =
      notificationHistoryWriteQueueRef.current
        .catch(() => undefined)
        .then(() => saveNotificationHistory(nextHistory))
        .catch(() => false);
  };

  // Explicit user confirmation ONLY ("Apply Alternative"):
  // Persists the updated Outfit Planner entry before committing state;
  // if persistence fails, preserves the original planned outfit intact.
  const handleApplyWeatherAlternative = (alert) => {
    // The ENTIRE operation runs inside the serialized Planner write queue so the
    // latest Planner/outfit/history refs are read only after earlier queued
    // Planner writes have settled. A rejected earlier task never blocks this one.
    return enqueueSerialTask(outfitPlannerWriteQueueRef, () =>
      executeSerializedWeatherAlternativeApply({
        alert,
        getLatestPlanner: () => outfitPlannerRef.current,
        getLatestSavedOutfits: () => savedOutfitsRef.current,
        getLatestNotificationHistory: () => notificationHistoryRef.current,
        // Outfit writes respect outfitsWriteQueueRef. Refuse to write the list
        // before hydration so in-memory-only data can never clobber storage.
        saveOutfits: (outfits) => {
          if (!hasHydratedOutfitsRef.current) {
            return Promise.resolve(false);
          }
          return enqueueSerialTask(outfitsWriteQueueRef, () =>
            saveSavedOutfits(outfits)
          ).catch(() => false);
        },
        savePlanner: (planner) =>
          Promise.resolve(saveOutfitPlanner(planner)).catch(() => false),
        commitOutfits: (_nextOutfits, created) => {
          const merged = [
            created,
            ...savedOutfitsRef.current.filter((o) => o.id !== created.id),
          ];
          savedOutfitsRef.current = merged;
          setSavedOutfits(merged);
          // Re-persist the merged list so any concurrent outfit change is kept.
          persistSavedOutfits(merged);
        },
        commitPlanner: (planner) => {
          hasSavedOutfitPlannerInSessionRef.current = true;
          outfitPlannerRef.current = planner;
          setOutfitPlanner(planner);
        },
        commitNotificationHistory: (history) => {
          persistNotificationHistory(history);
        },
        clearAdvisoriesForTarget: (dateKey, entryId) => {
          updatePendingAdvisories((prev) =>
            clearPendingAdvisoriesForEntry(prev, dateKey, entryId)
          );
        },
        nowIso: new Date().toISOString(),
      })
    ).catch(() => ({
      ok: false,
      error: 'Could not apply the alternative outfit. Your original plan is unchanged.',
    }));
  };

  // Explicit user decision ("Keep Original"):
  // Leaves Outfit Planner completely untouched and suppresses repeat alerts
  // for this exact weather event.
  const handleKeepOriginalWeatherAlert = (alert) => {
    if (!alert) {
      return;
    }
    const result = keepOriginalPlannedOutfit({
      alert,
      notificationHistory: notificationHistoryRef.current,
      nowIso: new Date().toISOString(),
    });
    if (result.ok && result.history) {
      persistNotificationHistory(result.history);
    }
    updatePendingAdvisories((prev) =>
      prev.filter((item) => item.dedupeKey !== alert.dedupeKey)
    );
  };

  // -------------------------------------------------------------------------
  // Suitcase / Packing List Handlers (isolated from Outfit Planner)
  // -------------------------------------------------------------------------

  const handleCreateSuitcaseTrip = (payload) => {
    const result = createTrip(suitcaseStateRef.current, payload);
    if (result.validation.valid && result.trip) {
      commitSuitcaseState(result.state);
    }
    return result;
  };

  const handleUpdateSuitcaseTrip = (tripId, patch) => {
    const result = updateTrip(suitcaseStateRef.current, tripId, patch);
    if (result.trip) {
      commitSuitcaseState(result.state);
    }
    return result;
  };

  const handleDeleteSuitcaseTrip = (tripId) => {
    const deletedTrip = (suitcaseStateRef.current?.trips || []).find(
      (t) => t.id === tripId
    );
    const result = deleteTrip(suitcaseStateRef.current, tripId);
    if (result.deleted) {
      if (deletedTrip) {
        const nextPlanner = preserveLinkedTripTravelLookTitlesOnDelete(
          outfitPlannerRef.current,
          deletedTrip
        );
        if (nextPlanner !== outfitPlannerRef.current) {
          hasSavedOutfitPlannerInSessionRef.current = true;
          outfitPlannerRef.current = nextPlanner;
          setOutfitPlanner(nextPlanner);
          persistOutfitPlanner(nextPlanner);
        }
      }
      commitSuitcaseState(result.state);
    }
  };

  const handleAddSuitcaseDestination = (tripId, destinationInput) => {
    const result = addDestination(
      suitcaseStateRef.current,
      tripId,
      destinationInput
    );
    if (result.validation.valid && result.destination) {
      commitSuitcaseState(result.state);
    }
    return result;
  };

  const handleUpdateSuitcaseDestination = (tripId, destinationId, patch) => {
    const result = updateDestination(
      suitcaseStateRef.current,
      tripId,
      destinationId,
      patch
    );
    if (result.validation.valid && result.destination) {
      commitSuitcaseState(result.state);
    }
    return result;
  };

  const handleRemoveSuitcaseDestination = (tripId, destinationId) => {
    const result = removeDestination(
      suitcaseStateRef.current,
      tripId,
      destinationId
    );
    if (result.removed) {
      commitSuitcaseState(result.state);
    }
  };

  const handleReorderSuitcaseDestinations = (tripId, fromIndex, toIndex) => {
    const result = reorderDestinations(
      suitcaseStateRef.current,
      tripId,
      fromIndex,
      toIndex
    );
    if (result.validation.valid) {
      commitSuitcaseState(result.state);
    }
    return result;
  };

  // Weather-only persistence: updates destination weatherSnapshots ONLY
  // and preserves trip.items by exact reference (never mutates packing list).
  const handleApplySuitcaseWeatherSnapshots = (tripId, nextDestinations) => {
    if (!Array.isArray(nextDestinations)) {
      return;
    }
    const snapshotByDestId = new Map();
    for (const dest of nextDestinations) {
      if (dest && typeof dest.destinationId === 'string') {
        snapshotByDestId.set(
          dest.destinationId,
          normalizeWeatherSnapshot(dest.weatherSnapshot)
        );
      }
    }

    const current = suitcaseStateRef.current;
    const nowIso = new Date().toISOString();
    let changed = false;
    let previousTripDestinations = [];
    let updatedTripRef = null;

    const nextTrips = (current?.trips || []).map((trip) => {
      if (trip.id !== tripId) {
        return trip;
      }
      changed = true;
      previousTripDestinations = trip.destinations || [];
      const updatedDests = trip.destinations.map((dest) => {
        if (!snapshotByDestId.has(dest.destinationId)) {
          return dest;
        }
        return {
          ...dest,
          weatherSnapshot: snapshotByDestId.get(dest.destinationId),
        };
      });
      updatedTripRef = {
        ...trip,
        destinations: updatedDests,
        items: trip.items,
        updatedAt: nowIso,
      };
      return updatedTripRef;
    });

    if (changed) {
      commitSuitcaseState({
        ...current,
        trips: nextTrips,
        updatedAt: nowIso,
      });

      // Stage 2: Detect meaningful weather changes affecting planned outfits
      // (read-only advisory — never modifies Outfit Planner automatically).
      if (updatedTripRef) {
        const newAlerts = evaluateWeatherAlertsForPlannedOutfits({
          previousDestinations: previousTripDestinations,
          nextDestinations: updatedTripRef.destinations,
          trip: updatedTripRef,
          outfitPlanner: outfitPlannerRef.current,
          savedOutfits: savedOutfitsRef.current,
          wardrobeItems: wardrobeItemsRef.current,
          userStyleProfile: userStyleProfileRef.current,
          personalColorProfile,
          notificationHistory: notificationHistoryRef.current,
        });
        // Re-validate existing pending advisories against the refreshed forecast
        // (drops superseded ones), then merge newly detected advisories.
        updatePendingAdvisories((prev) =>
          mergePendingAdvisories(
            validateRestoredWeatherAdvisories({
              advisories: prev,
              outfitPlanner: outfitPlannerRef.current,
              trips: nextTrips,
              notificationHistory: notificationHistoryRef.current,
            }).valid,
            newAlerts
          )
        );

        // Stage 4: Deliver local phone notifications for genuinely new live
        // weather advisories detected while the app is active (never modifies plans).
        if (newAlerts.length > 0 && notificationPermissionRef.current?.granted) {
          enqueueSerialTask(notificationSyncQueueRef, async () => {
            let currentHistory = notificationHistoryRef.current;
            let didUpdate = false;
            for (const alert of newAlerts) {
              const res = await scheduleWeatherAlertLocalNotification({
                alert,
                preferences: notificationPreferencesRef.current,
                history: currentHistory,
                osPermissionGranted: Boolean(
                  notificationPermissionRef.current?.granted
                ),
                now: new Date(),
              });
              if (res.scheduled && res.history) {
                currentHistory = res.history;
                didUpdate = true;
              }
            }
            if (didUpdate) {
              persistNotificationHistory(currentHistory);
            }
          }).catch(() => undefined);
        }
      }
    }
  };

  const handleAddSuitcaseWardrobeItems = (tripId, garments, options = {}) => {
    if (!Array.isArray(garments) || garments.length === 0) {
      return;
    }
    let working = suitcaseStateRef.current;
    let didChange = false;
    for (const garment of garments) {
      const res = addWardrobeItemToTrip(working, tripId, garment, options);
      if (res.state !== working) {
        working = res.state;
        didChange = true;
      }
    }
    if (didChange) {
      commitSuitcaseState(working);
    }
  };

  const handleAddSuitcaseCustomItem = (tripId, payload) => {
    const result = addCustomItemToTrip(suitcaseStateRef.current, tripId, payload);
    if (result.added) {
      commitSuitcaseState(result.state);
    }
  };

  const handleToggleSuitcaseItemPacked = (tripId, entryId) => {
    const result = togglePackingItemPacked(
      suitcaseStateRef.current,
      tripId,
      entryId
    );
    if (result.item) {
      commitSuitcaseState(result.state);
    }
  };

  const handleRemoveSuitcaseItem = (tripId, entryId) => {
    const result = removePackingItem(suitcaseStateRef.current, tripId, entryId);
    if (result.removed) {
      commitSuitcaseState(result.state);
    }
  };

  const handleReplaceSuitcaseItem = (
    tripId,
    entryIdToRemove,
    replacementGarment,
    options = {}
  ) => {
    const afterRemove = removePackingItem(
      suitcaseStateRef.current,
      tripId,
      entryIdToRemove
    );
    const afterAdd = addWardrobeItemToTrip(
      afterRemove.state,
      tripId,
      replacementGarment,
      options
    );
    if (afterAdd.state !== suitcaseStateRef.current) {
      commitSuitcaseState(afterAdd.state);
    }
  };

  const handleMergeSuitcaseSuggestions = (tripId, suggestions) => {
    const result = mergeSuggestedPackingItems(
      suitcaseStateRef.current,
      tripId,
      suggestions
    );
    if (result.state !== suitcaseStateRef.current) {
      commitSuitcaseState(result.state);
    }
    return result;
  };

  const handleSetSuitcaseLuggageSize = (tripId, sizeOrNull) => {
    const result = setTripLuggageSize(
      suitcaseStateRef.current,
      tripId,
      sizeOrNull
    );
    if (result.trip) {
      commitSuitcaseState(result.state);
    }
  };

  const handleCreateSuitcaseTravelLook = (tripId, payload) => {
    const result = createTravelLook(suitcaseStateRef.current, tripId, payload);
    if (!result.validation.valid || !result.look) {
      return result;
    }
    commitSuitcaseState(result.state);
    const activeTrip = result.state.trips.find((t) => t.id === tripId) || null;
    const scheduleSync = syncCreatedTravelLookToPlanner(
      outfitPlannerRef.current,
      activeTrip,
      result.look
    );
    if (scheduleSync.ok && scheduleSync.status === 'added' && scheduleSync.planner) {
      hasSavedOutfitPlannerInSessionRef.current = true;
      outfitPlannerRef.current = scheduleSync.planner;
      setOutfitPlanner(scheduleSync.planner);
      persistOutfitPlanner(scheduleSync.planner);
    }
    return { ...result, scheduleSync };
  };

  const handleUpdateSuitcaseTravelLook = (tripId, lookId, patch) => {
    const prevTrip = (suitcaseStateRef.current?.trips || []).find(
      (t) => t.id === tripId
    );
    const prevLook =
      (Array.isArray(prevTrip?.travelLooks) ? prevTrip.travelLooks : []).find(
        (l) => l && l.lookId === lookId
      ) || null;
    const result = updateTravelLook(
      suitcaseStateRef.current,
      tripId,
      lookId,
      patch
    );
    if (!result.validation.valid || !result.look) {
      return result;
    }
    commitSuitcaseState(result.state);
    const activeTrip = result.state.trips.find((t) => t.id === tripId) || null;
    const scheduleSync = syncUpdatedTravelLookToPlanner(
      outfitPlannerRef.current,
      activeTrip,
      result.look,
      new Date().toISOString(),
      prevLook
    );
    if (scheduleSync.planner && scheduleSync.planner !== outfitPlannerRef.current) {
      hasSavedOutfitPlannerInSessionRef.current = true;
      outfitPlannerRef.current = scheduleSync.planner;
      setOutfitPlanner(scheduleSync.planner);
      persistOutfitPlanner(scheduleSync.planner);
    }
    return { ...result, scheduleSync };
  };

  const handleDeleteSuitcaseTravelLook = (tripId, lookId) => {
    const existingTrip = (suitcaseStateRef.current?.trips || []).find(
      (t) => t.id === tripId
    );
    const deletedLook =
      (Array.isArray(existingTrip?.travelLooks)
        ? existingTrip.travelLooks
        : []
      ).find((l) => l && l.lookId === lookId) || null;
    const result = deleteTravelLook(suitcaseStateRef.current, tripId, lookId);
    if (result.deleted) {
      if (deletedLook) {
        const nextPlanner = preserveLinkedTravelLookTitleOnDelete(
          outfitPlannerRef.current,
          deletedLook
        );
        if (nextPlanner !== outfitPlannerRef.current) {
          hasSavedOutfitPlannerInSessionRef.current = true;
          outfitPlannerRef.current = nextPlanner;
          setOutfitPlanner(nextPlanner);
          persistOutfitPlanner(nextPlanner);
        }
      }
      commitSuitcaseState(result.state);
      // Do NOT silently delete linked Planner entries or user-authored metadata;
      // resolvePlannedDay safely surfaces them as missing Travel Looks.
    }
  };

  const renderDiscoverStack = () => {
    if (discoverRoute.screen === 'styleDetail') {
      const returnToExplore = discoverRoute.from === 'exploreStyles';
      return (
        <StyleDetailScreen
          styleItem={discoverRoute.styleItem}
          backLabel={returnToExplore ? 'Explore Styles' : 'Discover'}
          onBack={() =>
            setDiscoverRoute(
              returnToExplore ? { screen: 'exploreStyles' } : { screen: 'home' }
            )
          }
          onCreateStyleWithWardrobe={handleCreateStyleWithWardrobe}
        />
      );
    }

    if (discoverRoute.screen === 'exploreStyles') {
      return (
        <ExploreStylesScreen
          onBack={() => setDiscoverRoute({ screen: 'home' })}
          onSelectStyle={(styleItem) =>
            setDiscoverRoute({
              screen: 'styleDetail',
              styleItem,
              from: 'exploreStyles',
            })
          }
        />
      );
    }

    if (discoverRoute.screen === 'colorStudio') {
      if (discoverRoute.featureId === 'seasonal-palettes') {
        return (
          <SeasonalPalettesScreen
            onBack={() => setDiscoverRoute({ screen: 'home' })}
          />
        );
      }
      if (discoverRoute.featureId === 'color-match-challenge') {
        return (
          <ColorMatchChallengeScreen
            onBack={() => setDiscoverRoute({ screen: 'home' })}
            savedCombinations={savedColorMatches}
            onSaveCombination={handleSaveColorMatch}
            onDeleteCombination={handleDeleteColorMatch}
            personalColorProfile={personalColorProfile}
            onOpenPersonalColorAnalysis={() =>
              setDiscoverRoute({
                screen: 'colorStudio',
                featureId: 'personal-color-analysis',
                from: 'color-match-challenge',
              })
            }
          />
        );
      }
      if (discoverRoute.featureId === 'personal-color-analysis') {
        const returnToChallenge = discoverRoute.from === 'color-match-challenge';
        return (
          <PersonalColorAnalysisScreen
            onBack={() =>
              setDiscoverRoute(
                returnToChallenge
                  ? { screen: 'colorStudio', featureId: 'color-match-challenge' }
                  : { screen: 'home' }
              )
            }
            savedProfile={personalColorProfile}
            onSaveProfile={handleSavePersonalColorProfile}
          />
        );
      }
      if (discoverRoute.featureId === 'color-harmony') {
        return (
          <ColorHarmonyScreen
            onBack={() => setDiscoverRoute({ screen: 'home' })}
          />
        );
      }
      if (discoverRoute.featureId === 'try-different-colors') {
        return (
          <TryDifferentColorsScreen
            onBack={() => setDiscoverRoute({ screen: 'home' })}
            savedExperiments={savedRecolorExperiments}
            wardrobeItems={wardrobeItems}
            onSaveExperiment={handleSaveRecolorExperiment}
            onDeleteExperiment={handleDeleteRecolorExperiment}
          />
        );
      }
      return (
        <ColorStudioDetailScreen
          featureId={discoverRoute.featureId}
          onBack={() => setDiscoverRoute({ screen: 'home' })}
        />
      );
    }

    if (discoverRoute.screen === 'aiStylist') {
      const returnStyleItem = discoverRoute.fromStyleItem || null;
      return (
        <AiStylistScreen
          onBack={() =>
            setDiscoverRoute(
              returnStyleItem
                ? {
                    screen: 'styleDetail',
                    styleItem: returnStyleItem,
                    from: discoverRoute.fromOrigin || 'home',
                  }
                : { screen: 'home' }
            )
          }
          backLabel={returnStyleItem ? returnStyleItem.name : 'Discover'}
          initialStyleId={discoverRoute.initialStyleId || null}
          wardrobeItems={wardrobeItems}
          savedOutfits={savedOutfits}
          userStyleProfile={userStyleProfile}
          personalColorProfile={personalColorProfile}
          onCreateOutfit={handleCreateOutfit}
          onOpenOutfitStudio={() => onSelectTab('studio')}
          onOpenWardrobe={() => onSelectTab('wardrobe')}
        />
      );
    }

    return (
      <DiscoverScreen
        onSelectStyle={(styleItem) =>
          setDiscoverRoute({
            screen: 'styleDetail',
            styleItem,
            from: 'home',
          })
        }
        onOpenExploreStyles={() =>
          setDiscoverRoute({ screen: 'exploreStyles' })
        }
        onOpenColorStudioFeature={(featureId) =>
          setDiscoverRoute({ screen: 'colorStudio', featureId })
        }
        onOpenAiStylist={() => setDiscoverRoute({ screen: 'aiStylist' })}
      />
    );
  };

  const renderProfileStack = () => {
    if (profileRoute.screen === 'styleDiaryDetail') {
      return (
        <StyleDiaryDetailScreen
          entryId={profileRoute.entryId}
          entries={styleDiaryState.entries}
          onBack={() => setProfileRoute({ screen: 'styleDiaryAlbum' })}
          onUpdateEntry={handleUpdateStyleDiaryEntry}
          onDeleteEntry={handleDeleteStyleDiaryEntry}
        />
      );
    }

    if (profileRoute.screen === 'styleDiaryAlbum') {
      return (
        <StyleDiaryAlbumScreen
          entries={styleDiaryState.entries}
          onBack={() => setProfileRoute({ screen: 'profile' })}
          onOpenDetail={(entryId) =>
            setProfileRoute({ screen: 'styleDiaryDetail', entryId })
          }
          onCreateEntry={handleCreateStyleDiaryEntry}
          onUpdateEntry={handleUpdateStyleDiaryEntry}
        />
      );
    }

    if (profileRoute.screen === 'notificationSettings') {
      return (
        <NotificationSettingsScreen
          notificationPreferences={notificationPreferences}
          onSaveNotificationPreferences={handleSaveNotificationPreferences}
          onPermissionChange={(nextPerm) => {
            notificationPermissionRef.current = nextPerm;
            setNotificationPermission(nextPerm);
          }}
          onBack={() => setProfileRoute({ screen: 'profile' })}
        />
      );
    }

    return (
      <ProfileScreen
        isGuest={isGuest}
        userStyleProfile={userStyleProfile}
        personalColorProfile={personalColorProfile}
        styleDiaryEntries={styleDiaryState.entries}
        notificationPreferences={notificationPreferences}
        weatherLocation={weatherLocation}
        onOpenStyleDiaryAlbum={() =>
          setProfileRoute({ screen: 'styleDiaryAlbum' })
        }
        onOpenNotificationSettings={() =>
          setProfileRoute({ screen: 'notificationSettings' })
        }
        onSaveWeatherLocation={handleSaveWeatherLocation}
        onSaveUserStyleProfile={handleSaveUserStyleProfile}
        onNavigateToCreateAccount={onNavigateToCreateAccount}
        onNavigateToSignIn={onNavigateToSignIn}
        onReturnToWelcome={onReturnToWelcome}
      />
    );
  };

  const renderActiveScreen = () => {
    switch (activeTab) {
      case 'wardrobe': {
        const isWardrobeRecolorOpen =
          wardrobeRoute.screen === 'tryDifferentColors' &&
          Boolean(wardrobeRoute.item);
        return (
          <View style={styles.content}>
            <View
              style={
                isWardrobeRecolorOpen
                  ? { display: 'none' }
                  : styles.content
              }
            >
              <MyWardrobeScreen
                wardrobeItems={wardrobeItems}
                onCreateWardrobeItem={handleCreateWardrobeItem}
                onUpdateWardrobeItem={handleUpdateWardrobeItem}
                onDeleteWardrobeItem={handleDeleteWardrobeItem}
                onToggleWardrobeFavorite={handleToggleWardrobeFavorite}
                isRecolorOpen={isWardrobeRecolorOpen}
                onTryDifferentColors={(item) => {
                  if (item) {
                    setWardrobeRoute({ screen: 'tryDifferentColors', item });
                  }
                }}
              />
            </View>
            {isWardrobeRecolorOpen ? (
              <TryDifferentColorsScreen
                initialWardrobeItem={wardrobeRoute.item}
                backLabel="Wardrobe"
                onBack={() => setWardrobeRoute({ screen: 'home' })}
                savedExperiments={savedRecolorExperiments}
                wardrobeItems={wardrobeItems}
                onSaveExperiment={handleSaveRecolorExperiment}
                onDeleteExperiment={handleDeleteRecolorExperiment}
              />
            ) : null}
          </View>
        );
      }
      case 'studio':
        return (
          <OutfitStudioScreen
            selectedStyle={selectedStudioStyle}
            onClearSelectedStyle={() => setSelectedStudioStyle(null)}
            wardrobeItems={wardrobeItems}
            savedOutfits={savedOutfits}
            onCreateOutfit={handleCreateOutfit}
            onUpdateOutfit={handleUpdateOutfit}
            onDeleteOutfit={handleDeleteOutfit}
            onToggleOutfitFavorite={handleToggleOutfitFavorite}
            avatarProfile={avatarProfile}
            onSaveAvatarProfile={handleSaveAvatarProfile}
          />
        );
      case 'planner':
        return (
          <View style={styles.plannerWrapper}>
            <View style={styles.plannerSwitchWrap}>
              <View style={styles.plannerSwitchBar}>
                <Pressable
                  accessibilityRole="tab"
                  accessibilityState={{ selected: plannerSection === 'weekly' }}
                  onPress={() => setPlannerSection('weekly')}
                  style={[
                    styles.plannerSwitchBtn,
                    plannerSection === 'weekly' && styles.plannerSwitchBtnActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.plannerSwitchText,
                      plannerSection === 'weekly' &&
                        styles.plannerSwitchTextActive,
                    ]}
                  >
                    Weekly Schedule
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityRole="tab"
                  accessibilityState={{ selected: plannerSection === 'suitcase' }}
                  onPress={() => setPlannerSection('suitcase')}
                  style={[
                    styles.plannerSwitchBtn,
                    plannerSection === 'suitcase' &&
                      styles.plannerSwitchBtnActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.plannerSwitchText,
                      plannerSection === 'suitcase' &&
                        styles.plannerSwitchTextActive,
                    ]}
                  >
                    My Suitcase
                  </Text>
                </Pressable>
              </View>
            </View>

            {plannerSection === 'suitcase' ? (
              <SuitcaseScreen
                suitcaseState={suitcaseState}
                wardrobeItems={wardrobeItems}
                userStyleProfile={userStyleProfile}
                personalColorProfile={personalColorProfile}
                onCreateTrip={handleCreateSuitcaseTrip}
                onUpdateTrip={handleUpdateSuitcaseTrip}
                onDeleteTrip={handleDeleteSuitcaseTrip}
                onAddDestination={handleAddSuitcaseDestination}
                onUpdateDestination={handleUpdateSuitcaseDestination}
                onRemoveDestination={handleRemoveSuitcaseDestination}
                onReorderDestinations={handleReorderSuitcaseDestinations}
                onApplyWeatherSnapshots={handleApplySuitcaseWeatherSnapshots}
                onAddWardrobeItems={handleAddSuitcaseWardrobeItems}
                onAddCustomItem={handleAddSuitcaseCustomItem}
                onTogglePackingItemPacked={handleToggleSuitcaseItemPacked}
                onRemovePackingItem={handleRemoveSuitcaseItem}
                onReplacePackingItem={handleReplaceSuitcaseItem}
                onMergeSuggestedPackingItems={handleMergeSuitcaseSuggestions}
                onSetTripLuggageSize={handleSetSuitcaseLuggageSize}
                onCreateTravelLook={handleCreateSuitcaseTravelLook}
                onUpdateTravelLook={handleUpdateSuitcaseTravelLook}
                onDeleteTravelLook={handleDeleteSuitcaseTravelLook}
                onOpenWardrobe={() => onSelectTab('wardrobe')}
              />
            ) : (
              <OutfitPlannerScreen
                outfitPlanner={outfitPlanner}
                suitcaseTrips={suitcaseState?.trips || []}
                wardrobeItems={wardrobeItems}
                savedOutfits={savedOutfits}
                userStyleProfile={userStyleProfile}
                personalColorProfile={personalColorProfile}
                homeWeatherLocation={weatherLocation}
                homeWeatherSnapshot={homeWeatherSnapshot}
                homeWeatherLoading={homeWeatherLoading}
                homeWeatherError={homeWeatherError}
                weatherOutfitAlerts={pendingWeatherOutfitAlerts}
                onApplyWeatherAlternative={handleApplyWeatherAlternative}
                onKeepOriginalWeatherAlert={handleKeepOriginalWeatherAlert}
                onAssignPlannedOutfit={handleAssignPlannedOutfit}
                onUpdatePlannedOutfit={handleUpdatePlannedOutfit}
                onRemovePlannedOutfit={handleRemovePlannedOutfit}
                onCreateOutfit={handleCreateOutfit}
                onOpenOutfitStudio={() => onSelectTab('studio')}
                onOpenWardrobe={() => onSelectTab('wardrobe')}
                onOpenProfile={() => onSelectTab('profile')}
                onEnsureTripWeather={handleEnsurePlannerTripWeather}
              />
            )}
          </View>
        );
      case 'profile':
        return renderProfileStack();
      case 'discover':
      default:
        return renderDiscoverStack();
    }
  };

  return (
    <View style={styles.root}>
      <StatusBar style="dark" translucent backgroundColor="transparent" />

      {/* Consistent Editorial Top Bar */}
      <View style={[styles.topBar, { paddingTop: topInset }]}>
        <View style={styles.topBarInner}>
          <Text style={styles.brandWordmark}>STYLE STUDIO</Text>

          {isGuest ? (
            <View style={styles.guestBadge}>
              <Text style={styles.guestBadgeText}>Guest Mode</Text>
            </View>
          ) : null}
        </View>
      </View>

      {/* Active Tab Screen */}
      <View style={styles.content}>{renderActiveScreen()}</View>

      {/* Fixed 5-Tab Bottom Navigation Bar */}
      <View style={[styles.tabBar, { paddingBottom: bottomSafeInset }]}>
        <View style={styles.tabBarInner}>
          {TABS.map((tab) => {
            const isActive = activeTab === tab.key;
            const isStudio = tab.key === 'studio';
            const tintColor = isStudio
              ? COLORS.white
              : isActive
                ? COLORS.espresso
                : COLORS.espressoMuted;

            return (
              <Pressable
                key={tab.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: isActive }}
                accessibilityLabel={tab.label}
                onPress={() => handleTabPress(tab.key)}
                style={({ pressed }) => [
                  styles.tabItem,
                  isStudio && styles.studioTabItem,
                  pressed && styles.tabItemPressed,
                ]}
              >
                <View
                  style={[
                    styles.activeIndicator,
                    isActive && styles.activeIndicatorVisible,
                  ]}
                />

                {isStudio ? (
                  <View
                    style={[
                      styles.studioBadge,
                      isActive
                        ? styles.studioBadgeActive
                        : styles.studioBadgeInactive,
                    ]}
                  >
                    <TabIcon name={tab.key} color={tintColor} />
                  </View>
                ) : (
                  <View style={styles.regularIconSlot}>
                    <TabIcon name={tab.key} color={tintColor} />
                  </View>
                )}

                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.8}
                  style={[
                    styles.tabLabel,
                    isStudio
                      ? isActive
                        ? styles.studioLabelActive
                        : styles.studioLabelInactive
                      : isActive
                        ? styles.tabLabelActive
                        : styles.tabLabelInactive,
                  ]}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const iconStyles = StyleSheet.create({
  box: {
    width: 22,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compassRing: {
    width: 17,
    height: 17,
    borderRadius: 8.5,
    borderWidth: 1.4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compassDiamond: {
    width: 6,
    height: 6,
    borderWidth: 1.3,
    transform: [{ rotate: '45deg' }],
  },
  wardrobeFrame: {
    width: 16,
    height: 17,
    borderRadius: 2,
    borderWidth: 1.4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wardrobeDivider: {
    width: 1.2,
    height: '100%',
  },
  studioBox: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sparkleMain: {
    position: 'absolute',
    left: 2,
    bottom: 2,
    width: 14,
    height: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sparkleMainV: {
    position: 'absolute',
    width: 2.2,
    height: 14,
    borderRadius: 1.5,
  },
  sparkleMainH: {
    position: 'absolute',
    width: 14,
    height: 2.2,
    borderRadius: 1.5,
  },
  sparkleMainCore: {
    width: 6.2,
    height: 6.2,
    borderRadius: 1.2,
    transform: [{ rotate: '45deg' }],
  },
  sparkleSmall: {
    position: 'absolute',
    top: 2,
    right: 2,
    width: 7,
    height: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sparkleSmallV: {
    position: 'absolute',
    width: 1.5,
    height: 7,
    borderRadius: 1,
  },
  sparkleSmallH: {
    position: 'absolute',
    width: 7,
    height: 1.5,
    borderRadius: 1,
  },
  sparkleDot: {
    position: 'absolute',
    bottom: 4,
    right: 3.5,
    width: 2.4,
    height: 2.4,
    borderRadius: 1.2,
  },
  calendarHooks: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: -1,
  },
  calendarHook: {
    width: 1.5,
    height: 3.5,
    borderRadius: 1,
  },
  calendarBody: {
    width: 16,
    height: 14,
    borderRadius: 2,
    borderWidth: 1.4,
    paddingTop: 3.5,
  },
  calendarBar: {
    width: '100%',
    height: 1.2,
  },
  profileHead: {
    width: 7.5,
    height: 7.5,
    borderRadius: 3.75,
    borderWidth: 1.4,
    marginBottom: 2,
  },
  profileShoulders: {
    width: 15,
    height: 7,
    borderTopLeftRadius: 7.5,
    borderTopRightRadius: 7.5,
    borderWidth: 1.4,
    borderBottomWidth: 0,
  },
});

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.ivory,
  },
  topBar: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.sand,
    paddingHorizontal: 26,
    paddingBottom: 12,
    backgroundColor: COLORS.ivory,
  },
  topBarInner: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandWordmark: {
    fontFamily: SERIF_FONT,
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: 3.8,
    color: COLORS.charcoal,
  },
  guestBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.guestBadgeBg,
  },
  guestBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.4,
    color: COLORS.espresso,
  },
  content: {
    flex: 1,
  },
  tabBar: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.sand,
    backgroundColor: COLORS.ivory,
    paddingTop: 6,
    paddingHorizontal: 6,
  },
  tabBarInner: {
    width: '100%',
    maxWidth: 500,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingVertical: 4,
    paddingHorizontal: 2,
    borderRadius: 6,
  },
  studioTabItem: {
    paddingTop: 0,
  },
  tabItemPressed: {
    backgroundColor: COLORS.tabPressed,
  },
  activeIndicator: {
    width: 20,
    height: 2,
    borderRadius: 1,
    backgroundColor: 'transparent',
    marginBottom: 5,
  },
  activeIndicatorVisible: {
    backgroundColor: COLORS.burgundy,
  },
  regularIconSlot: {
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  studioBadge: {
    width: 40,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  studioBadgeActive: {
    backgroundColor: COLORS.burgundy,
  },
  studioBadgeInactive: {
    backgroundColor: COLORS.burgundySoft,
  },
  tabLabel: {
    fontSize: 10,
    lineHeight: 13,
    marginTop: 4,
    letterSpacing: 0.1,
    textAlign: 'center',
  },
  tabLabelActive: {
    color: COLORS.espresso,
    fontWeight: '600',
  },
  tabLabelInactive: {
    color: COLORS.espressoMuted,
    fontWeight: '400',
  },
  studioLabelActive: {
    color: COLORS.burgundy,
    fontWeight: '700',
  },
  studioLabelInactive: {
    color: COLORS.espresso,
    fontWeight: '600',
  },
  plannerWrapper: {
    flex: 1,
    backgroundColor: COLORS.ivory,
  },
  plannerSwitchWrap: {
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 6,
    backgroundColor: COLORS.ivory,
  },
  plannerSwitchBar: {
    flexDirection: 'row',
    backgroundColor: '#EFE8DC',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.sand,
    padding: 3,
    maxWidth: 520,
    width: '100%',
    alignSelf: 'center',
  },
  plannerSwitchBtn: {
    flex: 1,
    minHeight: 40,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plannerSwitchBtnActive: {
    backgroundColor: COLORS.burgundy,
  },
  plannerSwitchText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.espresso,
    letterSpacing: 0.2,
  },
  plannerSwitchTextActive: {
    color: COLORS.white,
  },
});
