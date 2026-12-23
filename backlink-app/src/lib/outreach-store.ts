import "server-only";
import { jsonStore } from "./json-store";
import { DEFAULT_SETTINGS, type OutreachData, type Prospect } from "./outreach";

const store = jsonStore<OutreachData>("outreach.json", () => ({
  settings: DEFAULT_SETTINGS,
  searches: [],
  prospects: [],
}));

export const readOutreach = store.read;
export const updateOutreach = store.update;

/** Updates one prospect and returns the new version, or null if it does not exist. */
export async function patchProspect(id: string, patch: Partial<Prospect>) {
  let updated: Prospect | null = null;
  await updateOutreach((data) => {
    updated = null;
    const current = data.prospects.find((p) => p.id === id);
    if (!current) return null;
    const next = { ...current, ...patch };
    updated = next;
    return { ...data, prospects: data.prospects.map((p) => (p.id === id ? next : p)) };
  });
  return updated as Prospect | null;
}
