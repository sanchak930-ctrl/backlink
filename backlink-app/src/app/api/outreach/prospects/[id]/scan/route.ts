import { findContacts } from "@/lib/contact-finder";
import { requireAccess } from "@/lib/access";
import { patchProspect, readOutreach } from "@/lib/outreach-store";

export async function POST(request: Request, ctx: RouteContext<"/api/outreach/prospects/[id]/scan">) {
  const rejected = await requireAccess(request);
  if (rejected) return rejected;

  const { id } = await ctx.params;
  const prospect = (await readOutreach()).prospects.find((p) => p.id === id);
  if (!prospect) return Response.json({ error: "Site not found" }, { status: 404 });
  return Response.json(await patchProspect(id, await findContacts(prospect.domain)));
}
