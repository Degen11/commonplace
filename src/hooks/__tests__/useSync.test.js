// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createElement } from "react";
import { renderHook, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// useSync talks to /api/sync only through apiRequest — stub it so the hook's
// real debounce, guards, mutation retry and error throttling all run.
vi.mock("../../utils/api", async (importOriginal) => ({ ...await importOriginal(), apiRequest: vi.fn() }));

import { apiRequest } from "../../utils/api";
import useSync from "../useSync";
import { useQuotesStore } from "../../stores/quotesStore";
import {
  SYNC_DEBOUNCE_MS, SYNC_INDICATOR_DELAY_MS, SYNC_ERROR_THROTTLE_MS, LS_DEVICE_ID, LS_SYNC_ENGAGED,
} from "../../config";

// Long enough for every retry of a failing push (2s, 4s, 8s, 16s backoff)
const ALL_RETRIES_MS = 60_000;

const q = (id, text = `Quote ${id}`) => ({ id, text, source: "Author", category: "Book" });

function setup({ onCloudData = vi.fn(), onSyncError = vi.fn() } = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }) => createElement(QueryClientProvider, { client: queryClient }, children);
  const hook = renderHook(() => useSync({ onCloudData, onSyncError }), { wrapper });
  return { ...hook, onCloudData, onSyncError, queryClient };
}

// The hook gates pushes on the initial load having finished
async function ready(result) {
  await act(async () => { result.current.markReady(); });
}

async function advance(ms) {
  await act(async () => { await vi.advanceTimersByTimeAsync(ms); });
}

const pushCalls = () => apiRequest.mock.calls.filter(([, opts]) => opts?.body !== undefined);

