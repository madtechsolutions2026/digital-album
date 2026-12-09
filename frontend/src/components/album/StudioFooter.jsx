import { Phone, MessageCircle, Instagram, Globe } from 'lucide-react';
import { STUDIO } from '../../config/studio';
import { StudioMedallion } from './AlbumCover';

export default function StudioFooter() {
  const links = [
    STUDIO.whatsapp && { href: `https://wa.me/${STUDIO.whatsapp}`, icon: MessageCircle, label: 'WhatsApp' },
    STUDIO.phone && { href: `tel:${STUDIO.phone.replace(/\s/g, '')}`, icon: Phone, label: 'Call' },
    STUDIO.instagram && { href: `https://instagram.com/${STUDIO.instagram}`, icon: Instagram, label: 'Instagram' },
    STUDIO.website && { href: STUDIO.website, icon: Globe, label: 'Website' },
  ].filter(Boolean);

  return (
    <footer id="studio" className="bg-wine text-porcelain mt-16 pt-14 pb-32 md:pb-16 px-6 text-center">
      <StudioMedallion size="lg" className="mx-auto" />
      <p className="mt-6 text-porcelain/60 text-sm">Photographed and curated by</p>
      <p className="font-bodoni text-[2rem] leading-tight mt-1">{STUDIO.name}</p>
      <p className="text-porcelain/60 text-sm mt-1">{STUDIO.tagline}</p>

      {links.length > 0 && (
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          {links.map(({ href, icon: Icon, label }) => (
            <a
              key={label}
              href={href}
              target="_blank"
              rel="noreferrer"
              className="album-focus h-11 px-5 rounded-full border border-marigold/50 text-marigold inline-flex items-center gap-2 text-sm hover:bg-marigold hover:text-wine transition-colors"
            >
              <Icon className="w-4 h-4" /> {label}
            </a>
          ))}
        </div>
      )}
    </footer>
  );
}
