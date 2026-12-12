/**
 * Assembles the explainer + demo video.
 *
 * Inputs (produced by capture-explainer.cjs and capture-app.cjs):
 *   docs/video/build/explainer/*.png        explainer deck frames, real timings
 *   docs/video/build/explainer/timeline.json
 *   docs/video/build/explainer-schedule.json  scene/voiceover start times
 *   docs/video/build/app/*.png              captured application footage
 *   docs/video/build/app/timeline.json
 *   docs/video/build/vo/*.wav               narration, one file per line
 *
 * Output:
 *   docs/video/mindsignal-explainer.mp4     1920x1080, H.264 + AAC
 *
 * Usage: node scripts/video/build-video.mjs
 */
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "../..");
const BUILD = path.join(ROOT, "docs/video/build");
const OUT_DIR = path.join(ROOT, "docs/video");

const readJson = (file) => JSON.parse(fs.readFileSync(path.join(BUILD, file), "utf8"));
const explainerTimeline = readJson("explainer/timeline.json");
const appTimeline = readJson("app/timeline.json");
const schedule = readJson("explainer-schedule.json");

const FPS = 30;
const W = 1920;
const H = 1080;
const MAX_FRAME = 0.35;

const run = (args) => {
  console.log("ffmpeg", args.slice(0, 6).join(" "), "…");
  execFileSync("ffmpeg", args, { stdio: "inherit" });
};

/** Per-frame durations from real capture timestamps. */
function withDurations(frames) {
  return frames.map((frame, i) => {
    const next = frames[i + 1];
    const delta = next ? (next.atMs - frame.atMs) / 1000 : 0.08;
    return {
      file: frame.file,
      duration: Math.max(0.02, Math.min(delta, MAX_FRAME)),
    };
  });
}

function writeConcatList(name, dir, frames) {
  const listPath = path.join(BUILD, name);
  const body = frames
    .map((f) => `file '${path.join(dir, f.file).replace(/\\/g, "/")}'\nduration ${f.duration.toFixed(3)}`)
    .join("\n");
  fs.writeFileSync(listPath, `${body}\nfile '${path.join(dir, frames[frames.length - 1].file).replace(/\\/g, "/")}'\n`);
  return listPath;
}

function sceneOf(frame) {
  const match = /-s(\d)\.png$/.exec(frame.file);
  return match ? Number(match[1]) : null;
}

const explainerDir = path.join(BUILD, "explainer");
const appDir = path.join(BUILD, "app");

const opening = withDurations(explainerTimeline.filter((f) => sceneOf(f) !== 8));
const closing = withDurations(explainerTimeline.filter((f) => sceneOf(f) === 8));
const demo = withDurations(appTimeline);

const totalSeconds = (frames) => frames.reduce((sum, f) => sum + f.duration, 0);
const openingSeconds = totalSeconds(opening);
const demoSeconds = totalSeconds(demo);
const closingSeconds = totalSeconds(closing);

console.log(
  `durations: opening ${openingSeconds.toFixed(1)}s, demo ${demoSeconds.toFixed(1)}s, closing ${closingSeconds.toFixed(1)}s`,
);

const encode = (label, listPath, filter) => {
  const out = path.join(BUILD, `seg-${label}.mp4`);
  run([
    "-y",
    "-f", "concat",
    "-safe", "0",
    "-i", listPath,
    "-vf", filter,
    "-r", String(FPS),
    "-c:v", "libx264",
    "-preset", "medium",
    "-crf", "19",
    "-pix_fmt", "yuv420p",
    "-movflags", "+faststart",
    out,
  ]);
  return out;
};

const deckFilter = `scale=${W}:${H}:flags=lanczos,setsar=1,format=yuv420p`;
const appFilter = `scale=1728:1080:flags=lanczos,pad=${W}:${H}:96:0:color=0x04070f,setsar=1,format=yuv420p`;

const segA = encode("opening", writeConcatList("list-opening.txt", explainerDir, opening), deckFilter);
const segB = encode("demo", writeConcatList("list-demo.txt", appDir, demo), appFilter);
const segC = encode("closing", writeConcatList("list-closing.txt", explainerDir, closing), deckFilter);

