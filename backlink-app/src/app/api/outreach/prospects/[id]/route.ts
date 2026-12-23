import { requireAccess } from "@/lib/access";
import type { Prospect } from "@/lib/outreach";
import { updateOutreach } from "@/lib/outreach-store";

/** Skips a prospect, or puts it back on the list. Sent prospects cannot be changed. */
export async function PATCH(request: Request, ctx: RouteContext<"/api/outreach/prospects/[id]">) {
  const rejected = await requireAccess(request);
  if (rejected) return rejected;

  const { id } = await ctx.params;
  const body = await request.json().catch(() => null);
  const outreach = body?.outreach;
  if (outreach !== "new" && outreach !== "skipped") {
    return Response.json({ error: "Unknown status" }, { status: 400 });
  }

  let updated: Prospect | undefined;
  await updateOutreach((data) => {
    updated = undefined;
    const current = data.prospects.find((p) => p.id === id);
    if (!current || current.outreach === "sent") return null;
    updated = { ...current, outreach, sentTo: null, sentAt: null };
    return { ...data, prospects: data.prospects.map((p) => (p.id === id ? updated! : p)) };
  });
  if (!updated) return Response.json({ error: "This site can't be changed" }, { status: 409 });
  return Response.json(updated);
}
