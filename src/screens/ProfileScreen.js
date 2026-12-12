import { useMemo, useState } from 'react';
import {
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import ColorPickerWheel from '../components/ColorPickerWheel';
import WeatherLocationCard from '../components/WeatherLocationCard';
import { DISCOVER_STYLES } from '../data/discoverStyles';
import { hsvToHex } from '../utils/colorHarmony';
import { evaluatePersonalColorProfile } from '../utils/personalColor';
import {
  createDefaultNotificationPreferences,
  DEFAULT_QUIET_HOURS,
  NOTIFICATION_CATEGORY_META,
} from '../utils/notificationPreferencesModel';
import {
  addFavoriteColor,
  createUserStyleProfile,
  DEFAULT_USER_STYLE_PREFERENCES,
  FAVORITE_COLOR_OPTIONS,
  getFavoriteColorItems,
  getUserStyleProfileSummary,
  hasAnyUserStylePreferences,
  hasFavoriteColorHex,
  OCCASION_PREFERENCE_OPTIONS,
  removeFavoriteColor,
  SEASON_PREFERENCE_OPTIONS,
  toggleUserStylePreference,
} from '../utils/userStyleProfileModel';

const COLORS = {
  ivory: '#F5F0E8',
  sand: '#D5C5B2',
  sandSoft: 'rgba(213, 197, 178, 0.22)',
  cardSurface: '#EFE8DC',
  espresso: '#604638',
  espressoMuted: 'rgba(96, 70, 56, 0.68)',
  burgundy: '#792F3D',
  burgundyPressed: '#632531',
  burgundyTint: 'rgba(121, 47, 61, 0.10)',
  charcoal: '#252525',
  white: '#FFFFFF',
  swatchBorder: 'rgba(37, 37, 37, 0.18)',
  pressedTint: 'rgba(213, 197, 178, 0.35)',
};

const SERIF_FONT = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia, serif',
});