const concatList = path.join(BUILD, "list-segments.txt");
fs.writeFileSync(
  concatList,
  [segA, segB, segC].map((f) => `file '${f.replace(/\\/g, "/")}'`).join("\n") + "\n",
);
const silent = path.join(BUILD, "video-silent.mp4");
run(["-y", "-f", "concat", "-safe", "0", "-i", concatList, "-c", "copy", silent]);

// ---- narration timeline ----------------------------------------------------
const sceneStart = new Map(schedule.map((s) => [s.scene, s.startMs / 1000]));
const closingStart = openingSeconds + demoSeconds;
const LEAD = 0.35;

const voiceQueue = [
  ...[1, 2, 3, 4, 5, 6, 7].map((scene) => ({
    vo: schedule.find((s) => s.scene === scene).vo,
    at: sceneStart.get(scene) + LEAD,
  })),
  { vo: "09-demo", at: openingSeconds + 0.8 },
  { vo: "08-close", at: closingStart + LEAD },
];

const voArgs = [];
const filters = [];
voiceQueue.forEach((entry, index) => {
  const wav = path.join(BUILD, "vo", `${entry.vo}.wav`);
  if (!fs.existsSync(wav)) throw new Error(`missing narration: ${wav}`);
  voArgs.push("-i", wav);
  const ms = Math.round(entry.at * 1000);
  filters.push(
    `[${index + 1}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,` +
      `adelay=${ms}|${ms}[v${index}]`,
  );
});

const totalSecondsFinal = closingStart + closingSeconds;
const mixedInputs = voiceQueue.map((_, i) => `[v${i}]`).join("");
// loudnorm resamples internally to 96 kHz, and some players treat 96 kHz AAC as
// silence, so everything is forced back to 48 kHz at the end of the chain.
const audioGraph =
  filters.join(";") +
  `;${mixedInputs}amix=inputs=${voiceQueue.length}:duration=longest:normalize=0,` +
  `alimiter=limit=0.95,loudnorm=I=-16:TP=-1.5:LRA=11,` +
  `aresample=48000,aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo[aout]`;

const finalPath = path.join(OUT_DIR, "mindsignal-explainer.mp4");
run([
  "-y",
  "-i", silent,
  ...voArgs,
  "-filter_complex", audioGraph,
  "-map", "0:v",
  "-map", "[aout]",
  "-vf", `fade=t=in:st=0:d=0.8,fade=t=out:st=${(totalSecondsFinal - 1).toFixed(2)}:d=1`,
  "-c:v", "libx264",
  "-preset", "medium",
  "-crf", "20",
  "-pix_fmt", "yuv420p",
  "-c:a", "aac",
  "-b:a", "192k",
  "-ar", "48000",
  "-ac", "2",
  "-shortest",
  "-movflags", "+faststart",
  finalPath,
]);

// ---- verify the muxed audio is actually there and playable -----------------
const probe = execFileSync("ffprobe", [
  "-v", "error",
  "-select_streams", "a:0",
  "-show_entries", "stream=codec_name,sample_rate,channels",
  "-of", "json",
  finalPath,
]);
const audio = JSON.parse(probe.toString()).streams?.[0];
if (!audio) throw new Error("no audio stream in the final file");
if (Number(audio.sample_rate) !== 48000) {
  throw new Error(`audio is ${audio.sample_rate} Hz, expected 48000 Hz`);
}
if (Number(audio.channels) !== 2) {
  throw new Error(`audio has ${audio.channels} channels, expected 2`);
}

const probeWindows = [2, 30, 60, 90, 120, 158];
for (const start of probeWindows) {
  // volumedetect reports on stderr, so the output has to be read from there.
  const probeRun = spawnSync(
    "ffmpeg",
    ["-ss", String(start), "-t", "3", "-i", finalPath, "-af", "volumedetect", "-f", "null", "-"],
    { encoding: "utf8" },
  );
  const match = /mean_volume: (-?\d+(?:\.\d+)?) dB/.exec(probeRun.stderr ?? "");
  const mean = match ? Number(match[1]) : null;
  if (mean === null || mean < -45) {
    throw new Error(`audio at ${start}s is silent or missing (mean ${mean} dB)`);
  }
}

console.log(
  `\nwrote ${finalPath} (${totalSecondsFinal.toFixed(1)}s, ${audio.codec_name} ` +
    `${audio.sample_rate} Hz ${audio.channels}ch, narration verified at ${probeWindows.length} points)`,
);
