import { findContacts } from "@/lib/contact-finder";
import { rejectOutsiders } from "@/lib/local-only";
import { patchProspect, readOutreach } from "@/lib/outreach-store";

export async function POST(request: Request, ctx: RouteContext<"/api/outreach/prospects/[id]/scan">) {
  const rejected = rejectOutsiders(request);
  if (rejected) return rejected;

  const { id } = await ctx.params;
  const prospect = (await readOutreach()).prospects.find((p) => p.id === id);
  if (!prospect) return Response.json({ error: "Site not found" }, { status: 404 });
  return Response.json(await patchProspect(id, await findContacts(prospect.domain)));
}
