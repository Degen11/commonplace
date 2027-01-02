// ── API utilities ──
// Shared fetch helpers to eliminate duplicated timeout/abort/header logic.

import { API_TIMEOUT_MS } from "../config";

export const API_HEADERS = {
  "Content-Type": "application/json",
  "X-Requested-With": "CommonplaceApp",
};

/**
 * Fetch with automatic timeout and optional external abort signal forwarding.
 * Replaces the repeated AbortController + setTimeout + signal-wiring pattern.
 *
 * @param {string} url
 * @param {RequestInit} options - fetch options (signal will be overridden)
 * @param {number} timeoutMs - abort after this many milliseconds
 * @param {AbortSignal} [externalSignal] - optional caller-controlled signal
 * @param {(res: Response) => any} [read] - reads the response. The timeout also
 *   covers this, so a body that stalls halfway can't hang the caller forever.
 * @returns {Promise<any>} what `read` returns, or the Response
 */
export async function fetchWithTimeout(url, options, timeoutMs, externalSignal, read = (res) => res) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timeoutId);
      throw new DOMException("Aborted", "AbortError");
    }
    externalSignal.addEventListener("abort", () => controller.abort(), { once: true });
  }

  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    return await read(res);
  } finally {
    clearTimeout(timeoutId);
  }
}

export const TIMEOUT_MESSAGE = "That took too long to respond. Check your connection and try again.";
export const NETWORK_MESSAGE = "Couldn't connect. Check your internet and try again.";
export const OFFLINE_MESSAGE = "You're offline. Reconnect and try again.";
const SERVER_MESSAGE = "Something went wrong on our end. Try again in a moment.";

export const isOffline = () => typeof navigator !== "undefined" && navigator.onLine === false;

/**
 * Call one of our own /api endpoints: shared headers, a timeout, JSON parsing,
 * and the server's `error` message surfaced as the thrown Error's message.
 * Sends a POST with a JSON body when `body` is given, otherwise a GET.
 *
 * A timeout throws an Error named "TimeoutError" (with TIMEOUT_MESSAGE);
 * aborting via `signal` still throws the usual AbortError. A request that never
 * reached the server throws "NetworkError" with a message fit to show as is, so
 * nobody sees the browser's own "Failed to fetch". When the server gave no
 * reason, the error is marked `generic`. When it's worth trying again after a
 * short wait (a per-minute limit), `retryAfter` says how many seconds.
 *
 * @param {string} path
 * @param {{ body?: any, headers?: object, timeoutMs?: number, signal?: AbortSignal }} [opts]
 * @returns {Promise<any>} parsed JSON response
 */
export async function apiRequest(path, { body, headers, timeoutMs = API_TIMEOUT_MS, signal } = {}) {
  let res, data;
  try {
    [res, data] = await fetchWithTimeout(path, {
      method: body === undefined ? "GET" : "POST",
      headers: { ...API_HEADERS, ...headers },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    }, timeoutMs, signal, async (r) => [r, await r.json().catch(err => {
      if (err?.name === "AbortError") throw err;
      return null;
    })]);
  } catch (err) {
    if (err.name === "AbortError" && !signal?.aborted) {
      const timeoutErr = new Error(TIMEOUT_MESSAGE);
      timeoutErr.name = "TimeoutError";
      throw timeoutErr;
    }
    if (err.name === "TypeError") {
      const networkErr = new Error(isOffline() ? OFFLINE_MESSAGE : NETWORK_MESSAGE, { cause: err });
      networkErr.name = "NetworkError";
      throw networkErr;
    }
    throw err;
  }
  if (!res.ok) {
    const err = new Error(data?.error || SERVER_MESSAGE);
    err.status = res.status;
    err.generic = !data?.error;
    const retryAfter = Number(res.headers?.get?.("Retry-After"));
    if (retryAfter > 0) err.retryAfter = retryAfter;
    throw err;
  }
  return data;
}
