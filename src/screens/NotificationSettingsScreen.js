import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import {
  getLocalNotificationPermissionStatus,
  requestLocalNotificationPermission,
} from '../services/localNotificationService';
import {
  loadNotificationPreferences,
  saveNotificationPreferences,
} from '../utils/localStorage';
import {
  createDefaultNotificationPreferences,
  DEFAULT_QUIET_HOURS,
  NOTIFICATION_CATEGORY_META,
  NOTIFICATION_FREQUENCIES,
  setMasterNotificationsEnabled,
  setNotificationCategoryEnabled,
  updateNotificationPreferences,
} from '../utils/notificationPreferencesModel';

const COLORS = {
  ivory: '#F5F0E8',
  sand: '#D5C5B2',
  sandSoft: 'rgba(213, 197, 178, 0.24)',
  cardSurface: '#EFE8DC',
  espresso: '#604638',
  espressoMuted: 'rgba(96, 70, 56, 0.68)',
  burgundy: '#792F3D',
  burgundyPressed: '#632531',
  burgundyTint: 'rgba(121, 47, 61, 0.10)',
  charcoal: '#252525',
  white: '#FFFFFF',
  error: '#8E2A32',
  errorTint: 'rgba(142, 42, 50, 0.08)',
  pressedTint: 'rgba(213, 197, 178, 0.35)',
};

const SERIF_FONT = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia, serif',
});

const FREQUENCY_OPTIONS = [
  {
    id: NOTIFICATION_FREQUENCIES.MINIMAL,
    label: 'Minimal',
    description: 'Fewer reminders, reserved for the most essential updates.',
  },
  {
    id: NOTIFICATION_FREQUENCIES.BALANCED,
    label: 'Balanced',
    description: 'Recommended pacing across weather, outfits, and travel.',
  },
  {
    id: NOTIFICATION_FREQUENCIES.FREQUENT,
    label: 'Frequent',
    description: 'More responsive reminders when plans or forecasts change.',
  },
];

const HOURS = Array.from({ length: 24 }, (_, i) => i);
const MINUTE_OPTIONS = [0, 15, 30, 45];

function pad2(num) {
  return String(num).padStart(2, '0');
}

function formatTime(hour, minute) {
  return `${pad2(hour)}:${pad2(minute)}`;
}

function isOvernightRange(startHour, startMinute, endHour, endMinute) {
  return startHour * 60 + startMinute > endHour * 60 + endMinute;
}

/**
 * Luxury Editorial Notification Settings screen.
 * Manages local in-app notification preferences only — never grants or implies
 * operating-system notification permission or active OS delivery.
 */
