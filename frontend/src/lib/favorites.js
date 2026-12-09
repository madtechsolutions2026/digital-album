// Per-event favourites, kept on this device only.
const key = (eventId) => `album_favs_${eventId}`;

export function loadFavorites(eventId) {
  try {
    return new Set(JSON.parse(localStorage.getItem(key(eventId)) || '[]'));
  } catch {
    return new Set();
  }
}

export function saveFavorites(eventId, set) {
  try {
    localStorage.setItem(key(eventId), JSON.stringify([...set]));
  } catch {
    // storage full or blocked - favourites just won't persist
  }
}
