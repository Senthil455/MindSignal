import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  Ema,
  RollingBaseline,
  SignalEngine,
  clamp01,
  describeValidation,
  validateReading,
} from "../src/renderer/sensing/signalEngine";
import { extractReadings, mapProcessingStatus, describeError } from "../src/renderer/sensing/smartSpectraAdapter";

describe("validateReading", () => {
  it("rejects non-finite values", () => {
    expect(validateReading("pulse", Number.NaN)).toBeTruthy();
    expect(validateReading("pulse", Number.POSITIVE_INFINITY)).toBeTruthy();
    expect(validateReading("pulse", undefined)).toBeTruthy();
    expect(validateReading("pulse", "72")).toBeTruthy();
  });

  it("rejects implausible values and accepts plausible ones", () => {
    expect(validateReading("pulse", 12)).toBeTruthy();
    expect(validateReading("pulse", 200)).toBeTruthy();
    expect(validateReading("pulse", 72)).toBeNull();
    expect(validateReading("breathingRate", 14)).toBeNull();
    expect(validateReading("hrv", 0)).toBeTruthy();
  });
});

describe("Ema", () => {
  it("seeds with the first sample then smooths", () => {
    const ema = new Ema(0.5);
    expect(ema.push(10)).toBe(10);
    expect(ema.push(20)).toBe(15);
    expect(ema.push(20)).toBe(17.5);
  });

  it("damps a single spike", () => {
    const ema = new Ema(0.2);
    ema.push(70);
    const after = ema.push(200);
    expect(after).toBeLessThan(100);
    expect(after).toBeGreaterThan(70);
  });
});

describe("RollingBaseline", () => {
  it("stays bounded in 0..1", () => {
    const baseline = new RollingBaseline(6);
    for (let i = 0; i < 40; i += 1) baseline.push(70 + Math.sin(i) * 1.5);
    expect(baseline.normalize(40)).toBe(0);
    expect(baseline.normalize(110)).toBe(1);
    expect(clamp01(baseline.normalize(70))).toBeGreaterThan(0.2);
  });

  it("returns a neutral value before any data", () => {
    const baseline = new RollingBaseline(6);
    expect(baseline.normalize(80)).toBe(0.5);
  });
});

describe("SignalEngine", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-12T10:00:00Z"));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("reports no live signal and bounded controls before any reading", () => {
    const engine = new SignalEngine();
    const controls = engine.controls();
    expect(controls.liveSignalActive).toBe(false);
    expect(controls.inputMode).toBe("keyboard-mouse");
    expect(controls.carrierIntensity).toBeGreaterThan(0);
    expect(controls.carrierIntensity).toBeLessThanOrEqual(1);
    expect(controls.timingPeriodMs).toBeGreaterThanOrEqual(2200);
    expect(controls.timingPeriodMs).toBeLessThanOrEqual(3400);
    expect(engine.snapshot().pulse?.status).toBe("waiting");
  });

  it("marks fresh readings live and produces controls inside their ranges", () => {
    const engine = new SignalEngine();
    engine.ingest({ signal: "pulse", value: 72 });
    engine.ingest({ signal: "breathingRate", value: 15 });
    engine.ingest({ signal: "hrv", value: 44 });

    const controls = engine.controls();
    expect(controls.liveSignalActive).toBe(true);
    expect(controls.inputMode).toBe("smart-spectra");
    expect(controls.carrierIntensity).toBeGreaterThanOrEqual(0.35);
    expect(controls.carrierIntensity).toBeLessThanOrEqual(1);
    expect(controls.timingPeriodMs).toBeGreaterThanOrEqual(2200);
    expect(controls.timingPeriodMs).toBeLessThanOrEqual(3400);
    expect(controls.modulationDrift).toBeGreaterThanOrEqual(0.1);
    expect(controls.modulationDrift).toBeLessThanOrEqual(0.85);
    expect(engine.snapshot().pulse?.value).toBe(72);
    expect(engine.snapshot().pulse?.source).toBe("presage");
  });

  it("goes stale after the signal stops updating, and neutralises controls", () => {
    const engine = new SignalEngine();
    engine.ingest({ signal: "pulse", value: 72 });
    expect(engine.controls().liveSignalActive).toBe(true);

    vi.advanceTimersByTime(20_000); // beyond the pulse stale window
    const controls = engine.controls();
    expect(controls.liveSignalActive).toBe(false);
    expect(controls.normalized.pulse).toBeNull();
    expect(engine.snapshot().pulse?.status).toBe("stale");
    expect(engine.snapshot().pulse?.value).toBeNull();
  });

  it("ignores an out-of-range reading but keeps the last good one until it goes stale", () => {
    const engine = new SignalEngine();
    engine.ingest({ signal: "pulse", value: 70 });
    engine.ingest({ signal: "pulse", value: 9_999 });
    expect(engine.snapshot().pulse?.value).toBe(70);
    vi.advanceTimersByTime(20_000);
    expect(engine.snapshot().pulse?.status).toBe("stale");
  });

  it("marks simulated samples with their true source", () => {
    const engine = new SignalEngine();
    engine.ingest({ signal: "pulse", value: 70, source: "simulated" });
    expect(engine.snapshot().pulse?.source).toBe("simulated");
  });

  it("honours the forced fallback switch", () => {
    const engine = new SignalEngine();
    engine.ingest({ signal: "pulse", value: 72 });
    engine.setFallback(true);
    const controls = engine.controls();
    expect(controls.liveSignalActive).toBe(false);
    expect(controls.inputMode).toBe("keyboard-mouse");
    // Controls stay usable so gameplay never locks out.
    expect(controls.carrierIntensity).toBeGreaterThan(0);
  });
});

describe("SDK adapter translation", () => {
  it("extracts the documented metric field paths", () => {
    const decoded = {
      breathing: { rate: [{ value: 13 }, { value: 14.5 }] },
      cardio: {
        pulseRate: [
          { value: 0, timestamp: 0 },
          { value: 71, confidence: 0.9, timestamp: 1200 },
        ],
        hrv: [{ rmssd: 38.2, confidence: 0.7, timestamp: 1200 }],
      },
    };
    const readings = extractReadings(decoded);
    expect(readings).toContainEqual({ signal: "breathingRate", value: 14.5 });
    expect(readings).toContainEqual({ signal: "pulse", value: 71, confidence: 0.9 });
    expect(readings).toContainEqual({ signal: "hrv", value: 38.2, confidence: 0.7 });
  });

  it("returns null values rather than inventing data", () => {
    const readings = extractReadings({});
    expect(readings.every((reading) => reading.value === null)).toBe(true);
    expect(extractReadings(undefined)).toHaveLength(3);
  });

  it("maps processing status integers to app states", () => {
    expect(mapProcessingStatus(3).state).toBe("running");
    expect(mapProcessingStatus(5).state).toBe("error");
    expect(mapProcessingStatus(1).state).toBe("stopped");
  });

  it("explains error codes without leaking SDK internals", () => {
    expect(describeError(2, "raw")).toContain("API key");
    expect(describeError(999, "fallback message")).toBe("fallback message");
  });

  it("maps validation codes to on-screen hints", () => {
    expect(describeValidation(1)).toContain("No face");
    expect(describeValidation(12)).toContain("motion");
    expect(describeValidation(999)).toContain("999");
  });
});
