import type { ReactNode } from "react";
import { Panel } from "../components/ui";
import { SIGNAL_META, SIGNAL_NAMES } from "../sensing/signalEngine";

export function TitleScreen({
  onBegin,
  onHowItWorks,
  hasApiKey,
}: {
  onBegin: () => void;
  onHowItWorks: () => void;
  hasApiKey: boolean;
}) {
  return (
    <div className="title-screen">
      <div className="title-grain" aria-hidden="true" />
      <div className="title-inner">
        <p className="eyebrow">Presage SmartSpectra SDK Challenge · Round Two</p>
        <h1 className="wordmark">
          MindSignal
          <span>The Last Signal</span>
        </h1>
        <p className="tagline">Your body. Your signal. Your world.</p>
        <p className="title-blurb">
          A communication network has gone silent. The automatic systems are dead. You are the
          last operator — and the station no longer listens to buttons. It listens to{" "}
          <em>you</em>.
        </p>

        <div className="title-actions">
          <button className="btn primary large" onClick={onBegin} autoFocus>
            Begin transmission
          </button>
          <button className="btn" onClick={onHowItWorks}>
            How it works
          </button>
        </div>

        <p className="title-footnote">
          Fictional interactive experience. Not a medical device, not a health assessment. Camera
          sensing is opt-in and can be stopped at any time.{" "}
          {hasApiKey ? "" : "No API key detected — camera sensing will be unavailable."}
        </p>
      </div>
    </div>
  );
}

export function HowItWorksScreen({
  onContinue,
  onBack,
}: {
  onContinue: () => void;
  onBack: () => void;
}) {
  return (
    <div className="screen-center">
      <div className="stack wide">
        <Panel title="How it works" subtitle="A game that runs on human signals">
          <p>
            <strong>The Last Signal</strong> is a small science-fiction game. You restore a broken
            network of relay stations by solving transmission puzzles. The twist is the control
            layer: the station reads live signals from your camera through the Presage
            SmartSpectra SDK, and those signals bend the game in real time.
          </p>
          <p>
            Nothing here grades your body. You are never asked to raise or lower your pulse, breathe
            at a prescribed rate, or reach any physiological target. The signals shape the
            <em> behaviour of the machinery</em>; success is judged only on game actions.
          </p>
        </Panel>

        <Panel title="What the signals do" subtitle="Derived controls, not measurements">
          <ul className="plain-list">
            {SIGNAL_NAMES.map((name) => (
              <li key={name}>
                <strong>{SIGNAL_META[name].label}</strong>
                <span>{SIGNAL_META[name].description}</span>
              </li>
            ))}
          </ul>
          <p className="muted">
            Every control is smoothed, clamped and bounded, so a noisy or missing reading can never
            lock you out of a puzzle. Camera conditions, lighting, movement and your device all
            affect whether a signal is obtainable.
          </p>
        </Panel>

        <Panel title="Controls and consent" subtitle="You stay in charge">
          <ul className="plain-list">
            <li>
              <strong>With camera</strong>
              <span>Opt in on the next screen. SmartSpectra measures from the camera feed.</span>
            </li>
            <li>
              <strong>Without camera</strong>
              <span>
                Every mission is completable with keyboard and mouse. The game simply becomes a
                conventional one.
              </span>
            </li>
            <li>
              <strong>Stop anytime</strong>
              <span>
                Settings has a Stop sensing button, and closing the window releases the camera.
              </span>
            </li>
          </ul>
        </Panel>

        <div className="row end">
          <button className="btn" onClick={onBack}>
            Back
          </button>
          <button className="btn primary" onClick={onContinue}>
            Continue
          </button>
        </div>
      </div>
    </div>
  );
}

