/**
 * MATHMENTOR-AI — Cloudflare Worker Proxy
 * 
 * HOW TO DEPLOY:
 * 1. Go to https://workers.cloudflare.com and create a free account
 * 2. Create a new Worker, paste this entire file
 * 3. Go to Worker Settings → Variables → Add secret:
 *      Name:  OPENROUTER_API_KEY
 *      Value: sk-or-v1-xxxxxxxxxxxxxxxx   ← your real key here
 * 4. Deploy. Copy your Worker URL (e.g. https://mathmentor.YOUR-NAME.workers.dev)
 * 5. Paste that URL into app.js as PROXY_URL (see app.js config section)
 */

// Your frontend origin — change to your GitHub Pages URL after publishing
// e.g. "https://yourname.github.io"
// Set to "*" during development/testing, lock it down before going live
const ALLOWED_ORIGIN = "*";

export default {
  async fetch(request, env) {

    // ── CORS preflight ──────────────────────────────────────────
    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: corsHeaders(ALLOWED_ORIGIN),
      });
    }

    // ── Only accept POST ────────────────────────────────────────
    if (request.method !== "POST") {
      return new Response(JSON.stringify({ error: "Method not allowed" }), {
        status: 405,
        headers: { "Content-Type": "application/json", ...corsHeaders(ALLOWED_ORIGIN) },
      });
    }

    // ── Read & validate request body ────────────────────────────
    let body;
    try {
      body = await request.json();
    } catch {
      return new Response(JSON.stringify({ error: "Invalid JSON body" }), {
        status: 400,
        headers: { "Content-Type": "application/json", ...corsHeaders(ALLOWED_ORIGIN) },
      });
    }

    // ── Forward to OpenRouter with the secret key ───────────────
    const openRouterRes = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${env.OPENROUTER_API_KEY}`,   // ← secret, never exposed
        "HTTP-Referer": "https://mathmentor-ai.pages.dev",
        "X-Title": "MATHMENTOR-AI",
      },
      body: JSON.stringify(body),
    });

    // ── Stream the response back to the browser ─────────────────
    const data = await openRouterRes.json();

    return new Response(JSON.stringify(data), {
      status: openRouterRes.status,
      headers: {
        "Content-Type": "application/json",
        ...corsHeaders(ALLOWED_ORIGIN),
      },
    });
  },
};

function corsHeaders(origin) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
  };
}
