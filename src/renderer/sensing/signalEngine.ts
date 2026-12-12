import { ControlState, SignalName, SignalSample, SignalSnapshot, SignalStatus } from "./types";

export const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

export const clamp01 = (value: number): number => clamp(value, 0, 1);

/**
 * Per-signal configuration.
 *
 * `plausible` is an application-side sanity guard against corrupted or
 * nonsensical readings — it is not a clinical range and is never shown to the
 * player as a target. Pulse bounds come from the SDK model card (40–110 BPM);
 * breathing and HRV bounds are conservative plausibility limits.
 */
export const SIGNAL_META: Record<
  SignalName,
  {
    label: string;
    shortLabel: string;
    unit: string;
    plausible: [number, number];
    staleMs: number;
    smoothing: number;
    minSpan: number;
    description: string;
  }
> = {
  pulse: {
    label: "Pulse rate",
    shortLabel: "Pulse",
    unit: "bpm",
    plausible: [40, 110],
    staleMs: 18_000,
    smoothing: 0.25,
    minSpan: 6,
    description:
      "12-second average pulse rate reported by the SDK. Drives carrier intensity in the beam.",
  },
  breathingRate: {
    label: "Breathing rate",
    shortLabel: "Breathing",
    unit: "rpm",
    plausible: [4, 40],
    staleMs: 15_000,
    smoothing: 0.4,
    minSpan: 2.5,
    description:
      "Breaths per minute. Shapes the cadence of the transmission timing gate.",
  },
  hrv: {
    label: "HRV (RMSSD)",
    shortLabel: "HRV",
    unit: "ms",
    plausible: [1, 400],
    staleMs: 18_000,
    smoothing: 0.25,
    minSpan: 8,
    description:
      "Root mean square of successive differences. Adds drift to the signal alignment puzzle.",
  },
};

export const SIGNAL_NAMES: SignalName[] = ["pulse", "breathingRate", "hrv"];

/** Returns a reason string when the value must be rejected, or null when usable. */
export function validateReading(signal: SignalName, value: unknown): string | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return "No numeric reading";
  const [min, max] = SIGNAL_META[signal].plausible;
  if (value < min || value > max) return "Reading outside plausible range";
  return null;
}

/** Exponential moving average with a first-sample seed. */
export class Ema {
  private value: number | null = null;

  constructor(private readonly alpha: number) {}

  push(next: number): number {
    if (this.value === null) {
      this.value = next;
    } else {
      this.value += (next - this.value) * this.alpha;
    }
    return this.value;
  }

  get current(): number | null {
    return this.value;
  }

  reset(): void {
    this.value = null;
  }
}

/**
 * Session-relative normalizer.
 *
 * Tracks a slow mean and spread of the player's own readings and maps a new
 * reading into 0..1 around that centre. A minimum span prevents sensor noise
 * from saturating the control. This is a control calibration mechanism only —
 * there is no "good" or "bad" value.
 */
export class RollingBaseline {
  private mean: number | null = null;
  private spread: number;

  constructor(
    private readonly minSpan: number,
    private readonly meanAlpha = 0.04,
    private readonly spreadAlpha = 0.06,
  ) {
    this.spread = minSpan / 2;
  }

  push(value: number): void {
    if (this.mean === null) {
      this.mean = value;
      return;
    }
    this.mean += (value - this.mean) * this.meanAlpha;
    this.spread += (Math.abs(value - this.mean) - this.spread) * this.spreadAlpha;
  }

  normalize(value: number): number {
    if (this.mean === null) return 0.5;
    const span = Math.max(this.spread * 3, this.minSpan);
    const low = this.mean - span / 2;
    return clamp01((value - low) / span);
  }

  reset(): void {
    this.mean = null;
    this.spread = this.minSpan / 2;
  }
}

/**
 * One signal channel: validation gate -> smoothing -> normalization -> status.
 */
export class SignalChannel {
  private emitter = new Ema(SIGNAL_META.pulse.smoothing);
  private baseline: RollingBaseline;
  private smoothed: number | null = null;
  private lastValidAt: number | null = null;
  private lastRaw: number | null = null;
  private lastStatus: SignalStatus = "idle";
  private lastReason: string | undefined;
  private lastConfidence: number | undefined;
  private lastSource: "presage" | "simulated" = "presage";
  private validSamples = 0;

  constructor(readonly name: SignalName) {
    this.emitter = new Ema(SIGNAL_META[name].smoothing);
    this.baseline = new RollingBaseline(SIGNAL_META[name].minSpan);
  }

  ingest(raw: number | null | undefined, now: number, meta?: { confidence?: number; source?: "presage" | "simulated" }): void {
    const reason = raw === null || raw === undefined ? "Waiting for a valid reading" : validateReading(this.name, raw);
    this.lastSource = meta?.source ?? this.lastSource;
    if (reason) {
      this.lastStatus = "unavailable";
      this.lastReason = reason;
      return;
    }
    this.smoothed = this.emitter.push(raw as number);
    this.baseline.push(this.smoothed);
    this.lastRaw = raw as number;
    this.lastValidAt = now;
    this.lastStatus = "valid";
    this.lastReason = undefined;
    this.lastConfidence = meta?.confidence;
    this.validSamples += 1;
  }

