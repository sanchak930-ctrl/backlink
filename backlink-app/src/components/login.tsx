"use client";

import { useState, type FormEvent } from "react";

const panel = "rounded-2xl border border-line bg-raised p-5 shadow-xl shadow-black/5 sm:p-7";

export function LoginForm() {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = new FormData(event.currentTarget).get("password");
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (res.ok) return window.location.reload();
      setError((await res.json().catch(() => null))?.error ?? "Something went wrong. Please try again.");
    } catch {
      setError("Could not reach the app. Check your connection and try again.");
    }
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className={`max-w-md ${panel}`}>
      <h2 className="text-xl font-bold">Log in</h2>
      <label className="mt-4 block text-sm font-semibold">
        Password
        <input
          name="password"
          type="password"
          required
          autoComplete="current-password"
          className="mt-1.5 block w-full rounded-lg border border-field bg-background px-3.5 py-2.5 text-base font-normal transition-colors hover:border-foreground"
        />
      </label>
      {error && (
        <p role="alert" className="mt-4 rounded-lg bg-red-100 px-4 py-3 text-sm font-medium text-red-800 dark:bg-red-950 dark:text-red-300">
          {error}
        </p>
      )}
      <button disabled={busy} className="mt-5 rounded-lg bg-brand px-5 py-2.5 font-semibold text-on-brand transition-colors enabled:hover:bg-brand-strong disabled:opacity-50">
        {busy ? "Logging in…" : "Log in"}
      </button>
    </form>
  );
}

export function PasswordMissing() {
  return (
    <div className={`max-w-xl ${panel}`}>
      <h2 className="text-xl font-bold">Set a password to use the app online</h2>
      <p className="mt-2 text-muted">
        In Vercel, open Settings, then Environment Variables. Add APP_PASSWORD with at least 12 characters, then redeploy.
      </p>
    </div>
  );
}

export function LogoutButton() {
  const [failed, setFailed] = useState(false);

  async function logOut() {
    setFailed(false);
    const res = await fetch("/api/login", { method: "DELETE" }).catch(() => null);
    if (res?.ok) window.location.reload();
    else setFailed(true);
  }

  return (
    <p className="mt-8 text-sm">
      <button onClick={() => void logOut()} className="text-brand underline underline-offset-4 hover:text-brand-strong">
        Log out
      </button>
      {failed && <span role="alert" className="ml-3">Could not log out. Please try again.</span>}
    </p>
  );
}
