import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight, BookOpen, Check, Download, Images, Link2, Mail, Menu, MessageCircle, Minus, Palette,
  Camera, Heart, Phone, Plus, QrCode, ScanFace, ShieldCheck, Sparkles, Upload, X,
} from 'lucide-react';
import MadAlbumLogo from '../components/brand/MadAlbumLogo';
import { MAD_ALBUM, THEME_PRESETS } from '../config/studio';

// ---- Contact -------------------------------------------------------------
const OWNER = 'Madhu Kunchala';
const PHONE_DISPLAY = '+91 70956 82464';
const PHONE_TEL = 'tel:+917095682464';
const wa = (text) => `https://wa.me/917095682464?text=${encodeURIComponent(text)}`;
const WA_DEMO = wa('Hi Madhu, I run a photo studio and would like a demo of Mad Album.');

// ---- Content -------------------------------------------------------------
const STEPS = [
  { icon: Upload, title: 'Upload by chapter', text: 'Drop in Haldi, Mehendi, Wedding and Reception photos. Each becomes its own chapter.' },
  { icon: ScanFace, title: 'Faces are matched', text: 'Mad Album reads every face in the album in the background, so guests can search by selfie.' },
  { icon: Link2, title: 'Share one link', text: 'Send the album link or QR code on WhatsApp. No app or sign-up for anyone.' },
  { icon: Images, title: 'Guests find themselves', text: 'Each guest takes a selfie and sees every photo they are in, ready to download.' },
];

const FEATURES = [
  { icon: ScanFace, title: '"Find me" with a selfie', text: 'Guests skip scrolling through thousands of photos. One selfie, all their photos.' },
  { icon: Palette, title: 'Your brand on every album', text: 'Your studio name, logo, colours and contact buttons. Mad Album stays in the background.' },
  { icon: BookOpen, title: 'Albums in chapters', text: 'Clients browse the wedding like a story, function by function.' },
  { icon: Download, title: 'Full-quality downloads', text: 'One photo, a chapter or the full album, straight to the phone.' },
  { icon: QrCode, title: 'QR codes for the venue', text: 'Print the QR on a standee so guests open the album on the spot.' },
  { icon: ShieldCheck, title: 'Private by default', text: 'Each album has its own link and password option. Only people you share it with get in.' },
];

const COMPARE = [
  ['Your studio name, logo and colours', true, false],
  ['Guests find their photos with a selfie', true, false],
  ['Chapters for each function', true, 'Folders only'],
  ['Opens beautifully on any phone', true, 'Basic file list'],
  ['QR code for the venue', true, false],
  ['Your WhatsApp and Instagram buttons on the album', true, false],
];

const PLANS = [
  {
    name: 'Single', price: '₹999', per: 'one-time',
    pitch: 'Try it on one wedding.',
    items: ['1 event ID for 12 months', '5,000 photo uploads', 'Selfie search for guests', 'Your branding and colours'],
  },
  {
    name: 'Studio', price: '₹5,999', per: 'per year', popular: true,
    pitch: 'For studios shooting every month.',
    items: ['5 event IDs, 12 months each', '40,000 photo uploads, shared', 'Rename and reuse IDs for new clients', 'Everything in Single'],
  },
  {
    name: 'Pro', price: '₹11,999', per: 'per year',
    pitch: 'For busy studios in wedding season.',
    items: ['15 event IDs, 12 months each', '1,20,000 photo uploads, shared', 'Priority WhatsApp support', 'Everything in Studio'],
  },
];

const FAQ = [
  ['What is an event ID?', 'An event ID is one album slot. It stays active for 12 months from purchase. You can rename it and create a new link to use it for another client within those 12 months.'],
  ['How are photos counted?', 'Every photo you upload counts towards your plan, including photos you delete later. On Studio and Pro, the upload count is shared across all your event IDs, so a big wedding simply uses more of it.'],
  ['What happens when I reuse an event ID for a new client?', 'The old link stops working, the previous client\'s photos and face data are removed, and you get a fresh link for the new client. Download anything you want to keep before you reuse it.'],
  ['What happens after 12 months?', 'The album closes. We remind you before that so you or your client can download the photos. You can also renew the event ID.'],
  ['Do guests need to install an app?', 'No. The album opens in any phone browser from a link or QR code.'],
  ['Can I run out of uploads mid-season?', 'Add 10,000 more uploads any time for ₹699. They stay valid until your plan renews.'],
];

