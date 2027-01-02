// ── Shared utility functions ──
// Small, reusable helpers extracted from repeated patterns across the codebase.

// Modifier key as shown in shortcut hints: ⌘ on Apple devices, Ctrl elsewhere
export const MOD_KEY = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform) ? "\u2318" : "Ctrl";

/**
 * Pluralize a word based on count.
 * pluralize(1, "quote") → "1 quote"
 * pluralize(5, "quote") → "5 quotes"
 * pluralize(1, "entry", "entries") → "1 entry"
 */
export function pluralize(count, singular, plural = singular + "s") {
  return `${count} ${pluralWord(count, singular, plural)}`;
}

/**
 * Just the word, for when the count is rendered separately (e.g. styled).
 * pluralWord(1, "quote needs", "quotes need") → "quote needs"
 */
export function pluralWord(count, singular, plural = singular + "s") {
  return count === 1 ? singular : plural;
}

/**
 * Group an array of objects by a key.
 * groupBy([{a:1},{a:2},{a:1}], "a") → {1: [{a:1},{a:1}], 2: [{a:2}]}
 */
export function groupBy(arr, key) {
  const grouped = {};
  for (const item of arr) {
    const k = item[key];
    (grouped[k] = grouped[k] || []).push(item);
  }
  return grouped;
}

/**
 * Count occurrences of each value for a given key.
 * countBy([{a:"x"},{a:"y"},{a:"x"}], "a") → {x: 2, y: 1}
 */
export function countBy(arr, key) {
  const counts = {};
  for (const item of arr) {
    const k = item[key];
    counts[k] = (counts[k] || 0) + 1;
  }
  return counts;
}

// ── Immutable Set helpers ──
// Return new Sets — safe for React state updates like setSelected(prev => addToSet(prev, id)).

/** Return a new Set with `item` added. */
export function addToSet(set, item) { return new Set(set).add(item); }

/** Return a new Set with `item` removed. */
export function removeFromSet(set, item) { const s = new Set(set); s.delete(item); return s; }

/** Return a new Set with `item` toggled (added if missing, removed if present). */
export function toggleInSet(set, item) { const s = new Set(set); s.has(item) ? s.delete(item) : s.add(item); return s; }

/** Return a new Set with all `items` added. */
export function addAllToSet(set, items) { const s = new Set(set); for (const i of items) s.add(i); return s; }

/** Return a new Set with all `items` removed. */
export function removeAllFromSet(set, items) { const s = new Set(set); for (const i of items) s.delete(i); return s; }

// ── Event handlers ──

/** Merge two sets of event handlers; an event both of them handle calls each in turn. */
export function mergeHandlers(a, b) {
  const merged = { ...a, ...b };
  for (const name of Object.keys(a)) {
    if (b[name]) merged[name] = (...args) => { a[name](...args); b[name](...args); };
  }
  return merged;
}

/** First letter uppercased, the rest untouched. */
export const capitalize = s => s.charAt(0).toUpperCase() + s.slice(1);

/** "just now", "40s ago", "5m ago", "3h ago". Null without a date. */
export function formatRelativeTime(date) {
  if (!date) return null;
  const seconds = Math.round((Date.now() - date.getTime()) / 1000);
  if (seconds < 10) return "just now";
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  return `${hours}h ago`;
}
