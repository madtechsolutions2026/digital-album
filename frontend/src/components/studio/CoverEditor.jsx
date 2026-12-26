import { useEffect, useMemo, useState } from 'react';
import { ImagePlus, X } from 'lucide-react';
import { sized, fallbackTo } from '../../lib/media';

// Cover URLs may carry a focus point: '...photo.jpg#focus=58,40'.
export function splitCover(url) {
  if (!url) return { url: null, x: 50, y: 35 };
  const m = url.match(/#focus=(\d{1,3}),(\d{1,3})$/);
  return m ? { url: url.slice(0, m.index), x: +m[1], y: +m[2] } : { url, x: 50, y: 35 };
}

// Lets the studio pick the album cover from the album's photos and tap the
// part of the photo that must stay in view; phone and desktop previews show
// exactly how the client's cover screen will crop it.
export default function CoverEditor({ coverUrl, photos, chapters, busy, onSave }) {
  const saved = useMemo(() => splitCover(coverUrl), [coverUrl]);
  const [url, setUrl] = useState(saved.url);
  const [focus, setFocus] = useState({ x: saved.x, y: saved.y });
  const [picking, setPicking] = useState(false);

  useEffect(() => {
    setUrl(saved.url);
    setFocus({ x: saved.x, y: saved.y });
  }, [saved]);

  const shown = url || photos[0]?.file_path || null;
  const dirty = url !== saved.url || focus.x !== saved.x || focus.y !== saved.y;
  const position = `${focus.x}% ${focus.y}%`;

  const setFromPointer = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const clamp = (v) => Math.max(0, Math.min(100, Math.round(v)));
    setFocus({ x: clamp(((e.clientX - r.left) / r.width) * 100), y: clamp(((e.clientY - r.top) / r.height) * 100) });
  };

  return (
    <div className="mt-4">
      {shown ? (
        <>
          <p className="text-sm text-[#7d7874]">
            Tap the faces, or the most important part. That spot stays in view on phones and computers.
          </p>
          <div
            role="button"
            tabIndex={0}
            aria-label="Set the part of the cover photo that stays in view"
            onClick={setFromPointer}
            onKeyDown={(e) => {
              const step = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, -5], ArrowDown: [0, 5] }[e.key];
              if (!step) return;
              e.preventDefault();
              setFocus((f) => ({ x: Math.max(0, Math.min(100, f.x + step[0])), y: Math.max(0, Math.min(100, f.y + step[1])) }));
            }}
            className="album-focus relative mt-3 cursor-crosshair overflow-hidden rounded-xl bg-[#f0edea]"
          >
            <img src={sized(shown, 640)} onError={fallbackTo(shown)} alt="Album cover" className="block w-full select-none" draggable={false} />
            <span
              className="pointer-events-none absolute h-9 w-9 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_2px_rgba(0,0,0,.35)]"
              style={{ left: `${focus.x}%`, top: `${focus.y}%` }}
            />
          </div>

          <div className="mt-4 flex items-end gap-3">
            <figure className="w-[4.5rem] shrink-0">
              <div className="aspect-[9/19] overflow-hidden rounded-xl bg-[#f0edea] ring-1 ring-[#e3e0dc]">
                <img src={sized(shown, 640)} onError={fallbackTo(shown)} alt="" className="h-full w-full object-cover" style={{ objectPosition: position }} />
              </div>
              <figcaption className="mt-1 text-center text-[11px] text-[#8d8985]">Phone</figcaption>
            </figure>
            <figure className="min-w-0 flex-1">
              <div className="aspect-video overflow-hidden rounded-xl bg-[#f0edea] ring-1 ring-[#e3e0dc]">
                <img src={sized(shown, 640)} onError={fallbackTo(shown)} alt="" className="h-full w-full object-cover" style={{ objectPosition: position }} />
              </div>
              <figcaption className="mt-1 text-center text-[11px] text-[#8d8985]">Computer</figcaption>
            </figure>
          </div>
        </>
      ) : (
        <p className="text-sm text-[#7d7874]">Upload photos first, then choose one as the cover.</p>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" onClick={() => setPicking(true)} disabled={!photos.length} className="secondary-button !py-2.5 disabled:opacity-40">
          <ImagePlus size={16} /> Change photo
        </button>
        <button
          type="button"
          disabled={busy || !shown || (!dirty && !!saved.url)}
          onClick={() => onSave(`${shown}#focus=${focus.x},${focus.y}`)}
          className="primary-button !py-2.5 disabled:opacity-40"
        >
          Save cover
        </button>
        {dirty && saved.url && (
          <button type="button" onClick={() => { setUrl(saved.url); setFocus({ x: saved.x, y: saved.y }); }} className="px-2 text-sm text-[#7d7874] hover:underline">
            Undo
          </button>
        )}
      </div>

      {picking && (
        <CoverPicker
          photos={photos}
          chapters={chapters}
          current={shown}
          onClose={() => setPicking(false)}
          onPick={(p) => { setUrl(p); setFocus({ x: 50, y: 35 }); setPicking(false); }}
        />
      )}
    </div>
  );
}

const PAGE = 60;

export function CoverPicker({ photos, chapters, current, onClose, onPick, title = 'Choose the cover photo', startChapter }) {
  const [chapter, setChapter] = useState(() => {
    if (startChapter) return startChapter;
    const own = photos.find((p) => p.file_path === current)?.category;
    return own && chapters.includes(own) ? own : 'All';
  });
  const [limit, setLimit] = useState(PAGE);
  const list = useMemo(
    () => (chapter === 'All' ? photos : photos.filter((p) => p.category === chapter)),
    [photos, chapter]
  );

  useEffect(() => setLimit(PAGE), [chapter]);
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/50 md:items-center md:p-6" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88vh] w-full flex-col rounded-t-3xl bg-white md:max-w-4xl md:rounded-3xl"
      >
        <div className="flex items-center gap-3 border-b border-[#eeeae6] px-5 py-4">
          <h3 className="display-font mr-auto text-[1.4rem] text-ink">{title}</h3>
          <select value={chapter} onChange={(e) => setChapter(e.target.value)} className="form-input !w-auto !py-2" aria-label="Chapter">
            <option value="All">All photos</option>
            {chapters.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <button onClick={onClose} aria-label="Close" className="album-focus rounded-full p-2 text-[#4c443d] hover:bg-[#f3f0ed]">
            <X size={18} />
          </button>
        </div>
        <div className="overflow-y-auto p-3">
          <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4 lg:grid-cols-6">
            {list.slice(0, limit).map((p) => (
              <button
                key={p.photo_id}
                onClick={() => onPick(p.file_path)}
                className={`album-focus aspect-square overflow-hidden rounded-lg bg-[#f0edea] ${p.file_path === current ? 'ring-[3px] ring-[#887a6c]' : ''}`}
              >
                <img src={sized(p.file_path, 640)} onError={fallbackTo(p.file_path)} alt="" loading="lazy" className="h-full w-full object-cover" />
              </button>
            ))}
          </div>
          {list.length > limit && (
            <button onClick={() => setLimit((n) => n + PAGE * 2)} className="secondary-button mx-auto mt-3 flex !py-2.5">
              Show more ({list.length - limit} left)
            </button>
          )}
          {!list.length && <p className="p-6 text-center text-sm text-[#7d7874]">No photos in this chapter.</p>}
        </div>
      </div>
    </div>
  );
}
