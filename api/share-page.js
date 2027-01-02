import { withApiHandler, RATE_LIMITS } from './_shared.js';
import { loadShare, pickFeaturedQuote, readSharedQuote, shareCacheControl, GONE_CACHE_CONTROL, SHARE_ID_RE, SITE_URL } from './_shareData.js';

// GET /c/:id (rewritten here by vercel.json) — serves the normal app shell
// with collection-specific <title>, description, canonical and Open Graph /
// Twitter tags, so a shared link unfurls as its own card (og:image comes from
// /api/og?id=…) instead of the generic homepage one. The quotes themselves
// replace the prerendered landing markup, so agents and readers without
// JavaScript get the collection; for everyone else boot.js hides that markup
// and the client loads the collection from the path (see QuotesContext.jsx).
// Shared collections are user content with a 30-day lifetime, so the page is
// always noindex.

const TEMPLATE_TTL_MS = 5 * 60 * 1000;
let template = null;
let templateFetchedAt = 0;

// The built index.html (prerendered landing markup, hashed asset URLs). Fetched
// from the deployment's own origin, since dist/ isn't on the function's disk.
async function loadTemplate(origin) {
  if (template && Date.now() - templateFetchedAt < TEMPLATE_TTL_MS) return template;
  const r = await fetch(`${origin}/`, { headers: { accept: 'text/html' } });
  if (!r.ok) throw new Error(`Template fetch failed (${r.status})`);
  template = await r.text();
  templateFetchedAt = Date.now();
  return template;
}

const esc = (s) => String(s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const clip = (s, max) => (s.length <= max ? s : s.slice(0, max - 1).trimEnd() + '…');

// Tags this page overrides. Everything else in <head> (icons, the site's
// JSON-LD, the app's scripts and preloads) is left as the template has it,
// except the FAQ's JSON-LD, since the FAQ isn't on this page.
const OVERRIDDEN_TAG_RE = new RegExp(
  '\\s*<meta (?:name|property)="(?:description|robots|og:type|og:title|og:description|og:url|og:image|og:image:[a-z]+|twitter:[a-z:]+)"[^>]*>'
  + '|\\s*<link rel="canonical"[^>]*>',
  'g',
);
const FAQ_JSONLD_RE = /<script type="application\/ld\+json">(?:(?!<\/script>)[\s\S])*?"FAQPage"[\s\S]*?<\/script>\s*/;

// scripts/prerender.mjs puts these around the landing markup in #root
const LANDING_RE = /<!--landing-->[\s\S]*<!--\/landing-->/;
const EMPTY_ROOT = '<div id="root"></div>';

// A share can hold 10,000 quotes; stop well short of Vercel's 4.5MB response limit
const MAX_BODY_CHARS = 1_000_000;

export function buildMeta({ id, quotes }) {
  const url = `${SITE_URL}/c/${id}`;
  if (!quotes) {
    return {
      title: 'Shared collection not found — Commonplace',
      description: 'This shared quote collection has expired or doesn’t exist. Commonplace links last 30 days.',
      url,
      image: `${SITE_URL}/og-image.png`,
      imageAlt: 'Commonplace, the free AI quote organizer',
    };
  }
  if (quotes.length === 0) {
    // Lookup failed transiently — keep the tags generic rather than wrong.
    return {
      title: 'A shared quote collection \u2014 Commonplace',
      description: 'A quote collection shared from Commonplace, the free AI quote organizer.',
      url,
      image: `${SITE_URL}/og-image.png`,
      imageAlt: 'Commonplace, the free AI quote organizer',
    };
  }
  const count = quotes.length;
  const noun = count === 1 ? 'quote' : 'quotes';
  const featured = pickFeaturedQuote(quotes);
  const lead = featured
    ? `“${clip(featured.text, 110)}”${featured.source ? ` — ${clip(featured.source, 60)}` : ''}`
    : '';
  return {
    title: `A shared collection of ${count} ${noun} — Commonplace`,
    description: clip(`${lead}${lead ? '. ' : ''}Browse ${count} ${noun} organized with Commonplace, the free AI quote organizer.`, 200),
    url,
    image: `${SITE_URL}/api/og?id=${id}`,
    imageAlt: featured ? clip(`${featured.text}${featured.source ? ` — ${featured.source}` : ''}`, 200) : 'A shared quote collection on Commonplace',
  };
}

export function injectMeta(html, meta) {
  const tags = [
    `<meta name="description" content="${esc(meta.description)}" />`,
    '<meta name="robots" content="noindex, follow" />',
    `<link rel="canonical" href="${esc(meta.url)}" />`,
    '<meta property="og:type" content="website" />',
    `<meta property="og:title" content="${esc(meta.title)}" />`,
    `<meta property="og:description" content="${esc(meta.description)}" />`,
    `<meta property="og:url" content="${esc(meta.url)}" />`,
    `<meta property="og:image" content="${esc(meta.image)}" />`,
    '<meta property="og:image:type" content="image/png" />',
    '<meta property="og:image:width" content="1200" />',
    '<meta property="og:image:height" content="630" />',
    `<meta property="og:image:alt" content="${esc(meta.imageAlt)}" />`,
    '<meta name="twitter:card" content="summary_large_image" />',
    `<meta name="twitter:title" content="${esc(meta.title)}" />`,
    `<meta name="twitter:description" content="${esc(meta.description)}" />`,
    `<meta name="twitter:image" content="${esc(meta.image)}" />`,
    `<meta name="twitter:image:alt" content="${esc(meta.imageAlt)}" />`,
  ].join('\n    ');
  return html
    .replace(OVERRIDDEN_TAG_RE, '')
    .replace(FAQ_JSONLD_RE, '')
    // Function replacers: quotes can contain $& and $' patterns
    .replace(/<title>[\s\S]*?<\/title>/, () => `<title>${esc(meta.title)}</title>`)
    .replace('</head>', () => `    ${tags}\n  </head>`);
}

const formatDate = (iso) => new Date(iso).toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'UTC' });

