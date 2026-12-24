// Crawls dist/ the way a search engine or AI agent without JavaScript would:
// starts from the sitemap, reads the served HTML only, and fails on anything
// that would stop a page being found, indexed or understood.
// Run after `npm run build`; CI runs it on every pull request.

import { existsSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';

const SITE = 'https://commonplace.pro';
const dist = resolve(dirname(fileURLToPath(import.meta.url)), '../dist');
const problems = [];
const check = (ok, message) => { if (!ok) problems.push(message); };
const read = (file) => readFileSync(resolve(dist, file), 'utf8');

// Same lookup as Vercel with cleanUrls: /privacy → privacy.html
const fileFor = (pathname) => (pathname === '/' ? 'index.html'
  : [`${pathname.slice(1)}.html`, pathname.slice(1)].find(f => existsSync(resolve(dist, f))));

const docs = new Map();
const load = (pathname) => {
  if (!docs.has(pathname)) docs.set(pathname, new JSDOM(read(fileFor(pathname))).window.document);
  return docs.get(pathname);
};

function checkLink(href, from) {
  const url = new URL(href, from);
  if (url.origin !== SITE) return;
  const file = fileFor(url.pathname);
  check(file, `${from}: link to ${url.pathname}, which doesn't exist`);
  if (file?.endsWith('.html') && url.hash) {
    check(load(url.pathname).getElementById(url.hash.slice(1)), `${from}: link to ${url.pathname}${url.hash}, but nothing has that id`);
  }
}

const sitemap = [...read('sitemap.xml').matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1]);
check(sitemap.length > 0, 'sitemap.xml lists no pages');

const seen = { title: new Map(), description: new Map() };
for (const loc of sitemap) {
  const { pathname } = new URL(loc);
  if (!fileFor(pathname)) { problems.push(`${loc}: in the sitemap but not built`); continue; }
  const doc = load(pathname);
  const attr = (selector, name) => doc.querySelector(selector)?.getAttribute(name) ?? '';

  const values = { title: doc.title, description: attr('meta[name="description"]', 'content') };
  check(values.title && values.title.length <= 65, `${loc}: title is ${values.title.length} characters (want 1-65)`);
  check(values.description.length >= 50 && values.description.length <= 165, `${loc}: description is ${values.description.length} characters (want 50-165)`);
  for (const [kind, value] of Object.entries(values)) {
    check(!seen[kind].has(value), `${loc}: same ${kind} as ${seen[kind].get(value)}`);
    seen[kind].set(value, loc);
  }

  check(attr('link[rel="canonical"]', 'href') === loc, `${loc}: canonical doesn't match the sitemap`);
  check(attr('meta[property="og:url"]', 'content') === loc, `${loc}: og:url doesn't match the sitemap`);
  check(!/noindex/.test(attr('meta[name="robots"]', 'content')), `${loc}: in the sitemap but noindex`);
  check(doc.documentElement.lang, `${loc}: no lang`);
  check(doc.querySelectorAll('h1').length === 1, `${loc}: needs exactly one h1`);
  check(doc.querySelectorAll('main').length === 1, `${loc}: needs exactly one main`);
  for (const img of doc.querySelectorAll('img:not([alt])')) problems.push(`${loc}: image without alt (${img.src})`);

  const main = doc.querySelector('main')?.cloneNode(true);
  main?.querySelectorAll('script, style, svg, [aria-hidden="true"]').forEach(el => el.remove());
  const words = (main?.textContent.match(/\S+/g) ?? []).length;
  check(words >= 100, `${loc}: only ${words} words without JavaScript`);

  const jsonLd = [...doc.querySelectorAll('script[type="application/ld+json"]')];
  check(jsonLd.length > 0, `${loc}: no structured data`);
  for (const script of jsonLd) {
    try { JSON.parse(script.textContent); } catch (err) { problems.push(`${loc}: invalid JSON-LD (${err.message})`); }
  }

  for (const a of doc.querySelectorAll('a[href]')) checkLink(a.getAttribute('href'), loc);
  console.log(`  ${loc}  ${words} words, ${jsonLd.length} JSON-LD`);
}

check(/noindex/.test(load('/404').querySelector('meta[name="robots"]')?.content ?? ''), '404 page should be noindex');
// Where api/share-page.js puts a shared collection's quotes
check(/<!--landing-->[\s\S]+<!--\/landing-->/.test(read('index.html')), 'index.html: <!--landing--> markers are missing');
check(read('robots.txt').includes(`Sitemap: ${SITE}/sitemap.xml`), "robots.txt doesn't point to the sitemap");
const llms = read('llms.txt');
for (const [, href] of llms.matchAll(/\]\((.*?)\)/g)) checkLink(href, `${SITE}/llms.txt`);
for (const loc of sitemap) check(llms.includes(`](${new URL(loc).href})`), `llms.txt doesn't list ${loc}`);

if (problems.length) {
  console.error(`\n${problems.length} SEO problem(s):\n${problems.map(p => `  - ${p}`).join('\n')}`);
  process.exit(1);
}
console.log('  no problems found');
