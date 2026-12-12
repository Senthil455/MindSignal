# Architecture

## Process model

```
┌─────────────────────────────── Electron main ───────────────────────────────┐
│ src/main/main.ts                                                            │
│  • BrowserWindow (contextIsolation, no nodeIntegration, sandbox off* )      │
│  • camera-only permission handler for our own page                          │
│  • navigation + window-open hardening, allow-listed external links          │
│  • API key loading (env or .env.local), never logged                        │
│  • bindSmartSpectraIpc(win)  ← owns one SDK instance per renderer           │
│  • IPC: getConfig / quit / openExternal                                     │
└───────────────▲───────────────────────────────────────────────┬─────────────┘
                │ narrow contextBridge API                      │ SDK MessagePort
┌───────────────┴───────────────────────────────────────────────▼─────────────┐
│ Preload (src/preload/preload.ts)                                            │
│  • requires @smartspectra/node-sdk/preload (SDK channel)                    │
│  • exposes window.mindSignal = { getConfig, quit, openExternal }            │
└───────────────▲─────────────────────────────────────────────────────────────┘
                │
┌───────────────┴───────────────────────────── Renderer (React) ──────────────┐
│ screens/  ── player flow (title → consent → setup → network → mission …)     │
│ sensing/                                                                    │
│   smartSpectraAdapter  ← ONLY module that knows SDK names/fields            │
│   signalEngine         ← framework-free validation/smoothing/mapping        │
│   simulatedSource      ← clearly labelled demo data, never default          │
│   useSensing           ← session lifecycle + polled snapshot                │
│ game/  missions, progression, synthesised audio                            │
│ components/StationScene ← Three.js scene, signal-driven visuals            │
└─────────────────────────────────────────────────────────────────────────────┘
```

\* `sandbox: false` is required so the preload can `require()` the SDK's preload bridge module.
`contextIsolation` stays `true` and `nodeIntegration` stays `false`; the renderer receives only
the four explicit bridge methods above.

## Data flow

1. The renderer SDK acquires the camera and emits `streamAvailable` → local preview only.
2. Frames are shipped by the SDK to the main process; decoded `metrics` buffers come back.
3. `smartSpectraAdapter.extractReadings()` pulls only the documented field paths
   (`breathing.rate[-1].value`, `cardio.pulseRate[-1].value`, `cardio.hrv[-1].rmssd`).
4. `SignalEngine.ingest()` validates, smooths, normalises and timestamps each channel.
5. `SignalEngine.controls()` produces bounded controls; UI polls at ~7 Hz, the mission loop reads
   `controlsRef` every animation frame.
6. The Three.js scene and HUD render the response.

Nothing in step 3–6 is persisted. The only storage in the whole app is the settings key.

## Trust boundaries

| Boundary | Rule |
|---|---|
| Renderer → main | Only the four bridge methods; no filesystem, shell or process access |
| Main → renderer | Only the API key and static config; no arbitrary IPC |
| Navigation | `will-navigate` blocked except for the bundled page; external links only via `shell.openExternal` after a host allow-list check on `https:` |
| Permissions | Camera granted for our own page only; all other permission requests denied |
| Content | Strict CSP injected into the production HTML (`worker-src blob:` for the SDK worker) |
| Secrets | Key loaded at runtime, never in built assets, never logged |

## Renderer state machine

```
boot → title → how ──┐
        └────────────┴→ consent ─┬→ privacy (returns)
                                 ├→ setup ─→ network ─→ mission ─→ station-complete ─┐
                                 └→ (without camera) setup                          │
                                                                     network ◄──────┘
network ─(all restored)→ finale ─→ summary ─→ network
any → settings → (returns)
```

Implemented as an explicit `Phase` union in `src/renderer/App.tsx`; missions are gated by
`isStationUnlocked()` in `src/renderer/game/progress.ts` (sequential unlock, no scattered
booleans).

## Mission runtime

Each mission is a list of tasks of three kinds. `MissionScreen` runs a single
`requestAnimationFrame` loop that:

- aims the dish from pointer x-position or arrow keys, granting lock progress while inside
  `targetAzimuth ± toleranceDeg` and decaying it outside;
- advances the timing sweep with period `controls.timingPeriodMs` (live breathing) and compares
  the sweep to a slowly oscillating gate;
- drifts the alignment target with `controls.modulationDrift` (live HRV) and accumulates hold time
  within tolerance.

The loop never consults a physiological value for pass/fail — only the derived control that
shapes the mechanic. HUD state is pushed to React at ~14 Hz (`redraw`) so the render loop is not
tied to React rendering.

## Three.js scene

Procedural geometry only: a lattice pylon built from tapered cylinders, a dish, an additive beam,
five receiver pylons, a targeting arc and 700 drifting particles. Signal-driven values are
interpolated inside the scene's own loop from props held in a ref, so a re-render is never needed
for smooth motion. All geometries, materials and the renderer are disposed on unmount; the canvas
resizes via `ResizeObserver`.

## Failure behaviour

| Failure | Behaviour |
|---|---|
| SDK native runtime missing | App still starts; bridge logs a warning; keyboard/mouse works |
| No API key | Consent button explains why camera sensing is unavailable; demo + fallback available |
| Camera denied / busy | Adapter surfaces SDK error 7 with plain language; setup offers retry and fallback |
| Signal lost mid-mission | Channel goes `stale`; controls fall back to neutral bounded values; mission stays playable |
| Renderer crash / main stall | SDK renderer calls reject on `sendTimeoutMs`; the UI is not left hanging |
| Window closed mid-session | `bindSmartSpectraIpc` releases the SDK instance; camera indicator clears |
