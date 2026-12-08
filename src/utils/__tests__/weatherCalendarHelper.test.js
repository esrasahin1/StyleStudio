import assert from 'node:assert/strict';
import test from 'node:test';
import * as suitcaseModel from '../suitcaseModel.js';
import * as weatherService from '../suitcaseWeatherService.js';
import * as calendarHelper from '../weatherCalendarHelper.js';

function createJsonResponse(body, { ok = true, status = 200 } = {}) {
  return {
    ok,
    status,
    async json() {
      return body;
    },
  };
}

test('1. fetchDestinationWeather stores exact dailyByDate inside arrival..departure for full forecast and excludes outside dates', async () => {
  const mockFetch = async () =>
    createJsonResponse({
      daily: {
        time: ['2026-06-14', '2026-06-15', '2026-06-16', '2026-06-17'],
        temperature_2m_min: [10, 17.2, 18.5, 22],
        temperature_2m_max: [19, 26.4, 28.1, 33],
        precipitation_probability_max: [90, 15, 60, 5],
        weather_code: [95, 1, 61, 0],
      },
    });

  const res = await weatherService.fetchDestinationWeather(
    {
      destinationId: 'd-rome',
      destinationName: 'Rome, Italy',
      latitude: 41.9028,
      longitude: 12.4964,
      arrivalDate: '2026-06-15',
      departureDate: '2026-06-16',
    },
    { fetchImpl: mockFetch, now: '2026-06-10T10:00:00.000Z' }
  );

  assert.equal(res.ok, true);
  assert.equal(res.status, 'forecast');
  assert.deepEqual(Object.keys(res.snapshot.dailyByDate), [
    '2026-06-15',
    '2026-06-16',
  ]);
  assert.equal(res.snapshot.dailyByDate['2026-06-14'], undefined);
  assert.equal(res.snapshot.dailyByDate['2026-06-17'], undefined);

  assert.deepEqual(res.snapshot.dailyByDate['2026-06-15'], {
    dateKey: '2026-06-15',
    tempMinC: 17.2,
    tempMaxC: 26.4,
    precipitationProbMax: 15,
    weatherCode: 1,
    conditionLabel: 'Mainly Clear',
    isRainLikely: false,
  });
  assert.deepEqual(res.snapshot.dailyByDate['2026-06-16'], {
    dateKey: '2026-06-16',
    tempMinC: 18.5,
    tempMaxC: 28.1,
    precipitationProbMax: 60,
    weatherCode: 61,
    conditionLabel: 'Light Rain',
    isRainLikely: true,
  });

  // Aggregated summary fields remain preserved
  assert.equal(res.snapshot.tempMinC, 17.2);
  assert.equal(res.snapshot.tempMaxC, 28.1);
  assert.equal(res.snapshot.precipitationProbMax, 60);
});

test('2. Partial forecast stores ONLY covered days; seasonal_fallback and unavailable keep dailyByDate empty', async () => {
  // Partial forecast: arrival Jun 15–18, Open-Meteo only covers Jun 15–16
  const partialRes = await weatherService.fetchDestinationWeather(
    {
      destinationId: 'd-rome',
      destinationName: 'Rome, Italy',
      latitude: 41.9028,
      longitude: 12.4964,
      arrivalDate: '2026-06-15',
      departureDate: '2026-06-18',
    },
    {
      fetchImpl: async () =>
        createJsonResponse({
          daily: {
            time: ['2026-06-15', '2026-06-16'],
            temperature_2m_min: [18, 19],
            temperature_2m_max: [27, 28],
            precipitation_probability_max: [10, 20],
            weather_code: [0, 2],
          },
        }),
    }
  );
  assert.equal(partialRes.status, 'partial_forecast');
  assert.deepEqual(Object.keys(partialRes.snapshot.dailyByDate), [
    '2026-06-15',
    '2026-06-16',
  ]);
  assert.equal(partialRes.snapshot.dailyByDate['2026-06-17'], undefined);
  assert.equal(partialRes.snapshot.dailyByDate['2026-06-18'], undefined);

  // Seasonal fallback -> dailyByDate must be empty
  const seasonalRes = await weatherService.fetchDestinationWeather(
    {
      destinationId: 'd-far',
      destinationName: 'Tokyo, Japan',
      latitude: 35.6762,
      longitude: 139.6503,
      arrivalDate: '2027-03-10',
      departureDate: '2027-03-14',
    },
    {
      fetchImpl: async () =>
        createJsonResponse({
          daily: {
            time: ['2026-06-10', '2026-06-11'],
            temperature_2m_min: [18, 19],
            temperature_2m_max: [25, 26],
            precipitation_probability_max: [10, 10],
            weather_code: [0, 0],
          },
        }),
    }
  );
  assert.equal(seasonalRes.status, 'seasonal_fallback');
  assert.deepEqual(seasonalRes.snapshot.dailyByDate, {});
  assert.equal(seasonalRes.snapshot.tempMinC, null);
  assert.equal(seasonalRes.snapshot.tempMaxC, null);

  // Unavailable (missing coords) -> dailyByDate must be empty
  const unavailableRes = await weatherService.fetchDestinationWeather({
    destinationId: 'd-manual',
    destinationName: 'Manual City',
    latitude: null,
    longitude: null,
    arrivalDate: '2026-06-15',
    departureDate: '2026-06-17',
  });
  assert.equal(unavailableRes.status, 'unavailable');
  assert.deepEqual(unavailableRes.snapshot.dailyByDate, {});
});

