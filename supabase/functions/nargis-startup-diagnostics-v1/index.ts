const allowedOrigins = new Set([
  "https://elnargis.pages.dev",
  "https://nargis-business.pages.dev",
  "https://nargis-admin.pages.dev",
]);
const previewOrigin = /^https:\/\/[a-z0-9-]+\.(?:elnargis|nargis-business|nargis-admin)\.pages\.dev$/i;
const rate = new Map();
const headersFor = (origin: string) => ({
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "apikey, content-type",
  "Access-Control-Max-Age": "600",
  "Vary": "Origin",
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
});
function safeText(value: unknown, max = 180): string {
  return String(value ?? "")
    .replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g, "[email]")
    .replace(/(?:\+?20|0)?1[0125]\d{8}/g, "[phone]")
    .replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/gi, "[id]")
    .replace(/(?:bearer\s+|sb_secret_|sb_publishable_)[A-Za-z0-9._-]+/gi, "[credential]")
    .replace(/[?#].*$/, "")
    .slice(0, max);
}
function reply(origin: string, body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: headersFor(origin) });
}

async function readLimitedBody(request: Request, maxBytes: number): Promise<string | null> {
  const reader = request.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      try { await reader.cancel(); } catch {}
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}
Deno.serve(async (request) => {
  const origin = request.headers.get("origin") || "";
  if (!allowedOrigins.has(origin) && !previewOrigin.test(origin)) {
    return new Response(null, { status: 403, headers: { "Cache-Control": "no-store" } });
  }
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: headersFor(origin) });
  if (request.method !== "POST") return reply(origin, { error: "method_not_allowed" }, 405);

  const ip = (request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for") || "unknown").split(",")[0].trim();
  const now = Date.now();
  const windowStart = now - 60_000;
  const current = (rate.get(ip) || []).filter((at) => at > windowStart);
  if (current.length >= 20) return reply(origin, { error: "rate_limited" }, 429);
  current.push(now);
  rate.set(ip, current);
  if (rate.size > 2000) {
    for (const [key, values] of rate) if (!values.some((at) => at > windowStart)) rate.delete(key);
  }

  const length = Number(request.headers.get("content-length") || 0);
  if (length > 32_768) return reply(origin, { error: "payload_too_large" }, 413);
  let raw: string | null;
  try { raw = await readLimitedBody(request, 32_768); } catch { return reply(origin, { error: "invalid_body" }, 400); }
  if (raw === null) return reply(origin, { error: "payload_too_large" }, 413);
  let payload: unknown;
  try { payload = JSON.parse(raw); } catch { return reply(origin, { error: "invalid_json" }, 400); }
  const events = (payload as { events?: unknown })?.events;
  if (!Array.isArray(events) || events.length < 1 || events.length > 15) {
    return reply(origin, { error: "invalid_events" }, 400);
  }

  const requestId = crypto.randomUUID();
  const normalized = events.slice(0, 15).map((item) => {
    const event = item && typeof item === "object" ? item as Record<string, unknown> : {};
    const role = ["resident", "business", "control"].includes(String(event.role)) ? String(event.role) : "unknown";
    const type = /^[a-z][a-z0-9-]{1,63}$/.test(String(event.type || "")) ? String(event.type) : "client-error";
    const page = String(event.page || "");
    const status = Number(event.status);
    const elapsed = Number(event.elapsedMs);
    return {
      at: typeof event.at === "string" && !Number.isNaN(Date.parse(event.at)) ? new Date(event.at).toISOString() : new Date().toISOString(),
      type,
      role,
      page: page.startsWith("/") ? safeText(page, 120) : "/",
      ...(event.message ? { message: safeText(event.message, 180) } : {}),
      ...(event.resource ? { resource: safeText(event.resource, 120) } : {}),
      ...(event.endpoint ? { endpoint: safeText(event.endpoint, 120) } : {}),
      ...(Number.isInteger(status) && status >= 0 && status <= 599 ? { status } : {}),
      ...(Number.isFinite(elapsed) && elapsed >= 0 && elapsed <= 60_000 ? { elapsedMs: Math.round(elapsed) } : {}),
    };
  });
  for (const event of normalized) {
    console.log(JSON.stringify({ channel: "nargis-startup", requestId, origin, ...event }));
  }
  return reply(origin, { accepted: normalized.length, requestId });
});
