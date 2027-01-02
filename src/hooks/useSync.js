// ── Cloud sync hook — TanStack Query edition ──
// Replaces hand-rolled retry/backoff/debounce/ref patterns with
// TanStack Query's built-in mutation retry and query caching.
//
// External API: { deviceId, pull, schedulePush, manualPush, markReady }
// syncStatus, lastSynced, initialLoading are written directly to the Zustand
// store — consumers read them via useQuotesStore.

import { useRef, useCallback, useState, useEffect } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { generateId } from "../utils/uuid";
import { useQuotesStore } from "../stores/quotesStore";
import {
  SYNC_DEBOUNCE_MS, SYNC_MAX_RETRIES, SYNC_INITIAL_DELAY_MS,
  SYNC_ERROR_THROTTLE_MS, SYNC_INDICATOR_DELAY_MS, SYNC_PULL_TIMEOUT_MS, LS_DEVICE_ID, LS_SYNC_ENGAGED,
} from "../config";
import { loadString, saveString } from "../utils/storage";
import { apiRequest, isOffline } from "../utils/api";

function getOrCreateDeviceId() {
  const existing = loadString(LS_DEVICE_ID);
  if (existing) return existing;
  const id = generateId();
  // If the write fails (private mode, quota), sync is disabled for the session
  return saveString(LS_DEVICE_ID, id) ? id : null;
}

// Only a browser that has been here before can have quotes to restore
const isReturningDevice = !!loadString(LS_DEVICE_ID);
const deviceId = getOrCreateDeviceId();

// The server turned the request down, so sending it again can't help. A rate
// limit clears by itself, so that one is worth waiting out.
const isRefusal = (err) => err?.status >= 400 && err.status < 500 && err.status !== 429;

// ── API functions (pure, no hooks) ──

async function fetchSyncData() {
  // A brand-new device ID has nothing saved under it. Asking anyway cost a
  // function call for every first visit, crawlers that run JavaScript included.
  if (!deviceId || !isReturningDevice) return null;
  // Header, not query string: the device ID is the credential for this data,
  // and URLs end up in request logs.
  try {
    return await apiRequest("/api/sync", { headers: { "X-Device-Id": deviceId }, timeoutMs: SYNC_PULL_TIMEOUT_MS });
  } catch (err) {
    // A refusal means there's nothing here for this device. Anything else (a
    // server error, a timeout) says nothing about whether quotes are waiting.
    if (isRefusal(err)) return null;
    throw err;
  }
}

async function pushSyncData(payload) {
  return apiRequest("/api/sync", { body: { device_id: deviceId, ...payload } });
}

// ── Hook ──

