import { useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { eventsAPI, errorText } from '../../lib/api';

const num = (n) => Number(n || 0).toLocaleString('en-IN');

function Bar({ used, limit, small }) {
  const pct = limit ? Math.min(100, (used / limit) * 100) : 0;
  const tone = pct >= 100 ? 'bg-rose-600' : pct >= 90 ? 'bg-amber-500' : 'bg-[#5a4637]';
  return (
    <div className={`w-full overflow-hidden rounded-full bg-[#e9e5e2] ${small ? 'h-1.5' : 'h-2.5'}`}>
      <div className={`h-full rounded-full transition-all duration-500 ${tone}`} style={{ width: `${used && limit ? Math.max(1.5, pct) : 0}%` }} />
    </div>
  );
}

// Photos used and left, for the event and each main chapter, and the studio's
// own split of the event's photos. `quota` comes from GET /api/events/:id/quota.
export default function PhotoCounter({ eventId, quota, onChange, onShowToast, disabled }) {
  const [draft, setDraft] = useState(null); // { chapter: "600" } while editing
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  if (!quota) return null;
  const { used, limit, left, chapters } = quota;
  const planned = draft ? Object.values(draft).reduce((n, v) => n + (parseInt(v, 10) || 0), 0) : 0;
  const over = limit > 0 && planned > limit;

  const startEdit = () => {
    setError('');
    setDraft(Object.fromEntries(chapters.map((c) => [c.name, c.limit ? String(c.limit) : ''])));
  };

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      // Only chapters the album still lists can have a limit
      const limits = Object.fromEntries(Object.entries(draft).filter(([, v]) => v !== '').map(([k, v]) => [k, parseInt(v, 10)]));
      await eventsAPI.update(eventId, { chapter_limits: limits });
      const res = await eventsAPI.quota(eventId);
      onChange(res.data.data);
      setDraft(null);
      onShowToast?.('Chapter limits saved');
    } catch (err) {
      setError(errorText(err, 'The limits did not save. Please try again.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="soft-card rounded-3xl p-5 md:p-6" aria-label="Photo counter">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#8c8681]">Photo counter</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-ink">
            {num(used)}
            <span className="text-base font-semibold text-[#8d8985]">{limit ? ` of ${num(limit)} photos` : ' photos'}</span>
          </p>
        </div>
        {limit > 0 && (
          <p className={`text-sm font-bold tabular-nums ${left === 0 ? 'text-rose-700' : 'text-kumkum'}`} aria-live="polite">
            {left === 0 ? 'Event full' : `${num(left)} left`}
          </p>
        )}
      </div>
      {limit > 0 && <div className="mt-3"><Bar used={used} limit={limit} /></div>}

      {chapters.length > 0 && (
        <form onSubmit={save} className="mt-5">
          <ul className="grid gap-x-8 gap-y-3.5 sm:grid-cols-2">
            {chapters.map((c) => (
              <li key={c.name}>
                <div className="flex min-h-[2rem] items-center justify-between gap-3 text-sm">
                  <span className="min-w-0 truncate font-semibold text-ink">{c.name}</span>
                  {draft ? (
                    <label className="flex shrink-0 items-center gap-2 text-xs text-[#8d8985]">
                      <span className="tabular-nums">{num(c.used)} of</span>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={Math.max(1, c.used)}
                        max={limit || undefined}
                        step="1"
                        value={draft[c.name] ?? ''}
                        onChange={(e) => setDraft({ ...draft, [c.name]: e.target.value })}
                        placeholder="No limit"
                        aria-label={`Photo limit for ${c.name}`}
                        className="h-8 w-24 rounded-lg border border-[#dbd7d3] bg-white px-2 text-right text-sm font-semibold tabular-nums text-ink outline-none focus:border-kumkum"
                      />
                    </label>
                  ) : (
                    <span className="shrink-0 text-xs tabular-nums text-[#7d7874]">
                      <b className="text-ink">{num(c.used)}</b>
                      {c.limit ? <> of {num(c.limit)} · {c.left === 0 ? <b className="text-rose-700">Full</b> : `${num(c.left)} left`}</> : ' photos'}
                    </span>
                  )}
                </div>
                {!draft && c.limit > 0 && <Bar small used={c.used} limit={c.limit} />}
              </li>
            ))}
          </ul>
          {quota.no_chapter > 0 && (
            <p className="mt-3 text-xs text-[#8d8985]">{num(quota.no_chapter)} more without a chapter</p>
          )}

          {draft ? (
            <div className="mt-5 border-t border-[#efeeec] pt-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className={`text-xs tabular-nums ${over ? 'font-semibold text-rose-700' : 'text-[#7d7874]'}`} aria-live="polite">
                  {limit > 0
                    ? over
                      ? `${num(planned)} planned, ${num(planned - limit)} more than this event has`
                      : `${num(planned)} of ${num(limit)} planned, ${num(limit - planned)} still to give out`
                    : `${num(planned)} planned`}
                </p>
                <div className="flex gap-2">
                  <button type="button" onClick={() => setDraft(null)} disabled={saving} className="secondary-button !px-3 !py-2 text-xs">Cancel</button>
                  <button type="submit" disabled={saving || over} className="primary-button !px-4 !py-2 text-xs disabled:opacity-40">
                    {saving ? 'Saving...' : 'Save limits'}
                  </button>
                </div>
              </div>
              <p className="mt-2 text-xs text-[#8d8985]">Leave a chapter blank and it shares whatever the event has left.</p>
              {error && <p role="alert" className="mt-2 text-xs font-semibold text-rose-700">{error}</p>}
            </div>
          ) : (
            <button
              type="button"
              onClick={startEdit}
              disabled={disabled}
              className="secondary-button mt-5 !px-3 !py-2 text-xs inline-flex items-center gap-1.5 disabled:opacity-40"
            >
              <SlidersHorizontal size={13} /> {quota.planned ? 'Change chapter limits' : 'Set a limit for each chapter'}
            </button>
          )}
        </form>
      )}
    </section>
  );
}
