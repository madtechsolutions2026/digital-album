// Runs after `vite build`. Writes dist/pages/<name>.html for each public page
// (with its own title, description, preview picture and readable text) and
// marks the plain app page noindex, so client albums stay out of search.
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { build } from 'vite';

const tmp = resolve('node_modules/.prerender');
await build({ logLevel: 'warn', build: { ssr: 'src/entry-prerender.jsx', outDir: tmp, emptyOutDir: true, copyPublicDir: false } });
const { pages } = await import(pathToFileURL(resolve(tmp, 'entry-prerender.js')).href);

const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const put = (html, find, value) => {
  if (!html.includes(find)) throw new Error(`index.html no longer contains ${find}`);
  return html.replace(find, () => value);
};
const shell = await readFile('dist/index.html', 'utf8');
const oldMeta = shell.match(/<meta name="description"[^>]*>/)?.[0];
if (!oldMeta) throw new Error('index.html has no description');

await mkdir('dist/pages', { recursive: true });
for (const p of pages()) {
  const t = esc(p.title), d = esc(p.description);
  const head = `<meta name="description" content="${d}" />
    <meta name="robots" content="index, follow, max-image-preview:large" />
    <link rel="canonical" href="${p.url}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Mad Album" />
    <meta property="og:title" content="${t}" />
    <meta property="og:description" content="${d}" />
    <meta property="og:url" content="${p.url}" />
    <meta property="og:image" content="${p.image}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="Mad Album: every guest finds their photos with one selfie" />
    <meta name="twitter:card" content="summary_large_image" />
    <noscript><style>.reveal{opacity:1!important;transform:none!important}</style></noscript>${
  p.data ? `\n    <script type="application/ld+json">${JSON.stringify(p.data).replace(/</g, '\\u003c')}</script>` : ''}`;
  let html = put(shell, oldMeta, head);
  html = put(html, '<title>Mad Album</title>', `<title>${t}</title>`);
  html = put(html, '<div id="root"></div>', `<div id="root">${p.html}</div>`);
  await writeFile(`dist/pages/${p.path === '/' ? 'home' : p.path.slice(1)}.html`, html);
}
await writeFile('dist/index.html', put(shell, oldMeta, `${oldMeta}\n    <meta name="robots" content="noindex" />`));
await rm(tmp, { recursive: true });
console.log('Public pages written to dist/pages');
