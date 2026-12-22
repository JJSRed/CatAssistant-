// Blocks requests sent by other websites open in the user's browser. Same-origin and non-browser calls have
// either our own Origin or none.
const OK = new Set(["http://localhost:3001", "http://127.0.0.1:3001"]);
// A DNS-rebinding page reaches us under its own host name; the browser won't let it fake Host.
const HOSTS = new Set(["localhost:3001", "127.0.0.1:3001"]);

// A screenshot from the desktop app: one base64 JPEG, 4 MB max. Anything else is dropped.
export const screenshot = (v: unknown): string | null =>
  typeof v === "string" && v.length < 4e6 && /^\/9j\/[A-Za-z0-9+/]+=*$/.test(v) ? v : null;

export function foreign(request: Request): Response | null {
  const origin = request.headers.get("origin");
  const host = (request.headers.get("host") ?? "").toLowerCase();
  return !HOSTS.has(host) || (origin && !OK.has(origin)) ? Response.json({ error: "Forbidden" }, { status: 403 }) : null;
}
