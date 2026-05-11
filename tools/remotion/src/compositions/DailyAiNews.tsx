import React from 'react';
import {AbsoluteFill, Audio, Sequence, Easing, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import type {AudioSegment, CaptionPhrase, TimelineProps} from '../types';

const dbToLinear = (db: number) => Math.pow(10, db / 20);

const getSegmentDurationMs = (segment: AudioSegment) => {
  return (
    segment.voice?.durationMs ??
    segment.durationMs ??
    (segment.endMs !== undefined ? Math.max(0, segment.endMs - segment.startMs - segment.pauseAfterMs) : 0)
  );
};

const isCaptionArray = (value: unknown): value is CaptionPhrase[] => {
  return Array.isArray(value);
};

export const DailyAiNews: React.FC<TimelineProps> = (props) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();
  const currentMs = (frame / fps) * 1000;
  const bgmSrc = props.audio.backgroundMusic.webSrc ?? props.audio.backgroundMusic.file;

  const activeSegment = props.audio.segments.find(
    (segment) => currentMs >= segment.startMs && currentMs < segment.startMs + getSegmentDurationMs(segment),
  );
  const activeSegmentOffsetMs = activeSegment ? currentMs - activeSegment.startMs : 0;
  const activeCaption = isCaptionArray(activeSegment?.captions)
    ? activeSegment.captions.find(
        (phrase) => activeSegmentOffsetMs >= phrase.startMs && activeSegmentOffsetMs < phrase.endMs,
      )
    : undefined;

  const activeLines = activeCaption?.lines?.length
    ? activeCaption.lines
    : activeSegment?.text
      ? [activeSegment.text]
      : ['Chuẩn bị phát video...'];

  const titleScale = spring({
    fps,
    frame,
    config: {damping: 200},
  });

  const glow = interpolate(frame, [0, durationInFrames], [0.65, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.linear,
  });

  const bgmSpeakingVolume = dbToLinear(props.audio.backgroundMusic.volumeWhenVoiceDb);
  const bgmPauseVolume = dbToLinear(props.audio.backgroundMusic.volumeWhenNoVoiceDb);
  const totalFrames = Math.ceil((props.totalDurationMs / 1000) * fps);

  return (
    <AbsoluteFill style={{backgroundColor: '#020617', color: 'white', fontFamily: 'Inter, Arial, sans-serif'}}>
      <AbsoluteFill
        style={{
          background: `radial-gradient(circle at 50% 20%, rgba(59,130,246,${glow}) 0%, rgba(15,23,42,1) 35%, rgba(2,6,23,1) 100%)`,
        }}
      />

      {bgmSrc ? (
        <Audio
          src={staticFile(bgmSrc.replace(/^\//, ''))}
          volume={(f) => {
            const ms = (f / fps) * 1000;
            const inVoice = props.audio.segments.some(
              (segment) => ms >= segment.startMs && ms < segment.startMs + getSegmentDurationMs(segment),
            );
            return inVoice ? bgmSpeakingVolume : bgmPauseVolume;
          }}
        />
      ) : null}

      {props.audio.segments.map((segment) => {
        const startFrame = Math.round((segment.startMs / 1000) * fps);
        const voiceSrc = segment.webSrc ?? segment.voice?.file ?? segment.ttsPath;
        if (!voiceSrc) {
          return null;
        }

        return (
          <Sequence key={segment.id ?? segment.sceneId ?? startFrame} from={startFrame}>
            <Audio src={staticFile(voiceSrc.replace(/^\//, ''))} />
          </Sequence>
        );
      })}

      {props.audio.segments.flatMap((segment) =>
        (segment.sfx ?? []).map((sfx, index) => {
          const startFrame = Math.round((sfx.atMs / 1000) * fps);
          return (
            <Sequence key={`${segment.id ?? segment.sceneId ?? 'segment'}-${index}`} from={startFrame}>
              <Audio src={staticFile(sfx.webSrc.replace(/^\//, ''))} volume={dbToLinear(sfx.volumeDb)} />
            </Sequence>
          );
        }),
      )}

      <div style={{padding: 80, display: 'flex', flexDirection: 'column', height: '100%', justifyContent: 'space-between'}}>
        <div>
          <div style={{fontSize: 34, letterSpacing: 8, color: '#93c5fd', textTransform: 'uppercase'}}>AI NEWS DAILY</div>
          <div
            style={{
              fontSize: 92,
              fontWeight: 800,
              lineHeight: 1.05,
              marginTop: 18,
              transform: `scale(${0.92 + titleScale * 0.08})`,
              transformOrigin: 'left top',
            }}
          >
            {props.title}
          </div>
        </div>

        <div style={{display: 'flex', flexDirection: 'column', gap: 22}}>
          <div style={{fontSize: 28, color: '#bfdbfe'}}>Segment {activeSegment?.id ?? '---'}</div>
          <div
            style={{
              minHeight: 340,
              fontSize: 68,
              lineHeight: 1.18,
              fontWeight: 700,
              background: 'rgba(15,23,42,0.65)',
              border: '1px solid rgba(148,163,184,0.25)',
              borderRadius: 32,
              padding: '44px 40px',
              boxShadow: '0 25px 80px rgba(0,0,0,0.35)',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              gap: 12,
            }}
          >
            {activeLines.map((line: string, index: number) => (
              <div key={`${activeSegment?.id ?? 'idle'}-${index}`}>{line}</div>
            ))}
          </div>
        </div>

        <div>
          <div style={{height: 12, width: '100%', background: 'rgba(148,163,184,0.25)', borderRadius: 9999, overflow: 'hidden'}}>
            <div
              style={{
                height: '100%',
                width: `${Math.min(100, (frame / Math.max(1, totalFrames)) * 100)}%`,
                background: 'linear-gradient(90deg, #38bdf8 0%, #a78bfa 100%)',
              }}
            />
          </div>
          <div style={{display: 'flex', justifyContent: 'space-between', marginTop: 18, fontSize: 26, color: '#cbd5e1'}}>
            <span>{props.videoId}</span>
            <span>
              {props.language.toUpperCase()} · {props.format}
            </span>
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};
