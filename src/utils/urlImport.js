import { apiRequest } from "./api";

// People type "example.com/quotes", so add the https:// for them
export function normalizeUrl(input) {
  const url = input.trim();
  if (!url || /^[a-z][a-z0-9+.-]*:\/\//i.test(url)) return url;
  return `https://${url}`;
}

/**
 * Pull the text lines out of a web page, for UrlPreviewModal to choose from.
 * Throws an error whose message can be shown as is.
 */
export async function fetchUrlPreview(input, extractMode) {
  const url = normalizeUrl(input);
  let host = "";
  try { host = new URL(url).hostname; } catch { /* reported below */ }
  if (!host.includes(".")) throw new Error("That doesn't look like a web address. Try something like example.com/quotes.");
  return apiRequest("/api/fetch-url", { body: { url, extractMode } });
}

export const NO_TEXT_MESSAGE = "We couldn't find any text on that page. Copy the part you want and paste it in instead.";
