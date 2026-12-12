# SmartSpectra integration

Everything here was taken from the official documentation at
<https://smartspectra.presagetech.com/docs/nodejs> and the published package installed in
`node_modules/@smartspectra/node-sdk`. Nothing is invented.

- **Installed SDK version:** `3.5.0` (`npm view` / `package.json` of the package)
- **Package:** `@smartspectra/node-sdk`
- **Binding model:** pure FFI (koffi) against a prebuilt native C ABI runtime, shipped as
  per-platform dependency packages (`@smartspectra/node-sdk-win32-x64`, `…-darwin-arm64`,
  `…-linux-x64`, `…-linux-arm64`). No `node-gyp`, no `electron-rebuild`, no install script.
- **Supported platforms:** `darwin-arm64`, `linux-x64`, `linux-arm64`, `win32-x64`
- **Prerequisites:** Node ≥ 20, Electron ≥ 28

## Why the official Electron split is used

The package exposes five entry points:

| Entry point | Purpose | Used here |
|---|---|---|
| `@smartspectra/node-sdk` | Low-level main-process SDK (koffi, node-only) | No — would pull the FFI loader into the renderer |
| `@smartspectra/node-sdk/main` | `bindSmartSpectraIpc(window)` | Yes — `src/main/main.ts` |
| `@smartspectra/node-sdk/preload` | Preload bridge / MessagePort channel | Yes — required from `src/preload/preload.ts` |
| `@smartspectra/node-sdk/renderer` | Renderer SDK that owns the camera `MediaStream` | Yes — `src/renderer/sensing/smartSpectraAdapter.ts` (lazy import) |
| `@smartspectra/node-sdk/messages` | `decodeMetrics()` + generated protobuf classes | Yes — same file (lazy import) |

The renderer SDK is deliberate: it acquires the camera in the renderer, extracts RGBA frames
with `MediaStreamTrackProcessor` + `OffscreenCanvas`, ships them to the main process over the
SDK's private `MessagePort`, and emits the same `MediaStream` as `streamAvailable` so the app can
show a local preview. That preview is the app's trust surface — the player sees exactly what the
SDK sees, and nothing is recorded.

The low-level `@smartspectra/node-sdk` entry point is **not** imported in renderer code: it
requires the koffi FFI loader and the native runtime, which are Node-only.

## Lifecycle as implemented

```ts
// main process — once per window
bindSmartSpectraIpc(win);

// renderer — after explicit consent
const sdk = new SmartSpectraSDK({
  apiKey,                                    // injected at runtime, never bundled
  requestedMetrics: [...breathingMetrics, ...cardioMetrics],
  enableTelemetry: telemetryPreference,      // disclosed; user-toggleable
});
sdk.on("streamAvailable", (stream) => …preview…);
sdk.on("processingStatus", (status) => …lifecycle…);
sdk.on("validationStatus", (code, ts, hint) => …placement hints…);
sdk.on("metrics", (buf, ts) => decodeMetrics(buf));
sdk.on("error", (code, message, retryable) => …surfaced in the UI…);
await sdk.start();

// stop
await sdk.stop();   // releases the SDK-acquired camera
sdk.destroy();      // tears down renderer + main resources
```

Teardown also happens automatically when the window closes (`bindSmartSpectraIpc` tracks
`'closed'`). `stop()` is idempotent; the app guards against double starts with a `starting` flag.

## Events used

| Event | Payload | Use in MindSignal |
|---|---|---|
| `streamAvailable` | `MediaStream` | Local preview only; never recorded |
| `processingStatus` | `ProcessingStatus` integer | Pipeline state badge, "initialising" copy |
| `validationStatus` | `(code, timestampUs, hint)` | Human-readable placement hints ("Too dark", "Too much motion") |
| `metrics` | `(Uint8Array, timestampUs)` | Decoded into pulse / breathing / HRV samples |
| `error` | `(code, message, retryable)` | Translated to plain language and shown in the setup screen |

`accumulatedMetrics`, `insight`, `videoOutput` and `frameSentThrough` are deliberately unused.
`requestInsight` is **not** called: no LLM feature is part of this app.

## Decoded metric paths

From the official "Configuring Metrics (Node.js)" guide, and confirmed against the generated
protobuf module:

```ts
const metrics = decodeMetrics(buf);
metrics.breathing?.rate?.at(-1)?.value      // breaths / minute
metrics.cardio?.pulseRate?.at(-1)?.value    // bpm
metrics.cardio?.hrv?.at(-1)?.rmssd          // ms
```

