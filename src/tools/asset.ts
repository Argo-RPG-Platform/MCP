/**
 * upload_campaign_asset — puts an image into a campaign's asset library so a
 * mnemon body can embed it as ![caption](asset:<assetId>@<campaignId>).
 *
 * The WebAPI side (POST /mcp/v1/campaigns/{id}/assets, octet-stream) has
 * existed since inline images were added to mnemons; this tool is the MCP
 * surface for it. The image comes either from a public https URL, which the
 * server downloads, or as base64 for small local files.
 *
 * Downloading a caller-chosen URL from a hosted server is an SSRF vector (the
 * Cloud Run metadata server sits at 169.254.169.254), so the fetch:
 *   - accepts https only, on the default port;
 *   - resolves the host itself and refuses private, loopback, link-local,
 *     CGNAT, multicast and reserved addresses — checked inside the socket's
 *     own lookup, so a DNS answer cannot change between check and connect;
 *   - follows at most MAX_REDIRECTS redirects, re-checking each hop;
 *   - stops reading past MAX_BYTES and after FETCH_TIMEOUT_MS;
 *   - trusts the bytes, not the Content-Type: the file must start with a
 *     PNG, JPEG, WebP or GIF signature.
 */

import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import { request as httpsRequest } from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";
import { z } from "zod";
import { argoFetch } from "../client.js";
import { VERSION } from "../version.js";

export const MAX_BYTES = 10 * 1024 * 1024;
const MAX_REDIRECTS = 3;
const FETCH_TIMEOUT_MS = 20_000;
const USER_AGENT = `ArgoMCP/${VERSION} (+https://argo.games)`;

// ---------------------------------------------------------------------------
// Schemas
// ---------------------------------------------------------------------------

export const uploadCampaignAssetInputSchema = z.object({
  campaignId: z.string().min(1).describe("ID of the campaign the image belongs to."),
  sourceUrl: z
    .string()
    .url()
    .optional()
    .describe(
      "Public https URL of the image (PNG, JPEG, WebP or GIF, at most 10 MB). The server downloads it. " +
        "Link the image file itself, not a page about it (on Wikimedia Commons: the upload.wikimedia.org URL)."
    ),
  base64: z
    .string()
    .optional()
    .describe("The image bytes as base64, for a small local file. Give this or sourceUrl, not both."),
  filename: z
    .string()
    .max(200)
    .optional()
    .describe("Name to store it under in the campaign library, e.g. 'cardinal-orsi.jpg'. Defaults to the URL's file name."),
});

export type UploadCampaignAssetInput = z.infer<typeof uploadCampaignAssetInputSchema>;

export const uploadCampaignAssetOutputSchema = z.object({
  assetId: z.string(),
  campaignId: z.string(),
  filename: z.string(),
  contentType: z.string(),
  sizeBytes: z.number(),
  width: z.number().nullable().optional(),
  height: z.number().nullable().optional(),
  markdown: z.string().describe("Paste into update_mnemons_content to show the image; replace the caption."),
});

export type UploadCampaignAssetResult = z.infer<typeof uploadCampaignAssetOutputSchema>;

interface CampaignAssetDTO {
  id: string;
  campaignId: string;
  originalFilename: string;
  contentType: string;
  sizeBytes: number;
  width?: number | null;
  height?: number | null;
}

// ---------------------------------------------------------------------------
// Image sniffing
// ---------------------------------------------------------------------------

