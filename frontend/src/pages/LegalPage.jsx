import { useEffect } from 'react';
import MadAlbumLogo from '../components/brand/MadAlbumLogo';
import { BUSINESS, LEGAL, LEGAL_LINKS, UPDATED } from '../content/legal';

// **bold** and [label](url) inside policy text
function Rich({ text }) {
  return text.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/).map((part, i) => {
    if (part.startsWith('**')) return <strong key={i} className="font-semibold text-lp-ink">{part.slice(2, -2)}</strong>;
    const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (link) return <a key={i} href={link[2]} className="break-words font-medium text-lp-wine underline underline-offset-2">{link[1]}</a>;
    return part;
  });
}

const idOf = (heading) => heading.toLowerCase().replace(/[^a-z0-9]+/g, '-');

export default function LegalPage({ path }) {
  const page = LEGAL[path];

  useEffect(() => {
    document.title = `${page.title} | Mad Album`;
    if (window.location.hash) document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
  }, [page]);

  return (
    <div className="min-h-[100svh] bg-lp-bg font-sans text-lp-ink antialiased">
      <header className="border-b border-lp-line">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4">
          <a href="/" aria-label="Mad Album home"><MadAlbumLogo className="h-7" /></a>
          <a href="/" className="text-sm font-semibold hover:text-lp-wine">Back to home</a>
        </div>
      </header>

      <div className="mx-auto grid max-w-5xl gap-10 px-5 py-10 md:grid-cols-[13rem_1fr] md:py-14">
        <nav aria-label="Policies" className="order-2 border-t border-lp-line pt-6 md:order-none md:border-0 md:pt-2">
          <ul className="space-y-1 text-sm md:sticky md:top-8">
            {LEGAL_LINKS.map(([label, href]) => (
              <li key={href}>
                <a href={href} aria-current={href === path ? 'page' : undefined}
                  className={`block rounded-lg px-3 py-2 ${href === path ? 'bg-lp-stone font-semibold text-lp-ink' : 'text-lp-muted hover:text-lp-ink'}`}>
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <main className="max-w-[42rem] break-words">
          <h1 className="font-garamond text-[2.6rem] font-medium leading-tight md:text-[3.2rem]">{page.title}</h1>
          <p className="mt-3 text-lg text-lp-text">{page.intro}</p>
          <p className="mt-3 text-sm text-lp-muted">Last updated: {UPDATED}</p>
          {page.sections.map(([heading, blocks]) => (
            <section key={heading} id={idOf(heading)} className="mt-9 scroll-mt-6">
              <h2 className="text-xl font-bold">{heading}</h2>
              {blocks.map((b, i) => (Array.isArray(b) ? (
                <ul key={i} className="mt-3 list-disc space-y-2 pl-5 leading-relaxed text-lp-text">
                  {b.map((t) => <li key={t}><Rich text={t} /></li>)}
                </ul>
              ) : (
                <p key={i} className="mt-3 leading-relaxed text-lp-text"><Rich text={b} /></p>
              )))}
            </section>
          ))}
        </main>
      </div>

      <footer className="border-t border-lp-line px-5 py-6 text-center text-xs text-lp-muted">
        © {new Date().getFullYear()} {BUSINESS.name}, Hyderabad
      </footer>
    </div>
  );
}
