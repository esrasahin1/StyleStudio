import assert from 'node:assert/strict';
import test from 'node:test';
import * as weatherService from '../suitcaseWeatherService.js';

function createJsonResponse(body, { ok = true, status = 200 } = {}) {
  return {
    ok,
    status,
    async json() {
      return body;
    },
  };
}

test('1. searchCities returns normalized global results and supports country/region qualifiers', async () => {
  const seenUrls = [];
  const mockFetch = async (url) => {
    seenUrls.push(url);
    return createJsonResponse({
      results: [
        {
          id: 2988507,
          name: 'Paris',
          admin1: 'Île-de-France',
          country: 'France',
          country_code: 'fr',
          latitude: 48.85341,
          longitude: 2.3488,
          timezone: 'Europe/Paris',
        },
        {
          id: 4717560,
          name: 'Paris',
          admin1: 'Texas',
          country: 'United States',
          country_code: 'US',
          latitude: 33.66094,
          longitude: -95.55551,
          timezone: 'America/Chicago',
        },
        {
          id: 9999,
          name: 'Broken City Without Coords',
          country: 'Nowhere',
          latitude: null,
          longitude: undefined,
        },
      ],
    });
  };

  // Multi-result search (drops entry missing coordinates without inventing them)
  const multi = await weatherService.searchCities('Paris', {
    fetchImpl: mockFetch,
    limit: 5,
  });
  assert.equal(multi.ok, true);
  assert.equal(multi.error, null);
  assert.equal(multi.results.length, 2);
  assert.equal(multi.results[0].name, 'Paris');
  assert.equal(multi.results[0].region, 'Île-de-France');
  assert.equal(multi.results[0].country, 'France');
  assert.equal(multi.results[0].countryCode, 'FR');
  assert.equal(multi.results[0].timezone, 'Europe/Paris');
  assert.equal(multi.results[0].latitude, 48.85341);
  assert.equal(multi.results[0].longitude, 2.3488);
  assert.equal(multi.results[0].displayName, 'Paris, Île-de-France, France');

  // Qualifier filtering: "Paris, Texas" narrows to Texas result
  const qualified = await weatherService.searchCities('Paris, Texas', {
    fetchImpl: mockFetch,
  });
  assert.equal(qualified.ok, true);
  assert.equal(qualified.results.length, 1);
  assert.equal(qualified.results[0].region, 'Texas');
  assert.equal(qualified.results[0].countryCode, 'US');
  assert.ok(seenUrls[0].startsWith(weatherService.OPEN_METEO_GEOCODING_URL));
});

test('2. searchCities ignores empty/too-short queries and handles no results safely', async () => {
  let fetchCalled = 0;
  const mockFetch = async () => {
    fetchCalled += 1;
    return createJsonResponse({ generationtime_ms: 0.4 }); // Open-Meteo omits `results` on no match
  };

  const emptyRes = await weatherService.searchCities('   ', { fetchImpl: mockFetch });
  const shortRes = await weatherService.searchCities('P', { fetchImpl: mockFetch });
  assert.equal(emptyRes.ok, true);
  assert.deepEqual(emptyRes.results, []);
  assert.equal(shortRes.ok, true);
  assert.deepEqual(shortRes.results, []);
  assert.equal(fetchCalled, 0);

  const noMatch = await weatherService.searchCities('XyzNonexistentCity', {
    fetchImpl: mockFetch,
  });
  assert.equal(fetchCalled, 1);
  assert.equal(noMatch.ok, true);
  assert.deepEqual(noMatch.results, []);
  assert.equal(noMatch.error, null);
});

test('3. searchCities handles invalid geocoding payloads, HTTP errors, and network failures', async () => {
  const malformedPayload = await weatherService.searchCities('London', {
    fetchImpl: async () => createJsonResponse({ results: 'not-an-array' }),
  });
  assert.equal(malformedPayload.ok, false);
  assert.deepEqual(malformedPayload.results, []);
  assert.ok(malformedPayload.error);

  const badJson = await weatherService.searchCities('London', {
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      async json() {
        throw new SyntaxError('Unexpected token');
      },
    }),
  });
  assert.equal(badJson.ok, false);
  assert.deepEqual(badJson.results, []);

  const httpError = await weatherService.searchCities('London', {
    fetchImpl: async () => createJsonResponse({}, { ok: false, status: 503 }),
  });
  assert.equal(httpError.ok, false);
  assert.ok(httpError.error.includes('503'));

  const networkError = await weatherService.searchCities('London', {
    fetchImpl: async () => {
      throw new Error('Offline');
    },
  });
  assert.equal(networkError.ok, false);
  assert.ok(networkError.error.includes('Offline'));
});

