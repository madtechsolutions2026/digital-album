import { useMemo, useState } from 'react';
import { sized, sizedSet, fallbackTo } from '../../lib/media';
import { Check, Trash2, Star, FolderInput, X, BookImage } from 'lucide-react';
import { UNCATEGORIZED } from '../../lib/album';

export default function PhotoManager({ photos, chapters, coverUrl, onMove, onDelete, onSetCover, onSetChapterCover, busy }) {
  const [filter, setFilter] = useState('__all');
  const [selected, setSelected] = useState(new Set());
  const [confirmDelete, setConfirmDelete] = useState(false);

  const counts = useMemo(() => {
    const m = {};
    photos.forEach((p) => { const c = p.category || UNCATEGORIZED; m[c] = (m[c] || 0) + 1; });
    return m;
  }, [photos]);

  const filters = [
    { key: '__all', label: 'All', count: photos.length },
    ...chapters.map((c) => ({ key: c, label: c, count: counts[c] || 0 })),
    ...(counts[UNCATEGORIZED] ? [{ key: UNCATEGORIZED, label: 'No chapter', count: counts[UNCATEGORIZED] }] : []),
  ];

  const visible = filter === '__all' ? photos : photos.filter((p) => (p.category || UNCATEGORIZED) === filter);

  const toggle = (id) =>
    setSelected((prev) => {
      const n = new Set(prev);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });

  const ids = [...selected];
  const clear = () => { setSelected(new Set()); setConfirmDelete(false); };
  const single = ids.length === 1 ? photos.find((p) => p.photo_id === ids[0]) : null;

  return (
    <section className="soft-card rounded-3xl p-5 md:p-6">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="display-font text-[1.5rem]">Photos</h3>
        <p className="text-xs text-[#201e1b]/50">Tap a photo to make it a cover, move it or delete it</p>
      </div>

      <div className="mt-3 -mx-1 flex gap-1.5 overflow-x-auto no-scrollbar px-1">
        {filters.map((f) => (
          <button
            key={f.key}
            onClick={() => setFilter(f.key)}
            className={`album-focus shrink-0 h-8 px-3 rounded-full text-xs transition-colors ${
              filter === f.key ? 'bg-[#4a3b32] text-white' : 'bg-[#f0edea] text-[#201e1b]/70'
            }`}
          >
            {f.label} <span className="opacity-60">{f.count}</span>
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <p className="py-10 text-center text-sm text-[#201e1b]/50">No photos here yet. Upload some above.</p>
      ) : (
        <div className="mt-4 grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-1.5">
          {visible.map((p) => {
            const on = selected.has(p.photo_id);
            const isCover = (coverUrl || '').replace(/#focus=.*$/, '') === p.file_path;
            return (
              <button
                key={p.photo_id}
                onClick={() => toggle(p.photo_id)}
                aria-pressed={on}
                className={`album-focus relative aspect-square overflow-hidden rounded-lg bg-[#f0edea] ${on ? 'ring-[3px] ring-[#887a6c]' : ''}`}
              >
                <img src={sized(p.file_path, 640)} onError={fallbackTo(p.file_path)} alt="" loading="lazy" className={`w-full h-full object-cover transition-transform ${on ? 'scale-90 rounded-md' : ''}`} />
                {on && (
                  <span className="absolute top-1.5 left-1.5 w-6 h-6 rounded-full bg-[#d9d0c8] text-[#1e1813] flex items-center justify-center">
                    <Check className="w-4 h-4" />
                  </span>
                )}
                {p.photo_metadata?.chapter_cover && (
                  <span className="absolute top-1.5 right-1.5 px-2 h-5 rounded-full bg-white/90 text-[#1e1813] text-[0.65rem] inline-flex items-center gap-1">
                    <BookImage className="w-3 h-3" /> {p.category} cover
                  </span>
                )}
                {isCover && (
                  <span className="absolute bottom-1.5 left-1.5 px-2 h-5 rounded-full bg-[#1e1813]/85 text-white text-[0.65rem] inline-flex items-center gap-1">
                    <Star className="w-3 h-3 fill-[#d9d0c8] text-[#d9d0c8]" /> Cover
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Selection action bar */}
      {ids.length > 0 && (
        <div className="fixed z-50 inset-x-3 bottom-3 md:inset-x-auto md:left-1/2 md:-translate-x-1/2 md:w-[40rem] rounded-2xl bg-[#1e1813] text-white shadow-2xl p-3 pb-safe md:pb-3">
          {confirmDelete ? (
            <div className="flex items-center gap-2">
              <p className="flex-1 text-sm px-1">Delete {ids.length} photo{ids.length > 1 ? 's' : ''} permanently? This removes the files too.</p>
              <button onClick={() => setConfirmDelete(false)} className="album-focus h-10 px-3 rounded-full text-sm">Keep</button>
              <button
                disabled={busy}
                onClick={async () => { await onDelete(ids); clear(); }}
                className="album-focus h-10 px-4 rounded-full bg-rose-600 text-white text-sm font-medium disabled:opacity-50"
              >
                Delete
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 flex-wrap">
              <button onClick={clear} aria-label="Clear selection" className="album-focus w-10 h-10 rounded-full hover:bg-white/10 flex items-center justify-center">
                <X className="w-5 h-5" />
              </button>
              <span className="text-sm mr-auto">{ids.length} selected</span>

              <label className="relative h-10 pl-3 pr-2 rounded-full bg-white/10 text-sm inline-flex items-center gap-1.5 cursor-pointer">
                <FolderInput className="w-4 h-4" />
                <span>Move to</span>
                <select
                  value=""
                  disabled={busy}
                  onChange={async (e) => {
                    const v = e.target.value;
                    if (!v) return;
                    await onMove(ids, v === '__none' ? null : v);
                    clear();
                  }}
                  className="absolute inset-0 opacity-0 cursor-pointer"
                  aria-label="Move selected photos to chapter"
                >
                  <option value="">Choose chapter</option>
                  {chapters.map((c) => <option key={c} value={c}>{c}</option>)}
                  <option value="__none">No chapter</option>
                </select>
              </label>

              {single && (
                <button
                  disabled={busy}
                  onClick={async () => { await onSetCover(single.file_path); clear(); }}
                  className="album-focus h-10 px-3 rounded-full bg-white/10 text-sm inline-flex items-center gap-1.5"
                >
                  <Star className="w-4 h-4" /> Album cover
                </button>
              )}
              {single?.category && onSetChapterCover && (
                <button
                  disabled={busy}
                  onClick={async () => { await onSetChapterCover(single); clear(); }}
                  className="album-focus h-10 px-3 rounded-full bg-white/10 text-sm inline-flex items-center gap-1.5"
                >
                  <BookImage className="w-4 h-4" /> {single.category} cover
                </button>
              )}
              <button
                onClick={() => setConfirmDelete(true)}
                className="album-focus h-10 px-3 rounded-full bg-white/10 text-sm inline-flex items-center gap-1.5 hover:bg-rose-600"
              >
                <Trash2 className="w-4 h-4" /> Delete
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