// ---- Photos --------------------------------------------------------------
// Drop photos into frontend/public/landing/ with these names (see the README
// there). Any slot without a photo keeps the drawn placeholder look.
// Bump PHOTOS_VERSION whenever the photos change, so browsers fetch the new ones
const PHOTOS_VERSION = '2026-12-16b';
const L = (name) => `/landing/${name}?v=${PHOTOS_VERSION}`;
const COVER_HERO = L('cover-1.jpg');
const COVER_BRAND = L('cover-2.jpg');
const TILES = [1, 2, 3, 4, 5, 6].map((n) => L(`tile-${n}.jpg`));
const GALLERY = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => L(`gallery-${n}.jpg`));

// An <img> that quietly disappears if the file isn't there
function Photo({ src, className = '', alt = '', onMissing, onFound, eager = false }) {
  const [ok, setOk] = useState(true);
  if (!ok) return null;
  return (
    <img src={src} alt={alt} loading={eager ? 'eager' : 'lazy'} decoding="async" className={className}
      onLoad={(e) => onFound?.(e.currentTarget)} onError={() => { setOk(false); onMissing?.(); }} />
  );
}

// Photo wall; hidden until at least 3 photos load. Portrait photos take two
// rows and landscape photos one, so the grid packs evenly.
function PhotoStrip() {
  const [shape, setShape] = useState({});
  const found = Object.keys(shape).length;
  return (
    <section className={found >= 3 ? 'py-20' : 'hidden'}>
      <div className="mx-auto max-w-6xl px-5">
        <SectionTitle eyebrow="Every function" title="Haldi to reception, beautifully delivered" text="Every chapter of the wedding in one album, in the studio's own look." />
        <div className="mt-12 grid grid-flow-dense grid-cols-2 auto-rows-[130px] gap-3 sm:auto-rows-[170px] md:grid-cols-4">
          {GALLERY.map((src) => (
            <div key={src} className={`overflow-hidden rounded-2xl bg-lp-stone ${!shape[src] ? 'hidden' : shape[src] === 'tall' ? 'row-span-2' : ''}`}>
              <Photo src={src} eager
                onFound={(img) => setShape((m) => ({ ...m, [src]: img.naturalHeight > img.naturalWidth ? 'tall' : 'wide' }))}
                className="h-full w-full object-cover transition duration-700 hover:scale-105" />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

// ---- Pieces --------------------------------------------------------------
// Fades its children in when they scroll into view
function Reveal({ children, delay = 0, className = '', as: Tag = 'div' }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    if (!('IntersectionObserver' in window)) { el.classList.add('is-visible'); return undefined; }
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { el.classList.add('is-visible'); io.disconnect(); }
    }, { threshold: 0.15, rootMargin: '0px 0px -40px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <Tag ref={ref} className={`reveal ${className}`} style={{ transitionDelay: `${delay}ms` }}>{children}</Tag>;
}

// Counts up to `to` every few seconds, in step with the scan animation
function useScanCount(to = 48, period = 3200) {
  const [n, setN] = useState(to);
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;
    let raf; let start;
    const tick = (t) => {
      if (start === undefined) start = t;
      const p = ((t - start) % period) / period;
      setN(Math.round(to * Math.min(1, Math.max(0, (p - 0.3) / 0.45))));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, period]);
  return n;
}

const MARQUEE = [
  [Heart, 'Weddings'], [Sparkles, 'Haldi & Mehendi'], [Camera, 'Pre-wedding shoots'], [Heart, 'Engagements'],
  [Sparkles, 'Receptions'], [Camera, 'Birthdays'], [Heart, 'Baby showers'], [Sparkles, 'Corporate events'],
];
function Eyebrow({ children, light }) {
  return (
    <p className={`inline-block rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] ${light ? 'bg-white/10 text-white/75' : 'bg-lp-stone text-lp-wine'}`}>
      {children}
    </p>
  );
}

function SectionTitle({ eyebrow, title, text, light }) {
  return (
    <Reveal className="mx-auto max-w-2xl text-center">
      <Eyebrow light={light}>{eyebrow}</Eyebrow>
      <h2 className={`mt-4 font-garamond text-[2.3rem] font-normal leading-tight md:text-[3rem] ${light ? 'text-white' : ''}`}>{title}</h2>
      {text && <p className={`mt-4 text-[16px] leading-relaxed ${light ? 'text-white/65' : 'text-lp-ink/60'}`}>{text}</p>}
    </Reveal>
  );
}

// A phone showing a client album, in the given theme
function PhoneAlbum({ theme, studio = 'Lens & Light', couple = ['Ananya', 'Rohan'], onDark = false, scanning = false, cover }) {
  const fade = { transition: 'background .6s ease, color .6s ease, border-color .6s ease' };
  const { ink, accent, paper } = theme;
  const tiles = ['#c9b8a6', '#9fb3a8', '#d8c3b5', '#a9a2b8', '#c7a98f', '#b7c4cf'];
  return (
    <div className={`relative mx-auto w-[260px] rounded-[2.6rem] p-2.5 shadow-[0_40px_80px_-20px_rgba(11,26,51,0.45)] ${onDark ? 'bg-[#2a2624] ring-1 ring-white/15' : 'bg-lp-ink'}`}>
      <div className="overflow-hidden rounded-[2.1rem]" style={{ background: paper, ...fade }}>
        <div className="relative h-[250px] overflow-hidden" style={{ background: ink, ...fade }}>
          <div className="absolute inset-0" style={{ background: `linear-gradient(160deg, ${accent}66, transparent 70%)`, ...fade }} />
          {cover && <Photo src={cover} className="absolute inset-0 h-full w-full object-cover object-[50%_22%]" />}
          {cover && <div className="absolute inset-0 bg-gradient-to-b from-black/10 via-black/10 to-black/70" />}
          <div className="absolute -left-10 top-6 h-40 w-40 rounded-full bg-white/25 blur-2xl" />
          <div className="absolute -right-8 bottom-10 h-36 w-36 rounded-full blur-2xl" style={{ background: `${accent}88`, ...fade }} />
          <div className="absolute left-3.5 top-3.5 z-10 grid h-9 w-9 place-items-center rounded-full border-2 border-white/80 font-display text-xs text-white shadow-md" style={{ background: ink, ...fade }}>
            {studio.split(/\s+/).filter((w) => /[a-z]/i.test(w)).slice(0, 2).map((w) => w[0]).join('')}
          </div>
          <div className="absolute inset-x-0 bottom-6 text-center text-white">
            <p className="text-[10px] uppercase tracking-[0.25em] text-white/75">The wedding of</p>
            <p className="mt-1 font-display text-[30px] leading-none">{couple[0]} <span style={{ color: accent }}>&amp;</span> {couple[1]}</p>
            <div className="mx-auto mt-4 flex w-fit gap-2">
              <span className="rounded-full bg-white px-3 py-1.5 text-[10px] font-semibold" style={{ color: ink }}>Open album</span>
              <span className="flex items-center gap-1 rounded-full border border-white/50 px-3 py-1.5 text-[10px] font-semibold"><ScanFace size={11} /> Find me</span>
            </div>
          </div>
        </div>
        <div className="flex gap-3 px-4 pt-3 text-[10px] font-semibold" style={{ color: ink }}>
          <span className="border-b-2 pb-1" style={{ borderColor: accent }}>All</span>
          <span className="opacity-50">Haldi</span><span className="opacity-50">Wedding</span><span className="opacity-50">Reception</span>
        </div>
        <div className="relative grid grid-cols-3 gap-1 overflow-hidden p-3">
          {tiles.map((c, i) => (
            <div key={i} className={`relative aspect-square overflow-hidden rounded-md ${scanning && [0, 2, 4].includes(i) ? 'ma-match' : ''}`}
              style={{ background: `linear-gradient(135deg, ${c}, ${ink}33)`, animationDelay: `${i * 80}ms`, ...fade }}>
              <Photo src={TILES[i]} className="absolute inset-0 h-full w-full object-cover" />
            </div>
          ))}
          {scanning && <div className="ma-scanline" />}
        </div>
        <p className="pb-3 text-center text-[9px]" style={{ color: `${ink}99` }}>Photos by {studio} Studio</p>
      </div>
    </div>
  );
}

// ---- Page ----------------------------------------------------------------
export default function LandingPage() {
  const [theme, setTheme] = useState(THEME_PRESETS[1]);
  const [open, setOpen] = useState(0);
  const [menu, setMenu] = useState(false);
  useEffect(() => { document.title = 'Mad Album | Branded wedding albums for photo studios'; }, []);

  const found = useScanCount(48);
  const nav = [['How it works', '#how'], ['Features', '#features'], ['Pricing', '#pricing'], ['FAQ', '#faq'], ['Contact', '#contact']];

  return (
    <div className="min-h-[100svh] scroll-smooth bg-lp-bg font-sans text-lp-ink antialiased">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-lp-line bg-lp-bg/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3.5">
          <a href="/" aria-label="Mad Album home"><MadAlbumLogo className="h-7" /></a>
          <nav className="hidden items-center gap-7 text-sm font-medium text-lp-ink/70 md:flex">
            {nav.map(([label, href]) => <a key={href} href={href} className="hover:text-lp-wine">{label}</a>)}
          </nav>
          <div className="flex items-center gap-2">
            <a href="/login" className="hidden rounded-full px-3 py-2 text-sm font-semibold hover:bg-lp-stone sm:block">Sign in</a>
            <a href={WA_DEMO} target="_blank" rel="noreferrer" className="rounded-full bg-lp-ink px-4 py-2 text-sm font-semibold text-white hover:bg-lp-ink2">Book a demo</a>
            <button onClick={() => setMenu(!menu)} className="rounded-lg p-2 hover:bg-lp-stone md:hidden" aria-label="Menu">
              {menu ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>
        {menu && (
          <nav className="border-t border-lp-line px-5 py-3 md:hidden">
            {[...nav, ['Sign in', '/login']].map(([label, href]) => (
              <a key={href} href={href} onClick={() => setMenu(false)} className="block py-2.5 text-[15px] font-medium">{label}</a>
            ))}
          </nav>
        )}
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="absolute -top-40 left-1/2 h-[36rem] w-[70rem] -translate-x-1/2 rounded-full bg-gradient-to-r from-lp-stone via-lp-warm to-transparent blur-3xl" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-14 px-5 pb-20 pt-14 md:grid-cols-[1.15fr_1fr] md:pt-20">
          <Reveal className="text-center md:text-left">
            <Eyebrow>For wedding photo studios</Eyebrow>
            <h1 className="mt-5 font-garamond text-[2.9rem] font-normal leading-[1.04] tracking-[-0.01em] md:text-[4.1rem]">
              Every guest finds their photos with{' '}
              <span className="italic text-lp-wine">one selfie</span>
            </h1>
            <p className="mx-auto mt-6 max-w-xl text-[17px] leading-relaxed text-lp-ink/65 md:mx-0">
              Mad Album turns each wedding into an online album in your studio's name, logo and colours. Share one link; guests take a selfie and download every photo they're in.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3 md:justify-start">
              <a href={WA_DEMO} target="_blank" rel="noreferrer" className="flex items-center gap-2 rounded-full bg-lp-wine px-6 py-3.5 text-sm font-bold text-white transition hover:-translate-y-0.5 hover:bg-lp-wine2">
                <MessageCircle size={17} /> Book a free demo
              </a>
              <a href="#pricing" className="flex items-center gap-2 rounded-full border border-lp-line2 bg-white px-6 py-3.5 text-sm font-semibold hover:bg-lp-stone">
                See pricing <ArrowRight size={16} />
              </a>
            </div>
            <p className="mt-6 text-[13px] text-lp-ink/50">Built in Hyderabad by MadTech Solutions · No app needed for guests</p>
          </Reveal>

          <div className="relative">
            <div className="ma-bob"><PhoneAlbum theme={THEME_PRESETS[1]} scanning cover={COVER_HERO} /></div>
            <div className="ma-bob-slow absolute -left-2 top-16 hidden w-48 rounded-2xl border border-lp-line bg-white p-3.5 shadow-soft-xl sm:block md:-left-6">
              <div className="flex items-center gap-2.5">
                <span className="grid h-9 w-9 place-items-center rounded-full bg-lp-stone text-lp-wine"><ScanFace size={18} /></span>
                <div><p className="text-[13px] font-bold tabular-nums">{found} photos found</p><p className="text-[11px] text-lp-ink/50">from one selfie</p></div>
              </div>
            </div>
            <div className="ma-bob absolute -right-2 bottom-20 hidden rounded-2xl border border-lp-line bg-white p-3 shadow-soft-xl sm:block md:-right-4">
              <p className="text-[11px] font-semibold text-lp-ink/50">Studio colours</p>
              <div className="mt-2 flex gap-1.5">
                {THEME_PRESETS.slice(0, 5).map((t) => <span key={t.id} className="h-5 w-5 rounded-full border border-black/5" style={{ background: t.ink }} />)}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Event types strip */}
      <div className="overflow-hidden border-y border-lp-line bg-white py-4">
        <div className="ma-marquee flex w-max gap-10 pr-10">
          {[...MARQUEE, ...MARQUEE].map(([Icon, label], i) => (
            <span key={i} className="flex items-center gap-2.5 whitespace-nowrap text-[15px] font-semibold text-lp-ink/55">
              <Icon size={16} className="text-lp-muted" /> {label}
            </span>
          ))}
        </div>
      </div>

      {/* How it works */}
      <section id="how" className="scroll-mt-20 bg-lp-warm py-20">
        <div className="mx-auto max-w-6xl px-5">
          <SectionTitle eyebrow="How it works" title="From camera to every guest's phone" text="Four steps, and the selfie search runs on its own." />
          <div className="mt-12 grid gap-5 md:grid-cols-4">
            {STEPS.map((s, i) => (
              <Reveal key={s.title} delay={i * 110} className="rounded-2xl border border-lp-line bg-white p-6 shadow-soft transition duration-300 hover:-translate-y-1 hover:shadow-soft-lg">
                <div className="flex items-center justify-between">
                  <span className="grid h-11 w-11 place-items-center rounded-xl bg-lp-wine text-white"><s.icon size={20} /></span>
                  <span className="text-3xl font-bold text-lp-ink/10">0{i + 1}</span>
                </div>
                <h3 className="mt-5 text-[17px] font-bold">{s.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-lp-ink/60">{s.text}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="scroll-mt-20 py-20">
        <div className="mx-auto max-w-6xl px-5">
          <SectionTitle eyebrow="Features" title="Everything a wedding album needs" />
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f, i) => (
              <Reveal key={f.title} delay={(i % 3) * 100} className="group rounded-2xl border border-lp-line bg-white p-6 transition duration-300 hover:-translate-y-0.5 hover:border-lp-wine/25 hover:shadow-soft-lg">
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-lp-stone text-lp-wine transition group-hover:bg-lp-wine group-hover:text-white"><f.icon size={20} /></span>
                <h3 className="mt-5 text-[17px] font-bold">{f.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-lp-ink/60">{f.text}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <PhotoStrip />

      {/* Your brand */}
      <section className="bg-lp-ink py-20 text-white">
        <div className="mx-auto grid max-w-6xl items-center gap-14 px-5 md:grid-cols-2">
          <Reveal>
            <Eyebrow light>Your brand</Eyebrow>
            <h2 className="mt-4 font-garamond text-[2.3rem] font-normal leading-tight md:text-[3rem]">Your studio's album, not ours</h2>
            <p className="mt-4 max-w-md text-[16px] leading-relaxed text-white/65">
              Pick a look or set your own colours. Your logo, name, WhatsApp and Instagram appear on every album you share. Try it:
            </p>
            <div className="mt-7 flex flex-wrap gap-2.5">
              {THEME_PRESETS.map((t) => (
                <button key={t.id} onClick={() => setTheme(t)}
                  className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-sm font-semibold transition ${theme.id === t.id ? 'border-lp-line2 bg-white/10' : 'border-white/15 hover:border-white/40'}`}>
                  <span className="flex -space-x-1">
                    <span className="h-4 w-4 rounded-full border border-white/40" style={{ background: t.ink }} />
                    <span className="h-4 w-4 rounded-full border border-white/40" style={{ background: t.accent }} />
                  </span>
                  {t.label}
                </button>
              ))}
            </div>
          </Reveal>
          <PhoneAlbum theme={theme} studio="Lens & Light" couple={['Priya', 'Arjun']} onDark cover={COVER_BRAND} />
        </div>
      </section>

      {/* Compare */}
      <section className="py-20">
        <div className="mx-auto max-w-4xl px-5">
          <SectionTitle eyebrow="Why switch" title="Better than a Drive link" text="Most studios still send a folder link. Here's what your clients get instead." />
          <Reveal className="mt-10 overflow-hidden rounded-2xl border border-lp-line bg-white">
            <div className="grid grid-cols-[1fr_7rem_7rem] bg-lp-stone/70 px-5 py-3.5 text-[13px] font-bold sm:grid-cols-[1fr_9rem_9rem]">
              <span />
              <span className="text-center text-lp-wine">Mad Album</span>
              <span className="text-center text-lp-ink/50">Drive link</span>
            </div>
            {COMPARE.map(([label, a, b]) => (
              <div key={label} className="grid grid-cols-[1fr_7rem_7rem] items-center border-t border-lp-line px-5 py-3.5 text-sm sm:grid-cols-[1fr_9rem_9rem]">
                <span>{label}</span>
                <span className="flex justify-center">{a === true ? <Check className="text-lp-wine" size={18} /> : a}</span>
                <span className="flex justify-center text-center text-[12px] text-lp-ink/45">{b === false ? <Minus size={18} /> : b}</span>
              </div>
            ))}
          </Reveal>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="scroll-mt-20 bg-lp-warm py-20">
        <div className="mx-auto max-w-6xl px-5">
          <SectionTitle eyebrow="Pricing" title="Simple plans for every studio" text="Each event ID is one album, active for 12 months. Rename it and make a new link for your next client whenever you like." />
          <div className="mt-12 grid gap-5 lg:grid-cols-3">
            {PLANS.map((p, i) => (
              <Reveal key={p.name} delay={i * 110} className={`relative flex flex-col rounded-3xl p-7 transition duration-300 hover:-translate-y-1 ${p.popular ? 'bg-lp-ink text-white shadow-soft-xl lg:-my-3 lg:py-10' : 'border border-lp-line bg-white shadow-soft'}`}>
                {p.popular && <span className="absolute -top-3 left-7 rounded-full bg-lp-wine px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-white">Most popular</span>}
                <h3 className="text-lg font-bold">{p.name}</h3>
                <p className={`mt-1 text-sm ${p.popular ? 'text-white/60' : 'text-lp-ink/55'}`}>{p.pitch}</p>
                <p className="mt-6 flex items-end gap-2">
                  <span className="font-garamond text-[2.9rem] font-medium leading-none">{p.price}</span>
                  <span className={`pb-1 text-sm ${p.popular ? 'text-white/60' : 'text-lp-ink/50'}`}>{p.per}</span>
                </p>
                <ul className="mt-7 flex-1 space-y-3 text-sm">
                  {p.items.map((it) => (
                    <li key={it} className="flex gap-2.5"><Check size={17} className={`mt-px shrink-0 ${p.popular ? 'text-lp-line2' : 'text-lp-wine'}`} />{it}</li>
                  ))}
                </ul>
                <a href={wa(`Hi Madhu, I'm interested in the Mad Album ${p.name} plan (${p.price}).`)} target="_blank" rel="noreferrer"
                  className={`mt-8 rounded-full py-3 text-center text-sm font-bold ${p.popular ? 'bg-lp-wine text-white hover:bg-lp-wine2' : 'border border-lp-line2 hover:bg-lp-stone'}`}>
                  Get {p.name}
                </a>
              </Reveal>
            ))}
          </div>
          <div className="mx-auto mt-10 flex max-w-3xl flex-col items-center justify-between gap-3 rounded-2xl border border-lp-line bg-white px-6 py-4 text-sm sm:flex-row">
            <span><b>Need more?</b> Add 10,000 photo uploads any time for <b>₹699</b>.</span>
            <span className="text-lp-ink/50">Prices plus GST as applicable.</span>
          </div>
          <p className="mx-auto mt-5 max-w-2xl text-center text-[13px] text-lp-ink/50">
            All plans include selfie search, your branding, chapters, full-quality downloads, QR codes and WhatsApp support.
          </p>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="scroll-mt-20 py-20">
        <div className="mx-auto max-w-3xl px-5">
          <SectionTitle eyebrow="FAQ" title="Questions studios ask" />
          <div className="mt-10 divide-y divide-lp-line rounded-2xl border border-lp-line bg-white">
            {FAQ.map(([q, a], i) => (
              <div key={q}>
                <button onClick={() => setOpen(open === i ? -1 : i)} className="flex w-full items-center justify-between gap-4 px-6 py-5 text-left text-[15px] font-semibold">
                  {q}
                  <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full bg-lp-stone text-lp-wine transition-transform duration-300 ${open === i ? 'rotate-180' : ''}`}>{open === i ? <Minus size={15} /> : <Plus size={15} />}</span>
                </button>
                <div className={`grid transition-all duration-300 ${open === i ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
                  <p className="-mt-1 overflow-hidden px-6 text-sm leading-relaxed text-lp-ink/60"><span className="block pb-5">{a}</span></p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Contact */}
      <section id="contact" className="scroll-mt-20 px-5 pb-20">
        <Reveal className="relative mx-auto max-w-6xl overflow-hidden rounded-[2rem] bg-gradient-to-br from-lp-ink to-lp-ink2 px-7 py-14 text-white md:px-14">
          <div className="absolute -right-20 -top-20 h-72 w-72 rounded-full bg-lp-wine/30 blur-3xl" />
          <div className="relative grid items-center gap-10 md:grid-cols-[1.2fr_1fr]">
            <div>
              <h2 className="font-garamond text-[2.3rem] font-normal leading-tight md:text-[2.9rem]">See Mad Album on one of your weddings</h2>
              <p className="mt-4 max-w-lg text-white/65">Send us a message and we'll set up your studio account and walk you through your first album.</p>
              <div className="mt-8 flex flex-wrap gap-3">
                <a href={WA_DEMO} target="_blank" rel="noreferrer" className="flex items-center gap-2 rounded-full bg-lp-wine px-6 py-3.5 text-sm font-bold hover:bg-lp-wine2">
                  <MessageCircle size={17} /> WhatsApp us
                </a>
                <a href={PHONE_TEL} className="flex items-center gap-2 rounded-full border border-white/20 px-6 py-3.5 text-sm font-semibold hover:bg-white/10">
                  <Phone size={16} /> Call {PHONE_DISPLAY}
                </a>
              </div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-6 backdrop-blur">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-lp-line2">Talk to the founder</p>
              <p className="mt-3 text-xl font-bold">{OWNER}</p>
              <p className="text-sm text-white/55">Founder, MadTech Solutions · Hyderabad</p>
              <div className="mt-5 space-y-3 text-sm">
                <a href={PHONE_TEL} className="flex items-center gap-3 hover:text-lp-line2"><Phone size={16} className="text-lp-line2" /> {PHONE_DISPLAY}</a>
                <a href={WA_DEMO} target="_blank" rel="noreferrer" className="flex items-center gap-3 hover:text-lp-line2"><MessageCircle size={16} className="text-lp-line2" /> WhatsApp {PHONE_DISPLAY}</a>
                <a href={`mailto:${MAD_ALBUM.email}?subject=Mad%20Album%20for%20my%20studio`} className="flex items-center gap-3 break-all hover:text-lp-line2"><Mail size={16} className="shrink-0 text-lp-line2" /> {MAD_ALBUM.email}</a>
              </div>
            </div>
          </div>
        </Reveal>
      </section>

      {/* Footer */}
      <footer className="bg-lp-ink text-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-8 px-5 py-12 md:flex-row md:items-start md:justify-between">
          <div>
            <MadAlbumLogo light className="h-7" />
            <p className="mt-3 max-w-xs text-sm text-white/50">Branded wedding albums with selfie search, for photo studios.</p>
          </div>
          <div className="grid grid-cols-2 gap-10 text-sm sm:grid-cols-3">
            <div className="space-y-2.5">
              <p className="font-semibold">Product</p>
              {nav.slice(0, 4).map(([l, h]) => <a key={h} href={h} className="block text-white/55 hover:text-white">{l}</a>)}
            </div>
            <div className="space-y-2.5">
              <p className="font-semibold">Studios</p>
              <a href="/login" className="block text-white/55 hover:text-white">Sign in</a>
              <a href={WA_DEMO} target="_blank" rel="noreferrer" className="block text-white/55 hover:text-white">Book a demo</a>
            </div>
            <div className="space-y-2.5">
              <p className="font-semibold">Contact</p>
              <p className="text-white/55">{OWNER}</p>
              <a href={PHONE_TEL} className="block text-white/55 hover:text-white">{PHONE_DISPLAY}</a>
            </div>
          </div>
        </div>
        <div className="border-t border-white/10">
          <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-5 py-5 text-xs text-white/40 sm:flex-row">
            <span>© {new Date().getFullYear()} MadTech Solutions, Hyderabad</span>
            <span className="flex items-center gap-2"><img src="/madtech-logo.png" alt="" className="h-5 rounded bg-white p-0.5" /> Make anything digital</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
