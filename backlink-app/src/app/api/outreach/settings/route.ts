import { rejectOutsiders } from "@/lib/local-only";
import type { Settings } from "@/lib/outreach";
import { updateOutreach } from "@/lib/outreach-store";

export async function PUT(request: Request) {
  const rejected = rejectOutsiders(request);
  if (rejected) return rejected;

  const body = await request.json().catch(() => null);
  const text = (key: keyof Settings, max: number) =>
    typeof body?.[key] === "string" ? body[key].trim().slice(0, max) : "";
  const settings: Settings = {
    mySite: text("mySite", 200),
    myName: text("myName", 100),
    pitch: text("pitch", 1000),
    subject: text("subject", 200),
    body: text("body", 10_000),
  };
  if (Object.values(settings).some((value) => !value)) {
    return Response.json({ error: "Fill in every field" }, { status: 400 });
  }
  await updateOutreach((data) => ({ ...data, settings }));
  return Response.json(settings);
}
