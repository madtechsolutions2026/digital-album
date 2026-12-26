import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X, Plus, ArrowUp, ArrowDown, Check, Upload, BookImage, ChevronLeft } from 'lucide-react';
import ShareCard from './ShareCard';
import { eventsAPI } from '../../lib/api';
import StudioLogo from '../ui/StudioLogo';
import { EVENT_TYPES } from '../../config/studio';

function splitNames(name = '') {
  const parts = name.split(/\s+(?:&|\+|and|weds)\s+/i).map((s) => s.trim()).filter(Boolean);
  return parts.length === 2 ? parts : null;
}

// New event in two steps: details + chapters, then a share screen with the
// client link. Creation only succeeds if the server creates the event - the
// link has to exist before there is anything to share.
export default function CreateEventFlow({ onClose, onCreated, onUpload, onOpenAlbumTab }) {
  const [step, setStep] = useState('details'); // details | chapters | share
  const [name, setName] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [venue, setVenue] = useState('');
  const [type, setType] = useState(EVENT_TYPES[0]);
  const [chapters, setChapters] = useState(EVENT_TYPES[0].starter);
  const [custom, setCustom] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [created, setCreated] = useState(null);

  // A new type brings its own chapters, unless the studio already changed them
  const pickType = (t) => {
    if (chapters.join('|') === type.starter.join('|')) setChapters(t.starter);
    setType(t);
  };

  const has = (c) => chapters.some((x) => x.toLowerCase() === c.toLowerCase());
  const toggle = (c) => setChapters((prev) => (has(c) ? prev.filter((x) => x.toLowerCase() !== c.toLowerCase()) : [...prev, c]));
  const move = (i, d) =>
    setChapters((prev) => {
      const j = i + d;
      if (j < 0 || j >= prev.length) return prev;
      const next = [...prev];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  const addCustom = () => {
    const c = custom.trim();
    if (c && !has(c)) setChapters((prev) => [...prev, c]);
    setCustom('');
  };

  const create = async () => {
    setBusy(true);
    setError('');
    try {
      const res = await eventsAPI.create({ name: name.trim(), event_date: date, venue: venue.trim() || null, categories: chapters });
      const ev = res.data.data;
      setCreated(ev);
      onCreated(ev);
      setStep('share');
    } catch (err) {
      setError(err.response?.data?.message || 'The event was not created because the server could not be reached. Check the backend is running and try again.');
    } finally {
      setBusy(false);
    }
  };

  const detailsValid = name.trim() && date;

  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm sm:p-4"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={step === 'share' ? 'Share client album' : 'Create event'}
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 40, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 380, damping: 36 }}
        className="relative w-full sm:max-w-4xl max-h-[94svh] overflow-hidden rounded-t-[1.75rem] sm:rounded-[1.75rem] bg-porcelain shadow-2xl flex"
      >
        {/* Form side */}
        <div className="flex-1 min-w-0 overflow-y-auto p-6 sm:p-8">
          <div className="flex items-center justify-between gap-3">
            {step !== 'share' ? <Steps step={step} /> : <span className="tiny-label">Ready to share</span>}
            <button onClick={onClose} aria-label="Close" className="grid h-9 w-9 place-items-center rounded-full bg-white text-[#4c443d] hover:bg-[#f0edea]">
              <X size={16} />
            </button>
          </div>

          <AnimatePresence mode="wait">
            {step === 'details' && (
              <motion.form
                key="details"
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -16 }}
                onSubmit={(e) => { e.preventDefault(); if (detailsValid) setStep('chapters'); }}
                className="mt-6"
              >
                <h2 className="display-font text-[1.9rem] leading-tight text-ink">New event</h2>
                <p className="mt-1 text-sm text-[#7d7874]">This is what your client sees on the album cover.</p>

                <div className="mt-6 space-y-4">
                  <fieldset>
                    <legend className="mb-1.5 block text-sm font-semibold text-ink">Type of event</legend>
                    <div className="flex flex-wrap gap-2">
                      {EVENT_TYPES.map((t) => (
                        <button key={t.id} type="button" onClick={() => pickType(t)} aria-pressed={t === type}
                          className={`h-10 rounded-full px-4 text-sm font-medium transition ${
                            t === type ? 'bg-kumkum text-white' : 'bg-white text-[#4c443d] ring-1 ring-[#e3e0dc] hover:ring-[#bbb6b0]'
                          }`}>
                          {t.label}
                        </button>
                      ))}
                    </div>
                  </fieldset>
                  <Field label={type.nameLabel}>
                    <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={200} className="form-input" placeholder={type.example} />
                    {type.hint && <span className="mt-1 block text-xs text-[#7d7874]">{type.hint}</span>}
                  </Field>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Date">
                      <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required className="form-input" />
                    </Field>
                    <Field label="Venue or city">
                      <input value={venue} onChange={(e) => setVenue(e.target.value)} className="form-input" placeholder="Bengaluru" />
                    </Field>
                  </div>
                </div>

                <button disabled={!detailsValid} className="primary-button mt-7 w-full disabled:opacity-40">
                  Next: choose categories
                </button>
              </motion.form>
            )}

            {step === 'chapters' && (
              <motion.div key="chapters" initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} className="mt-6">
                <h2 className="display-font text-[1.9rem] leading-tight text-ink">Categories</h2>
                <p className="mt-1 text-sm text-[#7d7874]">
                  Each category becomes a chapter in the client album. You upload photos into them later.
                </p>

                <div className="mt-5 flex flex-wrap gap-2">
                  {[...type.chapters, ...chapters.filter((c) => !type.chapters.some((x) => x.toLowerCase() === c.toLowerCase()))].map((c) => {
                    const on = has(c);
                    return (
                      <button
                        key={c}
                        type="button"
                        onClick={() => toggle(c)}
                        aria-pressed={on}
                        className={`inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-sm font-medium transition ${
                          on ? 'bg-kumkum text-white' : 'bg-white text-[#4c443d] ring-1 ring-[#e3e0dc] hover:ring-[#bbb6b0]'
                        }`}
                      >
                        {on && <Check size={14} />} {c}
                      </button>
                    );
                  })}
                </div>

                <form onSubmit={(e) => { e.preventDefault(); addCustom(); }} className="mt-3 flex gap-2">
                  <input value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="Add your own category" className="form-input" />
                  <button disabled={!custom.trim()} className="secondary-button !py-2.5 shrink-0 disabled:opacity-40">
                    <Plus size={15} /> Add
                  </button>
                </form>

                <div className="mt-6">
                  <p className="text-sm font-semibold text-ink">Order in the album</p>
                  {chapters.length === 0 ? (
                    <p className="mt-2 text-sm text-[#918d89]">Pick at least one category.</p>
                  ) : (
                    <ol className="mt-2 divide-y divide-[#efeeec] rounded-2xl bg-white ring-1 ring-[#e7e3e0]">
                      {chapters.map((c, i) => (
                        <li key={c} className="flex items-center gap-2 px-3 py-2">
                          <span className="w-5 text-xs text-[#a3a09c] tabular-nums">{i + 1}</span>
                          <span className="flex-1 truncate text-sm font-medium text-[#332f2a]">{c}</span>
                          <IconBtn label={`Move ${c} up`} onClick={() => move(i, -1)} disabled={i === 0}><ArrowUp size={15} /></IconBtn>
                          <IconBtn label={`Move ${c} down`} onClick={() => move(i, 1)} disabled={i === chapters.length - 1}><ArrowDown size={15} /></IconBtn>
                          <IconBtn label={`Remove ${c}`} onClick={() => toggle(c)}><X size={15} /></IconBtn>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>

                {error && <p className="mt-4 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}

                <div className="mt-7 flex gap-3">
                  <button type="button" onClick={() => setStep('details')} className="secondary-button">
                    <ChevronLeft size={16} /> Back
                  </button>
                  <button type="button" onClick={create} disabled={busy || chapters.length === 0} className="primary-button flex-1 disabled:opacity-40">
                    {busy ? 'Creating...' : 'Create event'}
                  </button>
                </div>
              </motion.div>
            )}

            {step === 'share' && created && (
              <motion.div key="share" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="mt-5">
                <motion.div
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ type: 'spring', stiffness: 260, damping: 16, delay: 0.1 }}
                  className="grid h-12 w-12 place-items-center rounded-full bg-kumkum text-white"
                >
                  <Check size={24} />
                </motion.div>
                <h2 className="display-font mt-4 text-[1.9rem] leading-tight text-ink">{created.name} is ready</h2>
                <p className="mt-1 text-sm text-[#7d7874]">
                  Send the link to your client now, or after uploading. The same link shows every photo as you add them.
                </p>

                <div className="mt-5">
                  <ShareCard event={created} />
                </div>

                <div className="mt-4 rounded-2xl bg-white p-4 ring-1 ring-[#e7e3e0]">
                  <p className="text-sm font-semibold text-ink">Optional: code and password</p>
                  <p className="mt-0.5 text-xs text-[#918d89]">For opening the album at /gallery. The password is shown only now.</p>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <Cred label="Code" value={created.access_code} />
                    <Cred label="Password" value={created.password} />
                  </div>
                </div>

                <div className="mt-6 grid gap-3 sm:grid-cols-2">
                  <button onClick={() => onUpload(created.categories?.[0])} className="primary-button">
                    <Upload size={16} /> Upload into {created.categories?.[0] || 'a category'}
                  </button>
                  <button onClick={onOpenAlbumTab} className="secondary-button">
                    <BookImage size={16} /> Manage client album
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Live preview of what the client will see */}
        <aside className="hidden md:flex w-[19rem] shrink-0 flex-col items-center justify-center bg-ink px-6 py-8">
          <p className="mb-4 text-xs text-white/60">What your client sees</p>
          <PhonePreview placeholder={type.nameLabel} name={name || created?.name} date={date} venue={venue} chapters={chapters} />
        </aside>
      </motion.div>
    </motion.div>
  );
}

function PhonePreview({ placeholder, name, date, venue, chapters }) {
  const names = splitNames(name || '');
  const meta = [
    date ? new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) : '',
    venue,
  ].filter(Boolean).join(', ');

  return (
    <div className="w-[13.5rem] rounded-[2rem] bg-black p-2 shadow-2xl">
      <div className="h-[26rem] overflow-hidden rounded-[1.6rem] bg-wine font-outfit text-porcelain">
        <div className="flex flex-col items-center px-4 pt-4">
          <div className="grid h-11 w-11 place-items-center rounded-full bg-white p-1.5 ring-1 ring-marigold/40">
            <StudioLogo alt="" className="max-h-full max-w-full object-contain" />
          </div>
          <div className="arch mt-3 h-36 w-28 bg-kumkum ring-1 ring-marigold/50 ring-offset-2 ring-offset-wine">
            <div className="h-full w-full bg-gradient-to-b from-kumkum to-wine" />
          </div>
          <p className="mt-3 text-center font-bodoni text-[1.35rem] leading-[1]">
            {names ? (
              <>
                {names[0]}
                <span className="block font-bodoni italic text-marigold text-[0.7em] my-0.5">&amp;</span>
                {names[1]}
              </>
            ) : (
              name || placeholder
            )}
          </p>
          {meta && <p className="mt-2 text-center text-[0.6rem] text-porcelain/70">{meta}</p>}
        </div>
        <div className="mt-4 bg-porcelain px-3 pt-3 pb-6 text-album">
          <p className="font-bodoni text-sm">Chapters</p>
          <div className="mt-2 flex gap-2 overflow-hidden">
            {chapters.slice(0, 4).map((c) => (
              <div key={c} className="w-14 shrink-0">
                <div className="arch h-[4.5rem] bg-blush" />
                <p className="mt-1 truncate font-bodoni text-[0.6rem]">{c}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function Steps({ step }) {
  const items = [['details', 'Details'], ['chapters', 'Categories']];
  const idx = items.findIndex(([k]) => k === step);
  return (
    <ol className="flex items-center gap-2 text-xs font-semibold">
      {items.map(([k, label], i) => (
        <li key={k} className="flex items-center gap-2">
          <span className={`grid h-6 w-6 place-items-center rounded-full ${i <= idx ? 'bg-kumkum text-white' : 'bg-white text-[#a3a09c] ring-1 ring-[#e3e0dc]'}`}>
            {i < idx ? <Check size={12} /> : i + 1}
          </span>
          <span className={i <= idx ? 'text-ink' : 'text-[#a3a09c]'}>{label}</span>
          {i < items.length - 1 && <span className="mx-1 h-px w-6 bg-[#e3e0dc]" />}
        </li>
      ))}
    </ol>
  );
}

function Field({ label, children }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-semibold text-ink">{label}</span>
      {children}
    </label>
  );
}

function IconBtn({ label, children, ...props }) {
  return (
    <button type="button" aria-label={label} title={label} {...props} className="grid h-8 w-8 place-items-center rounded-full text-[#6d6863] hover:bg-[#f0edea] disabled:opacity-25">
      {children}
    </button>
  );
}

function Cred({ label, value }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      onClick={async () => {
        try { await navigator.clipboard.writeText(value); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* blocked */ }
      }}
      className="flex h-12 items-center justify-between rounded-xl bg-porcelain px-3 text-left"
    >
      <span>
        <span className="block text-[0.65rem] text-[#918d89]">{label}</span>
        <span className="text-sm font-semibold tracking-[0.15em] text-ink">{value}</span>
      </span>
      {copied && <Check size={15} className="text-kumkum" />}
    </button>
  );
}
