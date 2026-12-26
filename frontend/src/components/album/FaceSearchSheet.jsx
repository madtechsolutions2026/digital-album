import { useRef, useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Camera, ImagePlus, X, Sun, Glasses, User } from 'lucide-react';

// Bottom sheet on phones, centred dialog on desktop.
export default function FaceSearchSheet({ onClose, onSearch, searching, error }) {
  const cameraRef = useRef(null);
  const libraryRef = useRef(null);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);

  useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview]);

  const pick = (e) => {
    const f = e.target.files?.[0];
    if (!f || !f.type.startsWith('image/')) return;
    setFile(f);
    setPreview(URL.createObjectURL(f));
  };

  return (
    <motion.div
      className="fixed inset-0 z-[65] flex items-end md:items-center justify-center bg-wine/60 backdrop-blur-sm"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={() => !searching && onClose()}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="face-title"
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={{ type: 'spring', stiffness: 380, damping: 38 }}
        onClick={(e) => e.stopPropagation()}
        className="relative w-full md:max-w-md bg-porcelain text-album rounded-t-[2rem] md:rounded-[2rem] px-6 pt-3 pb-safe md:pb-7"
      >
        <div className="mx-auto w-10 h-1.5 rounded-full bg-album/15 md:hidden" />
        {!searching && (
          <button onClick={onClose} aria-label="Close" className="album-focus absolute top-4 right-4 w-10 h-10 rounded-full hover:bg-blush flex items-center justify-center">
            <X className="w-5 h-5" />
          </button>
        )}

        <h2 id="face-title" className="font-bodoni text-[1.75rem] leading-tight mt-5 text-center">
          {searching ? 'Looking for you' : 'Find every photo of you'}
        </h2>
        <p className="text-sm text-album/60 text-center mt-2 max-w-[18rem] mx-auto">
          {searching
            ? 'Checking every photo in the album. This takes a few seconds.'
            : 'Take one selfie. We match your face across the whole album. Your selfie is not saved.'}
        </p>

        {/* Face oval */}
        <div className="relative mx-auto mt-6 w-44 h-56 rounded-[50%] overflow-hidden bg-blush ring-2 ring-marigold ring-offset-4 ring-offset-porcelain">
          {preview ? (
            <img src={preview} alt="Your selfie" className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <User className="w-20 h-20 text-kumkum/25" strokeWidth={1} />
            </div>
          )}
          {searching && (
            <div className="scan-line absolute inset-x-0 h-10 bg-gradient-to-b from-transparent via-marigold/60 to-transparent" />
          )}
        </div>

        {error && !searching && (
          <p className="mt-5 text-sm text-center text-kumkum bg-blush rounded-xl px-4 py-3">{error}</p>
        )}

        {!searching && !preview && (
          <ul className="mt-6 grid grid-cols-3 gap-2 text-center text-[0.75rem] text-album/65">
            <li className="flex flex-col items-center gap-1.5"><User className="w-5 h-5 text-kumkum" />Face the camera</li>
            <li className="flex flex-col items-center gap-1.5"><Sun className="w-5 h-5 text-kumkum" />Good light</li>
            <li className="flex flex-col items-center gap-1.5"><Glasses className="w-5 h-5 text-kumkum" />No sunglasses</li>
          </ul>
        )}

        {!searching && (
          <div className="mt-6 space-y-3">
            {preview ? (
              <>
                <button
                  onClick={() => onSearch(file, preview)}
                  className="album-focus w-full h-[3.25rem] rounded-full bg-kumkum text-porcelain font-medium active:scale-[0.98] transition-transform"
                >
                  Find my photos
                </button>
                <button
                  onClick={() => { setFile(null); setPreview(null); }}
                  className="album-focus w-full h-11 rounded-full text-kumkum font-medium"
                >
                  Use a different photo
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() => cameraRef.current?.click()}
                  className="album-focus w-full h-[3.25rem] rounded-full bg-kumkum text-porcelain font-medium inline-flex items-center justify-center gap-2 active:scale-[0.98] transition-transform"
                >
                  <Camera className="w-5 h-5" /> Take a selfie
                </button>
                <button
                  onClick={() => libraryRef.current?.click()}
                  className="album-focus w-full h-[3.25rem] rounded-full border border-kumkum/25 text-kumkum font-medium inline-flex items-center justify-center gap-2"
                >
                  <ImagePlus className="w-5 h-5" /> Choose from gallery
                </button>
              </>
            )}
          </div>
        )}

        {!searching && (
          <p className="mt-4 text-center text-xs text-album/60">
            By choosing a photo, you agree that we match your face in this album. If you are under 18, ask a parent first.{' '}
            <a href="/face-data" target="_blank" rel="noreferrer" className="underline underline-offset-2">Face data policy</a>
          </p>
        )}

        <input ref={cameraRef} type="file" accept="image/*" capture="user" className="hidden" onChange={pick} />
        <input ref={libraryRef} type="file" accept="image/*" className="hidden" onChange={pick} />
        <div className="h-3" />
      </motion.div>
    </motion.div>
  );
}
