
const TOKEN_KEY = 'stylesense_token';

// Backend URL from Render environment variable
const API_BASE_URL = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

// API responses store uploaded and catalog images as backend-relative paths.
// Resolve those against the backend in production while keeping Vite's same
// origin proxy behavior for local development.
export function assetUrl(value) {
  if (!value || typeof value !== 'string') return '';
  if (/^(?:https?:)?\/\//i.test(value) || !value.startsWith('/')) return value;
  return API_BASE_URL ? `${API_BASE_URL}${value}` : value;
}

export const getToken = () => localStorage.getItem(TOKEN_KEY);

export const setToken = (t) =>
  t
    ? localStorage.setItem(TOKEN_KEY, t)
    : localStorage.removeItem(TOKEN_KEY);

async function request(path, { method = 'GET', body, form } = {}) {
  const headers = {};
  const token = getToken();

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let payload;

  if (form) {
    payload = form;
  } else if (body) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }

  const url = `${API_BASE_URL}/api${path}`;

  const res = await fetch(url, {
    method,
    headers,
    body: payload,
  });

  const responseBody = await res.json().catch(() => ({}));

  const data =
    responseBody && typeof responseBody === 'object'
      ? responseBody
      : {};

  if (!res.ok) {
    const error = new Error(
      data.message || `Request failed (${res.status})`
    );
    error.data = data;
    throw error;
  }

  return data;
}

export const api = {
  register: (b) =>
    request('/auth/register', { method: 'POST', body: b }),

  login: (b) =>
    request('/auth/login', { method: 'POST', body: b }),

  me: () => request('/auth/me'),

  savePreferences: (b) =>
    request('/auth/preferences', { method: 'PUT', body: b }),

  wardrobe: () => request('/wardrobe'),

  addWardrobeItem: (form) =>
    request('/wardrobe', { method: 'POST', form }),

  updateWardrobeItem: (id, b) =>
    request(`/wardrobe/${id}`, { method: 'PUT', body: b }),

  deleteWardrobeItem: (id) =>
    request(`/wardrobe/${id}`, { method: 'DELETE' }),

  occasions: () => request('/recommend/occasions'),

  recommend: (form) =>
    request('/recommend', { method: 'POST', form }),

  saveOutfit: (b) =>
    request('/recommend/save', { method: 'POST', body: b }),

  savedOutfits: () => request('/recommend/saved'),
};
