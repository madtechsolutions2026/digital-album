// Build-time only: turns the public pages into HTML that search engines and
// link previews can read without running JavaScript (scripts/prerender.mjs).
import { renderToStaticMarkup } from 'react-dom/server';
import LandingPage, { FAQ, PLANS } from './pages/LandingPage';
import LegalPage from './pages/LegalPage';
import RegisterPage from './pages/RegisterPage';
import { LEGAL } from './content/legal';
import { FREE_STORAGE, PAGES, SITE } from './content/seo';

const offer = (name, price, storage) => ({
  '@type': 'Offer', name, price, priceCurrency: 'INR', url: `${SITE}/#pricing`,
  description: price === '0' ? `${storage} of storage for every new studio` : `${storage} of photo uploads for 12 months`,
});

function structuredData() {
  const by = { '@id': `${SITE}/#organization` };
  return { '@context': 'https://schema.org', '@graph': [
    { '@type': 'Organization', ...by, name: 'MadTech Solutions', url: `${SITE}/`, logo: `${SITE}/madtech-logo.png`,
      address: { '@type': 'PostalAddress', addressLocality: 'Hyderabad', addressRegion: 'Telangana', addressCountry: 'IN' } },
    { '@type': 'WebSite', '@id': `${SITE}/#website`, name: 'Mad Album', url: `${SITE}/`, inLanguage: 'en', publisher: by },
    { '@type': 'SoftwareApplication', name: 'Mad Album', url: `${SITE}/`, image: `${SITE}/og.jpg`, publisher: by,
      applicationCategory: 'MultimediaApplication', operatingSystem: 'Web', description: PAGES['/'].description,
      offers: [offer('Free', '0', FREE_STORAGE), ...PLANS.map((p) => offer(p.name, p.price.replace(/\D/g, ''), p.storage))] },
    { '@type': 'FAQPage', mainEntity: FAQ.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
  ] };
}

export function pages() {
  return Object.entries(PAGES).map(([path, meta]) => ({
    path, ...meta, url: `${SITE}${path}`, image: `${SITE}/og.jpg`,
    html: renderToStaticMarkup(path === '/' ? <LandingPage /> : LEGAL[path] ? <LegalPage path={path} /> : <RegisterPage />),
    data: path === '/' ? structuredData() : null,
  }));
}
