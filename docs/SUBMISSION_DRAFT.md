# DEV post — final draft

> **This file is the post.** Everything between the `---` markers below is the body, ready to
> paste into DEV's editor. The lines above the first `---` are publishing metadata, not content.
>
> Before you paste: fill the remaining `[[...]]` gaps (upload link for the video, verified-live-signals
> line) and attach a cover screenshot. The repo URL is filled in and confirmed public. Every other
> claim in the body is checked against the code in this repo.
>
> **Publishing notes**
>
> - Title length is DEV-legal (63 chars). DEV allows a **maximum of 4 tags** — the line below is
>   trimmed to four. Swap `gamedev` for `showdev` if you want the broader audience; keep
>   `presagechallenge`, it is the challenge tag.
> - Set the AI disclosure level in DEV before publishing. Only you can claim `no AI`
>   (`some_ai` is right for a post you edit yourself; `fully_autonomous` if you publish mine
>   untouched).
> - Add a cover image — a frame of the live sensing screen or the final beacon. A post with a
>   cover gets noticeably more clicks in the challenge feed.
> - Do not publish until a **real** live signal has been recorded into the video. The body says
>   "verified live" and it must be true. See the checklist at the bottom.

**Title:** MindSignal: The Last Signal — a game where your body runs the radio

**Tags:** `presagechallenge` `electron` `javascript` `gamedev`

**Cover:** `[[screenshot: sensing setup with live values]]`

---

I built a game about repairing a dead communications network, and the only input device is a
human body.

Five relay stations are dark. The automated control systems are gone, and the console no longer
accepts a keyboard — it reads pulse, breathing rate and HRV from a webcam through the Presage
SmartSpectra SDK, and bends the machinery in response. You aim a frozen dish until the
transmission arc catches, time a gate that sweeps to the rhythm of your breathing, and phase-lock
a carrier that drifts according to your HRV.

It is called **MindSignal: The Last Signal**, it is a desktop app (Electron + React + Three.js),
and it is my entry for the Presage SmartSpectra Challenge, Round Two.

## The problem with most human-sensing demos

Almost every SDK demo I have seen is a dashboard: a number, a sparkline, a confidence badge. That
proves the measurement works. It does not make anyone *feel* anything, and it quietly invites the
worst reading of the technology — that the point is to extract a health metric from a stranger's
face.

So I inverted it. The player never sees a health score, never gets told a reading is good or bad,
and is never asked to raise or lower anything. There are no physiological targets anywhere in the
design. Instead the *character* of the signal drives a fictional system: a beam brightens, a gate
accelerates, a waveform drifts out of phase. The fantasy is that the station is learning to read a
person as a control language.

That framing also happens to be the honest solution to the SDK's real constraints — which is
where the interesting engineering lives.

## Slow signals, playable mechanics

Pulse from SmartSpectra is a 12-second average. HRV updates even more slowly. Neither can drive
frame-by-frame motion, and pretending otherwise produces a game that feels laggy and broken.

The fix is to map each signal to a **bounded parameter** that reads well at low update rates and
can never make a puzzle unsolvable — brightness, cadence, drift. Between the SDK and the game sits
a framework-free signal engine: validation → EMA smoothing → session-relative normalisation →
clamping and staleness handling. Here is the whole mapping, including the part most demos skip:

```ts
const carrier = normalized.pulse;
const breathing = normalized.breathingRate;
const hrv = normalized.hrv;

return {
  // Neutral mid-range values when there is no live signal.
  carrierIntensity:
    carrier === null ? 0.55 : clamp(0.35 + carrier * 0.65, 0.35, 1),
  timingPeriodMs:
    breathing === null ? 2900 : clamp(3400 - breathing * 1200, 2200, 3400),
  modulationDrift: hrv === null ? 0.22 : clamp(0.1 + hrv * 0.75, 0.1, 0.85),
  inputMode: liveSignalActive ? "smart-spectra" : "keyboard-mouse",
  liveSignalActive,
  normalized,
};
```

Three things are doing the work there:

1. **Normalise against the session, not the population.** `RollingBaseline` turns a value into
   "high or low for *this* player right now". No clinical band, no threshold that means anything
   about a person.
2. **Every control has a fallback.** When a signal is absent, stale or invalid you get `0.55` /
   `2900 ms` / `0.22` — mid-range defaults, not zeros. A dropout degrades the atmosphere, never
   the playability. This one line of design prevented an entire class of unwinnable states.
3. **Clamp at the control, not at the sensor.** The game receives a bounded parameter. A wild
   reading cannot produce wild physics.

Because the controls are bounded parameters rather than inputs, the puzzle design gets simple:
three reusable kinds, five missions, escalating combinations.

| Mission | Puzzle | Live signal shaping it |
|---|---|---|
| 01 The Relay | Aim the dish into the receiver arc and hold | Pulse → carrier intensity (beam brightness) |
| 02 The Echo Array | Hit a moving timing gate three times | Breathing → sweep period (2.2–3.4 s) |
| 03 The Split Frequency | Overlap two waveforms and hold | HRV → continuous phase drift |
| 04 The Interference Field | Phase-correct, then push packets | Both |
| 05 The Final Beacon | Aim, phase-lock, transmit | All three |

Every mission is completable with a mouse and keyboard. The camera is an expressive layer, not a
gate — which matters for consent, and also means the game survives a bad webcam.

## The integration

Electron needs a specific shape for this SDK, and getting it wrong is the most common way the
camera never starts:

