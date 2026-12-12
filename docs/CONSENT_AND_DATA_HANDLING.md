# Consent and data handling

This document describes what MindSignal actually does. It is written from the implemented code
and Presage's published SDK telemetry documentation
(<https://smartspectra.presagetech.com/docs/telemetry-and-privacy/>), not from assumptions.

MindSignal is a fictional interactive experience. It is **not** a medical device and makes no
diagnosis, treatment, medical decision, emotion, attention, stress or fitness claim.

## Camera and sensing

| Question | Answer |
|---|---|
| Camera permission requested | **Yes**, only after the player presses *Enable camera and start* on the consent screen |
| Purpose | To derive pulse rate, breathing rate and HRV with the Presage SmartSpectra SDK, and convert them into three bounded game controls |
| Raw video stored by this application | **No** |
| Raw video transmitted by this application | **No** |
| Camera preview | Shown locally in the app so the player can see what the SDK sees. Never recorded |
| When sensing starts | Only after explicit consent. Never on launch |
| How sensing stops | *Stop sensing* in the top bar or Settings; closing the window; quitting the app |
| If permission is denied or unavailable | The player continues with keyboard/mouse controls; nothing is degraded in the game's solvability |

Electron grants camera permission only to the app's own bundled page
(`session.defaultSession.setPermissionRequestHandler`), and denies every other permission request.

## Signals

- **Requested from the SDK:** breathing bundle (chest breathing, abdomen breathing, breathing
  rate) and cardio bundle (pulse rate, arterial pressure trace, HRV).
- **Displayed:** pulse rate (bpm), breathing rate (breaths/min), HRV RMSSD (ms), each with a
  validity status.
- **Used to change gameplay:** all three, via derived controls (see
  [`SIGNAL_MAPPING.md`](SIGNAL_MAPPING.md)).
- **Not requested:** facial expressions, face landmarks, blinking, talking, EDA. No emotion,
  attention or psychological state is inferred from the face.
- **Derived controls** (`carrierIntensity`, `timingPeriodMs`, `modulationDrift`) are computed by
  this application and are labelled as such in the UI. They are not SDK measurements.

Measured values are held in memory for the current session only. They are never written to disk,
never persisted between runs, and never included in any outbound request by this application.

## Storage

| Data | Where | Retention | Deletion |
|---|---|---|---|
| Volume, reduced-motion, telemetry preference | `localStorage` key `mindsignal.settings.v1` | Until deleted | *Settings → Delete local data*, or clearing app data |
| Game progress, signal values, session events | Renderer memory only | Until the app closes | Closing the app |
| Camera frames or images | Not stored anywhere | — | — |
| Accounts, profiles, identifiers | None collected | — | — |

There is no database, no cloud backend, no account system, no analytics and no local cache of
measurements.

## Sharing and third parties

| Party | What is involved | Notes |
|---|---|---|
| Presage Technologies | The SmartSpectra SDK, its authenticated API and its optional session telemetry | The only third party |
| Analytics / ads / crash reporting | **None** | No such services are integrated |
| Optional AI services | **None** | The SDK's LLM `requestInsight` feature is not used |
| Cloud storage / sync | **None** | Everything runs locally |

### SmartSpectra telemetry (as published by Presage)

One aggregate summary per measurement session, sent over the SDK's authenticated, TLS-pinned
channel while a server session is active. It contains:

- SDK build (version, and a short commit for non-release builds) and package origin
- Runtime: platform, OS version, device model, CPU architecture, SDK binding
- Session shape: source kind (camera / file / custom input), outcome
  (completed / stopped / reset / error), number of metrics requested
- Performance: frame throughput counts, input frame-rate statistics, startup-latency milestones,
  flow-limiter throughput, produced-metric counts
- Quality: counts of on-device validation states, and a coarse error code on failure
- A wall-clock session timestamp

It **explicitly excludes** raw video or image frames, every measured metric value, file paths,
prompts and free-text error messages, and carries **no user or stable device identifiers**. It is
therefore not linked to a user's identity and is not used for tracking.

- **Default:** on (SDK default).
- **How to disable:** *Settings → SmartSpectra telemetry* off before starting a session; the app
  then constructs the SDK with `enableTelemetry: false` and nothing is sent.
- **Delivery:** best-effort. A summary that cannot be sent is dropped and never affects
  measurement.

### API key requests

The SDK authenticates with Presage using the developer API key from the user's own Maya/Presage
account. This is a developer credential, not personal data about the player. It is loaded at
runtime by the main process from `SMARTSPECTRA_API_KEY` or `.env.local`, passed to the renderer
through a narrow preload bridge, never bundled into built assets and never logged.

## Consent flow

1. Title screen states that this is a fictional experience, not a medical device, and that
   sensing is opt-in.
2. *How it works* explains what the signals do and that every mission is completable without a
   camera.
3. The consent screen lists purpose, storage, telemetry, what leaves the device, and how to stop,
   with three explicit choices: **Enable camera and start**, **Continue without camera**, and
   **Read data handling details**.
4. Sensing begins only after choice 3's first button. The top bar permanently shows the current
   mode (`LIVE SENSING`, `DEMO DATA`, or `KEYBOARD / MOUSE`).
5. *Stop sensing* is available in the top bar and in Settings at all times.

Consent is not bundled with any other purpose, and no consent is implied by launching the app.

## Responsible design

- No target, score or judgement is attached to pulse, breathing or HRV. The game never says a
  value is good, bad, healthy or unhealthy.
- No physiological history is retained, so no baseline profile of the player exists after exit.
- No covert or background monitoring: sensing is visibly indicated and stoppable, and the preview
  is on screen during setup.
- The simulated source is inert unless the player explicitly chooses *Use labelled demo signals*,
  is labelled `DEMO DATA` everywhere, and is never presented as SmartSpectra output.
- The 3D scene and UI avoid flashing/strobing; a reduced-motion option stops ambient particle
  drift.

## Not a medical device

Do not use MindSignal, or any value it displays, for diagnosis, treatment, triage, monitoring of
a health condition, or any medical decision. Signals are entertainment inputs only.
