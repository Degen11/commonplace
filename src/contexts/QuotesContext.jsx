// ── QuotesContext — side-effects-only provider ──
// All state is consumed directly from the Zustand store (useQuotesStore).
// This file handles mount-time side effects only:
//   - Shared / public link decoding
//   - Initial cloud pull via useSync
//   - Debounced push to Supabase on state changes
//   - Storage limit toast (needs ToastContext)

import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { useToastContext } from "./ToastContext";
import { useQuotesStore, isShareHash } from "../stores/quotesStore";
import useSync from "../hooks/useSync";
import { generateId } from "../utils/uuid";
import { fetchWithTimeout, isOffline } from "../utils/api";
import {
  MAX_QUOTE_TEXT_LENGTH, MAX_SOURCE_LENGTH, MAX_CATEGORY_LENGTH, MAX_SHARE_ITEMS,
  API_TIMEOUT_MS,
  LS_QUOTES, LS_CATS,
  SHARE_HASH_PREFIX,
} from "../config";
import { loadString, removeFromStorage } from "../utils/storage";
import { exportJSON } from "../utils/export";
import { getPublicShareId } from "../utils/shareLinks";
import { pluralize } from "../utils/helpers";

export function validateShareQuote(raw) {
  if (!Array.isArray(raw) || raw.length < 3) return null;
  const [text, source, category, fav] = raw;
  if (typeof text !== "string" || typeof source !== "string" || typeof category !== "string") return null;
  if (text.length === 0 || text.length > MAX_QUOTE_TEXT_LENGTH) return null;
  if (source.length > MAX_SOURCE_LENGTH) return null;
  if (category.length > MAX_CATEGORY_LENGTH) return null;
  const clean = (s) => s.replace(/<[^>]*>/g, "").trim();
  return {
    id: generateId(),
    text: clean(text),
    source: clean(source),
    category: clean(category),
    confidence: "high",
    favorite: fav === 1,
    updatedAt: Date.now(),
  };
}

export function safeDecodeShareData(hash) {
  try {
    if (hash.length > 1_000_000) return null;
    const bytes = Uint8Array.from(atob(hash), c => c.charCodeAt(0));
    const json = new TextDecoder().decode(bytes);
    const arr = JSON.parse(json);
    if (!Array.isArray(arr) || arr.length === 0 || arr.length > MAX_SHARE_ITEMS) return null;
    const validated = arr.map(validateShareQuote).filter(Boolean);
    return validated.length > 0 ? validated : null;
  } catch {
    return null;
  }
}

