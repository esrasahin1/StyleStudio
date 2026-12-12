import { useEffect, useMemo, useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Modal,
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
  MAX_GARMENTS_PER_TRAVEL_LOOK,
  TRAVEL_LOOK_NAME_MAX_LENGTH,
  TRAVEL_LOOK_NOTE_MAX_LENGTH,
  TRAVEL_LOOK_OCCASION_MAX_LENGTH,
} from '../utils/suitcaseModel';
import {
  getPackedWardrobeGarmentsForTrip,
  TRAVEL_LOOK_STYLIST_LABEL,
} from '../utils/suitcaseTravelLookHelper';
import {
  getDestinationDateKeys,
  TRAVEL_LOOK_TIME_OCCASION_OPTIONS,
  TRAVEL_LOOK_TIME_OF_DAY_OPTIONS,
} from '../utils/travelLookPlannerSync';
import { getGarmentDisplayTitle } from '../utils/wardrobeModel';

const COLORS = {
  ivory: '#F5F0E8',
  sand: '#D5C5B2',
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

function formatShortCity(name) {
  if (typeof name !== 'string' || !name.trim()) {
    return 'Destination';
  }
  return name.split(',')[0].trim();
}

/**
 * Create / Edit / Review Suggested Travel Look modal.
 * Strictly allows selecting garments ONLY from the trip's shared packing list
 * (source === 'wardrobe'), excluding custom essentials and unpacked garments.
 * Enforces uniqueness and the 12-garment maximum.
 */
export default function SuitcaseTravelLookModal({
  visible = false,
  mode = 'create', // 'create' | 'edit' | 'review_suggestion'
  trip = null,
  wardrobeItems = [],
  initialDestinationId = null,
  initialLook = null,
  suggestions = [],
  onSave,
  onClose,
}) {
  const destinations = useMemo(
    () => (Array.isArray(trip?.destinations) ? trip.destinations : []),
    [trip]
  );

  const packedGarments = useMemo(
    () => getPackedWardrobeGarmentsForTrip(trip, wardrobeItems),
    [trip, wardrobeItems]
  );

  const [suggestionIdx, setSuggestionIdx] = useState(0);
  const [name, setName] = useState('');
  const [destinationId, setDestinationId] = useState('');
  const [assignedDate, setAssignedDate] = useState('');
  const [timeOfDay, setTimeOfDay] = useState(null);
  const [occasion, setOccasion] = useState('');
  const [note, setNote] = useState('');
  const [selectedGarmentIds, setSelectedGarmentIds] = useState([]);
  const [source, setSource] = useState('manual');
  const [errorText, setErrorText] = useState('');

  const activeSuggestion =
    mode === 'review_suggestion' && Array.isArray(suggestions)
      ? suggestions[suggestionIdx] || suggestions[0] || null
      : null;

  useEffect(() => {
    if (!visible) {
      return;
    }
    setErrorText('');

    if (mode === 'review_suggestion' && Array.isArray(suggestions) && suggestions.length > 0) {
      setSuggestionIdx(0);
      const first = suggestions[0];
      const targetDestId = first.destinationId || initialDestinationId || destinations[0]?.destinationId || '';
      const targetDest = destinations.find((d) => d.destinationId === targetDestId);
      const destDates = getDestinationDateKeys(targetDest);
      setName(first.name || '');
      setDestinationId(targetDestId);
      setAssignedDate(destDates[0] || '');
      setTimeOfDay(null);
      setOccasion(first.occasion || '');
      setNote(first.note || '');
      setSelectedGarmentIds(Array.isArray(first.garmentIds) ? [...first.garmentIds] : []);
      setSource('rule_based');
      return;
    }

    if (mode === 'edit' && initialLook) {
      const targetDestId = initialLook.destinationId || destinations[0]?.destinationId || '';
      const targetDest = destinations.find((d) => d.destinationId === targetDestId);
      const destDates = getDestinationDateKeys(targetDest);
      setName(initialLook.name || '');
      setDestinationId(targetDestId);
      setAssignedDate(initialLook.assignedDate || destDates[0] || '');
      setTimeOfDay(initialLook.timeOfDay || null);
      setOccasion(initialLook.occasion || '');
      setNote(initialLook.note || '');
      setSelectedGarmentIds(
        Array.isArray(initialLook.garmentIds) ? [...initialLook.garmentIds] : []
      );
      setSource(initialLook.source === 'rule_based' ? 'rule_based' : 'manual');
      return;
    }

    // Manual create
    const fallbackDestId =
      initialDestinationId || destinations[0]?.destinationId || '';
    const existingForDest = (trip?.travelLooks || []).filter(
      (l) => l.destinationId === fallbackDestId
    ).length;
    const targetDest = destinations.find((d) => d.destinationId === fallbackDestId);
    const destDates = getDestinationDateKeys(targetDest);
    const defaultName = targetDest
      ? `${formatShortCity(targetDest.destinationName)} Look ${existingForDest + 1}`
      : 'Travel Look 1';

    setName(defaultName);
    setDestinationId(fallbackDestId);
    setAssignedDate(destDates[0] || '');
    setTimeOfDay(null);
    setOccasion('');
    setNote('');
    setSelectedGarmentIds([]);
    setSource('manual');
  }, [visible, mode, initialLook, initialDestinationId, suggestions, destinations, trip]);

  const handleCycleSuggestion = () => {
    if (!Array.isArray(suggestions) || suggestions.length <= 1) {
      return;
    }
    const nextIdx = (suggestionIdx + 1) % suggestions.length;
    const next = suggestions[nextIdx];
    setSuggestionIdx(nextIdx);
    setName(next.name || '');
    setDestinationId(next.destinationId || destinationId);
    // Preserve any Time / Occasion the user already picked when cycling options.
    setOccasion((prev) =>
      prev && prev.trim()
        ? prev
        : typeof next.occasion === 'string' &&
            TRAVEL_LOOK_TIME_OCCASION_OPTIONS.some(
              (o) => o.toLowerCase() === next.occasion.trim().toLowerCase()
            )
          ? next.occasion.trim()
          : ''
    );
    setNote(next.note || '');
    setSelectedGarmentIds(Array.isArray(next.garmentIds) ? [...next.garmentIds] : []);
    setSource('rule_based');
    setErrorText('');
  };

  const selectedSet = useMemo(
    () => new Set(selectedGarmentIds),
    [selectedGarmentIds]
  );

  // Preserve any garmentIds on an edited look that are no longer in the packing list
  const packedIdSet = useMemo(
    () => new Set(packedGarments.map((g) => g.id)),
    [packedGarments]
  );
  const nonPackedSelectedIds = useMemo(
    () => selectedGarmentIds.filter((id) => !packedIdSet.has(id)),
    [selectedGarmentIds, packedIdSet]
  );

  const handleToggleGarment = (garmentId) => {
    setErrorText('');
    setSelectedGarmentIds((prev) => {
      if (prev.includes(garmentId)) {
        return prev.filter((id) => id !== garmentId);
      }
      if (prev.length >= MAX_GARMENTS_PER_TRAVEL_LOOK) {
        setErrorText(
          `A travel look can include up to ${MAX_GARMENTS_PER_TRAVEL_LOOK} garments.`
        );
        return prev;
      }
      return [...prev, garmentId];
    });
  };

  const activeDestination = useMemo(
    () => destinations.find((d) => d.destinationId === destinationId) || null,
    [destinations, destinationId]
  );

  const availableDates = useMemo(
    () => getDestinationDateKeys(activeDestination),
    [activeDestination]
  );

  const selectedDateWeather = useMemo(() => {
    if (!assignedDate || !activeDestination?.weatherSnapshot) {
      return null;
    }
    const snap = activeDestination.weatherSnapshot;
    if (snap.status !== 'forecast' && snap.status !== 'partial_forecast') {
      return null;
    }
    const daily = snap.dailyByDate && snap.dailyByDate[assignedDate];
    return daily && (typeof daily.tempMinC === 'number' || typeof daily.tempMaxC === 'number')
      ? daily
      : null;
  }, [assignedDate, activeDestination]);

  const handleSave = () => {
    if (!destinationId) {
      setErrorText('Please select a destination for this look.');
      return;
    }
    if (mode !== 'edit' && availableDates.length > 0 && !assignedDate) {
      setErrorText('Please select a travel date for this look.');
      return;
    }
    if (selectedGarmentIds.length === 0) {
      setErrorText('Select at least one garment from your suitcase.');
      return;
    }

    if (typeof onSave === 'function') {
      onSave({
        lookId: mode === 'edit' && initialLook ? initialLook.lookId : null,
        destinationId,
        assignedDate: assignedDate || null,
        timeOfDay: timeOfDay || null,
        name: name.trim().slice(0, TRAVEL_LOOK_NAME_MAX_LENGTH),
        garmentIds: selectedGarmentIds,
        occasion: occasion.trim().slice(0, TRAVEL_LOOK_OCCASION_MAX_LENGTH) || null,
        note: note.trim().slice(0, TRAVEL_LOOK_NOTE_MAX_LENGTH) || null,
        source,
      });
    }
  };

  const modalHeading =
    mode === 'edit'
      ? 'Edit Travel Look'
      : mode === 'review_suggestion'
        ? 'Review Suggested Look'
        : 'New Travel Look';

  return (
    <Modal
      visible={Boolean(visible)}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.overlay}
      >
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={styles.flexOne}>
              {mode === 'review_suggestion' ? (
                <Text style={styles.eyebrow}>{TRAVEL_LOOK_STYLIST_LABEL}</Text>
              ) : null}
              <Text style={styles.title}>{modalHeading}</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close travel look modal"
              onPress={onClose}
              style={styles.closeBtn}
            >
              <Text style={styles.closeBtnText}>
                {mode === 'review_suggestion' ? 'Dismiss' : 'Cancel'}
              </Text>
            </Pressable>
          </View>

          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {mode === 'review_suggestion' && activeSuggestion ? (
              <View style={styles.suggestionBanner}>
                <View style={styles.suggestionBannerTop}>
                  <Text style={styles.suggestionBannerTitle}>
                    Suggestion {suggestionIdx + 1} of {suggestions.length}
                  </Text>
                  {suggestions.length > 1 ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={handleCycleSuggestion}
                      style={styles.nextSuggestionBtn}
                    >
                      <Text style={styles.nextSuggestionText}>
                        Next Option →
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
                <Text style={styles.suggestionBannerSub}>
                  Built strictly from garments already in your suitcase. You can
                  rename or adjust garments before saving.
                </Text>
              </View>
            ) : null}

            {/* Look Name */}
            <Text style={styles.label}>Look Name</Text>
            <TextInput
              value={name}
              onChangeText={(t) => {
                setName(t.slice(0, TRAVEL_LOOK_NAME_MAX_LENGTH));
                setErrorText('');
              }}
              maxLength={TRAVEL_LOOK_NAME_MAX_LENGTH}
              placeholder="e.g. Rome Look 1"
              placeholderTextColor={COLORS.espressoMuted}
              style={styles.input}
            />

            {/* Destination Picker */}
            <Text style={styles.label}>Destination</Text>
            <View style={styles.chipWrap}>
              {destinations.map((dest) => {
                const active = destinationId === dest.destinationId;
                return (
                  <Pressable
                    key={dest.destinationId}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => {
                      setDestinationId(dest.destinationId);
                      const dates = getDestinationDateKeys(dest);
                      setAssignedDate((prev) =>
                        prev && dates.includes(prev) ? prev : dates[0] || ''
                      );
                      setErrorText('');
                    }}
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text
                      style={[styles.chipText, active && styles.chipTextActive]}
                    >
                      {formatShortCity(dest.destinationName)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Travel Date Picker (required on create) */}
            {availableDates.length > 0 ? (
              <>
                <Text style={styles.label}>
                  Travel Date{mode !== 'edit' ? ' *' : ''}
                </Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 8, paddingVertical: 4 }}
                >
                  {availableDates.map((dKey) => {
                    const active = assignedDate === dKey;
                    return (
                      <Pressable
                        key={dKey}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        onPress={() => {
                          setAssignedDate(dKey);
                          setErrorText('');
                        }}
                        style={[styles.chip, active && styles.chipActive]}
                      >
                        <Text
                          style={[styles.chipText, active && styles.chipTextActive]}
                        >
                          {dKey}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
                {selectedDateWeather ? (
                  <Text style={styles.suggestionBannerSub}>
                    Live forecast ({assignedDate}):{' '}
                    {selectedDateWeather.conditionLabel || 'Forecast'}
                    {typeof selectedDateWeather.tempMinC === 'number' &&
                    typeof selectedDateWeather.tempMaxC === 'number'
                      ? ` · ${Math.round(selectedDateWeather.tempMinC)}–${Math.round(selectedDateWeather.tempMaxC)}°C`
                      : ''}
                    {typeof selectedDateWeather.precipitationProbMax === 'number'
                      ? ` · ${selectedDateWeather.precipitationProbMax}% rain`
                      : ''}
                  </Text>
                ) : null}
              </>
            ) : null}

            {/* Independent Optional Time of Day (Daytime / Evening) */}
            <Text style={styles.label}>Time of Day (Optional)</Text>
            <View style={styles.chipWrap}>
              {TRAVEL_LOOK_TIME_OF_DAY_OPTIONS.map((opt) => {
                const active = timeOfDay === opt;
                return (
                  <Pressable
                    key={opt}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => setTimeOfDay(active ? null : opt)}
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text
                      style={[styles.chipText, active && styles.chipTextActive]}
                    >
                      {opt}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Category / Occasion Selector + Optional Custom Text */}
            <Text style={styles.label}>Occasion / Category (Optional)</Text>
            <View style={styles.chipWrap}>
              {TRAVEL_LOOK_TIME_OCCASION_OPTIONS.map((opt) => {
                const active =
                  occasion.trim().toLowerCase() === opt.toLowerCase();
                return (
                  <Pressable
                    key={opt}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => setOccasion(active ? '' : opt)}
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text
                      style={[styles.chipText, active && styles.chipTextActive]}
                    >
                      {opt}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <TextInput
              value={occasion}
              onChangeText={(t) =>
                setOccasion(t.slice(0, TRAVEL_LOOK_OCCASION_MAX_LENGTH))
              }
              maxLength={TRAVEL_LOOK_OCCASION_MAX_LENGTH}
              placeholder="Or type a custom occasion"
              placeholderTextColor={COLORS.espressoMuted}
              style={[styles.input, { marginTop: 8 }]}
            />

            {/* Optional Note */}
            <Text style={styles.label}>Note (Optional)</Text>
            <TextInput
              value={note}
              onChangeText={(t) =>
                setNote(t.slice(0, TRAVEL_LOOK_NOTE_MAX_LENGTH))
              }
              maxLength={TRAVEL_LOOK_NOTE_MAX_LENGTH}
              placeholder="Optional styling note for this stop"
              placeholderTextColor={COLORS.espressoMuted}
              style={[styles.input, styles.noteInput]}
              multiline
            />

            {/* Suitcase Garments Selection */}
            <View style={styles.garmentsHeaderRow}>
              <Text style={styles.label}>
                Select from Suitcase ({selectedGarmentIds.length}/
                {MAX_GARMENTS_PER_TRAVEL_LOOK})
              </Text>
            </View>

            {nonPackedSelectedIds.length > 0 ? (
              <View style={styles.preservedNotice}>
                <Text style={styles.preservedNoticeText}>
                  {nonPackedSelectedIds.length}{' '}
                  {nonPackedSelectedIds.length === 1
                    ? 'garment in this look is'
                    : 'garments in this look are'}{' '}
                  currently not in your packing list and will remain preserved
                  unless removed.
                </Text>
              </View>
            ) : null}

            {packedGarments.length === 0 ? (
              <View style={styles.emptyBox}>
                <Text style={styles.emptyTitle}>
                  No Wardrobe Garments in Suitcase
                </Text>
                <Text style={styles.emptySub}>
                  Add wardrobe garments to your trip's shared packing list
                  first, then combine them into Travel Looks here.
                </Text>
              </View>
            ) : (
              <View style={styles.garmentGrid}>
                {packedGarments.map((garment) => {
                  const isSelected = selectedSet.has(garment.id);
                  const thumbUri = garment.thumbnailUri || garment.imageUri || null;
                  const title = getGarmentDisplayTitle(garment);
                  const catLabel =
                    getWardrobeCategoryLabel(garment.category) || 'Garment';

                  return (
                    <Pressable
                      key={garment.id}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: isSelected }}
                      accessibilityLabel={`${isSelected ? 'Deselect' : 'Select'} ${title}`}
                      onPress={() => handleToggleGarment(garment.id)}
                      style={[
                        styles.garmentTile,
                        isSelected && styles.garmentTileSelected,
                      ]}
                    >
                      <View style={styles.thumbFrame}>
                        {thumbUri ? (
                          <Image
                            source={{ uri: thumbUri }}
                            style={styles.thumbImage}
                            resizeMode="cover"
                          />
                        ) : (
                          <View style={styles.thumbPlaceholder}>
                            <Text style={styles.thumbPlaceholderText}>
                              {catLabel}
                            </Text>
                          </View>
                        )}
                        {isSelected ? (
                          <View style={styles.selectedPill}>
                            <Text style={styles.selectedPillText}>✓</Text>
                          </View>
                        ) : null}
                      </View>
                      <View style={styles.tileInfo}>
                        <Text style={styles.tileTitle} numberOfLines={1}>
                          {title}
                        </Text>
                        <Text style={styles.tileCat} numberOfLines={1}>
                          {catLabel}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            )}

            {errorText ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{errorText}</Text>
              </View>
            ) : null}

            <Pressable
              accessibilityRole="button"
              disabled={selectedGarmentIds.length === 0}
              onPress={handleSave}
              style={({ pressed }) => [
                styles.primaryBtn,
                selectedGarmentIds.length === 0 && styles.primaryBtnDisabled,
                pressed &&
                  selectedGarmentIds.length > 0 &&
                  styles.primaryBtnPressed,
              ]}
            >
              <Text style={styles.primaryBtnText}>
                {mode === 'edit' ? 'Save Changes' : 'Save Travel Look'}
              </Text>
            </Pressable>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: COLORS.overlay,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: COLORS.ivory,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderTopWidth: 1,
    borderColor: COLORS.sand,
    maxHeight: '90%',
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: Platform.OS === 'ios' ? 32 : 18,
  },
  flexOne: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  eyebrow: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.1,
    color: COLORS.burgundy,
    textTransform: 'uppercase',
    marginBottom: 2,
  },
  title: {
    fontFamily: SERIF_FONT,
    fontSize: 20,
    color: COLORS.charcoal,
  },
  closeBtn: {
    minHeight: 44,
    minWidth: 44,
    justifyContent: 'center',
    alignItems: 'flex-end',
  },
  closeBtnText: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  scrollContent: {
    paddingBottom: 14,
  },
  suggestionBanner: {
    backgroundColor: COLORS.burgundyTint,
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
  },
  suggestionBannerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  suggestionBannerTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.burgundy,
  },
  nextSuggestionBtn: {
    minHeight: 32,
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  nextSuggestionText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.burgundy,
  },
  suggestionBannerSub: {
    fontSize: 12,
    color: COLORS.espresso,
    lineHeight: 17,
  },
  label: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.espresso,
    textTransform: 'uppercase',
    letterSpacing: 0.7,
    marginTop: 10,
    marginBottom: 6,
  },
  input: {
    minHeight: 44,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.sand,
    borderRadius: 12,
    paddingHorizontal: 14,
    fontSize: 14,
    color: COLORS.charcoal,
  },
  noteInput: {
    minHeight: 62,
    paddingTop: 10,
    textAlignVertical: 'top',
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    minHeight: 38,
    paddingHorizontal: 14,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.surface,
    justifyContent: 'center',
  },
  chipActive: {
    backgroundColor: COLORS.burgundy,
    borderColor: COLORS.burgundy,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '500',
    color: COLORS.espresso,
  },
  chipTextActive: {
    color: COLORS.white,
    fontWeight: '600',
  },
  garmentsHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  preservedNotice: {
    backgroundColor: COLORS.warningTint,
    borderRadius: 10,
    padding: 10,
    marginBottom: 8,
  },
  preservedNoticeText: {
    fontSize: 12,
    color: COLORS.warning,
    lineHeight: 17,
  },
  emptyBox: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.sand,
    padding: 18,
    alignItems: 'center',
  },
  emptyTitle: {
    fontFamily: SERIF_FONT,
    fontSize: 16,
    color: COLORS.charcoal,
    marginBottom: 4,
  },
  emptySub: {
    fontSize: 12.5,
    color: COLORS.espressoMuted,
    textAlign: 'center',
    lineHeight: 18,
  },
  garmentGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 10,
  },
  garmentTile: {
    width: '48%',
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.sand,
    overflow: 'hidden',
  },
  garmentTileSelected: {
    borderColor: COLORS.burgundy,
    borderWidth: 2,
  },
  thumbFrame: {
    width: '100%',
    aspectRatio: 1.1,
    backgroundColor: COLORS.imageBg,
    position: 'relative',
  },
  thumbImage: {
    width: '100%',
    height: '100%',
  },
  thumbPlaceholder: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  thumbPlaceholderText: {
    fontSize: 11,
    color: COLORS.espressoMuted,
  },
  selectedPill: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: COLORS.burgundy,
    justifyContent: 'center',
    alignItems: 'center',
  },
  selectedPillText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.white,
  },
  tileInfo: {
    padding: 8,
  },
  tileTitle: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.charcoal,
  },
  tileCat: {
    fontSize: 11,
    color: COLORS.espressoMuted,
    marginTop: 1,
  },
  errorBox: {
    marginTop: 12,
    backgroundColor: COLORS.errorTint,
    borderRadius: 10,
    padding: 10,
  },
  errorText: {
    fontSize: 12.5,
    color: COLORS.error,
  },
  primaryBtn: {
    marginTop: 16,
    minHeight: 48,
    borderRadius: 14,
    backgroundColor: COLORS.burgundy,
    justifyContent: 'center',
    alignItems: 'center',
  },
  primaryBtnDisabled: {
    backgroundColor: COLORS.sand,
  },
  primaryBtnPressed: {
    backgroundColor: COLORS.burgundyPressed,
  },
  primaryBtnText: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.white,
  },
});
