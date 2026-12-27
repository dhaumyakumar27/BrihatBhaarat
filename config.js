// ==========================================================================
// BrihatBhaarat — Public Frontend Configuration
// Safe to commit: ONLY put public/anon keys here.
// NEVER paste your GEMINI_API_KEY or Supabase service_role key in this file!
// ==========================================================================

window.BB_CONFIG = {
  // 1. Supabase Dashboard → Project Settings → API
  SUPABASE_URL: "",       // e.g. "https://xxxxxxxxxxxx.supabase.co"
  SUPABASE_ANON_KEY: "",  // e.g. "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."

  // 2. Deployed Cloudflare Worker URL (no trailing slash)
  WORKER_URL: ""          // e.g. "https://brihatbhaarat-verifier.<your-subdomain>.workers.dev"
};
