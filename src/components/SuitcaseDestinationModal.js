import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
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
import {
  compareDateKeys,
  isValidDateKey,
  validateDestinationDates,
} from '../utils/suitcaseModel';
import {
  MIN_CITY_QUERY_LENGTH,
  searchCities,
} from '../utils/suitcaseWeatherService';
import SuitcaseDatePickerModal from './SuitcaseDatePickerModal';

const COLORS = {
  ivory: '#F5F0E8',
  sand: '#D5C5B2',
  surface: '#EFE8DC',
  espresso: '#604638',
  espressoMuted: 'rgba(96, 70, 56, 0.64)',
  burgundy: '#792F3D',
  burgundyPressed: '#632531',
  burgundyTint: 'rgba(121, 47, 61, 0.10)',
  charcoal: '#252525',
  white: '#FFFFFF',
  overlay: 'rgba(37, 37, 37, 0.45)',
  warning: '#7A542E',
  warningTint: 'rgba(122, 84, 46, 0.12)',
  error: '#8E2A32',
  errorTint: 'rgba(142, 42, 50, 0.10)',
};

const SERIF_FONT = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia, serif',
});

/**
 * Add / Edit Destination modal with debounced Open-Meteo city search,
 * manual city fallback, local YYYY-MM-DD date selection, and inline
 * chronology validation that preserves user draft input on errors.
 */
