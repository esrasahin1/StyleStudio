import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { requestAndResolveAutomaticLocation } from '../services/deviceLocationService';
import { searchCities } from '../utils/suitcaseWeatherService';
import {
  createManualWeatherLocation,
  WEATHER_LOCATION_MODES,
} from '../utils/weatherLocationModel';

const COLORS = {
  ivory: '#F5F0E8',
  sand: '#D5C5B2',
  cardSurface: '#EFE8DC',
  espresso: '#604638',
  espressoMuted: 'rgba(96, 70, 56, 0.68)',
  burgundy: '#792F3D',
  burgundyPressed: '#632531',
  burgundyTint: 'rgba(121, 47, 61, 0.10)',
  charcoal: '#252525',
  white: '#FFFFFF',
  error: '#8E2A32',
};

const SERIF_FONT = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia, serif',
});

/**
 * Profile card for choosing Weather Location (Automatic Location or Manual City).
 * Never requests location permission until the user explicitly selects Automatic Location.
 */
export default function WeatherLocationCard({
  weatherLocation = null,
  onSaveWeatherLocation,
}) {
  const [selectedMode, setSelectedMode] = useState(
    weatherLocation?.mode || WEATHER_LOCATION_MODES.MANUAL
  );
  const [cityQuery, setCityQuery] = useState('');
  const [results, setResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (weatherLocation?.mode) {
      setSelectedMode(weatherLocation.mode);
    }
  }, [weatherLocation?.mode]);

  const handleUseAutomatic = async () => {
    if (isLocating) return;
    setSelectedMode(WEATHER_LOCATION_MODES.AUTOMATIC);
    setErrorMessage('');
    setStatusMessage('');
    setIsLocating(true);
    try {
      const outcome = await requestAndResolveAutomaticLocation();
      if (!isMountedRef.current) return;
      if (!outcome.ok || !outcome.location) {
        setErrorMessage(
          outcome.error ||
            'Could not access your location. You can choose Manual City instead.'
        );
        return;
      }
      const saved =
        typeof onSaveWeatherLocation === 'function'
          ? await onSaveWeatherLocation(outcome.location)
          : true;
      if (!isMountedRef.current) return;
      if (saved) {
        setStatusMessage(`Weather location set to ${outcome.location.label}.`);
      } else {
        setErrorMessage('Could not save your weather location. Please try again.');
      }
    } finally {
      if (isMountedRef.current) {
        setIsLocating(false);
      }
    }
  };

  const handleSearchCities = async () => {
    const trimmed = cityQuery.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setErrorMessage('Please enter at least 2 characters to search for a city.');
      return;
    }
    setErrorMessage('');
    setStatusMessage('');
    setIsSearching(true);
    try {
      const res = await searchCities(trimmed);
      if (!isMountedRef.current) return;
      if (!res.ok) {
        setResults([]);
        setErrorMessage(res.error || 'Could not search cities right now.');
        return;
      }
      setResults(res.results || []);
      if (!res.results || res.results.length === 0) {
        setErrorMessage('No matching cities found. Try a different spelling.');
      }
    } finally {
      if (isMountedRef.current) {
        setIsSearching(false);
      }
    }
  };

  const handleSelectCity = async (city) => {
    const loc = createManualWeatherLocation(city);
    if (!loc) {
      setErrorMessage('Selected city is missing valid coordinates.');
      return;
    }
    setErrorMessage('');
    setStatusMessage('');
    const saved =
      typeof onSaveWeatherLocation === 'function'
        ? await onSaveWeatherLocation(loc)
        : true;
    if (!isMountedRef.current) return;
    if (saved) {
      setResults([]);
      setCityQuery('');
      setStatusMessage(`Weather location set to ${loc.label}.`);
    } else {
      setErrorMessage('Could not save your selected city. Please try again.');
    }
  };

  const currentLabel = weatherLocation?.label || 'No location selected';
  const modeBadge =
    weatherLocation?.mode === WEATHER_LOCATION_MODES.AUTOMATIC
      ? 'Automatic'
      : weatherLocation?.mode === WEATHER_LOCATION_MODES.MANUAL
        ? 'Manual'
        : 'Not Set';

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <Text style={styles.eyebrow}>WEATHER LOCATION</Text>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{modeBadge}</Text>
        </View>
      </View>

      <Text style={styles.title}>{currentLabel}</Text>
      <Text style={styles.subtitle}>
        Used for non-travel dates in Outfit Planner. Trip destination weather
        always takes priority on travel dates.
      </Text>

      <View style={styles.modeRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{
            selected: selectedMode === WEATHER_LOCATION_MODES.AUTOMATIC,
          }}
          onPress={() => {
            setSelectedMode(WEATHER_LOCATION_MODES.AUTOMATIC);
            setErrorMessage('');
            setStatusMessage('');
          }}
          style={[
            styles.modeChip,
            selectedMode === WEATHER_LOCATION_MODES.AUTOMATIC &&
              styles.modeChipActive,
          ]}
        >
          <Text
            style={[
              styles.modeChipText,
              selectedMode === WEATHER_LOCATION_MODES.AUTOMATIC &&
                styles.modeChipTextActive,
            ]}
          >
            Automatic Location
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityState={{
            selected: selectedMode === WEATHER_LOCATION_MODES.MANUAL,
          }}
          onPress={() => {
            setSelectedMode(WEATHER_LOCATION_MODES.MANUAL);
            setErrorMessage('');
            setStatusMessage('');
          }}
          style={[
            styles.modeChip,
            selectedMode === WEATHER_LOCATION_MODES.MANUAL &&
              styles.modeChipActive,
          ]}
        >
          <Text
            style={[
              styles.modeChipText,
              selectedMode === WEATHER_LOCATION_MODES.MANUAL &&
                styles.modeChipTextActive,
            ]}
          >
            Manual City
          </Text>
        </Pressable>
      </View>

      {selectedMode === WEATHER_LOCATION_MODES.AUTOMATIC ? (
        <View style={styles.panel}>
          <Text style={styles.panelHint}>
            Permission is requested only when you tap the button below.
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Use Current Location"
            disabled={isLocating}
            onPress={handleUseAutomatic}
            style={({ pressed }) => [
              styles.primaryBtn,
              (pressed || isLocating) && { backgroundColor: COLORS.burgundyPressed },
            ]}
          >
            {isLocating ? (
              <ActivityIndicator size="small" color={COLORS.ivory} />
            ) : (
              <Text style={styles.primaryBtnText}>Use Current Location</Text>
            )}
          </Pressable>
        </View>
      ) : (
        <View style={styles.panel}>
          <Text style={styles.panelHint}>
            Search and save a city without granting location permission.
          </Text>
          <View style={styles.searchRow}>
            <TextInput
              value={cityQuery}
              onChangeText={setCityQuery}
              placeholder="Search city (e.g. London, Paris)"
              placeholderTextColor={COLORS.espressoMuted}
              returnKeyType="search"
              onSubmitEditing={handleSearchCities}
              style={styles.input}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Search city"
              disabled={isSearching}
              onPress={handleSearchCities}
              style={styles.searchBtn}
            >
              {isSearching ? (
                <ActivityIndicator size="small" color={COLORS.ivory} />
              ) : (
                <Text style={styles.searchBtnText}>Search</Text>
              )}
            </Pressable>
          </View>

          {results.length > 0 ? (
            <View style={styles.resultsList}>
              {results.map((city) => (
                <Pressable
                  key={city.id}
                  accessibilityRole="button"
                  onPress={() => handleSelectCity(city)}
                  style={({ pressed }) => [
                    styles.resultRow,
                    pressed && { backgroundColor: COLORS.burgundyTint },
                  ]}
                >
                  <Text style={styles.resultTitle}>{city.displayName}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>
      )}

      {errorMessage ? (
        <Text style={styles.errorText}>{errorMessage}</Text>
      ) : null}
      {statusMessage ? (
        <Text style={styles.statusText}>{statusMessage}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    paddingHorizontal: 18,
    paddingVertical: 18,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  eyebrow: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1.6,
    color: COLORS.burgundy,
  },
  badge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: COLORS.ivory,
    borderWidth: 1,
    borderColor: COLORS.sand,
  },
  badgeText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  title: {
    fontFamily: SERIF_FONT,
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.charcoal,
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 12.5,
    lineHeight: 18,
    color: COLORS.espressoMuted,
    marginBottom: 14,
  },
  modeRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  modeChip: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.ivory,
    alignItems: 'center',
  },
  modeChipActive: {
    backgroundColor: COLORS.burgundyTint,
    borderColor: COLORS.burgundy,
  },
  modeChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  modeChipTextActive: {
    color: COLORS.burgundy,
  },
  panel: {
    gap: 10,
  },
  panelHint: {
    fontSize: 12,
    color: COLORS.espressoMuted,
    lineHeight: 17,
  },
  primaryBtn: {
    minHeight: 44,
    borderRadius: 6,
    backgroundColor: COLORS.burgundy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: COLORS.white,
  },
  searchRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  input: {
    flex: 1,
    minHeight: 42,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.ivory,
    paddingHorizontal: 12,
    fontSize: 13.5,
    color: COLORS.charcoal,
  },
  searchBtn: {
    minHeight: 42,
    paddingHorizontal: 14,
    borderRadius: 6,
    backgroundColor: COLORS.burgundy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.white,
  },
  resultsList: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.ivory,
    overflow: 'hidden',
  },
  resultRow: {
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(213, 197, 178, 0.5)',
  },
  resultTitle: {
    fontSize: 13,
    color: COLORS.charcoal,
    fontWeight: '500',
  },
  errorText: {
    marginTop: 10,
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.error,
  },
  statusText: {
    marginTop: 10,
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.burgundy,
  },
});
