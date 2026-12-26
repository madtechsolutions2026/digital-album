import { sizeText } from '../../lib/size';

// The studio's plan storage, and what this event and its chapters use of it.
// `quota` comes from GET /api/events/:id/quota. Sizes are those of the photos
// the studio chose, not of the smaller copies kept in the album.
export default function StorageMeter({ quota }) {
  if (!quota?.storage) return null;
  const { used, limit, left, event } = quota.storage;
  const pct = limit ? Math.min(100, (used / limit) * 100) : 0;
  const tone = pct >= 100 ? 'bg-rose-600' : pct >= 90 ? 'bg-amber-500' : 'bg-[#5a4637]';

  return (
    <section className="soft-card rounded-3xl p-5 md:p-6" aria-label="Storage">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#8c8681]">Your storage</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-ink">
            {sizeText(used)}
            <span className="text-base font-semibold text-[#77716c]"> {limit ? `of ${sizeText(limit)} used` : 'used'}</span>
          </p>
        </div>
        {limit > 0 && (
          <p className={`text-sm font-bold tabular-nums ${left === 0 ? 'text-rose-700' : 'text-kumkum'}`} aria-live="polite">
            {left === 0 ? 'Storage full' : `${sizeText(left)} left`}
          </p>
        )}
      </div>
      {limit > 0 && (
        <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-[#e9e5e2]">
          <div className={`h-full rounded-full transition-all duration-500 ${tone}`} style={{ width: `${used ? Math.max(1.5, pct) : 0}%` }} />
        </div>
      )}
      <p className="mt-3 text-xs text-[#77716c]">
        Counted by the size of the photos you upload, across all your events. This event uses <b className="text-ink">{sizeText(event)}</b>.
        {pct >= 90 && ' Delete photos you don\'t need, or contact MadTech to add more storage.'}
      </p>

      {quota.chapters.length > 0 && (
        <ul className="mt-4 grid gap-x-8 gap-y-2 border-t border-[#efeeec] pt-4 sm:grid-cols-2">
          {quota.chapters.map((c) => (
            <li key={c.name} className="flex items-center justify-between gap-3 text-sm">
              <span className="min-w-0 truncate font-semibold text-ink">{c.name}</span>
              <span className="shrink-0 text-xs font-semibold tabular-nums text-[#77716c]">{sizeText(c.bytes)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
