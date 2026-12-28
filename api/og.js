import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';
import { readFileSync } from 'node:fs';
import { withApiHandler, RATE_LIMITS } from './_shared.js';
import { loadShare, pickFeaturedQuote, shareCacheControl, GONE_CACHE_CONTROL, SHARE_ID_RE, DAY_S, YEAR_S } from './_shareData.js';
import { WORDMARK_PATH, WORDMARK_VIEWBOX, WORDMARK_ASPECT_RATIO } from '../src/components/wordmarkPath.js';
import { LOGO_BUBBLE_PATH, LOGO_FLAP_PATH, LOGO_FLAP_OPACITY } from '../src/components/logoPaths.js';
import { CAT_COLORS } from '../src/data/constants.js';

// GET /api/og?id=<shareId> — 1200×630 share card for a public collection,
// used as og:image by /c/:id pages (see share-page.js). It only renders
// quotes that were actually shared: there are deliberately no free-text
// params, so the endpoint can't be used to mint branded cards with arbitrary
// (e.g. fabricated) quotes on them.

const C = {
  bg: '#A5CEF2',
  accent: '#1B4F8A',
  text: '#14181F',
  muted: '#2B3440',
  tag: '#FFFFFF',
};

// Brand fonts, bundled with the function (see api/_fonts/ and the
// includeFiles entry in vercel.json) — no runtime CDN fetch.
const font = (file) => readFileSync(new URL(`./_fonts/${file}`, import.meta.url));
let fonts;
function loadFonts() {
  fonts ??= [
    { name: 'Satoshi', data: font('Satoshi-Regular.ttf'), weight: 400, style: 'normal' },
    { name: 'Satoshi', data: font('Satoshi-Medium.ttf'), weight: 500, style: 'normal' },
    { name: 'Satoshi', data: font('Satoshi-Bold.ttf'), weight: 700, style: 'normal' },
    { name: 'Playfair Display', data: font('PlayfairDisplay-Italic.ttf'), weight: 400, style: 'italic' },
  ];
  return fonts;
}

function truncate(str, max) {
  if (!str || str.length <= max) return str || '';
  const cut = str.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  return (space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,;:.—-]+$/, '') + '…';
}

// Helper to build virtual DOM nodes (satori expects React.createElement format).
// A childless node must get `children: undefined`, not `[]` — satori treats an
// array-typed `children` (even empty) as requiring an explicit `display` on
// every such node.
function h(type, props, ...children) {
  const kids = children.flat().filter(c => c !== null && c !== false && c !== undefined);
  return { type, props: { ...props, children: kids.length === 0 ? undefined : kids.length === 1 ? kids[0] : kids } };
}

function card({ text, source, category, count }) {
  const quote = truncate(text, 220);
  const fontSize = quote.length > 160 ? 38 : quote.length > 90 ? 46 : 56;
  const pill = CAT_COLORS[category];
  const wordmarkHeight = 36;

  return h('div', {
    style: {
      width: '100%', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column',
      backgroundColor: C.bg, fontFamily: 'Satoshi', padding: '58px 80px 50px',
    },
  },
    // Brand row: logo mark + traced wordmark
    h('div', { style: { display: 'flex', alignItems: 'center', gap: 14 } },
      h('svg', { width: 44, height: 44, viewBox: '0 0 32 32', fill: 'none' },
        h('path', { d: LOGO_BUBBLE_PATH, fill: C.accent, fillRule: 'evenodd' }),
        h('path', { d: LOGO_FLAP_PATH, fill: C.accent, fillOpacity: LOGO_FLAP_OPACITY }),
      ),
      h('svg', { width: Math.round(wordmarkHeight * WORDMARK_ASPECT_RATIO), height: wordmarkHeight, viewBox: WORDMARK_VIEWBOX },
        h('path', { d: WORDMARK_PATH, fill: C.text }),
      ),
    ),

    // Featured quote
    h('div', { style: { flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center' } },
      pill && h('div', { style: { display: 'flex' } },
        h('div', {
          style: {
            display: 'flex', alignItems: 'center', gap: 9, fontSize: 19, fontWeight: 500,
            color: C.text, backgroundColor: C.tag, borderRadius: 4, padding: '5px 13px', marginBottom: 22,
          },
        },
          h('div', { style: { width: 9, height: 9, borderRadius: 5, backgroundColor: pill.text } }),
          category),
      ),
      h('div', {
        style: { display: 'flex', fontFamily: 'Playfair Display', fontStyle: 'italic', fontSize, lineHeight: 1.3, color: C.text },
      }, `“${quote}”`),
      source && h('div', {
        style: { display: 'flex', marginTop: 24, fontSize: 26, fontWeight: 500, color: C.muted },
      }, truncate(source, 90)),
    ),

    // Footer
    h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 22, fontWeight: 500 } },
      h('div', { style: { display: 'flex', color: C.accent } },
        `A shared collection of ${count} ${count === 1 ? 'quote' : 'quotes'}`),
      h('div', { style: { display: 'flex', color: C.muted } }, 'commonplace.pro'),
    ),
  );
}

export async function renderShareCard(props) {
  const svg = await satori(card(props), { width: 1200, height: 630, fonts: loadFonts() });
  return new Resvg(svg, { fitTo: { mode: 'width', value: 1200 } }).render().asPng();
}

// Cards this instance has rendered. The CDN keeps a copy per region and per
// query string, so the same card can be asked for again (?utm_source=…, a second
// region); rendering is nearly all of this endpoint's CPU time.
const MAX_CARDS = 20;
const cards = new Map(); // id → { png, expiresAt }

function sendCard(res, { png, expiresAt }) {
  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Cache-Control', shareCacheControl(expiresAt, { browser: DAY_S, edge: YEAR_S }));
  return res.send(png);
}

export default withApiHandler(async (req, res, { supabase }) => {
  const id = String(req.query?.id || '');
  if (!SHARE_ID_RE.test(id)) {
    res.setHeader('Cache-Control', GONE_CACHE_CONTROL);
    return res.status(404).json({ error: 'Invalid share ID' });
  }

  const known = cards.get(id);
  if (known && (!known.expiresAt || new Date(known.expiresAt) > new Date())) return sendCard(res, known);

  try {
    const result = await loadShare(supabase, id);
    if (result.status !== 'ok') {
      res.setHeader('Cache-Control', GONE_CACHE_CONTROL);
      return res.status(404).json({ error: 'Shared collection not found' });
    }
    const quotes = Array.isArray(result.data.quotes) ? result.data.quotes : [];
    const featured = pickFeaturedQuote(quotes);
    if (!featured) {
      res.setHeader('Cache-Control', GONE_CACHE_CONTROL);
      return res.status(404).json({ error: 'Shared collection is empty' });
    }

    const expiresAt = result.data.expires_at;
    // The CDN caches HEAD apart from GET, so a probe doesn't need the picture
    if (req.method === 'HEAD') return sendCard(res, { expiresAt });

    const png = await renderShareCard({ ...featured, count: quotes.length });
    if (cards.size >= MAX_CARDS) cards.delete(cards.keys().next().value);
    cards.set(id, { png, expiresAt });
    return sendCard(res, { png, expiresAt });
  } catch (err) {
    console.error('OG image generation failed:', err?.message || err);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(500).json({ error: 'Image generation failed' });
  }
}, {
  methods: ['GET', 'HEAD'],
  // Fetched by link-preview crawlers, which send no Origin or CSRF header.
  requireAuth: false,
  rateLimit: RATE_LIMITS.OG,
  requireSupabase: true,
});
