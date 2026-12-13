// Operations area (#652): staff reads and actions on portal ops records.
// Prime Care OS keeps read-only Google access; every read and change is done by the
// portal's audited opsBridge function. This function checks the caller is admin or
// super_admin, then calls opsBridge with a Google ID token for our service account.
// Nothing here sends messages: drafts can be approved, rejected or cancelled, never sent.
import { z } from "npm:zod@3.23.8";
import { corsHeaders, requireStaff } from "../_shared/auth.ts";

const AUDIENCE = "https://us-central1-prive-care-vip.cloudfunctions.net/opsBridge";
const DocId = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);
const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("read"), collection: z.enum(["ops_briefs", "ops_tasks", "ops_drafts", "ops_backstop"]), limit: z.number().int().min(1).max(100).optional() }),
  z.object({ action: z.literal("task_status"), taskId: DocId, status: z.enum(["open", "done", "dismissed"]) }),
  z.object({ action: z.literal("draft_move"), draftId: DocId, to: z.enum(["approved", "rejected", "cancelled"]) }),
]);

const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

function b64url(input: Uint8Array | string): string {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : input;
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

let cached: { token: string; exp: number } | null = null;
async function idToken(): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (cached && cached.exp - 60 > now) return cached.token;
  const sa = JSON.parse(Deno.env.get("FIREBASE_SERVICE_ACCOUNT") ?? "{}");
  if (!sa.client_email || !sa.private_key) throw new Error("FIREBASE_SERVICE_ACCOUNT is not configured");
  const unsigned = `${b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${b64url(JSON.stringify({
    iss: sa.client_email, sub: sa.client_email, aud: "https://oauth2.googleapis.com/token",
    target_audience: AUDIENCE, iat: now, exp: now + 3600,
  }))}`;
  const pem = sa.private_key.replace(/\\n/g, "\n").replace(/-----(BEGIN|END) PRIVATE KEY-----/g, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned)));
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${unsigned}.${b64url(sig)}` }),
  });
  const p = await res.json();
  if (!res.ok || !p.id_token) throw new Error("Google ID token exchange failed");
  cached = { token: p.id_token, exp: now + 3300 };
  return p.id_token;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const auth = await requireStaff(req);
  if (auth instanceof Response) return auth;

  const [{ data: isSuper }, { data: isAdmin }] = await Promise.all([
    auth.supabase.rpc("has_role", { _user_id: auth.user.id, _role: "super_admin" }),
    auth.supabase.rpc("has_role", { _user_id: auth.user.id, _role: "admin" }),
  ]);
  const role = isSuper ? "super_admin" : isAdmin ? "admin" : null;
  if (!role) return json({ ok: false, error: "Only admins can open Operations." }, 403);

  let raw: unknown;
  try { raw = await req.json(); } catch { return json({ ok: false, error: "Invalid JSON" }, 400); }
  const parsed = Body.safeParse(raw);
  if (!parsed.success) return json({ ok: false, error: parsed.error.flatten().fieldErrors }, 400);

  try {
    const res = await fetch(AUDIENCE, {
      method: "POST",
      headers: { Authorization: `Bearer ${await idToken()}`, "Content-Type": "application/json" },
      body: JSON.stringify({ ...parsed.data, actor: { uid: auth.user.id, role } }),
    });
    if (res.status === 404) return json({ ok: false, error: "OPS_BRIDGE_NOT_DEPLOYED" }, 503);
    const ct = res.headers.get("content-type") ?? "";
    if (!ct.includes("application/json")) return json({ ok: false, error: `OPS_BRIDGE_HTTP_${res.status}` }, 502);
    const out = await res.json();
    return json(out, res.ok ? 200 : res.status);
  } catch (_e) {
    return json({ ok: false, error: "OPS_BRIDGE_UNREACHABLE" }, 502);
  }
});
