# Auto Video AI — Master Plan + Detailed TTS/Audio Design Plan

## 0. Project Goal

Build a local automated video generation system using:

- n8n local as the workflow orchestrator.
- mmx-cli for Vietnamese TTS, image generation, and optionally music generation.
- Remotion for rendering videos with React.
- Hyperframes for AI-assisted visual/video frame generation.
- Future video repositories/tools can be added later under `tools/`.

Primary use case:

> Generate a daily video: 5 latest AI news items every day, translated and narrated in Vietnamese.

---

## 1. Architecture Decision

Because n8n is installed locally on another machine, we do not need a FastAPI Bridge in this phase.

Use this simple flow:

```text
n8n local
→ Execute Command node
→ call mmx-cli directly
→ call Remotion directly
→ call Hyperframes directly
→ save outputs into the project folders
```

Removed from this plan:

```text
FastAPI Bridge
HTTP API wrapper for mmx-cli
n8n calling localhost API to trigger mmx-cli
```

---

## 2. Main Workflow Overview

```text
Schedule Trigger in n8n
→ Fetch foreign AI news from RSS/API/websites
→ Filter top 5 important news items
→ Summarize each article
→ Translate summary into Vietnamese
→ Rewrite into a Vietnamese video script
→ Split script into short segments
→ Generate TTS per segment using mmx-cli
→ Generate images per segment using mmx-cli or Hyperframes
→ Select background music and highlight sounds
→ Build timeline.json
→ Render video using Remotion
→ Save final video and metadata
```

---

## 3. Project Structure

```text
auto-video-ai/
│
├── README.md
├── .env.example
│
├── n8n/
│   ├── workflows/
│   │   ├── daily-ai-news.json
│   │   ├── website-to-script.json
│   │   ├── script-to-tts.json
│   │   ├── generate-images.json
│   │   └── render-video.json
│   │
│   ├── templates/
│   │   ├── daily-5-ai-news.template.json
│   │   ├── foreign-news-summary.template.json
│   │   └── website-to-video-script.template.json
│   │
│   └── credentials-notes.md
│
├── tools/
│   ├── remotion/
│   │   ├── README.md
│   │   └── repo-url.txt
│   │
│   ├── hyperframes/
│   │   ├── README.md
│   │   └── repo-url.txt
│   │
│   └── future-video-tools/
│       └── README.md
│
├── content/
│   ├── scripts/
│   │   ├── daily-ai-news/
│   │   ├── website-summary/
│   │   └── buddhist-stories/
│   │
│   ├── prompts/
│   │   ├── news-to-script.md
│   │   ├── translate-to-vietnamese.md
│   │   ├── split-script-to-segments.md
│   │   ├── image-prompt-generator.md
│   │   ├── video-timeline-generator.md
│   │   └── audio-design-generator.md
│   │
│   └── templates/
│       ├── daily-5-ai-news.md
│       ├── short-video-60s.md
│       └── youtube-video-3min.md
│
├── assets/
│   ├── music/
│   │   ├── background/
│   │   │   ├── tech/
│   │   │   ├── calm/
│   │   │   ├── emotional/
│   │   │   ├── cinematic/
│   │   │   └── news/
│   │   │
│   │   ├── highlight/
│   │   │   ├── impact/
│   │   │   ├── chime/
│   │   │   ├── boom/
│   │   │   └── notification/
│   │   │
│   │   ├── transition/
│   │   │   ├── whoosh/
│   │   │   ├── swipe/
│   │   │   ├── click/
│   │   │   └── digital/
│   │   │
│   │   └── ambient/
│   │       ├── nature/
│   │       ├── temple/
│   │       ├── city/
│   │       └── digital/
│   │
│   ├── sfx/
│   ├── fonts/
│   ├── logos/
│   └── stock/
│       ├── images/
│       └── videos/
│
├── generated/
│   ├── tts/
│   ├── images/
│   ├── subtitles/
│   ├── thumbnails/
│   └── audio-mix/
│
├── output/
│   ├── videos/
│   │   ├── daily-ai-news/
│   │   ├── shorts/
│   │   └── youtube/
│   │
│   └── exports/
│       ├── upload-ready/
│       └── archive/
│
├── logs/
│   ├── n8n/
│   ├── mmx/
│   ├── remotion/
│   ├── hyperframes/
│   └── errors/
│
└── docs/
    ├── architecture.md
    ├── workflow.md
    ├── naming-convention.md
    ├── daily-ai-news-process.md
    ├── tts-process.md
    ├── audio-design-process.md
    ├── music-process.md
    ├── image-generation-process.md
    ├── remotion-process.md
    └── hyperframes-process.md
```

