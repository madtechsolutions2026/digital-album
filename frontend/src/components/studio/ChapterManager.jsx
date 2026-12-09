import { useState } from 'react';
import { ArrowUp, ArrowDown, Pencil, Trash2, Plus, Check, X } from 'lucide-react';
import { CHAPTER_SUGGESTIONS } from '../../config/studio';

// Ordered chapter list. Order here = order in the client album.
export default function ChapterManager({ chapters, counts, onReorder, onAdd, onRename, onRemove, busy }) {
  const [adding, setAdding] = useState('');
  const [editing, setEditing] = useState(null); // { from, value }

  const move = (i, d) => {
    const next = [...chapters];
    const j = i + d;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]];
    onReorder(next);
  };

  const add = (name) => {
    const n = name.trim();
    if (!n || chapters.some((c) => c.toLowerCase() === n.toLowerCase())) return;
    onAdd(n);
    setAdding('');
  };

  const unused = CHAPTER_SUGGESTIONS.filter((s) => !chapters.some((c) => c.toLowerCase() === s.toLowerCase()));

  return (
    <section className="soft-card rounded-3xl p-5 md:p-6">
      <div className="flex items-baseline justify-between">
        <h3 className="display-font text-[1.5rem]">Chapters</h3>
        <p className="text-xs text-[#19221e]/50">Clients see them in this order</p>
      </div>

      {chapters.length === 0 && (
        <p className="mt-3 text-sm text-[#19221e]/60">
          Add the parts of the wedding (Haldi, Mehendi, Wedding...) before uploading, then upload each set into its chapter.
        </p>
      )}

      <ol className="mt-4 divide-y divide-[#edf0eb]">
        {chapters.map((c, i) => (
          <li key={c} className="flex items-center gap-2 py-2.5">
            <span className="w-6 text-sm text-[#19221e]/40 tabular-nums">{i + 1}</span>
            {editing?.from === c ? (
              <form
                className="flex-1 flex items-center gap-1.5"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (editing.value.trim() && editing.value.trim() !== c) onRename(c, editing.value.trim());
                  setEditing(null);
                }}
              >
                <input
                  autoFocus
                  value={editing.value}
                  onChange={(e) => setEditing({ ...editing, value: e.target.value })}
                  className="flex-1 h-9 rounded-xl border border-[#dce5da] px-3 text-sm focus:outline-none focus:border-[#639176]"
                />
                <IconBtn icon={Check} label="Save name" type="submit" />
                <IconBtn icon={X} label="Cancel" onClick={() => setEditing(null)} />
              </form>
            ) : (
              <>
                <span className="flex-1 min-w-0 truncate font-medium">{c}</span>
                <span className="text-xs text-[#19221e]/45 tabular-nums mr-1">{counts[c] || 0}</span>
                <IconBtn icon={ArrowUp} label={`Move ${c} up`} onClick={() => move(i, -1)} disabled={busy || i === 0} />
                <IconBtn icon={ArrowDown} label={`Move ${c} down`} onClick={() => move(i, 1)} disabled={busy || i === chapters.length - 1} />
                <IconBtn icon={Pencil} label={`Rename ${c}`} onClick={() => setEditing({ from: c, value: c })} disabled={busy} />
                <IconBtn icon={Trash2} label={`Remove ${c}`} onClick={() => onRemove(c)} disabled={busy} danger />
              </>
            )}
          </li>
        ))}
      </ol>

      <form
        onSubmit={(e) => { e.preventDefault(); add(adding); }}
        className="mt-3 flex gap-2"
      >
        <input
          value={adding}
          onChange={(e) => setAdding(e.target.value)}
          placeholder="New chapter name"
          className="flex-1 h-11 rounded-full border border-[#dce5da] px-4 text-sm focus:outline-none focus:border-[#639176]"
        />
        <button disabled={!adding.trim() || busy} className="album-focus h-11 px-4 rounded-full bg-[#205c3b] text-white text-sm font-medium inline-flex items-center gap-1.5 disabled:opacity-40">
          <Plus className="w-4 h-4" /> Add
        </button>
      </form>

      {unused.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {unused.slice(0, 10).map((s) => (
            <button
              key={s}
              onClick={() => add(s)}
              disabled={busy}
              className="album-focus h-8 px-3 rounded-full bg-[#edf1e9] text-[#205c3b] text-xs hover:bg-[#205c3b] hover:text-white transition-colors"
            >
              + {s}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

function IconBtn({ icon: Icon, label, danger, ...props }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...props}
      className={`album-focus w-8 h-8 rounded-full flex items-center justify-center disabled:opacity-25 ${
        danger ? 'text-[#19221e]/50 hover:bg-rose-50 hover:text-rose-600' : 'text-[#19221e]/55 hover:bg-[#edf1e9] hover:text-[#205c3b]'
      }`}
    >
      <Icon className="w-4 h-4" />
    </button>
  );
}
