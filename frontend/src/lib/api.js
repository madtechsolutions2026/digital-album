import axios from 'axios';
import { getGallerySession } from './gallerySession';

const API_BASE_URL = import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:8000' : '');

const api = axios.create({
  baseURL: API_BASE_URL,
  // Studio and owner sign-in is an HttpOnly cookie
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

export function mediaUrl(value) {
  if (!value || typeof value !== 'string' || /^(https?:|data:|blob:)/i.test(value)) return value;
  const relative = value.replace(/^\/+/, '').replace(/^storage\//, '');
  return `${API_BASE_URL}/storage/${relative}`;
}

function resolveMedia(data) {
  if (!data || typeof data !== 'object') return data;
  if (Array.isArray(data)) return data.map(resolveMedia);
  for (const [key, value] of Object.entries(data)) {
    if ((key === 'file_path' || key === 'logo' || key === 'cover_photo' || key === 'cover_url' || key === 'selfie_path' || key === 'selfieUrl' || key === 'photoUrl') && typeof value === 'string') {
      data[key] = mediaUrl(value);
    } else if (value && typeof value === 'object') {
      data[key] = resolveMedia(value);
    }
  }
  return data;
}

api.interceptors.response.use(response => {
  response.data = resolveMedia(response.data);
  return response;
}, error => {
  // Signed out (or session ended) while in the console: back to sign-in
  const path = window.location.pathname;
  const status = error?.response?.status;
  if (status === 401 && (path.startsWith('/admin') || path.startsWith('/platform'))) {
    window.location.assign('/login');
  }
  return Promise.reject(error);
});

/** The server's error text for a failed request, or a fallback. */
export function errorText(error, fallback = 'Something went wrong. Please try again.') {
  const d = error?.response?.data?.detail;
  if (typeof d === 'string') return d;
  if (Array.isArray(d) && d[0]?.msg) return d[0].msg.replace(/^Value error, /, '');
  return fallback;
}

function galleryAuthHeader() {
  const session = getGallerySession();
  return session?.token ? { Authorization: `Bearer ${session.token}` } : {};
}

export const eventsAPI = {
  getAll: () => api.get('/api/events'),
  create: (data) => api.post('/api/events', data),
  getById: (id) => api.get(`/api/events/${id}`),
  getFolders: (id) => api.get(`/api/events/${id}/folders`),
  delete: (id) => api.delete(`/api/events/${id}`),
  update: (id, data) => api.patch(`/api/events/${id}`, data),
  photos: (id) => api.get(`/api/events/${id}/photos`),
  quota: (id) => api.get(`/api/events/${id}/quota`),
  processFaces: (id) => api.post(`/api/events/${id}/process-faces`),
  faceStatus: (id) => api.get(`/api/events/${id}/face-status`),
  driveImport: (id, link, chapter) => api.post(`/api/events/${id}/drive-import`, { link, chapter }),
  renameCategory: (id, fromName, toName) =>
    api.post(`/api/events/${id}/categories/rename`, { from_name: fromName, to_name: toName }),
};

export const jobsAPI = {
  status: (jobId) => api.get(`/api/jobs/${jobId}/status`),
  cancel: (jobId) => api.delete(`/api/jobs/${jobId}`),
};

export const galleryAPI = {
  access: (accessCode, password) =>
    api.post('/api/gallery/access', { access_code: accessCode, password }),
  getGuestGallery: (guestId) => api.get(`/api/gallery/guest/${guestId}`),
  // Open a client album from its share link (/e/:slug)
  openLink: (slug) => api.get(`/api/gallery/link/${encodeURIComponent(slug)}`),
};

export const photosAPI = {
  uploadBatch: (formData, { signal } = {}) =>
    api.post('/api/photos/upload-batch', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 180000,
      signal,
    }),
  upload: (formData, { onProgress, signal } = {}) =>
    api.post('/api/photos/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: onProgress,
      signal,
    }),
  getByEvent: (eventId) =>
    api.get(`/api/photos/event/${eventId}`, {
      headers: galleryAuthHeader(),
    }),
  // Instant selfie search inside a client album (uses the album session token)
  searchByFace: (formData, eventId) => {
    formData.append('event_id', eventId);
    // buffalo_s scores the same person around 0.4-0.6, so 0.6 found nobody
    if (!formData.has('threshold')) formData.append('threshold', '0.4');
    return api.post('/api/photos/search', formData, {
      headers: { 'Content-Type': 'multipart/form-data', ...galleryAuthHeader() },
    });
  },
};

export const adminPhotosAPI = {
  moveToChapter: (photoIds, category) =>
    api.post('/api/photos/bulk-category', { photo_ids: photoIds, category }),
  remove: (photoIds) => api.post('/api/photos/bulk-delete', { photo_ids: photoIds }),
  setChapterCover: (photoId) => api.post(`/api/photos/${photoId}/chapter-cover`),
};

export const guestsAPI = {
  register: (formData) =>
    api.post('/api/guests/register', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),
  getAll: (filter = null) => {
    const params = typeof filter === 'object' && filter !== null ? filter : (filter ? { event_id: filter } : {});
    return api.get('/api/guests', { params });
  },
  getMatchesForReview: (filter = null) => {
    const params = typeof filter === 'object' && filter !== null ? filter : (filter ? { event_id: filter } : {});
    return api.get('/api/matches/review', { params });
  },
  actionMatch: (matchId, action) =>
    api.post(`/api/matches/${matchId}/action`, { action }),
  rematchGuest: (guestId) =>
    api.post(`/api/guests/${guestId}/rematch`),
  rematchEvent: (eventId) =>
    api.post(`/api/events/${eventId}/rematch`),
};

export default api;

export { API_BASE_URL };

export const authAPI = {
  login: (email, password) => api.post('/api/auth/login', { email, password }),
  logout: () => api.post('/api/auth/logout'),
  me: () => api.get('/api/auth/me'),
  registerInfo: () => api.get('/api/auth/register'),
  register: (data) => api.post('/api/auth/register', data),
  resendRegister: (email, token) => api.post('/api/auth/register/resend', { email, token }),
  verifyRegister: (email, token, code) => api.post('/api/auth/register/verify', { email, token, code }),
};

export const studioAPI = {
  me: () => api.get('/api/studio/me'),
  updateBranding: (data) => api.patch('/api/studio/branding', data),
  uploadLogo: (file) => {
    const fd = new FormData();
    fd.append('file', file);
    return api.post('/api/studio/logo', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
  },
  changePassword: (current_password, new_password) =>
    api.post('/api/studio/password', { current_password, new_password }),
};

export const platformAPI = {
  studios: () => api.get('/api/platform/studios'),
  createStudio: (data) => api.post('/api/platform/studios', data),
  updateStudio: (id, data) => api.patch(`/api/platform/studios/${id}`, data),
  events: (id) => api.get(`/api/platform/studios/${id}/events`),
  resetPassword: (id) => api.post(`/api/platform/studios/${id}/reset-password`),
};
