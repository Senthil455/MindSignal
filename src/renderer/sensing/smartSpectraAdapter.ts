/**
 * SmartSpectra adapter — the ONLY module that knows SDK-specific names,
 * field paths and event names.
 *
 * Integration follows the official Electron guide:
 *   renderer entry `@smartspectra/node-sdk/renderer`
 *   metrics decoding `@smartspectra/node-sdk/messages`
 *   IPC bridge       `bindSmartSpectraIpc(window)` + `@smartspectra/node-sdk/preload`
 *
 * Verified field paths (Node.js "Configuring Metrics" guide):
 *   metrics.breathing.rate[-1].value      rpm
 *   metrics.cardio.pulseRate[-1].value    bpm
 *   metrics.cardio.hrv[-1].rmssd          ms
 */
import type { AppConfig } from "@shared/contracts";
import type { SensingDiagnostics, SignalName } from "./types";
import { describeValidation } from "./signalEngine";

export interface ExtractedReading {
  signal: SignalName;
  value: number | null;
  confidence?: number;
}

export interface AdapterCallbacks {
  onReading: (reading: ExtractedReading) => void;
  onDiagnostics: (diagnostics: SensingDiagnostics) => void;
  onStream: (stream: MediaStream | null) => void;
}

/** Exported for unit tests: pulls the latest sample of each supported metric. */
export function extractReadings(decoded: unknown): ExtractedReading[] {
  const metrics = decoded as
    | {
        breathing?: { rate?: Array<{ value?: number }> };
        cardio?: {
          pulseRate?: Array<{ value?: number; confidence?: number; timestamp?: number }>;
          hrv?: Array<{ rmssd?: number; confidence?: number; timestamp?: number; stable?: boolean }>;
        };
      }
    | undefined;

  const readings: ExtractedReading[] = [];

  const lastBreathing = metrics?.breathing?.rate?.at(-1);
  readings.push({
    signal: "breathingRate",
    value: typeof lastBreathing?.value === "number" ? lastBreathing.value : null,
  });

  const pulseList = metrics?.cardio?.pulseRate ?? [];
  const lastPulse = [...pulseList].reverse().find((entry) => (entry?.timestamp ?? 0) > 0) ?? pulseList.at(-1);
  readings.push({
    signal: "pulse",
    value: typeof lastPulse?.value === "number" ? lastPulse.value : null,
    confidence: lastPulse?.confidence,
  });

  const hrvList = metrics?.cardio?.hrv ?? [];
  const lastHrv = [...hrvList].reverse().find((entry) => (entry?.timestamp ?? 0) > 0) ?? hrvList.at(-1);
  readings.push({
    signal: "hrv",
    value: typeof lastHrv?.rmssd === "number" ? lastHrv.rmssd : null,
    confidence: lastHrv?.confidence,
  });

  return readings;
}

/** Map SDK ProcessingStatus integers to our own diagnostics states. */
export function mapProcessingStatus(status: number): SensingDiagnostics {
  switch (status) {
    case 0:
      return { state: "idle", usingSimulatedSignals: false };
    case 1:
      return { state: "stopped", message: "Sensing session is idle", usingSimulatedSignals: false };
    case 2:
      return { state: "starting", message: "Starting SmartSpectra processing", usingSimulatedSignals: false };
    case 3:
      return { state: "running", message: "SmartSpectra processing", usingSimulatedSignals: false };
    case 4:
      return { state: "stopped", message: "Stopping sensing session", usingSimulatedSignals: false };
    case 5:
      return { state: "error", message: "Sensing pipeline reported an error", usingSimulatedSignals: false };
    default:
      return { state: "idle", usingSimulatedSignals: false };
  }
}

