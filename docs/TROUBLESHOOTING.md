# Troubleshooting

Entries marked ✅ were hit or verified while building this repository. Entries marked ☐ are
documented starting points from the official SDK guide — treat them as checks, not confirmed
fixes.

## Startup

| Symptom | Cause | Fix |
|---|---|---|
| ✅ `Running outside Electron` banner | Renderer opened in a plain browser | Launch with `npm run dev` or `npm start` |
| ✅ Blank window / no UI | Renderer failed to load | `npm run smoke` prints the renderer result; check `[mindsignal] Renderer failed to load` in the terminal |
| ✅ Native runtime missing | `@smartspectra/node-sdk-<plat>-<arch>` not installed | `npm install` again; confirm your platform is supported (`win32-x64`, `darwin-arm64`, `linux-x64`, `linux-arm64`) |
| ☐ `Cannot open shared object file` / `LoadLibrary failed` | Platform package present but its bundled closure is incomplete | Reinstall the platform package |
| ☐ CSP `Refused to create a worker from 'blob:…'` | CSP missing `worker-src blob:` | Already allowed in `vite.config.ts`; keep it if you edit the CSP |
| ☐ App opens but nothing responds to the camera | Preload SDK module not required | `src/preload/preload.ts` must `require("@smartspectra/node-sdk/preload")` |

## Sensing

| Symptom | Cause | Fix |
|---|---|---|
| ✅ Consent button disabled, "No SmartSpectra API key" | No key found | Put `SMARTSPECTRA_API_KEY=…` in `.env.local` or the environment, then restart |
| ☐ `Authentication failed` (error 2) | Bad or expired key | Re-copy the key from <https://physiology.presagetech.com> |
| ☐ `Credits are exhausted` (error 4) | Account credit limit | Redeem the challenge code / check your plan |
| ☐ `Camera input is unavailable` (error 7) | Permission denied, or camera busy | Close other camera apps; check Windows camera privacy settings; grant permission and retry |
| ☐ `Metric not authorised` (error 13) | Plan does not include a requested metric | Request fewer bundles in `smartSpectraAdapter.ts` |
| ✅ Camera active but no values | Normal for the first 10–30 s; the models need a stable window | Sit still, face and upper chest lit, no screen glare |
| ☐ Values flicker then stop | Excessive motion, chewing, flickering light | Hold still; avoid TVs/monitors as the light source |
| ☐ Validation says `No face found` | Out of frame / too dark | Recentre; the hint stays on screen in the setup panel |
| ✅ Signal shows `STALE` mid-mission | Measurement dropped out | Expected: controls neutralise and the puzzle stays completable; sit still to recover |
| ☐ Device readiness `blocked` | Device cannot run the configured workload | Reduce metrics requested or use another machine |

## Audio and visuals

| Symptom | Cause | Fix |
|---|---|---|
| No sound | Browsers/Electron require a gesture to start audio; volume at 0 | Audio starts on *Begin transmission*; check Settings → volume |
| Scene stutters on a low-end laptop | GPU / integrated graphics | Settings → reduce window size, or enable reduced motion; the scene has no post-processing to disable |
| Text clipped at small sizes | Window below 1024×640 | The window enforces a 1024×640 minimum |

## Build and package

| Symptom | Cause | Fix |
|---|---|---|
| `npm run package:win` does nothing useful | `electron-builder` is not installed by default | `npm install --no-save electron-builder` then retry |
| Packaged app cannot load the SDK | Native runtime not shipped | The `extraResources` blocks in `package.json` copy `@smartspectra/node-sdk-<plat>-<arch>/`; do not remove them |
| Packaged app shows a blank window | Assets referenced with absolute paths | `vite.config.ts` sets `base: "./"`; keep it |
| Tests find no test files | Vite root is `src/renderer` | Use `vitest.config.ts` (already present) rather than the Vite config |

## Privacy questions

| Question | Answer |
|---|---|
| Is my camera feed sent anywhere? | Not by this app. The SDK processes frames for measurement; Presage's telemetry excludes frames and measured values. See `docs/CONSENT_AND_DATA_HANDLING.md` |
| Where are my readings stored? | In memory only, for the current session |
| How do I turn off telemetry? | Settings → *SmartSpectra telemetry* off, then start a new sensing session |
| How do I delete local data? | Settings → *Delete local data* (removes display settings only) |
