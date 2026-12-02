const test = require('node:test');
const assert = require('node:assert/strict');

const { createCorsMiddleware } = require('./cors');

function invokeCors(middleware, {origin, method = 'GET', requestMethod, requestHeaders}) {
  const headers = {};
  let nextError;
  let nextCalled = false;
  let ended = false;
  const req = {
    method,
    headers:{
      origin,
      ...(requestMethod ? {'access-control-request-method':requestMethod} : {}),
      ...(requestHeaders ? {'access-control-request-headers':requestHeaders} : {}),
    },
  };
  const res = {
    statusCode:200,
    getHeader(name) {
      return headers[name.toLowerCase()];
    },
    setHeader(name, value) {
      headers[name.toLowerCase()] = value;
    },
    end() {
      ended = true;
    },
  };

  middleware(req, res, error => {
    nextCalled = true;
    nextError = error;
  });

  return {headers, res, nextCalled, nextError, ended};
}

test('production origin receives POST CORS headers without credentials', () => {
  const result = invokeCors(createCorsMiddleware('https://stylesense-frontend-3s9r.onrender.com'), {
    origin:'https://stylesense-frontend-3s9r.onrender.com',
    method:'POST',
  });

  assert.equal(result.headers['access-control-allow-origin'], 'https://stylesense-frontend-3s9r.onrender.com');
  assert.equal(result.headers['access-control-allow-credentials'], undefined);
  assert.equal(result.nextCalled, true);
  assert.equal(result.nextError, undefined);
});

test('OPTIONS preflight allows the recommendation POST headers for the production origin', () => {
  const result = invokeCors(createCorsMiddleware(''), {
    origin:'https://stylesense-frontend-3s9r.onrender.com',
    method:'OPTIONS',
    requestMethod:'POST',
    requestHeaders:'authorization,content-type',
  });

  assert.equal(result.res.statusCode, 204);
  assert.equal(result.headers['access-control-allow-origin'], 'https://stylesense-frontend-3s9r.onrender.com');
  assert.match(result.headers['access-control-allow-methods'], /POST/);
  assert.equal(result.headers['access-control-allow-headers'], 'authorization,content-type');
  assert.equal(result.headers['access-control-allow-credentials'], undefined);
  assert.equal(result.ended, true);
});

test('comma-separated CLIENT_ORIGIN values are trimmed and wildcard origins remain denied', () => {
  const middleware = createCorsMiddleware(' https://one.example, https://two.example/ ');
  const first = invokeCors(middleware, {origin:'https://one.example',method:'POST'});
  const second = invokeCors(middleware, {origin:'https://two.example/',method:'POST'});
  const wildcard = invokeCors(middleware, {origin:'https://unlisted.example',method:'POST'});

  assert.equal(first.headers['access-control-allow-origin'], 'https://one.example');
  assert.equal(second.headers['access-control-allow-origin'], 'https://two.example/');
  assert.equal(wildcard.headers['access-control-allow-origin'], undefined);
  assert.match(wildcard.nextError?.message || '', /Origin is not allowed/);
});
