import axios from 'axios';
import { getGallerySession } from './gallerySession';

const API_BASE_URL = import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:8000' : '');

const api = axios.create({
  baseURL: API_BASE_URL,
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
    if ((key === 'file_path' || key === 'cover_photo' || key === 'cover_url' || key === 'selfie_path' || key === 'selfieUrl' || key === 'photoUrl') && typeof value === 'string') {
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
  return Promise.reject(error);
});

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
  purgeAll: () => api.post('/api/events/purge-all-data'),
  update: (id, data) => api.patch(`/api/events/${id}`, data),
  photos: (id) => api.get(`/api/events/${id}/photos`),
  processFaces: (id) => api.post(`/api/events/${id}/process-faces`),
  faceStatus: (id) => api.get(`/api/events/${id}/face-status`),
  renameCategory: (id, fromName, toName) =>
    api.post(`/api/events/${id}/categories/rename`, { from_name: fromName, to_name: toName }),
};

export const galleryAPI = {
  access: (accessCode, password) =>
    api.post('/api/gallery/access', { access_code: accessCode, password }),
  getGuestGallery: (guestId) => api.get(`/api/gallery/guest/${guestId}`),
  // Open a client album from its share link (/e/:slug)
  openLink: (slug) => api.get(`/api/gallery/link/${encodeURIComponent(slug)}`),
};

export const photosAPI = {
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
