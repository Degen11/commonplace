import {
  API_BATCH_SIZE, API_BATCH_CHARS, API_BATCH_CONCURRENCY, IDENTIFY_TEXT_CHARS, IDENTIFY_HINT_CHARS,
  RATE_LIMIT_MAX_WAITS, RATE_LIMIT_MAX_WAIT_S,
} from "../config";

/** Whether the AI only sees the start of this entry (see toIdentifyItem). */
export const isCutForAI = (item) => item.text.length > IDENTIFY_TEXT_CHARS;

/**
 * What /api/identify is sent for one entry. A very long one is cut: its start
 * is enough to recognize it, and whole it could put the request over the limit.
 */
export function toIdentifyItem(item) {
  const c = item.lookupCandidate;
  return {
    text: item.text.slice(0, IDENTIFY_TEXT_CHARS),
    hint: item.hint?.slice(0, IDENTIFY_HINT_CHARS) || null,
    candidate: c ? { source: String(c.source || "").slice(0, IDENTIFY_HINT_CHARS), category: String(c.category || "") } : null,
  };
}

// The prompt also numbers each entry and explains its candidate
const PROMPT_OVERHEAD = 180;
const promptSize = (item) => {
  const { text, hint, candidate } = toIdentifyItem(item);
  return text.length + (hint?.length || 0) + (candidate ? candidate.source.length + candidate.category.length : 0) + PROMPT_OVERHEAD;
};

/** Split entries into batches the server will accept: by count and by size. */
export function makeBatches(items, batchSize = API_BATCH_SIZE) {
  const batches = [];
  let batch = [], size = 0;
  for (const item of items) {
    const itemSize = promptSize(item);
    if (batch.length > 0 && (batch.length >= batchSize || size + itemSize > API_BATCH_CHARS)) {
      batches.push(batch);
      batch = []; size = 0;
    }
    batch.push(item);
    size += itemSize;
  }
  if (batch.length > 0) batches.push(batch);
  return batches;
}

// Resolves early if the signal aborts; the caller checks it
const sleep = (ms, signal) => new Promise(resolve => {
  const done = () => { clearTimeout(timer); signal?.removeEventListener("abort", done); resolve(); };
  const timer = setTimeout(done, ms);
  signal?.addEventListener("abort", done, { once: true });
});

// Run `identifyBatch` over `items` in chunks (makeBatches) — the one batch loop
// shared by the processing pipeline and bulk re-identify, so both get the same
// retry and failure reporting.
//
// - Concurrent: up to `concurrency` chunks are in flight at once, but results
//   are still handed to onResults in chunk order, so callers see the same
//   sequence as a serial loop. A new chunk starts as each one is handled.
// - Each failed chunk is retried once. A chunk that fails twice is reported via
//   `onFailed` and its items are returned in `failed`; the remaining chunks
//   still run (one bad batch never blocks the rest). A 4xx refusal (bad input,
//   rate limit, daily AI cap) isn't retried, since sending it again can't
//   succeed and only spends more of the caller's limit.
// - The per-minute limit is the exception: the server says how long to wait
//   (`retryAfter`), so every batch holds off that long and then carries on.
//   A few hundred entries go past it, and they'd otherwise mostly fail.
// - An AbortError (or an aborted `signal`) stops the loop and returns
//   `aborted: true`.
//
// Callbacks (all optional):
//   onBatchStart(index, total)   — a chunk's request is about to start (chunks
//                                  start ahead of the one being handled)
//   onResults(chunk, results)    — a chunk succeeded (results[i].i indexes chunk)
//   onFailed(chunk, error)       — a chunk failed on both attempts
//   onWait(seconds)              — holding off for the per-minute limit
export async function identifyInBatches(items, identifyBatch, {
  withFormatting = false, signal, batchSize = API_BATCH_SIZE,
  concurrency = API_BATCH_CONCURRENCY,
  onBatchStart, onResults, onFailed, onWait,
} = {}) {
  const batches = makeBatches(items, batchSize);

  const failed = [];
  const isAbort = (err) => err?.name === "AbortError" || signal?.aborted;
  const isClientRefusal = (err) => Number.isInteger(err?.status) && err.status >= 400 && err.status < 500;

  let resumeAt = 0; // shared, so batches in flight together wait out the limit once
  const send = async (chunk) => {
    for (let waits = 0; ; waits++) {
      while (Date.now() < resumeAt && !signal?.aborted) await sleep(resumeAt - Date.now(), signal);
      if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
      try {
        return await identifyBatch(chunk, withFormatting, signal);
      } catch (err) {
        if (!err?.retryAfter || waits >= RATE_LIMIT_MAX_WAITS || signal?.aborted) throw err;
        const seconds = Math.min(err.retryAfter, RATE_LIMIT_MAX_WAIT_S);
        if (Date.now() >= resumeAt) onWait?.(seconds);
        resumeAt = Math.max(resumeAt, Date.now() + seconds * 1000);
      }
    }
  };

  const inFlight = new Map();
  const launch = (b) => {
    if (b >= batches.length || signal?.aborted) return;
    onBatchStart?.(b, batches.length);
    const request = send(batches[b]);
    // Awaited later, in order. Until then, a rejection here isn't "unhandled".
    request.catch(() => {});
    inFlight.set(b, request);
  };
  for (let b = 0; b < Math.max(1, concurrency); b++) launch(b);

  for (let b = 0; b < batches.length; b++) {
    if (signal?.aborted) return { failed, aborted: true };
    const chunk = batches[b];

    let results = null;
    try {
      results = await inFlight.get(b);
    } catch (err) {
      if (isAbort(err)) return { failed, aborted: true };
      if (isClientRefusal(err)) {
        failed.push(...chunk);
        onFailed?.(chunk, err);
      } else {
        // Retry this chunk once before reporting it as failed
        try {
          results = await send(chunk);
        } catch (retryErr) {
          if (isAbort(retryErr)) return { failed, aborted: true };
          failed.push(...chunk);
          onFailed?.(chunk, retryErr);
        }
      }
    }
    inFlight.delete(b);
    if (signal?.aborted) return { failed, aborted: true };

    // Refill the window before handling this chunk's results
    launch(b + Math.max(1, concurrency));

    if (results) onResults?.(chunk, results);
  }

  return { failed, aborted: false };
}
