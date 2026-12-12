/**
 * Application-owned signal types.
 *
 * These are NOT SmartSpectra SDK types. The SDK adapter is the only module that
 * knows SDK field names; everything downstream speaks these types.
 */

export type SignalName = "pulse" | "breathingRate" | "hrv";

export type SignalStatus =
  | "idle"
  | "waiting"
  | "valid"
  | "stale"
  | "unavailable"
  | "error";

export type SensingState =
  | "idle"
  | "starting"
  | "running"
  | "degraded"
  | "stopped"
  | "error";

export type InputMode = "smart-spectra" | "keyboard-mouse";

export interface SignalSample {
  signal: SignalName;
  /** Raw value as reported by the SDK, or null when the SDK reported nothing usable. */
  value: number | null;
  unit: string;
  timestampMs: number;
  status: SignalStatus;
  /** SDK-provided confidence when available. Never fabricated. */
  confidence?: number;
  /** `presage` is a real SDK measurement; `simulated` is clearly-labelled demo data. */
  source: "presage" | "simulated";
  /** Human-readable reason when the sample is not usable. */
  reason?: string;
}

export interface SignalSnapshot {
  pulse?: SignalSample;
  breathingRate?: SignalSample;
  hrv?: SignalSample;
}

/**
 * Bounded, application-derived game controls. These are not physiological
 * measurements and are never displayed as such.
 */
export interface ControlState {
  /** 0..1 — drives beam brightness / carrier flux. */
  carrierIntensity: number;
  /** 2200..3400 ms — sweep period of the timing gate. */
  timingPeriodMs: number;
  /** 0..1 — amount of continuous drift in the alignment puzzle. */
  modulationDrift: number;
  inputMode: InputMode;
  /** A channel was valid within its stale window. */
  liveSignalActive: boolean;
  /** Per-signal normalized control, or null when the signal is not usable. */
  normalized: Record<SignalName, number | null>;
}

export interface ValidationHint {
  code: number;
  label: string;
  atMs: number;
}

export interface SensingDiagnostics {
  state: SensingState;
  message?: string;
  errorCode?: number;
  retryable?: boolean;
  validation?: ValidationHint;
  usingSimulatedSignals: boolean;
}