export default function NotificationSettingsScreen({
  notificationPreferences = null,
  onSaveNotificationPreferences,
  onPermissionChange,
  onBack,
}) {
  const [prefs, setPrefs] = useState(() =>
    notificationPreferences || createDefaultNotificationPreferences()
  );
  const [permission, setPermission] = useState({
    status: 'undetermined',
    granted: false,
    canAskAgain: true,
  });
  const [isRequestingPermission, setIsRequestingPermission] = useState(false);
  const [isLoading, setIsLoading] = useState(!notificationPreferences);
  const [saveFeedback, setSaveFeedback] = useState('');
  const [saveError, setSaveError] = useState('');
  const [quietHoursError, setQuietHoursError] = useState('');

  // Time picker modal state: { field: 'start' | 'end', hour, minute } | null
  const [pickerState, setPickerState] = useState(null);

  const isMountedRef = useRef(true);
  const hasLocalEditRef = useRef(false);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Load persisted preferences and read OS permission (never prompts automatically).
  useEffect(() => {
    let active = true;
    async function hydrateOnOpen() {
      try {
        const [stored, perm] = await Promise.all([
          loadNotificationPreferences(),
          getLocalNotificationPermissionStatus(),
        ]);
        if (!active || !isMountedRef.current) {
          return;
        }
        setPermission(perm);
        if (typeof onPermissionChange === 'function') {
          onPermissionChange(perm);
        }
        if (!hasLocalEditRef.current && stored) {
          setPrefs(stored);
        }
      } catch {
        // Keep current/default preferences if storage read fails.
      } finally {
        if (active && isMountedRef.current) {
          setIsLoading(false);
        }
      }
    }
    hydrateOnOpen();
    return () => {
      active = false;
    };
  }, []);

  const handleRequestPermission = async () => {
    if (isRequestingPermission) {
      return;
    }
    setIsRequestingPermission(true);
    setSaveError('');
    setSaveFeedback('');
    try {
      const nextPerm = await requestLocalNotificationPermission();
      if (!isMountedRef.current) {
        return;
      }
      setPermission(nextPerm);
      if (typeof onPermissionChange === 'function') {
        onPermissionChange(nextPerm);
      }
      if (nextPerm.granted) {
        setSaveFeedback('Phone notifications enabled for this device.');
      } else if (nextPerm.status === 'denied') {
        setSaveError(
          'Notification permission is denied. Enable it anytime in iOS Settings.'
        );
      } else {
        setSaveError(
          'Phone notifications are unavailable in this environment.'
        );
      }
    } finally {
      if (isMountedRef.current) {
        setIsRequestingPermission(false);
      }
    }
  };

  const enabledCategoryCount = useMemo(
    () =>
      NOTIFICATION_CATEGORY_META.filter((cat) =>
        Boolean(prefs.categories && prefs.categories[cat.id])
      ).length,
    [prefs.categories]
  );

  const quietHours = prefs.quietHours || DEFAULT_QUIET_HOURS;
  const quietOvernight = isOvernightRange(
    quietHours.startHour,
    quietHours.startMinute,
    quietHours.endHour,
    quietHours.endMinute
  );

  const persistNextPreferences = async (nextPrefs) => {
    if (!nextPrefs) {
      return;
    }
    hasLocalEditRef.current = true;
    const previousPrefs = prefs;
    setPrefs(nextPrefs);
    setSaveError('');
    setSaveFeedback('');

    try {
      let ok = false;
      if (typeof onSaveNotificationPreferences === 'function') {
        const res = await onSaveNotificationPreferences(nextPrefs);
        ok = typeof res === 'boolean' ? res : Boolean(res && res.ok);
      } else {
        ok = await saveNotificationPreferences(nextPrefs);
      }
      if (!isMountedRef.current) {
        return;
      }
      if (ok) {
        setSaveFeedback('Preferences saved on this device.');
      } else {
        setPrefs(previousPrefs);
        setSaveError('Could not save your preferences. Previous settings kept.');
      }
    } catch {
      if (!isMountedRef.current) {
        return;
      }
      setPrefs(previousPrefs);
      setSaveError('Could not save your preferences. Previous settings kept.');
    }
  };

  const handleToggleMaster = (nextEnabled) => {
    const updated = setMasterNotificationsEnabled(prefs, nextEnabled);
    if (updated) {
      persistNextPreferences(updated);
    }
  };

  const handleToggleCategory = (categoryId, nextEnabled) => {
    const updated = setNotificationCategoryEnabled(
      prefs,
      categoryId,
      nextEnabled
    );
    if (updated) {
      persistNextPreferences(updated);
    }
  };

  const handleSelectFrequency = (frequencyId) => {
    if (prefs.frequency === frequencyId) {
      return;
    }
    const updated = updateNotificationPreferences(prefs, {
      frequency: frequencyId,
    });
    if (updated) {
      persistNextPreferences(updated);
    }
  };

  const handleToggleQuietHours = (nextEnabled) => {
    setQuietHoursError('');
    const updated = updateNotificationPreferences(prefs, {
      quietHours: {
        ...quietHours,
        enabled: nextEnabled,
      },
    });
    if (updated) {
      persistNextPreferences(updated);
    }
  };

  const openTimePicker = (field) => {
    setQuietHoursError('');
    setPickerState({
      field,
      hour: field === 'start' ? quietHours.startHour : quietHours.endHour,
      minute: field === 'start' ? quietHours.startMinute : quietHours.endMinute,
    });
  };

  const handleSavePickerTime = () => {
    if (!pickerState) {
      return;
    }
    const nextStartHour =
      pickerState.field === 'start' ? pickerState.hour : quietHours.startHour;
    const nextStartMinute =
      pickerState.field === 'start'
        ? pickerState.minute
        : quietHours.startMinute;
    const nextEndHour =
      pickerState.field === 'end' ? pickerState.hour : quietHours.endHour;
    const nextEndMinute =
      pickerState.field === 'end' ? pickerState.minute : quietHours.endMinute;

    if (nextStartHour === nextEndHour && nextStartMinute === nextEndMinute) {
      setQuietHoursError(
        'Start and end times cannot be the same. Please choose a different time.'
      );
      return;
    }

    setQuietHoursError('');
    setPickerState(null);
    const updated = updateNotificationPreferences(prefs, {
      quietHours: {
        enabled: quietHours.enabled,
        startHour: nextStartHour,
        startMinute: nextStartMinute,
        endHour: nextEndHour,
        endMinute: nextEndMinute,
      },
    });
    if (updated) {
      persistNextPreferences(updated);
    }
  };

  return (
    <View style={styles.root}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.container}>
          {/* Top Navigation Row */}
          <View style={styles.navRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Back to Profile"
              onPress={onBack}
              style={({ pressed }) => [
                styles.backButton,
                pressed && styles.backButtonPressed,
              ]}
            >
              <Text style={styles.backButtonText}>← Profile</Text>
            </Pressable>
          </View>

          {/* Editorial Header */}
          <Text style={styles.eyebrow}>PREFERENCES</Text>
          <Text style={styles.title}>Notification Settings</Text>
          <Text style={styles.subtitle}>
            Choose which alerts you prefer, how often they should be paced, and
            when quiet hours apply.
          </Text>

          {/* OS Notification Permission Card (User-Initiated Only) */}
          <View style={styles.noticeCard}>
            <View style={styles.rowBetween}>
              <Text style={styles.noticeTitle}>Device Permission</Text>
              <Text
                style={[
                  styles.sectionMeta,
                  permission.status === 'denied' && { color: COLORS.error },
                ]}
              >
                {permission.granted
                  ? 'Allowed'
                  : permission.status === 'denied'
                    ? 'Denied'
                    : permission.status === 'unavailable'
                      ? 'Unavailable'
                      : 'Not Requested'}
              </Text>
            </View>
            <Text style={styles.noticeBody}>
              {permission.granted
                ? 'System permission is granted. Local reminders can be delivered on your lock screen according to your preferences and quiet hours. New weather changes are detected only while the app is open.'
                : permission.status === 'denied'
                  ? 'System permission is turned off. To receive lock-screen reminders, enable Notifications for StyleStudio (or Expo Go) in your iOS Settings. Your in-app preferences below remain saved.'
                  : permission.status === 'unavailable'
                    ? 'Local device notifications are unavailable in this runtime. Your in-app preferences are still saved locally.'
                    : 'System permission is required for lock-screen notifications. Enabling categories below only saves your in-app preferences until you allow notifications here.'}
            </Text>
            {!permission.granted && permission.status !== 'unavailable' ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Enable Phone Notifications"
                disabled={isRequestingPermission}
                onPress={handleRequestPermission}
                style={({ pressed }) => [
                  styles.permissionBtn,
                  (pressed || isRequestingPermission) && styles.primaryButtonPressed,
                ]}
              >
                <Text style={styles.permissionBtnText}>
                  {isRequestingPermission
                    ? 'Requesting…'
                    : permission.status === 'denied'
                      ? 'Check Permission Again'
                      : 'Enable Phone Notifications'}
                </Text>
              </Pressable>
            ) : null}
          </View>

          {isLoading ? (
            <Text style={styles.loadingText}>Loading saved preferences…</Text>
          ) : null}

          {saveError ? (
            <View style={styles.errorBanner}>
              <Text style={styles.errorBannerText}>{saveError}</Text>
            </View>
          ) : null}

          {saveFeedback ? (
            <View style={styles.feedbackBanner}>
              <Text style={styles.feedbackBannerText}>{saveFeedback}</Text>
            </View>
          ) : null}

          {/* Master Notification Toggle */}
          <View style={styles.card}>
            <View style={styles.rowBetween}>
              <View style={styles.rowTextWrap}>
                <Text style={styles.cardEyebrow}>MASTER CONTROL</Text>
                <Text style={styles.rowTitle}>Allow Notifications</Text>
                <Text style={styles.rowDescription}>
                  {prefs.enabled
                    ? `${enabledCategoryCount} of ${NOTIFICATION_CATEGORY_META.length} categories enabled in your preferences.`
                    : 'All categories are paused. Turning this back on restores your saved choices.'}
                </Text>
              </View>
              <Switch
                accessibilityLabel="Allow Notifications"
                value={Boolean(prefs.enabled)}
                onValueChange={handleToggleMaster}
                trackColor={{
                  false: COLORS.sand,
                  true: COLORS.burgundy,
                }}
                thumbColor={COLORS.white}
                ios_backgroundColor={COLORS.sand}
              />
            </View>
          </View>

          {/* Independent Categories */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionEyebrow}>CATEGORIES</Text>
              <Text style={styles.sectionMeta}>
                {prefs.enabled
                  ? `${enabledCategoryCount} / ${NOTIFICATION_CATEGORY_META.length}`
                  : 'Paused'}
              </Text>
            </View>
            <Text style={styles.sectionHint}>
              Manage each category independently. Selections are preserved when
              the master control is turned off.
            </Text>

            <View style={styles.cardGroup}>
              {NOTIFICATION_CATEGORY_META.map((cat, idx) => {
                const isSelected = Boolean(
                  prefs.categories && prefs.categories[cat.id]
                );
                return (
                  <View
                    key={cat.id}
                    style={[
                      styles.categoryRow,
                      idx > 0 && styles.categoryDivider,
                      !prefs.enabled && styles.categoryRowMuted,
                    ]}
                  >
                    <View style={styles.rowTextWrap}>
                      <Text style={styles.rowTitle}>{cat.label}</Text>
                      <Text style={styles.rowDescription}>
                        {cat.description}
                      </Text>
                      {!prefs.enabled && isSelected ? (
                        <Text style={styles.pausedHint}>
                          Saved as enabled — paused by master control
                        </Text>
                      ) : null}
                    </View>
                    <Switch
                      accessibilityLabel={`${cat.label}`}
                      value={isSelected}
                      onValueChange={(val) => handleToggleCategory(cat.id, val)}
                      trackColor={{
                        false: COLORS.sand,
                        true: prefs.enabled ? COLORS.burgundy : COLORS.espressoMuted,
                      }}
                      thumbColor={COLORS.white}
                      ios_backgroundColor={COLORS.sand}
                    />
                  </View>
                );
              })}
            </View>
          </View>

          {/* Notification Frequency */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionEyebrow}>FREQUENCY</Text>
              <Text style={styles.sectionMeta}>
                {FREQUENCY_OPTIONS.find((f) => f.id === prefs.frequency)?.label ||
                  'Balanced'}
              </Text>
            </View>
            <Text style={styles.sectionHint}>
              Choose how frequently reminders should be paced.
            </Text>

            <View style={styles.frequencyList}>
              {FREQUENCY_OPTIONS.map((option) => {
                const selected = prefs.frequency === option.id;
                return (
                  <Pressable
                    key={option.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    accessibilityLabel={`${option.label} frequency${selected ? ', selected' : ''}`}
                    onPress={() => handleSelectFrequency(option.id)}
                    style={({ pressed }) => [
                      styles.frequencyCard,
                      selected && styles.frequencyCardSelected,
                      pressed && styles.pressedCard,
                    ]}
                  >
                    <View style={styles.frequencyHeader}>
                      <Text
                        style={[
                          styles.frequencyLabel,
                          selected && styles.frequencyLabelSelected,
                        ]}
                      >
                        {option.label}
                      </Text>
                      <View
                        style={[
                          styles.radioOuter,
                          selected && styles.radioOuterSelected,
                        ]}
                      >
                        {selected ? <View style={styles.radioInner} /> : null}
                      </View>
                    </View>
                    <Text
                      style={[
                        styles.frequencyDescription,
                        selected && styles.frequencyDescriptionSelected,
                      ]}
                    >
                      {option.description}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Quiet Hours */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionEyebrow}>QUIET HOURS</Text>
              <Text style={styles.sectionMeta}>
                {quietHours.enabled
                  ? `${formatTime(quietHours.startHour, quietHours.startMinute)}–${formatTime(quietHours.endHour, quietHours.endMinute)}`
                  : 'Off'}
              </Text>
            </View>
            <Text style={styles.sectionHint}>
              Silence notifications during your chosen local-time window.
            </Text>

            <View style={styles.card}>
              <View style={styles.rowBetween}>
                <View style={styles.rowTextWrap}>
                  <Text style={styles.rowTitle}>Enable Quiet Hours</Text>
                  <Text style={styles.rowDescription}>
                    {quietHours.enabled
                      ? quietOvernight
                        ? 'Overnight schedule (local device time).'
                        : 'Same-day schedule (local device time).'
                      : 'Quiet hours are currently turned off.'}
                  </Text>
                </View>
                <Switch
                  accessibilityLabel="Enable Quiet Hours"
                  value={Boolean(quietHours.enabled)}
                  onValueChange={handleToggleQuietHours}
                  trackColor={{
                    false: COLORS.sand,
                    true: COLORS.burgundy,
                  }}
                  thumbColor={COLORS.white}
                  ios_backgroundColor={COLORS.sand}
                />
              </View>

              <View style={styles.timeButtonsRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Quiet hours start time ${formatTime(quietHours.startHour, quietHours.startMinute)}`}
                  onPress={() => openTimePicker('start')}
                  style={({ pressed }) => [
                    styles.timeButton,
                    !quietHours.enabled && styles.timeButtonMuted,
                    pressed && styles.pressedCard,
                  ]}
                >
                  <Text style={styles.timeButtonLabel}>START</Text>
                  <Text style={styles.timeButtonValue}>
                    {formatTime(quietHours.startHour, quietHours.startMinute)}
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Quiet hours end time ${formatTime(quietHours.endHour, quietHours.endMinute)}`}
                  onPress={() => openTimePicker('end')}
                  style={({ pressed }) => [
                    styles.timeButton,
                    !quietHours.enabled && styles.timeButtonMuted,
                    pressed && styles.pressedCard,
                  ]}
                >
                  <Text style={styles.timeButtonLabel}>END</Text>
                  <Text style={styles.timeButtonValue}>
                    {formatTime(quietHours.endHour, quietHours.endMinute)}
                  </Text>
                </Pressable>
              </View>

              {quietHoursError ? (
                <Text style={styles.quietErrorText}>{quietHoursError}</Text>
              ) : null}
            </View>
          </View>
        </View>
      </ScrollView>

      {/* Luxury Editorial Time Picker Modal */}
      <Modal
        visible={Boolean(pickerState)}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setQuietHoursError('');
          setPickerState(null);
        }}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalEyebrow}>
              {pickerState?.field === 'start'
                ? 'QUIET HOURS START'
                : 'QUIET HOURS END'}
            </Text>
            <Text style={styles.modalTitle}>
              {pickerState
                ? formatTime(pickerState.hour, pickerState.minute)
                : ''}
            </Text>

            <Text style={styles.pickerLabel}>HOUR (24-HOUR)</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.hourScrollContent}
            >
              {HOURS.map((h) => {
                const active = pickerState?.hour === h;
                return (
                  <Pressable
                    key={h}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => {
                      setQuietHoursError('');
                      setPickerState((prev) =>
                        prev ? { ...prev, hour: h } : prev
                      );
                    }}
                    style={[
                      styles.pickerChip,
                      active && styles.pickerChipActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.pickerChipText,
                        active && styles.pickerChipTextActive,
                      ]}
                    >
                      {pad2(h)}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <Text style={styles.pickerLabel}>MINUTE</Text>
            <View style={styles.minuteRow}>
              {MINUTE_OPTIONS.map((m) => {
                const active = pickerState?.minute === m;
                return (
                  <Pressable
                    key={m}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => {
                      setQuietHoursError('');
                      setPickerState((prev) =>
                        prev ? { ...prev, minute: m } : prev
                      );
                    }}
                    style={[
                      styles.minuteChip,
                      active && styles.pickerChipActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.pickerChipText,
                        active && styles.pickerChipTextActive,
                      ]}
                    >
                      :{pad2(m)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {quietHoursError ? (
              <Text style={styles.quietErrorText}>{quietHoursError}</Text>
            ) : null}

            <View style={styles.modalActions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Cancel time selection"
                onPress={() => {
                  setQuietHoursError('');
                  setPickerState(null);
                }}
                style={({ pressed }) => [
                  styles.modalCancelBtn,
                  pressed && styles.pressedCard,
                ]}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Save quiet hour time"
                onPress={handleSavePickerTime}
                style={({ pressed }) => [
                  styles.modalSaveBtn,
                  pressed && styles.primaryButtonPressed,
                ]}
              >
                <Text style={styles.modalSaveText}>Save Time</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.ivory,
  },
  scrollContent: {
    paddingHorizontal: 22,
    paddingTop: 14,
    paddingBottom: 112,
  },
  container: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 18,
  },
  backButton: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
  },
  backButtonPressed: {
    backgroundColor: COLORS.pressedTint,
  },
  backButtonText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.espresso,
    letterSpacing: 0.3,
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 2.2,
    color: COLORS.burgundy,
    marginBottom: 6,
  },
  title: {
    fontFamily: SERIF_FONT,
    fontSize: 30,
    fontWeight: '700',
    color: COLORS.charcoal,
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.espressoMuted,
    marginBottom: 18,
  },
  noticeCard: {
    backgroundColor: COLORS.sandSoft,
    borderWidth: 1,
    borderColor: COLORS.sand,
    borderRadius: 16,
    padding: 15,
    marginBottom: 16,
  },
  noticeTitle: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.6,
    color: COLORS.espresso,
    marginBottom: 4,
  },
  noticeBody: {
    fontSize: 12.5,
    lineHeight: 18,
    color: COLORS.espressoMuted,
  },
  permissionBtn: {
    marginTop: 12,
    paddingVertical: 11,
    paddingHorizontal: 16,
    borderRadius: 999,
    backgroundColor: COLORS.burgundy,
    alignItems: 'center',
  },
  permissionBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.ivory,
  },
  loadingText: {
    fontSize: 13,
    color: COLORS.espressoMuted,
    marginBottom: 12,
  },
  errorBanner: {
    backgroundColor: COLORS.errorTint,
    borderWidth: 1,
    borderColor: 'rgba(142, 42, 50, 0.28)',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginBottom: 14,
  },
  errorBannerText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.error,
  },
  feedbackBanner: {
    backgroundColor: COLORS.burgundyTint,
    borderWidth: 1,
    borderColor: 'rgba(121, 47, 61, 0.20)',
    borderRadius: 12,
    paddingVertical: 9,
    paddingHorizontal: 14,
    marginBottom: 14,
  },
  feedbackBannerText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.burgundy,
  },
  section: {
    marginTop: 24,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  sectionEyebrow: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.8,
    color: COLORS.espresso,
  },
  sectionMeta: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.burgundy,
  },
  sectionHint: {
    fontSize: 12.5,
    lineHeight: 18,
    color: COLORS.espressoMuted,
    marginBottom: 12,
  },
  card: {
    backgroundColor: COLORS.cardSurface,
    borderWidth: 1,
    borderColor: COLORS.sand,
    borderRadius: 18,
    padding: 16,
  },
  cardEyebrow: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.4,
    color: COLORS.burgundy,
    marginBottom: 4,
  },
  cardGroup: {
    backgroundColor: COLORS.cardSurface,
    borderWidth: 1,
    borderColor: COLORS.sand,
    borderRadius: 18,
    paddingHorizontal: 16,
  },
  categoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    gap: 12,
  },
  categoryRowMuted: {
    opacity: 0.72,
  },
  categoryDivider: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(213, 197, 178, 0.7)',
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  rowTextWrap: {
    flex: 1,
  },
  rowTitle: {
    fontFamily: SERIF_FONT,
    fontSize: 15.5,
    fontWeight: '700',
    color: COLORS.charcoal,
    marginBottom: 3,
  },
  rowDescription: {
    fontSize: 12.5,
    lineHeight: 17.5,
    color: COLORS.espressoMuted,
  },
  pausedHint: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.burgundy,
    marginTop: 4,
  },
  frequencyList: {
    gap: 10,
  },
  frequencyCard: {
    backgroundColor: COLORS.cardSurface,
    borderWidth: 1,
    borderColor: COLORS.sand,
    borderRadius: 16,
    padding: 15,
  },
  frequencyCardSelected: {
    backgroundColor: COLORS.burgundyTint,
    borderColor: COLORS.burgundy,
  },
  frequencyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  frequencyLabel: {
    fontFamily: SERIF_FONT,
    fontSize: 15.5,
    fontWeight: '700',
    color: COLORS.charcoal,
  },
  frequencyLabelSelected: {
    color: COLORS.burgundy,
  },
  frequencyDescription: {
    fontSize: 12.5,
    lineHeight: 17.5,
    color: COLORS.espressoMuted,
  },
  frequencyDescriptionSelected: {
    color: COLORS.espresso,
  },
  radioOuter: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: COLORS.sand,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.ivory,
  },
  radioOuterSelected: {
    borderColor: COLORS.burgundy,
  },
  radioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: COLORS.burgundy,
  },
  timeButtonsRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 14,
  },
  timeButton: {
    flex: 1,
    backgroundColor: COLORS.ivory,
    borderWidth: 1,
    borderColor: COLORS.sand,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
    alignItems: 'center',
  },
  timeButtonMuted: {
    opacity: 0.6,
  },
  timeButtonLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.4,
    color: COLORS.espressoMuted,
    marginBottom: 3,
  },
  timeButtonValue: {
    fontFamily: SERIF_FONT,
    fontSize: 21,
    fontWeight: '700',
    color: COLORS.charcoal,
  },
  quietErrorText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.error,
    marginTop: 10,
  },
  pressedCard: {
    opacity: 0.85,
  },
  primaryButtonPressed: {
    backgroundColor: COLORS.burgundyPressed,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(37, 37, 37, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalSheet: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: COLORS.ivory,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: COLORS.sand,
    padding: 20,
  },
  modalEyebrow: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1.8,
    color: COLORS.burgundy,
    textAlign: 'center',
    marginBottom: 4,
  },
  modalTitle: {
    fontFamily: SERIF_FONT,
    fontSize: 32,
    fontWeight: '700',
    color: COLORS.charcoal,
    textAlign: 'center',
    marginBottom: 18,
  },
  pickerLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1.4,
    color: COLORS.espressoMuted,
    marginBottom: 8,
    marginTop: 6,
  },
  hourScrollContent: {
    gap: 8,
    paddingBottom: 8,
  },
  pickerChip: {
    minWidth: 46,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  minuteRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 6,
  },
  minuteChip: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickerChipActive: {
    backgroundColor: COLORS.burgundy,
    borderColor: COLORS.burgundy,
  },
  pickerChipText: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.charcoal,
  },
  pickerChipTextActive: {
    color: COLORS.ivory,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
  },
  modalCancelBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
    alignItems: 'center',
  },
  modalCancelText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  modalSaveBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 999,
    backgroundColor: COLORS.burgundy,
    alignItems: 'center',
  },
  modalSaveText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.ivory,
  },
});