export function QuotesProvider({ children }) {
  const { showToast } = useToastContext();

  // ── State needed for side effects ──
  const quotes = useQuotesStore(s => s.quotes);
  const customCats = useQuotesStore(s => s.customCats);
  const collections = useQuotesStore(s => s.collections);
  const isSharedView = useQuotesStore(s => s.isSharedView);
  const showShared = useQuotesStore(s => s.showShared);
  const setSharedLink = useQuotesStore(s => s.setSharedLink);
  const storageFull = useQuotesStore(s => s.storageFull);
  const handleCloudData = useQuotesStore(s => s.handleCloudData);

  // ── Storage limit warning (needs toast) ──
  const storageLimitWarned = useRef(false);
  useEffect(() => {
    if (storageLimitWarned.current) return;
    const state = useQuotesStore.getState();
    if (state._storageLimitHit) {
      storageLimitWarned.current = true;
      showToast("Your library is close to this browser's storage limit. Exporting a backup now and then is a good idea.");
    }
  }, [quotes, showToast]);

  // Storage refused the last save, so a refresh would lose it. Stays up until
  // it's dealt with or a later save goes through.
  useEffect(() => {
    if (!storageFull) return undefined;
    const id = showToast(
      "This browser is out of storage, so your latest changes aren't saved here. Export a backup to keep them.",
      "Export",
      () => { const s = useQuotesStore.getState(); exportJSON(s.quotes, s.collections); },
      "error",
      { duration: Infinity },
    );
    return () => { toast.dismiss(id); };
  }, [storageFull, showToast]);

  // ── Cloud sync via useSync (TanStack Query) — state written to Zustand store ──
  const { pull, schedulePush, markReady } = useSync({
    onCloudData: handleCloudData,
    onSyncError: (message) => showToast(message, "Try again", () => useQuotesStore.getState().manualPush(), "error"),
  });

  // ── Push to Supabase whenever quotes/categories change ──
  useEffect(() => {
    if (isSharedView) return;
    const deletedIds = useQuotesStore.getState()._deletedIds;
    if (quotes.length === 0 && deletedIds.length === 0) return;
    schedulePush(quotes, customCats, deletedIds, collections);
  }, [quotes, customCats, collections, isSharedView, schedulePush]);

  // A shared link opened in a tab that already has the app (or going back from
  // one) only changes the part after "#", which doesn't load the page again
  useEffect(() => {
    const onHashChange = () => {
      const { isSharedView: viewing, sharedLink } = useQuotesStore.getState();
      if (isShareHash() || viewing || sharedLink.status !== "idle") window.location.reload();
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  // ── Mount: shared link OR mark ready / pull from cloud ──
  useEffect(() => {
    const hash = window.location.hash.slice(1);

    // 1a. Base64 shared link
    if (hash.startsWith(SHARE_HASH_PREFIX)) {
      const decoded = safeDecodeShareData(hash.slice(SHARE_HASH_PREFIX.length));
      if (decoded?.length > 0) {
        showShared(decoded);
        setSharedLink({ status: "idle" });
        // Nothing is pushed while viewing, but "Make it yours" needs backups on
        markReady();
        document.title = `Shared Collection (${decoded.length} quotes) — Commonplace`;
        const metaDesc = document.querySelector('meta[name="description"]');
        if (metaDesc) metaDesc.setAttribute("content", `A shared collection of ${decoded.length} quotes — Commonplace`);
        return;
      }
      setSharedLink({ status: "failed", reason: "corrupted" });
      return;
    }

    // 1b. Public collection link (/c/<id>, or legacy #p=<id>)
    const shareId = getPublicShareId();
    if (shareId) {
      const load = async () => {
        setSharedLink({ status: "loading" });
        try {
          const r = await fetchWithTimeout(
            `/api/share?id=${encodeURIComponent(shareId)}`,
            {},
            API_TIMEOUT_MS,
            undefined,
            // Read here, so a body that stalls is covered by the timeout too
            async (res) => ({ status: res.status, ok: res.ok, data: res.ok ? await res.json() : null }),
          );
          if (r.status === 410) throw new Error("expired");
          if (r.status === 404) throw new Error("not_found");
          if (!r.ok) throw new Error("fetch_failed");

          const { data } = r;
          if (!Array.isArray(data?.quotes) || data.quotes.length === 0) {
            throw new Error("empty");
          }

          const reconstructed = data.quotes.map(q =>
            Array.isArray(q) ? validateShareQuote(q) : (q.id ? q : null)
          ).filter(Boolean);
          if (reconstructed.length === 0) throw new Error("empty");

          showShared(reconstructed);
          setSharedLink({ status: "idle" });
          markReady();
          if (data.title) {
            document.title = `${data.title} — Commonplace`;
            const metaDesc = document.querySelector('meta[name="description"]');
            if (metaDesc) metaDesc.setAttribute("content", `Shared collection: "${data.title}" (${reconstructed.length} quotes) — Commonplace`);
            showToast(`Viewing "${data.title}" (${pluralize(reconstructed.length, "quote")})`);
          }
        } catch (err) {
          const known = ["expired", "not_found", "empty"].includes(err.message);
          setSharedLink({ status: "failed", reason: known ? err.message : isOffline() ? "offline" : "unreachable" });
        }
      };
      useQuotesStore.setState({ retrySharedLink: load });
      load();
      return;
    }
    // A share address with no usable ID in it
    if (useQuotesStore.getState().sharedLink.status === "loading") {
      setSharedLink({ status: "failed", reason: "not_found" });
      return;
    }

    // 2. If quotes were loaded synchronously from localStorage, mark ready
    // (raw read + local JSON.parse so corrupt data can be detected and toasted,
    // unlike loadFromStorage which silently falls back)
    const saved = loadString(LS_QUOTES);
    if (saved) {
      try {
        const q = JSON.parse(saved);
        if (q?.length > 0) {
          markReady();
          pull();
          return;
        }
      } catch {
        showToast("Saved session couldn\u2019t be loaded. Starting fresh.", null, null, "error");
        removeFromStorage(LS_QUOTES, LS_CATS);
      }
    }

    // 3. No local data — pull from Supabase
    pull();
  }, [showToast, pull, markReady, showShared, setSharedLink]);

  return children;
}
