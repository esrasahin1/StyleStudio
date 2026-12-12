import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === '@react-native-async-storage/async-storage') {
      return {
        shortCircuit: true,
        url: 'data:text/javascript,export default { async getItem() { return null; }, async setItem() {}, async removeItem() {} };',
      };
    }

    if (
      (specifier.startsWith('./') || specifier.startsWith('../')) &&
      !path.extname(specifier) &&
      context.parentURL &&
      context.parentURL.startsWith('file:')
    ) {
      const parentDir = path.dirname(fileURLToPath(context.parentURL));
      const candidate = path.resolve(parentDir, `${specifier}.js`);
      if (fs.existsSync(candidate)) {
        return {
          shortCircuit: true,
          url: pathToFileURL(candidate).href,
        };
      }
    }

    return nextResolve(specifier, context);
  },
});

const model = await import('../weatherLocationModel.js');
const storage = await import('../localStorage.js');

function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    async getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    async setItem(key, value) {
      map.set(key, value);
    },
    async removeItem(key) {
      map.delete(key);
    },
  };
}

const LONDON = model.createManualWeatherLocation(
  {
    name: 'London',
    displayName: 'London, United Kingdom',
    country: 'United Kingdom',
    latitude: 51.5074,
    longitude: -0.1278,
    timezone: 'Europe/London',
  },
  '2026-12-12T10:00:00.000Z'
);

const HOME_SNAPSHOT = {
  status: 'forecast',
  fetchedAt: '2026-12-12T10:00:00.000Z',
  dailyByDate: {
    '2026-12-13': {
      dateKey: '2026-12-13',
      tempMinC: 6,
      tempMaxC: 11,
      precipitationProbMax: 20,
      weatherCode: 2,
      conditionLabel: 'Partly Cloudy',
      isRainLikely: false,
    },
    '2026-12-14': {
      dateKey: '2026-12-14',
      tempMinC: 5,
      tempMaxC: 10,
      precipitationProbMax: 60,
      weatherCode: 61,
      conditionLabel: 'Light Rain',
      isRainLikely: true,
    },
  },
};

const TRIPS = [
  {
    id: 'trip-1',
    destinations: [
      {
        destinationId: 'd-paris',
        destinationName: 'Paris, France',
        arrivalDate: '2026-12-14',
        departureDate: '2026-12-16',
        weatherSnapshot: {
          status: 'forecast',
          dailyByDate: {
            '2026-12-14': {
              dateKey: '2026-12-14',
              tempMinC: 3,
              tempMaxC: 8,
              precipitationProbMax: 10,
              weatherCode: 0,
              conditionLabel: 'Clear Sky',
              isRainLikely: false,
            },
          },
        },
      },
    ],
  },
];

test('1. Manual city preference persists and corrupt storage recovers safely', async () => {
  const plannerRaw = JSON.stringify({ schemaVersion: 2, entriesByDate: { '2026-12-14': [{ entryId: 'e1', outfitId: 'o1' }] } });
  const mem = createMemoryStorage({ [storage.STORAGE_KEYS.OUTFIT_PLANNER]: plannerRaw });

  assert.equal(await storage.saveWeatherLocation(LONDON, mem), true);
  const reloaded = await storage.loadWeatherLocation(mem);
  assert.deepEqual(reloaded, LONDON);

  // Unrelated planner data untouched
  assert.equal(await mem.getItem(storage.STORAGE_KEYS.OUTFIT_PLANNER), plannerRaw);

  // Corrupt or wrong schema returns null safely
  const bad = createMemoryStorage({
    [storage.STORAGE_KEYS.WEATHER_LOCATION]: JSON.stringify({ schemaVersion: 99, mode: 'manual', latitude: 51, longitude: 0 }),
  });
  assert.equal(await storage.loadWeatherLocation(bad), null);

  // Invalid coordinates rejected
  assert.equal(model.createManualWeatherLocation({ name: 'Nowhere', latitude: NaN, longitude: 0 }), null);
});

