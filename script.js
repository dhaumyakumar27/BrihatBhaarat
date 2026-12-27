/* ==========================================================================
   BRIHATBHAARAT — CORE FRONTEND (Cloudflare Dashboard UI + #FBA914 Accent)
   Connects to Supabase + Cloudflare Worker when configured in config.js.
   ========================================================================== */

(() => {
  const CFG = window.BB_CONFIG || {};
  const HAS_SUPABASE = Boolean(CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY && window.supabase);
  const HAS_WORKER = Boolean(CFG.WORKER_URL);

  const sb = HAS_SUPABASE
    ? window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY)
    : null;

  const LS = {
    GUIDES: "bb_guides_v2",
    COMMENTS: "bb_comments_v2",
    PROFILES: "bb_profiles_v2",
    THEME: "bb_theme_v1",
    GRID: "bb_grid_v2"
  };

  const SEED_PROFILES = [
    {
      id: "p-seed-1",
      username: "arjun_ca",
      full_name: "Arjun Mehta",
      profession: "CA",
      experience_years: 8,
      bio: "Chartered Accountant focused on startup entity genesis, GST compliance, and statutory audits across Gujarat & Maharashtra.",
      is_verified: true
    }
  ];

  const SEED_GUIDES = [
    {
      id: "g-1",
      slug: "entity-genesis-proprietorship-llp-pvt-ltd",
      title: "Entity Genesis: Sole Proprietorship vs LLP vs Pvt Ltd in India",
      author_id: "p-seed-1",
      guest_name: null,
      category_tags: ["ENTITY", "COMPLIANCE"],
      body_md: `## Quick Comparison\n\n| Feature | Sole Proprietorship | LLP | Private Limited |\n| --- | --- | --- | --- |\n| **Governing Act** | None (local registrations) | **LLP Act, 2008** | **Companies Act, 2013** |\n| **Liability** | Unlimited | Limited | Limited |\n| **External Equity / ESOPs** | Not possible | Very hard | Standard |\n| **Annual MCA Compliance** | Minimal | Low–Medium | Medium–High |\n\n## Recommended Upgrade Path\n- Start as **Sole Proprietorship** to validate revenue with near-zero fixed overhead.\n- Upgrade to **Private Limited** once raising external capital, granting ESOPs, or signing enterprise contracts requiring limited liability.\n- Consider **LLP** for bootstrapped services/consulting where no VC equity is planned.`,
      structured_meta: {
        summary_tldr: "Trade-offs, governing acts, and upgrade triggers across Sole Proprietorship, LLP, and Private Limited companies.",
        entity_tags: ["Sole Proprietorship", "LLP", "Pvt Ltd"],
        state_tags: ["Pan-India"],
        law_references: ["Companies Act, 2013", "LLP Act, 2008"],
        checklist_steps: [
          "Check if external equity or ESOPs are needed in the next 18 months",
          "Register Udyam/GST if crossing statutory thresholds",
          "Evaluate annual audit & MCA filing overhead before incorporation"
        ],
        credibility_flags: [],
        information_density_score: 91
      },
      ai_score: 91,
      status: "verified",
      upvotes: 14,
      created_at: "2026-12-27T14:00:00+05:30"
    }
  ];

  const SEED_COMMENTS = [
    {
      id: "c-101",
      guide_id: "g-1",
      parent_id: null,
      author_id: "p-seed-1",
      guest_name: null,
      body: "Always factor in statutory audit + ROC filing fees (~₹15k–₹30k/yr baseline) before incorporating a Pvt Ltd just for optics.",
      upvotes: 5,
      created_at: "2026-12-27T14:05:00+05:30"
    }
  ];

  // ---- State ----
  let currentUser = null;
  let currentProfile = null;
  let activeFilter = "ALL";
  let inlineQuery = "";
  let guides = [];
  let profilesById = {};
  let collapsedIds = new Set();
  let activeReplyParentId = null;
  let previewDraft = null;
  let searchMatches = [];
  let searchIndex = -1;

  // ---- DOM Refs ----
  const appShell = document.getElementById("app-shell");
  const viewRoot = document.getElementById("view-root");
  const breadcrumb = document.getElementById("breadcrumb");
  const envTag = document.getElementById("sidebar-env-tag");
  const btnAuth = document.getElementById("btn-auth");
  const authModal = document.getElementById("auth-modal");
  const btnAuthClose = document.getElementById("btn-auth-close");
  const authEmailForm = document.getElementById("auth-email-form");
  const authEmailInput = document.getElementById("auth-email-input");
  const authPasswordInput = document.getElementById("auth-password-input");
  const authSignUpBtn = document.getElementById("btn-auth-signup");
  const authGoogleBtn = document.getElementById("btn-auth-google");
  const authStatusMsg = document.getElementById("auth-status-msg");

  const btnQuickSearch = document.getElementById("btn-quick-search");
  const btnSidebarOpen = document.getElementById("btn-sidebar-open");
  const btnSidebarClose = document.getElementById("btn-sidebar-close");
  const btnSidebarCollapse = document.getElementById("btn-sidebar-collapse");
  const btnGrid = document.getElementById("btn-toggle-grid");
  const btnTheme = document.getElementById("btn-toggle-theme");

  const searchBar = document.getElementById("universal-search-bar");
  const searchInput = document.getElementById("universal-search-input");
  const searchCounter = document.getElementById("search-match-counter");
  const searchPrev = document.getElementById("search-btn-prev");
  const searchNext = document.getElementById("search-btn-next");
  const searchClose = document.getElementById("search-btn-close");

  if (envTag) envTag.textContent = HAS_SUPABASE ? "Supabase" : "Local";

  // ---- Helpers ----
  const lsGet = (k, fallback) => {
    try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : structuredClone(fallback); }
    catch { return structuredClone(fallback); }
  };
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const uid = (p) => `${p}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64) + "-" + Math.random().toString(36).slice(2, 6);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function renderMarkdown(md) {
    if (window.marked && typeof window.marked.parse === "function") {
      try { return window.marked.parse(String(md || ""), { breaks: true }); } catch {}
    }
    return `<pre>${esc(md || "")}</pre>`;
  }

  function readingTime(md) {
    const words = String(md || "").trim().split(/\s+/).filter(Boolean).length;
    return `${Math.max(1, Math.round(words / 200))} min`;
  }

  function formatTime(iso) {
    try { return new Date(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short" }); }
    catch { return ""; }
  }

  function authorLabel(authorId, guestName) {
    const p = authorId ? profilesById[authorId] : null;
    if (p) {
      const bits = [`@${p.username}`];
      if (p.profession) bits.push(p.profession + (p.experience_years ? `, ${p.experience_years} yrs` : ""));
      return { text: bits.join(" · "), href: `#/u/${encodeURIComponent(p.username)}` };
    }
    return { text: guestName || "Guest", href: null };
  }

  function setBreadcrumb(parts) {
    breadcrumb.innerHTML = parts
      .map((p, idx) => idx === parts.length - 1
        ? `<span class="crumb-current">${esc(p.label)}</span>`
        : `<a href="${p.href}" class="crumb-muted">${esc(p.label)}</a><span class="crumb-sep">›</span>`)
      .join("");
  }

  // ---- Sidebar, Theme & Grid ----
  function applyTheme(t) {
    document.body.classList.toggle("theme-dark", t === "dark");
    document.body.classList.toggle("theme-light", t !== "dark");
    localStorage.setItem(LS.THEME, t);
  }
  function applyGrid(on) {
    document.body.classList.toggle("no-grid", !on);
    localStorage.setItem(LS.GRID, on ? "on" : "off");
  }
  applyTheme(localStorage.getItem(LS.THEME) || "light");
  applyGrid((localStorage.getItem(LS.GRID) || "off") === "on");

  btnTheme.addEventListener("click", () => applyTheme(document.body.classList.contains("theme-dark") ? "light" : "dark"));
  btnGrid.addEventListener("click", () => applyGrid(document.body.classList.contains("no-grid")));

  btnSidebarCollapse?.addEventListener("click", () => appShell.classList.toggle("sidebar-collapsed"));
  btnSidebarOpen?.addEventListener("click", () => {
    if (window.innerWidth <= 860) appShell.classList.add("mobile-sidebar-open");
    else appShell.classList.remove("sidebar-collapsed");
  });
  btnSidebarClose?.addEventListener("click", () => appShell.classList.remove("mobile-sidebar-open"));

  document.querySelectorAll(".side-filter").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeFilter = btn.dataset.filter;
      appShell.classList.remove("mobile-sidebar-open");
      if ((location.hash || "#/") !== "#/") location.hash = "#/";
      else renderFeedView();
    });
  });

  // ---- Auth ----
  function updateAuthUI() {
    if (currentUser && currentProfile) {
      btnAuth.textContent = `@${currentProfile.username}`;
      btnAuth.onclick = () => { location.hash = `#/u/${encodeURIComponent(currentProfile.username)}`; };
    } else if (currentUser) {
      btnAuth.textContent = "Account";
      btnAuth.onclick = () => openAuthModal();
    } else {
      btnAuth.textContent = "Sign in";
      btnAuth.onclick = () => openAuthModal();
    }
  }

  function openAuthModal() {
    authStatusMsg.hidden = true;
    authModal.hidden = false;
    if (!HAS_SUPABASE) {
      authStatusMsg.hidden = false;
      authStatusMsg.textContent = "Local mode active. Configure config.js for live Supabase Auth.";
    }
  }

  btnAuthClose.addEventListener("click", () => { authModal.hidden = true; });
  authModal.addEventListener("click", (e) => { if (e.target === authModal) authModal.hidden = true; });

  authEmailForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!HAS_SUPABASE) return;
    const { error } = await sb.auth.signInWithPassword({
      email: authEmailInput.value.trim(),
      password: authPasswordInput.value
    });
    authStatusMsg.hidden = false;
    if (error) {
      authStatusMsg.textContent = error.message;
    } else {
      authStatusMsg.textContent = "Signed in.";
      authModal.hidden = true;
    }
  });

  authSignUpBtn.addEventListener("click", async () => {
    if (!HAS_SUPABASE) return;
    const email = authEmailInput.value.trim();
    const password = authPasswordInput.value;
    if (!email || password.length < 6) {
      authStatusMsg.hidden = false;
      authStatusMsg.textContent = "Enter a valid email and password (min 6 chars).";
      return;
    }
    const { error } = await sb.auth.signUp({ email, password });
    authStatusMsg.hidden = false;
    authStatusMsg.textContent = error ? error.message : "Account created. You can sign in now (or check email if confirmation is enabled).";
  });

  authGoogleBtn.addEventListener("click", async () => {
    if (!HAS_SUPABASE) return;
    const { error } = await sb.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin + "/" }
    });
    if (error) { authStatusMsg.hidden = false; authStatusMsg.textContent = error.message; }
  });

  async function initAuth() {
    if (!HAS_SUPABASE) { updateAuthUI(); return; }
    const { data } = await sb.auth.getSession();
    currentUser = data?.session?.user || null;
    if (currentUser) {
      const { data: prof } = await sb.from("profiles").select("*").eq("id", currentUser.id).single();
      currentProfile = prof || null;
      if (currentProfile) profilesById[currentProfile.id] = currentProfile;
    }
    sb.auth.onAuthStateChange(async (_evt, session) => {
      currentUser = session?.user || null;
      if (currentUser) {
        const { data: prof } = await sb.from("profiles").select("*").eq("id", currentUser.id).single();
        currentProfile = prof || null;
        if (currentProfile) profilesById[currentProfile.id] = currentProfile;
      } else currentProfile = null;
      updateAuthUI();
    });
    updateAuthUI();
  }

  // ---- Data Layer ----
  async function loadGuidesAndProfiles() {
    if (HAS_SUPABASE) {
      const [{ data: gData }, { data: pData }] = await Promise.all([
        sb.from("guides").select("*").order("created_at", { ascending: false }),
        sb.from("profiles").select("*")
      ]);
      guides = gData || [];
      profilesById = {};
      (pData || []).forEach((p) => { profilesById[p.id] = p; });
      return;
    }
    guides = lsGet(LS.GUIDES, SEED_GUIDES);
    profilesById = {};
    lsGet(LS.PROFILES, SEED_PROFILES).forEach((p) => { profilesById[p.id] = p; });
  }

  async function loadCommentsForGuide(guideId) {
    if (HAS_SUPABASE) {
      const { data } = await sb.from("comments").select("*").eq("guide_id", guideId).order("created_at", { ascending: true });
      return data || [];
    }
    return lsGet(LS.COMMENTS, SEED_COMMENTS).filter((c) => c.guide_id === guideId);
  }

  async function insertComment(payload) {
    if (HAS_SUPABASE) {
      const { data, error } = await sb.from("comments").insert(payload).select("*").single();
      if (error) throw error;
      return data;
    }
    const all = lsGet(LS.COMMENTS, SEED_COMMENTS);
    const item = { ...payload, id: uid("c"), upvotes: 0, created_at: new Date().toISOString() };
    all.push(item);
    lsSet(LS.COMMENTS, all);
    return item;
  }

  async function upvoteComment(id) {
    if (HAS_SUPABASE) { await sb.rpc("increment_comment_upvote", { target_id: id }); return; }
    const all = lsGet(LS.COMMENTS, SEED_COMMENTS);
    const c = all.find((x) => x.id === id);
    if (c) { c.upvotes = (c.upvotes || 0) + 1; lsSet(LS.COMMENTS, all); }
  }

  async function upvoteGuide(id) {
    if (HAS_SUPABASE) {
      const { data } = await sb.rpc("increment_guide_upvote", { target_id: id });
      const g = guides.find((x) => x.id === id);
      if (g && typeof data === "number") g.upvotes = data;
      return;
    }
    const all = lsGet(LS.GUIDES, SEED_GUIDES);
    const g = all.find((x) => x.id === id);
    if (g) { g.upvotes = (g.upvotes || 0) + 1; lsSet(LS.GUIDES, all); }
    const gm = guides.find((x) => x.id === id);
    if (gm) gm.upvotes = (gm.upvotes || 0) + 1;
  }

  async function publishGuide(record) {
    if (HAS_SUPABASE) {
      const { data, error } = await sb.from("guides").insert(record).select("*").single();
      if (error) throw error;
      guides.unshift(data);
      return data;
    }
    const all = lsGet(LS.GUIDES, SEED_GUIDES);
    const item = { ...record, id: uid("g"), upvotes: 0, created_at: new Date().toISOString() };
    all.unshift(item);
    lsSet(LS.GUIDES, all);
    guides = all;
    return item;
  }

  async function runVerifyAndCompress(title, rawText) {
    if (HAS_WORKER) {
      const res = await fetch(`${CFG.WORKER_URL.replace(/\/$/, "")}/api/verify-and-compress`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, raw_text: rawText })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Worker error");
      return data;
    }
    const lines = rawText.split(/\n+/).map((l) => l.trim()).filter(Boolean);
    return {
      title,
      summary_tldr: lines[0]?.slice(0, 140) || title,
      body_md: `## Summary\n\n${lines.slice(0, 6).map((l) => `- ${l}`).join("\n")}\n\n> *Local preview mode — deploy verifier Worker & set WORKER_URL in config.js for live Gemini verification.*`,
      entity_tags: [],
      state_tags: ["Pan-India"],
      category_tags: ["ENTITY"],
      law_references: [],
      checklist_steps: lines.slice(0, 3).map((l) => l.slice(0, 100)),
      credibility_flags: ["Not AI-verified yet (WORKER_URL blank in config.js)."],
      information_density_score: 50,
      recommended_status: "needs_review",
      model_used: "local-preview"
    };
  }

  // ---- Router ----
  function updateSidebarActive(sideName) {
    document.querySelectorAll(".side-item[data-side]").forEach((el) => {
      el.classList.toggle("is-active", el.dataset.side === sideName);
    });
    document.querySelectorAll(".side-filter").forEach((el) => {
      el.classList.toggle("is-active", sideName === "feed" && el.dataset.filter === activeFilter);
    });
  }

  async function route() {
    clearHighlights();
    appShell.classList.remove("mobile-sidebar-open");
    const hash = (location.hash || "#/").replace(/^#/, "");
    await loadGuidesAndProfiles();

    if (hash === "/publish") {
      updateSidebarActive("publish");
      setBreadcrumb([{ label: "BrihatBhaarat", href: "#/" }, { label: "Publish Guide" }]);
      renderPublishView();
      return;
    }
    if (hash.startsWith("/guide/")) {
      const slug = decodeURIComponent(hash.slice(7));
      updateSidebarActive("feed");
      await renderGuideView(slug);
      return;
    }
    if (hash.startsWith("/u/")) {
      const username = decodeURIComponent(hash.slice(3));
      updateSidebarActive("contributors");
      setBreadcrumb([{ label: "BrihatBhaarat", href: "#/" }, { label: "Contributors", href: "#/" }, { label: `@${username}` }]);
      await renderProfileView(username);
      return;
    }
    updateSidebarActive("feed");
    setBreadcrumb([{ label: "BrihatBhaarat", href: "#/" }, { label: "Knowledge Feed" }]);
    renderFeedView();
  }

  // ---- VIEW 1: KNOWLEDGE FEED ----
  function renderFeedView() {
    updateSidebarActive("feed");
    const filters = ["ALL", "ENTITY", "STATE", "COMPLIANCE", "TAX", "LAW"];
    const q = inlineQuery.trim().toLowerCase();
    const filtered = guides.filter((g) => {
      const catOk = activeFilter === "ALL" || (g.category_tags || []).map((t) => t.toUpperCase()).includes(activeFilter);
      if (!catOk) return false;
      if (!q) return true;
      return (g.title || "").toLowerCase().includes(q) || (g.structured_meta?.summary_tldr || "").toLowerCase().includes(q) || (g.category_tags || []).join(" ").toLowerCase().includes(q);
    });

    viewRoot.innerHTML = `
      <div class="view-toolbar">
        <div class="segmented-tabs">
          ${filters.map((f) => `<button type="button" class="seg-tab ${activeFilter === f ? "is-active" : ""}" data-filter="${f}">${f === "ALL" ? "Overview" : f.charAt(0) + f.slice(1).toLowerCase()}</button>`).join("")}
        </div>
        <div class="toolbar-actions">
          <a href="#/publish" class="btn-secondary">+ Draft</a>
          <a href="#/publish" class="btn-primary">Publish Guide ↗</a>
        </div>
      </div>

      <div class="cf-card">
        <div class="cf-card-head">
          <span>Workspace Status</span>
          <span class="tag-chip">${guides.length} guide${guides.length === 1 ? "" : "s"}</span>
        </div>
        <div style="padding:14px 16px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <span class="status-pill ${HAS_SUPABASE ? "is-verified" : "is-review"}">${HAS_SUPABASE ? "Supabase Connected" : "Local Mode"}</span>
            <span style="font-size:13.5px;color:var(--text-primary);font-weight:500;">${HAS_SUPABASE ? "pfaqsbfbnirgzbsqltig.supabase.co" : "localStorage fallback"}</span>
            <span class="status-pill ${HAS_WORKER ? "is-verified" : "is-review"}">${HAS_WORKER ? "AI Verifier Live" : "Verifier Pending"}</span>
          </div>
          <a href="#/publish" class="btn-secondary">Verify Draft →</a>
        </div>
      </div>

      <h2 class="cf-section-title">Published Knowledge Guides</h2>

      <div class="cf-search-row">
        <div class="cf-input-wrap">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"></circle><path d="m21 21-4.3-4.3"></path></svg>
          <input type="text" id="inline-feed-search" class="cf-input" placeholder="Search guides, laws, tags..." value="${esc(inlineQuery)}">
        </div>
        <a href="#/publish" class="btn-primary">+ Add Guide</a>
      </div>

      <div class="cf-card">
        <div class="feed-table-head">
          <span>Title &amp; Summary</span>
          <span>Status</span>
          <span class="col-hide-sm">Density</span>
          <span class="col-hide-sm">Updated</span>
        </div>
        <div id="guide-list">
          ${filtered.length === 0 ? `
            <div class="guide-empty">
              <div class="empty-icon-box">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"></circle><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"></path></svg>
              </div>
              <div style="font-weight:600;color:var(--text-primary);margin-bottom:4px;">No guides yet</div>
              <div style="font-size:12.5px;">Publish the first verified Indian founder guide to populate this feed.</div>
            </div>
          ` : filtered.map((g) => {
            const auth = authorLabel(g.author_id, g.guest_name);
            const meta = g.structured_meta || {};
            return `
              <a class="guide-row" href="#/guide/${encodeURIComponent(g.slug)}">
                <div class="guide-row-main">
                  <div class="guide-row-title searchable">${esc(g.title)}</div>
                  <div class="guide-row-sub">
                    <span>${esc(auth.text)}</span>
                    <span>· ${readingTime(g.body_md)}</span>
                    <span>· ▲ ${g.upvotes || 0}</span>
                    ${(g.category_tags || []).length ? `<span class="tag-chip">${esc(g.category_tags.join(" · "))}</span>` : ""}
                  </div>
                </div>
                <div><span class="status-pill ${g.status === "verified" ? "is-verified" : "is-review"}">${g.status === "verified" ? "Verified" : "Review"}</span></div>
                <div class="guide-row-col col-hide-sm font-mono">${g.ai_score || 0}/100</div>
                <div class="guide-row-col col-hide-sm">${formatTime(g.created_at)}</div>
              </a>
            `;
          }).join("")}
        </div>
      </div>
    `;

    viewRoot.querySelectorAll(".seg-tab").forEach((btn) => {
      btn.addEventListener("click", () => { activeFilter = btn.dataset.filter; renderFeedView(); });
    });

    const inlineSearch = document.getElementById("inline-feed-search");
    inlineSearch?.addEventListener("input", (e) => {
      inlineQuery = e.target.value;
      const pos = e.target.selectionStart;
      renderFeedView();
      const ref = document.getElementById("inline-feed-search");
      if (ref) { ref.focus(); ref.setSelectionRange(pos, pos); }
    });
  }

  // ---- VIEW 2: GUIDE + DIRECTORY TREE FORUM ----
  async function renderGuideView(slug) {
    const guide = guides.find((g) => g.slug === slug);
    if (!guide) {
      setBreadcrumb([{ label: "BrihatBhaarat", href: "#/" }, { label: "Not Found" }]);
      viewRoot.innerHTML = `<div class="cf-card"><div class="guide-empty">Guide not found. <a href="#/" style="color:var(--accent-hover);font-weight:600;">← Back to feed</a></div></div>`;
      return;
    }

    setBreadcrumb([{ label: "BrihatBhaarat", href: "#/" }, { label: "Guides", href: "#/" }, { label: guide.title.slice(0, 36) }]);
    const meta = guide.structured_meta || {};
    const auth = authorLabel(guide.author_id, guide.guest_name);
    const comments = await loadCommentsForGuide(guide.id);
    const jsonEnvelope = { title: guide.title, slug: guide.slug, status: guide.status, ai_score: guide.ai_score, category_tags: guide.category_tags, ...meta };

    viewRoot.innerHTML = `
      <div class="view-toolbar">
        <div class="segmented-tabs">
          <button type="button" class="seg-tab is-active" id="tab-guide-md">Guide</button>
          <button type="button" class="seg-tab" id="tab-guide-json">Structured JSON</button>
        </div>
        <div class="toolbar-actions">
          <button type="button" class="btn-secondary" id="btn-upvote-guide">▲ ${guide.upvotes || 0}</button>
          <a href="#/" class="btn-secondary">← Back</a>
        </div>
      </div>

      <div class="cf-card">
        <div class="cf-card-head">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <span class="status-pill ${guide.status === "verified" ? "is-verified" : "is-review"}">${guide.status === "verified" ? "Verified" : "Needs Review"}</span>
            <span class="tag-chip">density ${guide.ai_score || 0}/100</span>
          </div>
          <span class="tag-chip">${esc((guide.category_tags || []).join(" · "))}</span>
        </div>

        <article class="guide-article">
          <h1 class="guide-article-title searchable">${esc(guide.title)}</h1>
          <div class="guide-article-meta">
            <span>${auth.href ? `<a href="${auth.href}" style="font-weight:600;color:var(--text-primary);">${esc(auth.text)}</a>` : esc(auth.text)}</span>
            <span>· ${readingTime(guide.body_md)}</span>
            <span>· ${formatTime(guide.created_at)}</span>
            ${(meta.law_references || []).length ? `<span>· ${esc(meta.law_references.join(", "))}</span>` : ""}
          </div>

          ${meta.summary_tldr ? `<div class="guide-tldr searchable"><strong>TL;DR:</strong> ${esc(meta.summary_tldr)}</div>` : ""}

          <div id="guide-md-view" class="md-body searchable">${renderMarkdown(guide.body_md)}</div>
          <pre id="guide-json-view" class="json-viewer" hidden>${esc(JSON.stringify(jsonEnvelope, null, 2))}</pre>

          ${(meta.checklist_steps || []).length ? `
            <div class="checklist-box">
              <h3>Action Checklist</h3>
              <ul>${meta.checklist_steps.map((s) => `<li><span style="color:var(--accent-hover);font-weight:700;">□</span><span>${esc(s)}</span></li>`).join("")}</ul>
            </div>
          ` : ""}

          ${(meta.credibility_flags || []).length ? `
            <div class="flags-box">
              <strong>AI Credibility Flags:</strong>
              ${meta.credibility_flags.map((f) => `<div>• ${esc(f)}</div>`).join("")}
            </div>
          ` : ""}
        </article>
      </div>

      <h2 class="cf-section-title">Discussion Tree</h2>

      <div class="cf-card">
        <div class="cf-card-head">
          <span>${comments.length} comment${comments.length === 1 ? "" : "s"}</span>
          <button type="button" class="btn-secondary" id="btn-new-comment" style="height:28px;font-size:12px;">+ Add Comment</button>
        </div>

        <form class="composer-card" id="root-comment-form" hidden>
          ${!currentUser ? `<input type="text" id="c-guest-name" class="cf-input" placeholder="Guest handle (optional)" maxlength="32">` : ""}
          <textarea id="c-body" class="cf-textarea" rows="2" placeholder="Add a note, statutory citation, or question..." required maxlength="2000"></textarea>
          <div class="form-actions">
            <button type="button" class="btn-secondary" id="btn-cancel-comment">Cancel</button>
            <button type="submit" class="btn-primary">Post Comment</button>
          </div>
        </form>

        <div class="tree-forum" id="tree-forum"></div>
      </div>
    `;

    const tabMd = document.getElementById("tab-guide-md");
    const tabJson = document.getElementById("tab-guide-json");
    const mdView = document.getElementById("guide-md-view");
    const jsonView = document.getElementById("guide-json-view");
    tabMd.addEventListener("click", () => { tabMd.classList.add("is-active"); tabJson.classList.remove("is-active"); mdView.hidden = false; jsonView.hidden = true; });
    tabJson.addEventListener("click", () => { tabJson.classList.add("is-active"); tabMd.classList.remove("is-active"); jsonView.hidden = false; mdView.hidden = true; });

    document.getElementById("btn-upvote-guide").addEventListener("click", async (e) => {
      await upvoteGuide(guide.id);
      e.currentTarget.textContent = `▲ ${guide.upvotes || 0}`;
    });

    const btnNewComment = document.getElementById("btn-new-comment");
    const rootForm = document.getElementById("root-comment-form");
    btnNewComment.addEventListener("click", () => { rootForm.hidden = !rootForm.hidden; if (!rootForm.hidden) document.getElementById("c-body").focus(); });
    document.getElementById("btn-cancel-comment").addEventListener("click", () => { rootForm.hidden = true; rootForm.reset(); });
    rootForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const body = document.getElementById("c-body").value.trim();
      if (!body) return;
      const gEl = document.getElementById("c-guest-name");
      await insertComment({ guide_id: guide.id, parent_id: null, author_id: currentUser ? currentUser.id : null, guest_name: currentUser ? null : (gEl?.value.trim() || "Guest"), body });
      await renderGuideView(slug);
    });

    // Directory tree comments
    const byParent = {};
    comments.forEach((c) => { const k = c.parent_id || "__root__"; (byParent[k] ||= []).push(c); });
    const treeEl = document.getElementById("tree-forum");
    const roots = byParent.__root__ || [];
    if (!roots.length) { treeEl.innerHTML = `<div class="guide-empty">No comments yet. Start the discussion tree.</div>`; return; }

    const countSub = (id) => (byParent[id] || []).reduce((a, k) => a + 1 + countSub(k.id), 0);

    function buildNode(c) {
      const collapsed = collapsedIds.has(c.id);
      const kids = byParent[c.id] || [];
      const authInfo = authorLabel(c.author_id, c.guest_name);

      const node = document.createElement("div");
      node.className = "comment-node" + (collapsed ? " is-collapsed" : "");

      const header = document.createElement("div");
      header.className = "comment-header";

      const toggle = document.createElement("button");
      toggle.type = "button";
      toggle.className = "comment-toggle";
      toggle.textContent = collapsed ? "+" : "−";
      toggle.addEventListener("click", () => { collapsed ? collapsedIds.delete(c.id) : collapsedIds.add(c.id); renderGuideView(slug); });
      header.appendChild(toggle);

      const authorEl = document.createElement(authInfo.href ? "a" : "span");
      authorEl.className = "comment-author";
      authorEl.textContent = authInfo.text;
      if (authInfo.href) authorEl.href = authInfo.href;
      header.appendChild(authorEl);

      const timeEl = document.createElement("span");
      timeEl.className = "comment-time";
      timeEl.textContent = formatTime(c.created_at);
      header.appendChild(timeEl);

      if (collapsed) {
        const sub = countSub(c.id);
        const pill = document.createElement("span");
        pill.className = "collapsed-pill";
        pill.textContent = `[collapsed${sub ? ` · ${sub}` : ""}]`;
        header.appendChild(pill);
      }
      node.appendChild(header);

      const bodyEl = document.createElement("p");
      bodyEl.className = "comment-body searchable";
      bodyEl.textContent = c.body;
      node.appendChild(bodyEl);

      const actions = document.createElement("div");
      actions.className = "comment-actions";

      const upBtn = document.createElement("button");
      upBtn.type = "button";
      upBtn.className = "btn-ghost";
      upBtn.textContent = `▲ ${c.upvotes || 0}`;
      upBtn.addEventListener("click", async () => { await upvoteComment(c.id); await renderGuideView(slug); });
      actions.appendChild(upBtn);

      const replyBtn = document.createElement("button");
      replyBtn.type = "button";
      replyBtn.className = "btn-ghost";
      replyBtn.textContent = "Reply";
      replyBtn.addEventListener("click", () => { activeReplyParentId = activeReplyParentId === c.id ? null : c.id; renderGuideView(slug); });
      actions.appendChild(replyBtn);

      node.appendChild(actions);

      if (activeReplyParentId === c.id && !collapsed) {
        const form = document.createElement("form");
        form.className = "reply-composer";
        if (!currentUser) {
          const gIn = document.createElement("input");
          gIn.type = "text"; gIn.className = "cf-input"; gIn.placeholder = "Guest handle (optional)"; gIn.maxLength = 32;
          form.appendChild(gIn);
        }
        const tIn = document.createElement("textarea");
        tIn.className = "cf-textarea"; tIn.rows = 2; tIn.placeholder = "Write a nested reply..."; tIn.required = true;
        form.appendChild(tIn);
        const row = document.createElement("div");
        row.className = "form-actions";
        const cancel = document.createElement("button");
        cancel.type = "button"; cancel.className = "btn-secondary"; cancel.textContent = "Cancel";
        cancel.addEventListener("click", () => { activeReplyParentId = null; renderGuideView(slug); });
        const post = document.createElement("button");
        post.type = "submit"; post.className = "btn-primary"; post.textContent = "Post Reply";
        row.appendChild(cancel); row.appendChild(post);
        form.appendChild(row);
        form.addEventListener("submit", async (e) => {
          e.preventDefault();
          const txt = tIn.value.trim(); if (!txt) return;
          const gInput = form.querySelector("input");
          await insertComment({ guide_id: guide.id, parent_id: c.id, author_id: currentUser ? currentUser.id : null, guest_name: currentUser ? null : (gInput?.value.trim() || "Guest"), body: txt });
          activeReplyParentId = null;
          await renderGuideView(slug);
        });
        node.appendChild(form);
      }

      if (kids.length) {
        const wrap = document.createElement("div");
        wrap.className = "comment-children";
        kids.forEach((k) => wrap.appendChild(buildNode(k)));
        node.appendChild(wrap);
      }
      return node;
    }

    roots.forEach((r) => {
      const wrap = document.createElement("article");
      wrap.className = "thread-root";
      wrap.appendChild(buildNode(r));
      treeEl.appendChild(wrap);
    });
  }

  // ---- VIEW 3: PUBLISH ----
  function renderPublishView() {
    previewDraft = null;
    viewRoot.innerHTML = `
      <div class="view-toolbar">
        <div class="segmented-tabs">
          <button type="button" class="seg-tab is-active">Verify &amp; Compress</button>
        </div>
        <div class="toolbar-actions">
          <a href="#/" class="btn-secondary">← Back to Feed</a>
        </div>
      </div>

      <div class="cf-card">
        <div class="cf-card-head">
          <span>New Knowledge Guide</span>
          <span class="status-pill ${HAS_WORKER ? "is-verified" : "is-review"}">${HAS_WORKER ? "Gemini Worker Live" : "Local Preview"}</span>
        </div>

        <div class="publish-body">
          <div id="pub-status" class="status-banner" hidden></div>
          <form id="publish-form" style="display:flex;flex-direction:column;gap:12px;">
            <input type="text" id="pub-title" class="cf-input" style="font-weight:600;" placeholder="Guide title (e.g. Pvt Ltd incorporation checklist in Gujarat)" required maxlength="160">
            <div class="form-grid-2">
              <input type="text" id="pub-guest" class="cf-input" placeholder="${currentUser ? `Publishing as @${esc(currentProfile?.username || "you")}` : "Guest name (e.g. Anonymous CS, Ahmedabad)"}" ${currentUser ? "disabled" : ""} maxlength="48">
              <button type="button" class="btn-secondary" id="btn-claim-credit">${currentUser ? "Signed in ✓ (Credit linked)" : "Sign in to claim contributor credit"}</button>
            </div>
            <textarea id="pub-raw" class="cf-textarea" rows="9" placeholder="Paste raw notes, statutory guide, checklist, or article draft (min 30 chars)..." required maxlength="25000"></textarea>
            <div class="form-actions">
              <button type="submit" class="btn-primary" id="btn-verify-ai">Verify &amp; Compress with AI</button>
            </div>
          </form>

          <div id="preview-container" hidden>
            <div class="preview-split">
              <div class="preview-pane">
                <div class="preview-label">Compressed Markdown Preview</div>
                <div id="prev-md" class="md-body"></div>
              </div>
              <div class="preview-pane">
                <div class="preview-label">Structured JSON &amp; AI Flags</div>
                <pre id="prev-json" class="json-viewer"></pre>
              </div>
            </div>
            <div class="form-actions" style="margin-top:12px;">
              <button type="button" class="btn-secondary" id="btn-edit-draft">Edit Draft</button>
              <button type="button" class="btn-primary" id="btn-confirm-publish">Confirm &amp; Publish</button>
            </div>
          </div>
        </div>
      </div>
    `;

    const status = document.getElementById("pub-status");
    const btnClaim = document.getElementById("btn-claim-credit");
    if (!currentUser) btnClaim.addEventListener("click", () => openAuthModal());

    document.getElementById("publish-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const title = document.getElementById("pub-title").value.trim();
      const raw = document.getElementById("pub-raw").value.trim();
      if (raw.length < 30) { status.hidden = false; status.textContent = "Please write at least 30 characters."; return; }
      const btn = document.getElementById("btn-verify-ai");
      btn.disabled = true; btn.textContent = "Verifying..."; status.hidden = true;
      try {
        const result = await runVerifyAndCompress(title, raw);
        previewDraft = { result, guest_name: currentUser ? null : (document.getElementById("pub-guest").value.trim() || "Guest") };
        document.getElementById("prev-md").innerHTML = renderMarkdown(result.body_md);
        document.getElementById("prev-json").textContent = JSON.stringify(result, null, 2);
        document.getElementById("preview-container").hidden = false;
      } catch (err) {
        status.hidden = false; status.textContent = err.message || "Verification failed.";
      } finally {
        btn.disabled = false; btn.textContent = "Verify & Compress with AI";
      }
    });

    document.getElementById("btn-edit-draft").addEventListener("click", () => { document.getElementById("preview-container").hidden = true; });
    document.getElementById("btn-confirm-publish").addEventListener("click", async () => {
      if (!previewDraft) return;
      const r = previewDraft.result;
      const btn = document.getElementById("btn-confirm-publish");
      btn.disabled = true; btn.textContent = "Publishing...";
      try {
        const created = await publishGuide({
          slug: slugify(r.title || "guide"),
          title: r.title,
          author_id: currentUser ? currentUser.id : null,
          guest_name: previewDraft.guest_name,
          category_tags: r.category_tags || [],
          body_md: r.body_md,
          structured_meta: {
            summary_tldr: r.summary_tldr || "",
            entity_tags: r.entity_tags || [],
            state_tags: r.state_tags || [],
            law_references: r.law_references || [],
            checklist_steps: r.checklist_steps || [],
            credibility_flags: r.credibility_flags || [],
            information_density_score: r.information_density_score || 0
          },
          ai_score: r.information_density_score || 0,
          status: r.recommended_status === "verified" ? "verified" : "needs_review"
        });
        location.hash = `#/guide/${encodeURIComponent(created.slug)}`;
      } catch (err) {
        status.hidden = false; status.textContent = err.message || "Publish failed.";
        btn.disabled = false; btn.textContent = "Confirm & Publish";
      }
    });
  }

  // ---- VIEW 4: PROFILE ----
  async function renderProfileView(username) {
    let profile = Object.values(profilesById).find((p) => p.username === username) || null;
    if (!profile && HAS_SUPABASE) {
      const { data } = await sb.from("profiles").select("*").eq("username", username).single();
      profile = data || null;
    }
    if (!profile) {
      viewRoot.innerHTML = `<div class="cf-card"><div class="guide-empty">Contributor @${esc(username)} not found. <a href="#/" style="color:var(--accent-hover);font-weight:600;">← Back to feed</a></div></div>`;
      return;
    }

    const userGuides = guides.filter((g) => g.author_id === profile.id);
    const verifiedCount = userGuides.filter((g) => g.status === "verified").length;
    let totalUpvotes = userGuides.reduce((a, g) => a + (g.upvotes || 0), 0);
    let tier = verifiedCount >= 5 ? "Domain Mentor" : verifiedCount >= 1 ? "Verified Contributor" : "Contributor";
    if (HAS_SUPABASE) {
      const { data: stats } = await sb.from("contributor_stats").select("*").eq("profile_id", profile.id).single();
      if (stats) { totalUpvotes = stats.total_upvotes ?? totalUpvotes; tier = stats.tier || tier; }
    }
    const isOwner = Boolean(currentUser && currentUser.id === profile.id);

    viewRoot.innerHTML = `
      <div class="cf-card">
        <div class="cf-card-head">
          <span>Contributor Profile</span>
          <span class="status-pill is-verified">${esc(tier)}</span>
        </div>
        <div class="profile-body">
          <div class="profile-top">
            <div>
              <h1 class="profile-name">${esc(profile.full_name || profile.username)}</h1>
              <div class="profile-handle">@${esc(profile.username)}${profile.profession ? ` · ${esc(profile.profession)}${profile.experience_years ? `, ${profile.experience_years} yrs` : ""}` : ""}</div>
            </div>
            <div class="toolbar-actions">
              ${isOwner ? `<button type="button" class="btn-secondary" id="btn-edit-profile">Edit Profile</button>` : ""}
              ${isOwner ? `<button type="button" class="btn-secondary" id="btn-sign-out">Sign out</button>` : ""}
            </div>
          </div>
          ${profile.bio ? `<p class="profile-bio">${esc(profile.bio)}</p>` : ""}
          <div class="profile-stats">
            <div><strong>${userGuides.length}</strong>guides</div>
            <div><strong>${verifiedCount}</strong>verified</div>
            <div><strong>${totalUpvotes}</strong>upvotes</div>
          </div>

          ${isOwner ? `
            <form id="profile-edit-form" style="margin-top:16px;display:flex;flex-direction:column;gap:10px;" hidden>
              <div class="form-grid-2">
                <input type="text" id="pe-name" class="cf-input" value="${esc(profile.full_name || "")}" placeholder="Full name">
                <input type="text" id="pe-prof" class="cf-input" value="${esc(profile.profession || "")}" placeholder="Profession (CA, Founder, Lawyer)">
              </div>
              <input type="number" id="pe-yrs" class="cf-input" value="${esc(profile.experience_years ?? "")}" placeholder="Years of experience" min="0" max="80">
              <textarea id="pe-bio" class="cf-textarea" rows="3" placeholder="Bio & domain expertise">${esc(profile.bio || "")}</textarea>
              <div class="form-actions">
                <button type="button" class="btn-secondary" id="btn-pe-cancel">Cancel</button>
                <button type="submit" class="btn-primary">Save Profile</button>
              </div>
            </form>
          ` : ""}
        </div>
      </div>

      <h2 class="cf-section-title">Published Contributions</h2>
      <div class="cf-card">
        ${userGuides.length === 0 ? `<div class="guide-empty">No published guides yet.</div>` : userGuides.map((g) => `
          <a class="guide-row" href="#/guide/${encodeURIComponent(g.slug)}">
            <div class="guide-row-main"><div class="guide-row-title">${esc(g.title)}</div></div>
            <div><span class="status-pill ${g.status === "verified" ? "is-verified" : "is-review"}">${g.status === "verified" ? "Verified" : "Review"}</span></div>
            <div class="guide-row-col col-hide-sm font-mono">${g.ai_score || 0}/100</div>
            <div class="guide-row-col col-hide-sm">${formatTime(g.created_at)}</div>
          </a>
        `).join("")}
      </div>
    `;

    if (isOwner) {
      document.getElementById("btn-sign-out").addEventListener("click", async () => { if (HAS_SUPABASE) await sb.auth.signOut(); location.hash = "#/"; });
      const editForm = document.getElementById("profile-edit-form");
      document.getElementById("btn-edit-profile").addEventListener("click", () => { editForm.hidden = !editForm.hidden; });
      document.getElementById("btn-pe-cancel").addEventListener("click", () => { editForm.hidden = true; });
      editForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const updates = {
          full_name: document.getElementById("pe-name").value.trim(),
          profession: document.getElementById("pe-prof").value.trim(),
          experience_years: parseInt(document.getElementById("pe-yrs").value, 10) || 0,
          bio: document.getElementById("pe-bio").value.trim(),
          updated_at: new Date().toISOString()
        };
        if (HAS_SUPABASE) {
          const { data } = await sb.from("profiles").update(updates).eq("id", profile.id).select("*").single();
          if (data) { currentProfile = data; profilesById[data.id] = data; }
        }
        await renderProfileView(username);
      });
    }
  }

  // ---- Universal Search (Ctrl+K / Ctrl+/) ----
  function clearHighlights() {
    document.querySelectorAll("mark.search-hl").forEach((m) => m.replaceWith(document.createTextNode(m.textContent)));
    viewRoot.normalize();
    searchMatches = [];
    searchIndex = -1;
  }

  function runSearch(query) {
    clearHighlights();
    const q = query.trim();
    if (!q) { searchCounter.textContent = "0 matches"; return; }
    const lower = q.toLowerCase();
    viewRoot.querySelectorAll(".searchable, .comment-author").forEach((el) => {
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      const nodes = [];
      let n;
      while ((n = walker.nextNode())) nodes.push(n);
      for (const textNode of nodes) {
        const val = textNode.nodeValue;
        let idx = val.toLowerCase().indexOf(lower);
        if (idx === -1) continue;
        const frag = document.createDocumentFragment();
        let last = 0;
        while (idx !== -1) {
          frag.appendChild(document.createTextNode(val.slice(last, idx)));
          const mark = document.createElement("mark");
          mark.className = "search-hl";
          mark.textContent = val.slice(idx, idx + q.length);
          frag.appendChild(mark);
          searchMatches.push(mark);
          last = idx + q.length;
          idx = val.toLowerCase().indexOf(lower, last);
        }
        frag.appendChild(document.createTextNode(val.slice(last)));
        textNode.replaceWith(frag);
      }
    });
    if (!searchMatches.length) { searchCounter.textContent = "0 matches"; return; }
    searchIndex = 0;
    activateMatch(0);
  }

  function activateMatch(i) {
    searchMatches.forEach((m) => m.classList.remove("is-active"));
    const t = searchMatches[i];
    if (!t) return;
    t.classList.add("is-active");
    t.scrollIntoView({ behavior: "smooth", block: "center" });
    searchCounter.textContent = `${i + 1} / ${searchMatches.length}`;
  }

  const openSearch = () => { searchBar.hidden = false; searchInput.focus(); searchInput.select(); };
  const closeSearch = () => { searchBar.hidden = true; clearHighlights(); searchCounter.textContent = "0 matches"; };

  btnQuickSearch?.addEventListener("click", openSearch);
  searchClose.addEventListener("click", closeSearch);
  searchInput.addEventListener("input", () => runSearch(searchInput.value));
  searchNext.addEventListener("click", () => { if (searchMatches.length) { searchIndex = (searchIndex + 1) % searchMatches.length; activateMatch(searchIndex); } });
  searchPrev.addEventListener("click", () => { if (searchMatches.length) { searchIndex = (searchIndex - 1 + searchMatches.length) % searchMatches.length; activateMatch(searchIndex); } });

  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && (e.key === "k" || e.key === "K" || e.key === "/")) { e.preventDefault(); openSearch(); }
    else if (e.key === "Escape" && !searchBar.hidden) closeSearch();
    else if (e.key === "Enter" && document.activeElement === searchInput && searchMatches.length) {
      e.preventDefault();
      searchIndex = e.shiftKey ? (searchIndex - 1 + searchMatches.length) % searchMatches.length : (searchIndex + 1) % searchMatches.length;
      activateMatch(searchIndex);
    }
  });

  window.addEventListener("hashchange", route);
  initAuth().then(route);
})();