// The collection as plain semantic HTML. `share` is the shared_collections row,
// or null when it's missing or expired.
export function buildBody(share) {
  let content;
  if (!share) {
    content = `<h1>Shared collection not found</h1>
<p>It has expired or doesn’t exist. Commonplace links last 30 days.</p>`;
  } else {
    const quotes = (Array.isArray(share.quotes) ? share.quotes : []).map(readSharedQuote).filter(q => q?.text);
    const items = [];
    let size = 0;
    for (const { text, source, category } of quotes) {
      const credit = [source, category].filter(Boolean).map(esc).join(' · ');
      const item = `<li><figure><blockquote>${esc(text)}</blockquote>${credit ? `<figcaption>${credit}</figcaption>` : ''}</figure></li>`;
      size += item.length;
      if (size > MAX_BODY_CHARS) break;
      items.push(item);
    }
    const left = quotes.length - items.length;
    content = `<h1>${esc(share.title || 'A shared quote collection')}</h1>
<p>${quotes.length} ${quotes.length === 1 ? 'quote' : 'quotes'}, shared from Commonplace.${share.expires_at ? ` This page is up until <time datetime="${esc(share.expires_at)}">${formatDate(share.expires_at)}</time>.` : ''}</p>
<ol>
${items.join('\n')}
</ol>${left > 0 ? `\n<p>${left} more not shown here. Turn on JavaScript to see them all.</p>` : ''}`;
  }
  return `<main style="max-width:680px;margin:0 auto;padding:32px 24px">
<p><a href="/">Commonplace</a>, a free quote organizer</p>
${content}
</main>`;
}

export function injectBody(html, body) {
  return LANDING_RE.test(html)
    ? html.replace(LANDING_RE, () => body)
    : html.replace(EMPTY_ROOT, () => `<div id="root"><div data-prerendered>${body}</div></div>`);
}

// Fallback if the template can't be fetched: a bare page that still carries
// the share's meta tags for crawlers and bounces people into the app, which
// understands the legacy #p= form.
function fallbackPage(meta, id, body) {
  const head = injectMeta(`<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8" /><title></title>
    <meta http-equiv="refresh" content="0;url=/#p=${id}" />
  </head>`, meta);
  return `${head}<body><p><a href="/#p=${id}">Open this shared collection on Commonplace</a></p>${body ?? ''}</body></html>`;
}

export default withApiHandler(async (req, res, { supabase }) => {
  const id = String(req.query?.id || '');
  if (!SHARE_ID_RE.test(id)) {
    // /c/ paths like this never get here (vercel.json only rewrites valid IDs)
    res.setHeader('Location', '/');
    res.setHeader('Cache-Control', GONE_CACHE_CONTROL);
    return res.status(308).end();
  }

  let status = 200;
  let meta;
  let body = null;
  // Stays no-store when the lookup fails, so the edge doesn't keep generic tags
  let cacheControl = 'no-store';
  try {
    if (!supabase) throw new Error('Storage not configured');
    const result = await loadShare(supabase, id);
    if (result.status === 'ok') {
      meta = buildMeta({ id, quotes: Array.isArray(result.data.quotes) ? result.data.quotes : [] });
      body = buildBody(result.data);
      cacheControl = shareCacheControl(result.data.expires_at);
    } else {
      status = result.status === 'expired' ? 410 : 404;
      meta = buildMeta({ id, quotes: null });
      body = buildBody(null);
      cacheControl = GONE_CACHE_CONTROL;
    }
  } catch (err) {
    console.error('Share page lookup error:', err?.message || err);
    // Still serve the app shell: the client does its own lookup
    meta = buildMeta({ id, quotes: [] });
  }

  // Host only (not X-Forwarded-Host): Vercel routes on it, so it's always one
  // of this project's own domains.
  const host = String(req.headers.host || '');
  const origin = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) ? `http://${host}` : (host ? `https://${host}` : SITE_URL);
  let html;
  try {
    html = injectMeta(await loadTemplate(origin), meta);
    if (body) html = injectBody(html, body);
  } catch (err) {
    console.error('Share page template error:', err?.message || err);
    html = fallbackPage(meta, id, body);
    // A stopgap, so don't hold on to it for a day
    if (cacheControl !== 'no-store') cacheControl = 'public, max-age=0, s-maxage=60';
  }

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('X-Robots-Tag', 'noindex');
  res.setHeader('Cache-Control', cacheControl);
  return res.status(status).send(html);
}, {
  // HEAD too: link checkers and some preview bots probe with it first
  methods: ['GET', 'HEAD'],
  // A page navigation (and link-preview crawlers) — no Origin/CSRF header.
  requireAuth: false,
  rateLimit: RATE_LIMITS.SHARE_PAGE,
});
