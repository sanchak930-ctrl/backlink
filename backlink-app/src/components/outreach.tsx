"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { createDemoApi } from "@/lib/demo";
import {
  fillTemplate,
  settingsReady,
  SOURCES,
  type OutreachData,
  type Prospect,
  type Settings,
  type SourceId,
} from "@/lib/outreach";

const inputClass =
  "mt-1.5 block w-full rounded-lg border border-field bg-background px-3.5 py-2.5 text-base font-normal transition-colors hover:border-foreground";
const buttonBase =
  "rounded-lg font-semibold whitespace-nowrap transition-colors disabled:opacity-50";
const solid = `${buttonBase} bg-brand text-on-brand enabled:hover:bg-brand-strong`;
const primaryButton = `${solid} px-5 py-2.5`;
const secondaryButton = `${buttonBase} border border-line bg-raised px-3.5 py-2 text-sm enabled:hover:border-field enabled:hover:bg-tint`;
const panel = "rounded-2xl border border-line bg-raised";
const link = "text-brand underline underline-offset-4 hover:text-brand-strong";
const muted = "text-muted";
type View = "email" | "all" | "sent" | "skipped";
const VIEWS: { key: View; label: string; test: (p: Prospect) => boolean }[] = [
  { key: "all", label: "All sites", test: () => true },
  { key: "email", label: "Email found", test: (p) => p.emails.length > 0 && p.outreach === "new" },
  { key: "sent", label: "Sent", test: (p) => p.outreach === "sent" || p.outreach === "sending" },
  { key: "skipped", label: "Skipped", test: (p) => p.outreach === "skipped" },
];