test('3. Legacy snapshot normalization defaults dailyByDate to {} and NEVER distributes aggregated temps across calendar days', () => {
  const legacySnapshot = suitcaseModel.normalizeWeatherSnapshot({
    provider: 'open-meteo',
    status: 'forecast',
    fetchedAt: '2026-06-10T10:00:00.000Z',
    tempMinC: 12,
    tempMaxC: 24,
    precipitationProbMax: 30,
    weatherCode: 2,
    conditionLabel: 'Partly Cloudy',
    climateBand: 'mild',
    isRainLikely: false,
    coveredDays: 3,
    totalDays: 3,
    note: 'Legacy snapshot without dailyByDate',
  });

  assert.deepEqual(legacySnapshot.dailyByDate, {});

  // Resolving a calendar day against this legacy snapshot MUST return needs_refresh with null temps
  const resolved = calendarHelper.resolveCalendarDayWeather('2026-06-16', [
    {
      id: 'trip-legacy',
      title: 'Legacy Trip',
      destinations: [
        {
          destinationId: 'd1',
          destinationName: 'Rome, Italy',
          arrivalDate: '2026-06-15',
          departureDate: '2026-06-17',
          weatherSnapshot: legacySnapshot,
        },
      ],
    },
  ]);

  assert.equal(resolved.primary.mode, calendarHelper.CALENDAR_WEATHER_MODES.NEEDS_REFRESH);
  assert.equal(resolved.primary.tempMinC, null);
  assert.equal(resolved.primary.tempMaxC, null);
});

test('4. Multi-destination resolution handles Rome-only, Milan-only, Rome -> Milan same-day transit, and outside dates', () => {
  const trips = [
    {
      id: 'trip-italy',
      title: 'Italy Loop',
      destinations: [
        {
          destinationId: 'd-rome',
          destinationName: 'Rome, Italy',
          arrivalDate: '2026-06-15',
          departureDate: '2026-06-18',
          weatherSnapshot: {
            status: 'partial_forecast',
            dailyByDate: {
              '2026-06-15': { dateKey: '2026-06-15', tempMinC: 19, tempMaxC: 28, precipitationProbMax: 10, weatherCode: 0, conditionLabel: 'Clear Sky', isRainLikely: false },
              '2026-06-18': { dateKey: '2026-06-18', tempMinC: 20, tempMaxC: 29, precipitationProbMax: 15, weatherCode: 1, conditionLabel: 'Mainly Clear', isRainLikely: false },
            },
          },
        },
        {
          destinationId: 'd-milan',
          destinationName: 'Milan, Italy',
          arrivalDate: '2026-06-18',
          departureDate: '2026-06-21',
          weatherSnapshot: {
            status: 'forecast',
            dailyByDate: {
              '2026-06-18': { dateKey: '2026-06-18', tempMinC: 15, tempMaxC: 22, precipitationProbMax: 70, weatherCode: 61, conditionLabel: 'Light Rain', isRainLikely: true },
              '2026-06-19': { dateKey: '2026-06-19', tempMinC: 14, tempMaxC: 23, precipitationProbMax: 20, weatherCode: 2, conditionLabel: 'Partly Cloudy', isRainLikely: false },
            },
          },
        },
      ],
    },
  ];

  // Outside trip -> null
  assert.equal(calendarHelper.resolveCalendarDayWeather('2026-06-14', trips), null);
  assert.equal(calendarHelper.resolveCalendarDayWeather('2026-06-22', trips), null);

  // Rome-only with live daily forecast (Jun 15)
  const jun15 = calendarHelper.resolveCalendarDayWeather('2026-06-15', trips);
  assert.equal(jun15.isTransitDay, false);
  assert.equal(jun15.displayDestinationLabel, 'Rome');
  assert.equal(jun15.primary.mode, calendarHelper.CALENDAR_WEATHER_MODES.DAILY_FORECAST);
  assert.equal(jun15.primary.tempMinC, 19);
  assert.equal(jun15.primary.tempMaxC, 28);
  assert.equal(jun15.primary.icon, '☀');

  // Rome-only on uncovered day of partial_forecast (Jun 16) -> seasonal_estimate, NO fabricated temps
  const jun16 = calendarHelper.resolveCalendarDayWeather('2026-06-16', trips);
  assert.equal(jun16.displayDestinationLabel, 'Rome');
  assert.equal(jun16.primary.mode, calendarHelper.CALENDAR_WEATHER_MODES.SEASONAL_ESTIMATE);
  assert.equal(jun16.primary.tempMinC, null);
  assert.equal(jun16.primary.tempMaxC, null);

  // Rome -> Milan same-day transit (Jun 18)
  const jun18 = calendarHelper.resolveCalendarDayWeather('2026-06-18', trips);
  assert.equal(jun18.isTransitDay, true);
  assert.equal(jun18.hasOverlap, false);
  assert.equal(jun18.displayDestinationLabel, 'Rome → Milan');
  assert.equal(jun18.departing.shortName, 'Rome');
  assert.equal(jun18.departing.tempMaxC, 29);
  assert.equal(jun18.arriving.shortName, 'Milan');
  assert.equal(jun18.arriving.tempMaxC, 22);
  assert.equal(jun18.arriving.isRainLikely, true);
  assert.equal(jun18.matches.length, 2);

  // Milan-only (Jun 19)
  const jun19 = calendarHelper.resolveCalendarDayWeather('2026-06-19', trips);
  assert.equal(jun19.isTransitDay, false);
  assert.equal(jun19.displayDestinationLabel, 'Milan');
  assert.equal(jun19.primary.tempMinC, 14);
  assert.equal(jun19.primary.tempMaxC, 23);
});

