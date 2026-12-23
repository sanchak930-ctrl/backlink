import "server-only";

/**
 * The app has no login, and these routes can send email from the user's account.
 * Only accept requests made by the app's own page on this computer, so that other
 * websites open in the same browser cannot trigger them.
 */
export function rejectOutsiders(request: Request): Response | null {
  const host = request.headers.get("host") ?? "";
  const origin = request.headers.get("origin");
  const isLocal = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
  if (isLocal && origin === `http://${host}`) return null;
  return Response.json({ error: "Open the app at http://localhost to do this" }, { status: 403 });
}
