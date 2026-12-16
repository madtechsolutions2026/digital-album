import { useEffect, useRef, useState } from 'react';
import {
  Check, CheckCheck, Cloud, Copy, Images, Link2, Plus, QrCode, ScanFace, Search, Settings, Share2, Upload,
} from 'lucide-react';

// Animated walkthrough of Mad Album, shown in a browser window on the landing
// page: create event -> upload -> faces -> share -> guest finds photos.

const V = '2026-12-16b';
const img = (n) => `/landing/${n}.jpg?v=${V}`;

// Photos in the upload grid, with real face positions in a centred square
// crop: [left %, top %, size %]
const GRID = [
  ['gallery-1', [[42, 8, 28]]],
  ['tile-2', [[39, 5.5, 33.7]]],
  ['gallery-3', [[44.1, 13.9, 18.1]]],
  ['gallery-4', [[58.6, 12.1, 11.4], [26, 6, 10]]],
  ['tile-1', []],
  ['gallery-6', [[68.5, 10.1, 12.8], [52.8, 21.9, 15.4], [85.4, 19, 13.2]]],
  ['gallery-7', [[56.1, 15.4, 32.2]]],
  ['tile-3', []],
  ['gallery-8', [[57.2, 21.2, 14.1], [28.1, 17.2, 16.8]]],
  ['tile-5', [[48, 10.7, 20]]],
  ['gallery-2', [[36, 30, 18]]],
  ['cover-1', [[38.4, 10.2, 17.4], [56, 3, 15]]],
];
const FOUND = ['gallery-3', 'tile-2', 'gallery-1', 'gallery-4', 'gallery-8', 'cover-1'];

const STEPS = [
  { id: 'create', label: 'Create event', url: 'madalbum.madtechsolutions.tech/admin/events/new', ms: 4300 },
  { id: 'upload', label: 'Upload photos', url: 'madalbum.madtechsolutions.tech/admin/events/ananya-rohan', ms: 5200 },
  { id: 'faces', label: 'AI finds faces', url: 'madalbum.madtechsolutions.tech/admin/events/ananya-rohan', ms: 4800 },
  { id: 'share', label: 'Share link & QR', url: 'madalbum.madtechsolutions.tech/admin/events/ananya-rohan/share', ms: 4800 },
  { id: 'guest', label: 'Guests find photos', url: 'madalbum.madtechsolutions.tech/lensandlight/ananya-rohan', ms: 6800 },
];

const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// ---- small hooks ---------------------------------------------------------
function useTyped(text, delay = 300, speed = 70) {
  const [n, setN] = useState(reduced() ? text.length : 0);
  useEffect(() => {
    if (reduced()) return undefined;
    let i = 0; let iv;
    const t = setTimeout(() => { iv = setInterval(() => { i += 1; setN(i); if (i >= text.length) clearInterval(iv); }, speed); }, delay);
    return () => { clearTimeout(t); clearInterval(iv); };
  }, [text, delay, speed]);
  return text.slice(0, n);
}

