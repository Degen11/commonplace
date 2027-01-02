// ── Cloud merge helper ──
// Shared logic for merging cloud data into local state.
// Used by QuotesContext.handleCloudData for both quotes and collections.

// When a collection last changed. Ones saved before `updatedAt` existed only
// have `createdAt`, and very old cloud copies have neither.
export const collectionStamp = (c) => c.updatedAt || c.createdAt || 0;
const quoteStamp = (q) => q.updatedAt || 0;

/** One entry per ID, keeping the latest deletion. */
export function mergeTombstones(a, b) {
  const latest = new Map(a.map(e => [e.id, e]));
  for (const e of b) {
    if (typeof e?.id !== "string") continue;
    if (!latest.has(e.id) || (e.deletedAt || 0) > (latest.get(e.id).deletedAt || 0)) latest.set(e.id, e);
  }
  return [...latest.values()];
}

/**
 * Drop items deleted since they last changed. One that changed after its
 * deletion was brought back (Undo), so it stays. Returns the same array if
 * nothing was dropped.
 */
export function withoutDeleted(items, tombstones, stampOf = quoteStamp) {
  if (!items?.length || !tombstones.length) return items;
  const deletedAt = new Map(mergeTombstones([], tombstones).map(e => [e.id, e.deletedAt || 0]));
  const kept = items.filter(item => !(deletedAt.get(item.id) >= stampOf(item)));
  return kept.length === items.length ? items : kept;
}

/** Quotes and collections with their "last changed" time set to now. */
export const touch = (item) => ({ ...item, updatedAt: Date.now() });

/**
 * Merge cloud items into a local array by ID, keeping the newer version
 * when both exist. Returns `prev` unchanged if nothing was modified
 * (preserves React state identity).
 *
 * @param {Array} local - current local items
 * @param {Array} cloud - incoming cloud items
 * Equal timestamps keep the local copy: replacing it would count as a change,
 * and two tabs would then trade writes forever.
 *
 * @param {string|function} timestamp - property to compare for recency, or a function returning it
 * @returns {Array} merged result, or `local` if unchanged
 */
export function mergeByTimestamp(local, cloud, timestamp) {
  if (!cloud?.length) return local;
  const stampOf = typeof timestamp === "function" ? timestamp : item => item[timestamp] || 0;

  const localMap = new Map(local.map(item => [item.id, item]));
  let changed = false;
  const missing = [];

  for (const cloudItem of cloud) {
    const localItem = localMap.get(cloudItem.id);
    if (!localItem) {
      missing.push(cloudItem);
      changed = true;
    } else if (stampOf(cloudItem) > stampOf(localItem)) {
      localMap.set(cloudItem.id, cloudItem);
      changed = true;
    }
  }

  if (!changed) return local;

  const updated = local.map(item => localMap.get(item.id)).filter(Boolean);
  return missing.length > 0 ? [...updated, ...missing] : updated;
}
