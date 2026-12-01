const test = require('node:test');
const assert = require('node:assert/strict');
const axios = require('axios');

const { getWeather } = require('./weather');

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
      main:{temp:24,feels_like:26},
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
  assert.equal(weather.condition, 'Clouds');
  assert.equal(weather.windSpeedMps, 4);
  assert.equal(weather.provider, 'openweathermap');
});
