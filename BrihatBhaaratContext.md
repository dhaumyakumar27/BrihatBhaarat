# BrihatBhaarat Context Log

> **Protocol:** Manual compact context file for Company A (`BrihatBhaarat/`). Paste/edit only what you want in context.

## Snapshot (2026-12-27)
- **Architecture:** Static HTML/CSS/JS frontend (greyscale + `#FF3B00` orange accent, optional grid, dark mode, `Ctrl+/` search) + **Supabase** (DB/Auth/RLS) + **Cloudflare Worker** (Gemini verifier/compressor).
- **Content Format:** Hybrid JSON envelope (`structured_meta`: `summary_tldr`, `entity_tags`, `state_tags`, `law_references`, `checklist_steps`, `credibility_flags`, `information_density_score`) + dense compressed Markdown (`body_md`).
- **4 Core Views (hash-routed):**
  1. `#/` — Knowledge Feed (filter pills, AI-verified dot, density score, author credit)
  2. `#/guide/<slug>` — Markdown reader + JSON toggle + collapsible directory-tree comment forum
  3. `#/publish` — Draft input → AI Verify & Compress side-by-side preview → Confirm & Publish
  4. `#/u/<username>` — Public contributor profile & owner-editable dashboard
- **Backend Files:**
  - `supabase/schema.sql` — 3 tables (`profiles`, `guides`, `comments`), `contributor_stats` view, RLS, signup trigger, upvote RPCs
  - `cloudflare-worker/worker.js` & `wrangler.toml` — `POST /api/verify-and-compress` with strict Gemini `response_schema` + model fallback
  - `config.js` — Safe public placeholders (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `WORKER_URL`). Runs in `localStorage` fallback mode until filled in.
  - `SETUP.md` — Exact steps for Gemini API key (Cloudflare Worker secret), Supabase SQL/Auth, and Worker deploy.
- **Git:** Synced with private repo `git@github-deploy:dhaumyakumar27/BrihatBhaarat.git` (auto-commit & push enabled).
