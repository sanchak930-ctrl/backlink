import "server-only";

/** Connection details added by Vercel's Upstash Redis integration. */
function config() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? { url, token } : null;
}

export const hasRedis = () => config() !== null;

/** Runs one Redis command over Upstash's REST API. */
export async function redis<T>(...command: (string | number)[]): Promise<T> {
  const connection = config();
  if (!connection) throw new Error("No database is connected");
  const res = await fetch(connection.url, {
    method: "POST",
    headers: { authorization: `Bearer ${connection.token}`, "content-type": "application/json" },
    body: JSON.stringify(command),
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body || body.error) {
    throw new Error(`Database error (HTTP ${res.status}): ${body?.error ?? "no details"}`);
  }
  return body.result;
}
