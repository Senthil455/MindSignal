import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import type { StationDef, MissionTask } from "../game/missions";
import { SIGNAL_META } from "../sensing/signalEngine";
import type { SensingApi } from "../sensing/useSensing";
import { StationScene, type SceneState } from "../components/StationScene";
import { SignalPanel } from "../components/SensingPanel";
import { KeyCap, Pill } from "../components/ui";
import type { AudioEngine } from "../game/audio";

interface Runtime {
  azimuth: number;
  lockMs: number;
  sweepPhase: number;
  gatePhase: number;
  hits: number;
  playerPhase: number;
  targetPhase: number;
  alignHoldMs: number;
  flash: { tone: "ok" | "bad"; until: number } | null;
  advancing: boolean;
  clock: number;
}

const initialRuntime = (): Runtime => ({
  azimuth: 0,
  lockMs: 0,
  sweepPhase: 0,
  gatePhase: 0,
  hits: 0,
  playerPhase: 0.5,
  targetPhase: 0.5,
  alignHoldMs: 0,
  flash: null,
  advancing: false,
  clock: 0,
});

const DRIVER: Record<MissionTask["kind"], "pulse" | "breathingRate" | "hrv"> = {
  aim: "pulse",
  timing: "breathingRate",
  align: "hrv",
};

