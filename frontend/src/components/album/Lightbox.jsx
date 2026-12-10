import { useEffect, useCallback, useState } from 'react';
import { sized, sizedSet, fallbackTo } from '../../lib/media';
import { motion, AnimatePresence } from 'framer-motion';
import { X, ChevronLeft, ChevronRight, Heart, Download, Share2, Check } from 'lucide-react';
import { downloadPhoto } from '../../lib/download';

const SWIPE = 70;

export default function Lightbox({ photos, index, onIndex, onClose, favorites, onToggleFav, album }) {
  const photo = photos[index];
  const [dir, setDir] = useState(0);
  const [copied, setCopied] = useState(false);
  const [chrome, setChrome] = useState(true);

  const go = useCallback(
    (d) => {
      const next = index + d;
      if (next < 0 || next >= photos.length) return;
      setDir(d);
      onIndex(next);
    },
    [index, photos.length, onIndex]
  );

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft') go(-1);
      if (e.key === 'ArrowRight') go(1);
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [go, onClose]);

  // Warm the cache for the neighbours so swiping feels instant
  useEffect(() => {
    [photos[index - 1], photos[index + 1]].forEach((p) => {
      if (p) new Image().src = sized(p.file_path, 2048);
    });
  }, [index, photos]);

  if (!photo) return null;
  const isFav = favorites.has(photo.photo_id);
  const chapter = photo.photo_metadata?.category;

  const share = async () => {
    const data = { title: album.name, url: photo.file_path };
    if (navigator.share) {
      try { await navigator.share(data); return; } catch { /* cancelled */ }
    }
    try {
      await navigator.clipboard.writeText(photo.file_path);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch { /* clipboard blocked */ }
  };

  return (
    <motion.div
      className="fixed inset-0 z-[70] bg-black text-white select-none"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      role="dialog"
      aria-modal="true"
      aria-label="Photo viewer"
    >
      {/* Top bar */}
      <div
        className={`absolute top-0 inset-x-0 z-10 flex items-center gap-3 px-3 pt-[max(env(safe-area-inset-top),0.75rem)] pb-3 bg-gradient-to-b from-black/45 to-transparent transition-opacity ${chrome ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
      >
        <button onClick={onClose} aria-label="Close" className="album-focus w-11 h-11 rounded-full flex items-center justify-center hover:bg-white/10">
          <X className="w-6 h-6" />
        </button>
        <div className="flex-1 min-w-0">
          {chapter && <p className="font-bodoni text-[1.05rem] truncate">{chapter}</p>}
          <p className="text-xs text-white/60">{index + 1} of {photos.length}</p>
        </div>
      </div>

      {/* Image stage */}
      <div className="absolute inset-0 flex items-center justify-center overflow-hidden" onClick={() => setChrome((c) => !c)}>
        <AnimatePresence initial={false} custom={dir} mode="popLayout">
          <motion.img
            key={photo.photo_id}
            src={sized(photo.file_path, 2048)}
            onError={fallbackTo(photo.file_path)}
            alt=""
            custom={dir}
            draggable={false}
            initial={(d) => ({ x: d > 0 ? '60%' : d < 0 ? '-60%' : 0, opacity: 0 })}
            animate={{ x: 0, opacity: 1, y: 0 }}
            exit={(d) => ({ x: d > 0 ? '-60%' : '60%', opacity: 0 })}
            transition={{ type: 'spring', stiffness: 320, damping: 34 }}
            drag
            dragConstraints={{ left: 0, right: 0, top: 0, bottom: 0 }}
            dragElastic={0.6}
            onDragEnd={(_, info) => {
              const { x, y } = info.offset;
              if (Math.abs(y) > 120 && Math.abs(y) > Math.abs(x)) onClose();
              else if (x < -SWIPE) go(1);
              else if (x > SWIPE) go(-1);
            }}
            className="max-w-full max-h-full object-contain touch-none"
          />
        </AnimatePresence>
      </div>

      {/* Desktop arrows */}
      {index > 0 && (
        <button onClick={() => go(-1)} aria-label="Previous photo" className="album-focus hidden md:flex absolute left-4 top-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-white/10 hover:bg-white/20 items-center justify-center">
          <ChevronLeft className="w-6 h-6" />
        </button>
      )}
      {index < photos.length - 1 && (
        <button onClick={() => go(1)} aria-label="Next photo" className="album-focus hidden md:flex absolute right-4 top-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-white/10 hover:bg-white/20 items-center justify-center">
          <ChevronRight className="w-6 h-6" />
        </button>
      )}

      {/* Action bar */}
      <div
        className={`absolute bottom-0 inset-x-0 z-10 pb-safe pt-8 bg-gradient-to-t from-black/50 to-transparent transition-opacity ${chrome ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
      >
        <div className="mx-auto max-w-xs flex items-center justify-around">
          <Action onClick={() => onToggleFav(photo.photo_id)} label={isFav ? 'Saved' : 'Favourite'}>
            <Heart className={`w-6 h-6 ${isFav ? 'fill-marigold text-marigold' : ''}`} />
          </Action>
          <Action onClick={() => downloadPhoto(album, photo)} label="Download">
            <Download className="w-6 h-6" />
          </Action>
          <Action onClick={share} label={copied ? 'Copied' : 'Share'}>
            {copied ? <Check className="w-6 h-6 text-marigold" /> : <Share2 className="w-6 h-6" />}
          </Action>
        </div>
      </div>
    </motion.div>
  );
}

function Action({ onClick, label, children }) {
  return (
    <button onClick={onClick} className="album-focus flex flex-col items-center gap-1 min-w-[4.5rem] py-1 active:scale-95 transition-transform">
      {children}
      <span className="text-[0.72rem] text-white/75">{label}</span>
    </button>
  );
}
