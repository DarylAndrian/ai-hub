const { app, BrowserWindow, ipcMain, session } = require("electron");
const path = require("path");

let mainWindow;

/* ── Use Firefox UA to bypass Google's "secure browser" check ── */
const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:128.0) " +
  "Gecko/20100101 Firefox/128.0";

const SITE_IDS = ["mimo", "kimi", "claude", "gemini"];

/* ── Configure every partition to behave like Firefox ── */
function configurePartitions() {
  SITE_IDS.forEach((id) => {
    const sess = session.fromPartition("persist:" + id);
    sess.setUserAgent(USER_AGENT);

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

  mainWindow.webContents.setUserAgent(USER_AGENT);
  mainWindow.loadFile(path.join(__dirname, "renderer", "index.html"));
}

/* ── Global hook: fires for every webContents (renderer + webviews) ── */
app.on("web-contents-created", (_event, contents) => {
  if (contents.getType() !== "webview") return;

  contents.setUserAgent(USER_AGENT);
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
