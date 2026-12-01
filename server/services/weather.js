const axios = require('axios');

function temperatureBand(tempC) {
  if (tempC <= 8) return 'cold';
  if (tempC <= 15) return 'cool';
  if (tempC <= 22) return 'mild';
  if (tempC < 30) return 'warm';
  return 'hot';
}

const REQUEST_TIMEOUT_MS = 8000;
const CACHE_TTL_MS = 15 * 60 * 1000;
const MAX_CACHE_ENTRIES = 1000;
const TRANSIENT_RETRIES = 1;
const DEFAULT_429_BACKOFF_MS = 60 * 1000;
const RETRYABLE_CODES = new Set([
  'ECONNABORTED', 'ECONNRESET', 'ETIMEDOUT', 'EAI_AGAIN',
]);
const OPEN_METEO_GEOCODING_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const OPEN_METEO_FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
const weatherCache = new Map();
const geocodingCache = new Map();
const weatherInFlight = new Map();
const geocodingInFlight = new Map();
const rateLimitUntil = new Map();

function normalizeCity(value) {
  return String(value || '').normalize('NFKC').trim().replace(/\s+/g, ' ');
}

function isRetryable(error) {
  return error.response?.status !== 429 &&
    (RETRYABLE_CODES.has(error.code) || error.response?.status >= 500);
}

function rateLimitScope(url) {
  if (url.includes('open-meteo.com')) return 'open-meteo';
  if (url.includes('openweathermap.org')) return 'openweathermap';
  return new URL(url).origin;
}

function getRetryAfterHeader(error) {
  const headers = error.response?.headers;
  if (typeof headers?.get === 'function') return headers.get('retry-after');
  return headers?.['retry-after'] ?? headers?.['Retry-After'];
}

function retryAfterMilliseconds(error, now = Date.now()) {
  const value = getRetryAfterHeader(error);
  if (value == null || String(value).trim() === '') return DEFAULT_429_BACKOFF_MS;

  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;

  const retryAt = Date.parse(value);
  return Number.isFinite(retryAt)
    ? Math.max(0, retryAt - now)
    : DEFAULT_429_BACKOFF_MS;
}

function createRateLimitedError(waitMs) {
  const error = new Error(`Weather provider rate limited; retry after ${Math.ceil(waitMs / 1000)} seconds.`);
  error.code = 'WEATHER_RATE_LIMITED';
  error.retryAfterMs = waitMs;
  return error;
}

function readCache(cache, key, now = Date.now()) {
  const entry = cache.get(key);
  if (!entry) return { hit: false };
  if (entry.expiresAt <= now) {
    cache.delete(key);
    return { hit: false };
  }
  return { hit: true, value: entry.value };
}

function writeCache(cache, key, value, now = Date.now()) {
  for (const [cachedKey, entry] of cache) {
    if (entry.expiresAt <= now) cache.delete(cachedKey);
  }
  while (cache.size >= MAX_CACHE_ENTRIES && !cache.has(key)) {
    cache.delete(cache.keys().next().value);
  }
  cache.set(key, { value, expiresAt: now + CACHE_TTL_MS });
}

function clearCaches() {
  weatherCache.clear();
  geocodingCache.clear();
  weatherInFlight.clear();
  geocodingInFlight.clear();
  rateLimitUntil.clear();
}

