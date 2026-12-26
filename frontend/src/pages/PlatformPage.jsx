import { useCallback, useEffect, useMemo, useState } from 'react';
import { Copy, ExternalLink, HardDrive, Images, KeyRound, LogOut, Pause, Play, Plus, Store, X } from 'lucide-react';
import MadAlbumLogo from '../components/brand/MadAlbumLogo';
import { authAPI, errorText, platformAPI } from '../lib/api';

const gb = (mb) => (mb >= 1024 ? `${(mb / 1024).toFixed(mb % 1024 ? 1 : 0)} GB` : `${mb} MB`);
const bytes = (b) => (b >= 1024 ** 3 ? `${(b / 1024 ** 3).toFixed(1)} GB` : `${Math.round(b / 1024 ** 2)} MB`);
const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);

function welcomeMessage(studio, login) {
  return `Welcome to Mad Album, ${studio.name}!\n\nSign in: ${window.location.origin}/login\nEmail: ${login.email}\nPassword: ${login.password}\n\nPlease change the password after signing in (Studio settings). Your album links will look like ${window.location.host}/${studio.slug}/...\n\n- MadTech Solutions`;
}

function Modal({ title, onClose, children }) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-mt-navy/50 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold text-mt-navy">{title}</h3>
          <button onClick={onClose} className="rounded-lg p-1 text-mt-ink/50 hover:bg-mt-mist"><X size={18} /></button>
        </div>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}

function Credentials({ studio, login, onClose }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard?.writeText(welcomeMessage(studio, login));
    setCopied(true);
  };
  return (
    <Modal title="Login ready" onClose={onClose}>
      <p className="text-sm text-mt-ink/70">This password is shown only once. Send it to the studio now.</p>
      <div className="mt-4 space-y-2 rounded-xl bg-mt-mist p-4 font-mono text-[13px] text-mt-navy">
        <p>Email: <b>{login.email}</b></p>
        <p>Password: <b>{login.password}</b></p>
      </div>
      <button onClick={copy} className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-mt-blue py-2.5 text-sm font-bold text-white hover:brightness-110">
        <Copy size={15} /> {copied ? 'Copied welcome message' : 'Copy welcome message for WhatsApp'}
      </button>
    </Modal>
  );
}

