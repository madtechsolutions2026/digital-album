import { useCallback, useEffect, useState } from 'react';
import { ScanFace } from 'lucide-react';
import { eventsAPI } from '../../lib/api';
import { STUDIO } from '../../config/studio';

const n = (v) => (v || 0).toLocaleString('en-IN');

// Shows how far Find me (face search) indexing has got for this album, with
// live progress while a scan runs and a button to scan photos still waiting.
export default function FaceScanCard({ eventId, shareSlug, onShowToast }) {
  const [info, setInfo] = useState(null);
  const [error, setError] = useState('');
  const [starting, setStarting] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await eventsAPI.faceStatus(eventId);
      setInfo(res.data.data);
      setError('');
    } catch (err) {
      setError(err.response?.data?.detail === 'Not Found'
        ?'Face status needs the latest server update. Push and redeploy, then refresh.'
        : 'Could not load the face scan status.');
    }
  }, [eventId]);

  useEffect(() => { load(); }, [load]);

  const running = !!info?.scan;
  useEffect(() => {
    if (!running) return undefined;
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [running, load]);

  const startScan = async () => {
    setStarting(true);
    try {
      await eventsAPI.processFaces(eventId);
      onShowToast?.('Face scan started. You can leave this page; it runs on the server.');
      await load();
    } catch {
      setError('The face scan did not start. Try again in a minute.');
    } finally {
      setStarting(false);
    }
  };

  const p = info?.scan?.progress;
  const percent = p?.percent_complete ?? (running ? 1 : 0);

  return (
    <section className="soft-card rounded-3xl p-5 md:p-6">
      <div className="flex items-center gap-2">
        <ScanFace size={20} className="text-kumkum" />
        <h3 className="display-font mr-auto text-[1.5rem]">Find me faces</h3>
      </div>

      {error && <p className="mt-3 text-sm text-rose-700">{error}</p>}

      {info && (
        <>
          <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-[#f6f3f0] p-3">
              <dt className="text-[11px] text-[#8d8985]">Faces saved</dt>
              <dd className="mt-0.5 text-lg font-semibold text-ink">{n(info.faces_saved)}</dd>
            </div>
            <div className="rounded-xl bg-[#f6f3f0] p-3">
              <dt className="text-[11px] text-[#8d8985]">Photos with faces</dt>
              <dd className="mt-0.5 text-lg font-semibold text-ink">{n(info.photos_with_faces)}</dd>
            </div>
            <div className="rounded-xl bg-[#f6f3f0] p-3">
              <dt className="text-[11px] text-[#8d8985]">Waiting for scan</dt>
              <dd className={`mt-0.5 text-lg font-semibold ${info.photos_waiting ? 'text-amber-700' : 'text-ink'}`}>{n(info.photos_waiting)}</dd>
            </div>
          </dl>

          {running ? (
            <div className="mt-4">
              <div className="h-2 overflow-hidden rounded-full bg-[#ece7e2]">
                <div className="h-full rounded-full bg-kumkum transition-all" style={{ width: `${percent}%` }} />
              </div>
              <p className="mt-2 text-sm text-[#7d7874]">
                Scanning{p?.total ? ` photo ${n(p.current)} of ${n(p.total)}` : '...'}
                {p?.faces_found ? `, ${n(p.faces_found)} faces found so far` : ''}. It runs on the server, so you can close this page.
              </p>
            </div>
          ) : (
            <p className="mt-4 text-sm text-[#7d7874]">
              {info.photos_waiting
                ? `${n(info.photos_waiting)} photo${info.photos_waiting > 1 ? 's are' : ' is'} not scanned yet, so guests won't find themselves in ${info.photos_waiting > 1 ? 'them' : 'it'}.`
                : info.total_photos
                  ? `All ${n(info.total_photos)} photos are scanned. Photos without anyone in them (decor, details) have no faces.`
                  : 'Upload photos first.'}
            </p>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={startScan}
              disabled={starting || running || !info.photos_waiting}
              className="primary-button !py-2.5 disabled:opacity-40"
            >
              {running ? 'Scanning...' : 'Scan new photos'}
            </button>
            {shareSlug && (
              <a href={`/${STUDIO.slug}/${shareSlug}`} target="_blank" rel="noreferrer" className="text-sm font-semibold text-kumkum hover:underline">
                Test Find me in the album
              </a>
            )}
          </div>
        </>
      )}
    </section>
  );
}