export default function useSync({ onCloudData, onSyncError }) {
  const queryClient = useQueryClient();
  const setSyncStatus = useQuotesStore(s => s.setSyncStatus);
  const setLastSynced = useQuotesStore(s => s.setLastSynced);
  const setInitialLoading = useQuotesStore(s => s.setInitialLoading);
  const setRestoreFailed = useQuotesStore(s => s.setRestoreFailed);
  const initialLoadDone = useRef(false);
  const pullFailed = useRef(false);
  const pulling = useRef(null); // the pull in progress, if there is one
  const pushTimer = useRef(null);
  const lastErrorNotified = useRef(0);
  const consecutiveFailures = useRef(0);
  // Only the newest push sets the status; an older one finishing late doesn't
  const pushSeq = useRef(0);
  const slowPushTimer = useRef(null);

  // Latest store data — schedulePush updates it, the push timer reads it.
  const latestData = useRef(null);
  // What the cloud already has from this device, so a routine push can send
  // only the quotes that changed instead of the whole collection. Quotes are
  // never mutated in place (every edit spreads a new object), so a reference
  // check is an exact "changed since last push" test. The server merges by ID,
  // so a partial list is safe; deletions travel separately as tombstones.
  const pushedQuotes = useRef(new Map());
  const pushedMeta = useRef(null);

  const markReady = useCallback(() => {
    initialLoadDone.current = true;
    setInitialLoading(false);
  }, [setInitialLoading]);

  const runPull = useCallback(async () => {
    setRestoreFailed(false);
    try {
      const result = await queryClient.fetchQuery({
        queryKey: ["sync", "pull"],
        queryFn: fetchSyncData,
        staleTime: 0, // Force fresh fetch
        // The default waits for a connection, which leaves "Restoring…" up
        // for as long as the browser is offline
        networkMode: "always",
      });
      if (result?.quotes?.length > 0) {
        onCloudData(result.quotes, result.customCategories || [], result.collections || []);
        // Restoring quotes from the cloud means sync is doing real work for
        // this user (a returning or linked device) — from here on a failed
        // backup is worth surfacing as an error rather than staying silent.
        saveString(LS_SYNC_ENGAGED, "1");
      }
      initialLoadDone.current = true;
      if (pullFailed.current) { pullFailed.current = false; setSyncStatus("idle"); }
    } catch {
      pullFailed.current = true;
      setSyncStatus(isOffline() ? "offline" : "error");
      if (isReturningDevice) setRestoreFailed(true);
    } finally {
      setInitialLoading(false);
    }
  }, [onCloudData, queryClient, setSyncStatus, setInitialLoading, setRestoreFailed]);

  // One at a time: anyone asking while a pull is running gets that same one
  const pull = useCallback(async () => {
    if (!deviceId) return;
    pulling.current ??= runPull().finally(() => { pulling.current = null; });
    await pulling.current;
  }, [runPull]);

  const retryRestore = useCallback(() => {
    setInitialLoading(true);
    pull();
  }, [pull, setInitialLoading]);

  // ── Push: TanStack Query mutation with exponential backoff ──
  const pushMutation = useMutation({
    mutationFn: ({ payload }) => pushSyncData(payload),
    // One after another, so an older version can't land on top of a newer one
    scope: { id: "sync-push" },
    retry: (failures, err) => failures < SYNC_MAX_RETRIES && !isRefusal(err),
    networkMode: "always",
    retryDelay: (attempt) => SYNC_INITIAL_DELAY_MS * Math.pow(2, attempt),
    // "Saved" is only ever shown for a push the server confirmed. A routine one
    // usually lands before the indicator delay, so the pill doesn't flicker on
    // every edit; one the user asked for, or a retry after a failure, shows at once.
    onMutate: ({ showNow }) => {
      const id = ++pushSeq.current;
      clearTimeout(slowPushTimer.current);
      const { syncStatus } = useQuotesStore.getState();
      if (showNow || syncStatus === "error" || syncStatus === "offline") setSyncStatus("syncing");
      else slowPushTimer.current = setTimeout(() => setSyncStatus("syncing"), SYNC_INDICATOR_DELAY_MS);
      return { id };
    },
    onSuccess: (_data, { sent, meta }, { id }) => {
      if (id === pushSeq.current) {
        clearTimeout(slowPushTimer.current);
        setSyncStatus("synced");
      }
      setLastSynced(new Date());
      consecutiveFailures.current = 0;
      for (const q of sent) pushedQuotes.current.set(q.id, q);
      pushedMeta.current = meta;
    },
    onError: (_err, _vars, { id }) => {
      if (id !== pushSeq.current) return;
      clearTimeout(slowPushTimer.current);
      // Offline explains itself, and coming back online sends everything
      if (isOffline()) { setSyncStatus("offline"); return; }
      setSyncStatus("error");
      consecutiveFailures.current++;

      // Nobody explicitly asked for cloud sync — it's a silent best-effort
      // backup from the first device. Don't toast about it failing unless
      // the user has actually engaged with sync (see SyncPill for the same
      // gate on the header pill); still log it so it's visible in devtools.
      if (loadString(LS_SYNC_ENGAGED) !== "1") {
        console.warn("[Commonplace] Background sync failed (not yet surfaced — sync not engaged).");
        return;
      }

      const now = Date.now();
      if (now - lastErrorNotified.current > SYNC_ERROR_THROTTLE_MS) {
        lastErrorNotified.current = now;
        if (onSyncError) {
          onSyncError(
            consecutiveFailures.current > 1
              ? "Cloud backup isn't working right now. Your quotes are still saved in this browser."
              : "Couldn't back up to the cloud. Your quotes are still saved in this browser."
          );
        }
      }
    },
  });

  // mutate is a stable reference in TanStack Query v5 (the mutation object is not) —
  // destructure it so the callbacks below can list it as a dep without churning
  const { mutate: pushMutate } = pushMutation;

  // Build a push from the latest data. `full` sends every quote (manual sync,
  // reconnects); otherwise only quotes the cloud hasn't seen this version of.
  // Returns null when there's nothing to send.
  const buildPush = useCallback((full) => {
    const d = latestData.current;
    if (!d) return null;
    const { quotes, customCats, deletedIds, collections } = d;
    // Never push an empty collection: it would wipe the cloud copy
    if (quotes.length === 0 && !deletedIds?.length) return null;

    const sent = full ? quotes : quotes.filter(q => pushedQuotes.current.get(q.id) !== q);
    const meta = { customCats, collections, deletedIds };
    const prev = pushedMeta.current;
    const metaChanged = !prev || prev.customCats !== customCats
      || prev.collections !== collections || prev.deletedIds !== deletedIds;
    if (!full && sent.length === 0 && !metaChanged) return null;

    const payload = {
      quotes: sent,
      customCategories: customCats,
      collections: collections || [],
    };
    if (deletedIds?.length > 0) payload.deletedIds = deletedIds;
    return { payload, sent, meta };
  }, []);

  // Every push goes through here. It waits for a pull that's still running, and
  // tries a failed one again first: what's sent should include what the cloud
  // already had. With quotes loaded from this browser (markReady) it goes ahead
  // even if that fails, since the server merges.
  const send = useCallback(async ({ full = false, showNow = false } = {}) => {
    if (!deviceId) return;
    if (isOffline()) { setSyncStatus("offline"); return; }
    if (pulling.current || pullFailed.current) {
      if (showNow) setSyncStatus("syncing");
      await pull();
    }
    if (!initialLoadDone.current) return;
    const push = buildPush(full);
    if (push) pushMutate({ ...push, showNow });
    // Nothing left to send, so don't leave an old "Offline" or "Saving…" up
    else setSyncStatus(useQuotesStore.getState().lastSynced ? "synced" : "idle");
  }, [buildPush, pull, pushMutate, setSyncStatus]);

  // ── Debounced push — same API as before ──
  const schedulePush = useCallback((quotes, customCats, deletedIds, collections) => {
    latestData.current = { quotes, customCats, deletedIds, collections };

    // Debounce: clear pending push, schedule new one
    if (pushTimer.current) clearTimeout(pushTimer.current);
    pushTimer.current = setTimeout(() => { send(); }, SYNC_DEBOUNCE_MS);
  }, [send]);

  // Manual sync — push everything immediately with fresh retries
  const manualPush = useCallback(() => {
    if (pushTimer.current) clearTimeout(pushTimer.current);
    consecutiveFailures.current = 0;
    send({ full: true, showNow: true });
  }, [send]);

  // Register manualPush in Zustand store so components can access it directly
  const setManualPush = useQuotesStore(s => s.setManualPush);
  useEffect(() => { setManualPush(manualPush); }, [manualPush, setManualPush]);
  useEffect(() => { useQuotesStore.setState({ retryRestore }); }, [retryRestore]);

  // Follow the connection: say so when it drops, and send everything that
  // piled up when it's back. Returning to the tab after a failed backup is
  // worth another try too, rather than waiting for the next edit.
  useEffect(() => {
    const handleOnline = () => { send({ full: true }); };
    const handleOffline = () => {
      clearTimeout(slowPushTimer.current);
      setSyncStatus("offline");
    };
    const handleVisible = () => {
      if (document.visibilityState === "visible" && useQuotesStore.getState().syncStatus === "error") send({ full: true });
    };
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    document.addEventListener("visibilitychange", handleVisible);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      document.removeEventListener("visibilitychange", handleVisible);
    };
  }, [send, setSyncStatus]);

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      clearTimeout(pushTimer.current);
      clearTimeout(slowPushTimer.current);
    };
  }, []);

  return {
    deviceId,
    pull,
    schedulePush,
    manualPush,
    markReady,
  };
}
