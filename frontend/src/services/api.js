// All calls to the backend go through this file.
const BASE = import.meta.env.VITE_API_URL || '/api';
const TOKEN_KEY = 'naam_token';

export const DEMO_MODE = import.meta.env.VITE_DEMO_MODE === 'true';
// Every tab keeps its own login, so a driver and a coordinator can be open side by side.
// The last login is also remembered for the next time the browser is opened.
let currentToken = sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY);
if (currentToken) sessionStorage.setItem(TOKEN_KEY, currentToken);
export const getToken = () => currentToken;
export const setToken = (token) => {
  if (token) {
    sessionStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    sessionStorage.removeItem(TOKEN_KEY);
    if (localStorage.getItem(TOKEN_KEY) === currentToken) localStorage.removeItem(TOKEN_KEY);
  }
  currentToken = token;
};

// A new password gives a new token. Requests that were already on the way with the old token are sent again.
const PASSWORD_PATH = '/auth/password';
let changingPassword = null;
export const changePassword = (oldPassword, newPassword) => {
  changingPassword = api.post(PASSWORD_PATH, { old_password: oldPassword, new_password: newPassword }).then(({ token }) => setToken(token));
  return changingPassword;
};

async function send(method, path, body, etag) {
  const isForm = body instanceof FormData;
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body && !isForm) headers['Content-Type'] = 'application/json';
  if (etag) headers['If-None-Match'] = etag;

  let res;
  try {
    res = await fetch(BASE + path, { method, headers, body: isForm ? body : body && JSON.stringify(body) });
  } catch {
    throw new Error('Cannot reach the server. Check your internet connection and try again.');
  }
  if (res.status === 401 && token && path !== PASSWORD_PATH) {
    await changingPassword?.catch(() => {});
    if (getToken() && getToken() !== token) return send(method, path, body, etag);
  }
  if (!res.ok && res.status !== 304) {
    const data = await res.json().catch(() => null);
    const error = new Error(data?.message || 'Cannot reach the server. Check your internet connection and try again.');
    error.status = res.status;
    throw error;
  }
  return res;
}

// A long list is sent again only after a change. Until then the server answers "304 not changed", and the same rows are used.
const keptLists = new Map(); // path -> { token, etag, rows }
export async function getLongList(path, convert) {
  const token = getToken();
  const kept = keptLists.get(path)?.token === token ? keptLists.get(path) : null;
  const res = await send('GET', path, undefined, kept?.etag);
  if (res.status === 304) return kept.rows;
  const rows = (await res.json()).map(convert);
  if (getToken() === token) keptLists.set(path, { token, etag: res.headers.get('ETag'), rows });
  return rows;
}
export const clearLists = () => keptLists.clear();

export const api = {
  get: async (path) => (await send('GET', path)).json(),
  post: async (path, body) => (await send('POST', path, body)).json(),
  put: async (path, body) => (await send('PUT', path, body)).json(),
  delete: async (path) => (await send('DELETE', path)).json(),
};

// Photos need the login token, so they are downloaded here and shown from memory.
const photoCache = new Map();
export function getPhotoUrl(name) {
  if (!photoCache.has(name)) {
    const loading = send('GET', `/photos/${name}`)
      .then((res) => res.blob())
      .then((blob) => URL.createObjectURL(blob));
    loading.catch(() => photoCache.delete(name));
    photoCache.set(name, loading);
  }
  return photoCache.get(name);
}
export function clearPhotos() {
  photoCache.forEach((loading) => loading.then((url) => URL.revokeObjectURL(url)).catch(() => {}));
  photoCache.clear();
}

// Reads the GPS position of this phone or computer
export function getLocation() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Location is not available on this device.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ latitude: coords.latitude, longitude: coords.longitude }),
      () => reject(new Error('Turn on location and allow this site to use it.')),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 1000 }
    );
  });
}
