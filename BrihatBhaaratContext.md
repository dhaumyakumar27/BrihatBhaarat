# BrihatBhaarat Context

> **Protocol:** Sole manual context file. Keep compact — update in place, prune old info. Reply in chat with only a tiny link here.

## Current State (2026-12-27)
- **UI Theme:** Cloudflare Dashboard layout (collapsible left sidebar + `Ctrl K` quick search, breadcrumb top bar, segmented tab track, hairline `#E5E7EB` cards, soft green `Verified` pills, dark mode + optional grid toggle) with **`#FBA914`** orange accent.
- **Auth (updated):** Magic link removed. Now **Email + Password (`Sign in` / `Sign up`)** + **Google OAuth** only.
  - **Fix for "opens old website" after Google sign-in:** In **Supabase Dashboard → Authentication → URL Configuration**, change **Site URL** from the old site URL to `https://brihatbhaarat.dhaumyakumar27-235.workers.dev` and add `https://brihatbhaarat.dhaumyakumar27-235.workers.dev/**` (and `http://localhost:8000/**` for local dev) under **Redirect URLs**.
- **4 Views (hash-routed):**
  - `#/` — Knowledge Feed (Workspace Status card, inline search, table rows)
  - `#/guide/<slug>` — Guide Reader / Structured JSON toggle + collapsible directory-tree comment forum
  - `#/publish` — Draft → AI Verify & Compress side-by-side preview → Publish
  - `#/u/<username>` — Public contributor profile & owner-editable dashboard
- **Backend:**
  - **Supabase (LIVE):** `config.js` wired to `https://pfaqsbfbnirgzbsqltig.supabase.co` (`GET /rest/v1/guides` verified `200`). Schema/RLS in `supabase/schema.sql`.
  - **Cloudflare Worker (pending deploy):** `cloudflare-worker/worker.js` (`POST /api/verify-and-compress`, secret `GEMINI_API_KEY`).
- **Git:** `git@github-deploy:dhaumyakumar27/BrihatBhaarat.git` (`main`, auto-commit & push on every change).