/** The image type the bytes start with, or null when they are not an image we take. */
export function sniffImageType(bytes: Uint8Array): string | null {
  const startsWith = (sig: number[], at = 0) => sig.every((b, i) => bytes[at + i] === b);
  if (startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (startsWith([0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith([0x47, 0x49, 0x46, 0x38])) return "image/gif";
  if (startsWith([0x52, 0x49, 0x46, 0x46]) && startsWith([0x57, 0x45, 0x42, 0x50], 8)) return "image/webp";
  return null;
}

const EXTENSION: Record<string, string> = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/gif": ".gif",
  "image/webp": ".webp",
};

// ---------------------------------------------------------------------------
// Address checks
// ---------------------------------------------------------------------------

const blocked = new BlockList();
for (const [net, prefix] of [
  ["0.0.0.0", 8], // "this" network
  ["10.0.0.0", 8], // private
  ["100.64.0.0", 10], // CGNAT
  ["127.0.0.0", 8], // loopback
  ["169.254.0.0", 16], // link-local, incl. cloud metadata
  ["172.16.0.0", 12], // private
  ["192.0.0.0", 24], // IETF protocol assignments
  ["192.0.2.0", 24], // TEST-NET-1
  ["192.168.0.0", 16], // private
  ["198.18.0.0", 15], // benchmarking
  ["198.51.100.0", 24], // TEST-NET-2
  ["203.0.113.0", 24], // TEST-NET-3
  ["224.0.0.0", 4], // multicast
  ["240.0.0.0", 4], // reserved + broadcast
] as const) {
  blocked.addSubnet(net, prefix, "ipv4");
}
for (const [net, prefix] of [
  ["::", 128], // unspecified
  ["::1", 128], // loopback
  ["64:ff9b::", 96], // NAT64 — can reach any IPv4, including the blocked ones
  ["100::", 64], // discard
  ["2001:db8::", 32], // documentation
  ["fc00::", 7], // unique local
  ["fe80::", 10], // link-local
  ["ff00::", 8], // multicast
] as const) {
  blocked.addSubnet(net, prefix, "ipv6");
}

/** True when the server must not connect to this address. */
export function isBlockedAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return blocked.check(address, "ipv4");
  if (family === 6) {
    // An IPv4-mapped IPv6 address (::ffff:a.b.c.d) reaches the IPv4 host.
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
    if (mapped) return blocked.check(mapped[1], "ipv4");
    return blocked.check(address, "ipv6");
  }
  return true;
}

class UploadError extends Error {}

/**
 * A dns lookup that fails when any address the host resolves to is blocked.
 * Passed to https.request, so the address checked is the address connected to.
 */
const guardedLookup: LookupFunction = (hostname, options, callback) => {
  dnsLookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err, "", 0);
    const list = addresses as LookupAddress[];
    const bad = list.find((a) => isBlockedAddress(a.address));
    if (bad || list.length === 0) {
      return callback(new UploadError(`Refusing to fetch from ${hostname}: it resolves to a private or reserved address.`), "", 0);
    }
    if (options.all) return (callback as unknown as (e: null, a: LookupAddress[]) => void)(null, list);
    return callback(null, list[0].address, list[0].family);
  });
};

function checkUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new UploadError(`Not a valid URL: ${raw}`);
  }
  if (url.protocol !== "https:") throw new UploadError("sourceUrl must be an https URL.");
  if (url.username || url.password) throw new UploadError("sourceUrl must not carry credentials.");
  if (url.port && url.port !== "443") throw new UploadError("sourceUrl must use the default https port.");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host) && isBlockedAddress(host)) {
    throw new UploadError("Refusing to fetch from a private or reserved address.");
  }
  return url;
}

// ---------------------------------------------------------------------------
// Download
// ---------------------------------------------------------------------------

type Fetched = { bytes: Uint8Array; finalUrl: URL };

function getOnce(url: URL, signal: AbortSignal): Promise<{ redirect: string } | { bytes: Uint8Array }> {
  return new Promise((resolve, reject) => {
    const req = httpsRequest(
      url,
      {
        method: "GET",
        lookup: guardedLookup,
        signal,
        headers: { "User-Agent": USER_AGENT, Accept: "image/png,image/jpeg,image/webp,image/gif" },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          return resolve({ redirect: res.headers.location });
        }
        if (status !== 200) {
          res.resume();
          return reject(new UploadError(`Fetching the image failed: HTTP ${status} from ${url.host}.`));
        }
        const declared = Number(res.headers["content-length"]);
        if (Number.isFinite(declared) && declared > MAX_BYTES) {
          res.destroy();
          return reject(new UploadError(`The image is ${declared} bytes; the limit is ${MAX_BYTES} (10 MB).`));
        }
        const chunks: Buffer[] = [];
        let size = 0;
        res.on("data", (chunk: Buffer) => {
          size += chunk.length;
          if (size > MAX_BYTES) {
            res.destroy();
            reject(new UploadError(`The image is over the ${MAX_BYTES}-byte (10 MB) limit.`));
            return;
          }
          chunks.push(chunk);
        });
        res.on("end", () => resolve({ bytes: new Uint8Array(Buffer.concat(chunks)) }));
        res.on("error", reject);
      }
    );
    req.on("error", reject);
    req.end();
  });
}