async function getWithTransientRetry(url, options, stage) {
  const scope = rateLimitScope(url);
  for (let attempt = 0; ; attempt++) {
    const blockedUntil = rateLimitUntil.get(scope);
    if (blockedUntil > Date.now()) {
      throw createRateLimitedError(blockedUntil - Date.now());
    }
    if (blockedUntil) rateLimitUntil.delete(scope);

    try {
      return await axios.get(url, options);
    } catch (error) {
      if (error.response?.status === 429) {
        const waitMs = retryAfterMilliseconds(error);
        rateLimitUntil.set(scope, Date.now() + waitMs);
        console.warn(`[Weather] ${stage} received HTTP 429; provider requests paused for ${Math.ceil(waitMs / 1000)} seconds.`);
        throw createRateLimitedError(waitMs);
      }
      if (attempt >= TRANSIENT_RETRIES || !isRetryable(error)) throw error;
      console.warn(`[Weather] ${stage} request had a transient error (${error.code || error.response?.status || 'network'}); retrying once.`);
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
  }
}

function finiteNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function conditionFromCode(code) {
  const labels = {
    0: 'Clear', 1: 'Mainly clear', 2: 'Partly cloudy', 3: 'Overcast',
    45: 'Fog', 48: 'Depositing rime fog',
    51: 'Light drizzle', 53: 'Drizzle', 55: 'Dense drizzle',
    56: 'Freezing drizzle', 57: 'Dense freezing drizzle',
    61: 'Light rain', 63: 'Rain', 65: 'Heavy rain',
    66: 'Freezing rain', 67: 'Heavy freezing rain',
    71: 'Light snow', 73: 'Snow', 75: 'Heavy snow', 77: 'Snow grains',
    80: 'Rain showers', 81: 'Rain showers', 82: 'Heavy rain showers',
    85: 'Snow showers', 86: 'Heavy snow showers',
    95: 'Thunderstorm', 96: 'Thunderstorm with hail', 99: 'Thunderstorm with heavy hail',
  };
  return labels[code] || 'Current conditions';
}

function makeWeather({ city, tempC, feelsLikeC, condition, humidityPct, rainMm, windSpeedMps, windGustMps, provider }) {
  if (tempC == null) return null;
  const normalizedRain = rainMm == null ? 0 : rainMm;
  const rainy = normalizedRain > 0 || /rain|drizzle|thunder/i.test(condition || '');
  const windy = (windSpeedMps != null && windSpeedMps >= 8) ||
    (windGustMps != null && windGustMps >= 12);

  return {
    city,
    tempC,
    feelsLikeC,
    humidityPct: humidityPct != null && humidityPct >= 0 && humidityPct <= 100
      ? humidityPct
      : null,
    condition: condition || 'Current conditions',
    band: temperatureBand(tempC),
    rainy,
    rainMm: normalizedRain,
    windSpeedMps,
    windGustMps,
    windy,
    provider,
  };
}

async function getOpenWeather(city, apiKey) {
  const { data } = await getWithTransientRetry('https://api.openweathermap.org/data/2.5/weather', {
    params: { q: city, appid: apiKey, units: 'metric' },
    timeout: REQUEST_TIMEOUT_MS,
  }, 'OpenWeather');

  return makeWeather({
    city: data.name || city,
    tempC: finiteNumber(data.main?.temp),
    feelsLikeC: finiteNumber(data.main?.feels_like),
    humidityPct: finiteNumber(data.main?.humidity),
    condition: data.weather?.[0]?.main,
    rainMm: finiteNumber(data.rain?.['1h'] ?? data.rain?.['3h']) || 0,
    windSpeedMps: finiteNumber(data.wind?.speed),
    windGustMps: finiteNumber(data.wind?.gust),
    provider: 'openweathermap',
  });
}

async function getOpenMeteo(city) {
  const location = await getCoordinates(city);
  if (!location || !Number.isFinite(Number(location.latitude)) || !Number.isFinite(Number(location.longitude))) {
    console.warn(`[Weather] City not found by Open-Meteo: ${city}`);
    return null;
  }

  const { data } = await getWithTransientRetry(OPEN_METEO_FORECAST_URL, {
    params: {
      latitude: location.latitude,
      longitude: location.longitude,
      current: [
        'temperature_2m', 'apparent_temperature', 'relative_humidity_2m', 'weather_code',
        'rain', 'showers', 'precipitation', 'wind_speed_10m', 'wind_gusts_10m',
      ].join(','),
      wind_speed_unit: 'ms',
      timezone: 'auto',
    },
    timeout: REQUEST_TIMEOUT_MS,
  }, 'Open-Meteo forecast');

  const current = data.current || {};
  const weatherCode = finiteNumber(current.weather_code);
  const rainMm = Math.max(
    finiteNumber(current.rain) || 0,
    finiteNumber(current.showers) || 0
  );
  const cityLabel = [location.name, location.admin1, location.country_code]
    .filter(Boolean)
    .join(', ');

  return makeWeather({
    city: cityLabel || city,
    tempC: finiteNumber(current.temperature_2m),
    feelsLikeC: finiteNumber(current.apparent_temperature),
    humidityPct: finiteNumber(current.relative_humidity_2m),
    condition: conditionFromCode(weatherCode),
    rainMm,
    windSpeedMps: finiteNumber(current.wind_speed_10m),
    windGustMps: finiteNumber(current.wind_gusts_10m),
    provider: 'open-meteo',
  });
}

function getCoordinates(city) {
  const key = normalizeCity(city).toLowerCase();
  const cached = readCache(geocodingCache, key);
  if (cached.hit) return Promise.resolve(cached.value);

  const pending = geocodingInFlight.get(key);
  if (pending) return pending;

  const request = getWithTransientRetry(OPEN_METEO_GEOCODING_URL, {
    params: { name: normalizeCity(city), count: 1, language: 'en', format: 'json' },
    timeout: REQUEST_TIMEOUT_MS,
  }, 'Open-Meteo geocoding')
    .then(({ data }) => {
      const location = data.results?.[0] || null;
      writeCache(geocodingCache, key, location);
      return location;
    })
    .finally(() => {
      geocodingInFlight.delete(key);
    });

  geocodingInFlight.set(key, request);
  return request;
}

async function fetchWeather(requestedCity) {
  const apiKey = String(process.env.OPENWEATHER_API_KEY || '').trim();
  if (apiKey) {
    try {
      const weather = await getOpenWeather(requestedCity, apiKey);
      if (weather) return weather;
      console.warn(`[Weather] OpenWeather returned no usable data for ${requestedCity}.`);
    } catch (error) {
      console.warn(`[Weather] OpenWeather lookup failed for ${requestedCity}: ${error.message}`);
    }
  } else {
    console.info('[Weather] OPENWEATHER_API_KEY is not set; using keyless Open-Meteo lookup.');
  }

  try {
    const weather = await getOpenMeteo(requestedCity);
    if (!weather) {
      console.warn(`[Weather] Lookup completed without usable weather data for ${requestedCity}.`);
      return null;
    }
    console.info(`[Weather] Lookup succeeded using ${weather.provider} for ${requestedCity}.`);
    return weather;
  } catch (error) {
    const reason = error.code === 'ECONNABORTED' || /timeout/i.test(error.message)
      ? 'request timed out'
      : error.message;
    console.warn(`[Weather] Open-Meteo lookup failed for ${requestedCity}: ${reason}`);
    return null;
  }
}

/** Fetch current weather, coalescing same-city work and caching successes for 15 minutes. */
function getWeather(city) {
  const requestedCity = normalizeCity(city);
  if (!requestedCity) {
    console.warn('[Weather] No city supplied; weather-based scoring is unavailable.');
    return Promise.resolve(null);
  }

  const key = requestedCity.toLowerCase();
  const cached = readCache(weatherCache, key);
  if (cached.hit) return Promise.resolve(cached.value);

  const pending = weatherInFlight.get(key);
  if (pending) return pending;

  const request = fetchWeather(requestedCity)
    .then((weather) => {
      if (weather) writeCache(weatherCache, key, weather);
      return weather;
    })
    .finally(() => {
      weatherInFlight.delete(key);
    });

  weatherInFlight.set(key, request);
  return request;
}

module.exports = {
  getWeather,
  _testing: {
    temperatureBand,
    conditionFromCode,
    makeWeather,
    getOpenMeteo,
    getCoordinates,
    normalizeCity,
    clearCaches,
    CACHE_TTL_MS,
  },
};