export default function ProfileScreen({
  isGuest,
  userStyleProfile = null,
  personalColorProfile = null,
  styleDiaryEntries = [],
  notificationPreferences = null,
  weatherLocation = null,
  onOpenStyleDiaryAlbum,
  onOpenNotificationSettings,
  onSaveWeatherLocation,
  onSaveUserStyleProfile,
  onNavigateToCreateAccount,
  onNavigateToSignIn,
  onReturnToWelcome,
}) {
  const activeNotificationPrefs = useMemo(
    () => notificationPreferences || createDefaultNotificationPreferences(),
    [notificationPreferences]
  );

  const notificationSummaryText = useMemo(() => {
    if (!activeNotificationPrefs.enabled) {
      return 'Paused (saved category choices preserved)';
    }
    const enabledCount = NOTIFICATION_CATEGORY_META.filter((cat) =>
      Boolean(
        activeNotificationPrefs.categories &&
          activeNotificationPrefs.categories[cat.id]
      )
    ).length;
    const freqLabel =
      activeNotificationPrefs.frequency === 'minimal'
        ? 'Minimal'
        : activeNotificationPrefs.frequency === 'frequent'
          ? 'Frequent'
          : 'Balanced';
    const qh = activeNotificationPrefs.quietHours || DEFAULT_QUIET_HOURS;
    const pad = (n) => String(n).padStart(2, '0');
    const quietLabel = qh.enabled
      ? `Quiet ${pad(qh.startHour)}:${pad(qh.startMinute)}–${pad(qh.endHour)}:${pad(qh.endMinute)}`
      : 'Quiet hours off';
    return `${freqLabel} · ${enabledCount}/${NOTIFICATION_CATEGORY_META.length} active · ${quietLabel}`;
  }, [activeNotificationPrefs]);
  const activeProfile = useMemo(
    () => createUserStyleProfile(userStyleProfile),
    [userStyleProfile]
  );

  const diaryEntries = useMemo(
    () => (Array.isArray(styleDiaryEntries) ? styleDiaryEntries : []),
    [styleDiaryEntries]
  );

  const previewDiaryEntries = useMemo(
    () => diaryEntries.slice(0, 3),
    [diaryEntries]
  );

  const [colorWheelOpen, setColorWheelOpen] = useState(false);
  const [wheelHue, setWheelHue] = useState(348);
  const [wheelSaturation, setWheelSaturation] = useState(58);
  const [wheelBrightness, setWheelBrightness] = useState(52);
  const [isWheelInteracting, setIsWheelInteracting] = useState(false);
  const [failedDiaryPreviews, setFailedDiaryPreviews] = useState({});

  const diaryCountLabel =
    diaryEntries.length === 1 ? '1 Photo' : `${diaryEntries.length} Photos`;

  const summary = useMemo(
    () => getUserStyleProfileSummary(activeProfile),
    [activeProfile]
  );

  const selectedColorItems = useMemo(
    () => getFavoriteColorItems(activeProfile),
    [activeProfile]
  );

  const currentWheelHex = useMemo(
    () => hsvToHex(wheelHue, wheelSaturation, wheelBrightness),
    [wheelHue, wheelSaturation, wheelBrightness]
  );

  const isCurrentWheelDuplicate = useMemo(
    () => hasFavoriteColorHex(activeProfile, currentWheelHex),
    [activeProfile, currentWheelHex]
  );

  const hasPreferences = hasAnyUserStylePreferences(activeProfile);

  const evaluatedPersonalColor = useMemo(() => {
    if (!personalColorProfile || !personalColorProfile.answers) {
      return null;
    }
    return evaluatePersonalColorProfile(personalColorProfile.answers);
  }, [personalColorProfile]);

  const handleToggle = (field, value) => {
    if (!onSaveUserStyleProfile) {
      return;
    }
    const next = toggleUserStylePreference(activeProfile, field, value);
    if (next) {
      onSaveUserStyleProfile(next);
    }
  };

  const handleAddCustomColor = () => {
    if (!onSaveUserStyleProfile || isCurrentWheelDuplicate) {
      return;
    }
    const next = addFavoriteColor(activeProfile, currentWheelHex);
    if (next) {
      onSaveUserStyleProfile(next);
    }
  };

  const handleRemoveFavoriteColor = (colorToken) => {
    if (!onSaveUserStyleProfile) {
      return;
    }
    const next = removeFavoriteColor(activeProfile, colorToken);
    if (next) {
      onSaveUserStyleProfile(next);
    }
  };

  const handleResetPreferences = () => {
    if (!onSaveUserStyleProfile) {
      return;
    }
    onSaveUserStyleProfile({ ...DEFAULT_USER_STYLE_PREFERENCES });
  };

  return (
    <ScrollView
      scrollEnabled={!isWheelInteracting}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.container}>
        <Text style={styles.eyebrow}>PERSONAL STYLE & ACCOUNT</Text>
        <View style={styles.headerRow}>
          <Text style={styles.title}>Profile</Text>
          <View
            style={[
              styles.savedBadge,
              hasPreferences && styles.savedBadgeActive,
            ]}
          >
            <Text
              style={[
                styles.savedBadgeText,
                hasPreferences && styles.savedBadgeTextActive,
              ]}
            >
              {hasPreferences
                ? `${summary.totalSelected} Saved`
                : 'Default Profile'}
            </Text>
          </View>
        </View>
        <Text style={styles.subtitle}>
          Tailor your aesthetics, palette, occasions, and seasons. These
          preferences are saved locally on your device to personalize styling
          recommendations.
        </Text>

        {/* Personal Color Link Summary (if saved in Color Studio) */}
        {evaluatedPersonalColor ? (
          <View style={styles.personalColorBanner}>
            <View style={styles.personalColorHeader}>
              <Text style={styles.bannerEyebrow}>PERSONAL COLOR PROFILE</Text>
              <Text style={styles.bannerValue}>
                {evaluatedPersonalColor.physical?.undertoneLabel ||
                  'Self-Assessment Saved'}
              </Text>
            </View>
            {Array.isArray(evaluatedPersonalColor.recommendedColors) &&
            evaluatedPersonalColor.recommendedColors.length > 0 ? (
              <View style={styles.bannerSwatches}>
                {evaluatedPersonalColor.recommendedColors
                  .slice(0, 5)
                  .map((swatch) => (
                    <View
                      key={swatch.id || swatch.hex}
                      style={[
                        styles.bannerDot,
                        { backgroundColor: swatch.hex },
                      ]}
                    />
                  ))}
              </View>
            ) : null}
          </View>
        ) : null}

        {/* My Style Diary — Compact Editorial Album Entry Card */}
        <View style={styles.section}>
          <View style={styles.diaryEntryCard}>
            <View style={styles.diaryCardHeaderRow}>
              <Text style={styles.diaryEyebrow}>MY STYLE DIARY</Text>
              <View style={styles.diaryCountBadge}>
                <Text style={styles.diaryCountBadgeText}>{diaryCountLabel}</Text>
              </View>
            </View>

            <Text style={styles.diaryHeading}>Your Personal Look Archive</Text>
            <Text style={styles.diarySubtitle}>
              Your private on-device outfit album.
            </Text>

            {previewDiaryEntries.length > 0 ? (
              <View style={styles.diaryPreviewRow}>
                {previewDiaryEntries.map((entry) => {
                  const displayUri = entry.thumbnailUri || entry.imageUri;
                  const failKey = `${entry.id}:${displayUri}`;
                  const failed = Boolean(failedDiaryPreviews[failKey]);
                  return (
                    <View key={entry.id} style={styles.diaryPreviewSlot}>
                      {displayUri && !failed ? (
                        <Image
                          source={{ uri: displayUri }}
                          style={styles.diaryPreviewImage}
                          resizeMode="cover"
                          onError={() =>
                            setFailedDiaryPreviews((prev) => ({
                              ...prev,
                              [failKey]: true,
                            }))
                          }
                        />
                      ) : (
                        <View style={styles.diaryPreviewFallback}>
                          <Text style={styles.diaryPreviewFallbackText}>
                            Look
                          </Text>
                        </View>
                      )}
                    </View>
                  );
                })}
              </View>
            ) : (
              <View style={styles.diaryEmptyPreview}>
                <Text style={styles.diaryEmptyPreviewText}>
                  Capture outfits you actually wear and revisit your favorite
                  looks anytime.
                </Text>
              </View>
            )}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="View My Album"
              onPress={onOpenStyleDiaryAlbum}
              style={({ pressed }) => [
                styles.diaryViewAlbumBtn,
                pressed && styles.primaryButtonPressed,
              ]}
            >
              <Text style={styles.diaryViewAlbumBtnText}>View My Album</Text>
            </Pressable>
          </View>
        </View>

        {/* 1. Preferred Styles (8 styles from discoverStyles.js) */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionEyebrow}>PREFERRED STYLES</Text>
            <Text style={styles.sectionCount}>
              {activeProfile.preferredStyles.length} / {DISCOVER_STYLES.length}
            </Text>
          </View>
          <Text style={styles.sectionHint}>
            Select the aesthetics that best reflect how you like to dress.
          </Text>

          <View style={styles.styleGrid}>
            {DISCOVER_STYLES.map((styleItem) => {
              const isSelected = activeProfile.preferredStyles.includes(
                styleItem.id
              );
              return (
                <Pressable
                  key={styleItem.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  accessibilityLabel={`${styleItem.name} style${isSelected ? ', selected' : ''}`}
                  onPress={() => handleToggle('preferredStyles', styleItem.id)}
                  style={({ pressed }) => [
                    styles.styleCard,
                    isSelected && styles.styleCardSelected,
                    pressed && styles.pressedCard,
                  ]}
                >
                  <View style={styles.styleCardTopRow}>
                    <Text
                      style={[
                        styles.styleCardName,
                        isSelected && styles.styleCardNameSelected,
                      ]}
                      numberOfLines={1}
                    >
                      {styleItem.name}
                    </Text>
                    <View
                      style={[
                        styles.checkCircle,
                        isSelected && styles.checkCircleSelected,
                      ]}
                    >
                      {isSelected ? (
                        <Text style={styles.checkMark}>✓</Text>
                      ) : null}
                    </View>
                  </View>

                  <Text
                    style={[
                      styles.styleCardSubtitle,
                      isSelected && styles.styleCardSubtitleSelected,
                    ]}
                    numberOfLines={1}
                  >
                    {styleItem.subtitle}
                  </Text>

                  {Array.isArray(styleItem.palette) &&
                  styleItem.palette.length > 0 ? (
                    <View style={styles.paletteDotRow}>
                      {styleItem.palette.slice(0, 5).map((color) => (
                        <View
                          key={`${styleItem.id}-${color.hex}`}
                          style={[
                            styles.paletteDot,
                            { backgroundColor: color.hex },
                          ]}
                        />
                      ))}
                    </View>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* 2. Favorite Colors */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionEyebrow}>FAVORITE COLORS</Text>
            <Text style={styles.sectionCount}>
              {selectedColorItems.length} selected
            </Text>
          </View>
          <Text style={styles.sectionHint}>
            Choose curated tones or create your own shades with the custom color
            wheel.
          </Text>

          {/* Selected Favorite Swatches (Predefined + Custom) */}
          {selectedColorItems.length > 0 ? (
            <View style={styles.selectedPaletteBox}>
              <Text style={styles.selectedPaletteLabel}>
                YOUR FAVORITE PALETTE (TAP TO REMOVE)
              </Text>
              <View style={styles.selectedSwatchRow}>
                {selectedColorItems.map((item) => (
                  <Pressable
                    key={item.hex}
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${item.label} (${item.hex}) from favorite colors`}
                    onPress={() => handleRemoveFavoriteColor(item.token)}
                    style={({ pressed }) => [
                      styles.selectedSwatchItem,
                      pressed && styles.pressedCard,
                    ]}
                  >
                    <View style={styles.selectedSwatchCircleWrap}>
                      <View
                        style={[
                          styles.selectedSwatchCircle,
                          { backgroundColor: item.hex },
                        ]}
                      />
                      <View style={styles.removeBadge}>
                        <Text style={styles.removeBadgeText}>×</Text>
                      </View>
                    </View>
                    <Text style={styles.selectedSwatchName} numberOfLines={1}>
                      {item.isCustom ? item.hex : item.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}

          {/* Quick-Select Predefined Editorial Colors (14 preserved) */}
          <View style={styles.chipWrap}>
            {FAVORITE_COLOR_OPTIONS.map((colorItem) => {
              const isSelected = hasFavoriteColorHex(
                activeProfile,
                colorItem.hex
              );
              return (
                <Pressable
                  key={colorItem.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  accessibilityLabel={`${colorItem.label} color${isSelected ? ', selected' : ''}`}
                  onPress={() => handleToggle('favoriteColors', colorItem.id)}
                  style={({ pressed }) => [
                    styles.colorChip,
                    isSelected && styles.chipSelected,
                    pressed && styles.pressedCard,
                  ]}
                >
                  <View
                    style={[
                      styles.colorSwatch,
                      { backgroundColor: colorItem.hex },
                      isSelected && styles.colorSwatchSelected,
                    ]}
                  />
                  <Text
                    style={[
                      styles.chipLabel,
                      isSelected && styles.chipLabelSelected,
                    ]}
                  >
                    {colorItem.label}
                  </Text>
                  {isSelected ? (
                    <Text style={styles.chipCheck}>✓</Text>
                  ) : null}
                </Pressable>
              );
            })}
          </View>

          {/* Interactive Custom Color Wheel Toggle & Panel */}
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: colorWheelOpen }}
            accessibilityLabel={
              colorWheelOpen
                ? 'Hide Custom Color Wheel'
                : 'Open Custom Color Wheel'
            }
            onPress={() => setColorWheelOpen((prev) => !prev)}
            style={({ pressed }) => [
              styles.wheelToggleButton,
              colorWheelOpen && styles.wheelToggleButtonActive,
              pressed && styles.pressedCard,
            ]}
          >
            <View style={styles.wheelToggleLeft}>
              <View
                style={[
                  styles.wheelTogglePreviewDot,
                  { backgroundColor: currentWheelHex },
                ]}
              />
              <Text
                style={[
                  styles.wheelToggleText,
                  colorWheelOpen && styles.wheelToggleTextActive,
                ]}
              >
                {colorWheelOpen
                  ? 'Hide Custom Color Wheel'
                  : '+ Pick a Custom Color'}
              </Text>
            </View>
            <Text
              style={[
                styles.wheelToggleHex,
                colorWheelOpen && styles.wheelToggleTextActive,
              ]}
            >
              {colorWheelOpen ? '▲' : currentWheelHex}
            </Text>
          </Pressable>

          {colorWheelOpen ? (
            <View style={styles.customWheelContainer}>
              <ColorPickerWheel
                hue={wheelHue}
                saturation={wheelSaturation}
                brightness={wheelBrightness}
                onChangeHue={setWheelHue}
                onChangeShade={(nextSat, nextVal) => {
                  setWheelSaturation(nextSat);
                  setWheelBrightness(nextVal);
                }}
                onGestureStart={() => setIsWheelInteracting(true)}
                onGestureEnd={() => setIsWheelInteracting(false)}
                activeSlotLabel="Custom Shade"
              />

              <View style={styles.wheelFooterRow}>
                <View style={styles.wheelReadout}>
                  <View
                    style={[
                      styles.wheelFooterSwatch,
                      { backgroundColor: currentWheelHex },
                    ]}
                  />
                  <View>
                    <Text style={styles.wheelFooterHex}>{currentWheelHex}</Text>
                    <Text style={styles.wheelFooterMeta}>
                      Sat {wheelSaturation}% · Light {wheelBrightness}%
                    </Text>
                  </View>
                </View>

                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ disabled: isCurrentWheelDuplicate }}
                  accessibilityLabel={
                    isCurrentWheelDuplicate
                      ? `${currentWheelHex} is already in favorite colors`
                      : `Add ${currentWheelHex} to favorite colors`
                  }
                  disabled={isCurrentWheelDuplicate}
                  onPress={handleAddCustomColor}
                  style={({ pressed }) => [
                    styles.addColorButton,
                    isCurrentWheelDuplicate && styles.addColorButtonDisabled,
                    pressed &&
                      !isCurrentWheelDuplicate &&
                      styles.primaryButtonPressed,
                  ]}
                >
                  <Text
                    style={[
                      styles.addColorButtonText,
                      isCurrentWheelDuplicate &&
                        styles.addColorButtonTextDisabled,
                    ]}
                  >
                    {isCurrentWheelDuplicate ? 'Already Added' : 'Add Color'}
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : null}
        </View>

        {/* 3. Lifestyle & Occasions */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionEyebrow}>LIFESTYLE & OCCASIONS</Text>
            <Text style={styles.sectionCount}>
              {activeProfile.occasions.length} selected
            </Text>
          </View>
          <Text style={styles.sectionHint}>
            Highlight the settings you dress for most often.
          </Text>

          <View style={styles.chipWrap}>
            {OCCASION_PREFERENCE_OPTIONS.map((occasion) => {
              const isSelected = activeProfile.occasions.includes(occasion.id);
              return (
                <Pressable
                  key={occasion.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  accessibilityLabel={`${occasion.label}${isSelected ? ', selected' : ''}`}
                  onPress={() => handleToggle('occasions', occasion.id)}
                  style={({ pressed }) => [
                    styles.pillChip,
                    isSelected && styles.chipSelected,
                    pressed && styles.pressedCard,
                  ]}
                >
                  <Text
                    style={[
                      styles.chipLabel,
                      isSelected && styles.chipLabelSelected,
                    ]}
                  >
                    {occasion.label}
                  </Text>
                  {isSelected ? (
                    <Text style={styles.chipCheck}>✓</Text>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* 4. Preferred Seasons */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionEyebrow}>PREFERRED SEASONS</Text>
            <Text style={styles.sectionCount}>
              {activeProfile.preferredSeasons.length} /{' '}
              {SEASON_PREFERENCE_OPTIONS.length}
            </Text>
          </View>
          <Text style={styles.sectionHint}>
            Prioritize outfits for your current or favorite climates.
          </Text>

          <View style={styles.seasonRow}>
            {SEASON_PREFERENCE_OPTIONS.map((season) => {
              const isSelected = activeProfile.preferredSeasons.includes(
                season.id
              );
              return (
                <Pressable
                  key={season.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  accessibilityLabel={`${season.label} season${isSelected ? ', selected' : ''}`}
                  onPress={() => handleToggle('preferredSeasons', season.id)}
                  style={({ pressed }) => [
                    styles.seasonChip,
                    isSelected && styles.chipSelected,
                    pressed && styles.pressedCard,
                  ]}
                >
                  <Text
                    style={[
                      styles.chipLabel,
                      isSelected && styles.chipLabelSelected,
                    ]}
                  >
                    {season.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {hasPreferences ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear Style Preferences"
              onPress={handleResetPreferences}
              style={({ pressed }) => [
                styles.resetButton,
                pressed && styles.exitButtonPressed,
              ]}
            >
              <Text style={styles.resetButtonText}>
                Clear Style Preferences
              </Text>
            </Pressable>
          ) : null}
        </View>

        <View style={styles.divider} />

        {/* Weather Location Card (Daily Weather Calendar) */}
        <View style={styles.section}>
          <WeatherLocationCard
            weatherLocation={weatherLocation}
            onSaveWeatherLocation={onSaveWeatherLocation}
          />
        </View>

        <View style={styles.divider} />

        {/* Notification Settings Entry Card */}
        <View style={styles.section}>
          <View style={styles.diaryEntryCard}>
            <View style={styles.diaryCardHeaderRow}>
              <Text style={styles.diaryEyebrow}>PREFERENCES</Text>
              <View style={styles.diaryCountBadge}>
                <Text style={styles.diaryCountBadgeText}>
                  {activeNotificationPrefs.enabled ? 'On' : 'Paused'}
                </Text>
              </View>
            </View>
            <Text style={styles.diaryHeading}>Notification Settings</Text>
            <Text style={styles.diarySubtitle}>{notificationSummaryText}</Text>
            <Text style={styles.notificationNote}>
              Saved locally as in-app preferences only. System notification
              permission is not requested yet.
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Manage Notifications"
              onPress={onOpenNotificationSettings}
              style={({ pressed }) => [
                styles.secondaryButton,
                styles.notificationManageBtn,
                pressed && styles.secondaryButtonPressed,
              ]}
            >
              <Text style={styles.secondaryButtonText}>
                Manage Notifications
              </Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.divider} />

        {/* Account & Session Flows (Preserved) */}
        <View style={styles.statusBlock}>
          <Text style={styles.statusLabel}>
            {isGuest ? 'GUEST MODE ACTIVE' : 'SESSION STATUS'}
          </Text>
          <Text style={styles.statusTitle}>
            {isGuest ? 'Browsing as a Guest' : 'StyleStudio Member'}
          </Text>
          <Text style={styles.statusBody}>
            {isGuest
              ? 'Your style preferences, wardrobe, and outfits are stored locally on this device. Create an account or sign in anytime.'
              : 'Your personal profile preferences are saved locally on this device.'}
          </Text>
        </View>

        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Create Account"
            onPress={onNavigateToCreateAccount}
            style={({ pressed }) => [
              styles.buttonBase,
              styles.primaryButton,
              pressed && styles.primaryButtonPressed,
            ]}
          >
            <Text style={styles.primaryButtonText}>Create Account</Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Sign In"
            onPress={onNavigateToSignIn}
            style={({ pressed }) => [
              styles.buttonBase,
              styles.secondaryButton,
              pressed && styles.secondaryButtonPressed,
            ]}
          >
            <Text style={styles.secondaryButtonText}>Sign In</Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Exit Guest Mode and Return to Welcome Screen"
            onPress={onReturnToWelcome}
            style={({ pressed }) => [
              styles.exitButton,
              pressed && styles.exitButtonPressed,
            ]}
          >
            <Text style={styles.exitButtonText}>
              Exit Guest Mode & Return to Welcome
            </Text>
          </Pressable>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 22,
    paddingTop: 18,
    paddingBottom: 34,
  },
  container: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 2.2,
    color: COLORS.espresso,
    marginBottom: 6,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  title: {
    fontFamily: SERIF_FONT,
    fontSize: 32,
    lineHeight: 38,
    fontWeight: '400',
    color: COLORS.charcoal,
  },
  savedBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.sandSoft,
  },
  savedBadgeActive: {
    borderColor: COLORS.burgundy,
    backgroundColor: COLORS.burgundyTint,
  },
  savedBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.4,
    color: COLORS.espresso,
  },
  savedBadgeTextActive: {
    color: COLORS.burgundy,
  },
  subtitle: {
    marginTop: 8,
    fontSize: 13.5,
    lineHeight: 20,
    color: COLORS.espresso,
  },
  personalColorBanner: {
    marginTop: 18,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  personalColorHeader: {
    flex: 1,
  },
  bannerEyebrow: {
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 1.6,
    color: COLORS.burgundy,
    marginBottom: 3,
  },
  bannerValue: {
    fontFamily: SERIF_FONT,
    fontSize: 15,
    color: COLORS.charcoal,
  },
  bannerSwatches: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  bannerDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.swatchBorder,
  },
  section: {
    marginTop: 24,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  sectionEyebrow: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.8,
    color: COLORS.charcoal,
  },
  sectionCount: {
    fontSize: 11.5,
    fontWeight: '600',
    color: COLORS.espressoMuted,
  },
  sectionHint: {
    fontSize: 12.5,
    lineHeight: 18,
    color: COLORS.espressoMuted,
    marginBottom: 12,
  },
  styleGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  styleCard: {
    width: '48.3%',
    paddingHorizontal: 13,
    paddingVertical: 12,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
  },
  styleCardSelected: {
    borderColor: COLORS.burgundy,
    backgroundColor: COLORS.burgundy,
  },
  pressedCard: {
    opacity: 0.86,
  },
  styleCardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    marginBottom: 3,
  },
  styleCardName: {
    flex: 1,
    fontFamily: SERIF_FONT,
    fontSize: 15.5,
    color: COLORS.charcoal,
  },
  styleCardNameSelected: {
    color: COLORS.ivory,
  },
  checkCircle: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: COLORS.sand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkCircleSelected: {
    borderColor: COLORS.ivory,
    backgroundColor: COLORS.ivory,
  },
  checkMark: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.burgundy,
  },
  styleCardSubtitle: {
    fontSize: 11.5,
    color: COLORS.espressoMuted,
    marginBottom: 9,
  },
  styleCardSubtitleSelected: {
    color: 'rgba(245, 240, 232, 0.84)',
  },
  paletteDotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  paletteDot: {
    width: 11,
    height: 11,
    borderRadius: 5.5,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.swatchBorder,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  selectedPaletteBox: {
    marginBottom: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
  },
  selectedPaletteLabel: {
    fontSize: 9.5,
    fontWeight: '600',
    letterSpacing: 1.5,
    color: COLORS.espressoMuted,
    marginBottom: 10,
  },
  selectedSwatchRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  selectedSwatchItem: {
    width: 58,
    alignItems: 'center',
  },
  selectedSwatchCircleWrap: {
    position: 'relative',
    marginBottom: 5,
  },
  selectedSwatchCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: COLORS.swatchBorder,
  },
  removeBadge: {
    position: 'absolute',
    top: -3,
    right: -4,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: COLORS.charcoal,
    borderWidth: 1,
    borderColor: COLORS.ivory,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeBadgeText: {
    fontSize: 11,
    lineHeight: 13,
    fontWeight: '700',
    color: COLORS.ivory,
  },
  selectedSwatchName: {
    fontSize: 10,
    fontWeight: '600',
    color: COLORS.espresso,
    textAlign: 'center',
  },
  wheelToggleButton: {
    marginTop: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: COLORS.espresso,
    backgroundColor: 'transparent',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  wheelToggleButtonActive: {
    borderColor: COLORS.burgundy,
    backgroundColor: COLORS.burgundyTint,
  },
  wheelToggleLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  wheelTogglePreviewDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: COLORS.swatchBorder,
  },
  wheelToggleText: {
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.3,
    color: COLORS.espresso,
  },
  wheelToggleTextActive: {
    color: COLORS.burgundy,
  },
  wheelToggleHex: {
    fontSize: 11.5,
    fontWeight: '600',
    letterSpacing: 0.8,
    color: COLORS.espressoMuted,
  },
  customWheelContainer: {
    marginTop: 12,
  },
  wheelFooterRow: {
    marginTop: -10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  wheelReadout: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  wheelFooterSwatch: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1.5,
    borderColor: COLORS.swatchBorder,
  },
  wheelFooterHex: {
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: COLORS.charcoal,
  },
  wheelFooterMeta: {
    fontSize: 11,
    color: COLORS.espressoMuted,
    marginTop: 1,
  },
  addColorButton: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 4,
    backgroundColor: COLORS.burgundy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addColorButtonDisabled: {
    backgroundColor: COLORS.sandSoft,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
  },
  addColorButtonText: {
    fontSize: 12.5,
    fontWeight: '600',
    letterSpacing: 0.5,
    color: COLORS.ivory,
  },
  addColorButtonTextDisabled: {
    color: COLORS.espressoMuted,
  },
  colorChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
  },
  pillChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
  },
  chipSelected: {
    borderColor: COLORS.burgundy,
    backgroundColor: COLORS.burgundy,
  },
  colorSwatch: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: COLORS.swatchBorder,
  },
  colorSwatchSelected: {
    borderColor: COLORS.ivory,
  },
  chipLabel: {
    fontSize: 12.5,
    fontWeight: '500',
    color: COLORS.charcoal,
  },
  chipLabelSelected: {
    color: COLORS.ivory,
    fontWeight: '600',
  },
  chipCheck: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.ivory,
  },
  seasonRow: {
    flexDirection: 'row',
    gap: 8,
  },
  seasonChip: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
  },
  resetButton: {
    alignSelf: 'flex-start',
    marginTop: 12,
    paddingVertical: 6,
    paddingHorizontal: 2,
    borderRadius: 4,
  },
  resetButtonText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.burgundy,
    textDecorationLine: 'underline',
  },
  divider: {
    width: '100%',
    height: StyleSheet.hairlineWidth,
    backgroundColor: COLORS.sand,
    marginVertical: 26,
  },
  statusBlock: {
    paddingHorizontal: 18,
    paddingVertical: 18,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.sandSoft,
    marginBottom: 16,
  },
  statusLabel: {
    fontSize: 10.5,
    fontWeight: '600',
    letterSpacing: 1.8,
    color: COLORS.burgundy,
    marginBottom: 6,
  },
  statusTitle: {
    fontFamily: SERIF_FONT,
    fontSize: 20,
    lineHeight: 26,
    color: COLORS.charcoal,
    marginBottom: 6,
  },
  statusBody: {
    fontSize: 13.5,
    lineHeight: 21,
    color: COLORS.espresso,
  },
  actions: {
    gap: 12,
  },
  buttonBase: {
    width: '100%',
    height: 52,
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  primaryButton: {
    backgroundColor: COLORS.burgundy,
  },
  primaryButtonPressed: {
    backgroundColor: COLORS.burgundyPressed,
  },
  primaryButtonText: {
    color: COLORS.ivory,
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: 0.8,
  },
  secondaryButton: {
    backgroundColor: 'transparent',
    borderWidth: 1.25,
    borderColor: COLORS.espresso,
  },
  secondaryButtonPressed: {
    backgroundColor: COLORS.pressedTint,
  },
  secondaryButtonText: {
    color: COLORS.espresso,
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: 0.8,
  },
  exitButton: {
    width: '100%',
    height: 44,
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  exitButtonPressed: {
    backgroundColor: COLORS.pressedTint,
  },
  exitButtonText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: COLORS.espresso,
    letterSpacing: 0.3,
    textDecorationLine: 'underline',
  },
  diaryEntryCard: {
    paddingHorizontal: 18,
    paddingVertical: 18,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
  },
  diaryCardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 6,
  },
  diaryEyebrow: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1.8,
    color: COLORS.burgundy,
  },
  diaryCountBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.ivory,
  },
  diaryCountBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  diaryHeading: {
    fontFamily: SERIF_FONT,
    fontSize: 21,
    lineHeight: 27,
    color: COLORS.charcoal,
    marginBottom: 4,
  },
  diarySubtitle: {
    fontSize: 13,
    lineHeight: 18,
    color: COLORS.espressoMuted,
    marginBottom: 14,
  },
  diaryPreviewRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  diaryPreviewSlot: {
    flex: 1,
    maxWidth: '32%',
    aspectRatio: 0.82,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.sandSoft,
    overflow: 'hidden',
  },
  diaryPreviewImage: {
    width: '100%',
    height: '100%',
  },
  diaryPreviewFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  diaryPreviewFallbackText: {
    fontSize: 11,
    color: COLORS.espressoMuted,
  },
  diaryEmptyPreview: {
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.ivory,
    marginBottom: 14,
  },
  diaryEmptyPreviewText: {
    fontSize: 12.5,
    lineHeight: 18,
    color: COLORS.espressoMuted,
    textAlign: 'center',
  },
  diaryViewAlbumBtn: {
    width: '100%',
    minHeight: 46,
    borderRadius: 6,
    backgroundColor: COLORS.burgundy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  diaryViewAlbumBtnText: {
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: 0.5,
    color: COLORS.white,
  },
  notificationNote: {
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.espressoMuted,
    marginTop: 4,
    marginBottom: 14,
  },
  notificationManageBtn: {
    width: '100%',
    minHeight: 46,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