export function describeError(code: number, message: string): string {
  const map: Record<number, string> = {
    1: "The sensing session is in an invalid state. Stop and retry.",
    2: "Authentication failed — check your SmartSpectra API key.",
    3: "The SDK configuration was rejected.",
    4: "SmartSpectra credits are exhausted for this account.",
    5: "Network error while contacting SmartSpectra.",
    6: "SmartSpectra server error.",
    7: "Camera input is unavailable. Check the camera and permissions.",
    8: "SmartSpectra processing failed.",
    9: "Frame conversion failed.",
    10: "Non-monotonic frame timestamps.",
    11: "Frame timestamp gap detected.",
    13: "This metric is not authorised for your API key.",
    14: "Sustained low frame rate — close other camera apps.",
  };
  return map[code] ?? message ?? "Unknown SmartSpectra error";
}

export class SmartSpectraAdapter {
  // Typed loosely on purpose: the SDK instance is an implementation detail that
  // only this adapter touches.
  private sdk: any = null;
  private starting = false;

  get isActive(): boolean {
    return this.sdk !== null;
  }

  async start(config: AppConfig, callbacks: AdapterCallbacks): Promise<void> {
    if (this.sdk || this.starting) return;
    if (!config.apiKey) {
      callbacks.onDiagnostics({
        state: "error",
        message: "No SmartSpectra API key configured.",
        usingSimulatedSignals: false,
      });
      throw new Error("Missing SmartSpectra API key");
    }

    this.starting = true;
    callbacks.onDiagnostics({
      state: "starting",
      message: "Initialising camera and SmartSpectra",
      usingSimulatedSignals: false,
    });

    try {
      // Imported lazily so a missing native runtime cannot break app startup.
      const [{ SmartSpectraSDK, breathingMetrics, cardioMetrics }, { decodeMetrics }] =
        await Promise.all([
          import("@smartspectra/node-sdk/renderer"),
          import("@smartspectra/node-sdk/messages"),
        ]);

      const sdk = new SmartSpectraSDK({
        apiKey: config.apiKey,
        requestedMetrics: [...breathingMetrics, ...cardioMetrics],
        // Telemetry is disclosed to the player and can be turned off in Settings.
        enableTelemetry: config.telemetryDefault,
      });

      sdk.on("streamAvailable", (stream: MediaStream) => callbacks.onStream(stream));

      sdk.on("processingStatus", (status: number) => {
        callbacks.onDiagnostics(mapProcessingStatus(status));
      });

      sdk.on("validationStatus", (code: number) => {
        callbacks.onDiagnostics({
          state: "running",
          message: describeValidation(code),
          validation: { code, label: describeValidation(code), atMs: Date.now() },
          usingSimulatedSignals: false,
        });
      });

      sdk.on("metrics", (buf: Uint8Array) => {
        try {
          const decoded = decodeMetrics(buf as unknown as Uint8Array);
          for (const reading of extractReadings(decoded)) callbacks.onReading(reading);
        } catch (error) {
          console.error("[mindsignal] Failed to decode metrics", error);
        }
      });

      sdk.on("error", (code: number, message: string, retryable: boolean) => {
        callbacks.onDiagnostics({
          state: "error",
          message: describeError(code, message),
          errorCode: code,
          retryable,
          usingSimulatedSignals: false,
        });
      });

      this.sdk = sdk;
      await sdk.start();
    } catch (error) {
      this.sdk = null;
      const message = error instanceof Error ? error.message : String(error);
      callbacks.onDiagnostics({
        state: "error",
        message: `Sensing could not start: ${message}`,
        usingSimulatedSignals: false,
      });
      throw error;
    } finally {
      this.starting = false;
    }
  }

  async stop(): Promise<void> {
    const sdk = this.sdk;
    this.sdk = null;
    if (!sdk) return;
    try {
      await sdk.stop();
    } catch (error) {
      console.warn("[mindsignal] stop() failed", error);
    }
    try {
      sdk.destroy();
    } catch (error) {
      console.warn("[mindsignal] destroy() failed", error);
    }
  }
}
