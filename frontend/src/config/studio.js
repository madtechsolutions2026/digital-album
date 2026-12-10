// Studio branding shown on every client album and in the admin.
// Edit these to change the logo, name and contact buttons everywhere.
// Leave a contact field empty ('') to hide that button.
export const STUDIO = {
  name: 'Shoot @ Sight',
  tagline: 'Wedding photographers & filmmakers',
  logo: 'https://pub-53f55a87e6f64c51862dbd0fa933eee1.r2.dev/common/logo_1.webp',

  // Contact - shown in the album's closing section. Leave a field empty ('') to hide it.
  whatsapp: '919900233338', // digits with country code
  phone: '+91 99002 33338',
  email: 'connect@shootatsightweddings.com',
  instagram: 'shootatsightweddings', // handle without @
  website: 'https://www.shootatsightweddings.com',
  contactPage: 'https://www.shootatsightweddings.com/contact',

  // Custom domain connected to the R2 bucket (Cloudflare > R2 > bucket > Settings >
  // Custom Domains), e.g. 'https://photos.shootatsightweddings.com'. When set, photos
  // load from it instead of the rate-limited pub-....r2.dev address - much faster,
  // and cached by Cloudflare. Leave '' to keep using r2.dev.
  mediaDomain: '',

  // Studio photos (from the website) used as backgrounds in the studio console
  backdrops: {
    landscape: [
      'https://pub-53f55a87e6f64c51862dbd0fa933eee1.r2.dev/NAVEEN%20AND%20KATE/SYD08467.webp',
      'https://pub-53f55a87e6f64c51862dbd0fa933eee1.r2.dev/common/_DSC3521_-_Copy.webp',
      'https://pub-53f55a87e6f64c51862dbd0fa933eee1.r2.dev/common/KRP_9777.webp',
      'https://pub-53f55a87e6f64c51862dbd0fa933eee1.r2.dev/common/2S9A3065.webp',
    ],
    portrait: [
      'https://pub-53f55a87e6f64c51862dbd0fa933eee1.r2.dev/common/SAS_3280.webp',
      'https://pub-53f55a87e6f64c51862dbd0fa933eee1.r2.dev/common/NGD_4961.webp',
      'https://pub-53f55a87e6f64c51862dbd0fa933eee1.r2.dev/common/_I3A6612.webp',
    ],
  },
};

// Suggested chapter names in the admin "Add chapter" picker.
export const CHAPTER_SUGGESTIONS = [
  'Pre-Wedding',
  'Bride Getting Ready',
  'Groom Getting Ready',
  'Haldi',
  'Mehendi',
  'Sangeet',
  'Cocktail Party',
  'Baraat',
  'Wedding',
  'Muhurtham',
  'Reception',
  'Family Portraits',
  'Couple Portraits',
  'Candid',
];
