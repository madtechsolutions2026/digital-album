import { API_BASE_URL } from './api';

// Downloads go through the backend, which sends files with an "attachment"
// header. That works for photos stored on R2 (where the browser can't save
// a cross-origin image directly) and starts a native download with the
// browser's own progress, without leaving the album.
export function albumDownloadUrl(album, { ids, chapter } = {}) {
  const params = new URLSearchParams({ event_id: String(album.event_id), token: album.token });
  if (ids?.length) params.set('ids', ids.join(','));
  if (chapter) params.set('chapter', chapter);
  return `${API_BASE_URL}/api/gallery/download?${params}`;
}

export function startDownload(url) {
  const a = document.createElement('a');
  a.href = url;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function downloadPhoto(album, photo) {
  startDownload(albumDownloadUrl(album, { ids: [photo.photo_id] }));
}
