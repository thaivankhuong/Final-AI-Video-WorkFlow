# TTS Process

Command:
`python3 scripts/generate_tts.py --date YYYY-MM-DD --voice Vietnamese_kindhearted_girl`

Behavior:
- Reads `content/scripts/daily-ai-news/YYYY-MM-DD/segments.json`
- Generates `generated/tts/YYYY-MM-DD/segment_<id>.mp3`
- Writes logs to `logs/mmx/YYYY-MM-DD/segment_<id>.log`
- Writes `voice_manifest.json`
- Skips existing files unless `--force` is used

Implementation detail:
- Because `mmx` is installed on Windows via Volta, the script converts WSL paths to Windows paths and runs `mmx` with `powershell.exe`.
