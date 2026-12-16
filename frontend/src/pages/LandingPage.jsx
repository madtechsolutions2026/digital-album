import { useEffect } from 'react';
import { ArrowRight, BookOpen, Download, Palette, ScanFace, Share2, Smartphone } from 'lucide-react';
import MadAlbumLogo from '../components/brand/MadAlbumLogo';
import { MAD_ALBUM } from '../config/studio';

const FEATURES = [
  { icon: BookOpen, title: 'Albums in chapters', text: 'Haldi, Mehendi, Wedding, Reception: upload by chapter and clients browse it like a story.' },
  { icon: ScanFace, title: '"Find me" with a selfie', text: 'Every guest takes one selfie and instantly sees every photo they appear in.' },
  { icon: Palette, title: 'Your brand, not ours', text: 'Your studio name, logo and colours on every album, with your WhatsApp and Instagram buttons.' },
  { icon: Share2, title: 'One link to share', text: 'Send a single link on WhatsApp. No app, no sign-up for your clients.' },
  { icon: Download, title: 'Full-quality downloads', text: 'Clients download single photos, a chapter or the whole album in one go.' },
  { icon: Smartphone, title: 'Made for phones', text: 'Fast, smooth albums on any phone, even with thousands of photos.' },
];

export default function LandingPage() {
  useEffect(() => { document.title = 'Mad Album | Wedding albums for photo studios'; }, []);
  const contact = `mailto:${MAD_ALBUM.email}?subject=Mad%20Album%20for%20my%20studio`;

  return (
    <div className="min-h-[100svh] bg-white font-sans text-mt-navy">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <MadAlbumLogo className="h-8" />
        <a href="/login" className="rounded-xl border border-mt-ink/15 px-4 py-2 text-sm font-semibold hover:bg-mt-mist">Studio sign in</a>
      </header>

      <section className="relative overflow-hidden">
        <div className="absolute left-1/2 top-0 h-[28rem] w-[60rem] -translate-x-1/2 rounded-full bg-gradient-to-r from-mt-blue/15 to-mt-sky/15 blur-3xl" />
        <div className="relative mx-auto max-w-4xl px-6 pb-20 pt-16 text-center md:pt-24">
          <p className="inline-block rounded-full bg-mt-mist px-3 py-1 text-xs font-bold uppercase tracking-wider text-mt-blue">For wedding photo studios</p>
          <h1 className="mt-6 text-[2.5rem] font-bold leading-[1.08] md:text-[3.6rem]">
            Deliver wedding photos your clients <span className="bg-gradient-to-r from-mt-blue to-mt-sky bg-clip-text text-transparent">love to open</span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-[17px] leading-relaxed text-mt-ink/65">
            Mad Album turns every wedding into a beautiful online album in your studio's brand, where each guest finds their own photos with one selfie.
          </p>
          <div className="mt-9 flex flex-wrap justify-center gap-3">
            <a href={contact} className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-mt-blue to-mt-sky px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-mt-blue/25 hover:brightness-110">
              Get Mad Album for your studio <ArrowRight size={16} />
            </a>
            <a href="/login" className="rounded-xl border border-mt-ink/15 px-6 py-3.5 text-sm font-semibold hover:bg-mt-mist">Sign in</a>
          </div>
        </div>
      </section>

      <section className="bg-mt-mist py-20">
        <div className="mx-auto grid max-w-6xl gap-5 px-6 md:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <div key={title} className="rounded-2xl bg-white p-6 ring-1 ring-mt-ink/5">
              <span className="grid h-11 w-11 place-items-center rounded-xl bg-gradient-to-br from-mt-blue to-mt-sky text-white"><Icon size={20} /></span>
              <h3 className="mt-5 text-[17px] font-bold">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-mt-ink/65">{text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-4xl px-6 py-20 text-center">
        <h2 className="text-3xl font-bold">How it works</h2>
        <div className="mt-10 grid gap-6 text-left md:grid-cols-3">
          {[['1', 'Upload', 'Create the event and drag in photos, chapter by chapter.'],
            ['2', 'Share', 'Send the album link to the couple on WhatsApp.'],
            ['3', 'Delight', 'Guests open it, tap "Find my photos" and get theirs in seconds.']].map(([n, t, d]) => (
            <div key={n} className="rounded-2xl border border-mt-ink/10 p-6">
              <span className="text-3xl font-bold text-mt-blue">{n}</span>
              <h3 className="mt-2 font-bold">{t}</h3>
              <p className="mt-1.5 text-sm text-mt-ink/65">{d}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="bg-mt-navy py-10 text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6">
          <div className="flex items-center gap-4">
            <img src="/madtech-logo.png" alt="MadTech Solutions" className="h-12 rounded-lg bg-white p-1.5" />
            <div className="text-sm">
              <p className="font-bold">Mad Album by {MAD_ALBUM.by}</p>
              <p className="text-white/60">{MAD_ALBUM.tagline} · Hyderabad</p>
            </div>
          </div>
          <a href={contact} className="text-sm font-semibold text-mt-sky">{MAD_ALBUM.email}</a>
        </div>
      </footer>
    </div>
  );
}
