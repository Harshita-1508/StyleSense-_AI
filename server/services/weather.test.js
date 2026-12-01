const test = require('node:test');
const assert = require('node:assert/strict');
const axios = require('axios');

const { getWeather, _testing } = require('./weather');

test.beforeEach(() => _testing.clearCaches());

test('keyless Open-Meteo lookup returns real current fields for the requested city', async t => {
  const originalGet = axios.get;
  const originalKey = process.env.OPENWEATHER_API_KEY;
  delete process.env.OPENWEATHER_API_KEY;
  const requests = [];

  axios.get = async (url, options) => {
    requests.push({url, options});
    if (url.includes('geocoding-api.open-meteo.com')) {
      return {data:{results:[{name:'Shimla',admin1:'Himachal Pradesh',country_code:'IN',latitude:31.1,longitude:77.2}]}};
    }
    return {data:{current:{
      temperature_2m:4.8,
      apparent_temperature:1.2,
      relative_humidity_2m:87,
      weather_code:61,
      rain:0.7,
      showers:0,
      precipitation:0.7,
      wind_speed_10m:9.1,
      wind_gusts_10m:13.2,
    }}};
  };
  t.after(() => {
    axios.get = originalGet;
    if (originalKey === undefined) delete process.env.OPENWEATHER_API_KEY;
    else process.env.OPENWEATHER_API_KEY = originalKey;
  });

  const weather = await getWeather('Shimla');
  assert.equal(requests.length, 2);
  assert.equal(weather.city, 'Shimla, Himachal Pradesh, IN');
  assert.equal(weather.tempC, 4.8);
  assert.equal(weather.feelsLikeC, 1.2);
  assert.equal(weather.humidityPct, 87);
  assert.equal(weather.condition, 'Light rain');
  assert.equal(weather.rainy, true);
  assert.equal(weather.rainMm, 0.7);
  assert.equal(weather.windSpeedMps, 9.1);
  assert.equal(weather.windGustMps, 13.2);
  assert.equal(weather.windy, true);
  assert.equal(weather.provider, 'open-meteo');
  assert.equal(requests[1].options.params.wind_speed_unit, 'ms');
});

test('invalid city returns null without fabricating weather', async t => {
  const originalGet = axios.get;
  const originalKey = process.env.OPENWEATHER_API_KEY;
  delete process.env.OPENWEATHER_API_KEY;
  axios.get = async () => ({data:{results:[]}});
  t.after(() => {
    axios.get = originalGet;
    if (originalKey === undefined) delete process.env.OPENWEATHER_API_KEY;
    else process.env.OPENWEATHER_API_KEY = originalKey;
  });

  assert.equal(await getWeather('No Such City 12345'), null);
});

test('API timeout is handled as unavailable weather', async t => {
  const originalGet = axios.get;
  const originalKey = process.env.OPENWEATHER_API_KEY;
  delete process.env.OPENWEATHER_API_KEY;
  const timeout = new Error('timeout of 8000ms exceeded');
  timeout.code = 'ECONNABORTED';
  axios.get = async () => { throw timeout; };
  t.after(() => {
    axios.get = originalGet;
    if (originalKey === undefined) delete process.env.OPENWEATHER_API_KEY;
    else process.env.OPENWEATHER_API_KEY = originalKey;
  });

  assert.equal(await getWeather('Delhi'), null);
});

test('configured OpenWeather key continues to use the existing provider', async t => {
  const originalGet = axios.get;
  const originalKey = process.env.OPENWEATHER_API_KEY;
  process.env.OPENWEATHER_API_KEY = 'test-key';
  let requestedUrl;
  axios.get = async url => {
    requestedUrl = url;
    return {data:{
      name:'Delhi',
      main:{temp:24,feels_like:26,humidity:42},
      weather:[{main:'Clouds'}],
      wind:{speed:4,gust:6},
    }};
  };
  t.after(() => {
    axios.get = originalGet;
    if (originalKey === undefined) delete process.env.OPENWEATHER_API_KEY;
    else process.env.OPENWEATHER_API_KEY = originalKey;
  });

  const weather = await getWeather('Delhi');
  assert.equal(requestedUrl, 'https://api.openweathermap.org/data/2.5/weather');
  assert.equal(weather.tempC, 24);
  assert.equal(weather.feelsLikeC, 26);
  assert.equal(weather.humidityPct, 42);
  assert.equal(weather.condition, 'Clouds');
  assert.equal(weather.windSpeedMps, 4);
  assert.equal(weather.provider, 'openweathermap');
});

