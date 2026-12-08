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

// This in-memory limiter is a small first layer only. Put a gateway/WAF or
// CAPTCHA-based limit in front of this function before a large public launch.
const attempts = new Map<string, { count: number; resetAt: number }>();
function rateLimited(key: string) {
  const now = Date.now();
  const current = attempts.get(key);
  if (!current || current.resetAt <= now) {
    attempts.set(key, { count: 1, resetAt: now + 60_000 });
    return false;
  }
  current.count += 1;
  return current.count > 8;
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
  const throttleKey = `${ip}:${loginId.toLowerCase()}`;
  if (rateLimited(throttleKey)) return json({ error: "Too many attempts. Try again in a minute." }, 429);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const secretKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("SUPABASE_SECRET_KEY");
  const publishableKey = Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ?? Deno.env.get("SUPABASE_ANON_KEY");
  if (!supabaseUrl || !secretKey || !publishableKey) {
    return json({ error: "Login service is not configured. Contact the project administrator." }, 500);
  }

  try {
    const admin = createClient(supabaseUrl, secretKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const normalized = loginId.toLowerCase();
    const lookup = loginId.includes("@")
      ? await admin.from("profiles").select("email").eq("email", normalized).maybeSingle()
      : await admin.from("profiles").select("email").eq("login_id", normalized).maybeSingle();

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