---

## 4. Tool Locations

### Remotion

Store the freshly cloned upstream Remotion repository under:

```text
video-repos/remotion/
```

Keep the workflow-specific local render app under:

```text
tools/remotion/
```

Source:

```text
https://github.com/remotion-dev/remotion
```

### Hyperframes

Store the freshly cloned upstream Hyperframes repository under:

```text
video-repos/hyperframes/
```

Keep any future project-specific integration layer under:

```text
tools/hyperframes/
```

Source:

```text
https://github.com/heygen-com/hyperframes
```

### Future video tools

```text
tools/future-video-tools/
```

Example:

```text
tools/future-video-tools/openmontage/
tools/future-video-tools/comfyui-video/
tools/future-video-tools/another-video-engine/
```

---

## 5. Naming Convention

Use date-based folders for every generated video job.

Example:

```text
content/scripts/daily-ai-news/2026-04-29/
generated/tts/2026-04-29/
generated/images/2026-04-29/
generated/subtitles/2026-04-29/
generated/audio-mix/2026-04-29/
output/videos/daily-ai-news/2026-04-29/
```

Recommended files:

```text
raw-news.json
translated-news.json
script.md
segments.json
timeline.json
audio-design.json
segment_001.mp3
segment_002.mp3
segment_003.mp3
news_001.png
news_002.png
subtitles.srt
final_mix.wav
final.mp4
metadata.json
```

---

# Part 2 — Detailed TTS and Audio Design Plan

## 6. Audio Philosophy

A professional video should not only have TTS.

A good video needs multiple audio layers:

```text
TTS / Voice Over
+ Background Music
+ Highlight Sounds
+ Transition SFX
+ Ambient Sound
+ Silence / Pause
+ Fade in / Fade out
+ Audio Ducking
```

Main principle:

```text
TTS is the main character.
Background music creates emotion.
Highlight sounds guide attention.
Transition sounds create movement.
Silence creates breathing room.
```

---

## 7. Audio Layers

### 7.1 Layer 1 — TTS / Voice Over

TTS is the main narration.

Do not generate one long TTS file for the whole video.

Generate one audio file per segment:

```text
generated/tts/2026-04-29/segment_001.mp3
generated/tts/2026-04-29/segment_002.mp3
generated/tts/2026-04-29/segment_003.mp3
```

Benefits:

```text
- Easier to align with video scenes.
- Easier to fix one wrong segment.
- Easier to create subtitles.
- Easier to highlight text.
- Easier to add pause after each sentence.
- Easier to sync images and sound effects.
```

Recommended segment length:

```text
1–2 sentences per segment
3–8 seconds per segment
```

---

### 7.2 Layer 2 — Background Music

Background music creates the emotional tone.

Examples:

```text
AI news video:
- tech
- modern
- light digital
- energetic but not too loud

Buddhist story:
- calm
- meditative
- soft piano
- temple ambient

Emotional story:
- piano
- strings
- warm cinematic
```

Background music should not compete with TTS.

Recommended volume logic:

```text
When TTS is speaking:
- background music should be low.

When there is no TTS:
- background music can rise slightly.
```

Recommended starting points:

