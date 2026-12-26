// What search engines and link previews show for the public pages. Used in the
// browser (tab titles) and by scripts/prerender.mjs when the site is built.
import { LEGAL } from './legal.js';

export const SITE = 'https://madalbum.madtechsolutions.tech';
// Shown on the public pages; keep in step with SIGNUP_STORAGE_MB on the server.
export const FREE_STORAGE = '5 GB';

export const PAGES = {
  '/': {
    title: 'Event Photo Sharing with Selfie Face Search | Mad Album',
    description: `Online photo albums in your studio's name for weddings and events. Guests find their photos with one selfie. Start with ${FREE_STORAGE} free, no card needed.`,
  },
  '/register': {
    title: `Register Your Photo Studio: ${FREE_STORAGE} Free | Mad Album`,
    description: `Create your studio's Mad Album account with your email. Get ${FREE_STORAGE} of free storage, AI selfie search and your own branding. No card needed.`,
  },
  ...Object.fromEntries(Object.entries(LEGAL).map(([path, p]) => [path, { title: `${p.title} | Mad Album`, description: p.intro }])),
};