export default function SuitcaseDestinationModal({
  visible = false,
  mode = 'add',
  initialDestination = null,
  minArrivalDate = null,
  validateCandidate = null,
  onSave,
  onClose,
}) {
  const [cityInput, setCityInput] = useState('');
  const [selectedCoords, setSelectedCoords] = useState({
    latitude: null,
    longitude: null,
  });
  const [arrivalDate, setArrivalDate] = useState('');
  const [departureDate, setDepartureDate] = useState('');

  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [hasSearched, setHasSearched] = useState(false);
  const [suppressNextSearch, setSuppressNextSearch] = useState(false);

  const [activeCalendarField, setActiveCalendarField] = useState(null); // 'arrival' | 'departure' | null
  const [validationErrors, setValidationErrors] = useState([]);

  const searchRequestIdRef = useRef(0);

  useEffect(() => {
    if (visible) {
      const initName = initialDestination?.destinationName || '';
      const initLat =
        typeof initialDestination?.latitude === 'number'
          ? initialDestination.latitude
          : null;
      const initLon =
        typeof initialDestination?.longitude === 'number'
          ? initialDestination.longitude
          : null;

      setCityInput(initName);
      setSelectedCoords({ latitude: initLat, longitude: initLon });
      setArrivalDate(initialDestination?.arrivalDate || minArrivalDate || '');
      setDepartureDate(initialDestination?.departureDate || minArrivalDate || '');
      setSearchResults([]);
      setIsSearching(false);
      setSearchError('');
      setHasSearched(false);
      setSuppressNextSearch(Boolean(initName));
      setActiveCalendarField(null);
      setValidationErrors([]);
    }
  }, [visible, initialDestination, minArrivalDate]);

  // Debounced Open-Meteo city search
  useEffect(() => {
    if (!visible) {
      return undefined;
    }
    if (suppressNextSearch) {
      setSuppressNextSearch(false);
      return undefined;
    }

    const trimmed = cityInput.trim();
    if (trimmed.length < MIN_CITY_QUERY_LENGTH) {
      setSearchResults([]);
      setSearchError('');
      setHasSearched(false);
      setIsSearching(false);
      return undefined;
    }

    const requestId = searchRequestIdRef.current + 1;
    searchRequestIdRef.current = requestId;
    setIsSearching(true);
    setSearchError('');

    const timer = setTimeout(async () => {
      const response = await searchCities(trimmed, { limit: 5 });
      if (searchRequestIdRef.current !== requestId) {
        return;
      }
      setIsSearching(false);
      setHasSearched(true);
      if (response.ok) {
        setSearchResults(response.results || []);
        setSearchError('');
      } else {
        setSearchResults([]);
        setSearchError(response.error || 'Unable to search cities right now.');
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [cityInput, visible, suppressNextSearch]);

  const handleCityTextChange = (text) => {
    setCityInput(text);
    // Clearing previously picked coordinates if user edits the text manually
    setSelectedCoords({ latitude: null, longitude: null });
    setValidationErrors([]);
  };

  const handleSelectSuggestion = (city) => {
    setSuppressNextSearch(true);
    setCityInput(city.displayName || city.name);
    setSelectedCoords({
      latitude: city.latitude,
      longitude: city.longitude,
    });
    setSearchResults([]);
    setSearchError('');
    setHasSearched(false);
    setValidationErrors([]);
  };

  const handleCalendarSelect = (dateKey) => {
    if (activeCalendarField === 'arrival') {
      setArrivalDate(dateKey);
      if (!departureDate || (isValidDateKey(departureDate) && compareDateKeys(departureDate, dateKey) < 0)) {
        setDepartureDate(dateKey);
      }
    } else if (activeCalendarField === 'departure') {
      setDepartureDate(dateKey);
    }
    setActiveCalendarField(null);
    setValidationErrors([]);
  };

  const handleSave = () => {
    const trimmedCity = cityInput.trim();
    const errors = [];

    if (!trimmedCity) {
      errors.push('Destination city name is required.');
    }

    const dateCheck = validateDestinationDates({
      arrivalDate,
      departureDate,
    });
    if (!dateCheck.valid) {
      errors.push(...dateCheck.errors);
    }

    const candidate = {
      destinationId: initialDestination?.destinationId,
      destinationName: trimmedCity,
      latitude: selectedCoords.latitude,
      longitude: selectedCoords.longitude,
      arrivalDate: arrivalDate.trim(),
      departureDate: departureDate.trim(),
    };

    if (errors.length === 0 && typeof validateCandidate === 'function') {
      const chronologyCheck = validateCandidate(candidate);
      if (chronologyCheck && chronologyCheck.valid === false) {
        errors.push(...(chronologyCheck.errors || ['Destination dates conflict with trip chronology.']));
      }
    }

    if (errors.length > 0) {
      // Preserve draft inputs so user can fix the issue immediately
      setValidationErrors(errors);
      return;
    }

    if (typeof onSave === 'function') {
      onSave(candidate);
    }
  };

  const hasCoords =
    typeof selectedCoords.latitude === 'number' &&
    typeof selectedCoords.longitude === 'number';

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
            <Text style={styles.title}>
              {mode === 'edit' ? 'Edit Destination' : 'Add Destination'}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cancel destination editor"
              onPress={onClose}
              style={styles.closeBtn}
            >
              <Text style={styles.closeBtnText}>Cancel</Text>
            </Pressable>
          </View>

          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {/* City Search Input */}
            <Text style={styles.label}>Destination City</Text>
            <TextInput
              value={cityInput}
              onChangeText={handleCityTextChange}
              placeholder="Search city (e.g. Paris, France)"
              placeholderTextColor={COLORS.espressoMuted}
              style={styles.input}
              autoCapitalize="words"
              returnKeyType="search"
            />

            {hasCoords ? (
              <Text style={styles.coordsBadge}>
                Live weather coordinates linked ✓
              </Text>
            ) : cityInput.trim().length > 0 ? (
              <View style={styles.manualNotice}>
                <Text style={styles.manualNoticeText}>
                  Manual city entry — you can save as-is, or select a suggested
                  city below to enable live weather.
                </Text>
              </View>
            ) : null}

            {/* Debounced City Suggestions */}
            {isSearching ? (
              <View style={styles.searchStatusRow}>
                <ActivityIndicator size="small" color={COLORS.burgundy} />
                <Text style={styles.searchStatusText}>Searching cities…</Text>
              </View>
            ) : null}

            {searchError ? (
              <Text style={styles.searchErrorText}>{searchError}</Text>
            ) : null}

            {searchResults.length > 0 ? (
              <View style={styles.suggestionsBox}>
                {searchResults.map((city) => (
                  <Pressable
                    key={city.id}
                    accessibilityRole="button"
                    onPress={() => handleSelectSuggestion(city)}
                    style={({ pressed }) => [
                      styles.suggestionRow,
                      pressed && styles.suggestionRowPressed,
                    ]}
                  >
                    <Text style={styles.suggestionName}>{city.name}</Text>
                    <Text style={styles.suggestionSub}>
                      {[city.region, city.country].filter(Boolean).join(', ')}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ) : hasSearched && !isSearching && !searchError && !hasCoords ? (
              <Text style={styles.noResultsText}>
                No matching cities found. You can still save your typed city manually.
              </Text>
            ) : null}

            {/* Arrival & Departure Date Pickers */}
            <View style={styles.dateRow}>
              <View style={styles.dateCol}>
                <Text style={styles.label}>Arrival Date</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Select arrival date"
                  onPress={() => setActiveCalendarField('arrival')}
                  style={({ pressed }) => [
                    styles.dateField,
                    pressed && styles.dateFieldPressed,
                  ]}
                >
                  <Text
                    style={[
                      styles.dateFieldText,
                      !arrivalDate && styles.dateFieldPlaceholder,
                    ]}
                  >
                    {arrivalDate || 'YYYY-MM-DD'}
                  </Text>
                </Pressable>
              </View>

              <View style={styles.dateCol}>
                <Text style={styles.label}>Departure Date</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Select departure date"
                  onPress={() => setActiveCalendarField('departure')}
                  style={({ pressed }) => [
                    styles.dateField,
                    pressed && styles.dateFieldPressed,
                  ]}
                >
                  <Text
                    style={[
                      styles.dateFieldText,
                      !departureDate && styles.dateFieldPlaceholder,
                    ]}
                  >
                    {departureDate || 'YYYY-MM-DD'}
                  </Text>
                </Pressable>
              </View>
            </View>

            {/* Inline Validation Errors */}
            {validationErrors.length > 0 ? (
              <View style={styles.errorBox}>
                {validationErrors.map((err, idx) => (
                  <Text key={`err-${idx}`} style={styles.errorBoxText}>
                    • {err}
                  </Text>
                ))}
              </View>
            ) : null}

            <Pressable
              accessibilityRole="button"
              onPress={handleSave}
              style={({ pressed }) => [
                styles.primaryBtn,
                pressed && styles.primaryBtnPressed,
              ]}
            >
              <Text style={styles.primaryBtnText}>
                {mode === 'edit' ? 'Save Destination' : 'Add to Itinerary'}
              </Text>
            </Pressable>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>

      <SuitcaseDatePickerModal
        visible={activeCalendarField !== null}
        title={
          activeCalendarField === 'departure'
            ? 'Select Departure Date'
            : 'Select Arrival Date'
        }
        selectedDate={
          activeCalendarField === 'departure' ? departureDate : arrivalDate
        }
        minDate={
          activeCalendarField === 'departure'
            ? arrivalDate || minArrivalDate
            : minArrivalDate
        }
        onSelectDate={handleCalendarSelect}
        onClose={() => setActiveCalendarField(null)}
      />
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
    maxHeight: '88%',
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: Platform.OS === 'ios' ? 34 : 20,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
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
    paddingBottom: 12,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.espresso,
    textTransform: 'uppercase',
    letterSpacing: 0.7,
    marginBottom: 6,
    marginTop: 10,
  },
  input: {
    minHeight: 46,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.sand,
    borderRadius: 12,
    paddingHorizontal: 14,
    fontSize: 15,
    color: COLORS.charcoal,
  },
  coordsBadge: {
    marginTop: 6,
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.burgundy,
  },
  manualNotice: {
    marginTop: 8,
    backgroundColor: COLORS.warningTint,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  manualNoticeText: {
    fontSize: 12,
    color: COLORS.warning,
    lineHeight: 17,
  },
  searchStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
  },
  searchStatusText: {
    fontSize: 13,
    color: COLORS.espressoMuted,
  },
  searchErrorText: {
    marginTop: 8,
    fontSize: 12,
    color: COLORS.error,
  },
  suggestionsBox: {
    marginTop: 8,
    backgroundColor: COLORS.white,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.sand,
    overflow: 'hidden',
  },
  suggestionRow: {
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.sand,
    justifyContent: 'center',
  },
  suggestionRowPressed: {
    backgroundColor: COLORS.surface,
  },
  suggestionName: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.charcoal,
  },
  suggestionSub: {
    fontSize: 12,
    color: COLORS.espressoMuted,
    marginTop: 2,
  },
  noResultsText: {
    marginTop: 8,
    fontSize: 12,
    color: COLORS.espressoMuted,
  },
  dateRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 6,
  },
  dateCol: {
    flex: 1,
  },
  dateField: {
    minHeight: 46,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.sand,
    borderRadius: 12,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  dateFieldPressed: {
    backgroundColor: COLORS.sand,
  },
  dateFieldText: {
    fontSize: 15,
    color: COLORS.charcoal,
    fontWeight: '500',
  },
  dateFieldPlaceholder: {
    color: COLORS.espressoMuted,
    fontWeight: '400',
  },
  errorBox: {
    marginTop: 14,
    backgroundColor: COLORS.errorTint,
    borderRadius: 12,
    padding: 12,
    gap: 4,
  },
  errorBoxText: {
    fontSize: 13,
    color: COLORS.error,
    lineHeight: 18,
  },
  primaryBtn: {
    marginTop: 20,
    minHeight: 48,
    borderRadius: 14,
    backgroundColor: COLORS.burgundy,
    justifyContent: 'center',
    alignItems: 'center',
  },
  primaryBtnPressed: {
    backgroundColor: COLORS.burgundyPressed,
  },
  primaryBtnText: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.white,
    letterSpacing: 0.4,
  },
});
