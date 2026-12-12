import { defineConfig } from "vitest/config";

// The renderer Vite config sets `root` to src/renderer, so tests get their own
// config to keep the project root as the working directory.
export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
  },
});
