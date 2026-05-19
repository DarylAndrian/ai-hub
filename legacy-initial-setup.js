#!/usr/bin/env node

const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");

const ROOT = path.join(process.cwd(), "ai-hub");

/* ══════════════════════════════════════════════════════════════
   FILE CONTENTS
   ══════════════════════════════════════════════════════════════ */

const files = {};

files["package.json"] = `{
  "name": "ai-hub",
  "version": "1.0.0",
  "description": "Multi-AI-site desktop wrapper with split view",
  "main": "main.js",
  "scripts": {
    "start": "electron .",
    "dev": "electron . --enable-logging"
  },
  "devDependencies": {
    "electron": "^33.0.0"
  }
}
`;

files["main.js"] = `const { app, BrowserWindow, ipcMain, session } = require("electron");
const path = require("path");

let mainWindow;

/* ── Real Chrome UA to bypass Electron detection ── */
const CHROME_VERSION = process.versions.chrome;
const CHROME_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) " +
  "AppleWebKit/537.36 (KHTML, like Gecko) " +
  "Chrome/" +
  CHROME_VERSION +
  " Safari/537.36";

const SITE_IDS = ["mimo", "kimi", "claude", "gemini"];

/* ── Configure every partition to behave like real Chrome ── */
function configurePartitions() {
  SITE_IDS.forEach((id) => {
    const sess = session.fromPartition("persist:" + id);
    sess.setUserAgent(CHROME_UA);

    /* Allow camera / mic / notifications */
    sess.setPermissionRequestHandler((_wc, perm, cb) => {
      cb(
        ["media", "notifications", "geolocation", "clipboard-read", "clipboard-write"].includes(perm)
      );
    });
  });
}

/* ── Install a global header rewriter on every new webview ── */
function installHeaderOverrides(webContents) {
  const sess = webContents.session;

  sess.webRequest.onHeadersReceived(
    {
      urls: [
        "*://*.google.com/*",
        "*://accounts.google.com/*",
        "*://kimi.com/*",
        "*://*.kimi.com/*",
        "*://claude.ai/*",
        "*://*.anthropic.com/*",
        "*://aistudio.xiaomimimo.com/*",
        "*://*.xiaomimimo.com/*",
      ],
    },
    (details, callback) => {
      const h = { ...details.responseHeaders };
      delete h["x-frame-options"];
      delete h["X-Frame-Options"];
      delete h["content-security-policy"];
      delete h["Content-Security-Policy"];
      callback({ responseHeaders: h });
    }
  );
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 800,
    minHeight: 600,
    frame: false,
    backgroundColor: "#0b0b0f",
    webPreferences: {
      webviewTag: true,
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.webContents.setUserAgent(CHROME_UA);
  mainWindow.loadFile(path.join(__dirname, "renderer", "index.html"));
}

/* ── Global hook: fires for every webContents (renderer + webviews) ── */
app.on("web-contents-created", (_event, contents) => {
  if (contents.getType() !== "webview") return;

  contents.setUserAgent(CHROME_UA);
  installHeaderOverrides(contents);

  /* Auth popups → load back into same webview */
  contents.setWindowOpenHandler(({ url }) => {
    contents.loadURL(url);
    return { action: "deny" };
  });

  /* Allow all navigations inside the webview (auth redirects) */
  contents.on("will-navigate", () => {});
});

app.whenReady().then(() => {
  configurePartitions();
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

ipcMain.on("window-minimize", () => mainWindow?.minimize());
ipcMain.on("window-maximize", () => {
  if (mainWindow?.isMaximized()) mainWindow.unmaximize();
  else mainWindow?.maximize();
});
ipcMain.on("window-close", () => mainWindow?.close());
`;

files["preload.js"] = `const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("electronAPI", {
  minimize: () => ipcRenderer.send("window-minimize"),
  maximize: () => ipcRenderer.send("window-maximize"),
  close: () => ipcRenderer.send("window-close"),
});
`;

