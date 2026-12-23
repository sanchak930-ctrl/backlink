import { randomUUID } from "node:crypto";
import { findLinkingSites, isPlatform, SourceError } from "@/lib/backlink-source";
import { rejectOutsiders } from "@/lib/local-only";
import type { Prospect, SourceId } from "@/lib/outreach";
import { readOutreach, updateOutreach } from "@/lib/outreach-store";
import { parseHttpUrl } from "@/lib/url";

export async function POST(request: Request) {
  const rejected = rejectOutsiders(request);
  if (rejected) return rejected;

  const body = await request.json().catch(() => null);
  const url = parseHttpUrl(body?.url);
  if (!url) return Response.json({ error: "Enter a valid website address" }, { status: 400 });
  const domain = new URL(url).hostname.replace(/^www\./, "");

  const source: SourceId = body.source === "paid" ? "paid" : "free";

  // Lookups are limited or cost money, so reuse a saved one unless asked to refresh.
  // A saved paid lookup is fuller, so it also answers a free request.
  const saved = await readOutreach();
  const previous = saved.searches.find((s) => s.domain === domain);
  if (body.refresh !== true && previous && (source === "free" || previous.source === "paid")) {
    return Response.json({ domain, cached: true, data: saved });
  }

  try {
    const lookup = await findLinkingSites(domain, source);
    await updateOutreach((data) => {
      const known = new Set(data.prospects.filter((p) => p.competitor === domain).map((p) => p.domain));
      const found = new Map(lookup.results.map((row) => [row.domain, row]));
      // Add page details to sites already on the list, keeping their emails and status.
      const existing = data.prospects.map((p) => {
        const row = p.competitor === domain ? found.get(p.domain) : undefined;
        return row?.pageUrl
          ? { ...p, authority: row.authority, pageUrl: row.pageUrl, anchor: row.anchor, dofollow: row.dofollow }
          : p;
      });
      const added: Prospect[] = [];
      for (const row of lookup.results) {
        if (known.has(row.domain) || row.domain === domain) continue;
        known.add(row.domain);
        added.push({
          id: randomUUID(),
          domain: row.domain,
          competitor: domain,
          authority: row.authority,
          platform: isPlatform(row.domain),
          pageUrl: row.pageUrl,
          anchor: row.anchor,
          dofollow: row.dofollow,
          scan: "pending",
          emails: [],
          contactUrl: null,
          note: null,
          outreach: "new",
          sentTo: null,
          sentAt: null,
        });
      }
      const search = {
        domain,
        total: lookup.total,
        release: lookup.release,
        source,
        cost: lookup.cost,
        searchedAt: new Date().toISOString(),
      };
      return {
        ...data,
        searches: [search, ...data.searches.filter((s) => s.domain !== domain)],
        prospects: [...existing, ...added],
      };
    });
    return Response.json({ domain, cached: false, data: await readOutreach() });
  } catch (err) {
    if (err instanceof SourceError) return Response.json({ error: err.message }, { status: 502 });
    throw err;
  }
}
