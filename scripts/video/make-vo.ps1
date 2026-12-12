# Generates one WAV per narration line using the local SAPI voice.
# Run from the project root: powershell -NoProfile -File scripts/video/make-vo.ps1
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Speech

$root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$lines = Get-Content (Join-Path $PSScriptRoot "narration.json") -Raw | ConvertFrom-Json
$outDir = Join-Path $root "docs/video/build/vo"
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
$synth.SelectVoice("Microsoft David Desktop")
$synth.Rate = 0
$synth.Volume = 100

foreach ($line in $lines) {
  $path = Join-Path $outDir ($line.id + ".wav")
  $synth.SetOutputToWaveFile($path)
  $synth.Speak($line.text)
  $synth.SetOutputToNull()
  Write-Output ($line.id + " -> " + $path)
}

$synth.Dispose()
Write-Output "done"
