// Studio branding, loaded at runtime (Mad Album is multi-studio).
//
// STUDIO is filled by applyStudio() from the server: the signed-in studio
// in the console, or the album's own studio on a client album. Components
// read it at render time, so call applyStudio() before rendering.

export const MAD_ALBUM = {
  name: 'Mad Album',
  by: 'MadTech Solutions',
  tagline: 'Make anything digital',
  email: 'madtechsolutions.in@gmail.com',
};

export const STUDIO = {
  slug: '',
  name: 'Mad Album',
  tagline: '',
  logo: '',
  whatsapp: '',
  phone: '',
  email: '',
  instagram: '',
  website: '',
  contactPage: '',
  mediaDomain: '',
  theme: {},
  backdrops: { landscape: [], portrait: [] },
};

// Ready-made looks for the settings page. ink = headings and buttons,
// accent = highlights, paper = background.
export const THEME_PRESETS = [
  { id: 'classic-gold', label: 'Classic gold', ink: '#1e1813', accent: '#c6a15b', paper: '#fdf8f3' },
  { id: 'royal-maroon', label: 'Royal maroon', ink: '#3b0d16', accent: '#c9973f', paper: '#fbf5ef' },
  { id: 'emerald', label: 'Emerald', ink: '#0f2e25', accent: '#b8955a', paper: '#f6f8f3' },
  { id: 'midnight', label: 'Midnight blue', ink: '#101b33', accent: '#c9a96e', paper: '#f6f7fb' },
  { id: 'rose', label: 'Rose', ink: '#3a1f28', accent: '#c47a8a', paper: '#fdf6f6' },
  { id: 'mono', label: 'Black & white', ink: '#111111', accent: '#8a8a8a', paper: '#ffffff' },
];

const DEFAULT_THEME = THEME_PRESETS[0];

function rgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mix(a, b, t) {
  return a.map((v, i) => Math.round(v + (b[i] - v) * t));
}

/** Set the CSS colour variables for a theme {ink, accent, paper}. */
export function applyTheme(theme = {}) {
  const ink = rgb(theme.ink) || rgb(DEFAULT_THEME.ink);
  const accent = rgb(theme.accent) || rgb(DEFAULT_THEME.accent);
  const paper = rgb(theme.paper) || rgb(DEFAULT_THEME.paper);
  const vars = {
    '--ink': ink,
    '--ink-soft': mix(ink, paper, 0.22),
    '--accent': accent,
    '--paper': paper,
    '--paper-deep': mix(mix(paper, accent, 0.12), ink, 0.04),
  };
  const root = document.documentElement.style;
  Object.entries(vars).forEach(([k, v]) => root.setProperty(k, v.join(' ')));
}

/** Load a studio's branding (from the API) into STUDIO and the page theme. */
export function applyStudio(branding) {
  if (!branding) return;
  const contact = branding.contact || {};
  Object.assign(STUDIO, {
    slug: branding.slug || '',
    name: branding.name || 'Mad Album',
    tagline: branding.tagline || '',
    logo: branding.logo || '',
    whatsapp: contact.whatsapp || '',
    phone: contact.phone || '',
    email: contact.email || '',
    instagram: contact.instagram || '',
    website: contact.website || '',
    contactPage: contact.contactPage || '',
    theme: branding.theme || {},
    backdrops: {
      landscape: branding.backdrops?.landscape || [],
      portrait: branding.backdrops?.portrait || [],
    },
  });
  applyTheme(STUDIO.theme);
}

// What a studio can shoot. The type only shapes the new-event form (the name
// box, its example and the suggested chapters); it is not stored.
export const EVENT_TYPES = [
  {
    id: 'wedding', label: 'Wedding', nameLabel: 'Couple names', example: 'Sharanya + Bharath',
    hint: 'Use + or & between names to stack them on the cover.',
    starter: ['Haldi', 'Mehendi', 'Wedding', 'Reception'],
    chapters: ['Engagement', 'Pre-Wedding', 'Bride Getting Ready', 'Groom Getting Ready', 'Haldi', 'Mehendi', 'Sangeet', 'Cocktail Party',
      'Baraat', 'Wedding', 'Muhurtham', 'Reception', 'Family Portraits', 'Couple Portraits', 'Candid'],
  },
  {
    id: 'birthday', label: 'Birthday', nameLabel: 'Event name', example: "Aarav's 1st Birthday",
    starter: ['Decor', 'Cake Cutting', 'Family', 'Guests'],
    chapters: ['Decor', 'Entry', 'Cake Cutting', 'Games', 'Stage', 'Family', 'Friends', 'Guests', 'Portraits', 'Candid'],
  },
  {
    id: 'baby', label: 'Baby and family', nameLabel: 'Event name', example: "Meera's Baby Shower",
    starter: ['Ceremony', 'Family', 'Portraits', 'Guests'],
    chapters: ['Maternity', 'Newborn', 'Ceremony', 'Cradle Ceremony', 'Naming Ceremony', 'Rituals', 'Decor', 'Family', 'Portraits', 'Guests', 'Candid'],
  },
  {
    id: 'corporate', label: 'Corporate', nameLabel: 'Event name', example: 'Acme Annual Day 2026',
    starter: ['Arrivals', 'Stage', 'Awards', 'Group Photos'],
    chapters: ['Arrivals', 'Inauguration', 'Stage', 'Speakers', 'Panel', 'Awards', 'Audience', 'Networking', 'Dinner', 'Team', 'Group Photos', 'Candid'],
  },
  {
    id: 'school', label: 'School or college', nameLabel: 'Event name', example: 'City School Sports Day',
    starter: ['Stage', 'Performances', 'Prizes', 'Group Photos'],
    chapters: ['Inauguration', 'Stage', 'Performances', 'Sports', 'Prizes', 'Graduation', 'Teachers', 'Students', 'Parents', 'Group Photos', 'Candid'],
  },
  {
    id: 'other', label: 'Other', nameLabel: 'Event name', example: 'Housewarming at Rao Residence',
    starter: ['Highlights', 'Family', 'Guests'],
    chapters: ['Highlights', 'Decor', 'Ceremony', 'Rituals', 'Stage', 'Performances', 'Portraits', 'Family', 'Friends', 'Guests', 'Group Photos', 'Candid'],
  },
];

// The type whose suggestions best fit chapters an event already has
export function typeForChapters(chapters = []) {
  const have = new Set(chapters.map((c) => c.toLowerCase()));
  const other = EVENT_TYPES[EVENT_TYPES.length - 1];
  let best = other;
  let most = 0;
  for (const t of EVENT_TYPES) {
    const n = t.chapters.filter((c) => have.has(c.toLowerCase())).length;
    if (n > most) { best = t; most = n; }
  }
  return best;
}
