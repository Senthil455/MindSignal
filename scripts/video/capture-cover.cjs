/**
 * Renders scripts/video/cover.html to docs/media/cover.png (1000x420).
 * The cover is composed from a real captured frame of the running app, so it
 * never shows a state the application cannot actually produce.
 *
 * Usage: npx electron scripts/video/capture-cover.cjs
 */
const { app, BrowserWindow } = require("electron");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "../..");
const OUT = path.join(ROOT, "docs/media/cover.png");

app.whenReady().then(async () => {
  const win = new BrowserWindow({
    width: 1000,
    height: 420,
    useContentSize: true,
    frame: false,
    show: true,
    backgroundColor: "#04070f",
    webPreferences: { backgroundThrottling: false },
  });
  win.setAlwaysOnTop(true, "screen-saver");
  await win.loadFile(path.join(__dirname, "cover.html"));
  win.focus();
  await new Promise((r) => setTimeout(r, 900));

  const image = await win.webContents.capturePage();
  const raw = path.join(ROOT, "docs/media/.cover-raw.png");
  fs.writeFileSync(raw, image.toPNG());
  console.log("captured", JSON.stringify(image.getSize()));

  app.quit();

  // Normalise to exactly 1000x420 whatever the display scale factor was.
  execFileSync("ffmpeg", [
    "-y", "-v", "error",
    "-i", raw,
    "-vf", "scale=1000:420:flags=lanczos",
    OUT,
  ]);
  fs.rmSync(raw, { force: true });
  console.log("wrote", OUT);
});