test('4. fetchDestinationWeather matches exact arrival..departure dates and aggregates full forecast', async () => {
  let requestedUrl = '';
  const mockFetch = async (url) => {
    requestedUrl = url;
    return createJsonResponse({
      daily: {
        // Includes dates before arrival (Dec 09) and after departure (Dec 13) that MUST be ignored
        time: ['2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'],
        temperature_2m_min: [-5, 4.2, 2.6, 5.1, 15],
        temperature_2m_max: [-1, 10.4, 8.9, 11.7, 25],
        precipitation_probability_max: [95, 20, 70, 35, 99],
        weather_code: [95, 2, 61, 3, 99],
      },
    });
  };

  const result = await weatherService.fetchDestinationWeather(
    {
      destinationId: 'd-paris',
      destinationName: 'Paris, France',
      latitude: 48.8566,
      longitude: 2.3522,
      arrivalDate: '2026-12-10',
      departureDate: '2026-12-12',
    },
    { fetchImpl: mockFetch, now: '2026-12-08T15:00:00.000Z' }
  );

  assert.ok(requestedUrl.includes('temperature_unit=celsius'));
  assert.ok(requestedUrl.includes('timezone=auto'));
  assert.ok(requestedUrl.includes('forecast_days=16'));

  assert.equal(result.ok, true);
  assert.equal(result.status, 'forecast');
  assert.equal(result.snapshot.provider, 'open-meteo');
  assert.equal(result.snapshot.status, 'forecast');
  assert.equal(result.snapshot.coveredDays, 3);
  assert.equal(result.snapshot.totalDays, 3);
  // Aggregated strictly across Dec 10–12 (ignoring -5°C on Dec 09 and 25°C on Dec 13)
  assert.equal(result.snapshot.tempMinC, 2.6);
  assert.equal(result.snapshot.tempMaxC, 11.7);
  assert.equal(result.snapshot.precipitationProbMax, 70);
  assert.equal(result.snapshot.weatherCode, 61);
  assert.equal(result.snapshot.conditionLabel, 'Light Rain');
  assert.equal(result.snapshot.climateBand, 'cold');
  assert.equal(result.snapshot.isRainLikely, true);
  assert.equal(result.snapshot.fetchedAt, '2026-12-08T15:00:00.000Z');
});

test('5. fetchDestinationWeather returns partial_forecast when only some days are covered', async () => {
  const mockFetch = async () =>
    createJsonResponse({
      daily: {
        time: ['2026-12-22', '2026-12-23'],
        temperature_2m_min: [11, 13],
        temperature_2m_max: [18, 20],
        precipitation_probability_max: [10, 15],
        weather_code: [1, 2],
      },
    });

  const result = await weatherService.fetchDestinationWeather(
    {
      destinationId: 'd-rome',
      destinationName: 'Rome, Italy',
      latitude: 41.9028,
      longitude: 12.4964,
      arrivalDate: '2026-12-22',
      departureDate: '2026-12-26', // 5 total days, only 2 returned in forecast window
    },
    { fetchImpl: mockFetch, now: '2026-12-08T15:00:00.000Z' }
  );

  assert.equal(result.ok, true);
  assert.equal(result.status, 'partial_forecast');
  assert.equal(result.snapshot.status, 'partial_forecast');
  assert.equal(result.snapshot.coveredDays, 2);
  assert.equal(result.snapshot.totalDays, 5);
  assert.equal(result.snapshot.tempMinC, 11);
  assert.equal(result.snapshot.tempMaxC, 20);
  assert.equal(result.snapshot.climateBand, 'mild');
  assert.equal(result.snapshot.isRainLikely, false);
  assert.ok(result.snapshot.note.includes('2 of 5 days'));
});

