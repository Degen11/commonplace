// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, render, screen, fireEvent, cleanup } from "@testing-library/react";
import DeviceLinkModal from "../DeviceLinkModal";
import { LS_DEVICE_ID } from "../../config";
import { apiRequest } from "../../utils/api";

vi.mock("../../utils/api", () => ({ apiRequest: vi.fn() }));

const THIS_DEVICE = "11111111-1111-1111-1111-111111111111";
const OTHER_DEVICE = "22222222-2222-2222-2222-222222222222";

const mocks = vi.hoisted(() => ({ deviceId: "", saveString: vi.fn(() => true) }));

vi.mock("../../utils/storage", () => ({
  loadString: () => mocks.deviceId,
  saveString: mocks.saveString,
  loadFromStorage: (_k, _v, fb) => (typeof fb === "function" ? fb() : (fb ?? [])),
  saveToStorage: () => true,
  removeFromStorage: () => {},
}));

function setup(props = {}) {
  const showToast = vi.fn();
  render(<DeviceLinkModal onClose={vi.fn()} syncStatus="synced" quoteCount={24} lastSynced={new Date()} onSyncNow={vi.fn()} showToast={showToast} {...props} />);
  return { showToast };
}

async function link(code) {
  fireEvent.change(screen.getByRole("textbox", { name: "Device code to link" }), { target: { value: code } });
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Link" })); });
}

let realLocation;
beforeEach(() => {
  mocks.deviceId = THIS_DEVICE;
  apiRequest.mockReset().mockResolvedValue({ quotes: [{ id: "a" }] });
  mocks.saveString.mockReset().mockReturnValue(true);
  // jsdom's location.reload() throws "Not implemented" — replace with a stub so the
  // relink path can run.
  realLocation = window.location;
  Object.defineProperty(window, "location", {
    configurable: true,
    value: { reload: vi.fn(), href: "http://localhost/", pathname: "/", origin: "http://localhost" },
  });
});
afterEach(() => {
  cleanup();
  Object.defineProperty(window, "location", { configurable: true, value: realLocation });
});

describe("DeviceLinkModal", () => {
  it("shows this device's code", () => {
    setup();
    expect(screen.getByText(THIS_DEVICE)).toBeTruthy();
  });

  it("rejects an invalid code without asking the server", async () => {
    setup();
    await link("not-a-uuid");
    expect(screen.getByRole("alert").textContent).toMatch(/full device code/);
    expect(apiRequest).not.toHaveBeenCalled();
    // Opening the panel marks sync as "engaged" (a separate flag) — the guard
    // under test is that the device id itself is never overwritten.
    expect(mocks.saveString).not.toHaveBeenCalledWith(LS_DEVICE_ID, expect.anything());
  });

  it("guards against linking to your own code", async () => {
    setup();
    await link(THIS_DEVICE.toUpperCase());
    expect(screen.getByRole("alert").textContent).toMatch(/own code/);
    expect(mocks.saveString).not.toHaveBeenCalledWith(LS_DEVICE_ID, expect.anything());
  });

  it("checks the code has quotes behind it, then saves it and reloads", async () => {
    setup();
    await link(OTHER_DEVICE);
    expect(apiRequest).toHaveBeenCalledWith("/api/sync", { headers: { "X-Device-Id": OTHER_DEVICE } });
    expect(mocks.saveString).toHaveBeenCalledWith(LS_DEVICE_ID, OTHER_DEVICE);
    expect(window.location.reload).toHaveBeenCalledOnce();
  });

  it("doesn't link to a code with nothing backed up, or one it couldn't check", async () => {
    setup();
    apiRequest.mockResolvedValueOnce({ quotes: [] });
    await link(OTHER_DEVICE);
    expect(screen.getByRole("alert").textContent).toMatch(/no quotes backed up/);
    apiRequest.mockRejectedValueOnce(new Error("You're offline. Reconnect and try again."));
    await link(OTHER_DEVICE);
    expect(screen.getByRole("alert").textContent).toMatch(/offline/);
    expect(mocks.saveString).not.toHaveBeenCalledWith(LS_DEVICE_ID, expect.anything());
  });

  it("surfaces a storage-write failure instead of relinking", async () => {
    mocks.saveString.mockReturnValue(false);
    setup();
    await link(OTHER_DEVICE);
    expect(screen.getByRole("alert").textContent).toMatch(/Couldn’t save/);
    expect(window.location.reload).not.toHaveBeenCalled();
  });

  it("renders the storage-blocked warning when there is no device code", () => {
    mocks.deviceId = null;
    setup();
    expect(screen.getByText(/Cloud sync is unavailable/i)).toBeTruthy();
    expect(screen.queryByRole("textbox", { name: "Device code to link" })).toBeNull();
  });
});

describe("DeviceLinkModal — backup status", () => {
  it("says what is backed up and syncs on demand", () => {
    const onSyncNow = vi.fn();
    setup({ onSyncNow });
    expect(screen.getByRole("status").textContent).toBe("24 quotes backed up just now");
    fireEvent.click(screen.getByRole("button", { name: "Sync now" }));
    expect(onSyncNow).toHaveBeenCalledOnce();
  });

  it("doesn't claim a backup that failed or hasn't happened", () => {
    for (const syncStatus of ["error", "idle", "offline"]) {
      setup({ syncStatus });
      expect(screen.getByRole("status").textContent).not.toMatch(/backed up/);
      cleanup();
    }
  });
});
