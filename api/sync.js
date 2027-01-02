import { withApiHandler, RATE_LIMITS } from './_shared.js';
import { syncPostSchema, uuidV4, parseBody } from './_schemas.js';

// ── Merge by ID: union both sets, keep newer for conflicts, apply deletions ──
function mergeById(clientItems, cloudItems, deletedIds, stampOf) {
  const merged = new Map();

  for (const item of cloudItems) {
    if (item && item.id) merged.set(item.id, item);
  }

  for (const item of clientItems) {
    if (!item || !item.id) continue;
    const existing = merged.get(item.id);
    if (!existing || stampOf(item) >= stampOf(existing)) {
      merged.set(item.id, item);
    }
  }

  if (Array.isArray(deletedIds)) {
    for (const entry of deletedIds) {
      if (!entry || typeof entry.id !== 'string') continue;
      const deletedAt = typeof entry.deletedAt === 'number' ? entry.deletedAt : 0;
      const existing = merged.get(entry.id);
      if (existing && deletedAt >= stampOf(existing)) {
        merged.delete(entry.id);
      }
    }
  }

  return Array.from(merged.values());
}

export const mergeQuotes = (clientQuotes, cloudQuotes, deletedIds) =>
  mergeById(clientQuotes, cloudQuotes, deletedIds, q => q.updatedAt || 0);

// Copies saved before quoteIds were kept only have an ID and a name, so any
// copy that knows its contents beats one that doesn't
export const mergeCollections = (clientCols, cloudCols, deletedIds) =>
  mergeById(clientCols, cloudCols, deletedIds, c => (Array.isArray(c.quoteIds) ? c.updatedAt || c.createdAt || 0 : -1));

// Linked devices share one row. Read it, merge, and write only if nobody else
// wrote in between, otherwise merge again with what they saved.
const MAX_WRITE_ATTEMPTS = 5;
const UNIQUE_VIOLATION = '23505';

async function mergeIntoRow(supabase, deviceId, merge) {
  for (let attempt = 0; attempt < MAX_WRITE_ATTEMPTS; attempt++) {
    const { data: existing, error: readError } = await supabase
      .from('device_data')
      .select('quotes, collections, updated_at')
      .eq('device_id', deviceId)
      .maybeSingle();
    // Not "no row yet": carrying on would replace the whole backup with this push
    if (readError) throw readError;

    const row = merge(existing);
    if (!row) return null;

    if (!existing) {
      const { error } = await supabase.from('device_data').insert({ device_id: deviceId, ...row });
      if (!error) return row;
      if (error.code !== UNIQUE_VIOLATION) throw error;
      continue;
    }

    // updated_at is set by a trigger on every write
    const { data: written, error } = await supabase
      .from('device_data')
      .update(row)
      .eq('device_id', deviceId)
      .eq('updated_at', existing.updated_at)
      .select('device_id');
    if (error) throw error;
    if (written.length > 0) return row;
  }
  throw new Error('row kept changing');
}

export default withApiHandler(async (req, res, { supabase }) => {
  // ── GET: Fetch quotes for a device ──
  if (req.method === 'GET') {
    // The device ID is the only credential for this data, so it's sent as a
    // header to keep it out of URL logs. The query param is the old form, still
    // sent by clients running a cached older build.
    const deviceId = req.headers['x-device-id'] || req.query.device_id;
    const { ok } = parseBody(uuidV4, deviceId);
    if (!ok) return res.status(400).json({ error: 'Invalid device_id' });

    try {
      const { data, error } = await supabase
        .from('device_data')
        .select('quotes, custom_categories, collections, updated_at')
        .eq('device_id', deviceId)
        .maybeSingle();

      if (error) throw error;
      if (!data) return res.status(200).json({ quotes: [], customCategories: [], collections: [], updatedAt: null });

      return res.status(200).json({
        quotes: data.quotes || [],
        customCategories: data.custom_categories || [],
        collections: data.collections || [],
        updatedAt: data.updated_at,
      });
    } catch (err) {
      console.error('Sync GET error:', err?.message || err?.code || 'unknown');
      return res.status(500).json({ error: 'Failed to load data' });
    }
  }

  // ── POST: Save quotes for a device ──
  // (Content-Type enforcement comes from requireJson in the middleware,
  // which skips GET automatically)
  if (req.method === 'POST') {
    const { ok, data: parsed, error: validationError } = parseBody(syncPostSchema, req.body);
    if (!ok) return res.status(400).json({ error: validationError });

    const { device_id, quotes: validated, customCategories: cats, deletedIds, collections: validCollections } = parsed;

    try {
      const saved = await mergeIntoRow(supabase, device_id, (existing) => {
        const merged = mergeQuotes(validated, existing?.quotes || [], deletedIds);
        if (merged.length > 50000) return null;
        return {
          quotes: merged,
          custom_categories: cats,
          collections: mergeCollections(validCollections, existing?.collections || [], deletedIds),
        };
      });
      if (!saved) return res.status(400).json({ error: 'Too many quotes after merge' });

      return res.status(200).json({ ok: true, count: saved.quotes.length, merged: true });
    } catch (err) {
      console.error('Sync POST error:', err?.message || err?.code || 'unknown');
      return res.status(500).json({ error: 'Failed to save data' });
    }
  }
}, {
  methods: ['GET', 'POST'],
  requireJson: true,
  rateLimit: RATE_LIMITS.SYNC,
  requireSupabase: true,
});
