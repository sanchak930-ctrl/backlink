import "server-only";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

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

/** A small JSON file in the data folder, safe for concurrent use within the server process. */
export function jsonStore<T>(name: string, empty: () => T) {
  const file = path.join(/*turbopackIgnore: true*/ DATA_DIR, name);

  function enqueue<R>(task: () => Promise<R>): Promise<R> {
    const run = (queues.get(file) ?? Promise.resolve()).then(task);
    queues.set(file, run.catch(() => {}));
    return run;
  }

  async function load(): Promise<T> {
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
        const next = change(await load());
        if (next !== null) await write(file, next);
      }),
  };
}