beforeEach(() => {
  vi.useFakeTimers();
  apiRequest.mockReset();
  localStorage.removeItem(LS_SYNC_ENGAGED);
  useQuotesStore.setState({ syncStatus: "idle", lastSynced: null, initialLoading: true });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("useSync — device ID", () => {
  it("creates and persists a device ID", () => {
    const { result } = setup();
    expect(result.current.deviceId).toMatch(/^[0-9a-f-]{36}$/);
    expect(localStorage.getItem(LS_DEVICE_ID)).toBe(result.current.deviceId);
  });
});

describe("useSync — pull", () => {
  it("sends the device ID as a header and hands cloud quotes to onCloudData", async () => {
    const cloud = { quotes: [q("a")], customCategories: ["Mine"], collections: [{ id: "c1" }] };
    apiRequest.mockResolvedValue(cloud);
    const { result, onCloudData } = setup();

    await act(async () => { await result.current.pull(); });

    expect(apiRequest).toHaveBeenCalledWith("/api/sync", expect.objectContaining({ headers: { "X-Device-Id": result.current.deviceId } }));
    expect(onCloudData).toHaveBeenCalledWith(cloud.quotes, ["Mine"], [{ id: "c1" }]);
    expect(localStorage.getItem(LS_SYNC_ENGAGED)).toBe("1");
    expect(useQuotesStore.getState().initialLoading).toBe(false);
  });

  it("does not call onCloudData or engage sync when the cloud is empty", async () => {
    apiRequest.mockResolvedValue({ quotes: [] });
    const { result, onCloudData } = setup();

    await act(async () => { await result.current.pull(); });

    expect(onCloudData).not.toHaveBeenCalled();
    expect(localStorage.getItem(LS_SYNC_ENGAGED)).toBeNull();
    expect(useQuotesStore.getState().initialLoading).toBe(false);
  });

  it("treats an HTTP error as 'no cloud data' (status stays idle)", async () => {
    apiRequest.mockRejectedValue(Object.assign(new Error("Not found"), { status: 404 }));
    const { result, onCloudData } = setup();

    await act(async () => { await result.current.pull(); });

    expect(onCloudData).not.toHaveBeenCalled();
    expect(useQuotesStore.getState().syncStatus).toBe("idle");
    expect(useQuotesStore.getState().initialLoading).toBe(false);
  });

  it("sets syncStatus to error on a network failure", async () => {
    apiRequest.mockRejectedValue(new TypeError("Failed to fetch"));
    const { result } = setup();

    await act(async () => { await result.current.pull(); });

    expect(useQuotesStore.getState().syncStatus).toBe("error");
    expect(useQuotesStore.getState().initialLoading).toBe(false);
  });

  it("a server error is a failed pull, not an empty cloud", async () => {
    apiRequest.mockRejectedValue(Object.assign(new Error("Failed to load data"), { status: 500 }));
    const { result } = setup();
    await act(async () => { await result.current.pull(); });
    expect(useQuotesStore.getState().syncStatus).toBe("error");
    expect(useQuotesStore.getState().initialLoading).toBe(false);
  });

  it("gives up at once when offline, instead of waiting for a connection", async () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    apiRequest.mockRejectedValue(new TypeError("Failed to fetch"));
    const { result } = setup();
    await act(async () => { await result.current.pull(); });
    expect(useQuotesStore.getState().syncStatus).toBe("offline");
    expect(useQuotesStore.getState().initialLoading).toBe(false);
  });

  it("after a failed pull, the next push pulls again first and then goes through", async () => {
    apiRequest.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    const { result } = setup();
    await act(async () => { await result.current.pull(); });
    apiRequest.mockReset().mockResolvedValue({ quotes: [] });

    act(() => { result.current.schedulePush([q("a")], [], [], []); });
    await advance(SYNC_DEBOUNCE_MS);

    expect(apiRequest.mock.calls[0][1].body).toBeUndefined();
    expect(pushCalls()).toHaveLength(1);
    expect(useQuotesStore.getState().syncStatus).toBe("synced");
  });

  it("a successful pull unlocks pushes", async () => {
    apiRequest.mockResolvedValue({ quotes: [] });
    const { result } = setup();
    await act(async () => { await result.current.pull(); });
    apiRequest.mockClear();

    act(() => { result.current.schedulePush([q("a")], [], [], []); });
    await advance(SYNC_DEBOUNCE_MS);

    expect(pushCalls()).toHaveLength(1);
  });
});

describe("useSync — debounced push", () => {
  it("pushes only the latest payload once the debounce elapses", async () => {
    apiRequest.mockResolvedValue({ ok: true });
    const { result } = setup();
    await ready(result);

    act(() => {
      result.current.schedulePush([q("a")], [], [], []);
      result.current.schedulePush([q("a"), q("b")], ["Mine"], [{ id: "x", deletedAt: 1 }], [{ id: "c1" }]);
    });

    await advance(SYNC_DEBOUNCE_MS - 1);
    expect(pushCalls()).toHaveLength(0);

    await advance(1);
    expect(pushCalls()).toHaveLength(1);
    expect(pushCalls()[0]).toEqual(["/api/sync", {
      body: {
        device_id: result.current.deviceId,
        quotes: [q("a"), q("b")],
        customCategories: ["Mine"],
        collections: [{ id: "c1" }],
        deletedIds: [{ id: "x", deletedAt: 1 }],
      },
    }]);
    expect(useQuotesStore.getState().syncStatus).toBe("synced");
    expect(useQuotesStore.getState().lastSynced).toBeInstanceOf(Date);
  });

  it("omits deletedIds when there are none and defaults collections to []", async () => {
    apiRequest.mockResolvedValue({ ok: true });
    const { result } = setup();
    await ready(result);

    act(() => { result.current.schedulePush([q("a")], [], [], undefined); });
    await advance(SYNC_DEBOUNCE_MS);

    const { body } = pushCalls()[0][1];
    expect(body).not.toHaveProperty("deletedIds");
    expect(body.collections).toEqual([]);
  });

  it("does not push before the initial load has finished", async () => {
    apiRequest.mockResolvedValue({ ok: true });
    const { result } = setup();

    act(() => { result.current.schedulePush([q("a")], [], [], []); });
    await advance(SYNC_DEBOUNCE_MS * 2);

    expect(pushCalls()).toHaveLength(0);
  });

  it("never pushes an empty collection (would wipe the cloud copy)", async () => {
    apiRequest.mockResolvedValue({ ok: true });
    const { result } = setup();
    await ready(result);

    act(() => { result.current.schedulePush([], [], [], []); });
    await advance(SYNC_DEBOUNCE_MS * 2);

    expect(pushCalls()).toHaveLength(0);
    expect(useQuotesStore.getState().syncStatus).toBe("idle");
  });

  it("does push an empty quote list when it carries deletions", async () => {
    apiRequest.mockResolvedValue({ ok: true });
    const { result } = setup();
    await ready(result);

    act(() => { result.current.schedulePush([], [], [{ id: "x", deletedAt: 1 }], []); });
    await advance(SYNC_DEBOUNCE_MS);

    expect(pushCalls()).toHaveLength(1);
    expect(pushCalls()[0][1].body.deletedIds).toEqual([{ id: "x", deletedAt: 1 }]);
  });

  it("manualPush sends the latest payload immediately and cancels the pending debounce", async () => {
    apiRequest.mockResolvedValue({ ok: true });
    const { result } = setup();
    await ready(result);

    act(() => { result.current.schedulePush([q("a")], [], [], []); });
    await act(async () => { result.current.manualPush(); });
    await advance(0);
    expect(pushCalls()).toHaveLength(1);

    await advance(SYNC_DEBOUNCE_MS * 2);
    expect(pushCalls()).toHaveLength(1);
  });

  it("registers manualPush in the store", () => {
    const { result } = setup();
    expect(useQuotesStore.getState().manualPush).toBe(result.current.manualPush);
  });
});

describe("useSync — status", () => {
  it("only says saved once the server has confirmed it", async () => {
    let confirm;
    apiRequest.mockImplementation(() => new Promise(resolve => { confirm = resolve; }));
    const { result } = setup();
    await ready(result);
    act(() => { result.current.schedulePush([q("a")], [], [], []); });

    await advance(SYNC_DEBOUNCE_MS);
    expect(useQuotesStore.getState().syncStatus).toBe("idle");
    await advance(SYNC_INDICATOR_DELAY_MS);
    expect(useQuotesStore.getState().syncStatus).toBe("syncing");
    expect(useQuotesStore.getState().lastSynced).toBeNull();

    await act(async () => { confirm({ ok: true }); });
    expect(useQuotesStore.getState().syncStatus).toBe("synced");
    expect(useQuotesStore.getState().lastSynced).toBeInstanceOf(Date);
  });

  it("follows the connection dropping and coming back", async () => {
    apiRequest.mockResolvedValue({ ok: true });
    const { result } = setup();
    await ready(result);
    act(() => { window.dispatchEvent(new Event("offline")); });
    expect(useQuotesStore.getState().syncStatus).toBe("offline");
    await act(async () => { window.dispatchEvent(new Event("online")); });
    expect(useQuotesStore.getState().syncStatus).toBe("idle"); // nothing to send
  });

  it("doesn't retry a request the server refused", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    apiRequest.mockRejectedValue(Object.assign(new Error("Too many quotes after merge"), { status: 400 }));
    const { result } = setup();
    await ready(result);
    act(() => { result.current.schedulePush([q("a")], [], [], []); });
    await advance(ALL_RETRIES_MS);
    expect(pushCalls()).toHaveLength(1);
    expect(useQuotesStore.getState().syncStatus).toBe("error");
  });
});

