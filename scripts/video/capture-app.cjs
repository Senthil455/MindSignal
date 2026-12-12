/**
 * Frame capture harness for the demo video.
 *
 * Runs the *real* built renderer inside Electron (same preload, same IPC
 * contract as src/main/main.ts) and steps it through the player flow with
 * synthetic DOM clicks, grabbing frames with webContents.capturePage().
 *
 * This exists because the demo footage has to show the actual application, and
 * the app has no automated UI driver of its own. It is a build tool: it is not
 * shipped, not referenced by the app, and touches no production code.
 *
 * Usage: npx electron scripts/video/capture-app.cjs
 */
const { app, BrowserWindow, ipcMain } = require("electron");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "../..");
const OUT = path.join(ROOT, "docs/video/build/app");
const FPS_SLEEP_MS = 62; // ~14 fps target; real timing is recorded per frame

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const timeline = [];
let frameIndex = 0;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function registerIpc() {
  ipcMain.handle("mindsignal:get-config", () => ({
    hasApiKey: true,
    apiKey: "capture-harness-not-a-real-key",
    apiKeySource: "environment",
    telemetryDefault: true,
    appVersion: "1.0.0",
    electronVersion: process.versions.electron,
    sdkVersion: "3.5.0",
    platform: `${process.platform}-${process.arch}`,
  }));
  ipcMain.handle("mindsignal:quit", () => {});
  ipcMain.handle("mindsignal:open-external", () => {});
}

let win = null;

async function clickText(text) {
  const script = `(() => {
    const norm = (s) => (s || "").replace(/\\s+/g, " ").trim().toLowerCase();
    const target = norm(${JSON.stringify(text)});
    const buttons = [...document.querySelectorAll("button")];
    const el =
      buttons.find((b) => norm(b.textContent) === target) ||
      buttons.find((b) => norm(b.textContent).includes(target));
    if (!el) return { ok: false, seen: buttons.map((b) => norm(b.textContent)) };
    el.click();
    return { ok: true, text: norm(el.textContent) };
  })()`;
  const result = await win.webContents.executeJavaScript(script, true);
  console.log("[click]", text, "->", JSON.stringify(result));
  return result;
}

async function clickSelector(selector) {
  const script = `(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return { ok: false };
    el.click();
    return { ok: true, text: (el.textContent || "").replace(/\\s+/g, " ").trim() };
  })()`;
  const result = await win.webContents.executeJavaScript(script, true);
  console.log("[click]", selector, "->", JSON.stringify(result));
  return result;
}

async function toString(text) {
  return win.webContents.executeJavaScript(
    `String(document.body.innerText.length) + " chars"`,
    true,
  );
}

/** Capture frames for `seconds` of wall clock, recording real per-frame timing. */
async function record(label, seconds, perFrame) {
  const started = Date.now();
  const limit = seconds * 1000;
  let local = 0;
  while (Date.now() - started < limit) {
    const frameStart = Date.now();
    if (perFrame) {
      // eslint-disable-next-line no-await-in-loop
      await perFrame((frameStart - started) / 1000, local);
    }
    // eslint-disable-next-line no-await-in-loop
    const image = await win.webContents.capturePage();
    const name = `${String(frameIndex).padStart(5, "0")}-${label}.png`;
    fs.writeFileSync(path.join(OUT, name), image.toPNG());
    const next = Date.now();
    timeline.push({ file: name, atMs: frameStart });
    frameIndex += 1;
    local += 1;
    const spent = Date.now() - frameStart;
    // eslint-disable-next-line no-await-in-loop
    if (spent < FPS_SLEEP_MS) await sleep(FPS_SLEEP_MS - spent);
  }
  const elapsed = (Date.now() - started) / 1000;
  console.log(`[record] ${label}: ${local} frames in ${elapsed.toFixed(1)}s`);
}

/**
 * Drives the aim puzzle by reading the target azimuth out of the HUD and
 * pointing the real pointer at the matching position on the stage, so the
 * captured footage shows a genuine lock building to 100%.
 */
function aimDriver() {
  let cached = null;
  return {
    async init() {
      cached = await win.webContents.executeJavaScript(
        `(() => {
          const stage = document.querySelector(".mission-stage");
          const marker = document.querySelector(".azimuth-target");
          if (!stage || !marker) return null;
          const r = stage.getBoundingClientRect();
          const pct = parseFloat(marker.style.left) || 50;
          return { left: r.left, top: r.top, width: r.width, height: r.height, pct };
        })()`,
        true,
      );
      console.log("[aim] stage", JSON.stringify(cached));
      return cached ? cached.pct : 50;
    },
    /** Point the real pointer at a percentage across the mission stage. */
    move(pct) {
      if (!cached) return;
      const x = Math.round(cached.left + (Math.max(0, Math.min(100, pct)) / 100) * cached.width);
      const y = Math.round(cached.top + cached.height * 0.45);
      win.webContents.sendInputEvent({ type: "mouseMove", x, y });
    },
  };
}

async function run() {
  // ---- 1. title ------------------------------------------------------------
  await sleep(900);
  console.log("[state]", await toString());
  await record("title", 3.0);

  // ---- 2. consent ----------------------------------------------------------
  await clickText("Begin transmission");
  await sleep(700);
  await record("consent", 3.2);

  // ---- 3. setup + demo signals --------------------------------------------
  await clickText("Continue without camera");
  await sleep(600);
  await clickText("Use labelled demo signals");
  await sleep(2600); // let the first readings land and the panel populate
  await record("sensing-setup", 6.0);

  // ---- 4. network map ------------------------------------------------------
  await clickText("Enter the station");
  await sleep(900);
  await record("network", 4.5);

  // ---- 5. mission 01, aimed and completed ---------------------------------
  await clickSelector(".station-card");
  await sleep(500);
  await clickText("Start mission");
  await sleep(1200);
  const aim = aimDriver();
  const targetPct = await aim.init();
  // Approach slowly so the swing reads on camera, stopping short of the
  // tolerance band, then settle on the target and let the lock fill.
  const fromPct = 12;
  const shortOfTarget = targetPct - 22;
  const swingSeconds = 4.5;
  await record("mission-swing", swingSeconds, (elapsed) => {
    const k = Math.min(elapsed / swingSeconds, 1);
    aim.move(fromPct + (shortOfTarget - fromPct) * k);
  });
  await record("mission-lock", 5.0, () => aim.move(targetPct));
  await sleep(600);
  await record("station-complete", 3.5);

  // ---- 6. settings + data handling ----------------------------------------
  await clickText("Settings");
  await sleep(700);
  await record("settings", 2.6);
  await clickText("Data handling details");
  await sleep(600);
  await record("privacy", 3.4);

  fs.writeFileSync(path.join(OUT, "timeline.json"), JSON.stringify(timeline, null, 2));
  console.log("[done] frames:", frameIndex);
  app.quit();
}

registerIpc();

app.whenReady().then(async () => {
  win = new BrowserWindow({
    width: 1440,
    height: 900,
    useContentSize: true,
    backgroundColor: "#04070f",
    show: true,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(ROOT, "dist/preload/preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      backgroundThrottling: false,
      spellcheck: false,
    },
  });

  win.setAlwaysOnTop(true, "screen-saver");
  win.webContents.on("console-message", (_e, level, message) => {
    console.log(`[renderer:${level}] ${message}`);
  });

  await win.loadFile(path.join(ROOT, "dist/renderer/index.html"));
  win.focus();

  try {
    await run();
  } catch (error) {
    console.error("[capture] failed:", error);
    app.exit(1);
  }
});