files["renderer/index.html"] = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>AI Hub</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@300;400;500;600&family=DM+Sans:wght@400;500;600&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="styles.css" />
</head>
<body>
  <!-- Custom Title Bar -->
  <div class="titlebar" id="titlebar">
    <div class="titlebar-drag"><span class="titlebar-logo">AI Hub</span></div>
    <div class="titlebar-controls">
      <button class="titlebar-btn" id="btn-minimize" aria-label="Minimize">
        <svg width="12" height="12" viewBox="0 0 12 12"><rect y="5" width="12" height="2" fill="currentColor"/></svg>
      </button>
      <button class="titlebar-btn" id="btn-maximize" aria-label="Maximize">
        <svg width="12" height="12" viewBox="0 0 12 12"><rect x="1" y="1" width="10" height="10" stroke="currentColor" stroke-width="1.5" fill="none"/></svg>
      </button>
      <button class="titlebar-btn titlebar-btn--close" id="btn-close" aria-label="Close">
        <svg width="12" height="12" viewBox="0 0 12 12"><path d="M1 1L11 11M11 1L1 11" stroke="currentColor" stroke-width="1.5"/></svg>
      </button>
    </div>
  </div>

  <div class="app-shell">
    <nav class="activity-bar" id="activity-bar"></nav>
    <main class="main-content" id="main-content"></main>
  </div>

  <script src="app.js"></script>
</body>
</html>
`;

files["renderer/styles.css"] = `/* ── Tokens ── */
:root {
  --bg-deep: #08080c;
  --bg-base: #0b0b0f;
  --bg-surface: #131318;
  --bg-raised: #1a1a22;
  --bg-hover: #22222e;
  --border: #2a2a36;
  --accent: #f0b429;
  --accent-dim: #f0b42933;
  --text-primary: #e8e6e3;
  --text-secondary: #8a8898;
  --text-muted: #555568;
  --danger: #e5534b;
  --radius-sm: 4px;
  --radius-md: 8px;
  --radius-lg: 12px;
  --font-ui: "DM Sans", "Segoe UI", sans-serif;
  --font-mono: "JetBrains Mono", "Fira Code", monospace;
  --titlebar-h: 38px;
  --activity-w: 52px;
  --pane-header-h: 36px;
}

/* ── Reset ── */
*, *::before, *::after { margin: 0; padding: 0; box-sizing: border-box; }

html, body {
  height: 100%;
  overflow: hidden;
  font-family: var(--font-ui);
  background: var(--bg-deep);
  color: var(--text-primary);
  -webkit-font-smoothing: antialiased;
}