export function MissionScreen({
  station,
  sensing,
  reducedMotion,
  audio,
  onInteraction,
  onComplete,
  onExit,
}: {
  station: StationDef;
  sensing: SensingApi;
  reducedMotion: boolean;
  audio: AudioEngine;
  onInteraction: () => void;
  onComplete: (durationMs: number, interactions: number) => void;
  onExit: () => void;
}) {
  const [taskIndex, setTaskIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [result, setResult] = useState<"none" | "task-done" | "mission-done">("none");
  const [banner, setBanner] = useState<string | null>(null);
  const [, redraw] = useReducer((n: number) => n + 1, 0);

  const task = station.tasks[Math.min(taskIndex, station.tasks.length - 1)];
  const runtime = useRef<Runtime>(initialRuntime());
  const startedAt = useRef<number>(performance.now());
  const interactions = useRef(0);
  const taskElapsed = useRef(0);
  const keys = useRef<Set<string>>(new Set());

  const driver = DRIVER[task.kind];
  const driverMeta = SIGNAL_META[driver];

  // Rebuilt every render (~14 fps) so the scene receives fresh values.
  const sceneState: SceneState = {
    mode: "mission",
    azimuthDeg: runtime.current.azimuth,
    targetAzimuthDeg: task.kind === "aim" ? task.targetAzimuth : null,
    energy: sensing.controls.carrierIntensity,
    beamOn: runtime.current.lockMs > 0 || task.kind !== "aim",
    lockProgress: task.kind === "aim" ? Math.min(1, runtime.current.lockMs / task.holdMs) : 0,
    restoredCount: 0,
    activeStationIndex: station.index - 1,
    interference: station.tasks.length > 1 ? 0.35 : 0.05,
  };

  const resetTaskRuntime = useCallback(() => {
    const rt = runtime.current;
    rt.lockMs = 0;
    rt.sweepPhase = 0;
    rt.gatePhase = 0;
    rt.hits = 0;
    rt.alignHoldMs = 0;
    rt.playerPhase = 0.5;
    rt.targetPhase = 0.5;
    rt.advancing = false;
    rt.flash = null;
    taskElapsed.current = 0;
  }, []);

  // ---- keyboard -----------------------------------------------------------
  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (event.code === "Escape") {
        event.preventDefault();
        setPaused((value) => !value);
        return;
      }
      keys.current.add(event.code);
      if (event.code === "Space") {
        event.preventDefault();
        if (task.kind === "timing" && !paused && result === "none") attemptTiming();
      }
    };
    const up = (event: KeyboardEvent) => keys.current.delete(event.code);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [task, paused, result]);

  const attemptTiming = useCallback(() => {
    if (task.kind !== "timing") return;
    const rt = runtime.current;
    const distance = Math.abs(rt.sweepPhase - rt.gatePhase);
    if (distance <= task.windowFraction / 2) {
      rt.hits += 1;
      rt.flash = { tone: "ok", until: performance.now() + 380 };
      interactions.current += 1;
      onInteraction();
      audio.blip("confirm");
      if (rt.hits >= task.hits) finishTask();
    } else {
      rt.flash = { tone: "bad", until: performance.now() + 320 };
      audio.blip("deny");
    }
    redraw();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [task, onInteraction, audio]);

  const finishTask = useCallback(() => {
    if (runtime.current.advancing) return;
    runtime.current.advancing = true;
    setResult("task-done");
    setBanner(`${task.label} complete`);
    audio.blip("confirm");
  }, [task, audio]);

  // ---- pointer mapping ----------------------------------------------------
  const handlePointer = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (paused || result !== "none") return;
      const rect = event.currentTarget.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
      if (task.kind === "aim") {
        runtime.current.azimuth = -75 + ratio * 150;
        redraw();
      } else if (task.kind === "align") {
        runtime.current.playerPhase = ratio;
        redraw();
      }
    },
    [task, paused, result],
  );

  // ---- simulation loop ----------------------------------------------------
  useEffect(() => {
    if (paused || result !== "none") return;
    let raf = 0;
    let last = performance.now();
    let uiAccumulator = 0;

    const loop = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.06);
      last = now;
      const rt = runtime.current;
      const controls = sensing.controlsRef.current;
      rt.clock += dt;
      taskElapsed.current += dt;

      // Arrow keys nudge aiming; A/D nudge phase alignment.
      const left = keys.current.has("ArrowLeft") || keys.current.has("KeyA");
      const right = keys.current.has("ArrowRight") || keys.current.has("KeyD");
      if (left || right) {
        const step = dt * (task.kind === "align" ? 0.35 : 45);
        if (task.kind === "aim") rt.azimuth = clamp(rt.azimuth + (right ? step : -step), -75, 75);
        if (task.kind === "align")
          rt.playerPhase = clamp(rt.playerPhase + (right ? step : -step), 0, 1);
      }

      if (task.kind === "aim") {
        const distance = Math.abs(rt.azimuth - task.targetAzimuth);
        if (distance <= task.toleranceDeg) {
          rt.lockMs += dt * 1000;
          if (Math.floor(rt.lockMs / 250) !== Math.floor((rt.lockMs - dt * 1000) / 250)) {
            interactions.current += 1;
            onInteraction();
          }
          if (rt.lockMs >= task.holdMs) finishTask();
        } else {
          rt.lockMs = Math.max(0, rt.lockMs - dt * 900);
        }
      }

      if (task.kind === "timing") {
        // Sweep cadence is driven directly by the live breathing control.
        const periodMs = controls.timingPeriodMs;
        rt.sweepPhase += (dt * 1000) / periodMs;
        if (rt.sweepPhase > 1) rt.sweepPhase -= 1;
        rt.gatePhase = 0.5 + Math.sin(rt.clock * 0.45) * 0.3;
      }

      if (task.kind === "align") {
        // Continuous drift is driven by the live HRV control.
        const drift = controls.modulationDrift;
        rt.targetPhase = 0.5 + Math.sin(rt.clock * (0.35 + drift * 0.9)) * 0.34;
        const diff = Math.abs(rt.playerPhase - rt.targetPhase);
        if (diff <= task.tolerance) {
          rt.alignHoldMs += dt * 1000;
          if (Math.floor(rt.alignHoldMs / 300) !== Math.floor((rt.alignHoldMs - dt * 1000) / 300)) {
            interactions.current += 1;
            onInteraction();
          }
          if (rt.alignHoldMs >= task.holdMs) finishTask();
        } else {
          rt.alignHoldMs = Math.max(0, rt.alignHoldMs - dt * 700);
        }
      }

      uiAccumulator += dt;
      if (uiAccumulator > 0.07) {
        uiAccumulator = 0;
        redraw();
      }
      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [task, paused, result, finishTask, onInteraction, sensing.controlsRef]);

  // ---- task / mission advance --------------------------------------------
  useEffect(() => {
    if (result === "none") return;
    const timer = window.setTimeout(() => {
      if (result === "mission-done") return;
      if (taskIndex + 1 >= station.tasks.length) {
        setResult("mission-done");
        audio.blip("restore");
        onComplete(performance.now() - startedAt.current, interactions.current);
      } else {
        setTaskIndex((index) => index + 1);
        resetTaskRuntime();
        setBanner(null);
        setResult("none");
      }
    }, 950);
    return () => window.clearTimeout(timer);
  }, [result, taskIndex, station.tasks.length, onComplete, resetTaskRuntime, audio]);

  const rt = runtime.current;
  const liveBadge =
    sensing.mode === "simulated" ? (
      <Pill tone="demo">DEMO DATA</Pill>
    ) : sensing.controls.liveSignalActive ? (
      <Pill tone="live">LIVE SIGNAL</Pill>
    ) : (
      <Pill tone="neutral">NO LIVE SIGNAL</Pill>
    );

  const driverReadout =
    task.kind === "aim"
      ? `Pulse → carrier ${sensing.controls.carrierIntensity.toFixed(2)}`
      : task.kind === "timing"
        ? `Breathing → gate period ${(sensing.controls.timingPeriodMs / 1000).toFixed(2)} s`
        : `HRV → phase drift ${sensing.controls.modulationDrift.toFixed(2)}`;

  return (
    <div className="mission-shell">
      <div className="mission-stage" onPointerMove={handlePointer}>
        <StationScene
          state={sceneState}
          reducedMotion={reducedMotion}
          className="scene-canvas mission-scene"
        />

        <div className="mission-overlay-top">
          <div>
            <span className="eyebrow">{station.codename}</span>
            <h1>{task.label}</h1>
            <p className="mission-instruction">{task.instruction}</p>
          </div>
          <div className="mission-badges">
            {liveBadge}
            <Pill tone="neutral">{driverMeta.shortLabel} drives this phase</Pill>
          </div>
        </div>

        <div className="mission-plot">
          <span className="eyebrow">Live drive</span>
          <strong>{driverReadout}</strong>
          <small>
            {sensing.mode === "simulated"
              ? "Simulated values for demo — not SmartSpectra measurements."
              : "This value is a derived game control, not a health measurement."}
          </small>
        </div>

        {task.kind === "aim" ? (
          <div className="mission-plot right">
            <span className="eyebrow">Lock</span>
            <strong>{Math.round(Math.min(1, rt.lockMs / task.holdMs) * 100)}%</strong>
            <small>
              Azimuth {rt.azimuth.toFixed(0)}° / target {task.targetAzimuth}° · ±{task.toleranceDeg}°
            </small>
          </div>
        ) : null}

        {banner ? <div className="mission-banner">{banner}</div> : null}

        {paused ? (
          <div className="mission-pause">
            <h2>Transmission paused</h2>
            <p>Sensing keeps running; the puzzle is frozen.</p>
            <div className="row">
              <button className="btn primary" onClick={() => setPaused(false)}>
                Resume
              </button>
              <button className="btn" onClick={onExit}>
                Abandon mission
              </button>
            </div>
          </div>
        ) : null}
      </div>

      <aside className="mission-side">
        <div className="mission-side-scroll">
          <div className="task-list">
            <span className="eyebrow">Mission phases</span>
            <ol>
              {station.tasks.map((entry, index) => (
                <li
                  key={entry.label}
                  className={
                    index < taskIndex ? "done" : index === taskIndex ? "active" : ""
                  }
                >
                  <span className="task-index">{String(index + 1).padStart(2, "0")}</span>
                  <span>{entry.label}</span>
                  <span className="task-state">
                    {index < taskIndex ? "OK" : index === taskIndex ? "RUN" : "—"}
                  </span>
                </li>
              ))}
            </ol>
          </div>

          <div className="mission-controls-box">
            <span className="eyebrow">Controls</span>
            <p>
              <KeyCap>Mouse</KeyCap> aim / align · <KeyCap>←</KeyCap>
              <KeyCap>→</KeyCap> fine adjust · <KeyCap>Space</KeyCap> transmit ·{" "}
              <KeyCap>Esc</KeyCap> pause
            </p>
          </div>

          <SignalPanel sensing={sensing} showPreview={false} compact />
        </div>
      </aside>

      <div className="mission-dock">
        {task.kind === "timing" ? (
          <div className="dock-inner">
            <div className="gate-track">
              <div
                className="gate-zone"
                style={{
                  left: `${Math.max(0, (rt.gatePhase - task.windowFraction / 2)) * 100}%`,
                  width: `${task.windowFraction * 100}%`,
                }}
              />
              <div className="gate-marker" style={{ left: `${rt.sweepPhase * 100}%` }} />
              {rt.flash && rt.flash.until > performance.now() ? (
                <div className={`gate-flash ${rt.flash.tone}`} />
              ) : null}
            </div>
            <div className="dock-actions">
              <span className="hits">
                Packets {rt.hits}/{task.hits}
              </span>
              <button className="btn primary" onClick={attemptTiming}>
                Transmit <KeyCap>Space</KeyCap>
              </button>
            </div>
          </div>
        ) : null}

        {task.kind === "align" ? (
          <div className="dock-inner column">
            <svg className="waveform" viewBox="0 0 400 80" preserveAspectRatio="none" role="img" aria-label="Phase alignment">
              <path d={wave(rt.targetPhase)} className="wave-target" />
              <path d={wave(rt.playerPhase)} className="wave-player" />
            </svg>
            <div className="dock-actions">
              <span className="hits">
                Phase hold {Math.round(Math.min(1, rt.alignHoldMs / task.holdMs) * 100)}%
              </span>
              <span className="muted">Move the mouse or hold A / D to shift phase</span>
            </div>
          </div>
        ) : null}

        {task.kind === "aim" ? (
          <div className="dock-inner">
            <div className="azimuth-track">
              <div
                className="azimuth-target"
                style={{
                  left: `${((task.targetAzimuth + 75) / 150) * 100}%`,
                  width: `${((task.toleranceDeg * 2) / 150) * 100}%`,
                }}
              />
              <div
                className="azimuth-marker"
                style={{ left: `${((rt.azimuth + 75) / 150) * 100}%` }}
              />
            </div>
            <div className="dock-actions">
              <span className="hits">
                Lock {Math.round(Math.min(1, rt.lockMs / task.holdMs) * 100)}%
              </span>
              <span className="muted">Swing the dish into the amber arc</span>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

/** Builds a sine path offset by the phase value (0..1). */
function wave(phase: number): string {
  const points: string[] = [];
  for (let i = 0; i <= 40; i += 1) {
    const x = (i / 40) * 400;
    const y = 40 + Math.sin((i / 40) * Math.PI * 4 + phase * Math.PI * 2) * 26;
    points.push(`${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  return points.join(" ");
}
