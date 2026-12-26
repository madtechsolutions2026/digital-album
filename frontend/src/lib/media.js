// Web-sized copies of R2 photos live next to the originals:
//   <r2 host>/_sized/640/<original key>.webp   grid, cards, thumbnails
//   <r2 host>/_sized/2048/<original key>.webp  cover and full-screen viewer
// Photos kept on our own server have one small copy, 720px wide:
//   /storage/_sized/720/<path>.webp
// Originals stay untouched and are what downloads use. Photos without a
// sized copy fall back to the original via fallbackTo().

import { STUDIO } from '../config/studio';

const MEDIA_DOMAIN = (STUDIO.mediaDomain || '').replace(/\/$/, '');

// Same object, served from the studio's custom domain when one is set
export function media(url) {
  if (!url || !MEDIA_DOMAIN) return url;
  try {
    const u = new URL(url);
    return u.hostname.endsWith('.r2.dev') ? `${MEDIA_DOMAIN}${u.pathname}${u.search}` : url;
  } catch {
    return url;
  }
}

const LOCAL = /^(.*\/storage\/)((?!_sized\/|selfies\/|studios\/)[^?#]+\/[^?#]+)$/;

export function sized(url, size) {
  if (!url) return url;
  const local = url.match(LOCAL);
  if (local) return size <= 720 ? `${local[1]}_sized/720/${local[2]}.webp` : url;
  try {
    const u = new URL(url);
    if (!u.hostname.endsWith('.r2.dev') || u.pathname.startsWith('/_sized/') || u.pathname.startsWith('/common/')) return media(url);
    return `${MEDIA_DOMAIN || u.origin}/_sized/${size}${u.pathname}.webp`;
  } catch {
    return url; // relative /storage/... paths
  }
}

// srcset so the browser fetches the small copy unless the tile is big
export function sizedSet(url) {
  const small = sized(url, 640);
  if (LOCAL.test(url || '')) return `${small} 720w, ${url} 1920w`;
  return small === url ? undefined : `${small} 640w, ${sized(url, 2048)} 2048w`;
}

// onError handler: if a sized copy is missing, load the original instead (once)
export function fallbackTo(original) {
  return (e) => {
    const img = e.currentTarget;
    if (img.dataset.fellBack || !original) return;
    img.dataset.fellBack = '1';
    img.removeAttribute('srcset');
    img.src = media(original);
  };
}
