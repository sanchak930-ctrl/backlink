import "server-only";
import { lookup as dnsLookup } from "node:dns";
import http from "node:http";
import https from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";
import type { Readable } from "node:stream";
import zlib from "node:zlib";

const TIMEOUT_MS = 15_000;
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_REDIRECTS = 5;

/** An error whose message is safe and useful to show to the user. */
export class PageError extends Error {}

// The server fetches URLs typed by users, so refuse addresses on private networks.
const blocked = new BlockList();
for (const [net, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["224.0.0.0", 3],
] as const) {
  blocked.addSubnet(net, prefix, "ipv4");
}
const publicIpv6 = new BlockList();
publicIpv6.addSubnet("2000::", 3, "ipv6");
// Ranges inside 2000::/3 that can embed private IPv4 addresses (Teredo, 6to4).
blocked.addSubnet("2001::", 32, "ipv6");
blocked.addSubnet("2002::", 16, "ipv6");

function isAllowedAddress(address: string): boolean {
  if (process.env.ALLOW_PRIVATE_HOSTS === "1") return true;
  if (isIP(address) === 4) return !blocked.check(address, "ipv4");
  return publicIpv6.check(address, "ipv6") && !blocked.check(address, "ipv6");
}

const PRIVATE_MESSAGE = "This address is on a private network";

// Validating inside the connection's own lookup means the checked IP is the one used.
const safeLookup: LookupFunction = (hostname, options, callback) => {
  dnsLookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err, "", 0);
    if (addresses.length === 0 || addresses.some((a) => !isAllowedAddress(a.address))) {
      return callback(new PageError(PRIVATE_MESSAGE), "", 0);
    }
    if (options.all) return callback(null, addresses);
    callback(null, addresses[0].address, addresses[0].family);
  });
};

function request(url: URL, signal: AbortSignal): Promise<http.IncomingMessage> {
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host) && !isAllowedAddress(host)) {
    return Promise.reject(new PageError(PRIVATE_MESSAGE));
  }
  return new Promise((resolve, reject) => {
    const get = url.protocol === "https:" ? https.get : http.get;
    get(
      url,
      {
        signal,
        lookup: safeLookup,
        headers: {
          "user-agent": "Mozilla/5.0 (compatible; BacklinkChecker/1.0)",
          accept: "text/html,application/xhtml+xml",
          "accept-encoding": "gzip, deflate, br",
        },
      },
      resolve,
    ).on("error", reject);
  });
}

async function readBody(res: http.IncomingMessage): Promise<string> {
  const encoding = (res.headers["content-encoding"] ?? "").toLowerCase();
  let stream: Readable = res;
  if (encoding === "gzip" || encoding === "x-gzip") stream = res.pipe(zlib.createGunzip());
  else if (encoding === "br") stream = res.pipe(zlib.createBrotliDecompress());
  else if (encoding === "deflate") stream = res.pipe(zlib.createInflate());
  // pipe() does not forward errors, so an aborted download must end the decoder too.
  if (stream !== res) res.on("error", (err) => stream.destroy(err));

  const chunks: Buffer[] = [];
  let size = 0;
  try {
    for await (const chunk of stream) {
      size += chunk.length;
      if (size > MAX_BYTES) throw new PageError("Page is too large to check (over 5 MB)");
      chunks.push(chunk);
    }
  } finally {
    res.destroy();
  }
  return Buffer.concat(chunks).toString("utf8");
}

export type Page = { url: URL; httpStatus: number; robotsHeader: string; html: string };

export async function fetchPage(startUrl: string): Promise<Page> {
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  let url = new URL(startUrl);
  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const res = await request(url, signal);
      const httpStatus = res.statusCode ?? 0;

      if ([301, 302, 303, 307, 308].includes(httpStatus) && res.headers.location) {
        res.destroy();
        url = new URL(res.headers.location, url);
        if (url.protocol !== "http:" && url.protocol !== "https:") {
          throw new PageError("Page redirects to an unsupported address");
        }
        continue;
      }

      const robotsHeader = String(res.headers["x-robots-tag"] ?? "");
      if (httpStatus < 200 || httpStatus >= 300) {
        res.destroy();
        return { url, httpStatus, robotsHeader, html: "" };
      }
      const type = res.headers["content-type"] ?? "text/html";
      if (!/html/i.test(type)) {
        res.destroy();
        throw new PageError("The source is not an HTML page");
      }
      return { url, httpStatus, robotsHeader, html: await readBody(res) };
    }
    throw new PageError("Too many redirects");
  } catch (err) {
    if (err instanceof PageError) throw err;
    if (signal.aborted) throw new PageError("The page took too long to respond");
    const code = (err as NodeJS.ErrnoException).code ?? "";
    if (code === "ENOTFOUND") throw new PageError("Domain not found");
    if (code === "ECONNREFUSED") throw new PageError("Connection refused");
    if (/CERT|SSL|TLS/.test(code)) throw new PageError("The site's HTTPS certificate is not valid");
    throw new PageError(`Could not load the page${code ? ` (${code})` : ""}`);
  }
}
