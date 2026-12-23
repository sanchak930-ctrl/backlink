import { rejectOutsiders } from "@/lib/local-only";
import { mailAccount, MailError, sendMail } from "@/lib/mailer";
import { isEmail } from "@/lib/outreach";
import { patchProspect, updateOutreach } from "@/lib/outreach-store";

/** Keeps the Gmail account well clear of spam limits. */
const DAILY_LIMIT = 40;

const fail = (error: string, status: number) => Response.json({ error }, { status });

export async function POST(request: Request, ctx: RouteContext<"/api/outreach/prospects/[id]/send">) {
  const rejected = rejectOutsiders(request);
  if (rejected) return rejected;

  const { id } = await ctx.params;
  const body = await request.json().catch(() => null);
  const to = String(body?.to ?? "").trim().toLowerCase();
  const subject = String(body?.subject ?? "").replace(/\s+/g, " ").trim();
  const text = String(body?.body ?? "").trim();

  if (!isEmail(to)) return fail("Enter one valid email address", 400);
  if (!subject || !text) return fail("The subject and message can't be empty", 400);
  if (subject.length > 300 || text.length > 20_000) return fail("The email is too long", 400);
  const placeholder = `${subject} ${text}`.match(/\{\w+\}/);
  if (placeholder) return fail(`Replace ${placeholder[0]} in the email before sending`, 400);
  if (!mailAccount()) return fail("Add GMAIL_USER and GMAIL_APP_PASSWORD to the .env.local file first", 503);

  // Claim the prospect before sending, so a double click cannot send twice.
  let problem: string | null = "Site not found";
  let fromName = "";
  await updateOutreach((data) => {
    const prospect = data.prospects.find((p) => p.id === id);
    if (!prospect) return null;
    const contacted = data.prospects.filter((p) => p.outreach === "sent" || p.outreach === "sending");
    const dayAgo = Date.now() - 24 * 60 * 60 * 1000;
    if (contacted.some((p) => p.domain === prospect.domain || p.sentTo === to)) {
      problem = "You have already emailed this site or address";
      return null;
    }
    if (contacted.filter((p) => Date.parse(p.sentAt ?? "") > dayAgo).length >= DAILY_LIMIT) {
      problem = `Daily limit of ${DAILY_LIMIT} emails reached. This protects your Gmail account from being flagged as spam.`;
      return null;
    }
    problem = null;
    fromName = data.settings.myName;
    const claimed = { ...prospect, outreach: "sending" as const, sentTo: to, sentAt: new Date().toISOString() };
    return { ...data, prospects: data.prospects.map((p) => (p.id === id ? claimed : p)) };
  });
  if (problem) return fail(problem, 409);

  try {
    await sendMail({ fromName, to, subject, text });
  } catch (err) {
    const uncertain = err instanceof MailError && err.uncertain;
    // When unsure, leave it as "sending" so it is not emailed twice by accident.
    if (!uncertain) await patchProspect(id, { outreach: "new", sentTo: null, sentAt: null });
    if (err instanceof MailError) return fail(err.message, 502);
    throw err;
  }
  return Response.json(await patchProspect(id, { outreach: "sent" }));
}
