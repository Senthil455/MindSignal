import { useCallback, useEffect, useMemo, useState } from "react";
import type { AppConfig } from "@shared/contracts";
import { useSensing } from "./sensing/useSensing";
import { STATIONS, getStation } from "./game/missions";
import {
  appendEvent,
  computeSummary,
  emptySession,
  nextStation,
  type SessionState,
} from "./game/progress";
import { audio } from "./game/audio";
import { deleteLocalData, loadSettings, saveSettings, type Settings } from "./settings";
import { ConsentScreen, HowItWorksScreen, PrivacyScreen, TitleScreen } from "./screens/Onboarding";
import { SensingSetupScreen } from "./screens/SensingSetup";
import { NetworkMapScreen } from "./screens/NetworkMap";
import { MissionScreen } from "./screens/MissionScreen";
import { FinaleScreen, StationCompleteScreen, SummaryScreen } from "./screens/Finale";
import { SettingsScreen } from "./screens/SettingsScreen";
import { Pill } from "./components/ui";

type Phase =
  | "boot"
  | "title"
  | "how"
  | "consent"
  | "privacy"
  | "setup"
  | "network"
  | "mission"
  | "station-complete"
  | "finale"
  | "summary"
  | "settings";

export function App() {
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [bridgeError, setBridgeError] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>("boot");
  const [returnPhase, setReturnPhase] = useState<Phase>("consent");
  const [settings, setSettings] = useState<Settings>(() => loadSettings());
  const [session, setSession] = useState<SessionState>(emptySession);
  const [activeStationId, setActiveStationId] = useState<string | null>(null);
  const [lastDurationMs, setLastDurationMs] = useState(0);

  const effectiveConfig = useMemo(
    () => (config ? { ...config, telemetryDefault: settings.telemetry } : null),
    [config, settings.telemetry],
  );

  const sensing = useSensing(effectiveConfig);

  // ---- boot ---------------------------------------------------------------
  useEffect(() => {
    let cancelled = false;
    const bridge = window.mindSignal;
    if (!bridge) {
      setBridgeError(
        "The preload bridge is unavailable. Launch MindSignal with `npm run dev` or `npm start` so it runs inside Electron.",
      );
      setPhase("title");
      return;
    }
    bridge
      .getConfig()
      .then((value) => {
        if (cancelled) return;
        setConfig(value);
        setPhase("title");
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setBridgeError(error instanceof Error ? error.message : String(error));
        setPhase("title");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // ---- settings persistence + audio --------------------------------------
  useEffect(() => {
    saveSettings(settings);
    audio.setVolume(settings.volume);
  }, [settings]);

  useEffect(() => () => audio.dispose(), []);

  const patchSettings = useCallback((patch: Partial<Settings>) => {
    setSettings((current) => ({ ...current, ...patch }));
  }, []);

  const startAudio = useCallback(() => {
    audio.start(settings.volume);
    audio.setVolume(settings.volume);
  }, [settings.volume]);

  // ---- navigation helpers -------------------------------------------------
  const go = useCallback((next: Phase, sound: "tap" | "confirm" = "tap") => {
    audio.blip(sound);
    setPhase(next);
  }, []);

  const openSettings = useCallback(() => {
    setReturnPhase(phase);
    go("settings");
  }, [phase, go]);

  const beginConsent = useCallback(() => {
    startAudio();
    go("consent", "confirm");
  }, [startAudio, go]);

  const continueWithoutCamera = useCallback(() => {
    void sensing.stop();
    setSession((current) =>
      appendEvent({ ...current, startedAtMs: current.startedAtMs ?? Date.now() }, "fallback", "Keyboard/mouse mode"),
    );
    go("setup");
  }, [sensing, go]);

  const enableCamera = useCallback(async () => {
    startAudio();
    go("setup");
    // The setup screen's button doubles as "restart", so release any live
    // session first — the adapter refuses a second concurrent start.
    if (sensing.mode === "live") await sensing.stop();
    const ok = await sensing.startLive();
    if (ok) {
      setSession((current) =>
        appendEvent(
          { ...current, startedAtMs: current.startedAtMs ?? Date.now() },
          "sensing-start",
          "Live SmartSpectra session",
        ),
      );
    }
  }, [go, sensing, startAudio]);

  const stopSensing = useCallback(async () => {
    await sensing.stop();
    setSession((current) => appendEvent(current, "sensing-stop", "Sensing stopped by player"));
    audio.blip("tap");
  }, [sensing]);

  // ---- mission flow -------------------------------------------------------
  const startMission = useCallback(
    (stationId: string) => {
      const station = getStation(stationId);
      if (!station) return;
      setActiveStationId(stationId);
      setSession((current) =>
        appendEvent(
          { ...current, startedAtMs: current.startedAtMs ?? Date.now() },
          "mission-start",
          station.codename,
        ),
      );
      go("mission", "confirm");
    },
    [go],
  );

  const handleInteraction = useCallback(() => {
    setSession((current) => ({ ...current, interactions: current.interactions + 1 }));
  }, []);

  const handleMissionComplete = useCallback((durationMs: number) => {
    const stationId = activeStationId;
    if (!stationId) return;
    setLastDurationMs(durationMs);
    setSession((current) => {
      const restored = current.restored.includes(stationId)
        ? current.restored
        : [...current.restored, stationId];
      return appendEvent(
        {
          ...current,
          restored,
          durationsMs: { ...current.durationsMs, [stationId]: durationMs },
        },
        "mission-complete",
        stationId,
      );
    });
    setPhase("station-complete");
  }, [activeStationId]);

  const restart = useCallback(() => {
    setSession(emptySession());
    setActiveStationId(null);
    setLastDurationMs(0);
    go("network");
  }, [go]);

  const quit = useCallback(() => {
    void sensing.stop();
    void window.mindSignal?.quit();
  }, [sensing]);

  const summary = useMemo(() => computeSummary(session, Date.now()), [session]);

  const topBarVisible = phase !== "title" && phase !== "finale" && phase !== "boot";

  return (
    <div className="app-root">
      {topBarVisible ? (
        <header className="top-bar">
          <span className="top-wordmark">MIND<span>SIGNAL</span></span>
          <div className="top-meta">
            {sensing.mode === "live" ? (
              <Pill tone="live">LIVE SENSING</Pill>
            ) : sensing.mode === "simulated" ? (
              <Pill tone="demo">DEMO DATA</Pill>
            ) : (
              <Pill tone="neutral">KEYBOARD / MOUSE</Pill>
            )}
            {config?.sdkVersion ? <span className="top-version">SDK {config.sdkVersion}</span> : null}
          </div>
          <div className="top-actions">
            {sensing.mode !== "off" ? (
              <button className="btn small" onClick={() => void stopSensing()}>
                Stop sensing
              </button>
            ) : null}
            <button className="btn small" onClick={openSettings}>
              Settings
            </button>
          </div>
        </header>
      ) : null}

      {bridgeError && phase === "title" ? (
        <div className="bridge-warning">
          <strong>Running outside Electron.</strong> {bridgeError}
        </div>
      ) : null}

      <main className="app-main">
        {phase === "boot" ? (
          <div className="boot">
            <span className="eyebrow">Initialising station</span>
            <h1>MIND<span>SIGNAL</span></h1>
          </div>
        ) : null}

        {phase === "title" ? (
          <TitleScreen
            onBegin={beginConsent}
            onHowItWorks={() => go("how")}
            hasApiKey={Boolean(config?.hasApiKey)}
          />
        ) : null}

        {phase === "how" ? (
          <HowItWorksScreen onContinue={beginConsent} onBack={() => go("title")} />
        ) : null}

        {phase === "consent" ? (
          <ConsentScreen
            hasApiKey={Boolean(config?.hasApiKey)}
            onEnableCamera={() => void enableCamera()}
            onContinueWithoutCamera={continueWithoutCamera}
            onReadDetails={() => {
              setReturnPhase("consent");
              go("privacy");
            }}
          />
        ) : null}

        {phase === "privacy" ? <PrivacyScreen onBack={() => go(returnPhase)} /> : null}

        {phase === "setup" ? (
          <SensingSetupScreen
            sensing={sensing}
            onStartCamera={() => void enableCamera()}
            onUseDemo={() => {
              startAudio();
              sensing.startSimulated();
            }}
            onContinue={() => go("network", "confirm")}
            onBack={() => go("consent")}
          />
        ) : null}

        {phase === "network" ? (
          <NetworkMapScreen
            sensing={sensing}
            restored={session.restored}
            onStartMission={startMission}
            onFinale={() => go("finale", "confirm")}
            reducedMotion={settings.reducedMotion}
          />
        ) : null}

        {phase === "mission" && activeStationId ? (
          <MissionScreen
            key={activeStationId}
            station={getStation(activeStationId) ?? STATIONS[0]}
            sensing={sensing}
            reducedMotion={settings.reducedMotion}
            audio={audio}
            onInteraction={handleInteraction}
            onComplete={handleMissionComplete}
            onExit={() => go("network")}
          />
        ) : null}

        {phase === "station-complete" && activeStationId ? (
          <StationCompleteScreen
            stationId={activeStationId}
            durationMs={lastDurationMs}
            restored={session.restored}
            onContinue={() => {
              const upcoming = nextStation(session.restored);
              if (upcoming) setActiveStationId(upcoming);
              go("network");
            }}
            onFinale={() => go("finale", "confirm")}
          />
        ) : null}

        {phase === "finale" ? (
          <FinaleScreen
            sensing={sensing}
            reducedMotion={settings.reducedMotion}
            onSummary={() => go("summary")}
          />
        ) : null}

        {phase === "summary" ? (
          <SummaryScreen
            summary={summary}
            sensing={sensing}
            onRestart={restart}
            onQuit={quit}
            onStopSensing={() => void stopSensing()}
          />
        ) : null}

        {phase === "settings" ? (
          <SettingsScreen
            settings={settings}
            onChange={patchSettings}
            sensing={sensing}
            onStopSensing={() => void stopSensing()}
            onPrivacy={() => {
              setReturnPhase("settings");
              go("privacy");
            }}
            onDeleteLocalData={() => {
              deleteLocalData();
              setSettings({ volume: 0.35, reducedMotion: false, telemetry: true });
              audio.blip("confirm");
            }}
            onQuit={quit}
            onBack={() => go(returnPhase)}
          />
        ) : null}
      </main>

      {phase === "network" || phase === "setup" ? (
        <footer className="app-foot">
          <span>
            Signals are used for gameplay only — no diagnosis, no treatment, no emotion inference.
          </span>
          <span className="muted">Mission time counts from the first launch of the session.</span>
        </footer>
      ) : null}
    </div>
  );
}

