import { motion, useScroll, useSpring } from 'framer-motion';
import { ScanFace, Heart, Share2, Download, X } from 'lucide-react';
import StudioLogo from '../ui/StudioLogo';
import { STUDIO } from '../../config/studio';

// Sticky header: logo + couple, then the chapter tabs.
export default function AlbumBar({
  album, tabs, active, onSelect, faceMatch, onClearFace, onFindMe, favCount, onShare, onDownload,
}) {
  const { scrollYProgress } = useScroll();
  const progress = useSpring(scrollYProgress, { stiffness: 220, damping: 40, restDelta: 0.001 });
  return (
    <div className="sticky top-0 z-40 bg-porcelain/90 backdrop-blur-xl border-b border-kumkum/10">
      <div className="mx-auto max-w-6xl px-4 h-14 flex items-center gap-3">
        <StudioLogo className="h-8 w-auto max-w-[6.5rem] object-contain" />
        <span className="w-px h-6 bg-kumkum/15" aria-hidden />
        <p className="font-bodoni text-[1.05rem] truncate flex-1">{album.name}</p>

        <div className="hidden md:flex items-center gap-1">
          <BarButton onClick={onFindMe} icon={ScanFace} label="Find my photos" strong />
          <BarButton onClick={() => onSelect('__fav')} icon={Heart} label={favCount ? `Favourites (${favCount})` : 'Favourites'} />
          <BarButton onClick={onDownload} icon={Download} label="Download" />
          <BarButton onClick={onShare} icon={Share2} label="Share" />
        </div>
      </div>

      {faceMatch ? (
        <div className="mx-auto max-w-6xl px-4 pb-3 flex items-center gap-3">
          <img src={faceMatch.selfie} alt="Your selfie" className="w-9 h-9 rounded-full object-cover ring-2 ring-marigold" />
          <p className="text-sm flex-1">
            {faceMatch.count > 0
              ? <>You appear in <strong className="font-semibold">{faceMatch.count}</strong> photo{faceMatch.count === 1 ? '' : 's'}</>
              : 'No photos of you found yet'}
          </p>
          <button
            onClick={onClearFace}
            className="album-focus h-9 px-3.5 rounded-full bg-kumkum text-porcelain text-sm inline-flex items-center gap-1.5"
          >
            <X className="w-4 h-4" /> Show all
          </button>
        </div>
      ) : (
        <nav className="mx-auto max-w-6xl flex gap-1 overflow-x-auto no-scrollbar px-2.5" aria-label="Chapters">
          {tabs.map((t) => {
            const isActive = active === t.key;
            return (
              <button
                key={t.key}
                onClick={() => onSelect(t.key)}
                className={`album-focus relative shrink-0 px-3 pt-1 pb-3 text-[0.92rem] transition-colors ${
                  isActive ? 'text-kumkum font-medium' : 'text-album/55'
                }`}
              >
                {t.label}
                {t.count != null && <span className="ml-1 text-[0.75rem] text-album/40">{t.count}</span>}
                {isActive && (
                  <motion.span
                    layoutId="album-tab"
                    className="absolute left-3 right-3 bottom-0 h-[3px] rounded-full bg-marigold"
                    transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                  />
                )}
              </button>
            );
          })}
        </nav>
      )}
      <motion.div
        aria-hidden
        style={{ scaleX: progress }}
        className="absolute left-0 right-0 -bottom-px h-[2px] origin-left bg-marigold"
      />
    </div>
  );
}

function BarButton({ onClick, icon: Icon, label, strong }) {
  return (
    <button
      onClick={onClick}
      className={`album-focus h-9 px-3.5 rounded-full text-sm inline-flex items-center gap-1.5 transition-colors ${
        strong ? 'bg-kumkum text-porcelain hover:bg-wine' : 'text-album/70 hover:bg-blush'
      }`}
    >
      <Icon className="w-4 h-4" />
      {label}
    </button>
  );
}
