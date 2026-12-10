import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { sized, sizedSet, fallbackTo } from '../../lib/media';
import { Heart, Download } from 'lucide-react';
import { aspectOf } from '../../lib/album';
import { justifyRows, targetRowHeight } from '../../lib/justify';
import { useReveal } from '../../lib/reveal';

const PAGE = 60;
const GAP_MOBILE = 4;
const GAP_DESKTOP = 8;

// Aspect ratios learned from images that arrived without stored size, shared
// by every grid so a photo is only measured once.
const measured = new Map();

// Full-frame photo rows (no cropping), revealed in pages as the reader
// scrolls so a 1,500-photo chapter never mounts 1,500 images at once.
export default function PhotoGrid({ photos, onOpen, favorites, onToggleFav, onDownload, priority = false }) {
  const box = useRef(null);
  const sentinel = useRef(null);
  const [width, setWidth] = useState(0);
  const [shown, setShown] = useState(PAGE);
  const [, bump] = useState(0);

  useEffect(() => setShown(PAGE), [photos]);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    setWidth(el.clientWidth);
    let frame;
    const ro = new ResizeObserver(([entry]) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setWidth(Math.round(entry.contentRect.width)));
    });
    ro.observe(el);
    return () => { ro.disconnect(); cancelAnimationFrame(frame); };
  }, []);

  useEffect(() => {
    if (shown >= photos.length) return;
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => entries[0].isIntersecting && setShown((n) => n + PAGE),
      { rootMargin: '1600px 0px' }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [shown, photos.length]);

  const visible = photos.slice(0, shown);
  const gap = width >= 768 ? GAP_DESKTOP : GAP_MOBILE;
  const aspects = visible.map((p) => measured.get(p.photo_id) ?? aspectOf(p));
  const key = aspects.join(',');
  const rows = useMemo(
    () => justifyRows(aspects, width, targetRowHeight(width), gap),
    [key, width, gap] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const learn = (photo, img) => {
    if (photo.photo_metadata?.stored_size?.width || measured.has(photo.photo_id)) return;
    if (img.naturalWidth && img.naturalHeight) {
      measured.set(photo.photo_id, img.naturalWidth / img.naturalHeight);
      bump((n) => n + 1);
    }
  };

  return (
    <div ref={box} className="w-full">
      {width > 0 && rows.map((row, r) => (
        <Row key={r} height={row.height} gap={gap}>
          {row.items.map(({ index, width: w }, slot) => {
            const p = visible[index];
            return (
              <Tile
                key={p.photo_id}
                photo={p}
                width={w}
                height={row.height}
                slot={slot}
                eager={priority && r < 2}
                fav={favorites?.has(p.photo_id)}
                onOpen={onOpen}
                onToggleFav={onToggleFav}
                onDownload={onDownload}
                onMeasure={learn}
              />
            );
          })}
        </Row>
      ))}
      {shown < photos.length && <div ref={sentinel} className="h-px" />}
    </div>
  );
}

function Row({ height, gap, children }) {
  const ref = useReveal();
  return (
    <div
      ref={ref}
      className="photo-row reveal-row flex"
      style={{ height, gap, marginBottom: gap, '--row-h': `${height}px` }}
    >
      {children}
    </div>
  );
}

const Tile = memo(function Tile({ photo, width, height, slot, eager, fav, onOpen, onToggleFav, onDownload, onMeasure }) {
  const [loaded, setLoaded] = useState(false);
  const dominant = photo.photo_metadata?.dominant_color;

  return (
    <div
      className="photo-tile group relative shrink-0 overflow-hidden rounded-[3px] md:rounded-md"
      style={{ width, height, background: dominant || undefined, '--i': slot }}
    >
      <button
        onClick={() => onOpen(photo)}
        className="album-focus absolute inset-0 w-full h-full"
        aria-label="Open photo"
      >
        <img
          src={sized(photo.file_path, 640)}
          srcSet={sizedSet(photo.file_path)}
          sizes={`${Math.round(width)}px`}
          alt=""
          loading={eager ? 'eager' : 'lazy'}
          fetchpriority={eager ? 'high' : undefined}
          decoding="async"
          draggable={false}
          onLoad={(e) => { setLoaded(true); onMeasure(photo, e.currentTarget); }}
          onError={fallbackTo(photo.file_path)}
          className={`photo-img w-full h-full object-contain ${loaded ? 'is-loaded' : ''}`}
        />
      </button>

      {/* Quick actions - always reachable on touch, revealed on hover with a mouse */}
      <div className="photo-actions absolute top-1.5 right-1.5 md:top-2 md:right-2 flex gap-1.5">
        {onToggleFav && (
          <button
            onClick={() => onToggleFav(photo.photo_id)}
            aria-label={fav ? 'Remove from favourites' : 'Add to favourites'}
            aria-pressed={fav}
            className={`photo-action ${fav ? 'is-on' : ''}`}
          >
            <Heart className={`w-[15px] h-[15px] ${fav ? 'fill-current' : ''}`} strokeWidth={2} />
          </button>
        )}
        {onDownload && (
          <button onClick={() => onDownload(photo)} aria-label="Download photo" className="photo-action">
            <Download className="w-[15px] h-[15px]" strokeWidth={2} />
          </button>
        )}
      </div>
    </div>
  );
});
