import { vi, describe, it, expect, beforeEach } from "vitest";

vi.mock("../client.js", async (importOriginal) => ({
  ArgoApiError: (await importOriginal<typeof import("../client.js")>()).ArgoApiError,
  argoFetch: vi.fn(),
}));

import { isBlockedAddress, sniffImageType, uploadCampaignAsset, MAX_BYTES } from "./asset.js";
import * as client from "../client.js";

const argoFetch = vi.mocked(client.argoFetch);

const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]);
const WEBP = Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
const GIF = Uint8Array.from([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]);
const b64 = (b: Uint8Array) => Buffer.from(b).toString("base64");

beforeEach(() => {
  vi.resetAllMocks();
});

describe("sniffImageType", () => {
  it("knows the four image types by their bytes", () => {
    expect(sniffImageType(PNG)).toBe("image/png");
    expect(sniffImageType(JPEG)).toBe("image/jpeg");
    expect(sniffImageType(WEBP)).toBe("image/webp");
    expect(sniffImageType(GIF)).toBe("image/gif");
  });

  it("rejects HTML and other files", () => {
    expect(sniffImageType(new TextEncoder().encode("<!DOCTYPE html>"))).toBeNull();
    expect(sniffImageType(Uint8Array.from([0x25, 0x50, 0x44, 0x46]))).toBeNull();
  });
});

describe("isBlockedAddress", () => {
  it.each([
    "127.0.0.1",
    "10.1.2.3",
    "172.16.0.1",
    "192.168.1.1",
    "169.254.169.254",
    "100.64.0.1",
    "0.0.0.0",
    "::1",
    "fe80::1",
    "fd00::1",
    "::ffff:169.254.169.254",
    "::ffff:127.0.0.1",
    "64:ff9b::a9fe:a9fe",
    "not-an-ip",
  ])("blocks %s", (addr) => {
    expect(isBlockedAddress(addr)).toBe(true);
  });

  it.each(["198.35.26.112", "8.8.8.8", "2620:0:862:ed1a::2:b", "::ffff:8.8.8.8"])("allows %s", (addr) => {
    expect(isBlockedAddress(addr)).toBe(false);
  });
});

describe("uploadCampaignAsset", () => {
  it("uploads base64 bytes with the sniffed type and returns the embed markdown", async () => {
    argoFetch.mockResolvedValueOnce({
      id: "asset-1",
      campaignId: "camp-1",
      originalFilename: "orsi.jpg",
      contentType: "image/jpeg",
      sizeBytes: JPEG.length,
      width: 10,
      height: 20,
    });

    const result = await uploadCampaignAsset({ campaignId: "camp-1", base64: b64(JPEG), filename: "orsi" });

    const [path, init] = argoFetch.mock.calls[0];
    expect(path).toBe("/mcp/v1/campaigns/camp-1/assets");
    expect(init?.method).toBe("POST");
    expect(init?.headers).toEqual({ "Content-Type": "image/jpeg", "X-Filename": "orsi.jpg" });
    expect(Buffer.from(init?.body as Uint8Array)).toEqual(Buffer.from(JPEG));
    expect(result.assetId).toBe("asset-1");
    expect(result.markdown).toBe("![caption](asset:asset-1@camp-1)");
  });

  it("accepts a data: URL prefix on base64", async () => {
    argoFetch.mockResolvedValueOnce({ id: "a", campaignId: "c", originalFilename: "x.png", contentType: "image/png", sizeBytes: 12 });
    await uploadCampaignAsset({ campaignId: "c", base64: `data:image/png;base64,${b64(PNG)}` });
    expect(argoFetch).toHaveBeenCalledOnce();
  });

  it("refuses bytes that are not an image", async () => {
    await expect(
      uploadCampaignAsset({ campaignId: "c", base64: b64(new TextEncoder().encode("<html></html>")) })
    ).rejects.toThrow(/not a PNG, JPEG, WebP or GIF/);
    expect(argoFetch).not.toHaveBeenCalled();
  });

  it("refuses base64 over the size limit", async () => {
    const big = new Uint8Array(MAX_BYTES + 1);
    big.set(PNG);
    await expect(uploadCampaignAsset({ campaignId: "c", base64: b64(big) })).rejects.toThrow(/limit/);
  });

  it("needs exactly one source", async () => {
    await expect(uploadCampaignAsset({ campaignId: "c" })).rejects.toThrow(/exactly one/);
    await expect(
      uploadCampaignAsset({ campaignId: "c", base64: b64(PNG), sourceUrl: "https://example.com/a.png" })
    ).rejects.toThrow(/exactly one/);
  });

  it.each([
    ["http://example.com/a.png", /https/],
    ["https://127.0.0.1/a.png", /private or reserved/],
    ["https://169.254.169.254/computeMetadata/v1/", /private or reserved/],
    ["https://[::1]/a.png", /private or reserved/],
    ["https://example.com:8443/a.png", /default https port/],
    ["https://user:pw@example.com/a.png", /credentials/],
  ])("refuses to fetch %s", async (url, message) => {
    await expect(uploadCampaignAsset({ campaignId: "c", sourceUrl: url })).rejects.toThrow(message);
    expect(argoFetch).not.toHaveBeenCalled();
  });

  it("refuses a hostname that resolves to a private address", async () => {
    await expect(uploadCampaignAsset({ campaignId: "c", sourceUrl: "https://localhost/a.png" })).rejects.toThrow(
      /private or reserved/
    );
  });
});