```text
TTS volume: normal / clear / front layer
BGM during TTS: around -25dB to -18dB
BGM during pauses: around -16dB to -12dB
```

This technique is called:

```text
audio ducking
```

---

### 7.3 Layer 3 — Highlight Sounds

Highlight sounds are used to emphasize important ideas.

Examples:

```text
- soft hit
- chime
- impact
- short boom
- pulse
- notification
- shimmer
```

Use highlight sounds at:

```text
- video intro
- important news point
- surprising fact
- major transition
- final conclusion
- call to action
```

Avoid overusing them.

Recommended rule:

```text
For a 60-second video, use only 3–6 highlight sounds.
```

---

### 7.4 Layer 4 — Transition SFX

Transition SFX are used when switching scenes.

Examples:

```text
- whoosh
- swipe
- click
- digital transition
- soft riser
- light pop
```

Use transition sounds when:

```text
- News 1 changes to News 2.
- Image 1 changes to Image 2.
- Intro changes to main content.
- Main content changes to outro.
```

Recommended timing:

```text
Play the transition sound 100–300ms before the visual scene changes.
```

---

### 7.5 Layer 5 — Ambient Sound

Ambient sound adds atmosphere.

Examples:

```text
AI news:
- subtle digital ambience

Buddhist video:
- soft bell
- wind
- birds
- temple ambience

Story video:
- rain
- forest
- city distance
```

Ambient sound must be very low.

It should be felt, not noticed.

---

### 7.6 Layer 6 — Silence / Pause

Silence is part of professional editing.

Do not make TTS speak continuously without breathing space.

Recommended pauses:

```text
After normal sentence:
- 400ms to 700ms

After important idea:
- 700ms to 1000ms

After section transition:
- 1000ms to 1500ms

Before final conclusion:
- around 1000ms
```

Example:

```text
“Nhưng điều quan trọng nhất không phải là AI mạnh hơn...”
pause 700ms
“Mà là con người có kịp thích nghi hay không.”
```

---

## 8. Audio Design Workflow

### Step 1 — Create the script

The script should be written in Vietnamese.

### Step 2 — Split script into segments

Expected file:

```text
content/scripts/daily-ai-news/2026-04-29/segments.json
```

Example:

```json
{
  "segments": [
    {
      "id": "001",
      "text": "Hôm nay, thế giới AI có năm tin tức rất đáng chú ý.",
      "emotion": "intro",
      "needHighlight": true,
      "pauseAfterMs": 700
    },
    {
      "id": "002",
      "text": "Tin đầu tiên đến từ một công ty AI lớn tại Mỹ.",
      "emotion": "news",
      "needHighlight": false,
      "pauseAfterMs": 600
    }
  ]
}
```

### Step 3 — Generate TTS per segment

Use mmx-cli from n8n Execute Command.

Example command:

```powershell
mmx speech synthesize `
  --text "Hôm nay, thế giới AI có năm tin tức rất đáng chú ý." `
  --voice "your-vietnamese-voice" `
  --out ".\generated\tts\2026-04-29\segment_001.mp3"
