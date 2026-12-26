import { useCallback, useEffect, useMemo, useState } from 'react';
import { BookImage, MapPin, RefreshCw } from 'lucide-react';
import ShareCard from './ShareCard';
import ChapterManager from './ChapterManager';
import PhotoManager from './PhotoManager';
import CoverEditor from './CoverEditor';
import FaceScanCard from './FaceScanCard';
import PhotoCounter from './PhotoCounter';
import { eventsAPI, adminPhotosAPI, errorText } from '../../lib/api';
import { STUDIO } from '../../config/studio';

// Studio-side control of the client album at /e/<share_slug>:
// share link + QR, chapter order, cover, and photo housekeeping.
export default function ClientAlbumView({ activeEvent, onEventUpdated, onShowToast }) {
  const eventId = activeEvent?.id || activeEvent?.event_id;
  const [event, setEvent] = useState(null);
  const [photos, setPhotos] = useState([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [venue, setVenue] = useState('');
  const [quota, setQuota] = useState(null);

  const load = useCallback(async () => {
    if (!eventId) return;
    setLoading(true);
    setError('');
    try {
      const [ev, ph] = await Promise.all([eventsAPI.getById(eventId), eventsAPI.photos(eventId)]);
      setEvent(ev.data.data);
      setVenue(ev.data.data.venue || '');
      setPhotos(ph.data.data.photos || []);
      setQuota((await eventsAPI.quota(eventId)).data.data);
    } catch (err) {
      setError(
        err.response?.status === 404
          ? 'This event only exists in this browser, not on the server. Create it again from the Events tab.'
          : 'Could not load this event from the server. Check the backend is running, then refresh.'
      );
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => { load(); }, [load]);

  const run = async (fn, done) => {
    setBusy(true);
    setError('');
    try {
      await fn();
      if (done) onShowToast?.(done);
    } catch (err) {
      setError(err.response?.data?.message || errorText(err, 'That change did not save. Check the backend is running and try again.'));
    } finally {
      setBusy(false);
    }
  };

  const update = (data, done) =>
    run(async () => {
      const res = await eventsAPI.update(eventId, data);
      setEvent(res.data.data);
      onEventUpdated?.(res.data.data);
      if (data.categories) setQuota((await eventsAPI.quota(eventId)).data.data);
    }, done);

  const reloadAll = async () => {
    const [ev, ph, q] = await Promise.all([eventsAPI.getById(eventId), eventsAPI.photos(eventId), eventsAPI.quota(eventId)]);
    setQuota(q.data.data);
    setEvent(ev.data.data);
    setPhotos(ph.data.data.photos || []);
    onEventUpdated?.(ev.data.data);
  };

  const counts = useMemo(() => {
    const m = {};
    photos.forEach((p) => { if (p.category) m[p.category] = (m[p.category] || 0) + 1; });
    return m;
  }, [photos]);

  if (!activeEvent) {
    return (
      <div className="soft-card rounded-3xl p-8 text-center text-sm text-[#7d7874]">
        Select or create an event from the Events tab first.
      </div>
    );
  }

  const chapters = event?.categories || [];

  return (
    <>
      <header className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="tiny-label">Client delivery</p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-ink sm:text-3xl">Client album</h1>
          <p className="mt-1 text-sm text-[#7d7874] max-w-xl">
            One link for <b className="text-kumkum">{activeEvent.name}</b>. Clients browse every chapter on their phone
            and tap Find me to see the photos they're in.
          </p>
        </div>
        <button onClick={load} disabled={loading} className="secondary-button !py-2 text-xs">
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> Refresh
        </button>
      </header>

      {error && <p className="mb-5 rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}

      {event && (
        <div className="space-y-5">
          {event.share_slug ? (
            <ShareCard event={event} />
          ) : (
            <p className="soft-card rounded-3xl p-5 text-sm text-[#7d7874]">
              This event has no client link yet. Run <code>alembic upgrade head</code> on the backend to create one.
            </p>
          )}

          <PhotoCounter key={eventId} eventId={eventId} quota={quota} onChange={setQuota} onShowToast={onShowToast} disabled={busy} />

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-start [&>*]:min-w-0">
            <ChapterManager
              chapters={chapters}
              counts={counts}
              photos={photos}
              busy={busy}
              onSetChapterCover={(photo) =>
                run(async () => {
                  await adminPhotosAPI.setChapterCover(photo.photo_id);
                  await reloadAll();
                }, `${photo.category} cover updated`)
              }
              onReorder={(next) => update({ categories: next })}
              onAdd={(name) => update({ categories: [...chapters, name] }, `Added chapter ${name}`)}
              onRename={(from, to) =>
                run(async () => {
                  await eventsAPI.renameCategory(eventId, from, to);
                  await reloadAll();
                }, `Renamed ${from} to ${to}`)
              }
              onRemove={(name) => {
                const n = counts[name] || 0;
                if (n && !window.confirm(`Remove "${name}"? Its ${n} photos stay in the album without a chapter.`)) return;
                run(async () => {
                  await eventsAPI.renameCategory(eventId, name, null);
                  await reloadAll();
                }, `Removed chapter ${name}`);
              }}
            />

            <section className="soft-card rounded-3xl p-5 md:p-6">
              <h3 className="display-font text-[1.5rem]">Album cover</h3>
              <CoverEditor
                coverUrl={event.cover_url}
                photos={photos}
                chapters={chapters}
                busy={busy}
                onSave={(url) => update({ cover_url: url }, 'Album cover saved')}
              />

              <form
                className="mt-5 flex gap-2"
                onSubmit={(e) => { e.preventDefault(); update({ venue }, 'Venue saved'); }}
              >
                <label className="relative flex-1">
                  <span className="sr-only">Venue or city</span>
                  <MapPin size={15} className="absolute left-3 top-3.5 text-[#918d89]" />
                  <input
                    value={venue}
                    onChange={(e) => setVenue(e.target.value)}
                    placeholder="Venue or city shown on the cover"
                    className="form-input !pl-9"
                  />
                </label>
                <button disabled={busy || venue === (event.venue || '')} className="primary-button !py-2.5 disabled:opacity-40">
                  Save
                </button>
              </form>

              {event.share_slug && (
                <a
                  href={`/${STUDIO.slug}/${event.share_slug}`}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-kumkum hover:underline"
                >
                  <BookImage size={15} /> Open the album as your client sees it
                </a>
              )}
            </section>
          </div>

          <FaceScanCard eventId={eventId} shareSlug={event.share_slug} onShowToast={onShowToast} />

          <PhotoManager
            photos={photos}
            chapters={chapters}
            coverUrl={event.cover_url}
            busy={busy}
            onMove={(ids, cat) =>
              run(async () => {
                await adminPhotosAPI.moveToChapter(ids, cat);
                await reloadAll();
              }, `Moved ${ids.length} photo${ids.length > 1 ? 's' : ''}`)
            }
            onDelete={(ids) =>
              run(async () => {
                await adminPhotosAPI.remove(ids);
                await reloadAll();
              }, `Deleted ${ids.length} photo${ids.length > 1 ? 's' : ''}`)
            }
            onSetCover={(url) => update({ cover_url: url }, 'Album cover updated')}
            onSetChapterCover={(photo) =>
              run(async () => {
                await adminPhotosAPI.setChapterCover(photo.photo_id);
                await reloadAll();
              }, `${photo.category} cover updated`)
            }
          />
        </div>
      )}
    </>
  );
}