test('6. fetchDestinationWeather returns seasonal_fallback without fabricated temps when trip is outside forecast range', async () => {
  const mockFetch = async () =>
    createJsonResponse({
      daily: {
        time: ['2026-12-08', '2026-12-09', '2026-12-10'],
        temperature_2m_min: [5, 6, 7],
        temperature_2m_max: [12, 13, 14],
        precipitation_probability_max: [20, 20, 20],
        weather_code: [1, 1, 1],
      },
    });

  const result = await weatherService.fetchDestinationWeather(
    {
      destinationId: 'd-sydney',
      destinationName: 'Sydney, Australia',
      latitude: -33.8688,
      longitude: 151.2093,
      arrivalDate: '2027-01-20',
      departureDate: '2027-01-24',
    },
    { fetchImpl: mockFetch, now: '2026-12-08T15:00:00.000Z' }
  );

  assert.equal(result.ok, true);
  assert.equal(result.status, 'seasonal_fallback');
  assert.equal(result.snapshot.status, 'seasonal_fallback');
  assert.equal(result.snapshot.coveredDays, 0);
  assert.equal(result.snapshot.totalDays, 5);
  // Must NEVER fabricate temperatures for dates outside forecast range
  assert.equal(result.snapshot.tempMinC, null);
  assert.equal(result.snapshot.tempMaxC, null);
  assert.equal(result.snapshot.precipitationProbMax, null);
  assert.equal(result.snapshot.weatherCode, null);
  assert.equal(result.snapshot.conditionLabel, 'Seasonal Estimate');
  assert.equal(result.snapshot.climateBand, 'warm'); // Southern Hemisphere January = summer -> warm
  assert.ok(result.snapshot.note.includes('seasonal estimate'));
});

test('7. fetchDestinationWeather handles missing coordinates without calling fetch', async () => {
  let called = 0;
  const result = await weatherService.fetchDestinationWeather(
    {
      destinationId: 'd-manual',
      destinationName: 'Manual City',
      latitude: null,
      longitude: null,
      arrivalDate: '2026-12-10',
      departureDate: '2026-12-12',
    },
    {
      fetchImpl: async () => {
        called += 1;
        return createJsonResponse({});
      },
    }
  );

  assert.equal(called, 0);
  assert.equal(result.ok, false);
  assert.equal(result.status, 'unavailable');
  assert.equal(result.snapshot.status, 'unavailable');
  assert.equal(result.snapshot.tempMinC, null);
});

test('8. fetchDestinationWeather handles HTTP errors, network failures, and timeouts cleanly', async () => {
  const dest = {
    destinationId: 'd-berlin',
    destinationName: 'Berlin',
    latitude: 52.52,
    longitude: 13.405,
    arrivalDate: '2026-12-10',
    departureDate: '2026-12-12',
  };

  const httpFail = await weatherService.fetchDestinationWeather(dest, {
    fetchImpl: async () => createJsonResponse({}, { ok: false, status: 500 }),
  });
  assert.equal(httpFail.ok, false);
  assert.equal(httpFail.status, 'unavailable');
  assert.equal(httpFail.snapshot, null);
  assert.ok(httpFail.error.includes('500'));

  const netFail = await weatherService.fetchDestinationWeather(dest, {
    fetchImpl: async () => {
      throw new Error('Network down');
    },
  });
  assert.equal(netFail.ok, false);
  assert.equal(netFail.snapshot, null);
  assert.ok(netFail.error.includes('Network down'));

  // Timeout test: slow fetch exceeding short timeoutMs
  const timeoutFail = await weatherService.fetchDestinationWeather(dest, {
    timeoutMs: 25,
    fetchImpl: () =>
      new Promise(() => {
        // intentionally never resolves
      }),
  });
  assert.equal(timeoutFail.ok, false);
  assert.equal(timeoutFail.status, 'unavailable');
  assert.equal(timeoutFail.snapshot, null);
  assert.ok(timeoutFail.error.toLowerCase().includes('timed out'));
});

