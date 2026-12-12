import esbuild from "esbuild";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const watch = process.argv.includes("--watch");

/** @type {import('esbuild').BuildOptions} */
const options = {
  entryPoints: [
    path.join(root, "src/main/main.ts"),
    path.join(root, "src/preload/preload.ts"),
  ],
  outbase: path.join(root, "src"),
  outdir: path.join(root, "dist"),
  outExtension: { ".js": ".cjs" },
  bundle: true,
  platform: "node",
  target: "node20",
  format: "cjs",
  sourcemap: true,
  logLevel: "info",
  external: [
    "electron",
    "@smartspectra/node-sdk",
    "@smartspectra/node-sdk/main",
    "@smartspectra/node-sdk/preload",
  ],
};

if (watch) {
  const ctx = await esbuild.context(options);
  await ctx.watch();
  console.log("[build] watching main + preload");
} else {
  await esbuild.build(options);
}
