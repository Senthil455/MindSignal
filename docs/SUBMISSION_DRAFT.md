# DEV submission draft

> Copy this into a DEV post. Fill every `[...]`. Keep the required tag `#presagechallenge`.
> Delete this instruction block before publishing. Do not publish until a **real** live signal
> has been recorded — see the checklist in `../README.md`.

**Title:** MindSignal: The Last Signal — a game where your body runs the radio

**Tag:** `#presagechallenge` · `#javascript` · `#electron` · `#gamedev` · `#showdev`

---

## What I built

**MindSignal: The Last Signal** is a desktop game about restoring a dead communications network.
Five relay stations are dark, the automated control systems are gone, and the station no longer
responds to keyboards — it responds to live human signals captured through the Presage
SmartSpectra SDK.

You aim a frozen dish, time a transmission gate, and phase-lock a drifting carrier. Your pulse
sets the brightness of the transmission beam, your breathing rate sets the cadence of the timing
gate, and your HRV sets how fast the target drifts out of alignment.

It has a beginning, a middle and an end: title → consent → sensing → network map → five missions
→ final transmission → session summary.

## The creative idea

Most human-sensing demos are dashboards: a number, a chart, a confidence value. They prove the
measurement works, but they are not an experience.

The Last Signal inverts that. The numbers are not the point — the *machinery* is. The player never
sees a health score, never gets told a reading is good or bad, and is never asked to raise or
lower anything. Instead, the physical character of their signals bends a fictional system: a beam
glows, a gate accelerates, a waveform drifts. The fantasy is that the station is learning to read
a human being as a control language.

That framing also solves the SDK's honest constraints. Pulse is a 12-second average and HRV
updates slowly; neither can drive frame-by-frame motion. So each signal is mapped to a *bounded
parameter* — brightness, cadence, drift — that reads well even when it changes slowly and can
never make a puzzle unwinnable.

## How it works

Three reusable puzzles, five missions:

| Mission | Puzzle | Live signal shaping it |
|---|---|---|
| 01 The Relay | Aim the dish into the receiver arc and hold | Pulse → carrier intensity (beam brightness) |
| 02 The Echo Array | Hit a moving timing gate three times | Breathing → sweep period (2.2–3.4 s) |
| 03 The Split Frequency | Overlap two waveforms and hold | HRV → continuous phase drift |
| 04 The Interference Field | Phase-correct, then push packets | Both |
| 05 The Final Beacon | Aim, phase-lock, transmit | All three |

Every puzzle is completable with keyboard and mouse. Camera sensing is an expressive layer, not a
gate.

## SmartSpectra integration

- `@smartspectra/node-sdk` 3.5.0, official Electron split: `bindSmartSpectraIpc(window)` in the
  main process, the SDK preload bridge, and the renderer SDK that owns the camera `MediaStream`.
- Metrics requested: breathing bundle + cardio bundle.
- Field paths read: `metrics.breathing.rate[-1].value` (breaths/min),
  `metrics.cardio.pulseRate[-1].value` (bpm), `metrics.cardio.hrv[-1].rmssd` (ms).
- Events used: `streamAvailable` (local preview only), `processingStatus`, `validationStatus`
  (placement hints), `metrics`, `error`.
- Between the SDK and the game sits a signal engine: finite + plausibility validation → EMA
  smoothing → session-relative normalisation → clamping and staleness handling. It is
  framework-free and unit tested (27 tests).

**Verified live signals:** [pulse / breathing / HRV — list what actually reported on your device,
with a timestamp, and delete anything that did not]

## Signal → gameplay mapping

| Derived control | Source | Range | Effect |
|---|---|---|---|
| `carrierIntensity` | pulse | 0.35–1 | Beam brightness and dish feed pulse |
| `timingPeriodMs` | breathing | 2200–3400 ms | Sweep period of the timing gate |
| `modulationDrift` | HRV | 0.1–0.85 | Rate/amplitude of alignment drift |

