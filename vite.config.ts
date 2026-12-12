import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

// The renderer is loaded from file:// in production, so assets must be relative.
export default defineConfig({
  root: path.resolve(__dirname, "src/renderer"),
  base: "./",
  plugins: [
    react(),
    {
      // A strict CSP is injected into the production HTML only. In dev, Vite's
      // HMR client needs inline scripts; the app is never served remotely.
      name: "inject-csp",
      apply: "build",
      transformIndexHtml(html: string) {
        const csp = [
          "default-src 'self'",
          "script-src 'self'",
          "style-src 'self' 'unsafe-inline'",
          "img-src 'self' data: blob:",
          "media-src 'self' blob:",
          "worker-src 'self' blob:",
          "font-src 'self'",
          "connect-src 'self'",
          "object-src 'none'",
          "frame-src 'none'",
        ].join("; ");
        return html.replace(
          "</head>",
          `  <meta http-equiv="Content-Security-Policy" content="${csp}" />\n  </head>`,
        );
      },
    },
  ],
  resolve: {
    alias: {
      "@shared": path.resolve(__dirname, "src/shared"),
    },
  },
  build: {
    outDir: path.resolve(__dirname, "dist/renderer"),
    emptyOutDir: true,
    target: "chrome128",
    sourcemap: true,
  },
  server: {
    port: 5273,
    strictPort: true,
  },
});