test('9. refreshTripWeather isolates per-destination failures, preserves previous cached snapshots, and NEVER mutates packing items', async () => {
  const cachedParisWeather = {
    provider: 'open-meteo',
    status: 'forecast',
    fetchedAt: '2026-12-07T10:00:00.000Z',
    tempMinC: 5,
    tempMaxC: 11,
    precipitationProbMax: 20,
    weatherCode: 2,
    conditionLabel: 'Partly Cloudy',
    climateBand: 'cold',
    isRainLikely: false,
    coveredDays: 3,
    totalDays: 3,
    note: 'Cached forecast',
  };

  const originalItems = [
    {
      entryId: 'pack-wardrobe-1',
      source: 'wardrobe',
      garmentId: 'g-coat',
      customLabel: '',
      category: 'outerwear',
      isPacked: true,
      addedBy: 'rule_based',
      recommendedForDestinationIds: ['d-paris'],
      reason: 'Recommended for Paris',
    },
    {
      entryId: 'pack-manual-2',
      source: 'wardrobe',
      garmentId: 'g-sneakers',
      customLabel: '',
      category: 'shoes',
      isPacked: false,
      addedBy: 'manual',
      recommendedForDestinationIds: ['d-milan'],
      reason: '',
    },
    {
      entryId: 'pack-custom-3',
      source: 'custom',
      garmentId: null,
      customLabel: 'Passport',
      category: 'essentials',
      isPacked: true,
      addedBy: 'manual',
      recommendedForDestinationIds: [],
      reason: '',
    },
  ];
  const itemsBeforeSnapshot = structuredClone(originalItems);

  const trip = {
    id: 'trip-europe',
    title: 'Paris & Milan',
    tripType: 'city_break',
    notes: '',
    destinations: [
      {
        destinationId: 'd-paris',
        destinationName: 'Paris, France',
        latitude: 48.8566,
        longitude: 2.3522,
        arrivalDate: '2026-12-10',
        departureDate: '2026-12-12',
        weatherSnapshot: cachedParisWeather,
      },
      {
        destinationId: 'd-milan',
        destinationName: 'Milan, Italy',
        latitude: 45.4642,
        longitude: 9.19,
        arrivalDate: '2026-12-12',
        departureDate: '2026-12-14',
        weatherSnapshot: null,
      },
    ],
    items: originalItems,
  };

  // Paris fails (HTTP 503), Milan succeeds with heavy rain!
  const mockFetch = async (url) => {
    if (url.includes('latitude=48.8566')) {
      return createJsonResponse({}, { ok: false, status: 503 });
    }
    return createJsonResponse({
      daily: {
        time: ['2026-12-12', '2026-12-13', '2026-12-14'],
        temperature_2m_min: [3, 4, 5],
        temperature_2m_max: [9, 10, 11],
        precipitation_probability_max: [85, 70, 60],
        weather_code: [63, 61, 80],
      },
    });
  };

  const refreshed = await weatherService.refreshTripWeather(trip, {
    fetchImpl: mockFetch,
    now: '2026-12-08T16:00:00.000Z',
  });

  // Summary reflects 1 success + 1 failure with 1 preserved cache
  assert.deepEqual(refreshed.summary, {
    totalDestinations: 2,
    refreshedCount: 1,
    failedCount: 1,
    preservedCount: 1,
  });

  // Paris failed -> previous successful cached snapshot is preserved untouched
  const parisRes = refreshed.results.find((r) => r.destinationId === 'd-paris');
  assert.equal(parisRes.ok, false);
  assert.equal(parisRes.preservedPreviousSnapshot, true);
  assert.deepEqual(refreshed.trip.destinations[0].weatherSnapshot, cachedParisWeather);

  // Milan succeeded independently despite Paris failing
  const milanRes = refreshed.results.find((r) => r.destinationId === 'd-milan');
  assert.equal(milanRes.ok, true);
  assert.equal(milanRes.preservedPreviousSnapshot, false);
  assert.equal(refreshed.trip.destinations[1].weatherSnapshot.status, 'forecast');
  assert.equal(refreshed.trip.destinations[1].weatherSnapshot.isRainLikely, true);
  assert.equal(refreshed.trip.destinations[1].weatherSnapshot.precipitationProbMax, 85);

  // STRICT PRODUCT RULE: packing items were NOT mutated, removed, regenerated, or unpacked
  assert.strictEqual(refreshed.trip.items, originalItems);
  assert.deepEqual(refreshed.trip.items, itemsBeforeSnapshot);
});
