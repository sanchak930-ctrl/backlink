// Made-up data for /demo, and a stand-in for the API that only works in memory.

import { DEFAULT_SETTINGS, type OutreachData, type Prospect, type SourceId } from "./outreach";

type Row = Pick<Prospect, "domain" | "authority"> & Partial<Prospect>;

const COMPETITOR = "rivalbrokerage.example";

const ROWS: Row[] = [
  { domain: "bigvideoplatform.example", authority: 98, platform: true },
  { domain: "marketledger.example", authority: 82, pageUrl: "https://marketledger.example/best-trading-apps", anchor: "Rival Brokerage", dofollow: true, emails: ["editor@marketledger.example", "tips@marketledger.example"] },
  { domain: "dailyrupee.example", authority: 76, pageUrl: "https://dailyrupee.example/guides/open-a-demat-account", anchor: "open an account", dofollow: true, emails: ["hello@dailyrupee.example"], outreach: "sent", sentTo: "hello@dailyrupee.example", sentAt: "2026-12-18T09:30:00.000Z" },
  { domain: "fundnotebook.example", authority: 71, pageUrl: "https://fundnotebook.example/zero-commission-funds", anchor: "this comparison", dofollow: true, emails: ["contact@fundnotebook.example"] },
  { domain: "chartschool.example", authority: 64, pageUrl: "https://chartschool.example/resources", anchor: "Rival's charting tools", dofollow: false, contactUrl: "https://chartschool.example/contact", note: "No email found" },
  { domain: "ipowatchers.example", authority: 58, pageUrl: "https://ipowatchers.example/how-to-apply", anchor: "apply online", dofollow: true, emails: ["team@ipowatchers.example"] },
  { domain: "studentinvestor.example", authority: 47, pageUrl: "https://studentinvestor.example/first-portfolio", anchor: "rivalbrokerage.example", dofollow: true, emails: ["write@studentinvestor.example"], outreach: "sent", sentTo: "write@studentinvestor.example", sentAt: "2026-12-21T11:05:00.000Z" },
  { domain: "optionsdiary.example", authority: 41, pageUrl: "https://optionsdiary.example/brokers", anchor: "Rival", dofollow: true, emails: ["me@optionsdiary.example"] },
  { domain: "couponcorner.example", authority: 29, pageUrl: "https://couponcorner.example/finance", anchor: "referral code", dofollow: false, emails: ["ads@couponcorner.example"], outreach: "skipped" },
  { domain: "smallcapforum.example", authority: 22, pageUrl: "https://smallcapforum.example/t/broker-fees", anchor: "fee table", dofollow: false, note: "No email found" },
];

const makeProspects = (competitor: string): Prospect[] =>
  ROWS.map((row) => ({
    id: `${competitor}-${row.domain}`,
    competitor,
    platform: false,
    scan: "done",
    emails: [],
    contactUrl: null,
    note: null,
    outreach: "new",
    sentTo: null,
    sentAt: null,
    ...row,
  }));

export const DEMO_DATA: OutreachData = {
  settings: {
    ...DEFAULT_SETTINGS,
    mySite: "https://yoursite.example",
    myName: "Your Name",
    pitch: "It has free, plain-English guides for first-time investors.",
  },
  searches: [
    { domain: COMPETITOR, total: ROWS.length, release: "", source: "paid", cost: 0.04, searchedAt: "2026-12-17T10:00:00.000Z" },
  ],
  prospects: makeProspects(COMPETITOR),
};

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Answers the same calls as /api/outreach without touching the network or saved data. */
export function createDemoApi(initial: OutreachData) {
  let data = initial;

  const update = (id: string, change: Partial<Prospect>) => {
    data = { ...data, prospects: data.prospects.map((p) => (p.id === id ? { ...p, ...change } : p)) };
    return data.prospects.find((p) => p.id === id);
  };

  async function respond(path: string, body: Record<string, string>) {
    if (path === "/settings") {
      data = { ...data, settings: { ...data.settings, ...body } };
      return data.settings;
    }
    if (path === "/search") {
      await wait(900);
      const domain = body.url.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").split("/")[0];
      if (!domain) throw new Error("Enter a website, such as competitor.com");
      const source = body.source as SourceId;
      const found = makeProspects(domain).map((p): Prospect => ({
        ...p,
        scan: "pending",
        emails: [],
        contactUrl: null,
        note: null,
        outreach: "new",
        sentTo: null,
        sentAt: null,
        ...(source === "free" && { pageUrl: null, anchor: null, dofollow: null }),
      }));
      data = {
        ...data,
        searches: [
          { domain, total: found.length, release: "", source, cost: source === "paid" ? 0.04 : null, searchedAt: new Date().toISOString() },
          ...data.searches.filter((s) => s.domain !== domain),
        ],
        prospects: [...found, ...data.prospects.filter((p) => p.competitor !== domain)],
      };
      return { domain, data };
    }

    const [, , id, action] = path.split("/");
    if (action === "scan") {
      await wait(500 + Math.random() * 900);
      const row = ROWS.find((r) => id.endsWith(`-${r.domain}`));
      return update(id, {
        scan: "done",
        emails: row?.emails ?? [],
        contactUrl: row?.contactUrl ?? null,
        note: row?.emails ? null : "No email found",
      });
    }
    if (action === "send") {
      await wait(700);
      return update(id, { outreach: "sent", sentTo: body.to, sentAt: new Date().toISOString() });
    }
    return update(id, { outreach: body.outreach as Prospect["outreach"] });
  }

  return async <T,>(path: string, _method: string, body?: unknown): Promise<T> =>
    (await respond(path, (body ?? {}) as Record<string, string>)) as T;
}
