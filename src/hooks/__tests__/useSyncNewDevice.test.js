// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createElement } from "react";
import { renderHook, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("../../utils/api", async (importOriginal) => ({ ...await importOriginal(), apiRequest: vi.fn(async () => ({})) }));

import { apiRequest } from "../../utils/api";
import useSync from "../useSync";
import { useQuotesStore } from "../../stores/quotesStore";
import { SYNC_DEBOUNCE_MS, LS_DEVICE_ID } from "../../config";

const wrapper = ({ children }) => createElement(QueryClientProvider, { client: new QueryClient() }, children);

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

describe("useSync in a browser that has never been here", () => {
  it("creates a device ID, skips the pull, and still backs up the first quotes", async () => {
    const { result } = renderHook(() => useSync({ onCloudData: vi.fn() }), { wrapper });
    expect(result.current.deviceId).toMatch(/^[0-9a-f-]{36}$/);
    expect(localStorage.getItem(LS_DEVICE_ID)).toBe(result.current.deviceId);

    await act(async () => { await result.current.pull(); });
    expect(apiRequest).not.toHaveBeenCalled();
    expect(useQuotesStore.getState().initialLoading).toBe(false);

    act(() => { result.current.schedulePush([{ id: "a", text: "Quote", source: "", category: "" }], [], [], []); });
    await act(async () => { await vi.advanceTimersByTimeAsync(SYNC_DEBOUNCE_MS); });
    expect(apiRequest).toHaveBeenCalledTimes(1);
    expect(apiRequest.mock.calls[0][1].body.quotes).toHaveLength(1);
  });
});
