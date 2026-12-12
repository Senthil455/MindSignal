# MindSignal — *The Last Signal*

**Your body. Your signal. Your world.**

A cinematic human-sensing communication-repair game for the
**Presage SmartSpectra SDK Challenge: Round Two** (`#presagechallenge`).

You are the last operator of a broken relay network. Five stations are dark, the automatic
control systems are dead, and the station no longer accepts ordinary input — it reads live
signals from your camera through the Presage SmartSpectra SDK and bends the machinery in
response.

> **Not a medical device.** No diagnosis, treatment, medical decision-making, emotion
> inference, wellness score or physiological target. Signals are used for entertainment only.
> See [`docs/CONSENT_AND_DATA_HANDLING.md`](docs/CONSENT_AND_DATA_HANDLING.md).

---

## What it is

- A **desktop game** (Electron + React + TypeScript + Three.js) with a full arc: title →
  consent → sensing → network map → five missions → final transmission → session summary.
- **Three reusable puzzles** shaped by live signals: antenna aiming (pulse-driven carrier),
  cadence gating (breathing-driven sweep), phase alignment (HRV-driven drift).
- **Bounded, validated derived controls** — the app never uses a raw measurement as a
  frame-by-frame input, and never asks the player to reach a physiological value.
- **Keyboard/mouse fallback** for every mission, plus a clearly-labelled **DEMO DATA** mode for
  judges without a camera or API key.
- **Consent-first**: camera sensing starts only after an explicit opt-in and can be stopped at
  any time. No frames, images or signal history are ever stored.

## Verified signals and mappings

| SDK metric (requested) | Field read | Unit | Used for | Game effect |
|---|---|---|---|---|
| `BREATHING_RATE` | `metrics.breathing.rate[-1].value` | breaths/min | gate cadence | Sweep period of the timing puzzle, 2.2–3.4 s |
| `PULSE_RATE` | `metrics.cardio.pulseRate[-1].value` | bpm | carrier intensity | Beam brightness / dish feed pulse |
| `HRV` (RMSSD) | `metrics.cardio.hrv[-1].rmssd` | ms | phase drift | Continuous drift rate in the alignment puzzle |

Full derivation, smoothing and clamping rules: [`docs/SIGNAL_MAPPING.md`](docs/SIGNAL_MAPPING.md).

### Verification status (read this)

The integration is written against the **published** `@smartspectra/node-sdk` (installed
version **3.5.0**) API reference and Electron guide — real entry points, real event names, real
metric field paths, real error/validation codes.

What has been verified in this repository:

- ✅ The app builds, launches in Electron, renders, and exposes the preload bridge.
- ✅ The SDK packages install on Windows x64 and the Electron IPC bridge binds at startup.
- ✅ Signal validation, smoothing, normalisation, staleness, clamping, control mapping,
  progression and mission rules are covered by 27 passing unit tests.
- ✅ Demo (simulated) signals drive the full game loop end-to-end.
- ❌ **Live measurement has not been verified here** — no SmartSpectra API key was present in
  this workspace, so no camera session was started. Until you run it with a key, treat the
  live path as *implemented but unverified*.

**First live-signal checklist** (do this before recording anything):

1. Add your key to `.env.local` (see below) and run `npm run dev`.
2. Title → Begin transmission → Enable camera and start.
3. Confirm the pill in the top bar reads **LIVE SENSING** and a value appears with status
   **LIVE** (a first reading typically takes 10–30 s; keep still, face and upper chest lit).
4. Note which signals actually report on your hardware — record it in
   `docs/SDK_INTEGRATION.md` and update the capability table in `docs/SIGNAL_MAPPING.md`.
5. If a signal never reports, delete its row from the mapping table and the UI promise. Do not
   leave a claim the SDK does not deliver on your device.

## Requirements

- Node.js **≥ 20** (developed on Node 24 LTS)
- Electron **≥ 28** (project pins `^33`)
- Windows x64 (tested build target), Linux x64/ARM64 or macOS Apple Silicon (SDK-supported
  platforms; only Windows was built here)
- A camera and a SmartSpectra API key for live sensing
- `npm install` pulls the native runtime for every platform (~hundreds of MB). That is expected.

## Setup

```bash
npm install
cp .env.example .env.local        # then paste your key into SMARTSPECTRA_API_KEY
```

Get a key at <https://physiology.presagetech.com/auth/register>. Two free months of Premium:
code `PRESAGEDEV26` on the Upgrade page (first 250 participants).

### Run

```bash
npm run dev      # Vite HMR + Electron
npm start        # production build, then launch
npm test         # 27 unit tests (signal engine, progression, missions)
npm run smoke    # launches the built app and asserts it rendered
npm run typecheck
```

### Package a desktop build (optional)

```bash
npm install --no-save electron-builder
npm run package:win     # or package:linux
```

`package.json` already contains the `extraResources` blocks the SDK documents for shipping its
native runtime with the app.

### Controls

| Action | Input |
|---|---|
| Aim / shift phase | Mouse movement |
| Fine adjust | `←` `→` or `A` `D` |
| Transmit | `Space` or the Transmit button |
| Pause | `Esc` |
| Stop sensing | Top bar → *Stop sensing*, or Settings |

## Architecture

```mermaid
flowchart LR
  Cam[Camera] --> RS[SmartSpectra renderer SDK]
  RS -- frames over MessagePort --> MS[Main process SDK]
  MS -- metrics buffer --> RS
  RS -- decodeMetrics --> AD[SDK adapter]
  AD -- SignalSample --> SE[Signal engine]
  SE -- ControlState --> GE[Game + Three.js]
  GE -- IPC narrow bridge --> MP[Main process]
```

