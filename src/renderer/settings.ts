export interface Settings {
  volume: number;
  reducedMotion: boolean;
  telemetry: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  volume: 0.35,
  reducedMotion: false,
  telemetry: true,
};

const STORAGE_KEY = "mindsignal.settings.v1";

/** Only non-sensitive display preferences are persisted. */
export function loadSettings(): Settings {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<Settings>;
    return {
      volume:
        typeof parsed.volume === "number" ? Math.min(1, Math.max(0, parsed.volume)) : DEFAULT_SETTINGS.volume,
      reducedMotion: Boolean(parsed.reducedMotion),
      telemetry: parsed.telemetry === undefined ? true : Boolean(parsed.telemetry),
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: Settings): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Storage may be unavailable; settings simply fall back to defaults.
  }
}

export function deleteLocalData(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}
