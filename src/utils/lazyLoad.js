// ── Loading code and assets that may not arrive ──
// Lazy chunks fail on a flaky connection, and 404 when a new version was
// deployed while the tab was open. These keep a missing one from hanging or
// crashing the screen that asked for it.

const RETRY_DELAYS_MS = [500, 1500];

// Run a dynamic import, trying again before giving up. React.lazy remembers a
// rejection for good, so the retrying has to happen in here.
export async function importWithRetry(load) {
  for (const delay of RETRY_DELAYS_MS) {
    try {
      return await load();
    } catch {
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }
  return load();
}

// Whether an error is a chunk that failed to download. Each browser words it
// its own way.
export function isChunkLoadError(err) {
  return /dynamically imported module|importing a module script failed|unable to preload/i.test(err?.message || "");
}

// `promise`, but rejecting with a TimeoutError if it takes longer than `ms`
export function withDeadline(promise, ms) {
  let timer;
  const deadline = new Promise((_, reject) => {
    timer = setTimeout(() => reject(Object.assign(new Error("Timed out"), { name: "TimeoutError" })), ms);
  });
  return Promise.race([promise, deadline]).finally(() => clearTimeout(timer));
}
