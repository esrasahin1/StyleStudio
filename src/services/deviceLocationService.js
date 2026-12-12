// Thin Expo Location wrapper for StyleStudio Profile Weather Location (Stage 5).
// Never requests location permission automatically on app launch.

import * as Location from 'expo-location';
import { createAutomaticWeatherLocation } from '../utils/weatherLocationModel';

function normalizePermission(raw) {
  if (!raw || typeof raw !== 'object') {
    return { status: 'unavailable', granted: false, canAskAgain: false };
  }
  const granted = Boolean(raw.granted) || raw.status === 'granted';
  return {
    status: granted
      ? 'granted'
      : raw.status === 'denied'
        ? 'denied'
        : 'undetermined',
    granted,
    canAskAgain: raw.canAskAgain !== false,
  };
}

export async function getDeviceLocationPermissionStatus() {
  try {
    const res = await Location.getForegroundPermissionsAsync();
    return normalizePermission(res);
  } catch {
    return { status: 'unavailable', granted: false, canAskAgain: false };
  }
}

/**
 * Explicitly requests foreground location permission (user-initiated only),
 * reads coordinates, and optionally reverse-geocodes a city label.
 * Never invents coordinates or silently falls back to a hardcoded city.
 */
export async function requestAndResolveAutomaticLocation() {
  let permission;
  try {
    const permRes = await Location.requestForegroundPermissionsAsync();
    permission = normalizePermission(permRes);
  } catch {
    return {
      ok: false,
      permission: { status: 'unavailable', granted: false, canAskAgain: false },
      location: null,
      error: 'Location services are unavailable on this device.',
    };
  }

  if (!permission.granted) {
    return {
      ok: false,
      permission,
      location: null,
      error:
        permission.status === 'denied'
          ? 'Location permission was denied. You can choose a city manually instead.'
          : 'Location permission is required for Automatic Location.',
    };
  }

  try {
    const pos = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    });
    const lat = pos?.coords?.latitude;
    const lon = pos?.coords?.longitude;
    if (typeof lat !== 'number' || typeof lon !== 'number') {
      return {
        ok: false,
        permission,
        location: null,
        error: 'Could not read your current coordinates. Try Manual City instead.',
      };
    }

    let cityName = '';
    let country = '';
    let label = 'Current Location';
    try {
      const places = await Location.reverseGeocodeAsync({
        latitude: lat,
        longitude: lon,
      });
      const first = Array.isArray(places) ? places[0] : null;
      if (first) {
        cityName = first.city || first.subregion || first.region || '';
        country = first.country || '';
        const parts = [cityName, country].filter(Boolean);
        if (parts.length > 0) {
          label = parts.join(', ');
        }
      }
    } catch {
      // Keep coordinates with generic label if reverse geocoding fails.
    }

    const location = createAutomaticWeatherLocation({
      label,
      cityName,
      country,
      latitude: lat,
      longitude: lon,
    });
    return {
      ok: Boolean(location),
      permission,
      location,
      error: location ? null : 'Could not save your current location.',
    };
  } catch {
    return {
      ok: false,
      permission,
      location: null,
      error: 'Unable to determine your location right now. Try Manual City instead.',
    };
  }
}