  /** Re-evaluate freshness. Returns the current status. */
  evaluate(now: number): SignalStatus {
    if (this.lastValidAt === null) {
      if (this.lastStatus !== "unavailable" && this.lastStatus !== "error") {
        this.lastStatus = "waiting";
        this.lastReason = "Waiting for a valid reading";
      }
      return this.lastStatus;
    }
    if (now - this.lastValidAt > SIGNAL_META[this.name].staleMs) {
      this.lastStatus = "stale";
      this.lastReason = "Signal lost — controls returning to neutral";
      return this.lastStatus;
    }
    this.lastStatus = "valid";
    return "valid";
  }

  get isFresh(): boolean {
    return this.lastStatus === "valid";
  }

  get control(): number | null {
    if (this.smoothed === null || !this.isFresh) return null;
    return this.baseline.normalize(this.smoothed);
  }

  snapshot(now: number): SignalSample {
    const status = this.evaluate(now);
    return {
      signal: this.name,
      value: status === "valid" ? this.lastRaw : null,
      unit: SIGNAL_META[this.name].unit,
      timestampMs: this.lastValidAt ?? now,
      status,
      confidence: this.lastConfidence,
      source: this.lastSource,
      reason: status === "valid" ? undefined : this.lastReason,
    };
  }

  reset(): void {
    this.emitter.reset();
    this.baseline.reset();
    this.smoothed = null;
    this.lastValidAt = null;
    this.lastRaw = null;
    this.lastStatus = "idle";
    this.lastReason = undefined;
    this.validSamples = 0;
  }
}

/**
 * The signal engine: consumes SDK measurements, exposes bounded controls.
 * Framework-free and unit tested.
 */
export class SignalEngine {
  private channels: Record<SignalName, SignalChannel> = {
    pulse: new SignalChannel("pulse"),
    breathingRate: new SignalChannel("breathingRate"),
    hrv: new SignalChannel("hrv"),
  };

  private forcedFallback = false;

  ingest(sample: {
    signal: SignalName;
    value: number | null;
    confidence?: number;
    source?: "presage" | "simulated";
  }): void {
    this.channels[sample.signal]?.ingest(sample.value, Date.now(), {
      confidence: sample.confidence,
      source: sample.source,
    });
  }

  setFallback(enabled: boolean): void {
    this.forcedFallback = enabled;
  }

  reset(): void {
    for (const name of SIGNAL_NAMES) this.channels[name].reset();
  }

  snapshot(now = Date.now()): SignalSnapshot {
    const out: SignalSnapshot = {};
    for (const name of SIGNAL_NAMES) {
      out[name] = this.channels[name].snapshot(now);
    }
    return out;
  }

  /**
   * Derived controls. Every control keeps a usable range even with no signal at
   * all, so gameplay never becomes unplayable when sensing drops out.
   */
  controls(now = Date.now()): ControlState {
    const normalized: Record<SignalName, number | null> = {
      pulse: null,
      breathingRate: null,
      hrv: null,
    };
    let liveCount = 0;

    for (const name of SIGNAL_NAMES) {
      this.channels[name].evaluate(now);
      const value = this.channels[name].control;
      normalized[name] = value;
      if (value !== null) liveCount += 1;
    }

    const liveSignalActive = liveCount > 0 && !this.forcedFallback;

    const carrier = normalized.pulse;
    const breathing = normalized.breathingRate;
    const hrv = normalized.hrv;

    return {
      // Neutral mid-range values when there is no live signal.
      carrierIntensity:
        carrier === null ? 0.55 : clamp(0.35 + carrier * 0.65, 0.35, 1),
      timingPeriodMs:
        breathing === null ? 2900 : clamp(3400 - breathing * 1200, 2200, 3400),
      modulationDrift: hrv === null ? 0.22 : clamp(0.1 + hrv * 0.75, 0.1, 0.85),
      inputMode: liveSignalActive ? "smart-spectra" : "keyboard-mouse",
      liveSignalActive,
      normalized,
    };
  }
}

export const describeValidation = (code: number): string => {
  const map: Record<number, string> = {
    0: "Camera view is good",
    1: "No face found — move into frame",
    2: "Multiple faces detected — alone in frame, please",
    3: "Face not centred",
    4: "Face size out of range — adjust distance",
    5: "Too dark — add light",
    6: "Too bright — reduce glare",
    7: "Upper chest not visible — lean back slightly",
    10: "Camera is tuning",
    11: "Frame rate too low",
    12: "Too much motion — hold still",
    13: "Face too close",
    14: "Face too far",
    15: "Face too high",
    16: "Face too low",
    17: "Look toward the camera",
  };
  return map[code] ?? `Sensing hint ${code}`;
};
