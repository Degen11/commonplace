import { withApiHandler, RATE_LIMITS } from './_shared.js';
import { sharePostSchema, shareGetSchema, parseBody } from './_schemas.js';
import { loadShare, shareCacheControl, GONE_CACHE_CONTROL, SITE_URL } from './_shareData.js';

const ID_LENGTH = 8;
const EXPIRY_DAYS = 30;

// Generate a short URL-safe ID (a-z, 0-9)
function generateShareId() {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let id = '';
  const bytes = new Uint8Array(ID_LENGTH);
  globalThis.crypto.getRandomValues(bytes);
  for (let i = 0; i < ID_LENGTH; i++) id += chars[bytes[i] % chars.length];
  return id;
}

export default withApiHandler(async (req, res, { supabase }) => {
  // ── GET: Fetch a shared collection ──
  if (req.method === 'GET') {
    const { ok, data: parsed } = parseBody(shareGetSchema, req.query);
    if (!ok) {
      res.setHeader('Cache-Control', GONE_CACHE_CONTROL);
      return res.status(404).json({ error: 'Invalid share ID' });
    }
    const { id } = parsed;

    try {
      const result = await loadShare(supabase, id);
      if (result.status !== 'ok') res.setHeader('Cache-Control', GONE_CACHE_CONTROL);
      if (result.status === 'not_found') return res.status(404).json({ error: 'Shared collection not found' });
      if (result.status === 'expired') return res.status(410).json({ error: 'This shared link has expired' });
      const { data } = result;

      // Increment view count (fire and forget). Views the CDN answers don't get
      // here, so this counts cache misses, not visits.
      // Query builders only have then(), no catch(); calling catch() throws
      supabase.rpc('increment_view_count', { share_id: id }).then(() => {}, () => {});

      res.setHeader('Cache-Control', shareCacheControl(data.expires_at));
      return res.status(200).json({
        quotes: data.quotes,
        title: data.title || null,
        createdAt: data.created_at,
        expiresAt: data.expires_at,
      });
    } catch (err) {
      console.error('Share GET error:', err?.message || err);
      return res.status(500).json({ error: 'Failed to load shared collection' });
    }
  }

  // ── POST: Create a shared collection ──
  if (req.method === 'POST') {
    const { ok, data: parsed, error: validationError } = parseBody(sharePostSchema, req.body);
    if (!ok) return res.status(400).json({ error: validationError });

    const { quotes: validated, title: sanitizedTitle } = parsed;

    if (validated.length === 0) {
      return res.status(400).json({ error: 'No valid quotes found' });
    }

    const id = generateShareId();
    const expiresAt = new Date(Date.now() + EXPIRY_DAYS * 24 * 60 * 60 * 1000).toISOString();

    try {
      const { error } = await supabase
        .from('shared_collections')
        .insert({
          id,
          quotes: validated,
          title: sanitizedTitle,
          expires_at: expiresAt,
        });

      if (error) throw error;

      return res.status(201).json({
        id,
        url: `${SITE_URL}/c/${id}`,
        expiresAt,
        count: validated.length,
      });
    } catch (err) {
      console.error('Share POST error:', err?.message || err);
      return res.status(500).json({ error: 'Failed to create shared link' });
    }
  }

}, {
  methods: ['GET', 'POST'],
  requireJson: false,
  // GET requests (viewing shared collections) skip origin/CSRF checks
  // so external visitors can load shared links
  requireAuth: (req) => req.method !== 'GET',
  rateLimit: RATE_LIMITS.SHARE,
  requireSupabase: true,
});