function AddStudio({ onClose, onCreated }) {
  const [f, setF] = useState({ name: '', slug: '', email: '', contact_name: '', storage_gb: 5, notes: '' });
  const [slugTouched, setSlugTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (patch) => setF((x) => ({ ...x, ...patch }));
  const input = 'mt-1.5 w-full rounded-xl border border-mt-ink/15 px-3 py-2.5 text-sm outline-none focus:border-mt-blue focus:ring-4 focus:ring-mt-blue/15';

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const r = await platformAPI.createStudio({
        name: f.name.trim(), slug: f.slug, email: f.email.trim(), contact_name: f.contact_name.trim() || null,
        storage_limit_mb: Math.round(Number(f.storage_gb) * 1024), notes: f.notes.trim() || null,
      });
      onCreated(r.data.data);
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };

  return (
    <Modal title="Add a studio" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3.5">
        <label className="block text-xs font-semibold text-mt-ink/70">Studio name
          <input className={input} required minLength={2} value={f.name}
            onChange={(e) => set({ name: e.target.value, ...(slugTouched ? {} : { slug: slugify(e.target.value) }) })} />
        </label>
        <label className="block text-xs font-semibold text-mt-ink/70">Album link name
          <div className="mt-1.5 flex items-center rounded-xl border border-mt-ink/15 focus-within:border-mt-blue focus-within:ring-4 focus-within:ring-mt-blue/15">
            <span className="pl-3 text-xs text-mt-ink/40">{window.location.host}/</span>
            <input className="w-full rounded-xl px-1 py-2.5 text-sm outline-none" required value={f.slug}
              onChange={(e) => { setSlugTouched(true); set({ slug: slugify(e.target.value) }); }} />
          </div>
        </label>
        <label className="block text-xs font-semibold text-mt-ink/70">Login email
          <input className={input} type="email" required value={f.email} onChange={(e) => set({ email: e.target.value })} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-xs font-semibold text-mt-ink/70">Contact person
            <input className={input} value={f.contact_name} onChange={(e) => set({ contact_name: e.target.value })} />
          </label>
          <label className="block text-xs font-semibold text-mt-ink/70">Storage (GB)
            <input className={input} type="number" min="0" step="0.5" value={f.storage_gb} onChange={(e) => set({ storage_gb: e.target.value })} />
          </label>
        </div>
        <label className="block text-xs font-semibold text-mt-ink/70">Notes (plan, price, billing)
          <input className={input} value={f.notes} placeholder="e.g. ₹999/month, paid till Mar" onChange={(e) => set({ notes: e.target.value })} />
        </label>
        {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <button type="submit" disabled={busy} className="w-full rounded-xl bg-gradient-to-r from-mt-blue to-mt-sky py-2.5 text-sm font-bold text-white disabled:opacity-60">
          {busy ? 'Creating…' : 'Create studio & login'}
        </button>
      </form>
    </Modal>
  );
}

// Each event's photos and allowance; add photos here once a studio has paid.
function StudioEvents({ studio, onClose }) {
  const [events, setEvents] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(() => {
    platformAPI.events(studio.studio_id).then((r) => setEvents(r.data.data)).catch((e) => setError(errorText(e)));
  }, [studio.studio_id]);
  useEffect(() => { load(); }, [load]);

  const save = async (event, limit) => {
    setError('');
    try { await platformAPI.setPhotoLimit(event.event_id, limit); load(); } catch (e) { setError(errorText(e)); }
  };
  const edit = (event) => {
    const v = window.prompt(`Photos for ${event.name} (0 = no limit):`, String(event.photo_limit));
    if (v === null) return;
    const n = Number(v);
    if (!Number.isInteger(n) || n < 0) { setError('Enter a whole number of photos.'); return; }
    save(event, n);
  };
  const n = (x) => x.toLocaleString('en-IN');

  return (
    <Modal title={`${studio.name}: photos per event`} onClose={onClose}>
      {error && <p role="alert" className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {events === null && !error && <p className="text-sm text-mt-ink/50">Loading…</p>}
      {events?.length === 0 && <p className="text-sm text-mt-ink/60">This studio has no events yet.</p>}
      <ul className="max-h-[60vh] divide-y divide-mt-ink/10 overflow-y-auto">
        {events?.map((e) => (
          <li key={e.event_id} className="flex items-center justify-between gap-3 py-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-mt-navy">{e.name}</p>
              <button onClick={() => edit(e)} title="Change the number of photos" className="mt-0.5 text-xs tabular-nums text-mt-ink/60 hover:text-mt-blue">
                {n(e.photos)} of {e.photo_limit ? n(e.photo_limit) : 'no limit'}
              </button>
            </div>
            {e.photo_limit > 0 && (
              <button onClick={() => save(e, e.photo_limit + 5000)} className="shrink-0 rounded-lg border border-mt-ink/15 px-2.5 py-1.5 text-xs font-bold text-mt-navy hover:bg-mt-mist">
                Add 5,000
              </button>
            )}
          </li>
        ))}
      </ul>
    </Modal>
  );
}

function StudioRow({ s, onChanged, onCredentials }) {
  const [showEvents, setShowEvents] = useState(false);
  const [busy, setBusy] = useState(false);
  const usedPct = s.storage_limit_mb ? Math.min(100, Math.round((s.usage.bytes / (s.storage_limit_mb * 1024 * 1024)) * 100)) : 0;
  const login = s.logins[0];

  const act = async (fn) => {
    setBusy(true);
    try { await fn(); } catch (e) { alert(errorText(e)); } finally { setBusy(false); }
  };
  const toggle = () => act(async () => {
    const pausing = s.status === 'active';
    if (pausing && !window.confirm(`Pause ${s.name}? They can't sign in or upload until you resume. Their clients' albums stay open.`)) return;
    await platformAPI.updateStudio(s.studio_id, { status: pausing ? 'paused' : 'active' });
    onChanged();
  });
  const editLimit = () => act(async () => {
    const v = window.prompt(`Storage for ${s.name}, in GB (0 = no limit):`, String(s.storage_limit_mb / 1024));
    if (v === null) return;
    const n = Number(v);
    if (!Number.isFinite(n) || n < 0) return alert('Enter a number of GB.');
    await platformAPI.updateStudio(s.studio_id, { storage_limit_mb: Math.round(n * 1024) });
    onChanged();
  });
  const editNotes = () => act(async () => {
    const v = window.prompt(`Notes for ${s.name} (plan, price, billing):`, s.notes);
    if (v === null) return;
    await platformAPI.updateStudio(s.studio_id, { notes: v });
    onChanged();
  });
  const reset = () => act(async () => {
    if (!window.confirm(`Make a new password for ${login?.email}? Their current one stops working.`)) return;
    const r = await platformAPI.resetPassword(s.studio_id);
    onCredentials(s, r.data.data);
  });

  return (
    <tr className="border-t border-mt-ink/10 align-top">
      <td className="py-4 pl-5 pr-3">
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-xl bg-mt-mist">
            {s.logo ? <img src={s.logo} alt="" className="max-h-full max-w-full object-contain p-1" onError={(e) => { e.currentTarget.style.display = 'none'; }} /> : <Store size={16} className="text-mt-ink/40" />}
          </div>
          <div className="min-w-0">
            <p className="truncate font-bold text-mt-navy">{s.name}</p>
            <a href={`/${s.slug}`} className="text-xs text-mt-blue" onClick={(e) => e.preventDefault()}>/{s.slug}</a>
          </div>
        </div>
      </td>
      <td className="px-3 py-4 text-xs text-mt-ink/70">
        <p className="font-semibold text-mt-navy">{login?.email || '—'}</p>
        <p className="mt-0.5">{login?.last_login_at ? `Last in ${new Date(login.last_login_at).toLocaleDateString('en-IN')}` : 'Never signed in'}</p>
      </td>
      <td className="px-3 py-4 text-xs text-mt-ink/70">
        <p><button onClick={() => setShowEvents(true)} title="Photos per event" className="underline decoration-mt-ink/25 underline-offset-2 hover:text-mt-blue"><b className="text-mt-navy">{s.usage.events}</b> events</button> · <b className="text-mt-navy">{s.usage.photos.toLocaleString('en-IN')}</b> photos</p>
        <div className="mt-2 h-1.5 w-36 overflow-hidden rounded-full bg-mt-mist">
          <div className={`h-full rounded-full ${usedPct > 90 ? 'bg-red-500' : 'bg-mt-blue'}`} style={{ width: `${usedPct}%` }} />
        </div>
        <button onClick={editLimit} className="mt-1 hover:text-mt-blue">{bytes(s.usage.bytes)} of {s.storage_limit_mb ? gb(s.storage_limit_mb) : 'no limit'}</button>
      </td>
      <td className="px-3 py-4 text-xs">
        <button onClick={editNotes} className="max-w-[12rem] text-left text-mt-ink/70 hover:text-mt-blue">{s.notes || <span className="text-mt-ink/35">Add note</span>}</button>
      </td>
      <td className="px-3 py-4">
        <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${s.status === 'active' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
          {s.status === 'active' ? 'Active' : 'Paused'}
        </span>
      </td>
      <td className="py-4 pl-3 pr-5">
        <div className="flex justify-end gap-1.5">
          <button disabled={busy} onClick={reset} title="New password" className="rounded-lg border border-mt-ink/15 p-2 text-mt-ink/70 hover:bg-mt-mist"><KeyRound size={15} /></button>
          <button disabled={busy} onClick={toggle} title={s.status === 'active' ? 'Pause' : 'Resume'} className="rounded-lg border border-mt-ink/15 p-2 text-mt-ink/70 hover:bg-mt-mist">
            {s.status === 'active' ? <Pause size={15} /> : <Play size={15} />}
          </button>
        </div>
        {showEvents && <StudioEvents studio={s} onClose={() => setShowEvents(false)} />}
      </td>
    </tr>
  );
}

export default function PlatformPage() {
  const [studios, setStudios] = useState(null);
  const [adding, setAdding] = useState(false);
  const [creds, setCreds] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    platformAPI.studios().then((r) => setStudios(r.data.data)).catch((e) => setError(errorText(e)));
  }, []);
  useEffect(() => { document.title = 'Owner panel | Mad Album'; load(); }, [load]);

  const totals = useMemo(() => (studios || []).reduce((t, s) => ({
    studios: t.studios + 1, active: t.active + (s.status === 'active'), photos: t.photos + s.usage.photos, bytes: t.bytes + s.usage.bytes,
  }), { studios: 0, active: 0, photos: 0, bytes: 0 }), [studios]);

  const signOut = async () => { try { await authAPI.logout(); } catch { /* ignore */ } window.location.assign('/login'); };

  return (
    <div className="min-h-[100svh] bg-mt-mist font-sans text-mt-navy">
      <header className="border-b border-mt-ink/10 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <MadAlbumLogo className="h-8" />
            <span className="rounded-md bg-mt-navy px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">Owner</span>
          </div>
          <button onClick={signOut} className="flex items-center gap-1.5 text-xs font-semibold text-mt-ink/60 hover:text-mt-navy"><LogOut size={15} /> Sign out</button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">Studios</h1>
            <p className="mt-1 text-sm text-mt-ink/60">Create studio logins, watch their usage, pause unpaid accounts.</p>
          </div>
          <button onClick={() => setAdding(true)} className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-mt-blue to-mt-sky px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-mt-blue/20">
            <Plus size={16} /> Add studio
          </button>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-4">
          {[[Store, 'Studios', totals.studios], [Play, 'Active', totals.active], [Images, 'Photos', totals.photos.toLocaleString('en-IN')], [HardDrive, 'Storage used', bytes(totals.bytes)]].map(([Icon, label, val]) => (
            <div key={label} className="rounded-2xl bg-white p-5 ring-1 ring-mt-ink/5">
              <Icon size={18} className="text-mt-blue" />
              <p className="mt-3 text-2xl font-bold">{val}</p>
              <p className="text-xs text-mt-ink/55">{label}</p>
            </div>
          ))}
        </div>

        {error && <p className="mt-6 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

        <div className="mt-6 overflow-x-auto rounded-2xl bg-white ring-1 ring-mt-ink/5">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="text-[11px] uppercase tracking-wider text-mt-ink/45">
              <tr>
                <th className="py-3 pl-5 pr-3 font-semibold">Studio</th>
                <th className="px-3 py-3 font-semibold">Login</th>
                <th className="px-3 py-3 font-semibold">Usage</th>
                <th className="px-3 py-3 font-semibold">Notes</th>
                <th className="px-3 py-3 font-semibold">Status</th>
                <th className="py-3 pl-3 pr-5" />
              </tr>
            </thead>
            <tbody>
              {studios === null && <tr><td colSpan={6} className="p-8 text-center text-mt-ink/50">Loading…</td></tr>}
              {studios?.length === 0 && <tr><td colSpan={6} className="p-8 text-center text-mt-ink/50">No studios yet. Add your first one.</td></tr>}
              {studios?.map((s) => (
                <StudioRow key={s.studio_id} s={s} onChanged={load} onCredentials={(studio, login) => setCreds({ studio, login })} />
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-4 flex items-center gap-1.5 text-xs text-mt-ink/45"><ExternalLink size={12} /> The owner panel shows usage only, never a studio's photos.</p>
      </main>

      {adding && <AddStudio onClose={() => setAdding(false)} onCreated={(d) => { setAdding(false); setCreds({ studio: d, login: d.login }); load(); }} />}
      {creds && <Credentials studio={creds.studio} login={creds.login} onClose={() => setCreds(null)} />}
    </div>
  );
}