`MeasurementWithConfidence` entries carry `confidence` and `timestamp`; `Hrv` carries
`rmssd`, `meanNn`, `sdnn`, `baevsky`, `confidence`, `stable`, `timestamp`. MindSignal reads only
`value`/`rmssd`/`confidence`, and ignores entries with a zero timestamp (a documented pattern for
"sample pending").

Verified payload shape (from the same guide):

```ts
type Cardio = {
  pulseRate?: MeasurementWithConfidence[];
  arterialPressureTrace?: MeasurementWithConfidence[];
  hrv?: Hrv[];
};
type Hrv = {
  rmssd: number; meanNn: number; sdnn: number;
  baevsky: number; timestamp: number; confidence: number; stable: boolean;
};
```

## Metric selection

Requested: `breathingMetrics` (chest breathing, abdomen breathing, breathing rate) +
`cardioMetrics` (pulse rate, arterial pressure trace, HRV).

Relevant `MetricType` integers (documented):

| Metric | Value | Requested |
|---|---|---|
| `CHEST_BREATHING` | 0 | yes (bundle) |
| `ABDOMEN_BREATHING` | 1 | yes (bundle) |
| `BREATHING_RATE` | 2 | yes (bundle) |
| `PULSE_RATE` | 15 | yes (cardio bundle) |
| `ARTERIAL_PRESSURE_TRACE` | 16 | yes (cardio bundle) |
| `HRV` | 17 | yes (cardio bundle) |
| `EXPRESSIONS` | 14 | **no** — emotion inference is out of scope |
| `FACE_LANDMARKS` | 11 | no |
| `BLINKING` / `TALKING` | 12 / 13 | no |
| `EDA_TRACE` | 10 | no |

Requesting an *Unavailable* metric (`BREATHING_AMPLITUDE` 3, `APNEA` 4,
`RESPIRATORY_LINE_LENGTH` 5, `BASELINE` 6, `INHALE_EXHALE_RATIO` 7) makes `start()` throw
`kConfigurationFailed`, so none of them are requested.

## Status and error handling

`ProcessingStatus`: `kUninitialized 0`, `kIdle 1`, `kStarting 2`, `kRunning 3`, `kStopping 4`,
`kError 5` → mapped to the app's own `SensingState` in `mapProcessingStatus()`.

`ValidationCode` → UI hint (`describeValidation()`): `0` ok, `1` no face, `2` multiple faces,
`3` not centred, `4` size out of range, `5` too dark, `6` too bright, `7` chest not visible,
`10` camera tuning, `11` frame rate too low, `12` excessive motion, `13–14` too close/far,
`15–16` too high/low, `17` face not forward.

`SmartSpectraErrorCode` → plain-English message (`describeError()`): `1` invalid state,
`2` authentication failed, `3` configuration failed, `4` credits exhausted, `5` network error,
`6` server error, `7` input unavailable (camera), `8` processing failed, `9` frame conversion,
`10` non-monotonic timestamp, `11` timestamp gap, `13` metric not authorised, `14` sustained low
frame rate.

All of these are surfaced to the player, not swallowed. The adapter never fabricates a value in
response to an error.

## Content Security Policy

The renderer SDK runs a Web Worker from a `blob:` URL, so the production CSP (injected by
`vite.config.ts`) allows `worker-src 'self' blob:` as the documentation requires. The renderer
also needs `media-src blob:` for the preview `MediaStream`.

## API key handling

- Read by the **main process** from `SMARTSPECTRA_API_KEY` or `.env.local` (`src/main/config.ts`).
- Delivered to the renderer at runtime through the preload bridge (`getConfig`), because the
  official renderer constructor requires it. It is not in any built asset, not in `VITE_*`
  variables, and is not logged.
- `.env*` files are git-ignored; `.env.example` contains a placeholder only.

## Packaging

The native closure lives in `node_modules/@smartspectra/node-sdk-<plat>-<arch>/` and must ship as
an extra resource. `package.json` already contains the documented per-OS `extraResources` blocks
(`win`/`linux`). On Windows the DLLs are resolved from the adjacent directory; on Linux the
bundled `.so` files carry `$ORIGIN` RPATHs.

## Unverified on this machine

No API key was available while building this repository, so **no live measurement session was
run here**. The following must be confirmed on your machine and then recorded in this file:

- [ ] SDK initialises and `start()` resolves
- [ ] `streamAvailable` fires and the preview shows the camera
- [ ] `processingStatus` reaches `kRunning`
- [ ] pulse rate reports (bpm)
- [ ] breathing rate reports (breaths/min)
- [ ] HRV (RMSSD, ms) reports
- [ ] `stop()` releases the camera indicator
- [ ] `destroy()` on window close leaves no orphan process

Record the tested OS, camera model, lighting conditions and which signals reported.
