/**
 * Development runner: Vite dev server for the renderer (with HMR) plus the
 * bundled Electron main/preload, launched as one process tree.
 *
 * Main-process edits are rebuilt automatically; restart the dev command to pick
 * them up. Renderer edits hot-reload instantly.
 */
import { createServer } from "vite";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const server = await createServer({ configFile: path.join(root, "vite.config.ts") });
await server.listen();
const url = server.resolvedUrls?.local?.[0] ?? "http://localhost:5273/";
server.printUrls();

// Build main + preload once, then keep them watching.
const build = spawn(process.execPath, [path.join(root, "scripts/build-electron.mjs"), "--watch"], {
  stdio: "inherit",
});
await new Promise((resolve) => setTimeout(resolve, 2500));

const electronBin = path.join(
  root,
  "node_modules",
  "electron",
  process.platform === "win32" ? "dist/electron.exe" : "dist/electron",
);

const child = spawn(electronBin, ["."], {
  cwd: root,
  stdio: "inherit",
  env: { ...process.env, VITE_DEV_SERVER_URL: url },
});

child.on("close", async (code) => {
  build.kill();
  await server.close();
  process.exit(code ?? 0);
});

process.on("SIGINT", () => {
  child.kill();
  build.kill();
  void server.close();
});
