import fs from "node:fs";
import path from "node:path";

export interface LoadedKey {
  apiKey: string | null;
  source: "environment" | "local-env-file" | "none";
}

/**
 * Reads the developer API key from the process environment or, failing that,
 * a local `.env.local` file in the application directory.
 *
 * The key is deliberately never committed, never imported by the renderer
 * bundle and never written to logs. It is handed to the renderer at runtime
 * through the narrow preload bridge, because the official SmartSpectra
 * renderer SDK requires it in its constructor.
 */
export function loadApiKey(appRoot: string): LoadedKey {
  const fromEnv = process.env.SMARTSPECTRA_API_KEY?.trim();
  if (fromEnv) return { apiKey: fromEnv, source: "environment" };

  const candidates = [
    path.join(appRoot, ".env.local"),
    path.join(appRoot, ".env"),
  ];

  for (const file of candidates) {
    try {
      if (!fs.existsSync(file)) continue;
      const text = fs.readFileSync(file, "utf8");
      const key = parseEnvText(text, "SMARTSPECTRA_API_KEY");
      if (key) return { apiKey: key, source: "local-env-file" };
    } catch {
      // Unreadable config is treated as "no key" so the app still starts in
      // fallback mode rather than crashing.
    }
  }

  return { apiKey: null, source: "none" };
}

export function parseEnvText(text: string, name: string): string | null {
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    if (key !== name) continue;
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    return value || null;
  }
  return null;
}