test('2. Switching between Manual and Automatic modes updates cache keys and respects TTL', async () => {
  const autoLoc = model.createAutomaticWeatherLocation(
    { label: 'Berlin, Germany', cityName: 'Berlin', country: 'Germany', latitude: 52.52, longitude: 13.405 },
    '2026-12-12T10:05:00.000Z'
  );
  assert.ok(autoLoc);
  assert.equal(autoLoc.mode, model.WEATHER_LOCATION_MODES.AUTOMATIC);
  assert.notEqual(model.buildLocationCacheKey(LONDON), model.buildLocationCacheKey(autoLoc));

  const mem = createMemoryStorage();
  assert.equal(await storage.saveHomeWeatherCache(LONDON, HOME_SNAPSHOT, mem), true);
  const cache = await storage.loadHomeWeatherCache(mem);

  const nowFresh = Date.parse('2026-12-12T10:15:00.000Z');
  const nowStale = Date.parse('2026-12-12T11:00:00.000Z');
  assert.equal(model.isHomeWeatherCacheFresh(cache, LONDON, nowFresh), true);
  assert.equal(model.isHomeWeatherCacheFresh(cache, LONDON, nowStale), false);
  // Different location invalidates cache hit
  assert.equal(model.isHomeWeatherCacheFresh(cache, autoLoc, nowFresh), false);
});

test('3. Non-travel date uses saved Profile location; travel date ALWAYS takes priority', () => {
  const nonTravel = model.resolvePlannerDayWeather('2026-12-13', TRIPS, LONDON, HOME_SNAPSHOT);
  assert.equal(nonTravel.source, 'home');
  assert.equal(nonTravel.primary.mode, model.PLANNER_WEATHER_MODES.DAILY_FORECAST);
  assert.equal(nonTravel.primary.destinationName, 'London, United Kingdom');
  assert.equal(nonTravel.primary.tempMinC, 6);
  assert.equal(nonTravel.primary.tempMaxC, 11);
  assert.equal(nonTravel.primary.precipitationProbMax, 20);

  // Arrival boundary date 2026-12-14 exists in BOTH home and trip -> trip wins!
  const travelDay = model.resolvePlannerDayWeather('2026-12-14', TRIPS, LONDON, HOME_SNAPSHOT);
  assert.equal(travelDay.source, 'travel');
  assert.equal(travelDay.primary.destinationName, 'Paris, France');
  assert.equal(travelDay.primary.conditionLabel, 'Clear Sky');
  assert.equal(travelDay.primary.tempMaxC, 8);
});

test('4. Outside forecast window returns unavailable and no saved location returns no_location prompt', () => {
  const outOfRange = model.resolvePlannerDayWeather('2026-12-30', TRIPS, LONDON, HOME_SNAPSHOT);
  assert.equal(outOfRange.source, 'home');
  assert.equal(outOfRange.primary.mode, model.PLANNER_WEATHER_MODES.UNAVAILABLE);
  assert.equal(outOfRange.primary.tempMinC, null);
  assert.equal(outOfRange.primary.tempMaxC, null);

  // Seasonal fallback snapshot must NEVER be presented as a live home forecast
  const seasonalHome = model.resolvePlannerDayWeather('2026-12-13', TRIPS, LONDON, {
    status: 'seasonal_fallback',
    dailyByDate: { '2026-12-13': { tempMinC: 5, tempMaxC: 10 } },
  });
  assert.equal(seasonalHome.primary.mode, model.PLANNER_WEATHER_MODES.UNAVAILABLE);

  // No location saved -> explicit no_location state
  const noLoc = model.resolvePlannerDayWeather('2026-12-13', [], null, null);
  assert.equal(noLoc.source, 'none');
  assert.equal(noLoc.primary.mode, model.PLANNER_WEATHER_MODES.NO_LOCATION);
});

