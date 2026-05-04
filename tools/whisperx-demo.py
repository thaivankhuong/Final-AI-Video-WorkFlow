#!/usr/bin/env python3
"""
WhisperX Sentence Timestamps Demo
Usage: python whisperx-demo.py <audio_file> [model]
"""

import sys
import whisperx

def main():
    if len(sys.argv) < 2:
        print("Usage: python whisperx-demo.py <audio_file> [model]")
        print("  model: tiny, base, small, medium, large-v3-turbo (default: base)")
        sys.exit(1)

    audio_file = sys.argv[1]
    model_size = sys.argv[2] if len(sys.argv) > 2 else "base"

    # 1. Load model
    print(f"[1] Loading model: {model_size}")
    model = whisperx.load_model(model_size, device="cuda")

    # 2. Transcribe
    print(f"[2] Transcribing: {audio_file}")
    audio = whisperx.load_audio(audio_file)
    result = model.transcribe(audio, batch_size=16)

    # 3. Align
    print("[3] Aligning...")
    model_a, metadata = whisperx.load_align_model(language_code=result["language"])
    result = whisperx.align(result["segments"], model_a, metadata, audio, device="cuda")

    # 4. Assign word-level timestamps to sentences
    # word timestamps -> sentence timestamps
    sentence_result = whisperx.assign_word_spk_segments(result, 
                                                         max_speakers=2,
                                                         mint_confidence=0.1,
                                                         spk_threshold=0.25)

    # Print sentence timestamps
    print("\n=== SENTENCE TIMESTAMPS ===")
    for i, seg in enumerate(sentence_result.get("sentences", [])):
        start = seg.get("start", 0)
        end = seg.get("end", 0)
        text = seg.get("text", "").strip()
        speaker = seg.get("speaker", "UNKNOWN")
        print(f"[{start:.2f}s - {end:.2f}s] [{speaker}] {text}")

if __name__ == "__main__":
    main()