- `src/main` — window, CSP/navigation hardening, camera permission handler, key loading,
  `bindSmartSpectraIpc`.
- `src/preload` — registers the SDK preload and exposes only `getConfig`, `quit`,
  `openExternal`. `contextIsolation: true`, `nodeIntegration: false`.
- `src/renderer/sensing` — the SDK adapter (the only code that knows SDK names), the
  framework-free signal engine, and the React hook.
- `src/renderer/game` — mission definitions, progression, audio.
- `src/renderer/screens` — the player-facing flow.

More: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md),
[`docs/SDK_INTEGRATION.md`](docs/SDK_INTEGRATION.md).

## Consent and data handling (summary)

- Camera sensing is **opt-in**, visible and stoppable. The preview shows exactly what the SDK
  sees; it is never recorded.
- **Nothing from the camera is stored or transmitted by this app.** No frames, images, video or
  signal history. Measured values live in memory for the current session only.
- **Locally stored:** display settings only (volume, reduced motion, telemetry preference) in
  `localStorage`. *Delete local data* in Settings erases them.
- **SmartSpectra telemetry:** one aggregate, identifier-free session summary per session (SDK
  build, platform, outcome, performance counters, validation-warning counts, a coarse error
  code, timestamp). No frames, no measured values, no user or device identifiers. Defaults on;
  MindSignal exposes the opt-out in Settings and passes `enableTelemetry: false` when disabled.
- **Third parties:** Presage Technologies only. No analytics, ads, AI service, backend or
  accounts.

Full disclosure: [`docs/CONSENT_AND_DATA_HANDLING.md`](docs/CONSENT_AND_DATA_HANDLING.md),
in-app under *Settings → Data handling details*.

## Video

**<https://youtu.be/2ZUkWMDLbAw>** — a 2:46 explainer: eight narration scenes on the design and
engineering, then footage of the application running, then the repo card. Source file:
`docs/video/mindsignal-explainer.mp4`. It is built from this repository by `scripts/video/*` (no
screen recorder, no editor); see [`docs/VIDEO.md`](docs/VIDEO.md). Cover and screenshots live in
`docs/media/`.

The sensing footage in it is **demo data, labelled on screen**. The challenge demo still needs a
real live-signal shot from a machine with a camera and an API key — target 2–3 minutes, shot list in
[`docs/DEMO_SCRIPT.md`](docs/DEMO_SCRIPT.md). Never present simulated values as live.

Recommended screenshots to capture from the running app: title screen, consent screen, sensing
setup with live values, the network map, Mission 02 mid-sweep, and the final transmission.

## Repository layout

```
src/main            Electron main process (security, permissions, key loading)
src/preload         contextBridge API
src/shared          IPC contracts and types
src/renderer        React app, Three.js scene, screens
src/renderer/sensing  SDK adapter, signal engine, simulated source, hook
src/renderer/game     missions, progression, audio
tests               unit tests (Vitest)
docs                integration, mapping, privacy, test plan, demo, decisions
scripts             dev runner, esbuild + vite builds, smoke check
```

## Documentation

| File | Contents |
|---|---|
| `docs/SDK_INTEGRATION.md` | Package, entry points, lifecycle, events, error codes, verified facts |
| `docs/SIGNAL_MAPPING.md` | Capability table, units, validation, smoothing, control formulas |
| `docs/CONSENT_AND_DATA_HANDLING.md` | Complete data-handling disclosure |
| `docs/ARCHITECTURE.md` | Process model, module boundaries, state machine |
| `docs/TEST_PLAN.md` | What was tested, how, and actual results |
| `docs/DEMO_SCRIPT.md` | Timed shot list for the video |
| `docs/VIDEO.md` | The built explainer video, how it is made, and what it cannot claim |
| `docs/TROUBLESHOOTING.md` | Verified symptom → cause → fix table |
| `docs/DECISIONS.md` | Engineering decision log |
| `docs/SUBMISSION_DRAFT.md` | DEV post draft in the official template |

## Known limitations

- Live SmartSpectra measurement is unverified in this workspace (no API key). See the checklist
  above.
- Only Windows x64 was built and launched here; other platforms are SDK-supported but untested
  in this repository.
- Aiming uses mouse/arrow keys. SmartSpectra does not expose a head-pose input, so no head
  tracking is claimed or implemented.
- Pulse and HRV update slowly (pulse is a 12-second average), so they modulate *visual and
  cadence* parameters rather than frame-by-frame motion. The timing and alignment puzzles are
  deliberately forgiving about this.
- Facial expression metrics are available in the SDK but are intentionally **not** requested:
  inferring emotion from a face is outside the scope of this experience.
- The demo mode is for development and for judges without a camera; it is always labelled and
  never enabled by default.

## Credits

- Presage SmartSpectra SDK — © Presage Technologies, Inc. Distributed under its own licence; not
  vendored or modified here.
- Three.js (MIT), React (MIT), Electron (MIT), Vite (MIT), esbuild (MIT), Vitest (MIT).
- All 3D geometry is generated procedurally at runtime and all audio is synthesised with the Web
  Audio API — no third-party art or audio assets are bundled.

## License

MIT for this project's source (see `LICENSE`). The SmartSpectra SDK remains under its own
licence.
