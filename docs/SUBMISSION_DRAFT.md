# DEV post — final draft

> **This file is the post.** Everything between the `---` markers below is the body, ready to
> paste into DEV's editor. The lines above the first `---` are publishing metadata, not content.
>
> Before you paste: fill the one remaining `[[...]]` gap — the verified-live-signals line, which
> describes what reported on your own machine and cannot be written from here. The repo URL is
> filled in and confirmed public, the video is linked, the cover and every screenshot are in
> `docs/media/`. Every other claim in the body is checked against the code in this repo.
>
> **Publishing notes**
>
> - Title length is DEV-legal (63 chars). DEV allows a **maximum of 4 tags** — the line below is
>   trimmed to four. Swap `gamedev` for `showdev` if you want the broader audience; keep
>   `presagechallenge`, it is the challenge tag.
> - Set the AI disclosure level in DEV before publishing. Only you can claim `no AI`
>   (`some_ai` is right for a post you edit yourself; `fully_autonomous` if you publish mine
>   untouched).
> - **Images.** The cover is `docs/media/cover.png`; the six body images are the other files in
>   `docs/media/`. The body embeds them from `raw.githubusercontent.com`, which renders directly in
>   DEV's editor with no upload step — but only once those files are committed and pushed. If you
>   would rather not push them, upload each one through DEV's image button and keep the captions.
> - Either run one real session and fill the verified-signals line, or delete that line. The video
>   and the screenshots are honest about running on demo signals; a placeholder left in the post
>   would be the only inaccurate thing in it. See the checklist at the bottom.

**Title:** MindSignal: The Last Signal — a game where your body runs the radio

**Tags:** `presagechallenge` `electron` `javascript` `gamedev`

**Cover:** `docs/media/cover.png` (1000×420)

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

**Video:** <https://youtu.be/2ZUkWMDLbAw> — 2:46. Built from the repo by `scripts/video/*`: the
deck is rendered in Electron, the app footage is captured frame by frame from the real build, and
the narration is synthesised. It covers the design argument, the slow-signal problem and the
derived-control solution, the signal engine, the Electron integration, consent and data handling,
and then the game itself with the aim puzzle and a station coming back online.

The gameplay in that video runs on demo signals, labelled `DEMO DATA` in the top bar, in the
signal panel and under the derived controls — it is not presented as SmartSpectra measurement.

## Screenshots

All six are captured from the running build and are unretouched. The gameplay frames run on demo
signals, which is why the amber `DEMO DATA` pill is visible in them.

![Title screen](https://raw.githubusercontent.com/Senthil455/MindSignal/main/docs/media/screenshot-title.png)

*The title screen. It states what it is not — not a medical device, not a health assessment — before
it offers a button.*

![Consent screen](https://raw.githubusercontent.com/Senthil455/MindSignal/main/docs/media/screenshot-consent.png)

*Consent. Camera access is one opt-in among three equal choices, and "Continue without camera" is a
first-class path, not a fallback buried at the bottom.*

![Sensing setup](https://raw.githubusercontent.com/Senthil455/MindSignal/main/docs/media/screenshot-sensing-setup.png)

*Setup. Raw values and derived controls are shown in separate, separately described boxes. The
derived panel is titled "computed by this app, not measurements".*

![Network map](https://raw.githubusercontent.com/Senthil455/MindSignal/main/docs/media/screenshot-network-map.png)

*The network map. Four of five stations locked; the mission brief and objectives sit beside the live
signal panel, so the player can see what is driving the puzzle before they start it.*

![Mission 01](https://raw.githubusercontent.com/Senthil455/MindSignal/main/docs/media/screenshot-mission-01.png)

*Mission 01 mid-swing. The dish is being swung by hand, the receiver arc sits on the azimuth track
underneath, and the "LIVE DRIVE" readout names the derived control behind the beam: pulse → carrier
0.84.*

![Station restored](https://raw.githubusercontent.com/Senthil455/MindSignal/main/docs/media/screenshot-station-restored.png)

*The reward state. One station online, the next one unlocked, and no score or health summary anywhere
on the screen.*

## What I would do next

Per-device calibrated baselines so the first thirty seconds of a session are expressive instead of
neutral; a two-player mode where both participants' signals interact with the same relay; and a
much more theatrical final transmission, because the last beacon currently deserves better than a
progress ring.

---

## Pre-publish checklist

- [ ] Verified-signals line filled in from a real session
- [ ] Video link (`https://youtu.be/2ZUkWMDLbAw`) opens without a login
- [ ] Cover uploaded: `docs/media/cover.png`
- [ ] Screenshots uploaded (all in `docs/media/`): title, consent, sensing setup, network map,
      mission 01, station restored
- [ ] Four tags only, `presagechallenge` among them
- [ ] AI disclosure level set in DEV
- [ ] No API key, token or personal data in the post, screenshots or video
- [ ] Consent and Data Handling section still accurate after your last code change
- [ ] Repo is public and `git clone` + the three setup commands work from a clean shell