export async function downloadImage(sourceUrl: string): Promise<Fetched> {
  const signal = AbortSignal.timeout(FETCH_TIMEOUT_MS);
  let url = checkUrl(sourceUrl);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    let result: Awaited<ReturnType<typeof getOnce>>;
    try {
      result = await getOnce(url, signal);
    } catch (err) {
      if (err instanceof UploadError) throw err;
      if (signal.aborted) throw new UploadError(`Fetching the image timed out after ${FETCH_TIMEOUT_MS / 1000}s.`);
      throw new UploadError(`Fetching the image failed: ${err instanceof Error ? err.message : String(err)}`);
    }
    if ("bytes" in result) return { bytes: result.bytes, finalUrl: url };
    url = checkUrl(new URL(result.redirect, url).toString());
  }
  throw new UploadError(`Too many redirects (more than ${MAX_REDIRECTS}).`);
}

// ---------------------------------------------------------------------------
// Tool
// ---------------------------------------------------------------------------

function filenameFor(input: UploadCampaignAssetInput, url: URL | null, contentType: string): string {
  const ext = EXTENSION[contentType];
  let name = input.filename?.trim();
  if (!name && url) {
    const last = url.pathname.split("/").filter(Boolean).pop();
    if (last) {
      try {
        name = decodeURIComponent(last);
      } catch {
        name = last;
      }
    }
  }
  if (!name) name = `mcp-upload${ext}`;
  // Header-safe: printable ASCII only, no path separators.
  name = name.replace(/[^\x20-\x7e]/g, "_").replace(/[\\/]/g, "_").slice(0, 200);
  if (!/\.[a-z0-9]{2,5}$/i.test(name)) name += ext;
  return name;
}

export async function uploadCampaignAsset(input: UploadCampaignAssetInput): Promise<UploadCampaignAssetResult> {
  if (!!input.sourceUrl === !!input.base64) {
    throw new UploadError("Give exactly one of sourceUrl or base64.");
  }

  let bytes: Uint8Array;
  let url: URL | null = null;
  if (input.sourceUrl) {
    const fetched = await downloadImage(input.sourceUrl);
    bytes = fetched.bytes;
    url = fetched.finalUrl;
  } else {
    const b64 = input.base64!.replace(/^data:[^,]*,/, "").replace(/\s+/g, "");
    bytes = new Uint8Array(Buffer.from(b64, "base64"));
    if (bytes.length > MAX_BYTES) throw new UploadError(`The image is over the ${MAX_BYTES}-byte (10 MB) limit.`);
  }

  if (bytes.length === 0) throw new UploadError("The image is empty.");
  const contentType = sniffImageType(bytes);
  if (!contentType) {
    throw new UploadError(
      "That is not a PNG, JPEG, WebP or GIF image. If you linked a web page, link the image file itself."
    );
  }

  const filename = filenameFor(input, url, contentType);
  const asset = await argoFetch<CampaignAssetDTO>(
    `/mcp/v1/campaigns/${encodeURIComponent(input.campaignId)}/assets`,
    {
      method: "POST",
      body: bytes,
      headers: { "Content-Type": contentType, "X-Filename": filename },
    }
  );

  return {
    assetId: asset.id,
    campaignId: asset.campaignId ?? input.campaignId,
    filename: asset.originalFilename ?? filename,
    contentType: asset.contentType ?? contentType,
    sizeBytes: asset.sizeBytes ?? bytes.length,
    width: asset.width ?? null,
    height: asset.height ?? null,
    markdown: `![caption](asset:${asset.id}@${asset.campaignId ?? input.campaignId})`,
  };
}
