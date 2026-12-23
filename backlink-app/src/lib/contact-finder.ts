import "server-only";
import { Parser } from "htmlparser2";
import { fetchPage, PageError, type Page } from "./fetch-page";
import { isEmail } from "./outreach";

const MAX_CONTACT_PAGES = 4;
// Best places to find an address first.
const CONTACT_HINTS = [
  /contact|kontakt|contacto/i,
  /write[-\s]?for[-\s]?us|contribut|guest[-\s]?post/i,
  /about|impressum|imprint/i,
  /advertis|editorial|team|press/i,
];

const EMAIL = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;
const FILE_ENDING = /\.(png|jpe?g|gif|svg|webp|avif|css|js|woff2?)$/i;
const PLACEHOLDER = /@(example\.|domain\.com|email\.com|yourdomain|yoursite|sentry|.*sentry\.io|.*wixpress\.com)/i;
const WRONG_INBOX = /^(no-?reply|do-?not-?reply|abuse|postmaster|mailer-daemon|privacy|dmca|legal|dpo|gdpr|security|unsubscribe|careers|jobs)\b/i;
const GOOD_INBOX = /^(editor|editorial|contact|hello|hi|info|press|marketing|partnerships?|content|blog|team)\b/i;

const bareHost = (host: string) => host.toLowerCase().replace(/^www\./, "");

function readPage(page: Page) {
  const emails: string[] = [];
  const links: { url: URL; hint: number }[] = [];
  let text = "";
  let skip = 0;
  let link: { href: string; text: string } | null = null;

  const closeLink = () => {
    if (!link) return;
    const { href, text: label } = link;
    link = null;
    if (!URL.canParse(href, page.url)) return;
    const url = new URL(href, page.url);
    if (!/^https?:$/.test(url.protocol) || bareHost(url.hostname) !== bareHost(page.url.hostname)) return;
    url.hash = "";
    const hint = CONTACT_HINTS.findIndex((h) => h.test(url.pathname) || (label.length < 40 && h.test(label)));
    if (hint >= 0) links.push({ url, hint });
  };

  const parser = new Parser({
    onopentag(name, attrs) {
      text += " ";
      if (name === "script" || name === "style") skip++;
      if (name === "a" && attrs.href) {
        closeLink();
        const href = attrs.href.trim();
        if (/^mailto:/i.test(href)) {
          let address = href.slice(7).split("?")[0];
          try {
            address = decodeURIComponent(address);
          } catch {}
          emails.push(...address.split(",").map((a) => a.trim()));
        } else {
          link = { href, text: "" };
        }
      }
    },
    ontext(chunk) {
      if (skip) return;
      text += chunk;
      if (link) link.text += chunk;
    },
    onclosetag(name) {
      text += " ";
      if (name === "script" || name === "style") skip--;
      if (name === "a") closeLink();
    },
  });
  parser.end(page.html);
  emails.push(...(text.match(EMAIL) ?? []));
  return { emails, links };
}

function rankEmails(found: string[], domain: string) {
  const score = (email: string) => {
    const [name, host] = email.split("@");
    const sameSite = host === domain || host.endsWith(`.${domain}`) || domain.endsWith(`.${host}`);
    return (sameSite ? 2 : 0) + (GOOD_INBOX.test(name) ? 1 : 0);
  };
  const usable = [...new Set(found.map((e) => e.toLowerCase().replace(/^\.+|\.+$/g, "")))].filter(
    (e) => isEmail(e) && !FILE_ENDING.test(e) && !PLACEHOLDER.test(e) && !WRONG_INBOX.test(e),
  );
  return usable.sort((a, b) => score(b) - score(a)).slice(0, 5);
}

async function openHomepage(domain: string): Promise<Page> {
  try {
    return await fetchPage(`https://${domain}/`);
  } catch (first) {
    // Some older sites only answer on www or plain http.
    for (const url of [`https://www.${domain}/`, `http://${domain}/`]) {
      try {
        return await fetchPage(url);
      } catch {}
    }
    throw first;
  }
}

export type ContactResult = {
  scan: "done" | "error";
  emails: string[];
  contactUrl: string | null;
  note: string | null;
};

/** Looks for published email addresses on a site's homepage and contact-style pages. */
export async function findContacts(domain: string): Promise<ContactResult> {
  try {
    const home = await openHomepage(domain);
    if (home.httpStatus < 200 || home.httpStatus >= 300) {
      return { scan: "error", emails: [], contactUrl: null, note: `Site returned HTTP ${home.httpStatus}` };
    }

    const { emails, links } = readPage(home);
    const seen = new Set([home.url.href]);
    const queue = links
      .sort((a, b) => a.hint - b.hint)
      .filter(({ url }) => !seen.has(url.href) && seen.add(url.href));
    const contactUrl = queue.find((l) => l.hint === 0)?.url.href ?? null;
    if (queue.length === 0) queue.push({ url: new URL("/contact", home.url), hint: 0 });

    // One page at a time, to go easy on the site. Stop once a contact page gave an address.
    for (const { url } of queue.slice(0, MAX_CONTACT_PAGES)) {
      if (rankEmails(emails, domain).length > 0 && url.href !== contactUrl) break;
      try {
        emails.push(...readPage(await fetchPage(url.href)).emails);
      } catch {}
    }

    const ranked = rankEmails(emails, domain);
    return { scan: "done", emails: ranked, contactUrl, note: ranked.length ? null : "No email published" };
  } catch (err) {
    if (!(err instanceof PageError)) console.error("Contact scan failed", err);
    const note = err instanceof PageError ? err.message : "Unexpected error while scanning";
    return { scan: "error", emails: [], contactUrl: null, note };
  }
}
