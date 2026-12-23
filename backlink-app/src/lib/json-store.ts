import "server-only";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { hasRedis, redis } from "./redis";

const DATA_DIR = process.env.BACKLINK_DATA_DIR || path.join(process.cwd(), "data");

const errorCode = (err: unknown) => (err as NodeJS.ErrnoException).code ?? "";

// Reads and writes take turns: Windows cannot replace a file while it is being read.
// Kept on globalThis because each route bundle may load its own copy of this module.
const shared = globalThis as typeof globalThis & { jsonStoreQueues?: Map<string, Promise<unknown>> };
const queues = (shared.jsonStoreQueues ??= new Map());

/** Writes to a temp file first, so a crash cannot leave a half-written file. */
async function write(file: string, data: unknown) {
  await mkdir(DATA_DIR, { recursive: true });
  const temp = `${file}.tmp`;
  await writeFile(temp, JSON.stringify(data, null, 2), "utf8");
  for (let attempt = 1; ; attempt++) {
    try {
      return await rename(temp, file);
    } catch (err) {
      // On Windows, antivirus or an editor can briefly lock the file.
      if (attempt >= 6 || !["EPERM", "EACCES", "EBUSY"].includes(errorCode(err))) throw err;
      await sleep(50 * attempt);
    }
  }
}

// Saves only if nobody else saved since we read, because Vercel runs several copies of the app.
const SAVE_IF_UNCHANGED = `
if (redis.call("HGET", KEYS[1], "version") or "0") ~= ARGV[1] then return 0 end
redis.call("HSET", KEYS[1], "version", ARGV[1] + 1, "data", ARGV[2])
return 1`;

async function loadFromRedis<T>(key: string, empty: () => T) {
  const [version, data] = await redis<[string | null, string | null]>("HMGET", key, "version", "data");
  return { version: version ?? "0", data: data === null ? empty() : (JSON.parse(data) as T) };
}

async function updateInRedis<T>(key: string, empty: () => T, change: (data: T) => T | null) {
  for (let attempt = 1; attempt <= 20; attempt++) {
    const { version, data } = await loadFromRedis(key, empty);
    const next = change(data);
    if (next === null) return;
    if ((await redis<number>("EVAL", SAVE_IF_UNCHANGED, 1, key, version, JSON.stringify(next))) === 1) return;
    await sleep(Math.random() * 50 * attempt);
  }
  throw new Error("Could not save because of too many changes at once");
}

/**
 * A small JSON document: a file in the data folder, or an Upstash Redis entry when one is
 * connected. `change` may run more than once, so it must not have lasting side effects.
 */
export function jsonStore<T>(name: string, empty: () => T) {
  const file = path.join(/*turbopackIgnore: true*/ DATA_DIR, name);

  function enqueue<R>(task: () => Promise<R>): Promise<R> {
    const run = (queues.get(file) ?? Promise.resolve()).then(task);
    queues.set(file, run.catch(() => {}));
    return run;
  }

  const key = `backlink:${name}`;

  async function load(): Promise<T> {
    if (hasRedis()) return (await loadFromRedis(key, empty)).data;
    try {
      return JSON.parse(await readFile(/*turbopackIgnore: true*/ file, "utf8"));
    } catch (err) {
      if (errorCode(err) === "ENOENT") return empty();
      throw err;
    }
  }

  return {
    read: () => enqueue(load),
    /** Runs `change` on the current data and saves what it returns; null means no change. */
    update: (change: (data: T) => T | null) =>
      enqueue(async () => {
        if (hasRedis()) return updateInRedis(key, empty, change);
        const next = change(await load());
        if (next !== null) await write(file, next);
      }),
  };
}