test('5. findDestinationsNeedingPlannerForecast selects missing/stale in-window destinations and skips fresh or out-of-window ones', () => {
  const nowMs = Date.parse('2026-12-12T10:00:00.000Z');
  const todayKey = '2026-12-12';
  const trips = [
    {
      id: 'trip-ankara-missing',
      destinations: [
        {
          destinationId: 'd-ank',
          destinationName: 'Ankara, Turkey',
          latitude: 39.9334,
          longitude: 32.8597,
          arrivalDate: '2026-12-14',
          departureDate: '2026-12-16',
          weatherSnapshot: null,
        },
      ],
    },
    {
      id: 'trip-fresh',
      destinations: [
        {
          destinationId: 'd-par',
          destinationName: 'Paris, France',
          latitude: 48.8566,
          longitude: 2.3522,
          arrivalDate: '2026-12-13',
          departureDate: '2026-12-14',
          weatherSnapshot: {
            status: 'forecast',
            fetchedAt: '2026-12-12T09:50:00.000Z',
            dailyByDate: {
              '2026-12-13': { tempMinC: 4, tempMaxC: 9 },
              '2026-12-14': { tempMinC: 3, tempMaxC: 8 },
            },
          },
        },
      ],
    },
    {
      id: 'trip-stale',
      destinations: [
        {
          destinationId: 'd-rom',
          destinationName: 'Rome, Italy',
          latitude: 41.9028,
          longitude: 12.4964,
          arrivalDate: '2026-12-15',
          departureDate: '2026-12-16',
          weatherSnapshot: {
            status: 'forecast',
            fetchedAt: '2026-12-12T08:00:00.000Z',
            dailyByDate: { '2026-12-15': { tempMinC: 8, tempMaxC: 14 } },
          },
        },
      ],
    },
    {
      id: 'trip-far-future',
      destinations: [
        {
          destinationId: 'd-tok',
          destinationName: 'Tokyo, Japan',
          latitude: 35.6762,
          longitude: 139.6503,
          arrivalDate: '2027-01-10',
          departureDate: '2027-01-15',
          weatherSnapshot: null,
        },
      ],
    },
    {
      id: 'trip-no-coords',
      destinations: [
        {
          destinationId: 'd-nocoord',
          destinationName: 'Unknown',
          latitude: null,
          longitude: null,
          arrivalDate: '2026-12-14',
          departureDate: '2026-12-15',
          weatherSnapshot: null,
        },
      ],
    },
  ];

  const visibleWeek = ['2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16'];
  const targets = model.findDestinationsNeedingPlannerForecast(trips, visibleWeek, {
    todayDateKey: todayKey,
    nowMs,
  });

  // Ankara (missing) + Rome (stale) selected; Paris (fresh), Tokyo (out-of-window), no-coords skipped
  assert.deepEqual(
    targets.map((t) => `${t.tripId}:${t.destination.destinationId}`).sort(),
    ['trip-ankara-missing:d-ank', 'trip-stale:d-rom']
  );

  // Beyond 16-day window returns empty targets
  const farTargets = model.findDestinationsNeedingPlannerForecast(trips, ['2027-01-11', '2027-01-12'], {
    todayDateKey: todayKey,
    nowMs,
  });
  assert.deepEqual(farTargets, []);
});

test('6. Multiple trips resolve independently and non-travel dates keep using home-city forecast', () => {
  const multiTrips = [
    ...TRIPS,
    {
      id: 'trip-2',
      destinations: [
        {
          destinationId: 'd-ankara',
          destinationName: 'Ankara, Turkey',
          arrivalDate: '2026-12-17',
          departureDate: '2026-12-18',
          weatherSnapshot: {
            status: 'forecast',
            dailyByDate: {
              '2026-12-17': {
                dateKey: '2026-12-17',
                tempMinC: -1,
                tempMaxC: 4,
                precipitationProbMax: 30,
                weatherCode: 3,
                conditionLabel: 'Overcast',
                isRainLikely: false,
              },
            },
          },
        },
      ],
    },
  ];

  // Outside both trips -> home city (London)
  assert.equal(
    model.resolvePlannerDayWeather('2026-12-13', multiTrips, LONDON, HOME_SNAPSHOT).primary.destinationName,
    'London, United Kingdom'
  );
  // Inside trip 1 -> Paris
  assert.equal(
    model.resolvePlannerDayWeather('2026-12-14', multiTrips, LONDON, HOME_SNAPSHOT).primary.destinationName,
    'Paris, France'
  );
  // Inside trip 2 -> Ankara
  assert.equal(
    model.resolvePlannerDayWeather('2026-12-17', multiTrips, LONDON, HOME_SNAPSHOT).primary.destinationName,
    'Ankara, Turkey'
  );
});
