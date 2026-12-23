import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Outreach } from "@/components/outreach";
import { PageShell } from "@/components/page-shell";
import { getAccess } from "@/lib/access";
import { DEMO_DATA } from "@/lib/demo";
import { mailAccount } from "@/lib/mailer";
import { settingsReady } from "@/lib/outreach";
import { readOutreach } from "@/lib/outreach-store";

export const metadata: Metadata = { title: "Demo | Backlink Outreach" };

/** Made-up sites. The owner also sees their saved details, so drafts look like the real email. */
async function DemoOutreach() {
  const access = await getAccess();
  const isOwner = access === "open" || access === "loggedIn";
  const settings = isOwner ? (await readOutreach()).settings : DEMO_DATA.settings;
  return (
    <Outreach
      demo
      initial={settingsReady(settings) ? { ...DEMO_DATA, settings } : DEMO_DATA}
      sources={{ free: true, paid: true }}
      sendFrom={(isOwner && mailAccount()?.user) || "your Gmail address (not set up yet)"}
    />
  );
}

export default function Demo() {
  return (
    <PageShell
      note={
        <>
          Demo with made-up sites and your own email. Nothing is sent or saved.{" "}
          <Link href="/" className="font-semibold text-white underline underline-offset-4 focus-visible:outline-white">Open the real tool</Link>
        </>
      }
    >
      <Suspense
        fallback={
          <p className="h-64 rounded-2xl border border-line bg-raised p-7 text-muted shadow-xl shadow-black/5">Loading…</p>
        }
      >
        <DemoOutreach />
      </Suspense>
    </PageShell>
  );
}