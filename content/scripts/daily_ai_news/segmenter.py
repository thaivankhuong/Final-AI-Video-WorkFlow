#!/usr/bin/env python3
"""
Split a video script into TTS-ready text segments.
Each segment has:
  - text: the text to read
  - index: segment number
  - start_word: word offset in full script
  - estimated_duration_sec: based on ~150 words/min for Vietnamese TTS
"""

import re
import logging

logger = logging.getLogger(__name__)

# Vietnamese TTS average speed: ~150 words/min
# At 2min target → ~300 words → split every ~75-100 words for natural pacing
TARGET_WORDS_PER_SEGMENT = 80


def split_into_segments(script: str) -> list[dict]:
    """
    Split script into TTS-ready segments.
    Splits on sentence boundaries, aiming for ~80 words per segment.
    """
    # Split into sentences (handles Vietnamese punctuation)
    sentences = re.split(r'(?<=[.!?。])+\s+', script.strip())
    sentences = [s.strip() for s in sentences if s.strip()]

    segments = []
    current_text = ""
    current_words = 0
    segment_index = 0
    word_offset = 0

    for sentence in sentences:
        sentence_words = len(sentence.split())

        # If adding this sentence exceeds target, start new segment
        if current_words + sentence_words > TARGET_WORDS_PER_SEGMENT and current_text:
            # Save current segment
            segment_index += 1
            word_count = len(current_text.split())
            segments.append({
                "index": segment_index,
                "text": current_text.strip(),
                "start_word": word_offset,
                "word_count": word_count,
                "estimated_duration_sec": round(word_count / 150 * 60, 1),
            })
            word_offset += word_count
            current_text = ""
            current_words = 0

        current_text += (" " if current_text else "") + sentence
        current_words += sentence_words

    # Don't forget the last segment
    if current_text.strip():
        segment_index += 1
        word_count = len(current_text.split())
        segments.append({
            "index": segment_index,
            "text": current_text.strip(),
            "start_word": word_offset,
            "word_count": word_count,
            "estimated_duration_sec": round(word_count / 150 * 60, 1),
        })

    logger.info("Split script into %d segments", len(segments))
    return segments
