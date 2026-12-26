import { useId } from 'react';

// "MAD ALBUM" wordmark in the MadTech style: navy letters, the A as a
// blue chevron, as in the MadTech Solutions logo.
export default function MadAlbumLogo({ className = 'h-9', light = false }) {
  const gradient = useId(); // unique: a shared id breaks when another logo on the page is hidden
  const ink = light ? '#ffffff' : '#0b1a33';
  return (
    <svg preserveAspectRatio="xMinYMid meet" viewBox="0 0 330 64" className={`w-auto ${className}`} role="img" aria-label="Mad Album">
      <defs>
        <linearGradient id={gradient} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#38a8ff" />
          <stop offset="1" stopColor="#1f3fd6" />
        </linearGradient>
      </defs>
      {/* M */}
      <path d="M4 56V8h9l15 22 15-22h9v48h-9V24L28 44 13 24v32z" fill={ink} />
      {/* A - chevron */}
      <path d="M58 56 80 6h4l22 50h-10L82 22 68 56z" fill={`url(#${gradient})`} />
      {/* D */}
      <path d="M112 8h16c17 0 26 9 26 24s-9 24-26 24h-16zm9 8v32h7c11 0 17-6 17-16s-6-16-17-16z" fill={ink} />
      <text x="168" y="47" fontFamily="Inter, system-ui, sans-serif" fontSize="33" fontWeight="700" letterSpacing="5" fill={ink}>ALBUM</text>
    </svg>
  );
}