Controls are labelled in-app as *derived by this app, not measurements*, with the raw SDK value
shown separately and its own status (`LIVE` / `STALE` / `WAITING`).

## Tech stack

Electron 33 · React 18 · TypeScript (strict) · Three.js · Vite · esbuild · Vitest.
No state library, no backend, no database, no AI service. All 3D geometry is procedural and all
audio is synthesised with the Web Audio API, so there are no bundled art or audio assets.

## Screenshots

[Title screen] · [Consent screen] · [Sensing setup with live values] · [Network map]
[Mission 02 mid-sweep] · [Final transmission]

## Try it

Repo: [public GitHub URL]

```bash
npm install
cp .env.example .env.local     # add SMARTSPECTRA_API_KEY
npm run dev
```

Requirements: Node ≥ 20, Windows x64 / Linux x64 / macOS Apple Silicon, a camera.
No login is required and there are no test accounts.

Testing without a camera or API key: on the consent screen choose *Continue without camera*, or in
setup choose *Use labelled demo signals*. Demo values are marked `DEMO DATA` on screen and in the
code (`source: "simulated"`). Every mission is playable either way.

## Demo video

[Link] — 2:30, showing a real live signal changing gameplay.

## Consent and Data Handling

**Camera consent.** Camera access is requested only after an explicit opt-in on a dedicated
consent screen that states the purpose, what is stored, what is transmitted, and how to stop.
Sensing never starts on launch. *Stop sensing* is available in the top bar and in Settings at all
times, and closing the window releases the camera. Declining is a first-class option: every
mission is completable with keyboard and mouse.

**What is stored.** Nothing from the camera. No frames, images, video, or signal history. Measured
values exist in renderer memory for the current session only. The only persisted data is display
settings (volume, reduced motion, telemetry preference) in `localStorage`, removable via
*Settings → Delete local data*. There is no account, profile, analytics, advertising, backend or
cloud sync.

**What leaves the device.** The SDK's own authenticated requests (API-key validation) and its
optional session telemetry. This app makes no outbound requests of its own.

**SDK telemetry (disclosed, opt-out).** Per Presage's published telemetry documentation, the SDK
may send one aggregate summary per session containing: SDK build and package origin; platform, OS,
device model, CPU architecture, binding; source kind, session outcome, number of metrics
requested; frame throughput and startup-latency counters; produced-metric counts; counts of
on-device validation states; a coarse error code on failure; and a session timestamp. It
explicitly excludes raw video, all measured metric values, file paths, prompts and free-text
errors, and carries no user or stable device identifiers. It defaults to on; MindSignal exposes a
switch in Settings and constructs the SDK with `enableTelemetry: false` when disabled.

**Retention and deletion.** Nothing survives closing the app; settings are deleted by the in-app
button.

**No medical or psychological claims.** Signals are used only as gameplay inputs. No diagnosis,
treatment, medical decision-making, emotion inference, wellness score or physiological target. No
covert or background monitoring; the preview shows what the SDK sees.

**Facial expression data is not requested** (`EXPRESSIONS` metric omitted) and no emotion
inference is implemented.

## What I'd do next

[One or two honest lines — e.g. calibrated per-device baselines, a co-op mode where two players'
signals interact, more expressive final transmission.]

---

## Pre-publish checklist

- [ ] `#presagechallenge` tag present
- [ ] Prize categories stated: **Best Overall Human-Sensing App** and
      **Best Game or Interactive Experience** (only if genuinely applicable)
- [ ] Public repo link works from a clean browser session
- [ ] Setup instructions tested from a clean clone
- [ ] Demo video is public/accessible to judges and shows a real live signal
- [ ] No API key, token or personal data in the post, screenshots or video
- [ ] Consent and Data Handling section present and accurate
- [ ] Verified-signals line filled in with what actually reported
- [ ] Agent session uploaded (optional) and made **public** if included
