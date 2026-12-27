# BrihatBhaarat — Setup Guide (Gemini Key, Cloudflare Worker & Supabase)

> **Security rule:** NEVER paste `GEMINI_API_KEY` or Supabase `service_role` key into `config.js`, `index.html`, or `script.js`. Those files are public in the browser.

---

## 1. Where to Paste Your Gemini API Key (Cloudflare Worker Secret)

Your Gemini API key goes into **Cloudflare Worker Secrets** — nowhere else.

### Option A — CLI (recommended)
```bash
cd /home/dhaumya/27072027/BrihatBhaarat/cloudflare-worker
npx wrangler login
npx wrangler secret put GEMINI_API_KEY
# ↑ When prompted, paste your Gemini API key and press Enter
npx wrangler deploy
```

### Option B — Cloudflare Dashboard (no CLI needed)
1. Go to **Cloudflare Dashboard → Workers & Pages → `brihatbhaarat-verifier`**.
2. Open **Settings → Variables and Secrets → Add**.
3. Type: **Secret**
4. Variable name: `GEMINI_API_KEY`
5. Value: paste your Gemini API key → **Deploy / Save**.

After deploying, copy the Worker URL (e.g. `https://brihatbhaarat-verifier.<subdomain>.workers.dev`) and paste it into [`config.js`](config.js) as `WORKER_URL`.

*(Optional)* After testing, replace `ALLOWED_ORIGIN = "*"` in [`cloudflare-worker/wrangler.toml`](cloudflare-worker/wrangler.toml) with your live site origin and redeploy.

---

## 2. Supabase Setup (DB + Optional Auth)

1. Create a free project at https://supabase.com/dashboard.
2. Open **SQL Editor → New Query**.
3. Paste the entire contents of [`supabase/schema.sql`](supabase/schema.sql) and click **Run**.
   - Creates 3 tables: `profiles`, `guides`, `comments`
   - Creates 1 auto-computed view: `contributor_stats`
   - Creates RLS policies (public read, zero-login guest inserts, owner-only profile edits)
   - Creates auto-profile signup trigger + atomic upvote RPCs
4. *(Optional Contributor Accounts)* Open **Authentication → Providers**:
   - **Email**: enabled by default (Magic Link / OTP).
   - **Google**: toggle ON and paste Google OAuth Client ID + Secret if you want Google sign-in.
   - Under **Authentication → URL Configuration**, add your site URL (and `http://localhost:8000` for local testing) to **Redirect URLs**.
5. Copy your **Project URL** and **anon public key** from **Project Settings → API** and paste them into [`config.js`](config.js):
   ```js
   window.BB_CONFIG = {
     SUPABASE_URL: "https://YOUR_PROJECT.supabase.co",
     SUPABASE_ANON_KEY: "YOUR_ANON_KEY",
     WORKER_URL: "https://brihatbhaarat-verifier.YOUR_SUBDOMAIN.workers.dev"
   };
   ```

---

## 3. Local Preview (Works Immediately Even Before Setup)

```bash
cd /home/dhaumya/27072027/BrihatBhaarat
python3 -m http.server 8000
```
Open `http://localhost:8000`.
- When `config.js` is blank, the site automatically runs in **local mode** (`localStorage` + built-in client-side preview formatter) so you can test every view immediately.
- Once `config.js` has your Supabase + Worker URLs, it seamlessly switches to live Supabase DB/Auth + Gemini Worker verification.
