import { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion';
import { ScanFace, ChevronDown } from 'lucide-react';
import { STUDIO } from '../../config/studio';
import { sized, fallbackTo } from '../../lib/media';
import { formatAlbumDate } from '../../lib/album';

// "Arun & Pavithra's Wedding" -> { names: ['Arun', 'Pavithra'], occasion: 'Wedding' }
// "Sharanya + Bharath" -> { names: ['Sharanya', 'Bharath'], occasion: '' }
function parseTitle(name = '') {
  let title = name.trim();
  let occasion = '';
  const m = title.match(/['’]s\s+(.+)$/);
  if (m) {
    occasion = m[1].trim();
    title = title.slice(0, m.index).trim();
  }
  const parts = title.split(/\s+(?:&|\+|and|weds)\s+/i).map((s) => s.trim()).filter(Boolean);
  return parts.length === 2 ? { names: parts, occasion } : { names: null, occasion: '' };
}

// Same orientation as the screen (landscape on a laptop, portrait on a phone)?
function sameOrientation(aspect, screen) {
  if (!aspect) return false;
  return screen > 1 ? aspect >= 1 : aspect < 1;
}

// How much of the photo a full-screen crop loses: 0 = perfect fit.
const cropCost = (aspect, screen) => Math.abs(Math.log(aspect / screen));

// Measure a photo's shape, giving up after `timeout` ms
function probeAspect(src, timeout = 3000) {
  return new Promise((resolve) => {
    const img = new Image();
    const timer = setTimeout(() => resolve(null), timeout);
    img.onload = () => { clearTimeout(timer); resolve(img.naturalWidth / img.naturalHeight); };
    img.onerror = () => { clearTimeout(timer); resolve(null); };
    img.src = sized(src, 640);
  });
}

const knownAspect = (p) => {
  const s = p?.photo_metadata?.stored_size;
  return s?.width && s?.height ? s.width / s.height : null;
};

// A studio cover can carry a focus point: '...photo.jpg#focus=58,40' means
// "use this photo on every screen, centred 58% across and 40% down". Phones
// crop a wide photo to a narrow strip, so the focus keeps the couple in view.
function parseCover(url) {
  if (!url) return { url: null, focus: null };
  const m = url.match(/#focus=(\d{1,3}),(\d{1,3})$/);
  return m ? { url: url.slice(0, m.index), focus: `${m[1]}% ${m[2]}%` } : { url, focus: null };
}

const MAX_PROBES = 6; // measured in parallel, only when no photo size is known

// The cover always fills the screen edge to edge. It uses the studio's chosen
// cover when that photo has the screen's orientation; otherwise the photo
// whose shape is closest to the screen, so as little as possible is cropped.
function useCoverChoice(rawCover, photos, ready) {
  const { url: coverUrl, focus } = parseCover(rawCover);
  const [screen, setScreen] = useState(() => (typeof window === 'undefined' ? 1 : window.innerWidth / window.innerHeight));
  const [src, setSrc] = useState(null);

  useEffect(() => {
    const onResize = () => setScreen(window.innerWidth / window.innerHeight);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const bucket = Math.round(screen * 5); // re-pick on rotation, not on every pixel

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    (async () => {
      const seen = new Set();
      const candidates = [];
      const add = (url, aspect) => {
        if (url && !seen.has(url)) { seen.add(url); candidates.push({ src: url, aspect }); }
      };
      add(coverUrl, knownAspect(photos.find((p) => p.file_path === coverUrl)));
      photos.forEach((p) => add(p.file_path, knownAspect(p)));
      if (!candidates.length) return;

      // 1. The studio's cover: always, if it has a focus point; otherwise if it suits this screen
      const cover = coverUrl ? candidates[0] : null;
      if (cover && focus) { setSrc(cover.src); return; }
      if (cover) {
        const aspect = cover.aspect || (await probeAspect(cover.src, 2500));
        if (cancelled) return;
        if (aspect && sameOrientation(aspect, screen)) { setSrc(cover.src); return; }
      }

      // 2. The best-fitting photo whose size is already known - instant
      const pick = (list) => {
        let best = null;
        for (const c of list) {
          if (!c.aspect) continue;
          const cost = cropCost(c.aspect, screen);
          if (!best || cost < best.cost - 0.02) best = { src: c.src, cost };
        }
        return best;
      };
      let best = pick(candidates);

      // 3. Only if nothing suitable is known: measure a few photos at once, briefly
      if (!best || best.cost > 0.35) {
        const unknown = candidates.filter((c) => !c.aspect).slice(0, MAX_PROBES);
        const measured = await Promise.all(unknown.map(async (c) => ({ ...c, aspect: await probeAspect(c.src, 3000) })));
        if (cancelled) return;
        const better = pick(measured);
        if (better && (!best || better.cost < best.cost)) best = better;
      }
      setSrc((best || candidates.find((c) => c.src !== coverUrl) || candidates[0]).src);
    })();
    return () => { cancelled = true; };
  }, [coverUrl, focus, photos, ready, bucket]); // eslint-disable-line react-hooks/exhaustive-deps

  return { src, position: focus && src === coverUrl ? focus : '50% 30%' };
}

export function StudioMedallion({ size = 'lg', className = '' }) {
  const dims = size === 'lg' ? 'w-[7.5rem] h-[7.5rem] p-4' : size === 'md' ? 'w-24 h-24 p-3' : 'w-10 h-10 p-1.5';
  return (
    <div
      className={`${dims} rounded-full bg-white flex items-center justify-center shadow-[0_10px_40px_-10px_rgba(0,0,0,0.55)] ring-1 ring-marigold/40 ${className}`}
    >
      <img src={STUDIO.logo} alt={STUDIO.name} className="max-w-full max-h-full object-contain" />
    </div>
  );
}

export default function AlbumCover({ album, photos = [], photosReady = false, onView, onFindMe }) {
  const reduce = useReducedMotion();
  const hero = useRef(null);
  const [loaded, setLoaded] = useState(false);
  const { names, occasion } = parseTitle(album.name);
  const { src, position } = useCoverChoice(album.cover_photo, photos, photosReady);

  // Parallax while scrolling past the cover: the photo moves slower than the
  // page and the title eases away.
  const { scrollYProgress } = useScroll({ target: hero, offset: ['start start', 'end start'] });
  const photoY = useTransform(scrollYProgress, [0, 1], reduce ? [0, 0] : [0, 160]);
  const textY = useTransform(scrollYProgress, [0, 1], reduce ? [0, 0] : [0, -60]);
  const fade = useTransform(scrollYProgress, [0, 0.6], reduce ? [1, 1] : [1, 0]);

  const ease = [0.16, 1, 0.3, 1];
  const rise = (delay) =>
    reduce ? {} : { initial: { opacity: 0, y: 22 }, animate: { opacity: 1, y: 0 }, transition: { delay, duration: 1, ease } };

  const date = formatAlbumDate(album.event_date);
  const meta = [occasion, date, album.venue].filter(Boolean);

  return (
    <header ref={hero} className="relative h-[100svh] min-h-[34rem] overflow-hidden bg-wine text-white">
      <motion.div style={{ y: photoY }} className="absolute inset-0">
        {src && (
          <img
            key={src}
            src={sized(src, 2048)}
            onError={fallbackTo(src)}
            alt=""
            fetchpriority="high"
            onLoad={() => setLoaded(true)}
            style={{ objectPosition: position }}
            className={`cover-drift absolute inset-0 w-full h-full object-cover transition-opacity duration-1000 ${loaded ? 'opacity-100' : 'opacity-0'}`}
          />
        )}
      </motion.div>

      {/* Only enough shade for the logo and title to read - the photo stays the hero */}
      <div aria-hidden className="absolute inset-x-0 top-0 h-36 bg-gradient-to-b from-black/30 to-transparent" />
      <div aria-hidden className="absolute inset-x-0 bottom-0 h-[55%] bg-gradient-to-t from-black/65 via-black/20 to-transparent" />

      <motion.div {...rise(0.2)} className="absolute top-5 md:top-7 inset-x-0 flex justify-center">
        <StudioMedallion size="sm" className="!w-14 !h-14 md:!w-16 md:!h-16 !p-2" />
      </motion.div>

      <motion.div
        style={{ y: textY, opacity: fade }}
        className="absolute inset-x-0 bottom-0 pb-10 md:pb-16"
      >
        <div className="mx-auto max-w-6xl px-6 md:px-10 flex flex-col items-center text-center md:items-start md:text-left">
          {meta.length > 0 && (
            <motion.p {...rise(0.7)} className="cover-text text-[0.82rem] md:text-[0.95rem] text-white/85 flex flex-wrap justify-center md:justify-start gap-x-2 md:gap-x-3 gap-y-1">
              {meta.map((m, i) => (
                <span key={m} className="inline-flex items-center gap-2 md:gap-3">
                  {i > 0 && <span aria-hidden className="w-3.5 md:w-6 h-px bg-marigold" />}
                  {m}
                </span>
              ))}
            </motion.p>
          )}

          <motion.h1 {...rise(0.45)} className="cover-text mt-3 font-bodoni font-normal leading-[0.92] text-[clamp(3rem,14vw,7rem)]">
            {names ? (
              <>
                {names[0]}
                <span className="font-bodoni italic text-marigold text-[0.6em] mx-[0.18em] align-[0.12em]">&amp;</span>
                <br className="md:hidden" />
                {names[1]}
              </>
            ) : (
              album.name
            )}
          </motion.h1>

          <motion.div {...rise(0.9)} className="mt-8 w-full max-w-sm flex gap-3">
            <button
              onClick={onView}
              className="album-focus flex-1 h-12 rounded-full bg-white text-wine font-medium text-[0.95rem] active:scale-[0.98] transition-transform"
            >
              Open album
            </button>
            <button
              onClick={onFindMe}
              className="album-focus flex-1 h-12 rounded-full bg-white/15 backdrop-blur-md border border-white/40 text-white font-medium text-[0.95rem] inline-flex items-center justify-center gap-2 active:scale-[0.98] transition-transform"
            >
              <ScanFace className="w-[18px] h-[18px]" />
              Find my photos
            </button>
          </motion.div>

          {album.photo_count > 0 && (
            <motion.p {...rise(1)} className="cover-text mt-4 text-sm text-white/70">
              {album.photo_count.toLocaleString('en-IN')} photographs by {STUDIO.name}
            </motion.p>
          )}
        </div>
      </motion.div>

      <button
        onClick={onView}
        aria-label="Scroll to album"
        className="album-focus hidden md:flex absolute bottom-6 right-8 text-white/70 hover:text-white"
      >
        <ChevronDown className="w-7 h-7 animate-bounce" />
      </button>
    </header>
  );
}
