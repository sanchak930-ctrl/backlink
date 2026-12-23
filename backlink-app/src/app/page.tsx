import { connection } from "next/server";
import { Suspense } from "react";
import { Outreach } from "@/components/outreach";
import { PageShell } from "@/components/page-shell";
import { configuredSources } from "@/lib/backlink-source";
import { mailAccount } from "@/lib/mailer";
import { readOutreach } from "@/lib/outreach-store";

async function OutreachData() {
  await connection();
  return (
    <Outreach
      initial={await readOutreach()}
      sources={configuredSources()}
      sendFrom={mailAccount()?.user ?? null}
    />
  );
}

export default function Home() {
  return (
    <PageShell>
      <Suspense
        fallback={
          <p className="h-64 rounded-2xl border border-line bg-raised p-7 text-muted shadow-xl shadow-black/5">Loading…</p>
        }
      >
        <OutreachData />
      </Suspense>
    </PageShell>
  );
}
