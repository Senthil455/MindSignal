import { app, BrowserWindow, ipcMain, session, shell } from "electron";
import path from "node:path";
import { loadApiKey } from "./config";
import { ALLOWED_EXTERNAL_HOSTS, AppConfig, IPC } from "../shared/contracts";

const isDev = Boolean(process.env.VITE_DEV_SERVER_URL);
const appRoot = app.getAppPath();

let mainWindow: BrowserWindow | null = null;
let sdkBindFailed = false;

/**
 * The SmartSpectra Electron helper wires a private IPC channel and owns one
 * SDK instance per renderer connection. It is loaded lazily so the app still
 * opens (in keyboard/mouse fallback mode) when the native runtime is missing.
 */
function bindSensingBridge(win: BrowserWindow): void {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { bindSmartSpectraIpc } = require("@smartspectra/node-sdk/main");
    bindSmartSpectraIpc(win, {
      logger: (level: "info" | "warn" | "error", msg: string) => {
        // Diagnostic messages only; the bridge never logs the API key.
        if (level === "info") console.log("[smartspectra]", msg);
        else if (level === "warn") console.warn("[smartspectra]", msg);
        else console.error("[smartspectra]", msg);
      },
    });
  } catch (error) {
    sdkBindFailed = true;
    console.error(
      "[smartspectra] IPC bridge unavailable; falling back to keyboard/mouse controls:",
      error instanceof Error ? error.message : error,
    );
  }
}

function readSdkVersion(): string | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const sdk = require("@smartspectra/node-sdk");
    return typeof sdk.SmartSpectraSDK?.version === "string"
      ? sdk.SmartSpectraSDK.version
      : null;
  } catch {
    return null;
  }
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 640,
    backgroundColor: "#04070f",
    show: false,
    autoHideMenuBar: true,
    title: "MindSignal: The Last Signal",
    webPreferences: {
      preload: path.join(__dirname, "../preload/preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      // Required so the preload can require the SDK's preload bridge module.
      sandbox: false,
      webSecurity: true,
      spellcheck: false,
    },
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (isDev && devUrl) {
    void mainWindow.loadURL(devUrl);
  } else {
    void mainWindow.loadFile(path.join(__dirname, "../renderer/index.html"));
  }

  mainWindow.once("ready-to-show", () => mainWindow?.show());
  mainWindow.on("closed", () => {
    mainWindow = null;
  });

  // Renderer diagnostics in development only — never in a packaged build.
  if (isDev || process.env.MINDSIGNAL_SMOKE) {
    mainWindow.webContents.on("console-message", (_event, level, message, line, source) => {
      console.log(`[renderer:${level}] ${message} (${source}:${line})`);
    });
  }
  mainWindow.webContents.on("did-fail-load", (_event, code, description) => {
    console.error("[mindsignal] Renderer failed to load:", code, description);
  });

  bindSensingBridge(mainWindow);
  runSmokeCheckIfRequested(mainWindow);
}

/**
 * Optional headless-ish smoke check used by `npm run smoke`. It reports what the
 * renderer actually painted and then exits, so CI can catch a blank window.
 */
function runSmokeCheckIfRequested(win: BrowserWindow): void {
  if (!process.env.MINDSIGNAL_SMOKE) return;
  win.webContents.once("did-finish-load", () => {
    setTimeout(() => {
      win.webContents
        .executeJavaScript(
          `({
            wordmark: document.querySelector('.wordmark')?.textContent ?? null,
            buttons: document.querySelectorAll('button').length,
            textLength: document.body.innerText.length,
            bridge: typeof window.mindSignal !== 'undefined'
          })`,
          true,
        )
        .then((info: unknown) => console.log("[smoke]", JSON.stringify(info)))
        .catch((error: unknown) => console.error("[smoke] failed", error))
        .finally(() => setTimeout(() => app.quit(), 500));
    }, 3500);
  });
}

function hardenNavigation(): void {
  // Only the app's own bundled page may load in the privileged window.
  app.on("web-contents-created", (_event, contents) => {
    contents.setWindowOpenHandler(({ url }) => {
      if (isAllowedExternal(url)) void shell.openExternal(url);
      return { action: "deny" };
    });

    contents.on("will-navigate", (event, url) => {
      const devUrl = process.env.VITE_DEV_SERVER_URL;
      if (devUrl && url.startsWith(devUrl)) return;
      if (url.startsWith("file://")) return;
      event.preventDefault();
      if (isAllowedExternal(url)) void shell.openExternal(url);
    });
  });
}

function isAllowedExternal(rawUrl: string): boolean {
  try {
    const url = new URL(rawUrl);
    if (url.protocol !== "https:") return false;
    return ALLOWED_EXTERNAL_HOSTS.some(
      (host) => url.hostname === host || url.hostname.endsWith(`.${host}`),
    );
  } catch {
    return false;
  }
}

/** Camera permission is granted only to our own page, and nothing else is. */
function configurePermissions(): void {
  session.defaultSession.setPermissionRequestHandler(
    (webContents, permission, callback, details) => {
      const requestingUrl = details?.requestingUrl || webContents?.getURL() || "";
      const isOwnPage =
        requestingUrl.startsWith("file://") ||
        (process.env.VITE_DEV_SERVER_URL
          ? requestingUrl.startsWith(process.env.VITE_DEV_SERVER_URL)
          : false);
      callback(permission === "media" && isOwnPage);
    },
  );

  // The request handler above is the real gate. This check only has to avoid
  // reporting "denied" for our own page: on file:// the origin can be empty or
  // null, which would otherwise block an already-consented camera request.
  session.defaultSession.setPermissionCheckHandler((webContents, permission) => {
    if (permission !== "media") return false;
    const url = webContents?.getURL() ?? "";
    return url.startsWith("file://") || Boolean(process.env.VITE_DEV_SERVER_URL);
  });
}

function registerIpc(): void {
  ipcMain.handle(IPC.getConfig, (): AppConfig => {
    const key = loadApiKey(appRoot);
    return {
      hasApiKey: Boolean(key.apiKey),
      apiKey: key.apiKey,
      apiKeySource: key.source,
      telemetryDefault: true,
      appVersion: app.getVersion(),
      electronVersion: process.versions.electron,
      sdkVersion: readSdkVersion(),
      platform: `${process.platform}-${process.arch}`,
    };
  });

  ipcMain.handle(IPC.quit, () => {
    app.quit();
  });

  ipcMain.handle(IPC.openExternal, async (_event, url: unknown) => {
    if (typeof url !== "string" || !isAllowedExternal(url)) return;
    await shell.openExternal(url);
  });
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    hardenNavigation();
    configurePermissions();
    registerIpc();
    createWindow();

    if (sdkBindFailed) {
      console.warn(
        "[mindsignal] Sensing bridge failed to bind. Keyboard/mouse fallback is available.",
      );
    }

    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on("window-all-closed", () => {
    // Closing the window tears down the SDK instance via bindSmartSpectraIpc.
    if (process.platform !== "darwin") app.quit();
  });
}