test('Patiala, Chandigarh and Delhi are normalized, geocoded and mapped from live-shaped Open-Meteo responses', async t => {
  const originalGet = axios.get;
  const originalKey = process.env.OPENWEATHER_API_KEY;
  delete process.env.OPENWEATHER_API_KEY;
  const cities = ['Patiala', 'Chandigarh', 'Delhi'];
  const requestedNames = [];
  axios.get = async (url, options) => {
    if (url.includes('geocoding-api.open-meteo.com')) {
      const name = options.params.name;
      requestedNames.push(name);
      return {data:{results:[{
        name,
        admin1:'Punjab',
        country_code:'IN',
        latitude:30.3,
        longitude:76.4,
      }]}};
    }
    return {data:{current:{
      temperature_2m:31,
      apparent_temperature:34,
      relative_humidity_2m:68,
      weather_code:61,
      rain:1.2,
      showers:0,
      wind_speed_10m:3,
      wind_gusts_10m:5,
    }}};
  };
  t.after(() => {
    axios.get = originalGet;
    if (originalKey === undefined) delete process.env.OPENWEATHER_API_KEY;
    else process.env.OPENWEATHER_API_KEY = originalKey;
  });

  for (const city of cities) {
    const weather = await getWeather(`  ${city}  `);
    assert.equal(weather.city, `${city}, Punjab, IN`);
    assert.equal(weather.tempC, 31);
    assert.equal(weather.feelsLikeC, 34);
    assert.equal(weather.humidityPct, 68);
    assert.equal(weather.condition, 'Light rain');
    assert.equal(weather.rainy, true);
    assert.equal(weather.band, 'hot');
  }
  assert.deepEqual(requestedNames, cities);
});

test('transient Open-Meteo connection errors retry once', async t => {
  const originalGet = axios.get;
  const originalKey = process.env.OPENWEATHER_API_KEY;
  delete process.env.OPENWEATHER_API_KEY;
  let geocodingAttempts = 0;
  axios.get = async url => {
    if (url.includes('geocoding-api.open-meteo.com')) {
      geocodingAttempts++;
      if (geocodingAttempts === 1) {
        const error = new Error('connection reset');
        error.code = 'ECONNRESET';
        throw error;
      }
      return {data:{results:[{name:'Delhi',latitude:28.6,longitude:77.2} ]}};
    }
    return {data:{current:{temperature_2m:20,weather_code:0}}};
  };
  t.after(() => {
    axios.get = originalGet;
    if (originalKey === undefined) delete process.env.OPENWEATHER_API_KEY;
    else process.env.OPENWEATHER_API_KEY = originalKey;
  });

  const weather = await getWeather('Delhi');
  assert.equal(geocodingAttempts, 2);
  assert.equal(weather.tempC, 20);
  assert.equal(weather.provider, 'open-meteo');
});

test('weather cache reuses successful results for normalized city names', async t => {
  const originalGet = axios.get;
  const originalKey = process.env.OPENWEATHER_API_KEY;
  delete process.env.OPENWEATHER_API_KEY;
  let calls = 0;
  axios.get = async (url) => {
    calls++;
    return url.includes('geocoding-api.open-meteo.com')
      ? {data:{results:[{name:'Patiala',latitude:30.3,longitude:76.4}]}}
      : {data:{current:{temperature_2m:18,weather_code:2}}};
  };
  t.after(() => {
    axios.get = originalGet;
    if (originalKey === undefined) delete process.env.OPENWEATHER_API_KEY;
    else process.env.OPENWEATHER_API_KEY = originalKey;
  });

  const first = await getWeather('Patiala');
  const second = await getWeather('  patiala  ');
  assert.deepEqual(second, first);
  assert.equal(calls, 2);
});

test('weather cache expires after 15 minutes', async t => {
  const originalGet = axios.get;
  const originalNow = Date.now;
  const originalKey = process.env.OPENWEATHER_API_KEY;
  delete process.env.OPENWEATHER_API_KEY;
  let now = 1_800_000_000_000;
  Date.now = () => now;
  let calls = 0;
  axios.get = async (url) => {
    calls++;
    return url.includes('geocoding-api.open-meteo.com')
      ? {data:{results:[{name:'Delhi',latitude:28.6,longitude:77.2}]}}
      : {data:{current:{temperature_2m:22,weather_code:0}}};
  };
  t.after(() => {
    axios.get = originalGet;
    Date.now = originalNow;
    if (originalKey === undefined) delete process.env.OPENWEATHER_API_KEY;
    else process.env.OPENWEATHER_API_KEY = originalKey;
  });

  await getWeather('Delhi');
  now += _testing.CACHE_TTL_MS + 1;
  await getWeather('Delhi');
  assert.equal(calls, 4);
});

