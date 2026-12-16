import { useState } from 'react';
import { STUDIO } from '../../config/studio';

// The studio's logo, or its initials in the studio colours when it has
// not uploaded one yet.
export default function StudioLogo({ className = '', alt }) {
  const [broken, setBroken] = useState('');
  if (STUDIO.logo && broken !== STUDIO.logo) {
    // falls back to initials if the image can't be loaded
    return <img src={STUDIO.logo} alt={alt ?? STUDIO.name} className={className} onError={() => setBroken(STUDIO.logo)} />;
  }
  const initials = (STUDIO.name || 'MA')
    .replace(/[^A-Za-z0-9 ]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');
  return (
    <span
      aria-label={alt ?? STUDIO.name}
      className={`inline-grid aspect-square h-full max-h-full place-items-center rounded-full bg-ink font-display text-[0.95em] font-semibold text-porcelain ${className}`}
      style={{ minWidth: '2rem', minHeight: '2rem' }}
    >
      {initials}
    </span>
  );
}
