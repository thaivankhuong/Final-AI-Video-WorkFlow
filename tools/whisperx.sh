#!/bin/bash
# WhisperX Sentence Timestamps - Shell wrapper
# Usage: ./whisperx.sh <audio_file> [model]
#
# Examples:
#   ./whisperx.sh audio.mp3
#   ./whisperx.sh audio.mp3 small
#   ./whisperx.sh audio.wav medium

AUDIO_FILE="$1"
MODEL="${2:-base}"
VENV_DIR="$(dirname "$0")/whisperx-venv/bin"

if [ -z "$AUDIO_FILE" ]; then
    echo "Usage: $0 <audio_file> [model]"
    echo "  model: tiny, base, small, medium, large-v3-turbo (default: base)"
    exit 1
fi

$VENV_DIR/python "$(dirname "$0")/whisperx-demo.py" "$AUDIO_FILE" "$MODEL"
