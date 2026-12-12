/**
 * Contracts shared between the Electron main process, the preload bridge and the
 * renderer. These are application-owned types, not SmartSpectra SDK types.
 */

export const IPC = {
  getConfig: "mindsignal:get-config",
  quit: "mindsignal:quit",
  openExternal: "mindsignal:open-external",
} as const;

export interface AppConfig {
  /** Present only when a key was found at runtime. Never bundled into the app. */
  hasApiKey: boolean;
  apiKey: string | null;
  /** Where the key was loaded from, for diagnostics. No key material. */
  apiKeySource: "environment" | "local-env-file" | "none";
  /** Opt-out is exposed in the UI; the default follows the SDK default. */
  telemetryDefault: boolean;
  appVersion: string;
  electronVersion: string;
  sdkVersion: string | null;
  platform: string;
}

export interface MindSignalBridge {
  getConfig(): Promise<AppConfig>;
  quit(): Promise<void>;
  openExternal(url: string): Promise<void>;
}

export const ALLOWED_EXTERNAL_HOSTS = [
  "presagetech.com",
  "www.presagetech.com",
  "physiology.presagetech.com",
  "smartspectra.presagetech.com",
  "github.com",
  "dev.to",
];