/* ── Titlebar ── */
.titlebar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: var(--titlebar-h);
  background: var(--bg-deep);
  border-bottom: 1px solid var(--border);
  -webkit-app-region: drag;
  user-select: none;
  position: relative;
  z-index: 100;
}
.titlebar-drag { flex: 1; padding-left: 14px; }
.titlebar-logo {
  font-family: var(--font-mono);
  font-weight: 600;
  font-size: 13px;
  letter-spacing: 0.04em;
  color: var(--accent);
}
.titlebar-controls { display: flex; -webkit-app-region: no-drag; }
.titlebar-btn {
  display: flex; align-items: center; justify-content: center;
  width: 46px; height: var(--titlebar-h);
  background: none; border: none;
  color: var(--text-secondary);
  cursor: pointer;
  transition: background 0.15s, color 0.15s;
}
.titlebar-btn:hover { background: var(--bg-hover); color: var(--text-primary); }
.titlebar-btn--close:hover { background: var(--danger); color: #fff; }

/* ── App Shell ── */
.app-shell { display: flex; height: calc(100vh - var(--titlebar-h)); }

/* ── Activity Bar ── */
.activity-bar {
  width: var(--activity-w);
  min-width: var(--activity-w);
  background: var(--bg-deep);
  border-right: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 10px 0;
  gap: 4px;
  overflow-y: auto;
}
.activity-bar::-webkit-scrollbar { display: none; }

.site-icon {
  position: relative;
  width: 40px; height: 40px;
  border-radius: var(--radius-md);
  background: transparent; border: none;
  color: var(--text-muted);
  cursor: pointer;
  display: flex; align-items: center; justify-content: center;
  font-family: var(--font-mono);
  font-size: 13px; font-weight: 600;
  transition: background 0.2s, color 0.2s, transform 0.15s;
  letter-spacing: -0.02em;
}
.site-icon:hover { background: var(--bg-hover); color: var(--text-primary); transform: scale(1.05); }
.site-icon.active { background: var(--accent-dim); color: var(--accent); }
.site-icon .tooltip {
  position: absolute;
  left: calc(100% + 10px); top: 50%; transform: translateY(-50%);
  background: var(--bg-raised); color: var(--text-primary);
  font-family: var(--font-ui); font-size: 12px; font-weight: 500;
  padding: 5px 10px; border-radius: var(--radius-sm);
  white-space: nowrap; pointer-events: none; opacity: 0;
  transition: opacity 0.15s;
  box-shadow: 0 4px 16px rgba(0,0,0,0.5);
  border: 1px solid var(--border);
}
.site-icon:hover .tooltip { opacity: 1; }

.activity-separator { width: 28px; height: 1px; background: var(--border); margin: 6px 0; }

.split-toggle {
  position: relative;
  width: 40px; height: 40px;
  border-radius: var(--radius-md);
  background: transparent; border: none;
  color: var(--text-muted);
  cursor: pointer;
  display: flex; align-items: center; justify-content: center;
  transition: background 0.2s, color 0.2s;
  margin-top: auto;
}
.split-toggle:hover { background: var(--bg-hover); color: var(--text-primary); }
.split-toggle.active { color: var(--accent); }
.split-toggle svg { width: 20px; height: 20px; }

/* ── Main Content ── */
.main-content { flex: 1; position: relative; overflow: hidden; background: var(--bg-base); }

/* ── Pane Grid ── */
.pane-grid {
  display: grid;
  width: 100%; height: 100%;
  gap: 2px;
  background: var(--border);
}
.pane-grid[data-layout="single"]    { grid-template-columns: 1fr;       grid-template-rows: 1fr; }
.pane-grid[data-layout="horizontal"] { grid-template-columns: 1fr 1fr;   grid-template-rows: 1fr; }
.pane-grid[data-layout="vertical"]   { grid-template-columns: 1fr;       grid-template-rows: 1fr 1fr; }
.pane-grid[data-layout="quad"]       { grid-template-columns: 1fr 1fr;   grid-template-rows: 1fr 1fr; }

/* ── Pane ── */
.pane {
  display: flex; flex-direction: column;
  background: var(--bg-base);
  overflow: hidden; position: relative;
  animation: fadeUp 0.3s ease forwards;
}
.pane:nth-child(2) { animation-delay: 0.05s; }
.pane:nth-child(3) { animation-delay: 0.1s; }
.pane:nth-child(4) { animation-delay: 0.15s; }

.pane-header {
  height: var(--pane-header-h);
  display: flex; align-items: center; gap: 6px;
  padding: 0 8px;
  background: var(--bg-surface);
  border-bottom: 1px solid var(--border);
  flex-shrink: 0;
}
.pane-header .pane-site-btn {
  height: 26px; padding: 0 10px;
  border-radius: var(--radius-sm);
  border: 1px solid transparent;
  background: transparent;
  color: var(--text-secondary);
  font-family: var(--font-mono);
  font-size: 11px; font-weight: 500;
  cursor: pointer;
  transition: all 0.15s;
  white-space: nowrap;
}
.pane-header .pane-site-btn:hover { background: var(--bg-hover); color: var(--text-primary); }
.pane-header .pane-site-btn.selected { background: var(--accent-dim); color: var(--accent); border-color: var(--accent); }
.pane-header .pane-label {
  margin-left: auto;
  font-family: var(--font-mono);
  font-size: 10px;
  color: var(--text-muted);
  text-transform: uppercase;
  letter-spacing: 0.08em;
}

.pane-webview-area { flex: 1; position: relative; overflow: hidden; }
.pane-webview-area webview {
  position: absolute; top: 0; left: 0;
  width: 100%; height: 100%; border: none;
}

/* ── Placeholder ── */
.pane-placeholder {
  flex: 1;
  display: flex; flex-direction: column;
  align-items: center; justify-content: center; gap: 16px;
  color: var(--text-muted);
}
.pane-placeholder-icon {
  width: 64px; height: 64px;
  border-radius: var(--radius-lg);
  background: var(--bg-raised);
  display: flex; align-items: center; justify-content: center;
  font-size: 28px; opacity: 0.5;
}
.pane-placeholder-text { font-size: 13px; font-weight: 500; color: var(--text-secondary); }
.pane-placeholder-hint { font-family: var(--font-mono); font-size: 11px; color: var(--text-muted); }

/* ── Loading ── */
.pane-loading {
  position: absolute; inset: 0;
  display: flex; align-items: center; justify-content: center;
  background: var(--bg-base);
  z-index: 10; pointer-events: none;
  opacity: 0; transition: opacity 0.3s;
}
.pane-loading.visible { opacity: 1; pointer-events: auto; }
.spinner {
  width: 28px; height: 28px;
  border: 2px solid var(--border);
  border-top-color: var(--accent);
  border-radius: 50%;
  animation: spin 0.7s linear infinite;
}
@keyframes spin { to { transform: rotate(360deg); } }
@keyframes fadeUp { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
`;

files["renderer/app.js"] = `(() => {
  "use strict";

  /* ── Site Registry ── */
  const SITES = [
    { id: "mimo",   name: "MiMo AI Studio", url: "https://aistudio.xiaomimimo.com/", abbr: "Mi", color: "#FF6900" },
    { id: "kimi",   name: "Kimi",           url: "https://www.kimi.com/",             abbr: "Ki", color: "#6C5CE7" },
    { id: "claude", name: "Claude",          url: "https://claude.ai/",                abbr: "Cl", color: "#D4A574" },
    { id: "gemini", name: "Gemini",          url: "https://gemini.google.com/app",     abbr: "Ge", color: "#4285F4" },
  ];

  const LAYOUTS = ["single", "horizontal", "vertical", "quad"];
  let currentLayoutIndex = 0;
  let paneAssignments = [null, null, null, null];

  const activityBar = document.getElementById("activity-bar");
  const mainContent = document.getElementById("main-content");

  /* ── Activity Bar ── */
  function buildActivityBar() {
    activityBar.innerHTML = "";

    SITES.forEach((site) => {
      const btn = document.createElement("button");
      btn.className = "site-icon";
      btn.dataset.siteId = site.id;
      btn.innerHTML =
        '<span style="color:' + site.color + '">' + site.abbr + "</span>" +
        '<span class="tooltip">' + site.name + "</span>";
      btn.addEventListener("click", () => toggleSiteInPane(site.id));
      activityBar.appendChild(btn);
    });

    const sep = document.createElement("div");
    sep.className = "activity-separator";
    activityBar.appendChild(sep);

    const layoutBtn = document.createElement("button");
    layoutBtn.className = "split-toggle";
    layoutBtn.id = "layout-toggle";
    layoutBtn.innerHTML = getLayoutIcon(LAYOUTS[currentLayoutIndex]);
    layoutBtn.addEventListener("click", cycleLayout);
    activityBar.appendChild(layoutBtn);
  }

  function getLayoutIcon(layout) {
    const icons = {
      single:     '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="3" width="14" height="14" rx="2"/></svg>',
      horizontal: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="2" y="3" width="7" height="14" rx="1.5"/><rect x="11" y="3" width="7" height="14" rx="1.5"/></svg>',
      vertical:   '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="2" width="14" height="7" rx="1.5"/><rect x="3" y="11" width="14" height="7" rx="1.5"/></svg>',
      quad:       '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="2" y="2" width="7" height="7" rx="1.5"/><rect x="11" y="2" width="7" height="7" rx="1.5"/><rect x="2" y="11" width="7" height="7" rx="1.5"/><rect x="11" y="11" width="7" height="7" rx="1.5"/></svg>',
    };
    return icons[layout] || icons.single;
  }

  function cycleLayout() {
    currentLayoutIndex = (currentLayoutIndex + 1) % LAYOUTS.length;
    var btn = document.getElementById("layout-toggle");
    if (btn) btn.innerHTML = getLayoutIcon(LAYOUTS[currentLayoutIndex]);
    renderPaneGrid();
    updateActivityIcons();
  }

  function paneCountForLayout(layout) {
    if (layout === "single") return 1;
    if (layout === "quad") return 4;
    return 2;
  }

  function toggleSiteInPane(siteId) {
    var layout = LAYOUTS[currentLayoutIndex];
    var maxPanes = paneCountForLayout(layout);
    var existing = paneAssignments.indexOf(siteId);
    if (existing !== -1) { paneAssignments[existing] = null; renderPaneGrid(); updateActivityIcons(); return; }
    var empty = -1;
    for (var i = 0; i < maxPanes; i++) { if (paneAssignments[i] === null) { empty = i; break; } }
    if (empty !== -1) paneAssignments[empty] = siteId;
    else paneAssignments[maxPanes - 1] = siteId;
    renderPaneGrid();
    updateActivityIcons();
  }

  function updateActivityIcons() {
    var icons = activityBar.querySelectorAll(".site-icon");
    icons.forEach(function (icon) {
      var isActive = paneAssignments.indexOf(icon.dataset.siteId) !== -1;
      if (isActive) icon.classList.add("active");
      else icon.classList.remove("active");
    });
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

  function createPane(paneIndex) {
    var pane = document.createElement("div");
    pane.className = "pane";

    /* Header */
    var header = document.createElement("div");
    header.className = "pane-header";

    SITES.forEach(function (site) {
      var btn = document.createElement("button");
      btn.className = "pane-site-btn";
      if (paneAssignments[paneIndex] === site.id) {
        btn.classList.add("selected");
        btn.style.color = site.color;
      }
      btn.textContent = site.abbr;
      btn.title = site.name;
      btn.addEventListener("click", function () {
        paneAssignments[paneIndex] = site.id;
        renderPaneGrid();
        updateActivityIcons();
      });
      header.appendChild(btn);
    });

    var clearBtn = document.createElement("button");
    clearBtn.className = "pane-site-btn";
    clearBtn.textContent = "\\u00D7";
    clearBtn.title = "Clear pane";
    clearBtn.style.marginLeft = "4px";
    clearBtn.addEventListener("click", function () {
      paneAssignments[paneIndex] = null;
      renderPaneGrid();
      updateActivityIcons();
    });
    header.appendChild(clearBtn);

    var label = document.createElement("span");
    label.className = "pane-label";
    label.textContent = "Pane " + (paneIndex + 1);
    header.appendChild(label);
    pane.appendChild(header);

    /* Content */
    var assignedSiteId = paneAssignments[paneIndex];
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
          try { label.textContent = wv.getTitle().substring(0, 30); } catch (e) {}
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
          try { label.textContent = e.title.substring(0, 30); } catch (err) {}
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
    }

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
  buildActivityBar();
  renderPaneGrid();
  updateActivityIcons();
})();
`;

/* ══════════════════════════════════════════════════════════════
   PROJECT BUILDER
   ══════════════════════════════════════════════════════════════ */

console.log("");
console.log("  \x1b[33m╔══════════════════════════════════════╗\x1b[0m");
console.log("  \x1b[33m║\x1b[0m   \x1b[1mAI Hub — Project Setup\x1b[0m             \x1b[33m║\x1b[0m");
console.log("  \x1b[33m╚══════════════════════════════════════╝\x1b[0m");
console.log("");

/* 1. Create directories */
const dirs = [ROOT, path.join(ROOT, "renderer")];
dirs.forEach((dir) => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
    console.log("  \x1b[32m✓\x1b[0m Created " + path.relative(process.cwd(), dir) + "/");
  } else {
    console.log("  \x1b[90m•\x1b[0m Already exists " + path.relative(process.cwd(), dir) + "/");
  }
});

/* 2. Write files */
Object.entries(files).forEach(([rel, content]) => {
  const filePath = path.join(ROOT, rel);
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(filePath, content, "utf8");
  console.log("  \x1b[32m✓\x1b[0m Wrote " + rel);
});

/* 3. Install dependencies */
console.log("");
console.log("  \x1b[36m→\x1b[0m Installing dependencies (this may take a minute)...");
console.log("");

try {
  execSync("npm install", { cwd: ROOT, stdio: "inherit" });
  console.log("");
  console.log("  \x1b[32m✓\x1b[0m Dependencies installed!");
} catch (err) {
  console.error("");
  console.error("  \x1b[31m✗\x1b[0m npm install failed. Run it manually:");
  console.error("    cd ai-hub && npm install");
}

/* 4. Done */
console.log("");
console.log("  \x1b[33m━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\x1b[0m");
console.log("  \x1b[1m  All done!\x1b[0m");
console.log("");
console.log("  To run the app:");
console.log("    \x1b[36mcd ai-hub\x1b[0m");
console.log("    \x1b[36mnpm start\x1b[0m");
console.log("");
console.log("  To run with dev logging:");
console.log("    \x1b[36mnpm run dev\x1b[0m");
console.log("  \x1b[33m━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\x1b[0m");
console.log("");