function useCount(to, duration = 2500, delay = 0) {
  const [v, setV] = useState(reduced() ? to : 0);
  useEffect(() => {
    if (reduced()) return undefined;
    let raf; let start;
    const t = setTimeout(() => {
      const tick = (now) => {
        if (start === undefined) start = now;
        const p = Math.min(1, (now - start) / duration);
        setV(Math.round(to * (1 - (1 - p) ** 2)));
        if (p < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }, delay);
    return () => { clearTimeout(t); cancelAnimationFrame(raf); };
  }, [to, duration, delay]);
  return v;
}

function useAfter(ms) {
  const [on, setOn] = useState(reduced());
  useEffect(() => { if (reduced()) return undefined; const t = setTimeout(() => setOn(true), ms); return () => clearTimeout(t); }, [ms]);
  return on;
}

// ---- pieces --------------------------------------------------------------
const Pop = ({ show, delay = 0, className = '', children }) => (
  <div className={`transition-all duration-500 ${show ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0'} ${className}`} style={{ transitionDelay: `${delay}ms` }}>
    {children}
  </div>
);

function Field({ label, children }) {
  return (
    <div>
      <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-lp-muted">{label}</p>
      <div className="flex h-10 items-center rounded-lg border border-lp-line bg-white px-3 text-[14px] text-lp-ink">{children}</div>
    </div>
  );
}

function Heading({ eyebrow, title }) {
  return (
    <div>
      <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-lp-muted">{eyebrow}</p>
      <h3 className="mt-1 font-garamond text-[26px] leading-tight text-lp-ink md:text-[30px]">{title}</h3>
    </div>
  );
}

// ---- scenes --------------------------------------------------------------
function CreateScene() {
  const name = useTyped('Ananya & Rohan', 350, 75);
  const rest = useAfter(1500);
  const press = useAfter(3300);
  return (
    <div className="max-w-xl">
      <Heading eyebrow="New event" title="Create an event" />
      <div className="mt-4 space-y-3.5 md:mt-5 md:space-y-4">
        <Field label="Couple names">
          {name}<span className="ml-0.5 inline-block h-4 w-[1.5px] animate-pulse bg-lp-ink" />
        </Field>
        <Pop show={rest} className="grid grid-cols-2 gap-3">
          <Field label="Date">20 Dec 2026</Field>
          <Field label="Venue">Hyderabad</Field>
        </Pop>
        <div>
          <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-lp-muted">Chapters</p>
          <div className="flex flex-wrap gap-2">
            {['Haldi', 'Mehendi', 'Wedding', 'Reception'].map((c, i) => (
              <Pop key={c} show={rest} delay={250 + i * 180}>
                <span className="inline-flex items-center gap-1 rounded-full border border-lp-line bg-lp-stone px-3 py-1 text-[12px] font-medium text-lp-ink"><Check size={12} className="text-lp-wine" />{c}</span>
              </Pop>
            ))}
          </div>
        </div>
        <Pop show={rest} delay={1000}>
          <span className={`inline-flex items-center gap-2 rounded-full bg-lp-wine px-5 py-2.5 text-[13px] font-semibold text-white transition-transform duration-200 ${press ? 'scale-95 ring-4 ring-lp-wine/20' : ''}`}>
            <Plus size={15} /> Create event
          </span>
        </Pop>
      </div>
    </div>
  );
}

function PhotoGrid({ faces = false, uploading = false }) {
  return (
    <div className="relative mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
      {GRID.map(([n, fs], i) => (
        <div key={n} className={`relative aspect-square overflow-hidden rounded-md bg-lp-stone ${i >= 9 ? 'hidden sm:block' : ''} ${uploading ? 'ma-demo-in' : ''}`}
          style={uploading ? { animationDelay: `${180 + i * 230}ms` } : undefined}>
          <img src={img(n)} alt="" className="h-full w-full object-cover" />
          {uploading && (
            <span className="ma-demo-in absolute right-1 top-1 grid h-4 w-4 place-items-center rounded-full bg-emerald-500 text-white" style={{ animationDelay: `${600 + i * 230}ms` }}>
              <Check size={10} strokeWidth={3} />
            </span>
          )}
          {faces && fs.map(([x, y, s], k) => (
            <span key={k} className="ma-demo-face absolute rounded-[3px] border-2 border-white shadow-[0_0_0_1px_rgba(77,24,33,.6)]"
              style={{ left: `${x}%`, top: `${y}%`, width: `${s}%`, height: `${s}%`, animationDelay: `${400 + i * 200 + k * 90}ms` }} />
          ))}
        </div>
      ))}
      {faces && <div className="ma-scanline" style={{ animationDuration: '2.6s' }} />}
    </div>
  );
}

function UploadScene() {
  const n = useCount(840, 3400, 200);
  const done = n >= 840;
  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <Heading eyebrow="Ananya & Rohan · Hyderabad" title={done ? 'Upload complete' : 'Uploading photos…'} />
        <span className="hidden items-center gap-1.5 rounded-full border border-lp-line px-3 py-1 font-mono text-[11px] text-lp-muted sm:inline-flex">
          <Cloud size={13} /> Google Drive
        </span>
      </div>
      <div className="mt-4 h-1 overflow-hidden rounded-full bg-lp-line">
        <div className="h-full rounded-full bg-lp-wine transition-[width] duration-150" style={{ width: `${(n / 840) * 100}%` }} />
      </div>
      <div className="mt-2 flex justify-between font-mono text-[11px] text-lp-muted">
        <span><b className="text-lp-ink">{n}</b> / 840 photos</span><span>{Math.round((n / 840) * 100)}%</span>
      </div>
      <PhotoGrid uploading />
    </div>
  );
}

function FacesScene() {
  const n = useCount(2316, 3200, 300);
  const done = n >= 2316;
  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <Heading eyebrow="AI face search" title={done ? `${n.toLocaleString('en-IN')} faces found` : 'Finding faces…'} />
        <span className="inline-flex items-center gap-1.5 rounded-full bg-lp-stone px-3 py-1 font-mono text-[11px] text-lp-wine">
          <ScanFace size={13} /> {done ? 'Ready for selfie search' : `${n.toLocaleString('en-IN')} faces`}
        </span>
      </div>
      <PhotoGrid faces />
    </div>
  );
}

