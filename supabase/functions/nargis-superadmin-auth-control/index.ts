import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const allowedOrigins = new Set([
  "https://nargis-admin.pages.dev",
  "https://elnargis.pages.dev",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
]);

function json(status: number, body: Record<string, unknown>, origin: string | null) {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Vary": "Origin",
  });
  if (origin && allowedOrigins.has(origin)) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Headers", "authorization, apikey, content-type, x-client-info");
    headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
  }
  return new Response(JSON.stringify(body), { status, headers });
}

function keyFromEnv(name: string, legacyName?: string): string {
  const direct = Deno.env.get(name);
  if (direct) {
    try {
      const parsed = JSON.parse(direct);
      if (parsed && typeof parsed === "object") {
        const first = Object.values(parsed).find((value) => typeof value === "string" && value.length > 20);
        if (typeof first === "string") return first;
      }
    } catch {
      if (direct.length > 20) return direct;
    }
  }
  const legacy = legacyName ? Deno.env.get(legacyName) : null;
  if (legacy) return legacy;
  throw new Error("required Supabase function key is unavailable");
}

function asIso(value: unknown): string | null {
  if (typeof value !== "string" || !value) return null;
  const millis = Date.parse(value);
  return Number.isFinite(millis) ? new Date(millis).toISOString() : null;
}

function durationUntil(until: string): string {
  const seconds = Math.max(1, Math.ceil((Date.parse(until) - Date.now()) / 1000));
  return String(seconds) + "s";
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") {
    if (origin && !allowedOrigins.has(origin)) return json(403, { error: "origin_not_allowed" }, null);
    const headers = new Headers({
      "Cache-Control": "no-store",
      "Vary": "Origin",
      "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
    });
    if (origin) headers.set("Access-Control-Allow-Origin", origin);
    return new Response(null, { status: 204, headers });
  }
  if (req.method !== "POST") return json(405, { error: "method_not_allowed" }, origin);
  if (origin && !allowedOrigins.has(origin)) return json(403, { error: "origin_not_allowed" }, null);

  const authorization = req.headers.get("authorization") || "";
  const tokenMatch = authorization.match(/^Bearer\s+(.+)$/i);
  if (!tokenMatch) return json(401, { error: "missing_bearer_token" }, origin);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json(400, { error: "invalid_json" }, origin);
  }

  const action = body.action;
  const userId = body.user_id;
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";
  const revision = body.revision;
  const until = action === "suspend" ? asIso(body.suspended_until) : null;
  if (!["suspend", "unsuspend", "archive", "restore", "sync"].includes(String(action)) ||
      typeof userId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId) ||
      typeof revision !== "number" || !Number.isSafeInteger(revision) || revision < 0 ||
      reason.length < 5 || reason.length > 500 ||
      (action === "suspend" && body.suspended_until !== null && body.suspended_until !== undefined && !until) ||
      (action !== "suspend" && body.suspended_until !== null && body.suspended_until !== undefined)) {
    return json(400, { error: "invalid_request" }, origin);
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    if (!supabaseUrl) throw new Error("SUPABASE_URL unavailable");
    const publishableKey = keyFromEnv("SUPABASE_PUBLISHABLE_KEYS", "SUPABASE_ANON_KEY");
    const secretKey = keyFromEnv("SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY");
    const caller = createClient(supabaseUrl, publishableKey, {
      global: { headers: { Authorization: "Bearer " + tokenMatch[1] } },
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const admin = createClient(supabaseUrl, secretKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });

    const { data: actorResult, error: actorError } = await caller.auth.getUser(tokenMatch[1]);
    if (actorError || !actorResult.user) return json(401, { error: "invalid_actor_session" }, origin);

    const { data: targetResult, error: targetError } = await admin.auth.admin.getUserById(userId);
    if (targetError || !targetResult.user) return json(404, { error: "account_not_found" }, origin);
    const currentBan = asIso((targetResult.user as { banned_until?: string | null }).banned_until);

    const { data: transition, error: transitionError } = await caller.rpc("begin_account_auth_control_v1", {
      p_action: action,
      p_user: userId,
      p_reason: reason,
      p_revision: revision,
      p_suspended_until: until,
      p_current_banned_until: currentBan && Date.parse(currentBan) > Date.now() ? currentBan : null,
    });
    if (transitionError) {
      const status = /super admin|required|protected account/i.test(transitionError.message) ? 403 : 409;
      return json(status, { error: "account_control_rejected" }, origin);
    }
    if (!transition?.ok) return json(409, { error: "stale_or_unchanged" }, origin);

    const previousBan = asIso(transition.previous_banned_until);
    const previousBanActive = !!previousBan && Date.parse(previousBan) > Date.now();
    const restricted = transition.is_restricted === true;
    const restrictionUntil = asIso(transition.restriction_until);
    let authBanDuration: string;
    let effectiveBanUntil: string | null;
    if (restricted) {
      const permanent = !restrictionUntil;
      const laterPriorBan = previousBanActive && previousBan && (!restrictionUntil || Date.parse(previousBan) > Date.parse(restrictionUntil));
      effectiveBanUntil = permanent
        ? new Date(Date.now() + 876000 * 60 * 60 * 1000).toISOString()
        : (laterPriorBan ? previousBan : restrictionUntil);
      authBanDuration = permanent ? "876000h" : durationUntil(effectiveBanUntil!);
    } else if (previousBanActive && previousBan) {
      effectiveBanUntil = previousBan;
      authBanDuration = durationUntil(previousBan);
    } else {
      effectiveBanUntil = null;
      authBanDuration = "none";
    }

    if (restricted) {
      const { error } = await admin.auth.admin.updateUserById(userId, { ban_duration: authBanDuration });
      if (error) return json(502, { error: "auth_ban_failed", retry_required: true }, origin);
    }

    const { data: revokedCount, error: revokeError } = await admin.rpc("revoke_account_sessions_v1", { p_user: userId });
    if (revokeError) return json(502, { error: "session_revocation_failed", retry_required: true }, origin);

    if (!restricted) {
      const { error } = await admin.auth.admin.updateUserById(userId, { ban_duration: authBanDuration });
      if (error) return json(502, { error: "auth_unban_sync_failed", retry_required: true }, origin);
    }

    const { error: completeError } = await admin.rpc("complete_account_auth_sync_v1", {
      p_user: userId,
      p_actor: actorResult.user.id,
      p_action: action,
      p_reason: reason,
      p_sessions_revoked: Number(revokedCount || 0),
      p_auth_banned: restricted || previousBanActive,
      p_auth_ban_until: effectiveBanUntil,
    });
    if (completeError) return json(502, { error: "auth_sync_finalize_failed", retry_required: true }, origin);

    return json(200, {
      ok: true,
      action,
      sessions_revoked: Number(revokedCount || 0),
      auth_banned: restricted || previousBanActive,
      access_blocked: restricted || previousBanActive,
      reauthentication_required: Number(revokedCount || 0) > 0,
    }, origin);
  } catch (_error) {
    return json(500, { error: "internal_auth_control_error" }, origin);
  }
});
