import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, Heart, ImageOff } from 'lucide-react';

import AlbumCover, { StudioMedallion } from '../components/album/AlbumCover';
import AlbumBar from '../components/album/AlbumBar';
import ChapterCards from '../components/album/ChapterCards';
import DownloadSheet from '../components/album/DownloadSheet';
import PhotoGrid from '../components/album/PhotoGrid';
import Lightbox from '../components/album/Lightbox';
import FaceSearchSheet from '../components/album/FaceSearchSheet';
import BottomDock from '../components/album/BottomDock';
import StudioFooter from '../components/album/StudioFooter';
import { galleryAPI, photosAPI } from '../lib/api';
import { getGallerySession, saveGallerySession, clearGallerySession } from '../lib/gallerySession';
import { loadFavorites, saveFavorites } from '../lib/favorites';
import { buildChapters, findSection, topOf } from '../lib/album';
import { albumDownloadUrl, downloadPhoto, startDownload } from '../lib/download';
import { STUDIO, applyStudio } from '../config/studio';
import { useReveal } from '../lib/reveal';

// Each album is themed with its own studio's branding, sent with the album.
function brandFor(data) {
  if (data?.studio) applyStudio(data.studio);
  return data;
}

// Rendered by main.jsx for /<studio>/<slug> and /e/<slug> (client share link)
// and /gallery (code + password).
export default function AlbumPage({ slug }) {
  const [album, setAlbum] = useState(() => (slug ? null : brandFor(getGallerySession())));
  const [status, setStatus] = useState(slug ? 'opening' : getGallerySession() ? 'ready' : 'locked');
  const [photos, setPhotos] = useState([]);
  const [loadingPhotos, setLoadingPhotos] = useState(false);
  const [photosReady, setPhotosReady] = useState(false);
  const [active, setActive] = useState('__all');
  const [favorites, setFavorites] = useState(new Set());
  const [lightbox, setLightbox] = useState(null); // { list, index }
  const [faceOpen, setFaceOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [faceError, setFaceError] = useState('');
  const [faceMatch, setFaceMatch] = useState(null); // { selfie, ids, count }
  const [toast, setToast] = useState('');
  const [pastCover, setPastCover] = useState(false);
  const [downloadOpen, setDownloadOpen] = useState(false);
  const startRef = useRef(null);

  // The dock stays out of the way until the reader leaves the cover
  useEffect(() => {
    const onScroll = () => setPastCover(window.scrollY > window.innerHeight * 0.6);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [status]);

  // Open from share link
  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    galleryAPI
      .openLink(slug)
      .then((res) => {
        if (cancelled) return;
        const data = brandFor(res.data.data);
        // Old /e/<slug> links move to the studio's own address
        if (data.studio?.slug && window.location.pathname.startsWith('/e/')) {
          window.history.replaceState(null, '', `/${data.studio.slug}/${data.share_slug}`);
        }
        saveGallerySession(data);
        setAlbum(data);
        setStatus('ready');
      })
      .catch(() => !cancelled && setStatus('invalid'));
    return () => { cancelled = true; };
  }, [slug]);

  // Load photos once we have a session
  useEffect(() => {
    if (status !== 'ready' || !album) return;
    setFavorites(loadFavorites(album.event_id));
    setLoadingPhotos(true);
    photosAPI
      .getByEvent(album.event_id)
      .then((res) => setPhotos(res.data.data.photos || []))
      .catch((err) => {
        if ([401, 403].includes(err.response?.status)) {
          clearGallerySession();
          setStatus(slug ? 'invalid' : 'locked');
        }
      })
      .finally(() => { setLoadingPhotos(false); setPhotosReady(true); });
  }, [status, album?.event_id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (album?.name) document.title = `${album.name} | ${STUDIO.name}`;
  }, [album?.name]);

  const chapters = useMemo(() => buildChapters(photos, album?.categories || []), [photos, album?.categories]);
  const albumOrder = useMemo(() => chapters.flatMap((c) => c.photos), [chapters]);
  const byId = useMemo(() => new Map(photos.map((p) => [p.photo_id, p])), [photos]);
  const favPhotos = useMemo(() => photos.filter((p) => favorites.has(p.photo_id)), [photos, favorites]);
  const section = findSection(chapters, active);
  // What 'Download this chapter' means right now: a sub-chapter or a whole chapter
  const currentChapter = section?.sub || (chapters.length > 1 ? section?.chapter : null) || null;

  const flash = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2200);
  };

  const scrollToAlbum = () => {
    const el = startRef.current;
    if (el) window.scrollTo({ top: el.offsetTop, behavior: 'smooth' });
  };

  const select = (key) => {
    setFaceMatch(null);
    setActive(key);
    scrollToAlbum();
  };

  const toggleFav = useCallback(
    (id) => {
      setFavorites((prev) => {
        const next = new Set(prev);
        next.has(id) ? next.delete(id) : next.add(id);
        saveFavorites(album.event_id, next);
        return next;
      });
    },
    [album?.event_id]
  );

  const shareAlbum = async () => {
    const url = album?.share_slug ? `${window.location.origin}/e/${album.share_slug}` : window.location.href;
    if (navigator.share) {
      try { await navigator.share({ title: album.name, text: `${album.name} - photos by ${STUDIO.name}`, url }); return; }
      catch { /* cancelled */ }
    }
    try { await navigator.clipboard.writeText(url); flash('Album link copied'); }
    catch { flash(url); }
  };

  const savePhoto = useCallback((photo) => {
    downloadPhoto(album, photo);
    flash('Downloading photo');
  }, [album]); // eslint-disable-line react-hooks/exhaustive-deps

  const runDownload = (kind) => {
    setDownloadOpen(false);
    if (kind === 'favourites') {
      startDownload(albumDownloadUrl(album, { ids: favPhotos.map((p) => p.photo_id) }));
      flash(`Preparing ${favPhotos.length} favourite${favPhotos.length === 1 ? '' : 's'}`);
    } else if (kind === 'chapter' && currentChapter) {
      startDownload(albumDownloadUrl(album, { chapter: currentChapter.name }));
      flash(`Preparing ${currentChapter.name}`);
    } else {
      startDownload(albumDownloadUrl(album));
      flash('Preparing your album download');
    }
  };

  const runFaceSearch = async (file, previewUrl) => {
    setSearching(true);
    setFaceError('');
    const fd = new FormData();
    fd.append('selfie', await shrinkForSearch(file));
    try {
      const res = await photosAPI.searchByFace(fd, album.event_id);
      const ids = (res.data.data.matches || []).map((m) => m.photo_id);
      setFaceMatch({ selfie: previewUrl, ids, count: ids.length });
      setFaceOpen(false);
      scrollToAlbum();
    } catch (err) {
      setFaceError(
        err.response?.data?.message ||
          "We couldn't read a face in that photo. Try a closer selfie in good light."
      );
    } finally {
      setSearching(false);
    }
  };

  // ---------------------------------------------------------------- screens
  if (status === 'opening') return <Splash />;
  if (status === 'invalid') return <InvalidLink />;
  if (status === 'locked') {
    return (
      <UnlockScreen
        onUnlock={(data) => {
          brandFor(data);
          saveGallerySession(data);
          setAlbum(data);
          setStatus('ready');
        }}
      />
    );
  }

  const tabs = [
    { key: '__all', label: 'All', count: photos.length || null },
    ...chapters.map((c) => ({ key: c.name, label: c.name, count: c.photos.length })),
    ...(favorites.size ? [{ key: '__fav', label: 'Favourites', count: favPhotos.length }] : []),
  ];

  const matchPhotos = faceMatch ? faceMatch.ids.map((id) => byId.get(id)).filter(Boolean) : null;
  const open = (list) => (photo) => setLightbox({ list, index: list.findIndex((p) => p.photo_id === photo.photo_id) });
  const gridProps = { favorites, onToggleFav: toggleFav, onDownload: savePhoto };

  let body;
  if (loadingPhotos) {
    body = <GridSkeleton />;
  } else if (matchPhotos) {
    body = matchPhotos.length ? (
      <Frame><PhotoGrid photos={matchPhotos} onOpen={open(matchPhotos)} {...gridProps} /></Frame>
    ) : (
      <Empty title="No photos of you found yet" text="Try a front-facing selfie in good light. If photos are still being processed, check back later." />
    );
  } else if (active === '__fav') {
    body = favPhotos.length ? (
      <>
        <ChapterHeading title="Favourites" count={favPhotos.length} action={{ label: 'Download favourites', onClick: () => runDownload('favourites') }} />
        <Frame><PhotoGrid photos={favPhotos} onOpen={open(favPhotos)} {...gridProps} /></Frame>
      </>
    ) : (
      <Empty icon={Heart} title="No favourites yet" text="Tap the heart on any photo to keep it here. Favourites stay on this device." />
    );
  } else if (active === '__all') {
    body = photos.length ? (
      <div className="space-y-12 md:space-y-16">
        {chapters.map((ch, i) => (
          <section key={ch.name} id={`chapter-${i}`} className="scroll-mt-28">
            {(chapters.length > 1 || i === 0) && (
              <ChapterHeading
                title={ch.name}
                count={ch.photos.length}
                n={chapters.length > 1 ? i + 1 : null}
                action={chapters.length > 1 ? { label: 'Open chapter', onClick: () => select(ch.name) } : null}
              />
            )}
            <Frame><PhotoGrid photos={ch.photos} onOpen={open(ch.photos)} priority={i === 0} {...gridProps} /></Frame>
          </section>
        ))}
      </div>
    ) : (
      <Empty icon={ImageOff} title="Photos are on their way" text={`${STUDIO.name} is still editing. You can come back to this same link.`} />
    );
  } else if (section?.sub) {
    const { chapter: ch, sub } = section;
    body = (
      <>
        <div className="mx-auto max-w-[100rem] px-4 md:px-6 mb-2">
          <button
            onClick={() => select(ch.name)}
            className="album-focus -ml-1 inline-flex items-center gap-1 text-sm text-album/60 hover:text-kumkum"
          >
            <ChevronLeft className="w-4 h-4" /> {ch.name}
          </button>
        </div>
        <ChapterHeading
          title={sub.label}
          count={sub.photos.length}
          large
          action={{ label: 'Download', onClick: () => runDownload('chapter') }}
        />
        <Frame><PhotoGrid photos={sub.photos} onOpen={open(sub.photos)} priority {...gridProps} /></Frame>
      </>
    );
  } else if (section) {
    const ch = section.chapter;
    body = (
      <>
        <ChapterHeading
          title={ch.name}
          count={ch.photos.length}
          n={chapters.indexOf(ch) + 1}
          large
          action={{ label: 'Download chapter', onClick: () => runDownload('chapter') }}
        />
        {ch.subs.length === 0 ? (
          <Frame><PhotoGrid photos={ch.photos} onOpen={open(ch.photos)} priority {...gridProps} /></Frame>
        ) : (
          <>
            <ChapterCards chapters={ch.subs} onOpen={select} title="In this chapter" sectionId="sub-chapters" min={1} />
            <div className="mt-8 space-y-12 md:space-y-16">
              {ch.own.length > 0 && (
                <Frame><PhotoGrid photos={ch.own} onOpen={open(ch.own)} priority {...gridProps} /></Frame>
              )}
              {ch.subs.map((s, i) => (
                <section key={s.name}>
                  <ChapterHeading title={s.label} count={s.photos.length} action={{ label: 'Open', onClick: () => select(s.name) }} />
                  <Frame><PhotoGrid photos={s.photos} onOpen={open(s.photos)} priority={!ch.own.length && i === 0} {...gridProps} /></Frame>
                </section>
              ))}
            </div>
          </>
        )}
      </>
    );
  } else {
    body = null;
  }

  return (
    <div className="album-root min-h-screen">
      <AlbumCover album={album} photos={albumOrder} photosReady={photosReady} onView={scrollToAlbum} onFindMe={() => setFaceOpen(true)} />

      <div ref={startRef} />
      <AlbumBar
        album={album}
        tabs={tabs}
        active={topOf(active)}
        onSelect={select}
        faceMatch={faceMatch}
        onClearFace={() => setFaceMatch(null)}
        onFindMe={() => setFaceOpen(true)}
        favCount={favorites.size}
        onShare={shareAlbum}
        onDownload={() => setDownloadOpen(true)}
      />

      {active === '__all' && !faceMatch && <ChapterCards chapters={chapters} onOpen={select} />}

      <main className={`pb-6 ${active === '__all' && !faceMatch ? 'pt-6' : 'pt-8'}`}>{body}</main>

      <StudioFooter album={album} />

      <BottomDock
        onChapters={() => { setFaceMatch(null); setActive('__all'); setTimeout(() => document.getElementById('chapters')?.scrollIntoView({ behavior: 'smooth' }), 50); }}
        onFindMe={() => setFaceOpen(true)}
        onFavorites={() => { setFaceMatch(null); select('__fav'); }}
        favActive={active === '__fav' && !faceMatch}
        favCount={favorites.size}
        onShare={shareAlbum}
        onDownload={() => setDownloadOpen(true)}
        visible={pastCover}
      />

      <AnimatePresence>
        {faceOpen && (
          <FaceSearchSheet
            onClose={() => { setFaceOpen(false); setFaceError(''); }}
            onSearch={runFaceSearch}
            searching={searching}
            error={faceError}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {lightbox && (
          <Lightbox
            photos={lightbox.list}
            index={lightbox.index}
            onIndex={(i) => setLightbox((l) => ({ ...l, index: i }))}
            onClose={() => setLightbox(null)}
            favorites={favorites}
            onToggleFav={toggleFav}
            album={album}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {downloadOpen && (
          <DownloadSheet
            total={photos.length}
            favCount={favPhotos.length}
            chapter={currentChapter}
            onDownload={runDownload}
            onClose={() => setDownloadOpen(false)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            className="fixed z-[80] bottom-24 md:bottom-8 left-1/2 -translate-x-1/2 px-5 py-3 rounded-full bg-wine text-porcelain text-sm shadow-lg max-w-[90vw] truncate"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ------------------------------------------------------------------ pieces

function Empty({ icon: Icon = ImageOff, title, text }) {
  return (
    <div className="mx-auto max-w-sm px-6 py-16 text-center">
      <Icon className="w-9 h-9 mx-auto text-kumkum/40" strokeWidth={1.5} />
      <h3 className="font-bodoni text-[1.6rem] mt-4">{title}</h3>
      <p className="text-sm text-album/60 mt-2">{text}</p>
    </div>
  );
}

// Phone photos can be 10-30 MB (over the server's 10 MB limit) and slow to
// send. Face matching needs far less: resize to 1600px JPEG on the device,
// keeping the camera's rotation. Falls back to the original if the browser
// can't decode it (e.g. some HEIC files).
async function shrinkForSearch(file, max = 1600) {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
    return blob ? new File([blob], 'selfie.jpg', { type: 'image/jpeg' }) : file;
  } catch {
    return file;
  }
}

function Frame({ children }) {
  return <div className="mx-auto max-w-[100rem] px-1 md:px-6">{children}</div>;
}

function ChapterHeading({ title, count, n, action, large }) {
  const ref = useReveal();
  return (
    <div ref={ref} className="reveal mx-auto max-w-[100rem] px-4 md:px-6 mb-4 md:mb-6 flex items-end justify-between gap-4">
      <div className="min-w-0">
        <h2 className={`font-bodoni leading-[1.05] ${large ? 'text-[2.2rem] md:text-[3.2rem]' : 'text-[1.7rem] md:text-[2.3rem]'}`}>
          {n != null && <span className="text-marigold mr-2">{String(n).padStart(2, '0')}</span>}
          {title}
        </h2>
        <p className="text-sm text-album/50 mt-1.5">{count} photos</p>
      </div>
      {action && (
        <button
          onClick={action.onClick}
          className="album-focus shrink-0 text-sm font-medium text-kumkum underline underline-offset-4 decoration-marigold decoration-2"
        >
          {action.label}
        </button>
      )}
    </div>
  );
}

function GridSkeleton() {
  const rows = [[0.67, 1.5], [1.5], [0.67, 0.67], [1.5, 0.67]];
  return (
    <div className="mx-auto max-w-[100rem] px-1 md:px-6 space-y-1 md:space-y-2">
      {rows.map((row, r) => (
        <div key={r} className="flex gap-1 md:gap-2 h-[45vw] max-h-[340px]">
          {row.map((a, i) => (
            <div key={i} className="bg-blush rounded-[3px] md:rounded-md animate-pulse" style={{ flex: a }} />
          ))}
        </div>
      ))}
    </div>
  );
}

function Splash() {
  return (
    <div className="min-h-[100svh] bg-wine flex flex-col items-center justify-center gap-5 font-outfit">
      <motion.div animate={{ scale: [1, 1.04, 1] }} transition={{ duration: 1.6, repeat: Infinity }}>
        <StudioMedallion size="lg" />
      </motion.div>
      <p className="text-porcelain/60 text-sm">Opening your album</p>
    </div>
  );
}

function InvalidLink() {
  return (
    <div className="min-h-[100svh] bg-wine text-porcelain flex flex-col items-center justify-center px-8 text-center font-outfit">
      <StudioMedallion size="md" />
      <h1 className="font-bodoni text-[2rem] mt-8">This album link isn't working</h1>
      <p className="text-porcelain/65 mt-3 max-w-xs">
        It may have been mistyped or replaced. Ask {STUDIO.slug ? STUDIO.name : 'your photographer'} to send the link again, or open the album with your event code.
      </p>
      <a href="/gallery" className="album-focus mt-8 h-12 px-6 rounded-full bg-porcelain text-wine font-medium inline-flex items-center">
        Use an event code
      </a>
    </div>
  );
}

function UnlockScreen({ onUnlock }) {
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    if (!code.trim() || !password.trim()) return;
    setBusy(true);
    setError('');
    try {
      const res = await galleryAPI.access(code.trim(), password);
      onUnlock(res.data.data);
    } catch (err) {
      setError(err.response?.data?.message || 'That event code and password do not match. Check both and try again.');
    } finally {
      setBusy(false);
    }
  };

  const field = 'w-full h-[3.25rem] rounded-2xl bg-white/8 border border-porcelain/20 px-4 text-porcelain placeholder:text-porcelain/40 focus:outline-none focus:border-marigold';

  return (
    <div className="min-h-[100svh] bg-wine text-porcelain flex flex-col items-center justify-center px-6 py-12 font-outfit">
      <StudioMedallion size="lg" />
      <h1 className="font-bodoni text-[2.25rem] mt-8 text-center">Open your album</h1>
      <p className="text-porcelain/65 mt-2 text-center text-sm max-w-xs">
        Enter the event code and password from {STUDIO.slug ? STUDIO.name : 'your photographer'}.
      </p>
      <form onSubmit={submit} className="mt-8 w-full max-w-sm space-y-3">
        <label className="block">
          <span className="sr-only">Event code</span>
          <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Event code" autoCapitalize="characters" className={`${field} tracking-[0.2em]`} />
        </label>
        <label className="block">
          <span className="sr-only">Password</span>
          <input value={password} onChange={(e) => setPassword(e.target.value)} type="password" placeholder="Password" className={field} />
        </label>
        {error && <p className="text-sm text-marigold">{error}</p>}
        <button disabled={busy || !code || !password} className="album-focus w-full h-[3.25rem] rounded-full bg-porcelain text-wine font-medium disabled:opacity-50">
          {busy ? 'Opening...' : 'Open album'}
        </button>
      </form>
    </div>
  );
}
