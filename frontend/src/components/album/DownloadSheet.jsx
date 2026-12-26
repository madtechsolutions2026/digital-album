import { motion } from 'framer-motion';
import { X, Images, Heart, FolderDown } from 'lucide-react';

// Bottom sheet on phones, centred card on desktop.
export default function DownloadSheet({ total, favCount, chapter, onDownload, onClose }) {
  const options = [
    {
      key: 'all',
      icon: Images,
      title: 'All photos',
      text: `${total.toLocaleString('en-IN')} photos, one folder per chapter`,
      disabled: !total,
    },
    {
      key: 'favourites',
      icon: Heart,
      title: 'Favourites only',
      text: favCount ? `${favCount} photo${favCount === 1 ? '' : 's'} you hearted` : 'Tap the heart on photos to add them here',
      disabled: !favCount,
    },
    chapter && {
      key: 'chapter',
      icon: FolderDown,
      title: chapter.name,
      text: `${chapter.photos.length} photos in this chapter`,
    },
  ].filter(Boolean);

  return (
    <motion.div className="fixed inset-0 z-[75] flex items-end md:items-center justify-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <button aria-label="Close" onClick={onClose} className="absolute inset-0 bg-black/45 backdrop-blur-[2px]" />
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label="Download photos"
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 40, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 380, damping: 36 }}
        className="relative w-full md:max-w-md bg-porcelain text-album rounded-t-[1.75rem] md:rounded-3xl px-5 pt-3 pb-safe md:pb-6 shadow-2xl"
      >
        <div className="mx-auto w-10 h-1 rounded-full bg-album/15 md:hidden" />
        <div className="flex items-center justify-between mt-3">
          <h2 className="font-bodoni text-[1.7rem] leading-none">Download</h2>
          <button onClick={onClose} aria-label="Close" className="album-focus w-10 h-10 -mr-2 rounded-full flex items-center justify-center hover:bg-blush">
            <X className="w-5 h-5" />
          </button>
        </div>
        <p className="text-sm text-album/60 mt-1.5">Photos up to 1920 pixels, saved as one ZIP file.</p>

        <div className="mt-5 space-y-2.5">
          {options.map(({ key, icon: Icon, title, text, disabled }) => (
            <button
              key={key}
              disabled={disabled}
              onClick={() => onDownload(key)}
              className="album-focus w-full flex items-center gap-4 p-3.5 rounded-2xl bg-white ring-1 ring-kumkum/10 text-left transition-colors hover:ring-marigold/60 active:scale-[0.99] disabled:opacity-45 disabled:pointer-events-none"
            >
              <span className="w-11 h-11 shrink-0 rounded-xl bg-blush text-kumkum flex items-center justify-center">
                <Icon className="w-5 h-5" />
              </span>
              <span className="min-w-0">
                <span className="block font-medium truncate">{title}</span>
                <span className="block text-[0.8rem] text-album/55">{text}</span>
              </span>
            </button>
          ))}
        </div>
        <p className="text-[0.75rem] text-album/45 mt-4 mb-2">
          Large albums take a few minutes. The download continues in your browser, so you can keep looking through the album.
        </p>
      </motion.div>
    </motion.div>
  );
}