describe("useSync — push failures", () => {
  async function failPush(result) {
    act(() => { result.current.schedulePush([q("a")], [], [], []); });
    await advance(SYNC_DEBOUNCE_MS + ALL_RETRIES_MS);
  }

  it("retries with backoff, then sets syncStatus to error", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    apiRequest.mockRejectedValue(new Error("Server down"));
    const { result } = setup();
    await ready(result);

    await failPush(result);

    // 1 attempt + SYNC_MAX_RETRIES (4) retries
    expect(pushCalls()).toHaveLength(5);
    expect(useQuotesStore.getState().syncStatus).toBe("error");
  });

  it("stays silent (no onSyncError) until the user has engaged with sync", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    apiRequest.mockRejectedValue(new Error("Server down"));
    const { result, onSyncError } = setup();
    await ready(result);

    await failPush(result);

    expect(onSyncError).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/sync not engaged/));
  });

  it("throttles onSyncError to one toast per SYNC_ERROR_THROTTLE_MS once engaged", async () => {
    localStorage.setItem(LS_SYNC_ENGAGED, "1");
    apiRequest.mockRejectedValue(new Error("Server down"));
    const { result, onSyncError } = setup();
    await ready(result);

    await failPush(result);
    expect(onSyncError).toHaveBeenCalledTimes(1);
    expect(onSyncError).toHaveBeenLastCalledWith("Couldn't back up to the cloud. Your quotes are still saved in this browser.");

    // A second failure inside the throttle window is not surfaced
    await failPush(result);
    expect(onSyncError).toHaveBeenCalledTimes(1);

    // Once the window passes, the next failure is surfaced — and since it's
    // no longer the first in a row, with the "isn't working" wording
    await advance(SYNC_ERROR_THROTTLE_MS);
    await failPush(result);
    expect(onSyncError).toHaveBeenCalledTimes(2);
    expect(onSyncError).toHaveBeenLastCalledWith("Cloud backup isn't working right now. Your quotes are still saved in this browser.");
  });

  it("a success resets the consecutive-failure count", async () => {
    localStorage.setItem(LS_SYNC_ENGAGED, "1");
    apiRequest.mockRejectedValue(new Error("Server down"));
    const { result, onSyncError } = setup();
    await ready(result);

    await failPush(result);
    apiRequest.mockResolvedValue({ ok: true });
    act(() => { result.current.schedulePush([q("a")], [], [], []); });
    await advance(SYNC_DEBOUNCE_MS);
    expect(useQuotesStore.getState().syncStatus).toBe("synced");

    apiRequest.mockRejectedValue(new Error("Server down"));
    await advance(SYNC_ERROR_THROTTLE_MS);
    await failPush(result);
    expect(onSyncError).toHaveBeenCalledTimes(2);
    expect(onSyncError).toHaveBeenLastCalledWith("Couldn't back up to the cloud. Your quotes are still saved in this browser.");
  });

  it("re-pushes the latest payload when the browser comes back online", async () => {
    apiRequest.mockResolvedValue({ ok: true });
    const { result } = setup();
    await ready(result);
    act(() => { result.current.schedulePush([q("a")], [], [], []); });
    await advance(SYNC_DEBOUNCE_MS);
    expect(pushCalls()).toHaveLength(1);

    await act(async () => { window.dispatchEvent(new Event("online")); });
    await advance(0);

    expect(pushCalls()).toHaveLength(2);
    expect(pushCalls()[1][1].body.quotes).toEqual([q("a")]);
  });
});

