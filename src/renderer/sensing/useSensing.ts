import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { AppConfig } from "@shared/contracts";
import { SignalEngine } from "./signalEngine";
import { SmartSpectraAdapter } from "./smartSpectraAdapter";
import { SimulatedSource } from "./simulatedSource";
import type {
  ControlState,
  SensingDiagnostics,
  SignalSnapshot,
} from "./types";

export type SensingMode = "off" | "live" | "simulated";

const IDLE_DIAGNOSTICS: SensingDiagnostics = {
  state: "idle",
  usingSimulatedSignals: false,
};

/**
 * Owns the sensing session and exposes a stable, polled view of signals and
 * derived controls. The engine itself is framework-free and unit tested.
 */
export function useSensing(config: AppConfig | null) {
  const engineRef = useRef<SignalEngine>();
  if (!engineRef.current) engineRef.current = new SignalEngine();
  const engine = engineRef.current;

  const adapterRef = useRef<SmartSpectraAdapter>();
  if (!adapterRef.current) adapterRef.current = new SmartSpectraAdapter();

  const simRef = useRef<SimulatedSource>();
  if (!simRef.current) simRef.current = new SimulatedSource();

  const [mode, setMode] = useState<SensingMode>("off");
  const [diagnostics, setDiagnostics] = useState<SensingDiagnostics>(IDLE_DIAGNOSTICS);
  const [snapshot, setSnapshot] = useState<SignalSnapshot>(() => engine.snapshot());
  const [controls, setControls] = useState<ControlState>(() => engine.controls());
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [forceFallback, setForceFallback] = useState(false);
  const [lastReadingAt, setLastReadingAt] = useState<number>(0);

  useEffect(() => {
    engine.setFallback(forceFallback);
  }, [engine, forceFallback]);

  // Poll the engine for UI. Gameplay reads `controlsRef` inside its own loop.
  const controlsRef = useRef(controls);
  useEffect(() => {
    const id = window.setInterval(() => {
      const nextControls = engine.controls();
      controlsRef.current = nextControls;
      setControls(nextControls);
      setSnapshot(engine.snapshot());
    }, 140);
    return () => window.clearInterval(id);
  }, [engine]);

  const handleReading = useCallback(
    (reading: { signal: "pulse" | "breathingRate" | "hrv"; value: number | null; confidence?: number }, source: "presage" | "simulated") => {
      engine.ingest({ ...reading, source });
      setLastReadingAt(Date.now());
    },
    [engine],
  );

  const startLive = useCallback(async () => {
    if (!config?.hasApiKey) {
      setDiagnostics({
        state: "error",
        message:
          "No SmartSpectra API key found. Add SMARTSPECTRA_API_KEY to .env.local, or continue with keyboard/mouse controls or demo signals.",
        usingSimulatedSignals: false,
      });
      return false;
    }
    setMode("live");
    try {
      await adapterRef.current!.start(config, {
        onReading: (reading) => handleReading(reading, "presage"),
        onDiagnostics: setDiagnostics,
        onStream: setStream,
      });
      setDiagnostics((prev) => ({
        ...prev,
        state: "running",
        message: prev.message ?? "Camera active — looking for a valid signal",
        usingSimulatedSignals: false,
      }));
      return true;
    } catch (error) {
      setMode("off");
      setStream(null);
      setDiagnostics({
        state: "error",
        message: `Sensing could not start: ${
          error instanceof Error ? error.message : String(error)
        }`,
        usingSimulatedSignals: false,
      });
      return false;
    }
  }, [config, handleReading]);

  const startSimulated = useCallback(() => {
    void adapterRef.current!.stop();
    setStream(null);
    engine.reset();
    setMode("simulated");
    setDiagnostics({
      state: "running",
      message: "DEMO DATA — simulated values, not SmartSpectra measurements",
      usingSimulatedSignals: true,
    });
    simRef.current!.start((reading) => handleReading(reading, "simulated"));
  }, [engine, handleReading]);

  const stop = useCallback(async () => {
    simRef.current!.stop();
    await adapterRef.current!.stop();
    setStream(null);
    setMode("off");
    engine.reset();
    setDiagnostics(IDLE_DIAGNOSTICS);
  }, [engine]);

  useEffect(() => {
    return () => {
      simRef.current?.stop();
      void adapterRef.current?.stop();
    };
  }, []);

  const toggleFallback = useCallback(() => setForceFallback((v) => !v), []);

  const value = useMemo(
    () => ({
      mode,
      diagnostics,
      snapshot,
      controls,
      controlsRef,
      stream,
      lastReadingAt,
      forceFallback,
      hasApiKey: Boolean(config?.hasApiKey),
      startLive,
      startSimulated,
      stop,
      toggleFallback,
      engine,
      simulatedElapsedMs: simRef.current?.elapsedMs ?? 0,
    }),
    [
      mode,
      diagnostics,
      snapshot,
      controls,
      stream,
      lastReadingAt,
      forceFallback,
      config,
      startLive,
      startSimulated,
      stop,
      toggleFallback,
      engine,
    ],
  );

  return value;
}

export type SensingApi = ReturnType<typeof useSensing>;