// A QR-looking pattern (decorative)
function FakeQR() {
  const cells = [];
  let seed = 7;
  const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
  const finder = (r, c) => (r < 7 && c < 7) || (r < 7 && c > 13) || (r > 13 && c < 7);
  for (let r = 0; r < 21; r += 1) {
    for (let c = 0; c < 21; c += 1) {
      let on;
      if (finder(r, c)) {
        const rr = r > 13 ? r - 14 : r; const cc = c > 13 ? c - 14 : c;
        on = rr === 0 || rr === 6 || cc === 0 || cc === 6 || (rr > 1 && rr < 5 && cc > 1 && cc < 5);
      } else on = rnd() > 0.52;
      if (on) cells.push(<rect key={`${r}-${c}`} x={c} y={r} width="1" height="1" />);
    }
  }
  return <svg viewBox="-1 -1 23 23" className="h-full w-full" fill="#0c0a09"><rect x="-1" y="-1" width="23" height="23" fill="#fff" />{cells}</svg>;
}

function ShareScene() {
  const copied = useAfter(1300);
  const sent = useAfter(2300);
  const read = useAfter(3400);
  return (
    <div>
      <Heading eyebrow="Ananya & Rohan · 840 photos" title="Share the album" />
      <div className="mt-5 grid gap-4 md:grid-cols-[1.25fr_1fr]">
        <div className="min-w-0 space-y-3">
          <div className="min-w-0 rounded-xl border border-lp-line bg-white p-4">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-lp-muted"><Link2 size={13} /> Album link</p>
            <div className="mt-2 flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate rounded-lg bg-lp-stone px-3 py-2 font-mono text-[12px] text-lp-ink">madalbum.madtechsolutions.tech/lensandlight/ananya-rohan</span>
              <span className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-3 py-2 text-[12px] font-semibold transition-colors ${copied ? 'bg-emerald-600 text-white' : 'bg-lp-ink text-white'}`}>
                {copied ? <><Check size={13} /> Copied</> : <><Copy size={13} /> Copy</>}
              </span>
            </div>
          </div>
          <div className="flex min-w-0 items-center gap-4 rounded-xl border border-lp-line bg-white p-4">
            <div className="h-24 w-24 shrink-0 rounded-md border border-lp-line p-1"><FakeQR /></div>
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-lp-muted"><QrCode size={13} /> QR for the venue</p>
              <p className="mt-1.5 text-[13px] text-lp-text">Print it on a standee. Guests scan and open the album on the spot.</p>
            </div>
          </div>
        </div>
        <div className="hidden rounded-xl border border-lp-line bg-[#efe7dd] p-4 md:block">
          <p className="text-[11px] font-semibold text-lp-muted">WhatsApp · Ananya</p>
          <Pop show={sent} className="ml-auto mt-3 max-w-[92%] rounded-xl rounded-tr-sm bg-[#d9fdd3] p-3 text-[12.5px] leading-snug text-[#111] shadow-sm">
            Your wedding album is ready! Take a selfie to find every photo you're in:
            <span className="mt-1 block truncate text-[#027eb5]">madalbum…/lensandlight/ananya-rohan</span>
            <span className="mt-1 flex items-center justify-end gap-1 text-[10px] text-[#667781]">
              6:42 pm <CheckCheck size={14} className={read ? 'text-[#53bdeb]' : 'text-[#8696a0]'} />
            </span>
          </Pop>
          <Pop show={read} delay={300} className="mt-3 max-w-[80%] rounded-xl rounded-tl-sm bg-white p-3 text-[12.5px] text-[#111] shadow-sm">
            Wow, opening it now!
          </Pop>
        </div>
      </div>
    </div>
  );
}

function GuestScene() {
  const ask = useAfter(1100);
  const found = useAfter(3700);
  const n = useCount(38, 900, 3700);
  return (
    <div className="absolute inset-0">
      <img src={img('cover-1')} alt="" className="absolute inset-0 h-full w-full object-cover object-[50%_25%]" />
      <div className="absolute inset-0 bg-gradient-to-b from-black/30 via-black/20 to-black/75" />
      <div className="absolute left-4 top-4 grid h-10 w-10 place-items-center rounded-full border-2 border-white/80 bg-lp-wine font-display text-sm text-white">LL</div>
      <div className={`absolute inset-x-0 bottom-8 text-center text-white transition-opacity duration-500 ${ask ? 'opacity-30' : 'opacity-100'}`}>
        <p className="text-[11px] uppercase tracking-[0.3em] text-white/80">The wedding of</p>
        <p className="mt-1 font-display text-[38px] leading-none md:text-[48px]">Ananya <span className="text-[#C6A15B]">&amp;</span> Rohan</p>
        <p className="mt-2 text-[12px] text-white/70">Photos by Lens &amp; Light Studio</p>
      </div>
      {/* Find-me card */}
      <div className={`absolute left-1/2 top-1/2 w-[86%] max-w-[360px] -translate-x-1/2 rounded-2xl bg-white p-5 shadow-2xl transition-all duration-500 ${ask ? '-translate-y-1/2 opacity-100' : '-translate-y-[40%] opacity-0'}`}>
        {!found ? (
          <div className="text-center">
            <p className="flex items-center justify-center gap-1.5 text-[15px] font-bold text-lp-ink"><ScanFace size={17} className="text-lp-wine" /> Find your photos</p>
            <p className="mt-1 text-[12px] text-lp-muted">Take a quick selfie and we'll find every photo you're in.</p>
            <div className="relative mx-auto mt-4 h-32 w-32">
              <div className="absolute inset-0 overflow-hidden rounded-full">
                {/* Selfie: the Haldi bride's face, zoomed in */}
                <div className="h-full w-full bg-no-repeat" style={{ backgroundImage: `url(${img('tile-2')})`, backgroundSize: '230%', backgroundPosition: '60.6% 0.5%' }} />
              </div>
              <div className="ma-demo-spin absolute -inset-1.5 rounded-full border-2 border-dashed border-lp-wine/70" />
            </div>
            <p className="mt-3 font-mono text-[11px] text-lp-muted">Matching your face…</p>
          </div>
        ) : (
          <div>
            <p className="flex items-center gap-1.5 text-[15px] font-bold text-lp-ink"><Images size={17} className="text-lp-wine" /> {n} photos found</p>
            <p className="mt-0.5 text-[12px] text-lp-muted">From Haldi, Wedding and Reception</p>
            <div className="mt-3 grid grid-cols-3 gap-1.5">
              {FOUND.map((f, i) => (
                <div key={f} className="ma-demo-in aspect-square overflow-hidden rounded-md" style={{ animationDelay: `${i * 110}ms` }}>
                  <img src={img(f)} alt="" className="h-full w-full object-cover" />
                </div>
              ))}
            </div>
            <span className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-full bg-lp-wine py-2 text-[12px] font-semibold text-white">Download all</span>
          </div>
        )}
      </div>
    </div>
  );
}

const SCENES = { create: CreateScene, upload: UploadScene, faces: FacesScene, share: ShareScene, guest: GuestScene };

// ---- frame ---------------------------------------------------------------
function Sidebar({ step }) {
  const items = [
    ['Events', Images, ['create', 'upload']], ['Faces', ScanFace, ['faces']], ['Share', Share2, ['share']], ['Studio settings', Settings, []],
  ];
  return (
    <aside className="hidden w-52 shrink-0 flex-col border-r border-lp-line bg-lp-warm p-4 md:flex">
      <div className="flex items-center gap-2.5">
        <span className="grid h-9 w-9 place-items-center rounded-full bg-lp-wine font-display text-sm text-white">LL</span>
        <div className="leading-tight"><p className="text-[13px] font-bold text-lp-ink">Lens &amp; Light</p><p className="text-[10px] text-lp-muted">Studio console</p></div>
      </div>
      <p className="mt-6 font-mono text-[9px] uppercase tracking-[0.2em] text-lp-muted">Workspace</p>
      <nav className="mt-2 space-y-1">
        {items.map(([label, Icon, on]) => (
          <span key={label} className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] ${on.includes(step) ? 'bg-white font-semibold text-lp-ink shadow-sm' : 'text-lp-text'}`}>
            <Icon size={15} /> {label}
          </span>
        ))}
      </nav>
      <p className="mt-auto text-[10px] text-lp-muted">Powered by <b className="text-lp-ink">Mad Album</b></p>
    </aside>
  );
}

