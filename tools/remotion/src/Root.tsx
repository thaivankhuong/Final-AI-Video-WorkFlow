import React from 'react';
import { Composition } from 'remotion';
import { DAILY_AI_NEWS_TEMPLATES } from './compositions/registry';
import type { TimelineProps } from './types';

const FPS = 30;

const defaultProps: TimelineProps = {
  videoId: 'daily-ai-news-sample',
  title: '5 tin AI mới nhất hôm nay',
  language: 'vi',
  format: 'short',
  totalDurationMs: 15000,
  templateId: 'DailyAiNewsDynamicV4',
  renderPlan: {
    version: 2,
    video: {
      totalDurationMs: 15000,
      initialOffsetMs: 1500,
      endingPadMs: 1000,
    },
    scenes: [
      {
        sceneId: '001',
        sceneType: 'hook',
        startMs: 1500,
        endMs: 6200,
        voiceDurationMs: 4000,
        pauseAfterMs: 700,
        pageCount: 1,
        pages: [],
      },
    ],
    pages: [
      {
        pageId: 'page_001',
        sourceSceneId: '001',
        pageType: 'hook_blast',
        startMs: 1500,
        durationMs: 4000,
        endMs: 5500,
        durationHintMs: 4000,
        timingWeight: 1,
        narrativeRole: 'hook',
        motionEnergy: 'high',
        transitionHint: 'signal_cut',
        transition: {
          hint: 'signal_cut',
          preset: 'overlay_flash',
          durationMs: 300,
          startOffsetMs: 3700,
        },
        beats: {
          activation: { startOffsetMs: 0, endOffsetMs: 420 },
          primaryReveal: { startOffsetMs: 420, endOffsetMs: 1540 },
          supportBeat: { startOffsetMs: 1540, endOffsetMs: 2340 },
          meaningBeat: { startOffsetMs: 2340, endOffsetMs: 3280 },
          exitPrep: { startOffsetMs: 3280, endOffsetMs: 4000 },
        },
        normalizedText: {
          headline: '5 tin AI mới nhất hôm nay',
          subheadline: 'Hôm nay, thế giới AI có năm tin tức rất đáng chú ý.',
          supportingPoints: ['Tốc độ ra mắt tăng mạnh', 'Cuộc đua model nóng lên'],
          keyStat: '',
          quoteText: '',
          visualEmphasis: ['AI cập nhật', 'Tin nóng'],
          captionMode: 'phrase_v1',
        },
        captionGroups: [
          {
            groupId: 'page_001_caption_01',
            sceneId: '001',
            captionFile: 'captions/001.json',
            subtitleFile: 'captions/001.srt',
            mode: 'phrase_v1',
            phraseIndex: 0,
            startMs: 1500,
            durationMs: 2000,
          },
          {
            groupId: 'page_001_caption_02',
            sceneId: '001',
            captionFile: 'captions/001.json',
            subtitleFile: 'captions/001.srt',
            mode: 'phrase_v1',
            phraseIndex: 1,
            startMs: 3500,
            durationMs: 2000,
          },
        ],
        audioCues: [
          {
            cueId: 'page_001_sfx_01',
            type: 'semantic_sfx',
            assetId: 'soft_hit_001',
            file: 'audio/soft_hit_001.mp3',
            atMs: 2000,
            volumeDb: -12,
            reason: 'scene emphasis',
          },
        ],
        mediaStrategy: 'icon_stack',
        mediaAsset: {
          mode: 'icon_stack',
          resolved: 'pending',
        },
        factSourceRefs: [],
        theme: {
          backgroundStyle: 'theme_hook_blast',
          motionPreset: 'high',
        },
      },
    ],
  },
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
        sceneId: '001',
        text: 'Hôm nay, thế giới AI có năm tin tức rất đáng chú ý.',
        webSrc: '/runtime/sample/segment_001.mp3',
        startMs: 1500,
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
        pageVisuals: [
          {
            pageId: 'page_001',
            sourceSceneId: '001',
            pageType: 'hook_blast',
            durationMs: 4000,
            visual: {
              component: 'HookBlastPage',
              headlineText: '5 tin AI mới nhất hôm nay',
              bodyText: 'Hôm nay, thế giới AI có năm tin tức rất đáng chú ý.',
              motionEnergy: 'high',
            },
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
      {DAILY_AI_NEWS_TEMPLATES.map((template) => (
        <Composition
          key={template.id}
          id={template.id}
          component={template.component}
          durationInFrames={Math.ceil((defaultProps.totalDurationMs / 1000) * FPS)}
          fps={FPS}
          width={1080}
          height={1920}
          defaultProps={defaultProps}
          calculateMetadata={({ props }) => ({
            durationInFrames: Math.ceil((((props as TimelineProps).totalDurationMs ?? defaultProps.totalDurationMs) / 1000) * FPS),
          })}
        />
      ))}
    </>
  );
};