export function ConsentScreen({
  onEnableCamera,
  onContinueWithoutCamera,
  onReadDetails,
  hasApiKey,
}: {
  onEnableCamera: () => void;
  onContinueWithoutCamera: () => void;
  onReadDetails: () => void;
  hasApiKey: boolean;
}) {
  return (
    <div className="screen-center">
      <div className="stack">
        <Panel title="Camera and sensing consent" subtitle="Read this before enabling sensing">
          <p>
            MindSignal can use your camera with the Presage SmartSpectra SDK to obtain supported
            human signals — pulse rate, breathing rate and heart-rate variability — and use them to
            influence fictional game mechanics.
          </p>
          <ul className="consent-list">
            <li>
              <b>Purpose</b> — camera input is processed to derive game controls. It is not used to
              diagnose, treat, assess mental state, or make any medical decision.
            </li>
            <li>
              <b>What this app stores</b> — nothing from the camera. No frames, no images, no video,
              no signal history. Only your non-sensitive display settings are saved locally.
            </li>
            <li>
              <b>SDK telemetry</b> — SmartSpectra sends one aggregate, identifier-free session
              summary per session (SDK build, platform, session outcome, performance counters,
              counts of validation warnings). It never contains frames or measured values. You can
              turn this off in Settings before starting.
            </li>
            <li>
              <b>What leaves your device</b> — only that telemetry, plus the SDK's authenticated
              requests for API-key validation. No camera frames or measured values are transmitted
              by this application.
            </li>
            <li>
              <b>Your control</b> — sensing starts only after you press the button below, and you can
              stop it at any time.
            </li>
          </ul>

          <div className="consent-actions">
            <button className="btn primary" onClick={onEnableCamera} disabled={!hasApiKey}>
              Enable camera and start
            </button>
            <button className="btn" onClick={onContinueWithoutCamera}>
              Continue without camera
            </button>
            <button className="btn ghost" onClick={onReadDetails}>
              Read data handling details
            </button>
          </div>
          {hasApiKey ? null : (
            <p className="warn-text">
              No SmartSpectra API key was found, so camera sensing cannot start. See the README
              section “Configure SmartSpectra”, or continue with keyboard and mouse.
            </p>
          )}
        </Panel>
      </div>
    </div>
  );
}

export function PrivacyScreen({ onBack }: { onBack: () => void }) {
  return (
    <div className="screen-center">
      <div className="stack wide">
        <Panel title="Data handling, in full" subtitle="Matches docs/CONSENT_AND_DATA_HANDLING.md">
          <h3>Camera</h3>
          <p>
            Camera access is requested only after you opt in. The SDK acquires the camera in the
            renderer process, extracts pixels for measurement and shows you a local preview. This
            application does not record, save, upload or share camera frames or images.
          </p>
          <h3>Signals</h3>
          <p>
            Requested metrics: breathing rate, chest/abdomen breathing traces, pulse rate, arterial
            pressure trace and HRV. This application displays pulse rate, breathing rate and HRV
            RMSSD, and converts smoothed values into three bounded game controls. Measured values
            are held in memory for the current session only and never written to disk.
          </p>
          <h3>Stored locally</h3>
          <p>
            Display settings only — volume, reduced motion and your telemetry preference — in
            localStorage. No account, no profile, no gameplay history.
          </p>
          <h3>SmartSpectra telemetry</h3>
          <p>
            Per Presage's published telemetry documentation, the SDK can send one aggregate summary
            per measurement session: SDK build and package origin, platform/OS/architecture, source
            kind, session outcome, number of metrics requested, frame throughput and latency
            counters, produced-metric counts, counts of on-device validation states, a coarse error
            code on failure, and a session timestamp. It explicitly excludes raw video, measured
            metric values, file paths, prompts and free-text errors, and carries no user or device
            identifiers. It defaults to on and can be disabled with <code>enableTelemetry: false</code>
            . MindSignal exposes that switch in Settings.
          </p>
          <h3>Third parties</h3>
          <p>
            Presage Technologies (SDK and its authenticated API) is the only third party involved.
            There is no analytics, advertising, AI service, cloud backend or account system. The app
            makes no outbound requests of its own.
          </p>
          <h3>Retention and deletion</h3>
          <p>
            Nothing is retained after the app closes. To erase the locally stored settings, use
            “Delete local data” in Settings.
          </p>
          <h3>Not a medical device</h3>
          <p>
            Signals are used for entertainment only. No diagnosis, treatment, medical
            decision-making, emotion inference or covert monitoring. Camera use is visible, consented
            and stoppable.
          </p>
        </Panel>
        <div className="row end">
          <button className="btn primary" onClick={onBack}>
            Back
          </button>
        </div>
      </div>
    </div>
  );
}

export function ScreenFrame({ children }: { children: ReactNode }) {
  return <div className="screen-center">{children}</div>;
}