describe("useSync — delta push", () => {
  async function pushOnce(result, ...args) {
    act(() => { result.current.schedulePush(...args); });
    await advance(SYNC_DEBOUNCE_MS);
  }

  it("sends only quotes that changed since the last successful push", async () => {
    apiRequest.mockResolvedValue({ ok: true });
    const { result } = setup();
    await ready(result);
    const a = q("a"), b = q("b");
    const cats = [], cols = [];

    await pushOnce(result, [a, b], cats, [], cols);
    expect(pushCalls()[0][1].body.quotes).toEqual([a, b]);

    const b2 = { ...b, favorite: true };
    const c = q("c");
    await pushOnce(result, [a, b2, c], cats, [], cols);
    expect(pushCalls()).toHaveLength(2);
    expect(pushCalls()[1][1].body.quotes).toEqual([b2, c]);
  });

  it("skips the push entirely when nothing changed", async () => {
    apiRequest.mockResolvedValue({ ok: true });
    const { result } = setup();
    await ready(result);
    const quotes = [q("a")], cats = [], dels = [], cols = [];

    await pushOnce(result, quotes, cats, dels, cols);
    await pushOnce(result, [...quotes], cats, dels, cols);
    expect(pushCalls()).toHaveLength(1);
  });

  it("still pushes when only categories, collections or deletions changed", async () => {
    apiRequest.mockResolvedValue({ ok: true });
    const { result } = setup();
    await ready(result);
    const a = q("a"), cols = [];

    await pushOnce(result, [a], [], [], cols);
    await pushOnce(result, [a], ["Mine"], [], cols);
    expect(pushCalls()).toHaveLength(2);
    expect(pushCalls()[1][1].body).toMatchObject({ quotes: [], customCategories: ["Mine"] });
  });

  it("re-sends quotes from a failed push on the next one", async () => {
    const { result } = setup();
    await ready(result);
    const a = q("a"), cats = [], cols = [];

    apiRequest.mockRejectedValue(new Error("Server down"));
    await pushOnce(result, [a], cats, [], cols);
    await advance(ALL_RETRIES_MS);

    apiRequest.mockReset();
    apiRequest.mockResolvedValue({ ok: true });
    const b = q("b");
    await pushOnce(result, [a, b], cats, [], cols);
    expect(pushCalls()).toHaveLength(1);
    expect(pushCalls()[0][1].body.quotes).toEqual([a, b]);
  });

  it("manualPush always sends the full collection", async () => {
    apiRequest.mockResolvedValue({ ok: true });
    const { result } = setup();
    await ready(result);
    const quotes = [q("a"), q("b")];

    await pushOnce(result, quotes, [], [], []);
    await act(async () => { result.current.manualPush(); });
    await advance(0);
    expect(pushCalls()).toHaveLength(2);
    expect(pushCalls()[1][1].body.quotes).toEqual(quotes);
  });
});

describe("useSync — ordering", () => {
  const defer = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };

  it("waits for a pull that's still running before it pushes", async () => {
    const pull = defer();
    apiRequest.mockImplementation((_, opts) => (opts?.body === undefined ? pull.promise : Promise.resolve({ ok: true })));
    const { result } = setup();
    await act(async () => { result.current.markReady(); result.current.pull(); });
    act(() => { result.current.schedulePush([q("a")], [], [], []); });
    await advance(SYNC_DEBOUNCE_MS + 100);
    expect(pushCalls()).toHaveLength(0);
    await act(async () => { pull.resolve({ quotes: [], customCategories: [], collections: [] }); });
    await advance(100);
    expect(pushCalls()).toHaveLength(1);
  });

  it("sends one push at a time, so an older one can't land last", async () => {
    const first = defer();
    apiRequest.mockImplementationOnce(() => first.promise).mockResolvedValue({ ok: true });
    const { result } = setup();
    await ready(result);
    act(() => { result.current.schedulePush([q("a")], [], [], []); });
    await advance(SYNC_DEBOUNCE_MS + 100);
    act(() => { result.current.schedulePush([q("a"), q("b")], [], [], []); });
    await advance(SYNC_DEBOUNCE_MS + 100);
    expect(pushCalls()).toHaveLength(1);
    await act(async () => { first.resolve({ ok: true }); });
    await advance(100);
    expect(pushCalls()).toHaveLength(2);
  });
});
