export const UNCATEGORIZED = 'More moments';

// Chapters in the photographer's chosen order, then any chapter that only
// exists on photos (e.g. folder-derived), then uncategorized photos last.
export function buildChapters(photos, orderedNames = []) {
  const groups = new Map();
  for (const p of photos) {
    const name = p.photo_metadata?.category || p.category || UNCATEGORIZED;
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(p);
  }
  const names = [
    ...orderedNames.filter((n) => groups.has(n)),
    ...[...groups.keys()].filter((n) => !orderedNames.includes(n) && n !== UNCATEGORIZED),
    ...(groups.has(UNCATEGORIZED) ? [UNCATEGORIZED] : []),
  ];
  // Upload order within each chapter (the API returns newest first)
  const byUpload = (a, b) => a.photo_id - b.photo_id;
  // An album with no categories at all is just "Photos"
  if (names.length === 1 && names[0] === UNCATEGORIZED) {
    return [{ name: 'Photos', photos: [...groups.get(UNCATEGORIZED)].sort(byUpload) }];
  }
  return names.map((name) => ({ name, photos: [...groups.get(name)].sort(byUpload) }));
}

export function aspectOf(photo) {
  const s = photo.photo_metadata?.stored_size;
  return s?.width && s?.height ? s.width / s.height : 1.5;
}

export function formatAlbumDate(dateStr) {
  if (!dateStr) return '';
  return new Date(dateStr).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function slugify(name) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}
