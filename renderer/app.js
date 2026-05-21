(() => {
  "use strict";

  /* ── Site Registry ── */
  const SITES = [
    { id: "mimo",    name: "MiMo AI Studio", url: "https://aistudio.xiaomimimo.com/", abbr: "Mi",  color: "#FF6900" },
    { id: "kimi",    name: "Kimi",           url: "https://www.kimi.com/",             abbr: "Ki",  color: "#6C5CE7" },
    { id: "claude",  name: "Claude",          url: "https://claude.ai/",                abbr: "Cl",  color: "#D4A574" },
    { id: "gemini",  name: "Gemini",          url: "https://gemini.google.com/app",     abbr: "Ge",  color: "#4285F4" },
    { id: "minimax", name: "MiniMax Agent",   url: "https://agent.minimax.io/",         abbr: "Mx",  color: "#00C9A7" },
  ];

  /* ── Logo helpers ── */
  // Drop a file named {id}.png / {id}.svg / {id}.webp / {id}.jpg into renderer/logos/
  // and it will automatically be used as the button icon.
  const LOGO_EXTS = ["svg", "png", "webp", "jpg"];
  const logoCache = {}; // id → resolved src or null

  function resolveLogoSrc(id) {
    if (id in logoCache) return logoCache[id];
    // Synchronously probe by creating a test image per extension.
    // We return a promise but also expose the result via logoCache once settled.
    logoCache[id] = null; // placeholder while resolving
    const base = `logos/${id}`;
    let resolved = false;
    LOGO_EXTS.forEach(function (ext) {
      if (resolved) return;
      const img = new Image();
      img.onload = function () {
        if (resolved) return;
        resolved = true;
        logoCache[id] = img.src;
        // Refresh all rendered pane headers so the logo appears
        document.querySelectorAll(`.pane-site-btn[data-site="${id}"]`).forEach(function (btn) {
          applyLogoToBtn(btn, id);
        });
      };
      img.src = base + "." + ext;
    });
    return null;
  }

  function applyLogoToBtn(btn, id) {
    const src = logoCache[id];
    if (src) {
      btn.innerHTML = `<img src="${src}" alt="${id}" class="site-logo-img" />`;
    } else {
      const site = SITES.find(function (s) { return s.id === id; });
      btn.textContent = site ? site.abbr : id;
    }
  }

  const LAYOUTS = ["single", "horizontal", "vertical", "quad"];
  let currentLayoutIndex = 0;
  let paneAssignments = [null, null, null, null];

  const mainContent = document.getElementById("main-content");

  function getLayoutIcon(layout) {
    const icons = {
      single:     '<svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="3" width="14" height="14" rx="2"/></svg>',
      horizontal: '<svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="2" y="3" width="7" height="14" rx="1.5"/><rect x="11" y="3" width="7" height="14" rx="1.5"/></svg>',
      vertical:   '<svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="2" width="14" height="7" rx="1.5"/><rect x="3" y="11" width="14" height="7" rx="1.5"/></svg>',
      quad:       '<svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="2" y="2" width="7" height="7" rx="1.5"/><rect x="11" y="2" width="7" height="7" rx="1.5"/><rect x="2" y="11" width="7" height="7" rx="1.5"/><rect x="11" y="11" width="7" height="7" rx="1.5"/></svg>',
    };
    return icons[layout] || icons.single;
  }

  function cycleLayout() {
    currentLayoutIndex = (currentLayoutIndex + 1) % LAYOUTS.length;
    var btn = document.getElementById("layout-toggle");
    if (btn) btn.innerHTML = getLayoutIcon(LAYOUTS[currentLayoutIndex]);
    renderPaneGrid();
  }

  function paneCountForLayout(layout) {
    if (layout === "single") return 1;
    if (layout === "quad") return 4;
    return 2;
  }

  /* ── Pane Grid ── */
  function renderPaneGrid() {
    var layout = LAYOUTS[currentLayoutIndex];
    var maxPanes = paneCountForLayout(layout);
    for (var i = maxPanes; i < 4; i++) paneAssignments[i] = null;
    mainContent.innerHTML = "";
    var grid = document.createElement("div");
    grid.className = "pane-grid";
    grid.dataset.layout = layout;
    for (var j = 0; j < maxPanes; j++) grid.appendChild(createPane(j));
    mainContent.appendChild(grid);
  }

  function renderPaneContent(pane, paneIndex) {
    var assignedSiteId = paneAssignments[paneIndex];
    var header = pane.querySelector('.pane-header');
    
    // Update active state in header
    pane.querySelectorAll('.pane-site-btn').forEach(function(btn) {
      if (btn.dataset.site === assignedSiteId) {
        btn.classList.add("selected");
        const site = SITES.find(s => s.id === btn.dataset.site);
        if (site) btn.style.setProperty("--site-color", site.color);
      } else {
        btn.classList.remove("selected");
        btn.style.removeProperty("--site-color");
      }
    });

    if (assignedSiteId) {
      var site = SITES.find(function (s) { return s.id === assignedSiteId; });
      if (site) {
        var webviewArea = document.createElement("div");
        webviewArea.className = "pane-webview-area";

        var loading = document.createElement("div");
        loading.className = "pane-loading visible";
        loading.innerHTML = '<div class="spinner"></div>';
        webviewArea.appendChild(loading);

        var wv = document.createElement("webview");
        wv.src = site.url;
        wv.setAttribute("partition", "persist:" + site.id);
        wv.setAttribute("allowpopups", "on");
        wv.setAttribute("autosize", "on");
        wv.setAttribute("disablewebsecurity", "on");

        wv.addEventListener("did-finish-load", function () {
          loading.classList.remove("visible");
          try { header.querySelector('.pane-label').textContent = wv.getTitle().substring(0, 30); } catch (e) {}
        });

        wv.addEventListener("did-fail-load", function (e) {
          if (e.errorCode !== -3) {
            loading.innerHTML =
              '<div class="pane-placeholder" style="height:100%">' +
              '<div class="pane-placeholder-text">Failed to load ' + site.name + "</div>" +
              '<div class="pane-placeholder-hint">Error: ' + e.errorDescription + "</div></div>";
          }
        });

        wv.addEventListener("page-title-updated", function (e) {
          try { header.querySelector('.pane-label').textContent = e.title.substring(0, 30); } catch (err) {}
        });

        webviewArea.appendChild(wv);
        pane.appendChild(webviewArea);
      }
    } else {
      var placeholder = document.createElement("div");
      placeholder.className = "pane-placeholder";
      placeholder.innerHTML =
        '<div class="pane-placeholder-icon">' +
        '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">' +
        '<circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/></svg></div>' +
        '<div class="pane-placeholder-text">No site loaded</div>' +
        '<div class="pane-placeholder-hint">Click a site icon to load it here</div>';
      pane.appendChild(placeholder);
      header.querySelector('.pane-label').textContent = "Pane " + (paneIndex + 1);
    }
  }

  function createPane(paneIndex) {
    var pane = document.createElement("div");
    pane.className = "pane";

    /* Header */
    var header = document.createElement("div");
    header.className = "pane-header";

    SITES.forEach(function (site) {
      var btn = document.createElement("button");
      btn.className = "pane-site-btn";
      btn.dataset.site = site.id;
      if (paneAssignments[paneIndex] === site.id) {
        btn.classList.add("selected");
        btn.style.setProperty("--site-color", site.color);
      }
      btn.title = site.name;
      // Start resolving logo (async); fill abbr as fallback immediately
      resolveLogoSrc(site.id);
      applyLogoToBtn(btn, site.id);
      btn.addEventListener("click", function () {
        paneAssignments[paneIndex] = site.id;
        // Update only this pane's content without re-rendering the whole grid
        const existingPane = document.querySelectorAll('.pane')[paneIndex];
        if (existingPane) {
          // Remove existing content area (webview or placeholder)
          const oldContent = existingPane.querySelector('.pane-webview-area, .pane-placeholder');
          if (oldContent) oldContent.remove();
          renderPaneContent(existingPane, paneIndex);
        }
      });
      header.appendChild(btn);
    });

    var clearBtn = document.createElement("button");
    clearBtn.className = "pane-site-btn";
    clearBtn.textContent = "\u00D7";
    clearBtn.title = "Clear pane";
    clearBtn.style.marginLeft = "4px";
    clearBtn.addEventListener("click", function () {
      paneAssignments[paneIndex] = null;
      const existingPane = document.querySelectorAll('.pane')[paneIndex];
      if (existingPane) {
        const oldContent = existingPane.querySelector('.pane-webview-area, .pane-placeholder');
        if (oldContent) oldContent.remove();
        renderPaneContent(existingPane, paneIndex);
      }
    });
    header.appendChild(clearBtn);

    var label = document.createElement("span");
    label.className = "pane-label";
    label.textContent = "Pane " + (paneIndex + 1);
    header.appendChild(label);
    pane.appendChild(header);

    // Content rendering delegated to helper
    renderPaneContent(pane, paneIndex);

    return pane;
  }

  /* ── Titlebar controls ── */
  var btnMin = document.getElementById("btn-minimize");
  var btnMax = document.getElementById("btn-maximize");
  var btnClose = document.getElementById("btn-close");
  if (btnMin) btnMin.addEventListener("click", function () { window.electronAPI && window.electronAPI.minimize(); });
  if (btnMax) btnMax.addEventListener("click", function () { window.electronAPI && window.electronAPI.maximize(); });
  if (btnClose) btnClose.addEventListener("click", function () { window.electronAPI && window.electronAPI.close(); });

  /* ── Init ── */
  currentLayoutIndex = 1;
  paneAssignments[0] = "mimo";
  paneAssignments[1] = "claude";

  const layoutBtn = document.getElementById("layout-toggle");
  if (layoutBtn) {
    layoutBtn.innerHTML = getLayoutIcon(LAYOUTS[currentLayoutIndex]);
    layoutBtn.addEventListener("click", cycleLayout);
  }

  renderPaneGrid();
})();
