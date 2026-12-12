/**
 * Renders the explainer deck (scripts/video/explainer.html) to a PNG sequence.
 *
 * Each scene is held for as long as its narration line takes, so the audio and
 * the visuals are cut together from the same clock. Frames are captured with
 * webContents.capturePage() and the real per-frame timestamp is recorded, which
 * lets ffmpeg reproduce the true timing even though capture is slower than the
 * intended frame rate.
 *
 * Usage: npx electron scripts/video/capture-explainer.cjs
 */
const { app, BrowserWindow } = require("electron");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "../..");
const BUILD = path.join(ROOT, "docs/video/build");
const OUT = path.join(BUILD, "explainer");
const VO = path.join(BUILD, "vo");

const SCENES = [
  { scene: 1, vo: "01-title", pad: 1.0 },
  { scene: 2, vo: "02-problem", pad: 1.0 },
  { scene: 3, vo: "03-game", pad: 1.2 },
  { scene: 4, vo: "04-slow", pad: 1.0 },
  { scene: 5, vo: "05-engine", pad: 1.4 },
  { scene: 6, vo: "06-electron", pad: 1.4 },
  { scene: 7, vo: "07-privacy", pad: 1.0 },
  { scene: 8, vo: "08-close", pad: 1.4 },
];

const LEAD_MS = 350;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function voDurationSeconds(id) {
  const text = execFileSync("ffprobe", [
    "-v",
    "error",
    "-show_entries",
    "format=duration",
    "-of",
    "csv=p=0",
    path.join(VO, `${id}.wav`),
  ]);
  return Number(String(text).trim());
}

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const timeline = [];
let frameIndex = 0;

async function record(win, label, ms) {
  const started = Date.now();
  while (Date.now() - started < ms) {
    const frameStart = Date.now();
    // eslint-disable-next-line no-await-in-loop
    const image = await win.webContents.capturePage();
    const name = `${String(frameIndex).padStart(5, "0")}-${label}.png`;
    fs.writeFileSync(path.join(OUT, name), image.toPNG());
    timeline.push({ file: name, atMs: frameStart });
    frameIndex += 1;
    const spent = Date.now() - frameStart;
    // eslint-disable-next-line no-await-in-loop
    if (spent < 62) await sleep(62 - spent);
  }
}

async function run(win) {
  const schedule = [];
  let cursorMs = 0;
  for (const entry of SCENES) {
    const seconds = voDurationSeconds(entry.vo) + entry.pad;
    schedule.push({ ...entry, seconds, startMs: cursorMs });
    cursorMs += Math.round(seconds * 1000);
  }
  fs.writeFileSync(path.join(BUILD, "explainer-schedule.json"), JSON.stringify(schedule, null, 2));

  for (const entry of schedule) {
    console.log(`[scene ${entry.scene}] ${entry.seconds.toFixed(2)}s (${entry.vo})`);
    await win.webContents.executeJavaScript(
      `window.setSceneDuration(${entry.scene - 1}, ${Math.round(entry.seconds * 1000)});
       window.showScene(${entry.scene - 1});`,
      true,
    );
    await sleep(LEAD_MS);
    // eslint-disable-next-line no-await-in-loop
    await record(win, `s${entry.scene}`, Math.round(entry.seconds * 1000) - LEAD_MS);
  }

  fs.writeFileSync(path.join(OUT, "timeline.json"), JSON.stringify(timeline, null, 2));
  console.log("[done] frames:", frameIndex, "total:", (cursorMs / 1000).toFixed(1) + "s");
  app.quit();
}

app.whenReady().then(async () => {
  const win = new BrowserWindow({
    width: 1440,
    height: 810,
    useContentSize: true,
    frame: false,
    backgroundColor: "#04070f",
    show: true,
    webPreferences: { backgroundThrottling: false, offscreen: false },
  });
  win.setAlwaysOnTop(true, "screen-saver");
  await win.loadFile(path.join(__dirname, "explainer.html"));
  win.focus();
  await sleep(600);
  try {
    await run(win);
  } catch (error) {
    console.error("[explainer] failed:", error);
    app.exit(1);
  }
});
