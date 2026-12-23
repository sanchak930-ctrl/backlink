// Types and helpers shared by the server and the browser.

export type SourceId = "free" | "paid";

/** Details of each backlink source shown on the page. */
export const SOURCES: Record<SourceId, { label: string; provider: string; limit: number; summary: string; perLookup: string }> = {
  free: {
    label: "Free",
    provider: "CrawlGraph",
    limit: 200,
    summary: "Up to 200 websites. Shows which sites link, but not the page. 15 lookups a month.",
    perLookup: "one of your 15 free monthly lookups",
  },
  paid: {
    label: "Paid",
    provider: "DataForSEO",
    limit: 500,
    summary: "Up to 500 websites with the exact page, link text and dofollow status. About $0.04 a lookup.",
    perLookup: "about $0.04 of your DataForSEO balance",
  },
};

export type Prospect = {
  id: string;
  /** Site that links to the competitor */
  domain: string;
  /** Site that was looked up */
  competitor: string;
  /** CrawlGraph's 0-100 score, if known */
  authority: number | null;
  /** Large platforms (YouTube, Wikipedia…) where emailing for a link is pointless */
  platform: boolean;
  /** The page containing the link and its details. Only the paid source provides these. */
  pageUrl?: string | null;
  anchor?: string | null;
  dofollow?: boolean | null;
  scan: "pending" | "done" | "error";
  emails: string[];
  contactUrl: string | null;
  note: string | null;
  outreach: "new" | "skipped" | "sending" | "sent";
  sentTo: string | null;
  sentAt: string | null;
};

export type Search = {
  domain: string;
  /** Linking domains known to the data source, which can exceed the number saved */
  total: number;
  release: string;
  source?: SourceId;
  /** What the lookup cost in US dollars, for the paid source */
  cost?: number | null;
  searchedAt: string;
};

export type Settings = {
  mySite: string;
  myName: string;
  pitch: string;
  subject: string;
  body: string;
};

export type OutreachData = { settings: Settings; searches: Search[]; prospects: Prospect[] };

export const DEFAULT_SETTINGS: Settings = {
  mySite: "",
  myName: "",
  pitch: "",
  subject: "A resource suggestion for {their_site}",
  body: `Hi,

I was looking at sites that link to {competitor} and came across {their_page}.

I run {my_site}. {pitch}

If you think it would be useful to your readers, would you consider linking to it? I'm happy to suggest a suitable page, or to write something original for you.

Thanks for your time,
{my_name}
{my_site}

If you'd rather not hear from me, just reply "no thanks" and I won't email again.`,
};

export function settingsReady(s: Settings) {
  return Boolean(s.mySite && s.myName && s.pitch);
}

export function fillTemplate(template: string, prospect: Prospect, s: Settings) {
  const values: Record<string, string> = {
    their_site: prospect.domain,
    their_page: prospect.pageUrl ?? prospect.domain,
    competitor: prospect.competitor,
    my_site: s.mySite,
    my_name: s.myName,
    pitch: s.pitch,
  };
  return template.replace(/\{(\w+)\}/g, (match, key) => values[key] ?? match);
}

/** Deliberately strict: exactly one plain address. */
export function isEmail(value: string) {
  return (
    value.length <= 254 &&
    /^[a-z0-9_%+-]+(\.[a-z0-9_%+-]+)*@([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i.test(value)
  );
}
