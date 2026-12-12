/**
 * Launches the built app once and reports what the renderer actually painted.
 * Fails the process if the window is blank or the preload bridge is missing.
 */
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const electronBin = path.join(
  root,
  "node_modules",
  "electron",
  process.platform === "win32" ? "dist/electron.exe" : "dist/electron",
);

const child = spawn(electronBin, ["."], {
  cwd: root,
  env: { ...process.env, MINDSIGNAL_SMOKE: "1" },
  stdio: ["ignore", "pipe", "pipe"],
});

let output = "";
const capture = (chunk) => {
  output += chunk.toString();
  process.stdout.write(chunk);
};
child.stdout.on("data", capture);
child.stderr.on("data", capture);

const timeout = setTimeout(() => {
  console.error("\n[smoke] TIMEOUT — app did not report in 25s");
  child.kill();
  process.exit(1);
}, 25_000);

child.on("close", () => {
  clearTimeout(timeout);
  const match = output.match(/\[smoke\] (\{.*\})/);
  if (!match) {
    console.error("[smoke] FAIL — no smoke report");
    process.exit(1);
  }
  const info = JSON.parse(match[1]);
  const ok = info.buttons > 0 && info.textLength > 100 && info.bridge === true;
  console.log(`[smoke] ${ok ? "PASS" : "FAIL"} ${JSON.stringify(info)}`);
  process.exit(ok ? 0 : 1);
});
