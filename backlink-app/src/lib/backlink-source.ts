import "server-only";
import { SOURCES, type SourceId } from "./outreach";

export type LinkingSite = {
  domain: string;
  authority: number | null;
  pageUrl: string | null;
  anchor: string | null;
  dofollow: boolean | null;
};
export type BacklinkLookup = {
  total: number;
  release: string;
  cost: number | null;
  results: LinkingSite[];
};

/** An error whose message is safe to show to the user. */
export class SourceError extends Error {}

function dataForSeoLogin() {
  const login = process.env.DATAFORSEO_LOGIN?.trim();
  const password = process.env.DATAFORSEO_PASSWORD?.trim();
  return login && password ? `${login}:${password}` : null;
}

export function configuredSources(): Record<SourceId, boolean> {
  return { free: Boolean(process.env.CRAWLGRAPH_API_KEY?.trim()), paid: dataForSeoLogin() !== null };
}

/** Finds the sites that link to `domain`. */
export function findLinkingSites(domain: string, source: SourceId): Promise<BacklinkLookup> {
  return source === "paid" ? fromDataForSeo(domain) : fromCrawlGraph(domain);
}

async function post(provider: string, url: string, authorization: string, payload: unknown) {
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { authorization, "content-type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(90_000),
      cache: "no-store",
    });
  } catch {
    throw new SourceError(`Could not get an answer from ${provider}. Check your connection and try again.`);
  }
  return { res, body: await res.json().catch(() => null) };
}

const numberOrNull = (value: unknown) => (typeof value === "number" ? value : null);
const cleanDomain = (value: string) => value.toLowerCase().replace(/^www\./, "");

async function fromCrawlGraph(domain: string): Promise<BacklinkLookup> {
  const key = process.env.CRAWLGRAPH_API_KEY?.trim();
  if (!key) throw new SourceError("Add CRAWLGRAPH_API_KEY to the app's settings first");

  const base = process.env.CRAWLGRAPH_API_URL || "https://crawlgraph.com/api/v1";
  const { res, body } = await post("CrawlGraph", `${base}/backlinks`, `Bearer ${key}`, {
    domain,
    limit: SOURCES.free.limit,
    sort: "authority",
  });
  if (!res.ok) {
    if (res.status === 401) throw new SourceError("CrawlGraph rejected the API key in the app's settings");
    if (res.status === 429) {
      throw new SourceError("CrawlGraph's limit is reached. The free plan allows 15 lookups a month.");
    }
    throw new SourceError(body?.message ? `CrawlGraph: ${body.message}` : `CrawlGraph error (HTTP ${res.status})`);
  }
  if (!Array.isArray(body?.results)) throw new SourceError("CrawlGraph sent an unexpected response");

  const results: LinkingSite[] = [];
  for (const row of body.results) {
    if (typeof row?.linking_domain !== "string") continue;
    results.push({
      domain: cleanDomain(row.linking_domain),
      authority: numberOrNull(row.cg_authority),
      pageUrl: null,
      anchor: null,
      dofollow: null,
    });
  }
  return {
    total: numberOrNull(body.total_linking_domains) ?? results.length,
    release: String(body.release_label ?? body.release_id ?? ""),
    cost: null,
    results,
  };
}

async function fromDataForSeo(domain: string): Promise<BacklinkLookup> {
  const login = dataForSeoLogin();
  if (!login) throw new SourceError("Add DATAFORSEO_LOGIN and DATAFORSEO_PASSWORD to the app's settings first");

  const base = process.env.DATAFORSEO_API_URL || "https://api.dataforseo.com/v3";
  const { res, body } = await post(
    "DataForSEO",
    `${base}/backlinks/backlinks/live`,
    `Basic ${Buffer.from(login).toString("base64")}`,
    [
      {
        target: domain,
        mode: "one_per_domain",
        order_by: ["domain_from_rank,desc"],
        limit: SOURCES.paid.limit,
        rank_scale: "one_hundred",
        backlinks_status_type: "live",
      },
    ],
  );

  // Problems are reported in the task or the envelope, often with HTTP 200.
  const task = body?.tasks?.[0];
  const code: number = task?.status_code ?? body?.status_code ?? res.status;
  if (code === 40102) return { total: 0, release: "", cost: numberOrNull(task?.cost), results: [] };
  if (code !== 20000) {
    if (code === 40100 || res.status === 401) {
      throw new SourceError("DataForSEO rejected the login. Use the API password from its dashboard, not your account password.");
    }
    if (code === 40200 || code === 40210 || res.status === 402) {
      throw new SourceError("Your DataForSEO balance is too low. Add funds in its dashboard.");
    }
    if (code === 40204) throw new SourceError("Your DataForSEO account doesn't have Backlinks API access. Turn it on in its dashboard.");
    const detail = task?.status_message ?? body?.status_message;
    throw new SourceError(detail ? `DataForSEO: ${detail}` : `DataForSEO error (${code})`);
  }

  const result = task?.result?.[0];
  const results: LinkingSite[] = [];
  for (const row of result?.items ?? []) {
    if (typeof row?.domain_from !== "string") continue;
    results.push({
      domain: cleanDomain(row.domain_from),
      authority: numberOrNull(row.domain_from_rank),
      pageUrl: typeof row.url_from === "string" && /^https?:\/\//i.test(row.url_from) ? row.url_from : null,
      anchor: typeof row.anchor === "string" ? row.anchor.trim().slice(0, 200) || null : null,
      dofollow: typeof row.dofollow === "boolean" ? row.dofollow : null,
    });
  }
  return {
    total: numberOrNull(result?.total_count) ?? results.length,
    release: "",
    cost: numberOrNull(task?.cost),
    results,
  };
}

const PLATFORMS = [
  "amazon.com", "apple.com", "archive.org", "baidu.com", "bing.com", "bit.ly", "blogger.com",
  "blogspot.com", "cloudflare.com", "discord.com", "facebook.com", "flickr.com", "github.com",
  "github.io", "gitlab.com", "google.com", "imdb.com", "instagram.com", "linkedin.com",
  "linktr.ee", "medium.com", "microsoft.com", "mozilla.org", "netlify.app", "notion.site",
  "pinterest.com", "quora.com", "reddit.com", "slideshare.net", "soundcloud.com",
  "sourceforge.net", "spotify.com", "stackoverflow.com", "substack.com", "t.me", "telegram.org",
  "threads.net", "tiktok.com", "tumblr.com", "twitch.tv", "twitter.com", "vercel.app",
  "vimeo.com", "vk.com", "weebly.com", "whatsapp.com", "wikimedia.org", "wikipedia.org",
  "wixsite.com", "wordpress.com", "wordpress.org", "x.com", "yahoo.com", "yandex.ru", "youtu.be",
  "youtube.com",
];

export function isPlatform(domain: string) {
  return PLATFORMS.some((p) => domain === p || domain.endsWith(`.${p}`));
}