test('5. Gap days between destinations return null and never receive weather', () => {
  const trips = [
    {
      id: 'trip-gap',
      title: 'Gap Trip',
      destinations: [
        {
          destinationId: 'd1',
          destinationName: 'Rome',
          arrivalDate: '2026-06-15',
          departureDate: '2026-06-16',
          weatherSnapshot: { status: 'seasonal_fallback', dailyByDate: {} },
        },
        {
          destinationId: 'd2',
          destinationName: 'Milan',
          arrivalDate: '2026-06-19',
          departureDate: '2026-06-21',
          weatherSnapshot: { status: 'seasonal_fallback', dailyByDate: {} },
        },
      ],
    },
  ];

  assert.notEqual(calendarHelper.resolveCalendarDayWeather('2026-06-16', trips), null);
  assert.equal(calendarHelper.resolveCalendarDayWeather('2026-06-17', trips), null);
  assert.equal(calendarHelper.resolveCalendarDayWeather('2026-06-18', trips), null);
  assert.notEqual(calendarHelper.resolveCalendarDayWeather('2026-06-19', trips), null);
});

test('6. Invalid dates and overlapping legacy destinations are handled safely and deterministically', () => {
  // Invalid date keys return null
  assert.equal(calendarHelper.resolveCalendarDayWeather('not-a-date', []), null);
  assert.equal(calendarHelper.resolveCalendarDayWeather('2026-02-30', []), null);

  const legacyTrips = [
    {
      id: 'trip-legacy-overlap',
      title: 'Legacy Overlap',
      destinations: [
        // Backwards invalid legacy destination -> safely skipped
        { destinationId: 'd-bad', destinationName: 'Bad', arrivalDate: '2026-06-20', departureDate: '2026-06-10', weatherSnapshot: null },
        // Two overlapping valid destinations
        { destinationId: 'd-a', destinationName: 'Paris', arrivalDate: '2026-06-15', departureDate: '2026-06-18', weatherSnapshot: { status: 'unavailable', dailyByDate: {} } },
        { destinationId: 'd-b', destinationName: 'Lyon', arrivalDate: '2026-06-16', departureDate: '2026-06-19', weatherSnapshot: { status: 'seasonal_fallback', dailyByDate: {} } },
      ],
    },
  ];

  const overlapDay = calendarHelper.resolveCalendarDayWeather('2026-06-17', legacyTrips);
  assert.equal(overlapDay.isTransitDay, false);
  assert.equal(overlapDay.hasOverlap, true);
  assert.deepEqual(
    overlapDay.matches.map((m) => m.shortName),
    ['Paris', 'Lyon']
  );
  assert.equal(overlapDay.matches[0].mode, calendarHelper.CALENDAR_WEATHER_MODES.UNAVAILABLE);
  assert.equal(overlapDay.matches[1].mode, calendarHelper.CALENDAR_WEATHER_MODES.SEASONAL_ESTIMATE);

  // WMO code helper + resolveWeekWeather
  assert.equal(calendarHelper.getWeatherCodeDisplay(61).icon, '🌧');
  assert.equal(calendarHelper.getWeatherCodeDisplay(73).icon, '❄');
  assert.equal(calendarHelper.getWeatherCodeDisplay(95).icon, '⛈');

  const weekMap = calendarHelper.resolveWeekWeather(
    [{ dateKey: '2026-06-17' }, { dateKey: '2026-06-25' }],
    legacyTrips
  );
  assert.equal(weekMap['2026-06-17'].hasOverlap, true);
  assert.equal(weekMap['2026-06-25'], null);
});