- `bindSmartSpectraIpc(window)` in the **main** process — the metrics buffer and native runtime
  live there.
- The **SDK preload** is required from our own preload, which is why `sandbox: false` is set while
  keeping `contextIsolation: true` and `nodeIntegration: false`. Camera frames cross a
  `MessagePort` from renderer to main; decoded metrics come back to the renderer.
- Only the **renderer** entry is browser-safe. Importing the package root from renderer code pulls
  in a native binding and blows up the build. Everything SDK-aware lives in one module,
  `smartSpectraAdapter.ts`, so the rest of the app has never heard of Presage.

Metrics: the breathing and cardio bundles only. Fields read are
`metrics.breathing.rate[-1].value`, `metrics.cardio.pulseRate[-1].value`, and
`metrics.cardio.hrv[-1].rmssd`. Events used: `streamAvailable` (for the local preview, never
recorded), `processingStatus`, `validationStatus` (surfaced as plain placement hints — "too dark",
"move into frame"), `metrics` and `error`.

Raw values and derived values are displayed separately and labelled separately, because conflating
them is how a game starts implying a measurement it is not making. The raw number carries its own
status — `LIVE`, `STALE` or `WAITING` — and the derived control is labelled *derived by this app,
not a measurement*.

**Verified live signals:** `[[pulse / breathing / HRV — list what actually reported on your
device, with a date, and delete anything that did not]]`

## What I deliberately left out

- **Facial expression metrics.** The SDK offers them; I do not request them. Inferring emotion
  from a player's face is not a feature this game needs, and not one I want to be responsible for.
- **Head-pose aiming.** It sounds great and it does not exist in this SDK. Claiming it would be a
  lie a judge could catch in ten seconds, so aiming is mouse/arrow keys.
- **Any health score.** No wellness index, no "stress level", no advice.

## Consent and data handling

This part is not boilerplate, so here is the whole story.

**Consent.** Camera access is requested only after an explicit opt-in on a dedicated consent screen
that states the purpose, what is stored, what is transmitted and how to stop. Sensing never starts
on launch. *Stop sensing* is in the top bar and in Settings at all times, and closing the window
releases the camera. Declining is a first-class option — every mission is playable without it.

**Nothing from the camera is stored.** No frames, images, video or signal history. Measured values
exist in renderer memory for the current session only.

**Locally persisted:** display settings only — volume, reduced motion, telemetry preference — in
`localStorage`, erasable with *Settings → Delete local data*. No account, no profile, no analytics,
no ads, no backend, no cloud sync.

**What leaves the device:** the SDK's own authenticated API requests, and its optional session
telemetry. The app makes no outbound requests of its own.

**Telemetry, in full.** Per Presage's published documentation the SDK may send one aggregate
summary per session: SDK build and package origin; platform, OS, device model, CPU architecture;
source kind, session outcome, number of metrics requested; frame throughput and startup-latency
counters; produced-metric counts; counts of on-device validation states; a coarse error code on
failure; a session timestamp. It excludes raw video, all measured metric values, file paths and
free-text errors, and carries no user or stable device identifier. It defaults to on; MindSignal
surfaces a switch in Settings and constructs the SDK with `enableTelemetry: false` when it is off.

**No medical or psychological claims.** Signals are gameplay inputs. No diagnosis, treatment or
medical decision-making, no emotion inference, no wellness score, no physiological target. No
covert or background monitoring — the preview shows exactly what the SDK sees.

The full disclosure, including retention and deletion, ships in the repo at
`docs/CONSENT_AND_DATA_HANDLING.md` and in-app under *Settings → Data handling details*.

## Try it

Repo: <https://github.com/Senthil455/MindSignal>

```bash
npm install
cp .env.example .env.local     # add SMARTSPECTRA_API_KEY
npm run dev
```

Node ≥ 20, a camera, and a key from
<https://physiology.presagetech.com/auth/register>. No login, no test accounts.

**No camera or no key?** Choose *Continue without camera* on the consent screen, or *Use labelled
demo signals* in setup. Demo values are marked `DEMO DATA` on screen and tagged
`source: "simulated"` in code — they are never presented as measurements, and they are never on by
default. Every mission is playable either way.

**Video:** `docs/video/mindsignal-explainer.mp4` — 2:46. An explainer built from the repo by
`scripts/video/*` (deck rendered in Electron, app captured frame by frame, narration synthesised),
followed by footage of the game with deliberately slow aim and a station coming back online on
camera. `[[upload link]]`

A separate live-signal demo — real readings, `LIVE` in the top bar, gameplay changing with the
breathing sweep — still has to be recorded on a machine with a camera and a key. The explainer's
sensing footage is demo data and is labelled as such throughout.

## What I would do next

Per-device calibrated baselines so the first thirty seconds of a session are expressive instead of
neutral; a two-player mode where both participants' signals interact with the same relay; and a
much more theatrical final transmission, because the last beacon currently deserves better than a
progress ring.

---

## Pre-publish checklist

- [ ] `[[demo video]]` and the verified-signals line filled in
- [ ] Demo video is public, and shows a **real** live signal changing gameplay
- [ ] Title screen / consent / live sensing / network map / mission / final beacon screenshots
      captured from the running app
- [ ] Cover image set on DEV
- [ ] Four tags only, `presagechallenge` among them
- [ ] AI disclosure level set in DEV
- [ ] No API key, token or personal data in the post, screenshots or video
- [ ] Consent and Data Handling section still accurate after your last code change
- [ ] Repo is public and `git clone` + the three setup commands work from a clean shell
