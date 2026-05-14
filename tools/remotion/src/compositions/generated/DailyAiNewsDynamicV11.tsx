import React from 'react';
import {
  AbsoluteFill,
  Audio,
  Easing,
  Sequence,
  interpolate,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import {loadFont} from '@remotion/google-fonts/BeVietnamPro';
import type {
  AudioCue,
  AudioSegment,
  CaptionGroup,
  RenderPlanPage,
  TimelineProps,
} from '../../types';

const {fontFamily} = loadFont('normal', {
  weights: ['400', '500', '700', '900'],
  subsets: ['latin', 'vietnamese'],
});

type SceneMode =
  | 'identity_hook'
  | 'style_scanner'
  | 'context_pipeline'
  | 'clone_compare'
  | 'trust_matrix'
  | 'boundary_lock';

type Palette = {
  bg: string;
  ink: string;
  muted: string;
  accent: string;
  accent2: string;
  danger: string;
  panel: string;
  line: string;
};

type SceneBundle = {
  page: RenderPlanPage;
  segment: AudioSegment;
  index: number;
  mode: SceneMode;
  headline: string;
  body: string;
  durationMs: number;
};

const palette: Palette = {
  bg: '#07090f',
  ink: '#f8fbff',
  muted: 'rgba(248,251,255,0.66)',
  accent: '#66f2c2',
  accent2: '#8ab4ff',
  danger: '#ff5a7a',
  panel: 'rgba(255,255,255,0.075)',
  line: 'rgba(255,255,255,0.18)',
};

const clamp = (value: number, min = 0, max = 1) =>
  Math.max(min, Math.min(max, value));

const dbToLinear = (db: number) => Math.pow(10, db / 20);

const msToFrames = (ms: number, fps: number) =>
  Math.max(1, Math.round((Math.max(0, ms) / 1000) * fps));

const srcFor = (value?: string | null) => {
  if (!value) {
    return null;
  }

  if (/^https?:\/\//i.test(value)) {
    return value;
  }

  return staticFile(value.replace(/\\/g, '/').replace(/^\/+/, ''));
};

const ease = (
  frame: number,
  input: [number, number],
  output: [number, number] = [0, 1],
) =>
  interpolate(frame, input, output, {
    easing: Easing.bezier(0.16, 1, 0.3, 1),
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

const punch = (
  frame: number,
  input: [number, number],
  output: [number, number] = [0, 1],
) =>
  interpolate(frame, input, output, {
    easing: Easing.bezier(0.34, 1.56, 0.64, 1),
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

const drift = (
  frame: number,
  input: [number, number],
  output: [number, number] = [0, 1],
) =>
  interpolate(frame, input, output, {
    easing: Easing.bezier(0.45, 0, 0.55, 1),
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const readNumber = (value: unknown, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

const readString = (value: unknown, fallback = '') =>
  typeof value === 'string' && value.trim() ? value : fallback;

const safeText = (value: string, fallback: string) =>
  value.replace(/…/g, '').trim() || fallback;

const segmentDurationMs = (segment: AudioSegment) =>
  segment.voice?.durationMs ??
  segment.durationMs ??
  Math.max(
    1,
    (segment.endMs ?? segment.startMs + 6000) -
      segment.startMs -
      (segment.pauseAfterMs ?? 0),
  );

const strip = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

const chooseMode = (page: RenderPlanPage, segment: AudioSegment): SceneMode => {
  const text = strip(
    `${page.pageType} ${segment.sceneType ?? ''} ${segment.spokenText ?? ''}`,
  );

  if (text.includes('hook') || text.includes('buoc tien')) {
    return 'identity_hook';
  }

  if (text.includes('phan tich') || text.includes('help me write')) {
    return 'style_scanner';
  }

  if (text.includes('drive') || text.includes('gmail') || text.includes('du an')) {
    return 'context_pipeline';
  }

  if (text.includes('ban sao') || text.includes('khuon mau')) {
    return 'clone_compare';
  }

  if (text.includes('ban sac') || text.includes('suy nghi that')) {
    return 'trust_matrix';
  }

  return 'boundary_lock';
};

const fallbackPage = (segment: AudioSegment, index: number): RenderPlanPage => {
  const durationMs = segmentDurationMs(segment);

  return {
    pageId: segment.id ?? segment.sceneId ?? `scene-${index}`,
    sourceSceneId: segment.sceneId ?? segment.id ?? `scene-${index}`,
    pageType: segment.sceneType ?? 'news',
    startMs: segment.startMs,
    endMs: segment.startMs + durationMs,
    durationMs,
    motionEnergy: segment.visual?.motionEnergy ?? 'medium',
    transitionHint: segment.visual?.transitionHint,
    beats: {
      activation: {startOffsetMs: 0, endOffsetMs: 420},
      primaryReveal: {startOffsetMs: 420, endOffsetMs: 1280},
      supportBeat: {startOffsetMs: 1280, endOffsetMs: 2100},
      meaningBeat: {startOffsetMs: 2100, endOffsetMs: Math.max(2200, durationMs - 620)},
      exitPrep: {startOffsetMs: Math.max(0, durationMs - 620), endOffsetMs: durationMs},
    },
    normalizedText: {
      headline: segment.visual?.headlineText ?? segment.screenText ?? segment.spokenText ?? '',
      subheadline: segment.visual?.bodyText ?? segment.spokenText ?? segment.screenText ?? '',
      supportingPoints: segment.visual?.supportingPoints ?? [],
      keyStat: segment.visual?.keyStat ?? '',
      quoteText: segment.visual?.quoteText ?? '',
      visualEmphasis: segment.visual?.visualRole ? [segment.visual.visualRole].flat() : [],
      captionMode: segment.captionMode ?? 'phrase_v1',
    },
    captionGroups: [],
    audioCues: [],
    mediaStrategy: segment.visual?.component,
    theme: {
      backgroundStyle: segment.visual?.backgroundStyle,
      motionPreset: segment.visual?.motionEnergy,
    },
  };
};

const getPages = (props: TimelineProps): RenderPlanPage[] => {
  if (props.renderPlan?.pages?.length) {
    return props.renderPlan.pages;
  }

  return props.audio.segments.map((segment: AudioSegment, index: number) =>
    fallbackPage(segment, index),
  );
};

const getSegment = (props: TimelineProps, page: RenderPlanPage): AudioSegment => {
  return (
    props.audio.segments.find(
      (segment: AudioSegment) =>
        segment.sceneId === page.sourceSceneId ||
        segment.id === page.sourceSceneId ||
        segment.sceneId === page.pageId,
    ) ??
    props.scenes?.find(
      (segment: AudioSegment) =>
        segment.sceneId === page.sourceSceneId ||
        segment.id === page.sourceSceneId ||
        segment.sceneId === page.pageId,
    ) ??
    props.audio.segments[0]
  );
};

const makeBundles = (props: TimelineProps): SceneBundle[] =>
  getPages(props)
    .map((page: RenderPlanPage, index: number): SceneBundle => {
      const segment = getSegment(props, page);
      const durationMs = page.durationMs || segmentDurationMs(segment);
      const headline = safeText(
        page.normalizedText?.headline ?? segment.visual?.headlineText ?? '',
        segment.screenText ?? segment.spokenText ?? props.title,
      );
      const body = safeText(
        page.normalizedText?.subheadline ?? segment.visual?.bodyText ?? '',
        segment.spokenText ?? segment.screenText ?? headline,
      );

      return {
        page,
        segment,
        index,
        mode: chooseMode(page, segment),
        headline,
        body,
        durationMs,
      };
    })
    .sort((a: SceneBundle, b: SceneBundle) => a.page.startMs - b.page.startMs);

const splitPhrases = (text: string, count: number) => {
  const clean = text.replace(/\s+/g, ' ').trim();
  const parts = clean
    .split(/(?<=[.!?])\s+|,\s+/)
    .map((part: string) => part.trim())
    .filter(Boolean);

  if (parts.length >= count || parts.length > 2) {
    return parts;
  }

  const words = clean.split(' ').filter(Boolean);
  const target = Math.max(1, Math.ceil(words.length / Math.max(1, count)));
  const phrases: string[] = [];

  for (let i = 0; i < words.length; i += target) {
    phrases.push(words.slice(i, i + target).join(' '));
  }

  return phrases.length ? phrases : [clean];
};

const scenePhrases = (bundle: SceneBundle) => {
  const rawCaptions = bundle.segment.captions;
  if (Array.isArray(rawCaptions)) {
    return rawCaptions
      .map((caption) => caption.text || caption.lines?.join(' '))
      .filter((text: string) => text.trim().length > 0);
  }

  const phraseCount = isRecord(rawCaptions)
    ? readNumber(rawCaptions.phraseCount, bundle.page.captionGroups.length || 5)
    : bundle.page.captionGroups.length || 5;

  return splitPhrases(bundle.segment.spokenText ?? bundle.body, phraseCount);
};

const wordsOf = (text: string, maxWords: number) =>
  text
    .replace(/[.?!]+$/g, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, maxWords)
    .join(' ');

const CaptionRail: React.FC<{bundle: SceneBundle}> = ({bundle}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const phrases = scenePhrases(bundle);
  const groups =
    bundle.page.captionGroups.length > 0
      ? bundle.page.captionGroups
      : phrases.map(
          (_phrase: string, index: number): CaptionGroup => ({
            groupId: `${bundle.page.pageId}-fallback-${index}`,
            sceneId: bundle.page.sourceSceneId,
            mode: 'phrase_v1',
            phraseIndex: index,
            startMs: bundle.page.startMs + (bundle.durationMs / phrases.length) * index,
            durationMs: bundle.durationMs / phrases.length,
          }),
        );

  const localMs = (frame / fps) * 1000;
  const activeIndex = groups.findIndex((group: CaptionGroup) => {
    const start = group.startMs - bundle.page.startMs;
    return localMs >= start && localMs < start + group.durationMs;
  });
  const phrase = phrases[Math.max(0, activeIndex)] ?? phrases[0] ?? bundle.headline;
  const pop = punch(frame, [0, 8], [0.96, 1]);

  return (
    <div
      style={{
        position: 'absolute',
        left: 44,
        right: 44,
        bottom: 54,
        minHeight: 116,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        transform: `scale(${pop})`,
        zIndex: 20,
      }}
    >
      <div
        style={{
          maxWidth: '100%',
          padding: '22px 26px',
          background: 'rgba(3,6,12,0.78)',
          outline: '1px solid rgba(255,255,255,0.16)',
          boxShadow: '0 26px 80px rgba(0,0,0,0.42)',
        }}
      >
        <div
          style={{
            color: palette.ink,
            fontFamily,
            fontSize: 34,
            fontWeight: 900,
            lineHeight: 1.18,
            textAlign: 'center',
            textWrap: 'balance',
          }}
        >
          {phrase}
        </div>
      </div>
    </div>
  );
};

const BackgroundSystem: React.FC<{bundle: SceneBundle}> = ({bundle}) => {
  const frame = useCurrentFrame();
  const sweep = drift(frame, [0, 180], [-18, 18]);
  const pulse = 0.16 + 0.06 * Math.sin(frame / 11);
  const modeTint: Record<SceneMode, string> = {
    identity_hook: '#16331f',
    style_scanner: '#0e2536',
    context_pipeline: '#131b35',
    clone_compare: '#301621',
    trust_matrix: '#231620',
    boundary_lock: '#251f12',
  };

  return (
    <AbsoluteFill
      style={{
        background:
          `radial-gradient(circle at ${70 + sweep}% 12%, ${modeTint[bundle.mode]} 0, transparent 42%),` +
          'linear-gradient(145deg, #05060a 0%, #080b12 48%, #030409 100%)',
      }}
    >
      <div
        style={{
          position: 'absolute',
          inset: 0,
          opacity: 0.28,
          backgroundImage:
            'linear-gradient(rgba(255,255,255,0.055) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.04) 1px, transparent 1px)',
          backgroundSize: '54px 54px',
          transform: `translateY(${(frame % 54) * -0.22}px)`,
        }}
      />
      <div
        style={{
          position: 'absolute',
          inset: -80,
          opacity: pulse,
          background:
            'conic-gradient(from 120deg, transparent, rgba(102,242,194,0.16), transparent, rgba(138,180,255,0.13), transparent)',
          transform: `rotate(${frame * 0.08}deg) scale(1.08)`,
        }}
      />
    </AbsoluteFill>
  );
};

const SourceStamp: React.FC<{props: TimelineProps; bundle: SceneBundle}> = ({
  props,
  bundle,
}) => {
  const frame = useCurrentFrame();
  const article = isRecord(props.article) ? props.article : {};
  const source = readString(article.source, 'AI NEWS');
  const score = readNumber(article.score, 0);
  const opacity = ease(frame, [10, 28]);

  return (
    <div
      style={{
        position: 'absolute',
        top: 34,
        left: 38,
        right: 38,
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        opacity,
        zIndex: 10,
        fontFamily,
        color: palette.muted,
        fontSize: 18,
        fontWeight: 800,
        letterSpacing: 0,
        textTransform: 'uppercase',
      }}
    >
      <div>{source}</div>
      <div>{bundle.page.sourceSceneId.replace('_', ' / ')}</div>
      {score > 0 ? <div>{score.toFixed(1)}</div> : <div>{props.language}</div>}
    </div>
  );
};

const BigWordStack: React.FC<{text: string; delay?: number; accent?: string}> = ({
  text,
  delay = 0,
  accent = palette.accent,
}) => {
  const frame = useCurrentFrame();
  const words = wordsOf(text, 12).split(/\s+/).filter(Boolean);

  return (
    <div style={{display: 'flex', flexDirection: 'column', gap: 4}}>
      {words.map((word: string, index: number) => {
        const enter = punch(frame, [delay + index * 4, delay + index * 4 + 18]);
        const x = interpolate(enter, [0, 1], [index % 2 === 0 ? -90 : 90, 0]);
        return (
          <div
            key={`${word}-${index}`}
            style={{
              color: index % 4 === 1 ? accent : palette.ink,
              fontFamily,
              fontSize: index < 3 ? 78 : 54,
              fontWeight: 900,
              lineHeight: 0.92,
              letterSpacing: 0,
              opacity: enter,
              transform: `translateX(${x}px)`,
              textTransform: index < 2 ? 'uppercase' : 'none',
            }}
          >
            {word}
          </div>
        );
      })}
    </div>
  );
};

const IdentityHook: React.FC<{bundle: SceneBundle}> = ({bundle}) => {
  const frame = useCurrentFrame();
  const blast = punch(frame, [0, 18]);
  const scan = ease(frame, [24, 70]);
  const shake = Math.sin(frame * 1.7) * (1 - clamp(frame / 24)) * 10;

  return (
    <AbsoluteFill>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          transform: `translateX(${shake}px) scale(${1.04 - blast * 0.04})`,
        }}
      >
        <div
          style={{
            position: 'absolute',
            left: 48,
            top: 134,
            right: 48,
          }}
        >
          <div
            style={{
              color: palette.accent,
              fontFamily,
              fontSize: 24,
              fontWeight: 900,
              marginBottom: 22,
              opacity: blast,
            }}
          >
            HELP ME WRITE / PERSONAL VOICE
          </div>
          <BigWordStack text="Email nghe giống chính bạn" accent={palette.accent} />
        </div>
        <div
          style={{
            position: 'absolute',
            left: 52,
            right: 52,
            top: 650,
            height: 250,
            background: 'rgba(255,255,255,0.06)',
            outline: `2px solid rgba(102,242,194,${0.24 + scan * 0.42})`,
            overflow: 'hidden',
          }}
        >
          {['chung chung', 'cứng nhắc', 'đúng giọng bạn'].map(
            (label: string, index: number) => {
              const on = ease(frame, [30 + index * 18, 54 + index * 18]);
              return (
                <div
                  key={label}
                  style={{
                    height: 72,
                    margin: 8,
                    padding: '0 22px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    background:
                      index === 2
                        ? 'rgba(102,242,194,0.18)'
                        : 'rgba(255,255,255,0.055)',
                    color: index === 2 ? palette.ink : palette.muted,
                    fontFamily,
                    fontSize: 28,
                    fontWeight: 900,
                    opacity: on,
                    transform: `translateY(${(1 - on) * 28}px)`,
                  }}
                >
                  <span>{label}</span>
                  <span>{index === 2 ? 'MATCH' : 'OLD'}</span>
                </div>
              );
            },
          )}
          <div
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              top: `${scan * 100}%`,
              height: 4,
              background: palette.accent,
              boxShadow: '0 0 32px rgba(102,242,194,0.9)',
            }}
          />
        </div>
      </div>
    </AbsoluteFill>
  );
};

const StyleScanner: React.FC<{bundle: SceneBundle}> = ({bundle}) => {
  const frame = useCurrentFrame();
  const items = ['từ ngữ', 'giọng văn', 'cấu trúc câu', 'ngữ cảnh'];
  const progress = drift(frame, [18, 210]);

  return (
    <AbsoluteFill>
      <div
        style={{
          position: 'absolute',
          top: 130,
          left: 46,
          right: 46,
          color: palette.ink,
          fontFamily,
        }}
      >
        <div
          style={{
            fontSize: 31,
            lineHeight: 1.15,
            fontWeight: 900,
            textTransform: 'uppercase',
            color: palette.accent2,
            marginBottom: 24,
            opacity: ease(frame, [0, 20]),
          }}
        >
          AI đọc phong cách viết
        </div>
        <div
          style={{
            fontSize: 58,
            lineHeight: 1,
            fontWeight: 900,
            textWrap: 'balance',
            opacity: ease(frame, [10, 36]),
          }}
        >
          {wordsOf(bundle.headline, 10)}
        </div>
      </div>
      <div
        style={{
          position: 'absolute',
          left: 44,
          right: 44,
          top: 410,
          bottom: 205,
          display: 'grid',
          gridTemplateRows: 'repeat(4, 1fr)',
          gap: 18,
        }}
      >
        {items.map((item: string, index: number) => {
          const on = ease(frame, [34 + index * 18, 58 + index * 18]);
          const fill = clamp(progress * 1.2 - index * 0.16);
          return (
            <div
              key={item}
              style={{
                background: 'rgba(255,255,255,0.062)',
                outline: '1px solid rgba(255,255,255,0.16)',
                position: 'relative',
                overflow: 'hidden',
                opacity: on,
                transform: `translateX(${(1 - on) * -42}px)`,
              }}
            >
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  width: `${fill * 100}%`,
                  background:
                    index % 2 === 0
                      ? 'rgba(102,242,194,0.16)'
                      : 'rgba(138,180,255,0.16)',
                }}
              />
              <div
                style={{
                  position: 'absolute',
                  inset: '0 24px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  color: palette.ink,
                  fontFamily,
                  fontSize: 34,
                  fontWeight: 900,
                }}
              >
                <span>{item}</span>
                <span style={{color: palette.muted, fontSize: 22}}>
                  {Math.round(fill * 100)}%
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

const ContextPipeline: React.FC<{bundle: SceneBundle}> = ({bundle}) => {
  const frame = useCurrentFrame();
  const nodes = ['Dự án', 'Drive', 'Gmail cũ', 'Email mới'];
  const line = ease(frame, [24, 170]);

  return (
    <AbsoluteFill>
      <div
        style={{
          position: 'absolute',
          left: 50,
          right: 50,
          top: 116,
          fontFamily,
          color: palette.ink,
        }}
      >
        <div
          style={{
            color: palette.accent2,
            fontSize: 22,
            fontWeight: 900,
            textTransform: 'uppercase',
            marginBottom: 18,
          }}
        >
          Context retrieval
        </div>
        <div
          style={{
            fontSize: 48,
            fontWeight: 900,
            lineHeight: 1.05,
            textWrap: 'balance',
          }}
        >
          AI tự kéo mảnh ghép liên quan
        </div>
      </div>
      <svg
        width="100%"
        height="100%"
        viewBox="0 0 1080 1920"
        style={{position: 'absolute', inset: 0}}
      >
        <path
          d="M170 540 C260 430 390 430 500 560 S770 715 900 590"
          fill="none"
          stroke="rgba(138,180,255,0.16)"
          strokeWidth="24"
          strokeLinecap="round"
        />
        <path
          d="M170 540 C260 430 390 430 500 560 S770 715 900 590"
          fill="none"
          stroke={palette.accent2}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray="1120"
          strokeDashoffset={(1 - line) * 1120}
        />
      </svg>
      {nodes.map((node: string, index: number) => {
        const on = punch(frame, [26 + index * 26, 48 + index * 26]);
        const positions = [
          {x: 120, y: 500},
          {x: 350, y: 420},
          {x: 610, y: 640},
          {x: 755, y: 520},
        ];
        return (
          <div
            key={node}
            style={{
              position: 'absolute',
              left: positions[index].x,
              top: positions[index].y,
              width: index === 3 ? 250 : 190,
              height: index === 3 ? 156 : 132,
              background:
                index === 3 ? 'rgba(102,242,194,0.18)' : 'rgba(255,255,255,0.075)',
              outline: `1px solid ${index === 3 ? palette.accent : palette.line}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: palette.ink,
              fontFamily,
              fontSize: 28,
              fontWeight: 900,
              textAlign: 'center',
              opacity: on,
              transform: `scale(${0.88 + on * 0.12})`,
            }}
          >
            {node}
          </div>
        );
      })}
      <div
        style={{
          position: 'absolute',
          left: 58,
          right: 58,
          top: 930,
          color: palette.muted,
          fontFamily,
          fontSize: 34,
          fontWeight: 700,
          lineHeight: 1.28,
          opacity: ease(frame, [110, 150]),
        }}
      >
        {wordsOf(bundle.body, 30)}
      </div>
    </AbsoluteFill>
  );
};

const CloneCompare: React.FC<{bundle: SceneBundle}> = ({bundle}) => {
  const frame = useCurrentFrame();
  const split = ease(frame, [16, 54]);
  const labels = [
    {title: 'Trước đây', body: 'Gợi ý theo khuôn mẫu', color: palette.muted},
    {title: 'Bây giờ', body: 'Bắt giọng văn cá nhân', color: palette.accent},
  ];

  return (
    <AbsoluteFill>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          transform: `translateX(${(1 - split) * -80}px)`,
          opacity: split,
        }}
      >
        {labels.map((item, index: number) => (
          <div
            key={item.title}
            style={{
              position: 'relative',
              padding: index === 0 ? '220px 30px 0 48px' : '220px 48px 0 30px',
              background:
                index === 0
                  ? 'linear-gradient(180deg, rgba(255,255,255,0.045), rgba(255,255,255,0.015))'
                  : 'linear-gradient(180deg, rgba(102,242,194,0.12), rgba(138,180,255,0.055))',
              borderLeft: index === 1 ? `2px solid ${palette.accent}` : undefined,
            }}
          >
            <div
              style={{
                color: item.color,
                fontFamily,
                fontSize: 30,
                fontWeight: 900,
                textTransform: 'uppercase',
                marginBottom: 24,
              }}
            >
              {item.title}
            </div>
            <div
              style={{
                color: palette.ink,
                fontFamily,
                fontSize: 48,
                fontWeight: 900,
                lineHeight: 1.04,
              }}
            >
              {item.body}
            </div>
            <div
              style={{
                marginTop: 42,
                height: 380,
                background: 'rgba(0,0,0,0.18)',
                outline: '1px solid rgba(255,255,255,0.14)',
                padding: 20,
                overflow: 'hidden',
              }}
            >
              {Array.from({length: 7}).map((_, lineIndex: number) => (
                <div
                  key={lineIndex}
                  style={{
                    height: 20,
                    width: `${index === 0 ? 52 + (lineIndex % 3) * 14 : 64 + ((lineIndex + 1) % 3) * 10}%`,
                    marginBottom: 22,
                    background:
                      index === 0
                        ? 'rgba(255,255,255,0.18)'
                        : lineIndex % 3 === 0
                          ? 'rgba(102,242,194,0.55)'
                          : 'rgba(255,255,255,0.24)',
                    opacity: ease(frame, [50 + lineIndex * 5, 70 + lineIndex * 5]),
                  }}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
      <div
        style={{
          position: 'absolute',
          left: 54,
          right: 54,
          bottom: 210,
          color: palette.ink,
          fontFamily,
          fontSize: 40,
          fontWeight: 900,
          lineHeight: 1.12,
          textAlign: 'center',
          opacity: ease(frame, [112, 148]),
        }}
      >
        {wordsOf(bundle.body, 22)}
      </div>
    </AbsoluteFill>
  );
};

const TrustMatrix: React.FC<{bundle: SceneBundle}> = ({bundle}) => {
  const frame = useCurrentFrame();
  const cells = ['Bản sắc', 'Giọng văn', 'Suy nghĩ thật', 'Máy tạo ra'];
  const question = bundle.segment.spokenText?.includes('?')
    ? bundle.segment.spokenText.split('?')[0] + '?'
    : bundle.body;

  return (
    <AbsoluteFill>
      <div
        style={{
          position: 'absolute',
          top: 125,
          left: 52,
          right: 52,
          fontFamily,
          color: palette.ink,
        }}
      >
        <div
          style={{
            color: palette.danger,
            fontSize: 24,
            fontWeight: 900,
            textTransform: 'uppercase',
            marginBottom: 18,
          }}
        >
          Câu hỏi lớn
        </div>
        <div
          style={{
            fontSize: 56,
            fontWeight: 900,
            lineHeight: 1.02,
            textWrap: 'balance',
          }}
        >
          Khi AI viết giống bạn, ai đang nói?
        </div>
      </div>
      <div
        style={{
          position: 'absolute',
          left: 52,
          right: 52,
          top: 430,
          height: 560,
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 16,
        }}
      >
        {cells.map((cell: string, index: number) => {
          const on = punch(frame, [32 + index * 14, 54 + index * 14]);
          const hot = index >= 2;
          return (
            <div
              key={cell}
              style={{
                background: hot ? 'rgba(255,90,122,0.13)' : 'rgba(255,255,255,0.07)',
                outline: `1px solid ${hot ? 'rgba(255,90,122,0.44)' : palette.line}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: hot ? palette.ink : palette.muted,
                fontFamily,
                fontSize: 32,
                fontWeight: 900,
                textAlign: 'center',
                opacity: on,
                transform: `translateY(${(1 - on) * 38}px) rotate(${(1 - on) * (index % 2 ? 2 : -2)}deg)`,
              }}
            >
              {cell}
            </div>
          );
        })}
      </div>
      <div
        style={{
          position: 'absolute',
          left: 54,
          right: 54,
          top: 1060,
          padding: '36px 32px',
          background: 'rgba(3,6,12,0.72)',
          outline: '2px solid rgba(255,90,122,0.38)',
          color: palette.ink,
          fontFamily,
          fontSize: 38,
          fontWeight: 900,
          lineHeight: 1.18,
          opacity: ease(frame, [96, 128]),
        }}
      >
        {wordsOf(question, 30)}
      </div>
    </AbsoluteFill>
  );
};

const BoundaryLock: React.FC<{bundle: SceneBundle}> = ({bundle}) => {
  const frame = useCurrentFrame();
  const close = ease(frame, [24, 96]);
  const glow = 0.5 + 0.5 * Math.sin(frame / 9);

  return (
    <AbsoluteFill>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <div
          style={{
            width: 760,
            height: 760,
            borderRadius: '50%',
            outline: `4px solid rgba(255,207,102,${0.22 + glow * 0.34})`,
            transform: `scale(${1.15 - close * 0.15})`,
            boxShadow: '0 0 90px rgba(255,207,102,0.16)',
          }}
        />
        <div
          style={{
            position: 'absolute',
            width: 520,
            height: 520,
            borderRadius: '50%',
            background: 'rgba(255,207,102,0.08)',
            transform: `scale(${0.82 + close * 0.18})`,
          }}
        />
      </div>
      <div
        style={{
          position: 'absolute',
          left: 64,
          right: 64,
          top: 260,
          color: palette.ink,
          fontFamily,
          fontSize: 62,
          fontWeight: 900,
          lineHeight: 1,
          textAlign: 'center',
          textWrap: 'balance',
          opacity: ease(frame, [8, 36]),
        }}
      >
        Ranh giới mới của giao tiếp
      </div>
      <div
        style={{
          position: 'absolute',
          left: 74,
          right: 74,
          top: 720,
          color: palette.muted,
          fontFamily,
          fontSize: 39,
          fontWeight: 800,
          lineHeight: 1.24,
          textAlign: 'center',
          opacity: ease(frame, [60, 100]),
        }}
      >
        {wordsOf(bundle.body, 28)}
      </div>
    </AbsoluteFill>
  );
};

const SceneRenderer: React.FC<{bundle: SceneBundle; props: TimelineProps}> = ({
  bundle,
  props,
}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const exitStart = msToFrames(Math.max(0, bundle.durationMs - 520), fps);
  const exit = ease(frame, [exitStart, exitStart + 16]);
  const opacity = 1 - exit * 0.85;
  const y = exit * -24;

  return (
    <AbsoluteFill
      style={{
        fontFamily,
        overflow: 'hidden',
        opacity,
        transform: `translateY(${y}px)`,
      }}
    >
      <BackgroundSystem bundle={bundle} />
      <SourceStamp props={props} bundle={bundle} />
      {bundle.mode === 'identity_hook' ? <IdentityHook bundle={bundle} /> : null}
      {bundle.mode === 'style_scanner' ? <StyleScanner bundle={bundle} /> : null}
      {bundle.mode === 'context_pipeline' ? <ContextPipeline bundle={bundle} /> : null}
      {bundle.mode === 'clone_compare' ? <CloneCompare bundle={bundle} /> : null}
      {bundle.mode === 'trust_matrix' ? <TrustMatrix bundle={bundle} /> : null}
      {bundle.mode === 'boundary_lock' ? <BoundaryLock bundle={bundle} /> : null}
      <CaptionRail bundle={bundle} />
    </AbsoluteFill>
  );
};

const AudioLayer: React.FC<{props: TimelineProps}> = ({props}) => {
  const {fps, durationInFrames} = useVideoConfig();
  const bgm = props.audio.backgroundMusic;
  const bgmRecord = bgm as unknown as Record<string, unknown>;
  const bgmSrc = srcFor(bgm.webSrc ?? bgm.file);
  const bgmDb = readNumber(
    bgmRecord.duck_under_voice_db,
    readNumber(bgmRecord.recommended_volume_db, bgm.volumeWhenVoiceDb ?? -24),
  );

  const cueItems: AudioCue[] = [
    ...(props.renderPlan?.pages ?? []).flatMap((page: RenderPlanPage) => page.audioCues ?? []),
    ...props.audio.segments.flatMap((segment: AudioSegment) => {
      const highlight = isRecord(segment.audio) && Array.isArray(segment.audio.highlightSfx)
        ? segment.audio.highlightSfx
        : [];
      return highlight.map((cue: Record<string, unknown>, index: number): AudioCue => ({
        cueId: readString(cue.cueId, `${segment.sceneId ?? 'segment'}-cue-${index}`),
        type: readString(cue.type, 'semantic_sfx'),
        assetId: readString(cue.assetId),
        file: readString(cue.file),
        webSrc: readString(cue.webSrc),
        atMs: readNumber(cue.atMs, segment.startMs),
        volumeDb: readNumber(cue.volumeDb, -12),
        reason: readString(cue.reason, 'scene emphasis'),
      }));
    }),
  ];

  return (
    <>
      {bgmSrc ? (
        <Audio
          src={bgmSrc}
          loop
          volume={(frame: number) => {
            const fadeIn = interpolate(frame, [0, fps], [0, 1], {
              extrapolateLeft: 'clamp',
              extrapolateRight: 'clamp',
            });
            const fadeOut = interpolate(
              frame,
              [Math.max(0, durationInFrames - fps), durationInFrames],
              [1, 0],
              {
                extrapolateLeft: 'clamp',
                extrapolateRight: 'clamp',
              },
            );
            return dbToLinear(bgmDb) * Math.min(fadeIn, fadeOut);
          }}
        />
      ) : null}

      {props.audio.segments.map((segment: AudioSegment, index: number) => {
        const voiceSrc = srcFor(segment.webSrc ?? segment.voice?.file ?? segment.ttsPath);
        if (!voiceSrc) {
          return null;
        }

        return (
          <Sequence
            key={`${segment.sceneId ?? segment.id ?? 'voice'}-${index}`}
            from={msToFrames(segment.startMs, fps)}
            durationInFrames={msToFrames(segmentDurationMs(segment), fps)}
            premountFor={fps}
          >
            <Audio src={voiceSrc} volume={1} />
          </Sequence>
        );
      })}

      {cueItems.map((cue: AudioCue, index: number) => {
        const cueSrc = srcFor((cue as AudioCue & {webSrc?: string}).webSrc ?? cue.file);
        if (!cueSrc) {
          return null;
        }

        return (
          <Sequence
            key={`${cue.cueId}-${index}`}
            from={msToFrames(cue.atMs, fps)}
            durationInFrames={msToFrames(3200, fps)}
            premountFor={fps}
          >
            <Audio src={cueSrc} volume={dbToLinear(cue.volumeDb)} />
          </Sequence>
        );
      })}
    </>
  );
};

export const DailyAiNewsDynamicV11: React.FC<TimelineProps> = (props) => {
  const {fps} = useVideoConfig();
  const bundles = makeBundles(props);
  const initialOffsetMs = props.renderPlan?.video.initialOffsetMs ?? 0;

  return (
    <AbsoluteFill style={{backgroundColor: palette.bg, overflow: 'hidden'}}>
      <AudioLayer props={props} />
      {bundles.map((bundle: SceneBundle) => {
        const from = msToFrames(Math.max(0, bundle.page.startMs - initialOffsetMs), fps);
        const durationInFrames = msToFrames(bundle.durationMs, fps);

        return (
          <Sequence
            key={bundle.page.pageId}
            from={from}
            durationInFrames={durationInFrames}
            premountFor={fps}
          >
            <SceneRenderer bundle={bundle} props={props} />
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};

export default DailyAiNewsDynamicV11;