test('geocoding cache avoids repeating city-to-coordinate lookup', async t => {
  const originalGet = axios.get;
  let calls = 0;
  axios.get = async () => {
    calls++;
    return {data:{results:[{name:'Chandigarh',latitude:30.7,longitude:76.8}]}};
  };
  t.after(() => { axios.get = originalGet; });

  const first = await _testing.getCoordinates('Chandigarh');
  const second = await _testing.getCoordinates(' chandigarh ');
  assert.deepEqual(second, first);
  assert.equal(calls, 1);
});

test('simultaneous geocoding requests for one normalized city share one lookup', async t => {
  const originalGet = axios.get;
  let calls = 0;
  axios.get = async () => {
    calls++;
    await new Promise((resolve) => setTimeout(resolve, 10));
    return {data:{results:[{name:'Patiala',latitude:30.3,longitude:76.4}]}};
  };
  t.after(() => { axios.get = originalGet; });

  const results = await Promise.all(Array.from(
    {length:6},
    () => _testing.getCoordinates(' Patiala ')
  ));
  assert.ok(results.every((result) => result === results[0]));
  assert.equal(calls, 1);
});

test('simultaneous weather requests for the same city share one lookup', async t => {
  const originalGet = axios.get;
  const originalKey = process.env.OPENWEATHER_API_KEY;
  delete process.env.OPENWEATHER_API_KEY;
  let calls = 0;
  axios.get = async (url) => {
    calls++;
    await new Promise((resolve) => setTimeout(resolve, 10));
    return url.includes('geocoding-api.open-meteo.com')
      ? {data:{results:[{name:'Delhi',latitude:28.6,longitude:77.2}]}}
      : {data:{current:{temperature_2m:22,weather_code:0}}};
  };
  t.after(() => {
    axios.get = originalGet;
    if (originalKey === undefined) delete process.env.OPENWEATHER_API_KEY;
    else process.env.OPENWEATHER_API_KEY = originalKey;
  });

  const results = await Promise.all(Array.from({length:8}, () => getWeather('Delhi')));
  assert.ok(results.every((result) => result === results[0]));
  assert.equal(calls, 2);
});

test('HTTP 429 honors Retry-After without immediately retrying', async t => {
  const originalGet = axios.get;
  const originalNow = Date.now;
  const originalKey = process.env.OPENWEATHER_API_KEY;
  delete process.env.OPENWEATHER_API_KEY;
  let now = 1_800_000_000_000;
  Date.now = () => now;
  let geocodingCalls = 0;
  axios.get = async (url) => {
    if (url.includes('geocoding-api.open-meteo.com')) {
      geocodingCalls++;
      if (geocodingCalls === 1) {
        const error = new Error('Request failed with status code 429');
        error.response = {status:429,headers:{'retry-after':'30'}};
        throw error;
      }
      return {data:{results:[{name:'Patiala',latitude:30.3,longitude:76.4}]}};
    }
    return {data:{current:{temperature_2m:18,weather_code:2}}};
  };
  t.after(() => {
    axios.get = originalGet;
    Date.now = originalNow;
    if (originalKey === undefined) delete process.env.OPENWEATHER_API_KEY;
    else process.env.OPENWEATHER_API_KEY = originalKey;
  });

  assert.equal(await getWeather('Patiala'), null);
  assert.equal(geocodingCalls, 1);
  assert.equal(await getWeather('Chandigarh'), null);
  assert.equal(geocodingCalls, 1);

  now += 30_000;
  const recovered = await getWeather('Patiala');
  assert.equal(recovered.tempC, 18);
  assert.equal(geocodingCalls, 2);
});

test('OpenWeather 429 falls back to Open-Meteo without retrying OpenWeather', async t => {
  const originalGet = axios.get;
  const originalKey = process.env.OPENWEATHER_API_KEY;
  process.env.OPENWEATHER_API_KEY = 'test-key';
  let openWeatherCalls = 0;
  let openMeteoCalls = 0;
  axios.get = async (url) => {
    if (url.includes('openweathermap.org')) {
      openWeatherCalls++;
      const error = new Error('Request failed with status code 429');
      error.response = {status:429,headers:{'retry-after':'45'}};
      throw error;
    }
    openMeteoCalls++;
    return url.includes('geocoding-api.open-meteo.com')
      ? {data:{results:[{name:'Delhi',latitude:28.6,longitude:77.2}]}}
      : {data:{current:{temperature_2m:21,weather_code:1}}};
  };
  t.after(() => {
    axios.get = originalGet;
    if (originalKey === undefined) delete process.env.OPENWEATHER_API_KEY;
    else process.env.OPENWEATHER_API_KEY = originalKey;
  });

  const weather = await getWeather('Delhi');
  assert.equal(weather.provider, 'open-meteo');
  assert.equal(openWeatherCalls, 1);
  assert.equal(openMeteoCalls, 2);
});
