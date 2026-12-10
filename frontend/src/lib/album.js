export const UNCATEGORIZED = 'More moments';

// A sub-chapter is stored as "Parent / Sub" (one level deep).
export const SUB_SEP = ' / ';
export const topOf = (name) => (name || '').split(SUB_SEP)[0];
export const subLabel = (name) => {
  const i = (name || '').indexOf(SUB_SEP);
  return i < 0 ? name : name.slice(i + SUB_SEP.length);
};
export const isSub = (name) => (name || '').includes(SUB_SEP);

// Chapters in the photographer's chosen order, then any chapter that only
// exists on photos (e.g. folder-derived), then uncategorized photos last.
// Each chapter holds all its photos (its own first, then its sub-chapters')
// plus `subs`: [{ name: 'Parent / Sub', label: 'Sub', photos }].
export function buildChapters(photos, orderedNames = []) {
  const groups = new Map();
  for (const p of photos) {
    const name = p.photo_metadata?.category || p.category || UNCATEGORIZED;
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(p);
  }
  // Upload order within each chapter (the API returns newest first)
  const byUpload = (a, b) => a.photo_id - b.photo_id;
  const rank = (n) => { const i = orderedNames.indexOf(n); return i < 0 ? 1e6 : i; };

  const tops = [];
  for (const n of [...orderedNames.map(topOf), ...[...groups.keys()].map(topOf)]) {
    if (n !== UNCATEGORIZED && !tops.includes(n)) tops.push(n);
  }
  if (groups.has(UNCATEGORIZED)) tops.push(UNCATEGORIZED);

  const chapters = tops
    .map((top) => {
      const own = [...(groups.get(top) || [])].sort(byUpload);
      const subs = [...groups.keys()]
        .filter((n) => isSub(n) && topOf(n) === top)
        .sort((a, b) => rank(a) - rank(b))
        .map((n) => ({ name: n, label: subLabel(n), photos: [...groups.get(n)].sort(byUpload) }));
      return { name: top, own, subs, photos: [...own, ...subs.flatMap((s) => s.photos)] };
    })
    .filter((c) => c.photos.length);

  // An album with no categories at all is just "Photos"
  if (chapters.length === 1 && chapters[0].name === UNCATEGORIZED) {
    return [{ ...chapters[0], name: 'Photos' }];
  }
  return chapters;
}

// The chapter or sub-chapter for a tab key: { chapter, sub }
export function findSection(chapters, key) {
  const chapter = chapters.find((c) => c.name === topOf(key));
  if (!chapter) return null;
  const sub = isSub(key) ? chapter.subs.find((s) => s.name === key) : null;
  if (isSub(key) && !sub) return null;
  return { chapter, sub };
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
