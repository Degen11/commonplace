import { z } from 'zod';

// ── Shared primitives ──

const stripHtml = s => s.replace(/<[^>]*>/g, '').trim();
const confidence = z.enum(['high', 'medium', 'low']);

export const uuidV4 = z.string().regex(
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
  'Invalid device_id',
);

// ── /api/identify ──

// Structured items: the server builds the prompt from these, so it knows which
// text each result belongs to and can write the quote cache itself.
const identifyItem = z.object({
  text: z.string().min(1).max(10000),
  // Total prompt size is capped in identify.js, so these are only sanity limits
  hint: z.string().max(10000).optional().nullable(),
  candidate: z.object({
    source: z.string().max(10000),
    category: z.string().max(10000),
  }).optional().nullable(),
});

export const identifySchema = z.object({
  items: z.array(identifyItem).min(1).max(10),
  formatting: z.boolean().optional(),
});

// ── /api/sync POST ──

// A quote that fails here is left out of the backup without anyone being told,
// so only a missing ID or text can do that. Anything else falls back to a default.
const quoteSchema = z.object({
  id: z.string(),
  text: z.string().min(1).max(100_000),
  source: z.string().max(10_000).default('Unknown').catch('Unknown'),
  category: z.string().max(100).default('Unknown').catch('Unknown'),
  confidence: confidence.default('low').catch('low'),
  favorite: z.boolean().default(false).catch(false),
  updatedAt: z.number().positive().optional().catch(undefined),
}).strip();

// Filter-style array: silently drops invalid items (matches original behavior)
const quotesArray = z.preprocess(
  val => (Array.isArray(val) ? val : []),
  z.array(z.any()).max(50000, 'Too many quotes'),
).transform(arr =>
  arr.reduce((acc, item) => {
    const result = quoteSchema.safeParse(item);
    if (result.success) acc.push(result.data);
    return acc;
  }, []),
);

const deletedIdEntry = z.object({
  id: z.string(),
  deletedAt: z.number().optional(),
});

// .strip() drops whatever isn't listed, so every field the client keeps on a
// collection has to be here or the backup loses it. A collection sent without
// quoteIds stays without: mergeCollections reads that as "unknown", not "empty".
const collectionSchema = z.object({
  id: z.string(),
  name: z.string(),
  quoteIds: z.array(z.string()).max(50000).optional(),
  icon: z.string().max(50).optional().catch(undefined),
  createdAt: z.number().optional().catch(undefined),
  updatedAt: z.number().optional().catch(undefined),
}).strip();

export const syncPostSchema = z.object({
  device_id: uuidV4,
  quotes: quotesArray,
  customCategories: z.array(
    z.string().min(1).max(50).transform(stripHtml),
  ).max(200).optional().default([]),
  deletedIds: z.array(deletedIdEntry).optional().default([]),
  collections: z.array(collectionSchema).max(500).optional().default([]),
});

// ── /api/share POST ──

// Compact tuple: [text, source, category, fav?]
const shareQuoteTuple = z.tuple([
  z.string().min(1).max(5000),   // text
  z.string().max(500),            // source
  z.string().max(100),            // category
]).rest(z.any()).transform(([text, source, category, fav]) => [
  stripHtml(text), stripHtml(source), stripHtml(category), fav === 1 ? 1 : 0,
]);

// Filter-style: silently drops invalid tuples (matches original behavior)
const shareQuotesArray = z.preprocess(
  val => (Array.isArray(val) ? val : []),
  z.array(z.any()).max(10000, 'Too many quotes (max 10000)'),
).transform(arr =>
  arr.reduce((acc, item) => {
    const result = shareQuoteTuple.safeParse(item);
    if (result.success) acc.push(result.data);
    return acc;
  }, []),
);

export const sharePostSchema = z.object({
  quotes: shareQuotesArray,
  title: z.string().max(100).transform(stripHtml).optional().nullable(),
});

// ── /api/share GET ──

export const shareGetSchema = z.object({
  id: z.string().min(4).max(20, 'Invalid share ID'),
});

// ── /api/auto-group ──

export const autoGroupSchema = z.object({
  theme: z.string().trim().min(1).max(200, 'Invalid theme (string, max 200 chars)'),
  quotes: z.array(z.string()).min(1).max(500, 'Invalid quotes array (1-500 items)'),
});

// ── /api/fetch-url ──

export const fetchUrlSchema = z.object({
  url: z.string().url('Invalid URL'),
  extractMode: z.enum(['all', 'quotes', 'main', 'headings']).optional().default('all'),
});

// ── /api/lookup ──

const lookupQuote = z.object({
  text: z.string().min(1),
  hint: z.string().optional().nullable(),
});

export const lookupSchema = z.object({
  quotes: z.array(lookupQuote).min(1).max(20, 'Invalid quotes array (1-20 items)'),
});

// ── Helper: validate and extract first Zod error message ──

export function parseBody(schema, body) {
  const result = schema.safeParse(body);
  if (!result.success) {
    const first = result.error.issues[0];
    return { ok: false, error: first.message };
  }
  return { ok: true, data: result.data };
}
