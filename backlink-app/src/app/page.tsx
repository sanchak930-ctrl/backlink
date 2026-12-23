import { Suspense } from "react";
import { LoginForm, LogoutButton, PasswordMissing } from "@/components/login";
import { Outreach } from "@/components/outreach";
import { PageShell } from "@/components/page-shell";
import { getAccess, isHosted } from "@/lib/access";
import { configuredSources } from "@/lib/backlink-source";
import { mailAccount } from "@/lib/mailer";
import { readOutreach } from "@/lib/outreach-store";

async function OutreachData() {
  // Check before reading anything: saved contacts must not reach visitors who are logged out.
  const access = await getAccess();
  if (access === "unconfigured") return <PasswordMissing />;
  if (access === "loggedOut") return <LoginForm />;
  return (
    <>
      <Outreach
        initial={await readOutreach()}
        sources={configuredSources()}
        sendFrom={mailAccount()?.user ?? null}
        hosted={await isHosted()}
      />
      {access === "loggedIn" && <LogoutButton />}
    </>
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