async function api<T>(path: string, method: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api/outreach${path}`, {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body ?? {}),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error ?? "Something went wrong. Please try again.");
  return data;
}

type Api = typeof api;

const messageOf = (err: unknown) =>
  err instanceof Error ? err.message : "Something went wrong. Please try again.";

function ErrorNote({ children }: { children: string }) {
  return (
    <p role="alert" className="mt-4 rounded-lg bg-red-100 px-4 py-3 text-sm font-medium text-red-800 dark:bg-red-950 dark:text-red-300">
      {children}
    </p>
  );
}

function SettingsForm({ api, settings, onSaved }: { api: Api; settings: Settings; onSaved: (s: Settings) => void }) {
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const values = Object.fromEntries(new FormData(event.currentTarget));
      onSaved(await api<Settings>("/settings", "PUT", values));
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="grid gap-5 border-t border-line px-5 py-6 text-sm font-semibold sm:grid-cols-2 sm:px-7">
      <label>
        Your website
        <input name="mySite" required defaultValue={settings.mySite} placeholder="https://mysite.com" className={inputClass} />
      </label>
      <label>
        Your name
        <input name="myName" required defaultValue={settings.myName} className={inputClass} />
      </label>
      <label className="sm:col-span-2">
        What your website offers, in a sentence or two
        <textarea name="pitch" required rows={2} defaultValue={settings.pitch} placeholder="It has free guides on…" className={inputClass} />
      </label>
      <label className="sm:col-span-2">
        Subject
        <input name="subject" required defaultValue={settings.subject} className={inputClass} />
      </label>
      <label className="sm:col-span-2">
        Message
        <textarea name="body" required rows={14} defaultValue={settings.body} className={inputClass} />
      </label>
      <p className={`font-normal sm:col-span-2 ${muted}`}>
        Filled in for each site: {"{their_site} {their_page} {competitor} {my_site} {my_name} {pitch}"}
      </p>
      <div className="sm:col-span-2">
        <button disabled={saving} className={primaryButton}>Save details</button>
        {error && <ErrorNote>{error}</ErrorNote>}
      </div>
    </form>
  );
}

function DraftDialog({ api, prospect, settings, sendFrom, onClose, onSent }: {
  api: Api;
  prospect: Prospect;
  settings: Settings;
  sendFrom: string | null;
  onClose: () => void;
  onSent: (p: Prospect) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setSending(true);
    setError(null);
    try {
      onSent(await api<Prospect>(`/prospects/${prospect.id}/send`, "POST", values));
    } catch (err) {
      setError(messageOf(err));
      setSending(false);
    }
  }

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onCancel={(e) => sending && e.preventDefault()}
      aria-labelledby="draft-title"
      className="m-auto w-[calc(100%-2rem)] max-w-2xl rounded-2xl border border-line bg-raised p-6 text-foreground shadow-2xl backdrop:bg-black/60 sm:p-8"
    >
      <h2 id="draft-title" className="text-2xl font-bold tracking-tight break-words">Email to {prospect.domain}</h2>
      <p className={`mt-1 text-sm ${muted}`}>
        {sendFrom ? `Sends from ${sendFrom}.` : "Add your Gmail details to the app's settings to send."} Check it and make any changes first.
      </p>
      <form onSubmit={send} className="mt-6 grid gap-5 text-sm font-semibold">
        <label>
          To
          <input name="to" type="email" required list="found-emails" defaultValue={prospect.emails[0]} className={inputClass} />
          <datalist id="found-emails">
            {prospect.emails.map((e) => <option key={e} value={e} />)}
          </datalist>
        </label>
        <label>
          Subject
          <input name="subject" required defaultValue={fillTemplate(settings.subject, prospect, settings)} className={inputClass} />
        </label>
        <label>
          Message
          <textarea name="body" required rows={14} defaultValue={fillTemplate(settings.body, prospect, settings)} className={`field-sizing-content min-h-60 ${inputClass}`} />
        </label>
        {error && <ErrorNote>{error}</ErrorNote>}
        <div className="flex justify-end gap-2">
          <button type="button" disabled={sending} onClick={() => ref.current?.close()} className={secondaryButton}>Cancel</button>
          <button disabled={sending || !sendFrom} className={primaryButton}>{sending ? "Sending…" : "Send email"}</button>
        </div>
      </form>
    </dialog>
  );
}

export function Outreach({ initial, sources, sendFrom, hosted = false, demo = false }: {
  initial: OutreachData;
  sources: Record<SourceId, boolean>;
  sendFrom: string | null;
  /** Running online, where settings live in Vercel instead of .env.local */
  hosted?: boolean;
  /** Use made-up responses instead of the real API */
  demo?: boolean;
}) {
  const [request] = useState<Api>(() => (demo ? createDemoApi(initial) : api));
  const [data, setData] = useState(initial);
  const [current, setCurrent] = useState<string | null>(initial.searches[0]?.domain ?? null);
  const [source, setSource] = useState<SourceId>(sources.paid && !sources.free ? "paid" : "free");
  const [view, setView] = useState<View>("all");
  const [showPlatforms, setShowPlatforms] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(!settingsReady(initial.settings));
  const [searching, setSearching] = useState(false);
  const [scanning, setScanning] = useState<ReadonlySet<string>>(new Set());
  const [scanRunning, setScanRunning] = useState(false);
  const stopScan = useRef(false);
  const [draft, setDraft] = useState<Prospect | null>(null);
  const [error, setError] = useState<string | null>(null);

  const hasSource = sources.free || sources.paid;
  const search = data.searches.find((s) => s.domain === current);
  const searchSource = SOURCES[search?.source ?? "free"];
  const all = data.prospects.filter((p) => p.competitor === current);
  const platformCount = all.filter((p) => p.platform).length;
  const prospects = showPlatforms ? all : all.filter((p) => !p.platform);
  const visible = prospects.filter(VIEWS.find((v) => v.key === view)!.test);
  const pending = prospects.filter((p) => p.scan === "pending");

  const replace = (next: Prospect) =>
    setData((prev) => ({ ...prev, prospects: prev.prospects.map((p) => (p.id === next.id ? next : p)) }));

  async function scan(id: string) {
    setScanning((prev) => new Set(prev).add(id));
    try {
      replace(await request<Prospect>(`/prospects/${id}/scan`, "POST"));
    } finally {
      setScanning((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  }

  async function scanMany(list: Prospect[]) {
    const queue = list.map((p) => p.id);
    stopScan.current = false;
    setScanRunning(true);
    const worker = async () => {
      while (!stopScan.current) {
        const id = queue.shift();
        if (!id) return;
        await scan(id);
      }
    };
    try {
      await Promise.all(Array.from({ length: 5 }, worker));
    } catch (err) {
      stopScan.current = true;
      setError(messageOf(err));
    } finally {
      setScanRunning(false);
    }
  }

  async function find(url: string, from: SourceId, refresh = false) {
    setError(null);
    setSearching(true);
    try {
      const result = await request<{ domain: string; data: OutreachData }>("/search", "POST", { url, source: from, refresh });
      setData(result.data);
      setCurrent(result.domain);
      setView("all");
      setSearching(false);
      await scanMany(
        result.data.prospects.filter((p) => p.competitor === result.domain && !p.platform && p.scan === "pending"),
      );
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setSearching(false);
    }
  }

  async function setStatus(prospect: Prospect, outreach: "new" | "skipped") {
    setError(null);
    try {
      replace(await request<Prospect>(`/prospects/${prospect.id}`, "PATCH", { outreach }));
    } catch (err) {
      setError(messageOf(err));
    }
  }

  function openDraft(prospect: Prospect) {
    if (!settingsReady(data.settings)) {
      setSettingsOpen(true);
      setError("Save your website details first, so the email can be drafted.");
      return;
    }
    setError(null);
    setDraft(prospect);
  }

  const busy = searching || scanRunning;

  return (
    <>
      {(!hasSource || !sendFrom) && (
        <div className="mb-4 rounded-2xl bg-amber-100 px-5 py-4 sm:px-7 text-sm text-amber-950 dark:bg-amber-950 dark:text-amber-200">
          <p className="font-medium">{hosted ? "Finish setup in Vercel: Settings, Environment Variables, then redeploy" : "Finish setup in the file backlink-app/.env.local"}</p>
          <ul className="mt-1 list-disc pl-5">
            {!hasSource && (
              <li>
                CRAWLGRAPH_API_KEY, to find backlinks (or use the paid option).{" "}
                <a className="underline" href="https://crawlgraph.com/docs/api" target="_blank" rel="noreferrer">Get a free key</a>
              </li>
            )}
            {!sendFrom && (
              <li>
                GMAIL_USER and GMAIL_APP_PASSWORD, to send email.{" "}
                <a className="underline" href="https://myaccount.google.com/apppasswords" target="_blank" rel="noreferrer">Create an app password</a>
              </li>
            )}
          </ul>
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void find(String(new FormData(e.currentTarget).get("url")), source);
        }}
        className={`flex flex-wrap items-end gap-x-3 gap-y-5 p-5 shadow-xl shadow-black/5 sm:p-7 ${panel}`}
      >
        <fieldset className="grid w-full gap-3 sm:grid-cols-2">
          <legend className="mb-1.5 text-sm font-semibold">Backlink data</legend>
          {(["free", "paid"] as const).map((id) => (
            <label
              key={id}
              className="flex cursor-pointer gap-3 rounded-lg border border-line p-4 text-sm transition-colors hover:border-field has-checked:border-brand has-checked:bg-tint"
            >
              <input type="radio" name="source" checked={source === id} onChange={() => setSource(id)} className="mt-1 self-start" />
              <span>
                <span className="font-semibold">{SOURCES[id].label}</span> ({SOURCES[id].provider})
                <span className={`block ${muted}`}>{SOURCES[id].summary}</span>
              </span>
            </label>
          ))}
          {source === "free" && !sources.free && (
            <p className="text-sm sm:col-span-2">
              The button is off because no CrawlGraph key is saved. {hosted
                ? "Add CRAWLGRAPH_API_KEY in Vercel under Settings, Environment Variables, then redeploy."
                : "Add it after CRAWLGRAPH_API_KEY= in backlink-app/.env.local, save the file, then refresh this page."}
            </p>
          )}
          {source === "paid" && !sources.paid && (
            <p className="text-sm sm:col-span-2">
              To use this, add DATAFORSEO_LOGIN and DATAFORSEO_PASSWORD {hosted ? "in Vercel's Environment Variables, then redeploy" : "to backlink-app/.env.local"}.{" "}
              <a className="text-brand underline underline-offset-4" href="https://app.dataforseo.com/api-access" target="_blank" rel="noreferrer">Get them from DataForSEO</a>
            </p>
          )}
        </fieldset>
        <label className="min-w-60 flex-1 text-sm font-semibold">
          Website to look up
          <input name="url" required placeholder="competitor.com" className={inputClass} />
        </label>
        <button disabled={busy || !sources[source]} className={`max-sm:w-full ${primaryButton}`}>{searching ? "Finding…" : "Find backlinks"}</button>
      </form>

      {error && <ErrorNote>{error}</ErrorNote>}

      <details open={settingsOpen} onToggle={(e) => setSettingsOpen(e.currentTarget.open)} className={`group mt-4 ${panel}`}>
        <summary className="flex list-none items-center gap-4 rounded-2xl px-5 py-4 hover:bg-tint sm:px-7 [&::-webkit-details-marker]:hidden">
          <span className="font-semibold">Your website and email template</span>
          <span className={`hidden min-w-0 flex-1 truncate text-right text-sm sm:block ${muted}`}>{data.settings.mySite}</span>
          <svg viewBox="0 0 16 16" aria-hidden="true" className="ml-auto size-4 shrink-0 transition-transform group-open:rotate-180">
            <path d="m3 6 5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </summary>
        <SettingsForm
          api={request}
          settings={data.settings}
          onSaved={(settings) => {
            setData((prev) => ({ ...prev, settings }));
            setSettingsOpen(false);
            setError(null);
          }}
        />
      </details>

      {data.searches.length > 1 && (
        <label className="mt-8 block text-sm font-semibold">
          Saved lookups{" "}
          <select value={current ?? ""} disabled={busy} onChange={(e) => setCurrent(e.target.value)} className="ml-2 rounded-lg border border-field bg-background px-3 py-2 font-normal">
            {data.searches.map((s) => <option key={s.domain}>{s.domain}</option>)}
          </select>
        </label>
      )}

      {!search ? (
        <section className="mt-14">
          <h2 className="text-2xl font-bold tracking-tight">No lookups yet</h2>
          <p className={`mt-1 ${muted}`}>Enter a website above to see who links to it.</p>
          <ol className="mt-6 grid gap-x-8 border-t border-line sm:grid-cols-3">
            {[
              ["Look up a website", "Pick a competitor or a site like yours. You get the sites that link to it, strongest first."],
              ["Get contact emails", "Each site is checked for a public email address or a contact page."],
              ["Send your email", "Review the draft for each site and change anything you like before it goes."],
            ].map(([title, text]) => (
              <li key={title} className="pt-5">
                <h3 className="font-semibold">{title}</h3>
                <p className={`mt-1 ${muted}`}>{text}</p>
              </li>
            ))}
          </ol>
        </section>
      ) : (
        <section className="mt-12">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-2xl font-bold tracking-tight break-words">Sites linking to {search.domain}</h2>
              <p className={`mt-1 text-sm ${muted}`}>
                {all.length} of {search.total} known sites, strongest first. Data: {[searchSource.provider, search.release].filter(Boolean).join(" ")}, looked up {search.searchedAt.slice(0, 10)}{search.cost != null && `, cost $${search.cost.toFixed(3)}`}.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {scanRunning ? (
                <button onClick={() => { stopScan.current = true; }} className={secondaryButton}>
                  Stop finding emails ({pending.length} left)
                </button>
              ) : pending.length > 0 && (
                <button onClick={() => { setError(null); void scanMany(pending); }} disabled={busy} className={secondaryButton}>
                  Find emails for {pending.length} sites
                </button>
              )}
              <button onClick={() => {
                if (demo || window.confirm(`Look up ${search.domain} again? This uses ${searchSource.perLookup}.`)) {
                  void find(search.domain, search.source ?? "free", true);
                }
              }} disabled={busy} className={secondaryButton}>
                Refresh list
              </button>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-2 border-b border-line sm:grid-cols-4" role="group" aria-label="Filter sites">
            {VIEWS.map((v) => (
              <button
                key={v.key}
                onClick={() => setView(v.key)}
                aria-pressed={view === v.key}
                className="-mb-px rounded-t-lg border-b-3 border-transparent px-4 py-3 text-left text-sm text-muted transition-colors hover:bg-tint aria-pressed:border-brand aria-pressed:font-semibold aria-pressed:text-foreground"
              >
                <span className="block text-3xl font-bold tracking-tight text-foreground tabular-nums">{prospects.filter(v.test).length}</span>
                {v.label}
              </button>
            ))}
          </div>
          {platformCount > 0 && (
            <label className="mt-4 flex w-fit items-center gap-2 text-sm">
              <input type="checkbox" checked={showPlatforms} onChange={(e) => setShowPlatforms(e.target.checked)} className="size-4" />
              Show big platforms ({platformCount})
            </label>
          )}

          {visible.length === 0 ? (
            <p className={`py-16 text-center ${muted}`}>No sites to show here.</p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-3xl text-left text-sm">
                <thead className={`border-b border-line ${muted}`}>
                  <tr>
                    <th className="py-3 pr-6 font-medium">Website</th>
                    <th className="py-3 pr-6 font-medium">Authority</th>
                    <th className="py-3 pr-6 font-medium">Contact email</th>
                    <th className="py-3 text-right font-medium">Email this site?</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((p) => (
                    <tr key={p.id} className="border-b border-line align-top transition-colors hover:bg-tint">
                      <td className="py-4 pr-6">
                        <a href={`https://${p.domain}`} target="_blank" rel="noreferrer" className="text-base font-semibold break-all underline-offset-4 hover:underline">
                          {p.domain}
                        </a>
                        {p.pageUrl && (
                          <div className={`mt-0.5 max-w-sm ${muted}`}>
                            <a href={p.pageUrl} target="_blank" rel="noreferrer" className="break-all hover:underline">{p.pageUrl}</a>
                            <div className="break-words">
                              {[p.dofollow === true && "Dofollow", p.dofollow === false && "Nofollow", p.anchor && `link text: ${p.anchor}`].filter(Boolean).join(", ")}
                            </div>
                          </div>
                        )}
                      </td>
                      <td className="py-4 pr-6 tabular-nums">
                        <span className="text-base font-semibold">{p.authority ?? "–"}</span>
                        {p.authority !== null && (
                          <span aria-hidden="true" className="mt-1.5 block h-1 w-16 overflow-hidden rounded-full bg-line">
                            <span className="block h-full bg-brand" style={{ width: `${Math.min(100, Math.max(0, p.authority))}%` }} />
                          </span>
                        )}
                      </td>
                      <td className="py-4 pr-6">
                        {scanning.has(p.id) ? (
                          <span className={muted}>Searching…</span>
                        ) : p.emails.length > 0 ? (
                          p.emails.map((e) => <div key={e} className="break-all">{e}</div>)
                        ) : (
                          <span className={muted}>{p.scan === "pending" ? "Not searched yet" : p.note}</span>
                        )}
                        {p.emails.length === 0 && p.contactUrl && (
                          <div>
                            <a href={p.contactUrl} target="_blank" rel="noreferrer" className={link}>
                              Open their contact page
                            </a>
                          </div>
                        )}
                      </td>
                      <td className="py-4 text-right whitespace-nowrap">
                        {p.outreach === "sent" && (
                          <span className="font-semibold text-brand">
                            Sent {p.sentAt?.slice(0, 10)}
                            <span className={`block font-normal ${muted}`}>{p.sentTo}</span>
                          </span>
                        )}
                        {p.outreach === "sending" && (
                          <span>
                            Not confirmed. Check your Sent folder.{" "}
                            <button onClick={() => void setStatus(p, "new")} className={secondaryButton}>It wasn&apos;t sent</button>
                          </span>
                        )}
                        {p.outreach === "skipped" && (
                          <button onClick={() => void setStatus(p, "new")} className={secondaryButton}>Undo skip</button>
                        )}
                        {p.outreach === "new" && (
                          <span className="inline-flex gap-2">
                            <button onClick={() => openDraft(p)} aria-label={`Yes, draft an email to ${p.domain}`} className={`${solid} border border-transparent px-3.5 py-2`}>Yes</button>
                            <button onClick={() => void setStatus(p, "skipped")} aria-label={`No, skip ${p.domain}`} className={secondaryButton}>No</button>
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {draft && (
        <DraftDialog
          key={draft.id}
          api={request}
          prospect={draft}
          settings={data.settings}
          sendFrom={sendFrom}
          onClose={() => setDraft(null)}
          onSent={(sent) => {
            replace(sent);
            setDraft(null);
          }}
        />
      )}
    </>
  );
}