```

If the command uses a different syntax on the target machine, run:

```powershell
mmx speech synthesize --help
mmx speech voices
```

### Step 4 — Measure duration of each TTS file

Use ffprobe to get audio duration.

Example:

```powershell
ffprobe -v error -show_entries format=duration -of default=nw=1:nk=1 ".\generated\tts\2026-04-29\segment_001.mp3"
```

Store duration in:

```text
content/scripts/daily-ai-news/2026-04-29/timeline.json
```

### Step 5 — Build audio-design.json

Expected file:

```text
content/scripts/daily-ai-news/2026-04-29/audio-design.json
```

Example:

```json
{
  "backgroundMusic": {
    "mood": "tech",
    "path": "assets/music/background/tech/bg_001.mp3",
    "volumeWhenVoiceDb": -22,
    "volumeWhenNoVoiceDb": -14,
    "fadeInMs": 1000,
    "fadeOutMs": 1500
  },
  "highlightPolicy": {
    "enabled": true,
    "maxPerMinute": 6,
    "defaultVolumeDb": -12
  },
  "transitionPolicy": {
    "enabled": true,
    "defaultVolumeDb": -16,
    "playBeforeSceneChangeMs": 200
  }
}
```

### Step 6 — Generate timeline.json

Expected file:

```text
content/scripts/daily-ai-news/2026-04-29/timeline.json
```

Example:

```json
{
  "videoId": "daily-ai-news-2026-04-29",
  "title": "5 tin AI mới nhất hôm nay",
  "language": "vi",
  "format": "short",
  "audio": {
    "backgroundMusic": {
      "path": "assets/music/background/tech/bg_001.mp3",
      "volumeWhenVoiceDb": -22,
      "volumeWhenNoVoiceDb": -14,
      "fadeInMs": 1000,
      "fadeOutMs": 1500
    },
    "segments": [
      {
        "id": "001",
        "text": "Hôm nay, thế giới AI có năm tin tức rất đáng chú ý.",
        "ttsPath": "generated/tts/2026-04-29/segment_001.mp3",
        "startMs": 2000,
        "durationMs": 4200,
        "pauseAfterMs": 700,
        "needHighlight": true,
        "sfx": [
          {
            "type": "highlight",
            "path": "assets/music/highlight/impact/soft_hit_001.mp3",
            "atMs": 2000,
            "volumeDb": -12
          }
        ]
      }
    ]
  },
  "output": {
    "videoPath": "output/videos/daily-ai-news/2026-04-29/final.mp4",
    "metadataPath": "output/videos/daily-ai-news/2026-04-29/metadata.json"
  }
}
```

---

## 9. n8n Workflow for TTS and Audio

Workflow name:

```text
script-to-tts-and-audio-design
```

Nodes:

```text
Manual Trigger or Execute Workflow Trigger
→ Read segments.json
→ Split In Batches
→ Execute Command: mmx speech synthesize
→ Execute Command: ffprobe duration
→ Merge results
→ Generate audio-design.json
→ Generate timeline.json
→ Save files
```

Execute Command example for TTS:

```powershell
mmx speech synthesize --text "{{$json.text}}" --voice "your-vietnamese-voice" --out ".\generated\tts\{{$json.date}}\segment_{{$json.id}}.mp3"
```

Execute Command example for duration:

```powershell
ffprobe -v error -show_entries format=duration -of default=nw=1:nk=1 ".\generated\tts\{{$json.date}}\segment_{{$json.id}}.mp3"
```

---

## 10. Audio Rules for Automated Video

### Rule 1 — Always keep TTS clear

```text
TTS must be louder and clearer than all other audio layers.
```

### Rule 2 — Use background music lightly

```text
Background music should support the mood, not steal attention.
```

### Rule 3 — Use highlight sounds only for important moments

```text
Do not add highlight sounds to every sentence.
```

### Rule 4 — Use transition sounds between scenes

```text
Transition sounds should match visual changes.
```

### Rule 5 — Add silence intentionally

```text
Pause after important ideas.
```

### Rule 6 — Use fade in and fade out

```text
BGM should fade in at the start and fade out at the end.
```

### Rule 7 — Use ducking

```text
Lower background music when TTS is speaking.
```

---

## 11. Remotion Audio Implementation Notes

Remotion should read:

```text
timeline.json
audio-design.json
generated/tts/*
assets/music/*
```

Remotion should render:

```text
- TTS segments at exact startMs.
- Background music across the whole video.
- Highlight SFX at defined atMs.
- Transition SFX before scene changes.
- Subtitle text synced with each segment.
```

Recommended Remotion components:

```text
src/components/audio/VoiceTrack.tsx
src/components/audio/BackgroundMusic.tsx
src/components/audio/SfxTrack.tsx
src/components/audio/AudioDucking.tsx
src/components/subtitle/Subtitle.tsx
```

---

## 12. Codex Implementation Tasks

### Phase 1 — Create folders and docs

```text
1. Create the project folder structure.
2. Create README.md.
3. Create docs/workflow.md.
4. Create docs/tts-process.md.
5. Create docs/audio-design-process.md.
6. Create sample files for segments.json, audio-design.json, and timeline.json.
```

### Phase 2 — n8n workflow templates

```text
1. Create n8n workflow placeholder: daily-ai-news.json.
2. Create n8n workflow placeholder: script-to-tts.json.
3. Create n8n workflow placeholder: render-video.json.
4. Add comments explaining where Execute Command nodes should run mmx-cli.
```

### Phase 3 — TTS generation

```text
1. Read segments.json.
2. Generate one TTS file per segment.
3. Save output under generated/tts/YYYY-MM-DD/.
4. Log each command output under logs/mmx/.
5. Skip regeneration if the segment audio already exists unless force=true.
```

### Phase 4 — Audio duration and timeline

```text
1. Use ffprobe to read each segment duration.
2. Calculate startMs for each segment.
3. Add pauseAfterMs after each segment.
4. Build timeline.json.
5. Validate that every audio file exists.
```

### Phase 5 — Audio design

```text
1. Select background music based on video mood.
2. Add highlight SFX when needHighlight=true.
3. Add transition SFX between major segments.
4. Generate audio-design.json.
5. Store all selected audio asset paths.
```

### Phase 6 — Remotion integration

```text
1. Create Remotion composition for daily AI news.
2. Read timeline.json.
3. Render TTS segments.
4. Render background music.
5. Render SFX.
6. Render subtitles.
7. Export final.mp4.
```

### Phase 7 — Final output

```text
1. Save final video under output/videos/daily-ai-news/YYYY-MM-DD/final.mp4.
2. Save metadata.json.
3. Save render logs.
4. Create upload-ready copy if needed.
```

---

## 13. Example Daily Video Folder

```text
content/scripts/daily-ai-news/2026-04-29/
│
├── raw-news.json
├── translated-news.json
├── script.md
├── segments.json
├── audio-design.json
└── timeline.json

generated/tts/2026-04-29/
│
├── segment_001.mp3
├── segment_002.mp3
├── segment_003.mp3
└── voice_manifest.json

generated/images/2026-04-29/
│
├── news_001.png
├── news_002.png
└── news_003.png

generated/audio-mix/2026-04-29/
│
├── voice_only.wav
├── bgm_only.wav
├── sfx_only.wav
├── final_mix.wav
└── final_mix.mp3

output/videos/daily-ai-news/2026-04-29/
│
├── final.mp4
├── final-with-subtitle.mp4
└── metadata.json
```

---

## 14. Minimal First Version

Do not build everything at once.

Version 1 should only do this:

```text
1. Use an existing segments.json file.
2. Generate TTS per segment.
3. Use one background music file.
4. Use one highlight sound for intro.
5. Build timeline.json.
6. Render a simple Remotion video.
```

Do not implement complex auto music selection yet.

---

## 15. Future Improvements

After version 1 works:

```text
- Auto-detect important sentences.
- Auto-select background music by mood.
- Auto-select SFX by segment emotion.
- Auto-generate subtitles.
- Add audio ducking logic.
- Add waveform-based timing.
- Add loudness normalization.
- Add automatic silence trimming.
- Add batch render for multiple videos.
- Add UI dashboard for generated videos.
```

---

## 16. Final Principle

Keep the workflow simple first:

```text
n8n local controls the workflow.
mmx-cli creates voice and images.
Remotion renders the final video.
Hyperframes helps with visual/frame generation.
Assets folder stores reusable music and SFX.
Generated folder stores AI-generated files.
Output folder stores final videos.
```

For professional video sound:

```text
Voice tells the story.
Music carries the emotion.
SFX creates movement.
Highlight sounds guide attention.
Silence gives the viewer time to feel.
```
