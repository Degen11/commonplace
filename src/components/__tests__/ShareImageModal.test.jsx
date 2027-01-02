// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act, cleanup } from "@testing-library/react";

// Canvas rendering, downloads and the share sheet are browser-only — stub them
// so the modal's own state (which style is generating) is what's under test.
vi.mock("../../utils/shareImage", async (importOriginal) => ({
  ...(await importOriginal()),
  generateShareImage: vi.fn(),
}));
vi.mock("../../utils/export", () => ({ downloadBlob: vi.fn() }));
vi.mock("../../utils/shareLinks", () => ({ canNativeShare: vi.fn(() => false), nativeShare: vi.fn() }));

import { generateShareImage, IMAGE_STYLES } from "../../utils/shareImage";
import { downloadBlob } from "../../utils/export";
import { canNativeShare, nativeShare } from "../../utils/shareLinks";
import ShareImageModal from "../ShareImageModal";

const QUOTE = { id: "q1", text: "Simplicity is the ultimate sophistication", source: "Leonardo da Vinci" };

const PNG = () => new Blob(["png"], { type: "image/png" });

async function setup() {
  const onClose = vi.fn();
  const showToast = vi.fn();
  let view;
  await act(async () => { view = render(<ShareImageModal quote={QUOTE} onClose={onClose} showToast={showToast} />); });
  return { onClose, showToast, ...view };
}

const button = (name) => screen.getByRole("button", { name });
const click = (name) => act(async () => { fireEvent.click(button(name)); });

beforeEach(() => {
  generateShareImage.mockReset().mockImplementation(async () => PNG());
  downloadBlob.mockReset();
  canNativeShare.mockReset().mockReturnValue(false);
  nativeShare.mockReset();
  let n = 0;
  URL.createObjectURL = vi.fn(() => `blob:${++n}`);
  URL.revokeObjectURL = vi.fn();
});
afterEach(cleanup);

describe("ShareImageModal", () => {
  it("previews the first style straight away and marks it as picked", async () => {
    await setup();
    expect(Object.values(IMAGE_STYLES).map(s => s.label)).toEqual(["Classic", "Dark", "Minimal"]);
    expect(generateShareImage).toHaveBeenCalledWith(QUOTE, "classic");
    expect(screen.getByAltText("Classic image of this quote").getAttribute("src")).toBe("blob:1");
    expect(button("Classic").getAttribute("aria-pressed")).toBe("true");
    expect(button("Dark").getAttribute("aria-pressed")).toBe("false");
  });

  it("can't save until the image is ready", async () => {
    let finish;
    generateShareImage.mockReturnValue(new Promise(r => { finish = r; }));
    await setup();
    expect(button("Download").disabled).toBe(true);
    expect(screen.getByLabelText("Creating image")).toBeTruthy();
    await act(async () => { finish(PNG()); });
    expect(button("Download").disabled).toBe(false);
  });

  it("renders each style once, however often you switch", async () => {
    await setup();
    await click("Dark");
    await click("Classic");
    await click("Dark");
    expect(generateShareImage).toHaveBeenCalledTimes(2);
    expect(screen.getByAltText("Dark image of this quote")).toBeTruthy();
  });

  it("downloads the file that was previewed, toasts and closes", async () => {
    const blob = PNG();
    generateShareImage.mockResolvedValue(blob);
    const { onClose, showToast } = await setup();
    await click("Dark");
    await click("Download");
    expect(downloadBlob).toHaveBeenCalledWith(blob, "commonplace-quote-dark.png");
    expect(showToast).toHaveBeenCalledWith("Image saved!", null, null, "success");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("uses the share sheet when available and stays open if the user cancels it", async () => {
    canNativeShare.mockReturnValue(true);
    nativeShare.mockResolvedValue("cancelled");
    const { onClose } = await setup();
    await click("Share");
    expect(nativeShare.mock.calls[0][0].files[0].name).toBe("commonplace-quote-classic.png");
    expect(downloadBlob).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("downloads instead when the share sheet refuses", async () => {
    canNativeShare.mockReturnValue(true);
    nativeShare.mockRejectedValue(new Error("NotAllowedError"));
    await setup();
    await click("Share");
    expect(downloadBlob).toHaveBeenCalledTimes(1);
  });

  it("offers another try when the image can't be created", async () => {
    generateShareImage.mockRejectedValueOnce(new Error("canvas"));
    await setup();
    expect(screen.getByText("Couldn’t create the image.")).toBeTruthy();
    expect(button("Download").disabled).toBe(true);
    await click("Try again");
    expect(screen.getByAltText("Classic image of this quote")).toBeTruthy();
  });

  it("frees the preview images on close", async () => {
    const { unmount } = await setup();
    await click("Dark");
    unmount();
    expect(URL.revokeObjectURL.mock.calls.flat()).toEqual(["blob:1", "blob:2"]);
  });
});
