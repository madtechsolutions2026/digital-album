import { useEffect, useRef, useState } from 'react';
import { Heart } from 'lucide-react';
import { aspectOf } from '../../lib/album';

const PAGE = 48;

function tileClass(photo, i) {
  const a = aspectOf(photo);
  if (a >= 2.2) return 'tile-pano';
  if (a >= 1.05) return i === 0 ? 'tile-landscape tile-hero' : 'tile-landscape';
  return 'tile-portrait';
}

// Dense editorial grid. Renders in pages of PAGE as the reader scrolls,
// so a 1,500-photo chapter doesn't mount 1,500 <img> at once.
export default function PhotoGrid({ photos, onOpen, favorites, limit }) {
  const [shown, setShown] = useState(limit ?? PAGE);
  const sentinel = useRef(null);

  useEffect(() => setShown(limit ?? PAGE), [photos, limit]);

  useEffect(() => {
    if (limit != null || shown >= photos.length) return;
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => entries[0].isIntersecting && setShown((n) => n + PAGE),
      { rootMargin: '1200px 0px' }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [shown, photos.length, limit]);

  const visible = photos.slice(0, shown);

  return (
    <div className="album-grid">
      <div className="album-grid-inner">
        {visible.map((p, i) => (
          <Tile
            key={p.photo_id}
            photo={p}
            className={tileClass(p, i)}
            fav={favorites?.has(p.photo_id)}
            onClick={() => onOpen(p)}
          />
        ))}
      </div>
      {limit == null && shown < photos.length && <div ref={sentinel} className="h-10" />}
    </div>
  );
}

function Tile({ photo, className, fav, onClick }) {
  const [loaded, setLoaded] = useState(false);
  return (
    <button
      onClick={onClick}
      className={`album-focus relative overflow-hidden bg-blush ${className}`}
      aria-label="Open photo"
    >
      <img
        src={photo.file_path}
        alt=""
        loading="lazy"
        decoding="async"
        onLoad={() => setLoaded(true)}
        className={`w-full h-full object-cover transition-opacity duration-500 ${loaded ? 'opacity-100' : 'opacity-0'}`}
      />
      {fav && (
        <span className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/35 backdrop-blur flex items-center justify-center">
          <Heart className="w-3.5 h-3.5 text-white fill-white" />
        </span>
      )}
    </button>
  );
}
