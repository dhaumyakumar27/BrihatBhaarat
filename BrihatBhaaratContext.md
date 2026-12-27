# BrihatBhaarat Context Log

> **Protocol:** Manual compact context file for Company A (`BrihatBhaarat/`). Paste/edit only what you want in context.

## Snapshot (2026-12-27)
- **Project:** BrihatBhaarat (Company A — free, open-source founder knowledge & discussion platform for India).
- **Theme:** Minimal greyscale (`#F6F6F7`/`#FFFFFF` light, `#0C0D10`/`#14161C` dark) with minimal `#FF3B00` orange accent on primary buttons & hover/tap highlights only.
- **UI Cleanup (latest):** Removed unnecessary black button borders (search, grid, dark mode, search nav, collapse toggles), removed orange boxes around tags (`.comment-tag`), stripped heavy hover-tag pill boxes (now clean minimal hover labels), softened forum container borders for a snappy feel.
- **Forum:** Reddit-like collapsible directory-tree comment forum (vertical guide lines, nested replies, upvote, delete, topic tag).
- **Stack:** Pure static HTML/CSS/JS + `localStorage` only. No Razorpay, Cloudflare, or Supabase yet.
- **Git:** Committed locally on `main` (`638ff45`). Remote `origin` set to `git@github.com:dhaumyakumar27/BrihatBhaarat.git`. Push failed with `Permission denied (publickey)` — add the public key to GitHub (**Repo → Settings → Deploy keys → Add deploy key**, enable **Allow write access**) and ensure the matching private key is loaded in `~/.ssh/`.
