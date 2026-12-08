import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { ...corsHeaders, "Content-Type": "application/json" },
});

// This in-memory limiter is only a first layer. A large public launch needs
// gateway/WAF or CAPTCHA-based protection and a shared rate-limit store.
const attempts = new Map<string, { count: number; resetAt: number }>();
function rateLimited(key: string, limit: number) {
  const now = Date.now();
  const current = attempts.get(key);
  if (!current || current.resetAt <= now) {
    attempts.set(key, { count: 1, resetAt: now + 60_000 });
    return false;
  }
  current.count += 1;
  return current.count > limit;
}
function pruneExpiredAttempts() {
  if (attempts.size < 1000) return;
  const now = Date.now();
  for (const [key, entry] of attempts) {
    if (entry.resetAt <= now) attempts.delete(key);
  }
}
function readDefaultKey(pluralName: string, singularName: string, legacyName: string) {
  const plural = Deno.env.get(pluralName);
  if (plural) {
    try {
      const keys = JSON.parse(plural) as Record<string, string>;
      if (typeof keys.default === "string" && keys.default.length > 0) return keys.default;
    } catch {
      // Fall through to the singular and legacy environment variables.
    }
  }
  return Deno.env.get(singularName) ?? Deno.env.get(legacyName);
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Method not allowed." }, 405);

  let body: { loginId?: string; password?: string };
  try {
    body = await request.json();
  } catch {
    return json({ error: "Invalid request." }, 400);
  }

  const loginId = String(body.loginId ?? "").trim();
  const password = String(body.password ?? "");
  if (!loginId || password.length < 1 || loginId.length > 254 || password.length > 256) {
    return json({ error: "Enter your student ID or email and password." }, 400);
  }

  const ip = request.headers.get("cf-connecting-ip")
    ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    ?? "unknown";
  pruneExpiredAttempts();
  const normalizedLogin = loginId.toLowerCase();
  if (rateLimited(`ip:${ip}`, 30) || rateLimited(`login:${normalizedLogin}`, 8)) {
    return json({ error: "Too many attempts. Try again in a minute." }, 429);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  // Current Supabase projects inject the named key dictionaries. Keep the
  // older variables as fallbacks for projects still on legacy API keys.
  const secretKey = readDefaultKey("SUPABASE_SECRET_KEYS", "SUPABASE_SECRET_KEY", "SUPABASE_SERVICE_ROLE_KEY");
  const publishableKey = readDefaultKey("SUPABASE_PUBLISHABLE_KEYS", "SUPABASE_PUBLISHABLE_KEY", "SUPABASE_ANON_KEY");
  if (!supabaseUrl || !secretKey || !publishableKey) {
    return json({ error: "Login service is not configured. Contact the project administrator." }, 500);
  }

  try {
    const admin = createClient(supabaseUrl, secretKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const lookup = loginId.includes("@")
      ? await admin.from("profiles").select("email").eq("email", normalizedLogin).maybeSingle()
      : await admin.from("profiles").select("email").eq("login_id", normalizedLogin).maybeSingle();

    if (lookup.error || !lookup.data?.email) {
      return json({ error: "Invalid student ID/email or password." }, 401);
    }

    // The resolved email stays inside the function. Only the resulting auth
    // session is returned, so the endpoint cannot be used as an email directory.
    const authResponse = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "apikey": publishableKey,
      },
      body: JSON.stringify({ email: lookup.data.email, password }),
    });
    const session = await authResponse.json();
    if (!authResponse.ok) return json({ error: "Invalid student ID/email or password." }, 401);
    return json(session, 200);
  } catch {
    return json({ error: "Login is temporarily unavailable. Try again." }, 503);
  }
});
