/* ==========================================================================
   BRIHATBHAARAT — BASIC CLIENT-SIDE FORUM & CONTROLS (No backend deps)
   Storage: localStorage only (no Razorpay / Cloudflare / Supabase)
   ========================================================================== */

(() => {
  const STORAGE_KEY_THREADS = "bb_threads_v1";
  const STORAGE_KEY_THEME = "bb_theme_v1";
  const STORAGE_KEY_GRID = "bb_grid_v1";

  const SEED_THREADS = [
    {
      id: "t-1",
      title: "Entity Genesis: Sole Proprietorship vs LLP vs Pvt Ltd for early founders",
      body: "Starting thread to collect practical trade-offs, compliance cost, and upgrade paths across Indian legal entities.",
      author: "founder",
      tag: "ENTITY",
      createdAt: "2026-12-27T14:00:00+05:30",
      votes: 3,
      upvoted: false,
      collapsed: false,
      replies: [
        {
          id: "c-101",
          body: "Sole proprietorship works for validation and zero MCA overhead. Upgrade to Pvt Ltd once external capital or ESOPs are needed.",
          author: "mentor",
          createdAt: "2026-12-27T14:02:00+05:30",
          votes: 2,
          upvoted: false,
          collapsed: false,
          replies: [
            {
              id: "c-102",
              body: "Good point — we should document the exact trigger checklist for upgrading from proprietorship to Pvt Ltd.",
              author: "founder",
              createdAt: "2026-12-27T14:04:00+05:30",
              votes: 1,
              upvoted: false,
              collapsed: false,
              replies: []
            }
          ]
        }
      ]
    },
    {
      id: "t-2",
      title: "Welcome to BrihatBhaarat Open Knowledge Tree",
      body: "Click [-] to collapse any branch, reply directly inside a thread, or press Ctrl+/ to search across all discussions.",
      author: "admin",
      tag: "META",
      createdAt: "2026-12-27T13:55:00+05:30",
      votes: 1,
      upvoted: false,
      collapsed: false,
      replies: []
    }
  ];

  // ---- State ----
  let threads = loadThreads();
  let activeReplyId = null;
  let searchMatches = [];
  let searchIndex = -1;

  // ---- Elements ----
  const btnSearch = document.getElementById("btn-open-search");
  const btnGrid = document.getElementById("btn-toggle-grid");
  const btnTheme = document.getElementById("btn-toggle-theme");
  const searchBar = document.getElementById("universal-search-bar");
  const searchInput = document.getElementById("universal-search-input");
  const searchCounter = document.getElementById("search-match-counter");
  const searchPrev = document.getElementById("search-btn-prev");
  const searchNext = document.getElementById("search-btn-next");
  const searchClose = document.getElementById("search-btn-close");

  const btnNewThread = document.getElementById("btn-new-thread");
  const rootComposer = document.getElementById("root-composer");
  const btnCancelRoot = document.getElementById("btn-cancel-root");
  const treeForum = document.getElementById("tree-forum");
  const forumStats = document.getElementById("forum-stats");

  // ---- Storage helpers ----
  function loadThreads() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_THREADS);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (_) {}
    return structuredClone(SEED_THREADS);
  }

  function saveThreads() {
    try {
      localStorage.setItem(STORAGE_KEY_THREADS, JSON.stringify(threads));
    } catch (_) {}
  }

  // ---- Theme & Grid ----
  function applyTheme(theme) {
    document.body.classList.toggle("theme-dark", theme === "dark");
    document.body.classList.toggle("theme-light", theme !== "dark");
    localStorage.setItem(STORAGE_KEY_THEME, theme);
  }

  function applyGrid(enabled) {
    document.body.classList.toggle("no-grid", !enabled);
    localStorage.setItem(STORAGE_KEY_GRID, enabled ? "on" : "off");
  }

  applyTheme(localStorage.getItem(STORAGE_KEY_THEME) || "light");
  applyGrid((localStorage.getItem(STORAGE_KEY_GRID) || "on") === "on");

  btnTheme.addEventListener("click", () => {
    const next = document.body.classList.contains("theme-dark") ? "light" : "dark";
    applyTheme(next);
  });

  btnGrid.addEventListener("click", () => {
    const next = document.body.classList.contains("no-grid");
    applyGrid(next);
  });

  // ---- Tree helpers ----
  function countNodes(list) {
    let total = 0;
    for (const node of list) {
      total += 1 + countNodes(node.replies || []);
    }
    return total;
  }

  function findNode(list, id) {
    for (let i = 0; i < list.length; i++) {
      if (list[i].id === id) return { list, index: i, node: list[i] };
      const found = findNode(list[i].replies || [], id);
      if (found) return found;
    }
    return null;
  }

  function formatTime(iso) {
    try {
      const d = new Date(iso);
      return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short" }) +
        " · " +
        d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false });
    } catch (_) {
      return "";
    }
  }

  function uid() {
    return "n-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 6);
  }

  // ---- Render ----
  function renderForum() {
    const totalAll = countNodes(threads);
    const totalReplies = Math.max(0, totalAll - threads.length);
    forumStats.textContent = `${threads.length} thread${threads.length === 1 ? "" : "s"} · ${totalReplies} repl${totalReplies === 1 ? "y" : "ies"}`;

    treeForum.innerHTML = "";
    if (threads.length === 0) {
      const empty = document.createElement("div");
      empty.className = "tree-empty font-mono";
      empty.textContent = "No threads yet. Click [+ New Thread] to start the tree.";
      treeForum.appendChild(empty);
      return;
    }

    for (const thread of threads) {
      const wrapper = document.createElement("article");
      wrapper.className = "thread-root";
      wrapper.appendChild(renderNode(thread, true));
      treeForum.appendChild(wrapper);
    }

    if (!searchBar.hidden && searchInput.value.trim()) {
      runSearch(searchInput.value.trim(), false);
    }
  }

  function renderNode(node, isRoot) {
    const el = document.createElement("div");
    el.className = "comment-node" + (node.collapsed ? " is-collapsed" : "");
    el.dataset.id = node.id;

    // Header
    const header = document.createElement("div");
    header.className = "comment-header";

    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "comment-toggle";
    toggle.title = node.collapsed ? "Expand branch" : "Collapse branch";
    toggle.textContent = node.collapsed ? "+" : "−";
    toggle.addEventListener("click", () => {
      node.collapsed = !node.collapsed;
      saveThreads();
      renderForum();
    });
    header.appendChild(toggle);

    if (isRoot && node.tag) {
      const tag = document.createElement("span");
      tag.className = "comment-tag font-mono";
      tag.textContent = node.tag;
      header.appendChild(tag);
    }

    const author = document.createElement("span");
    author.className = "comment-author font-mono";
    author.textContent = node.author || "anon";
    header.appendChild(author);

    const time = document.createElement("span");
    time.className = "comment-time font-mono";
    time.textContent = formatTime(node.createdAt);
    header.appendChild(time);

    if (node.collapsed) {
      const hiddenCount = countNodes(node.replies || []);
      const pill = document.createElement("span");
      pill.className = "collapsed-pill font-mono";
      pill.textContent = `[collapsed${hiddenCount ? ` · ${hiddenCount} repl${hiddenCount === 1 ? "y" : "ies"}` : ""}]`;
      header.appendChild(pill);
    }

    el.appendChild(header);

    // Title (root only)
    if (isRoot && node.title) {
      const title = document.createElement("h2");
      title.className = "comment-title searchable";
      title.textContent = node.title;
      el.appendChild(title);
    }

    // Body
    const body = document.createElement("p");
    body.className = "comment-body searchable";
    body.textContent = node.body;
    el.appendChild(body);

    // Actions
    const actions = document.createElement("div");
    actions.className = "comment-actions";

    const upBtn = document.createElement("button");
    upBtn.type = "button";
    upBtn.className = "meta-btn" + (node.upvoted ? " is-upvoted" : "");
    upBtn.textContent = `▲ ${node.votes || 0}`;
    upBtn.addEventListener("click", () => {
      node.upvoted = !node.upvoted;
      node.votes = Math.max(0, (node.votes || 0) + (node.upvoted ? 1 : -1));
      saveThreads();
      renderForum();
    });
    actions.appendChild(upBtn);

    const replyBtn = document.createElement("button");
    replyBtn.type = "button";
    replyBtn.className = "meta-btn";
    replyBtn.textContent = "Reply";
    replyBtn.addEventListener("click", () => {
      activeReplyId = activeReplyId === node.id ? null : node.id;
      renderForum();
      const input = el.querySelector(".reply-composer textarea");
      if (input) input.focus();
    });
    actions.appendChild(replyBtn);

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "meta-btn is-delete";
    delBtn.textContent = "Delete";
    delBtn.addEventListener("click", () => {
      const found = findNode(threads, node.id);
      if (found) {
        found.list.splice(found.index, 1);
        saveThreads();
        renderForum();
      }
    });
    actions.appendChild(delBtn);

    el.appendChild(actions);

    // Inline Reply Composer
    if (activeReplyId === node.id && !node.collapsed) {
      const form = document.createElement("form");
      form.className = "reply-composer";

      const authorIn = document.createElement("input");
      authorIn.type = "text";
      authorIn.className = "composer-input font-mono";
      authorIn.placeholder = "handle (optional)";
      authorIn.maxLength = 32;

      const textIn = document.createElement("textarea");
      textIn.className = "composer-textarea";
      textIn.rows = 2;
      textIn.placeholder = "Write a nested reply...";
      textIn.required = true;
      textIn.maxLength = 2000;

      const row = document.createElement("div");
      row.className = "composer-actions";

      const cancel = document.createElement("button");
      cancel.type = "button";
      cancel.className = "btn-outline font-mono";
      cancel.textContent = "Cancel";
      cancel.addEventListener("click", () => {
        activeReplyId = null;
        renderForum();
      });

      const submit = document.createElement("button");
      submit.type = "submit";
      submit.className = "btn-accent font-mono";
      submit.textContent = "Post Reply";

      row.appendChild(cancel);
      row.appendChild(submit);
      form.appendChild(authorIn);
      form.appendChild(textIn);
      form.appendChild(row);

      form.addEventListener("submit", (e) => {
        e.preventDefault();
        const text = textIn.value.trim();
        if (!text) return;
        if (!Array.isArray(node.replies)) node.replies = [];
        node.replies.push({
          id: uid(),
          body: text,
          author: authorIn.value.trim() || "anon",
          createdAt: new Date().toISOString(),
          votes: 0,
          upvoted: false,
          collapsed: false,
          replies: []
        });
        activeReplyId = null;
        saveThreads();
        renderForum();
      });

      el.appendChild(form);
    }

    // Children
    if (node.replies && node.replies.length > 0) {
      const childrenWrap = document.createElement("div");
      childrenWrap.className = "comment-children";
      for (const child of node.replies) {
        childrenWrap.appendChild(renderNode(child, false));
      }
      el.appendChild(childrenWrap);
    }

    return el;
  }

  // ---- Root Thread Composer ----
  btnNewThread.addEventListener("click", () => {
    rootComposer.hidden = !rootComposer.hidden;
    if (!rootComposer.hidden) {
      document.getElementById("root-title").focus();
    }
  });

  btnCancelRoot.addEventListener("click", () => {
    rootComposer.hidden = true;
    rootComposer.reset();
  });

  rootComposer.addEventListener("submit", (e) => {
    e.preventDefault();
    const title = document.getElementById("root-title").value.trim();
    const body = document.getElementById("root-body").value.trim();
    const author = document.getElementById("root-author").value.trim() || "anon";
    const tag = document.getElementById("root-tag").value.trim().toUpperCase();
    if (!title || !body) return;

    threads.unshift({
      id: uid(),
      title,
      body,
      author,
      tag,
      createdAt: new Date().toISOString(),
      votes: 0,
      upvoted: false,
      collapsed: false,
      replies: []
    });

    rootComposer.reset();
    rootComposer.hidden = true;
    saveThreads();
    renderForum();
  });

  // ---- Universal Search ----
  function clearHighlights() {
    document.querySelectorAll("mark.search-hl").forEach((m) => {
      m.replaceWith(document.createTextNode(m.textContent));
    });
    treeForum.normalize();
    searchMatches = [];
    searchIndex = -1;
  }

  function runSearch(query, focusFirst = true) {
    clearHighlights();
    const q = query.trim();
    if (!q) {
      searchCounter.textContent = "0 matches";
      return;
    }

    const lower = q.toLowerCase();
    const targets = treeForum.querySelectorAll(".searchable, .comment-tag, .comment-author");
    targets.forEach((el) => {
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      const nodes = [];
      let n;
      while ((n = walker.nextNode())) nodes.push(n);

      for (const textNode of nodes) {
        const val = textNode.nodeValue;
        const idx = val.toLowerCase().indexOf(lower);
        if (idx === -1) continue;

        const frag = document.createDocumentFragment();
        let last = 0;
        let pos = idx;
        while (pos !== -1) {
          frag.appendChild(document.createTextNode(val.slice(last, pos)));
          const mark = document.createElement("mark");
          mark.className = "search-hl";
          mark.textContent = val.slice(pos, pos + q.length);
          frag.appendChild(mark);
          searchMatches.push(mark);
          last = pos + q.length;
          pos = val.toLowerCase().indexOf(lower, last);
        }
        frag.appendChild(document.createTextNode(val.slice(last)));
        textNode.replaceWith(frag);
      }
    });

    if (searchMatches.length === 0) {
      searchCounter.textContent = "0 matches";
      return;
    }

    if (focusFirst) {
      searchIndex = 0;
      activateMatch(searchIndex);
    } else {
      searchCounter.textContent = `${searchMatches.length} matches`;
    }
  }

  function activateMatch(i) {
    searchMatches.forEach((m) => m.classList.remove("is-active"));
    const target = searchMatches[i];
    if (!target) return;
    target.classList.add("is-active");
    target.scrollIntoView({ behavior: "smooth", block: "center" });
    searchCounter.textContent = `${i + 1} / ${searchMatches.length}`;
  }

  function openSearch() {
    searchBar.hidden = false;
    searchInput.focus();
    searchInput.select();
  }

  function closeSearch() {
    searchBar.hidden = true;
    clearHighlights();
    searchCounter.textContent = "0 matches";
  }

  btnSearch.addEventListener("click", () => {
    if (searchBar.hidden) openSearch();
    else closeSearch();
  });

  searchClose.addEventListener("click", closeSearch);
  searchInput.addEventListener("input", () => runSearch(searchInput.value, true));
  searchNext.addEventListener("click", () => {
    if (!searchMatches.length) return;
    searchIndex = (searchIndex + 1) % searchMatches.length;
    activateMatch(searchIndex);
  });
  searchPrev.addEventListener("click", () => {
    if (!searchMatches.length) return;
    searchIndex = (searchIndex - 1 + searchMatches.length) % searchMatches.length;
    activateMatch(searchIndex);
  });

  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "/") {
      e.preventDefault();
      openSearch();
    } else if (e.key === "Escape" && !searchBar.hidden) {
      closeSearch();
    } else if (e.key === "Enter" && document.activeElement === searchInput && searchMatches.length) {
      e.preventDefault();
      searchIndex = e.shiftKey
        ? (searchIndex - 1 + searchMatches.length) % searchMatches.length
        : (searchIndex + 1) % searchMatches.length;
      activateMatch(searchIndex);
    }
  });

  // Initial render
  renderForum();
})();
