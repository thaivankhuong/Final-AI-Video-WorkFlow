import React from 'react';
import {Composition} from 'remotion';
import {DailyAiNews} from './compositions/DailyAiNews';
import {DailyAiNewsV2} from './compositions/DailyAiNewsV2';
import type {TimelineProps} from './types';

const FPS = 30;

const defaultProps: TimelineProps = {
  videoId: 'daily-ai-news-sample',
  title: '5 tin AI mới nhất hôm nay',
  language: 'vi',
  format: 'short',
  totalDurationMs: 15000,
  audio: {
    backgroundMusic: {
      webSrc: '/runtime/sample/bg_001.mp3',
      volumeWhenVoiceDb: -22,
      volumeWhenNoVoiceDb: -14,
      fadeInMs: 1000,
      fadeOutMs: 1500,
    },
    segments: [
      {
        id: '001',
        text: 'Hôm nay, thế giới AI có năm tin tức rất đáng chú ý.',
        webSrc: '/runtime/sample/segment_001.mp3',
        startMs: 2000,
        durationMs: 4000,
        pauseAfterMs: 700,
        needHighlight: true,
        captionMode: 'phrase_v1',
        captions: [
          {
            phraseIndex: 1,
            text: 'Hôm nay, thế giới AI',
            lines: ['Hôm nay, thế giới AI'],
            startMs: 0,
            endMs: 1800,
          },
          {
            phraseIndex: 2,
            text: 'có năm tin tức rất đáng chú ý.',
            lines: ['có năm tin tức', 'rất đáng chú ý.'],
            startMs: 1800,
            endMs: 4000,
          },
        ],
        sfx: [
          {
            type: 'highlight',
            webSrc: '/runtime/sample/soft_hit_001.mp3',
            atMs: 2000,
            volumeDb: -12,
          },
        ],
      },
    ],
  },
  output: {
    videoPath: 'output/videos/daily-ai-news/sample/final.mp4',
    metadataPath: 'output/videos/daily-ai-news/sample/metadata.json',
  },
};

export const Root: React.FC = () => {
  return (
    <>
      <Composition
      id="DailyAiNews"
      component={DailyAiNews}
      durationInFrames={Math.ceil((defaultProps.totalDurationMs / 1000) * FPS)}
      fps={FPS}
      width={1080}
      height={1920}
      defaultProps={defaultProps}
      calculateMetadata={({props}) => ({
        durationInFrames: Math.ceil((((props as TimelineProps).totalDurationMs ?? defaultProps.totalDurationMs) / 1000) * FPS),
      })}
    />
    <Composition
      id="DailyAiNewsV2"
      component={DailyAiNewsV2}
      durationInFrames={Math.ceil((defaultProps.totalDurationMs / 1000) * FPS)}
      fps={FPS}
      width={1080}
      height={1920}
      defaultProps={defaultProps}
      calculateMetadata={({props}) => ({
        durationInFrames: Math.ceil((((props as TimelineProps).totalDurationMs ?? defaultProps.totalDurationMs) / 1000) * FPS),
      })}
    />
    </>
  );
};
