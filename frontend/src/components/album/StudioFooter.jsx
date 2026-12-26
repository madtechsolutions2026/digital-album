import { useState } from 'react';
import { sized, sizedSet, fallbackTo } from '../../lib/media';
import { Phone, MessageCircle, Instagram, Mail, Globe } from 'lucide-react';
import { STUDIO } from '../../config/studio';
import { StudioMedallion } from './AlbumCover';
import { useReveal } from '../../lib/reveal';

const host = (url) => url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');

// The album's last page: one more look at the cover photo, then the studio
// and every way to reach them.
export default function StudioFooter({ album }) {
  const photoRef = useReveal();
  const textRef = useReveal();
  const [loaded, setLoaded] = useState(false);

  const contacts = [
    STUDIO.whatsapp && { href: `https://wa.me/${STUDIO.whatsapp}`, icon: MessageCircle, label: 'WhatsApp' },
    STUDIO.phone && { href: `tel:${STUDIO.phone.replace(/\s/g, '')}`, icon: Phone, label: 'Call' },
    STUDIO.email && { href: `mailto:${STUDIO.email}`, icon: Mail, label: 'Email' },
    STUDIO.instagram && { href: `https://www.instagram.com/${STUDIO.instagram}`, icon: Instagram, label: 'Instagram' },
  ].filter(Boolean);

  const contactUrl = STUDIO.contactPage || STUDIO.website;

  return (
    <footer id="studio" className="mt-20 md:mt-28 pb-32 md:pb-20 px-5 border-t border-kumkum/10 bg-gradient-to-b from-porcelain to-blush/50">
      <div className="mx-auto max-w-3xl pt-14 md:pt-20 text-center">
        {album?.cover_photo && (
          <div ref={photoRef} className="reveal mx-auto w-fit">
            <img
              src={sized(album.cover_photo, 2048)}
              onError={fallbackTo(album.cover_photo)}
              alt=""
              loading="lazy"
              onLoad={() => setLoaded(true)}
              className={`block max-h-[68vh] w-auto max-w-full mx-auto rounded-2xl shadow-[0_28px_60px_-30px_rgba(30,24,19,0.55)] transition-opacity duration-700 ${loaded ? 'opacity-100' : 'opacity-0'}`}
            />
          </div>
        )}

        <div ref={textRef} className="reveal flex flex-col items-center" style={{ '--i': 1 }}>
          <StudioMedallion size="lg" className="mt-12 md:mt-16" />
          <p className="mt-6 text-album/55 text-sm">Photographed and curated by</p>
          <p className="font-bodoni text-[2.2rem] md:text-[2.8rem] leading-tight mt-1">{STUDIO.name}</p>
          <p className="text-album/60 text-sm mt-1">{STUDIO.tagline}</p>

          <p className="mt-8 font-bodoni text-[1.35rem] md:text-[1.6rem] leading-snug max-w-md">
            Planning another celebration? We would love to hear about it.
          </p>

          {contactUrl && (
            <div className="mt-7 w-full max-w-sm flex flex-col sm:flex-row gap-3">
              <a
                href={contactUrl}
                target="_blank"
                rel="noreferrer"
                className="album-focus w-full sm:flex-1 h-12 shrink-0 rounded-full bg-kumkum text-porcelain font-medium inline-flex items-center justify-center hover:bg-wine active:scale-[0.98] transition"
              >
                Contact {STUDIO.name}
              </a>
              {STUDIO.website && (
                <a
                  href={STUDIO.website}
                  target="_blank"
                  rel="noreferrer"
                  className="album-focus w-full sm:flex-1 h-12 shrink-0 rounded-full border border-kumkum/25 text-kumkum font-medium inline-flex items-center justify-center gap-2 hover:border-marigold active:scale-[0.98] transition"
                >
                  <Globe className="w-4 h-4" /> Visit website
                </a>
              )}
            </div>
          )}

          {contacts.length > 0 && (
            <div className="mt-8 flex justify-center gap-5 md:gap-7">
              {contacts.map(({ href, icon: Icon, label }) => (
                <a
                  key={label}
                  href={href}
                  target={href.startsWith('http') ? '_blank' : undefined}
                  rel="noreferrer"
                  className="album-focus group flex flex-col items-center gap-1.5"
                >
                  <span className="w-12 h-12 rounded-full bg-white ring-1 ring-kumkum/10 text-kumkum flex items-center justify-center group-hover:ring-marigold group-active:scale-95 transition">
                    <Icon className="w-5 h-5" />
                  </span>
                  <span className="text-[0.75rem] text-album/60">{label}</span>
                </a>
              ))}
            </div>
          )}

          {STUDIO.website && (
            <a href={STUDIO.website} target="_blank" rel="noreferrer" className="album-focus mt-10 text-[0.8rem] text-album/45 hover:text-kumkum">
              {host(STUDIO.website)}
            </a>
          )}
        </div>
        <p className="mt-12 text-xs text-album/60">
          <a href="/privacy" className="underline underline-offset-2">Privacy</a>{' · '}
          <a href="/terms" className="underline underline-offset-2">Terms</a>{' · '}
          <a href="/grievance" className="underline underline-offset-2">Report a photo</a>
        </p>
      </div>
    </footer>
  );
}
