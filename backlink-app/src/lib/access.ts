import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import { connection } from "next/server";
import { hasRedis, redis } from "./redis";

const COOKIE = "backlink_session";
const SESSION_SECONDS = 30 * 24 * 60 * 60;
const MIN_PASSWORD_LENGTH = 12;
const MAX_ATTEMPTS = 10;
const ATTEMPT_WINDOW_SECONDS = 15 * 60;

/** True only for the copy running on the owner's own computer. */
function isLocal(host: string | null) {
  return !process.env.VERCEL && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host ?? "");
}

const appPassword = () => process.env.APP_PASSWORD?.trim() ?? "";

// The password is part of the key, so changing it logs everyone out.
const sign = (expires: string) =>
  createHmac("sha256", `backlink-session:${appPassword()}`).update(expires).digest("hex");

const digest = (value: string) => createHash("sha256").update(value).digest();
const sameText = (a: string, b: string) => timingSafeEqual(digest(a), digest(b));

function validSession(token: string | undefined) {
  const [expires, signature] = token?.split(".") ?? [];
  if (!expires || !signature || !appPassword()) return false;
  return sameText(signature, sign(expires)) && Number(expires) > Date.now();
}

/**
 * - open: running locally with no password set, so no login is needed
 * - unconfigured: online without a usable password, so nobody gets in
 */
export type Access = "open" | "loggedIn" | "loggedOut" | "unconfigured";

export async function getAccess(): Promise<Access> {
  // Sessions expire, so this must run for each real visit and never ahead of time.
  await connection();
  const local = isLocal((await headers()).get("host"));
  const password = appPassword();
  if (!password) return local ? "open" : "unconfigured";
  if (!local && password.length < MIN_PASSWORD_LENGTH) return "unconfigured";
  return validSession((await cookies()).get(COOKIE)?.value) ? "loggedIn" : "loggedOut";
}

export async function isHosted() {
  return !isLocal((await headers()).get("host"));
}

const deny = (error: string, status: number) => Response.json({ error }, { status });

/** Refuses requests triggered by other websites open in the same browser. */
function rejectOtherSites(request: Request): Response | null {
  const host = request.headers.get("host");
  const expected = `${isLocal(host) ? "http" : "https"}://${host}`;
  return request.headers.get("origin") === expected ? null : deny("Open the app itself to do this", 403);
}

/** Every route that reads saved data, spends lookups or sends email must call this first. */
export async function requireAccess(request: Request): Promise<Response | null> {
  const rejected = rejectOtherSites(request);
  if (rejected) return rejected;
  const access = await getAccess();
  if (access !== "open" && access !== "loggedIn") {
    return deny("Your login has ended. Refresh the page and log in again.", 401);
  }
  if (process.env.VERCEL && !hasRedis()) {
    return deny("Connect a database in Vercel under Storage first, then redeploy.", 503);
  }
  return null;
}

const localAttempts = new Map<string, { count: number; until: number }>();

/** Counts this attempt first, so many guesses at once cannot slip past the limit. */
async function countAttempt(key: string) {
  if (hasRedis()) {
    const count = await redis<number>("INCR", key);
    if (count === 1) await redis("EXPIRE", key, ATTEMPT_WINDOW_SECONDS);
    return count;
  }
  const now = Date.now();
  const entry = localAttempts.get(key);
  const next =
    entry && entry.until > now
      ? { ...entry, count: entry.count + 1 }
      : { count: 1, until: now + ATTEMPT_WINDOW_SECONDS * 1000 };
  localAttempts.set(key, next);
  return next.count;
}

async function clearAttempts(key: string) {
  if (hasRedis()) await redis("DEL", key);
  else localAttempts.delete(key);
}

export async function logIn(request: Request, password: string): Promise<Response> {
  const rejected = rejectOtherSites(request);
  if (rejected) return rejected;
  if ((await getAccess()) === "unconfigured" || !appPassword()) return deny("No password is set up", 503);

  // Vercel sets x-real-ip itself, so visitors cannot fake it there.
  const visitor = (process.env.VERCEL && request.headers.get("x-real-ip")) || "everyone";
  const key = `backlink:login:${visitor}`;
  if ((await countAttempt(key)) > MAX_ATTEMPTS) {
    return deny("Too many attempts. Wait 15 minutes and try again.", 429);
  }
  if (!sameText(password, appPassword())) return deny("That password is not right", 401);

  await clearAttempts(key);
  const expires = String(Date.now() + SESSION_SECONDS * 1000);
  (await cookies()).set(COOKIE, `${expires}.${sign(expires)}`, {
    httpOnly: true,
    secure: !isLocal(request.headers.get("host")),
    sameSite: "lax",
    maxAge: SESSION_SECONDS,
    path: "/",
  });
  return Response.json({ ok: true });
}

export async function logOut(request: Request): Promise<Response> {
  const rejected = rejectOtherSites(request);
  if (rejected) return rejected;
  (await cookies()).delete(COOKIE);
  return Response.json({ ok: true });
}