export default function ProductDemo() {
  const [i, setI] = useState(0);
  const [run, setRun] = useState(0); // bumps to restart a scene on click
  const [visible, setVisible] = useState(false);
  const ref = useRef(null);
  const step = STEPS[i];
  const Scene = SCENES[step.id];

  useEffect(() => {
    const el = ref.current;
    if (!el || !('IntersectionObserver' in window)) { setVisible(true); return undefined; }
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.25 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!visible || reduced()) return undefined;
    const t = setTimeout(() => setI((x) => (x + 1) % STEPS.length), step.ms);
    return () => clearTimeout(t);
  }, [i, run, visible, step.ms]);

  const go = (k) => { setI(k); setRun((r) => r + 1); };

  return (
    <div ref={ref}>
      <div className="overflow-hidden rounded-2xl border border-lp-line bg-white shadow-[0_30px_80px_-30px_rgba(12,10,9,0.35)]">
        <div className="flex items-center gap-3 border-b border-lp-line bg-lp-warm px-4 py-2.5">
          <span className="flex gap-1.5"><i className="h-3 w-3 rounded-full bg-[#ff5f57]" /><i className="h-3 w-3 rounded-full bg-[#febc2e]" /><i className="h-3 w-3 rounded-full bg-[#28c840]" /></span>
          <span className="mx-auto flex min-w-0 items-center gap-1.5 truncate rounded-md border border-lp-line bg-white px-3 py-1 font-mono text-[11px] text-lp-muted">
            <span className="text-[9px]">🔒</span><span className="truncate">{step.url}</span>
          </span>
          <span className="hidden w-[52px] sm:block" />
        </div>
        <div className="relative flex h-[480px] md:h-[500px]">
          {step.id !== 'guest' && <Sidebar step={step.id} />}
          <main className={`relative min-w-0 flex-1 overflow-hidden ${step.id === 'guest' ? '' : 'p-5 md:p-7'}`}>
            {step.id !== 'guest' && (
              <div className="mb-5 flex items-center gap-3">
                <span className="flex h-9 flex-1 items-center gap-2 rounded-lg border border-lp-line px-3 text-[12px] text-lp-muted"><Search size={14} /> Search events…</span>
                <span className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-lp-ink px-3.5 text-[12px] font-semibold text-white"><Upload size={14} /> <span className="hidden sm:inline">New event</span></span>
              </div>
            )}
            <div key={`${step.id}-${run}`} className="ma-demo-scene">
              <Scene />
            </div>
          </main>
        </div>
      </div>
      {/* Step chips */}
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        {STEPS.map((s, k) => (
          <button key={s.id} type="button" onClick={() => go(k)}
            className={`relative overflow-hidden rounded-full border px-4 py-2 text-[13px] font-semibold transition ${k === i ? 'border-lp-wine text-lp-wine' : 'border-lp-line text-lp-muted hover:text-lp-ink'}`}>
            {k === i && visible && !reduced() && (
              <span key={`${s.id}-${run}`} className="ma-demo-progress absolute inset-y-0 left-0 bg-lp-wine/10" style={{ animationDuration: `${s.ms}ms` }} />
            )}
            <span className="relative">{k + 1}. {s.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
