import { motion, useReducedMotion } from 'framer-motion';
import { ScanFace, ChevronDown } from 'lucide-react';
import { STUDIO } from '../../config/studio';
import { formatAlbumDate } from '../../lib/album';

// "Sharanya + Bharath" / "Sharanya & Bharath" -> ['Sharanya', 'Bharath']
function splitNames(name = '') {
  const parts = name.split(/\s+(?:&|\+|and|weds)\s+/i).map((s) => s.trim()).filter(Boolean);
  return parts.length === 2 ? parts : null;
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

export default function AlbumCover({ album, onView, onFindMe }) {
  const reduce = useReducedMotion();
  const names = splitNames(album.name);
  const ease = [0.16, 1, 0.3, 1];
  const rise = (delay) =>
    reduce
      ? {}
      : { initial: { opacity: 0, y: 18 }, animate: { opacity: 1, y: 0 }, transition: { delay, duration: 0.9, ease } };

  const meta = [formatAlbumDate(album.event_date), album.venue].filter(Boolean).join(', ');

  return (
    <header className="relative min-h-[100svh] bg-wine text-porcelain overflow-hidden">
      {/* Blurred echo of the cover photo, so the whole screen carries its colour */}
      {album.cover_photo && (
        <div
          aria-hidden
          className="absolute inset-0 bg-cover bg-center opacity-25 blur-3xl scale-125"
          style={{ backgroundImage: `url(${album.cover_photo})` }}
        />
      )}
      <div aria-hidden className="absolute inset-0 bg-gradient-to-b from-wine/40 via-wine/70 to-wine" />

      <div className="relative mx-auto max-w-6xl min-h-[100svh] px-6 pt-8 pb-10 flex flex-col md:grid md:grid-cols-2 md:items-center md:gap-16">
        {/* Logo - the studio is the first thing the client sees */}
        <motion.div {...rise(0)} className="flex flex-col items-center md:absolute md:top-8 md:left-1/2 md:-translate-x-1/2">
          <StudioMedallion size="md" />
          <p className="mt-3 text-[0.8rem] text-porcelain/70">{STUDIO.tagline}</p>
        </motion.div>

        {/* The arch */}
        <motion.div
          initial={reduce ? false : { clipPath: 'inset(100% 0 0 0)' }}
          animate={{ clipPath: 'inset(0% 0 0 0)' }}
          transition={{ delay: 0.25, duration: 1.4, ease }}
          className="arch relative mx-auto mt-8 md:mt-24 w-[72vw] max-w-[22rem] aspect-[3/4.2] bg-kumkum ring-1 ring-marigold/50 ring-offset-[6px] ring-offset-wine"
        >
          {album.cover_photo ? (
            <img
              src={album.cover_photo}
              alt=""
              className="cover-drift absolute inset-0 w-full h-full object-cover"
            />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center">
              <StudioMedallion size="sm" />
            </div>
          )}
        </motion.div>

        {/* Names + actions */}
        <div className="mt-9 md:mt-24 text-center md:text-left flex flex-col items-center md:items-start">
          <motion.h1 {...rise(0.9)} className="font-bodoni font-normal leading-[0.95] text-[clamp(2.75rem,13vw,5.5rem)]">
            {names ? (
              <>
                <span className="block">{names[0]}</span>
                <span className="block font-bodoni italic text-marigold text-[0.55em] my-1 md:my-2">&amp;</span>
                <span className="block">{names[1]}</span>
              </>
            ) : (
              album.name
            )}
          </motion.h1>

          {meta && (
            <motion.p {...rise(1.05)} className="mt-5 text-porcelain/75 text-[0.95rem]">
              {meta}
            </motion.p>
          )}

          <motion.div {...rise(1.2)} className="mt-8 w-full max-w-sm flex flex-col sm:flex-row gap-3">
            <button
              onClick={onView}
              className="album-focus flex-1 h-12 rounded-full bg-porcelain text-wine font-medium text-[0.95rem] active:scale-[0.98] transition-transform"
            >
              Open album
            </button>
            <button
              onClick={onFindMe}
              className="album-focus flex-1 h-12 rounded-full border border-marigold/70 text-marigold font-medium text-[0.95rem] inline-flex items-center justify-center gap-2 active:scale-[0.98] transition-transform"
            >
              <ScanFace className="w-[18px] h-[18px]" />
              Find my photos
            </button>
          </motion.div>

          {album.photo_count > 0 && (
            <motion.p {...rise(1.3)} className="mt-4 text-sm text-porcelain/50">
              {album.photo_count.toLocaleString('en-IN')} photographs
            </motion.p>
          )}
        </div>

        <button
          onClick={onView}
          aria-label="Scroll to album"
          className="album-focus hidden md:flex absolute bottom-6 left-1/2 -translate-x-1/2 text-porcelain/50 hover:text-porcelain"
        >
          <ChevronDown className="w-6 h-6 animate-bounce" />
        </button>
      </div>
    </header>
  );
}
