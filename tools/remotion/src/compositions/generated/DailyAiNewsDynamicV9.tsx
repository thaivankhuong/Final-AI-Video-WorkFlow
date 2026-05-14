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
  CaptionPhrase,
  RenderPlanPage,
  TimelineProps,
} from '../../types';

const {fontFamily} = loadFont('normal', {
  weights: ['400', '700', '900'],
  subsets: ['latin', 'vietnamese'],
});

const dbToLinear = (db: number) => Math.pow(10, db / 20);

const clamp = (value: number, min = 0, max = 1) =>
  Math.max(min, Math.min(max, value));

const msToFrames = (ms: number, fps: number) =>
  Math.max(1, Math.round((Math.max(0, ms) / 1000) * fps));

const srcFor = (src?: string | null) => {
  if (!src) return null;
  if (/^https?:\/\//i.test(src)) return src;
  return staticFile(src.replace(/\\/g, '/').replace(/^\/+/, ''));
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const readString = (value: unknown, fallback = '') =>
  typeof value === 'string' && value.trim() ? value : fallback;

const readNumber = (value: unknown, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

const safeStrings = (value: unknown) =>
  Array.isArray(value)
    ? value.filter(
        (item): item is string =>
          typeof item === 'string' && item.trim().length > 0,
      )
    : [];

const strip = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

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

const hardEase = (
  frame: number,
  input: [number, number],
  output: [number, number] = [0, 1],
) =>
  interpolate(frame, input, output, {
    easing: Easing.bezier(0.34, 1.56, 0.64, 1),
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

const softEase = (
  frame: number,
  input: [number, number],
  output: [number, number] = [0, 1],
) =>
  interpolate(frame, input, output, {
    easing: Easing.bezier(0.45, 0, 0.55, 1),
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

const splitHeadline = (headline: string) =>
  headline
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

const segmentDurationMs = (segment: AudioSegment) =>
  segment.voice?.durationMs ??
  segment.durationMs ??
  Math.max(
    1,
    (segment.endMs ?? segment.startMs + 6000) -
      segment.startMs -
      (segment.pauseAfterMs ?? 0),
  );

const fallbackPage = (segment: AudioSegment, index: number): RenderPlanPage => {
  const visual = segment.visual ?? segment.pageVisuals?.[0]?.visual ?? {};
  const durationMs = segmentDurationMs(segment);
  const pageType =
    segment.pageVisuals?.[0]?.pageType ??
    (segment.sceneType === 'hook'
      ? 'stat_spotlight'
      : segment.sceneType === 'important'
        ? 'impact_matrix'
        : segment.sceneType === 'summary'
          ? 'takeaway_punch'
          : 'explainer_stack');

  return {
    pageId: segment.sceneId ?? `page_${index + 1}`,
    sourceSceneId: segment.sceneId ?? `scene_${index + 1}`,
    pageType,
    startMs: segment.startMs,
    endMs: segment.startMs + durationMs,
    durationMs,
    motionEnergy: visual.motionEnergy ?? 'medium',
    transitionHint: visual.transitionHint,
    beats: {
      activation: {startOffsetMs: 0, endOffsetMs: Math.round(durationMs * 0.08)},
      primaryReveal: {
        startOffsetMs: Math.round(durationMs * 0.08),
        endOffsetMs: Math.round(durationMs * 0.22),
      },
      supportBeat: {
        startOffsetMs: Math.round(durationMs * 0.22),
        endOffsetMs: Math.round(durationMs * 0.34),
      },
      meaningBeat: {
        startOffsetMs: Math.round(durationMs * 0.34),
        endOffsetMs: Math.round(durationMs * 0.9),
      },
      exitPrep: {
        startOffsetMs: Math.round(durationMs * 0.9),
        endOffsetMs: durationMs,
      },
    },
    normalizedText: {
      headline: visual.headlineText ?? segment.screenText ?? segment.headlineText ?? '',
      subheadline: visual.bodyText ?? segment.bodyText ?? segment.spokenText ?? '',
      supportingPoints: safeStrings(visual.supportingPoints),
      keyStat: visual.keyStat ?? '',
      quoteText: visual.quoteText ?? '',
      visualEmphasis: safeStrings(visual.visualRole),
      captionMode: segment.captionMode ?? 'phrase_v1',
    },
    captionGroups: [],
    audioCues: [],
    mediaStrategy: visual.component ?? pageType,
    mediaAsset: {mode: visual.component ?? pageType, resolved: 'fallback'},
    factSourceRefs: [],
    theme: {backgroundStyle: visual.backgroundStyle, motionPreset: visual.motionEnergy},
  };
};

const getPages = (props: TimelineProps): RenderPlanPage[] => {
  if (props.renderPlan?.pages?.length) {
    return [...props.renderPlan.pages].sort((a, b) => a.startMs - b.startMs);
  }

  const scenes = props.scenes?.length ? props.scenes : props.audio.segments;
  return scenes.map(fallbackPage).sort((a, b) => a.startMs - b.startMs);
};

const getSegment = (props: TimelineProps, page: RenderPlanPage) =>
  [...(props.scenes ?? []), ...(props.audio?.segments ?? [])].find(
    (segment: AudioSegment) => segment.sceneId === page.sourceSceneId,
  );

const cueFromUnknown = (item: unknown): AudioCue | null => {
  if (!isRecord(item)) return null;
  const file =
    readString(item.file) ||
    readString(item.webSrc) ||
    readString(item.path) ||
    readString(item.src);

  if (!file) return null;

  return {
    cueId: readString(item.cueId) || readString(item.id) || file,
    type: readString(item.type, 'semantic_sfx'),
    assetId: readString(item.assetId) || readString(item.id),
    file,
    atMs: readNumber(item.atMs, 0),
    volumeDb: readNumber(item.volumeDb, -14),
    reason: readString(item.reason, 'scene emphasis'),
  };
};

const getAudioCues = (props: TimelineProps): AudioCue[] => {
  const pageCues = getPages(props).flatMap((page: RenderPlanPage) => page.audioCues ?? []);
  const segmentCues = (props.audio?.segments ?? []).flatMap((segment: AudioSegment) => {
    const direct = Array.isArray(segment.audio?.highlightSfx)
      ? segment.audio.highlightSfx
      : [];
    const sfx = Array.isArray(segment.sfx) ? segment.sfx : [];

    return [...direct, ...sfx]
      .map(cueFromUnknown)
      .filter((cue): cue is AudioCue => Boolean(cue));
  });

  const seen = new Set<string>();
  return [...pageCues, ...segmentCues].filter((cue: AudioCue) => {
    const key = `${cue.file}|${cue.atMs}|${cue.volumeDb}`;
    if (!cue.file || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

const getCaptionLines = (
  segment: AudioSegment | undefined,
  localMs: number,
  page: RenderPlanPage,
) => {
  const captions = segment?.captions;

  if (Array.isArray(captions) && captions.length > 0) {
    const active =
      captions.find(
        (caption: CaptionPhrase) =>
          localMs >= caption.startMs && localMs < caption.endMs,
      ) ?? captions[captions.length - 1];

    if (active?.lines?.length) return active.lines;
    if (active?.text) return active.text.split('\n');
  }

  const groups = page.captionGroups ?? [];
  const activeGroup = groups.find(
    (group) =>
      localMs + page.startMs >= group.startMs &&
      localMs + page.startMs < group.startMs + group.durationMs,
  );

  if (activeGroup) {
    const point =
      page.normalizedText.supportingPoints[
        activeGroup.phraseIndex %
          Math.max(1, page.normalizedText.supportingPoints.length)
      ];
    if (point) return [point];
  }

  return page.normalizedText.supportingPoints.length
    ? [page.normalizedText.supportingPoints[0]]
    : [page.normalizedText.headline.replace(/\n/g, ' ')];
};

type Palette = {
  bg: string;
  ink: string;
  dim: string;
  line: string;
  panel: string;
  hot: string;
  cool: string;
  warning: string;
};

const palettes: Palette[] = [
  {
    bg: '#07080a',
    ink: '#fff7ed',
    dim: '#fed7aa',
    line: 'rgba(255,247,237,0.22)',
    panel: 'rgba(255,247,237,0.075)',
    hot: '#ff3b21',
    cool: '#22d3ee',
    warning: '#facc15',
  },
  {
    bg: '#061114',
    ink: '#ecfeff',
    dim: '#a5f3fc',
    line: 'rgba(165,243,252,0.22)',
    panel: 'rgba(236,254,255,0.075)',
    hot: '#f97316',
    cool: '#22d3ee',
    warning: '#a3e635',
  },
  {
    bg: '#12090d',
    ink: '#fff1f2',
    dim: '#fecdd3',
    line: 'rgba(254,205,211,0.22)',
    panel: 'rgba(255,241,242,0.075)',
    hot: '#fb7185',
    cool: '#38bdf8',
    warning: '#fbbf24',
  },
  {
    bg: '#06110d',
    ink: '#f0fdf4',
    dim: '#bbf7d0',
    line: 'rgba(187,247,208,0.22)',
    panel: 'rgba(240,253,244,0.075)',
    hot: '#f59e0b',
    cool: '#22c55e',
    warning: '#38bdf8',
  },
  {
    bg: '#090a13',
    ink: '#f8fafc',
    dim: '#ddd6fe',
    line: 'rgba(221,214,254,0.22)',
    panel: 'rgba(248,250,252,0.075)',
    hot: '#8b5cf6',
    cool: '#7dd3fc',
    warning: '#facc15',
  },
];

const paletteFor = (index: number) => palettes[index % palettes.length];

type SceneMode =
  | 'memo-impact'
  | 'quote-deposition'
  | 'question-pressure'
  | 'evidence-topology'
  | 'workload-friction'
  | 'behavior-trail'
  | 'contradiction-lock'
  | 'safety-gate'
  | 'structure-fault'
  | 'open-ending';

const modeFor = (page: RenderPlanPage, index: number): SceneMode => {
  const text = strip(
    `${page.pageType} ${page.normalizedText.headline} ${page.normalizedText.subheadline} ${page.normalizedText.visualEmphasis.join(' ')}`,
  );

  if (index === 0 || text.includes('52 trang') || text.includes('memo')) {
    return 'memo-impact';
  }
  if (text.includes('quote') || text.includes('tuyen bo')) return 'quote-deposition';
  if (text.includes('cau hoi') || text.includes('question')) return 'question-pressure';
  if (text.includes('toan canh') || text.includes('thieu minh bach')) {
    return 'evidence-topology';
  }
  if (text.includes('cong viec') || text.includes('kho khan')) {
    return 'workload-friction';
  }
  if (text.includes('hanh vi') || text.includes('noi doi')) return 'behavior-trail';
  if (text.includes('jason kwon') || text.includes('khong trung')) {
    return 'contradiction-lock';
  }
  if (text.includes('an toan') || text.includes('hoi dong')) return 'safety-gate';
  if (text.includes('cau truc') || text.includes('stakes')) return 'structure-fault';

  return 'open-ending';
};

const LayeredBackdrop: React.FC<{
  palette: Palette;
  frame: number;
  durationFrames: number;
  mode: SceneMode;
}> = ({palette, frame, durationFrames, mode}) => {
  const drift = softEase(frame, [0, durationFrames], [0, 1]);
  const scan = (frame % 90) / 90;
  const warm = mode === 'structure-fault' || mode === 'workload-friction';

  return (
    <AbsoluteFill style={{backgroundColor: palette.bg, overflow: 'hidden'}}>
      <AbsoluteFill
        style={{
          background: `radial-gradient(circle at ${18 + drift * 42}% ${
            12 + drift * 18
          }%, ${
            warm ? 'rgba(251,113,133,0.22)' : 'rgba(34,211,238,0.20)'
          } 0%, transparent 28%),
            radial-gradient(circle at ${82 - drift * 38}% ${
              84 - drift * 26
            }%, rgba(250,204,21,0.15) 0%, transparent 24%),
            linear-gradient(135deg, ${palette.bg} 0%, #111827 48%, ${
              palette.bg
            } 100%)`,
        }}
      />
      <AbsoluteFill
        style={{
          opacity: 0.24,
          backgroundImage: `linear-gradient(${palette.line} 1px, transparent 1px), linear-gradient(90deg, ${palette.line} 1px, transparent 1px)`,
          backgroundSize: mode === 'memo-impact' ? '54px 54px' : '88px 88px',
          transform: `translateY(${drift * -64}px)`,
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: `${scan * 100}%`,
          height: 2,
          background: `linear-gradient(90deg, transparent, ${palette.cool}, transparent)`,
          opacity: mode === 'quote-deposition' ? 0.18 : 0.34,
        }}
      />
    </AbsoluteFill>
  );
};

const CaptionRail: React.FC<{
  lines: string[];
  palette: Palette;
  frame: number;
  high?: boolean;
}> = ({lines, palette, frame, high}) => {
  const enter = ease(frame, [8, 24]);

  return (
    <div
      style={{
        position: 'absolute',
        left: 56,
        right: 56,
        bottom: 54,
        display: 'flex',
        justifyContent: high ? 'flex-start' : 'center',
        opacity: enter,
        transform: `translateY(${(1 - enter) * 20}px)`,
      }}
    >
      <div
        style={{
          maxWidth: high ? 760 : 890,
          padding: '18px 24px',
          background: 'rgba(0,0,0,0.48)',
          outline: `1px solid ${palette.line}`,
          boxShadow: '0 22px 80px rgba(0,0,0,0.36)',
        }}
      >
        {lines.map((line, index) => (
          <div
            key={`${line}-${index}`}
            style={{
              color: index === 0 ? palette.ink : palette.dim,
              fontSize: high ? 42 : 38,
              fontWeight: index === 0 ? 900 : 700,
              lineHeight: 1.08,
              letterSpacing: 0,
              textTransform: 'uppercase',
            }}
          >
            {line}
          </div>
        ))}
      </div>
    </div>
  );
};

const SourceBug: React.FC<{
  props: TimelineProps;
  palette: Palette;
  frame: number;
}> = ({props, palette, frame}) => {
  const article = isRecord(props.article) ? props.article : {};
  const source = readString(article.source, 'daily ai news');
  const score = readNumber(article.score, 0);
  const enter = ease(frame, [0, 20]);

  return (
    <div
      style={{
        position: 'absolute',
        top: 38,
        left: 44,
        right: 44,
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        opacity: 0.72 * enter,
        color: palette.dim,
        fontSize: 20,
        fontWeight: 900,
        textTransform: 'uppercase',
      }}
    >
      <span>{source}</span>
      <span>{score ? `signal ${score.toFixed(1)}` : props.language}</span>
    </div>
  );
};

type SceneProps = {
  page: RenderPlanPage;
  index: number;
  segment: AudioSegment | undefined;
  timeline: TimelineProps;
};

const MemoImpact: React.FC<
  SceneProps & {palette: Palette; frame: number; durationFrames: number}
> = ({page, palette, frame, durationFrames}) => {
  const title = splitHeadline(page.normalizedText.headline);
  const stat = page.normalizedText.keyStat || title[1] || '52 trang';
  const slam = hardEase(frame, [4, 28]);
  const reveal = ease(frame, [20, 48]);
  const exit = 1 - ease(frame, [durationFrames - 20, durationFrames]);

  return (
    <>
      <div
        style={{
          position: 'absolute',
          inset: '142px 58px 260px 58px',
          transform: `rotate(${interpolate(slam, [0, 1], [-8, -1.2])}deg) scale(${
            0.92 + slam * 0.08
          })`,
          opacity: exit,
          background: '#f8fafc',
          boxShadow: `0 40px 110px rgba(0,0,0,0.46), -18px 18px 0 ${palette.hot}`,
          padding: 54,
          color: '#111827',
        }}
      >
        <div
          style={{
            fontSize: 24,
            fontWeight: 900,
            textTransform: 'uppercase',
            color: '#dc2626',
          }}
        >
          board memo / sealed
        </div>
        <div
          style={{
            fontSize: 178,
            lineHeight: 0.85,
            fontWeight: 900,
            marginTop: 40,
            letterSpacing: 0,
          }}
        >
          {stat}
        </div>
        <div
          style={{
            height: 8,
            background: palette.hot,
            width: `${34 + reveal * 56}%`,
            marginTop: 28,
          }}
        />
        <div
          style={{
            fontSize: 56,
            lineHeight: 1,
            fontWeight: 900,
            marginTop: 36,
            maxWidth: 760,
          }}
        >
          {title[0] ?? 'Memo file'}
        </div>
        <div
          style={{
            fontSize: 31,
            lineHeight: 1.18,
            fontWeight: 700,
            marginTop: 36,
            color: '#334155',
          }}
        >
          {page.normalizedText.subheadline}
        </div>
      </div>
      {page.normalizedText.supportingPoints.slice(0, 3).map((point, i) => {
        const p = ease(frame, [36 + i * 10, 58 + i * 10]);

        return (
          <div
            key={point}
            style={{
              position: 'absolute',
              left: 74 + i * 34,
              bottom: 210 - i * 54,
              padding: '16px 20px',
              background: i === 2 ? palette.hot : palette.panel,
              color: i === 2 ? '#fff' : palette.ink,
              outline: `1px solid ${palette.line}`,
              fontSize: 24,
              fontWeight: 900,
              opacity: p,
              transform: `translateX(${(1 - p) * -80}px)`,
            }}
          >
            {point}
          </div>
        );
      })}
    </>
  );
};

const QuoteDeposition: React.FC<SceneProps & {palette: Palette; frame: number}> = ({
  page,
  palette,
  frame,
}) => {
  const reveal = ease(frame, [12, 42]);
  const quote = page.normalizedText.quoteText || page.normalizedText.subheadline;
  const words = quote.split(' ').slice(0, 26);
  const cursor = Math.floor(ease(frame, [36, 126], [0, words.length]));

  return (
    <>
      <div
        style={{
          position: 'absolute',
          top: 160,
          left: 72,
          right: 72,
          color: palette.ink,
          transform: `translateY(${(1 - reveal) * 44}px)`,
          opacity: reveal,
        }}
      >
        <div
          style={{
            fontSize: 23,
            fontWeight: 900,
            color: palette.warning,
            textTransform: 'uppercase',
          }}
        >
          court record playback
        </div>
        <div
          style={{
            fontSize: 80,
            lineHeight: 0.92,
            fontWeight: 900,
            marginTop: 18,
            whiteSpace: 'pre-line',
          }}
        >
          {page.normalizedText.headline}
        </div>
      </div>
      <div
        style={{
          position: 'absolute',
          left: 86,
          right: 86,
          top: 520,
          padding: '42px 38px 48px',
          background: 'rgba(255,255,255,0.94)',
          color: '#111827',
          boxShadow: `0 34px 100px rgba(0,0,0,0.42), inset 8px 0 0 ${palette.warning}`,
          transform: `translateX(${(1 - reveal) * 120}px)`,
          opacity: reveal,
        }}
      >
        <div style={{fontSize: 90, lineHeight: 0.7, color: palette.hot, fontWeight: 900}}>
          "
        </div>
        <div style={{fontSize: 39, lineHeight: 1.18, fontWeight: 800}}>
          {words.slice(0, cursor).join(' ')}
        </div>
        <div
          style={{
            width: 26,
            height: 48,
            background: palette.hot,
            opacity: frame % 24 < 12 ? 1 : 0,
            marginTop: 10,
          }}
        />
      </div>
      <div
        style={{
          position: 'absolute',
          left: 86,
          right: 86,
          bottom: 180,
          display: 'flex',
          gap: 12,
        }}
      >
        {page.normalizedText.supportingPoints.slice(0, 3).map((point, i) => (
          <div
            key={point}
            style={{
              flex: 1,
              height: 78,
              padding: 14,
              background: palette.panel,
              outline: `1px solid ${palette.line}`,
              color: palette.dim,
              fontSize: 19,
              fontWeight: 900,
              textTransform: 'uppercase',
              opacity: ease(frame, [72 + i * 8, 92 + i * 8]),
            }}
          >
            {point}
          </div>
        ))}
      </div>
    </>
  );
};

const QuestionPressure: React.FC<SceneProps & {palette: Palette; frame: number}> = ({
  page,
  palette,
  frame,
}) => {
  const split = ease(frame, [8, 40], [0, 1]);
  const pulse = Math.sin(frame / 7) * 0.5 + 0.5;

  return (
    <>
      <div style={{position: 'absolute', inset: 0, display: 'grid', gridTemplateColumns: '1fr 1fr'}}>
        <div
          style={{
            background: `linear-gradient(180deg, rgba(251,113,133,${
              0.18 + pulse * 0.12
            }), transparent)`,
            transform: `translateX(${(1 - split) * -100}%)`,
          }}
        />
        <div
          style={{
            background: `linear-gradient(180deg, rgba(56,189,248,${
              0.18 + pulse * 0.12
            }), transparent)`,
            transform: `translateX(${(1 - split) * 100}%)`,
          }}
        />
      </div>
      <div
        style={{
          position: 'absolute',
          left: '50%',
          top: 130,
          bottom: 210,
          width: 3,
          background: palette.line,
          transform: `translateX(-50%) scaleY(${split})`,
          transformOrigin: 'top',
        }}
      />
      <div style={{position: 'absolute', left: 64, top: 210, width: 420, color: palette.ink}}>
        <div style={{fontSize: 25, fontWeight: 900, color: palette.hot, textTransform: 'uppercase'}}>
          Murati asks
        </div>
        <div
          style={{
            fontSize: 90,
            lineHeight: 0.9,
            fontWeight: 900,
            whiteSpace: 'pre-line',
            marginTop: 20,
          }}
        >
          {page.normalizedText.headline}
        </div>
      </div>
      <div
        style={{
          position: 'absolute',
          right: 64,
          top: 360,
          width: 420,
          color: palette.ink,
          textAlign: 'right',
        }}
      >
        <div
          style={{
            fontSize: 180,
            lineHeight: 0.8,
            fontWeight: 900,
            color: palette.warning,
            transform: `scale(${0.82 + split * 0.18})`,
          }}
        >
          ?
        </div>
        <div style={{fontSize: 31, lineHeight: 1.15, fontWeight: 800, color: palette.dim}}>
          {page.normalizedText.subheadline}
        </div>
      </div>
      <div
        style={{
          position: 'absolute',
          left: 76,
          right: 76,
          bottom: 205,
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 1fr)',
          gap: 14,
        }}
      >
        {page.normalizedText.supportingPoints.slice(0, 3).map((point, i) => (
          <div
            key={point}
            style={{
              padding: 18,
              minHeight: 104,
              background: i === 2 ? palette.hot : palette.panel,
              outline: `1px solid ${palette.line}`,
              color: palette.ink,
              fontSize: 24,
              lineHeight: 1.05,
              fontWeight: 900,
              opacity: ease(frame, [40 + i * 9, 58 + i * 9]),
            }}
          >
            {point}
          </div>
        ))}
      </div>
    </>
  );
};

const EvidenceTopology: React.FC<SceneProps & {palette: Palette; frame: number}> = ({
  page,
  palette,
  frame,
}) => {
  const points = page.normalizedText.supportingPoints.slice(0, 3);
  const title = splitHeadline(page.normalizedText.headline);

  return (
    <>
      <div style={{position: 'absolute', left: 56, right: 56, top: 138, color: palette.ink}}>
        <div style={{fontSize: 24, fontWeight: 900, color: palette.cool, textTransform: 'uppercase'}}>
          evidence map
        </div>
        <div style={{fontSize: 78, lineHeight: 0.94, fontWeight: 900, marginTop: 18}}>
          {title.join(' ')}
        </div>
      </div>
      <svg width="1080" height="1920" style={{position: 'absolute', inset: 0}}>
        {[0, 1, 2].map((i) => {
          const p = ease(frame, [34 + i * 16, 64 + i * 16]);
          const x1 = 180 + i * 190;
          const y1 = 690 + i * 110;
          const x2 = 780 - i * 110;
          const y2 = 590 + i * 205;

          return (
            <line
              key={i}
              x1={x1}
              y1={y1}
              x2={x1 + (x2 - x1) * p}
              y2={y1 + (y2 - y1) * p}
              stroke={i === 1 ? palette.warning : palette.cool}
              strokeWidth="5"
              opacity="0.78"
            />
          );
        })}
      </svg>
      {points.map((point, i) => {
        const p = ease(frame, [24 + i * 15, 52 + i * 15]);

        return (
          <div
            key={point}
            style={{
              position: 'absolute',
              left: [98, 526, 230][i],
              top: [608, 760, 980][i],
              width: [360, 410, 520][i],
              padding: '28px 26px',
              background: i === 1 ? 'rgba(255,255,255,0.92)' : palette.panel,
              color: i === 1 ? '#111827' : palette.ink,
              outline: `1px solid ${i === 1 ? 'rgba(255,255,255,0.9)' : palette.line}`,
              boxShadow: '0 26px 90px rgba(0,0,0,0.34)',
              fontSize: i === 1 ? 40 : 34,
              lineHeight: 1,
              fontWeight: 900,
              opacity: p,
              transform: `translateY(${(1 - p) * 60}px) rotate(${[-2, 1.5, -1][i]}deg)`,
            }}
          >
            {point}
          </div>
        );
      })}
      <div
        style={{
          position: 'absolute',
          left: 70,
          right: 70,
          bottom: 205,
          color: palette.dim,
          fontSize: 30,
          lineHeight: 1.16,
          fontWeight: 700,
        }}
      >
        {page.normalizedText.subheadline}
      </div>
    </>
  );
};

const WorkloadFriction: React.FC<SceneProps & {palette: Palette; frame: number}> = ({
  page,
  palette,
  frame,
}) => {
  const force = ease(frame, [18, 54]);
  const shake = Math.sin(frame * 0.9) * (1 - clamp(frame / 90)) * 10;
  const points = page.normalizedText.supportingPoints.slice(0, 3);

  return (
    <>
      <div style={{position: 'absolute', left: 56, top: 132, color: palette.ink}}>
        <div style={{fontSize: 26, fontWeight: 900, color: palette.hot, textTransform: 'uppercase'}}>
          pressure inside the org
        </div>
        <div
          style={{
            fontSize: 96,
            lineHeight: 0.88,
            fontWeight: 900,
            whiteSpace: 'pre-line',
            marginTop: 24,
          }}
        >
          {page.normalizedText.headline}
        </div>
      </div>
      <div
        style={{
          position: 'absolute',
          left: 84,
          right: 84,
          top: 560,
          height: 560,
          outline: `2px solid ${palette.line}`,
          background: 'rgba(0,0,0,0.22)',
          overflow: 'hidden',
        }}
      >
        {points.map((point, i) => {
          const p = ease(frame, [32 + i * 12, 64 + i * 12]);
          const x = i === 0 ? 0 : i === 1 ? 1 : 0.5;

          return (
            <div
              key={point}
              style={{
                position: 'absolute',
                left: `${12 + x * 40}%`,
                top: `${12 + i * 25}%`,
                width: i === 1 ? 390 : 330,
                padding: 26,
                background: i === 0 ? palette.hot : i === 1 ? palette.warning : palette.cool,
                color: '#061014',
                fontSize: 35,
                fontWeight: 900,
                lineHeight: 0.98,
                opacity: p,
                transform: `translate(${(1 - p) * (i === 1 ? 180 : -180)}px, ${shake}px) rotate(${
                  [-4, 3, -1][i]
                }deg)`,
              }}
            >
              {point}
            </div>
          );
        })}
        <div
          style={{
            position: 'absolute',
            left: `${force * 62}%`,
            top: 0,
            bottom: 0,
            width: 8,
            background: palette.ink,
            opacity: 0.82,
          }}
        />
      </div>
      <div
        style={{
          position: 'absolute',
          left: 84,
          right: 84,
          bottom: 194,
          color: palette.dim,
          fontSize: 31,
          lineHeight: 1.18,
          fontWeight: 800,
        }}
      >
        {page.normalizedText.subheadline}
      </div>
    </>
  );
};

const BehaviorTrail: React.FC<SceneProps & {palette: Palette; frame: number}> = ({
  page,
  palette,
  frame,
}) => {
  const points = page.normalizedText.supportingPoints.slice(0, 3);
  const trace = ease(frame, [34, 126]);

  return (
    <>
      <div style={{position: 'absolute', top: 128, left: 64, right: 64, color: palette.ink}}>
        <div style={{fontSize: 84, lineHeight: 0.92, fontWeight: 900, whiteSpace: 'pre-line'}}>
          {page.normalizedText.headline}
        </div>
        <div style={{fontSize: 26, fontWeight: 900, color: palette.warning, textTransform: 'uppercase', marginTop: 18}}>
          pattern, not one-off
        </div>
      </div>
      <svg width="1080" height="1920" style={{position: 'absolute', inset: 0}}>
        <path
          d={`M 150 620 C 330 520, 420 760, 560 720 S 730 930, 890 ${
            950 + trace * 240
          }`}
          fill="none"
          stroke={palette.hot}
          strokeWidth="9"
          strokeDasharray="26 18"
          strokeDashoffset={(1 - trace) * 500}
          opacity="0.86"
        />
      </svg>
      {points.map((point, i) => {
        const p = ease(frame, [42 + i * 24, 70 + i * 24]);

        return (
          <div
            key={point}
            style={{
              position: 'absolute',
              left: [86, 470, 220][i],
              top: [560, 760, 1020][i],
              width: [360, 440, 560][i],
              padding: '22px 24px',
              background: i === 2 ? palette.hot : palette.panel,
              outline: `1px solid ${palette.line}`,
              color: palette.ink,
              fontSize: 34,
              lineHeight: 1,
              fontWeight: 900,
              opacity: p,
              transform: `scale(${0.92 + p * 0.08})`,
            }}
          >
            {point}
          </div>
        );
      })}
      <div
        style={{
          position: 'absolute',
          left: 74,
          right: 74,
          bottom: 200,
          color: palette.dim,
          fontSize: 30,
          lineHeight: 1.18,
          fontWeight: 700,
        }}
      >
        {page.normalizedText.subheadline}
      </div>
    </>
  );
};

const ContradictionLock: React.FC<SceneProps & {palette: Palette; frame: number}> = ({
  page,
  palette,
  frame,
}) => {
  const close = ease(frame, [28, 74]);
  const punch = hardEase(frame, [76, 102]);

  return (
    <>
      <div
        style={{
          position: 'absolute',
          inset: '150px 60px 330px 60px',
          display: 'grid',
          gridTemplateRows: '1fr 170px 1fr',
          gap: 18,
        }}
      >
        <div
          style={{
            background: 'rgba(34,211,238,0.18)',
            outline: `1px solid ${palette.cool}`,
            padding: 34,
            transform: `translateX(${(1 - close) * -210}px)`,
            opacity: ease(frame, [10, 38]),
          }}
        >
          <div style={{fontSize: 28, fontWeight: 900, color: palette.cool}}>Jason Kwon</div>
          <div style={{fontSize: 52, lineHeight: 0.95, fontWeight: 900, color: palette.ink, marginTop: 18}}>
            message relayed
          </div>
        </div>
        <div
          style={{
            display: 'grid',
            placeItems: 'center',
            color: palette.hot,
            fontSize: 140,
            fontWeight: 900,
            transform: `scale(${0.8 + punch * 0.25})`,
          }}
        >
          !=
        </div>
        <div
          style={{
            background: 'rgba(251,113,133,0.18)',
            outline: `1px solid ${palette.hot}`,
            padding: 34,
            transform: `translateX(${(1 - close) * 210}px)`,
            opacity: ease(frame, [20, 48]),
          }}
        >
          <div style={{fontSize: 28, fontWeight: 900, color: palette.hot}}>Altman</div>
          <div style={{fontSize: 52, lineHeight: 0.95, fontWeight: 900, color: palette.ink, marginTop: 18}}>
            words claimed
          </div>
        </div>
      </div>
      <div style={{position: 'absolute', left: 64, right: 64, bottom: 192, color: palette.ink}}>
        <div style={{fontSize: 86, lineHeight: 0.9, fontWeight: 900, whiteSpace: 'pre-line'}}>
          {page.normalizedText.headline}
        </div>
        <div style={{fontSize: 31, lineHeight: 1.16, fontWeight: 800, color: palette.dim, marginTop: 24}}>
          {page.normalizedText.subheadline}
        </div>
      </div>
    </>
  );
};

const SafetyGate: React.FC<SceneProps & {palette: Palette; frame: number}> = ({
  page,
  palette,
  frame,
}) => {
  const gate = ease(frame, [28, 70]);
  const points = page.normalizedText.supportingPoints.slice(0, 3);

  return (
    <>
      <div style={{position: 'absolute', left: 72, right: 72, top: 136, textAlign: 'center', color: palette.ink}}>
        <div style={{fontSize: 25, fontWeight: 900, color: palette.cool, textTransform: 'uppercase'}}>
          manual override
        </div>
        <div style={{fontSize: 90, lineHeight: 0.92, fontWeight: 900, whiteSpace: 'pre-line', marginTop: 20}}>
          {page.normalizedText.headline}
        </div>
      </div>
      <div
        style={{
          position: 'absolute',
          left: 160,
          right: 160,
          top: 570,
          height: 520,
          outline: `3px solid ${palette.cool}`,
          borderRadius: 260,
          overflow: 'hidden',
          boxShadow: `0 0 80px rgba(34,211,238,0.22)`,
        }}
      >
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: `conic-gradient(from ${frame * 2}deg, transparent, ${palette.cool}, transparent, ${palette.warning}, transparent)`,
            opacity: 0.28,
          }}
        />
        <div
          style={{
            position: 'absolute',
            left: 56,
            right: 56,
            top: `${52 - gate * 28}%`,
            height: 12,
            background: palette.ink,
            boxShadow: `0 0 38px ${palette.cool}`,
          }}
        />
        <div
          style={{
            position: 'absolute',
            inset: 58,
            display: 'grid',
            placeItems: 'center',
            background: 'rgba(0,0,0,0.42)',
            borderRadius: 220,
            color: palette.ink,
            fontSize: 118,
            fontWeight: 900,
          }}
        >
          SAFE
        </div>
      </div>
      <div
        style={{
          position: 'absolute',
          left: 72,
          right: 72,
          bottom: 190,
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 1fr)',
          gap: 12,
        }}
      >
        {points.map((point, i) => (
          <div
            key={point}
            style={{
              padding: 18,
              minHeight: 96,
              background: i === 1 ? palette.cool : palette.panel,
              color: i === 1 ? '#031014' : palette.ink,
              outline: `1px solid ${palette.line}`,
              fontSize: 23,
              fontWeight: 900,
              lineHeight: 1.04,
              opacity: ease(frame, [58 + i * 8, 76 + i * 8]),
            }}
          >
            {point}
          </div>
        ))}
      </div>
    </>
  );
};

const StructureFault: React.FC<SceneProps & {palette: Palette; frame: number}> = ({
  page,
  palette,
  frame,
}) => {
  const crack = ease(frame, [20, 92]);
  const points = page.normalizedText.supportingPoints.slice(0, 3);

  return (
    <>
      <div style={{position: 'absolute', left: 58, right: 58, top: 122, color: palette.ink}}>
        <div style={{fontSize: 118, lineHeight: 0.84, fontWeight: 900, whiteSpace: 'pre-line'}}>
          {page.normalizedText.headline}
        </div>
        <div style={{fontSize: 26, color: palette.hot, fontWeight: 900, textTransform: 'uppercase', marginTop: 22}}>
          leadership fault line
        </div>
      </div>
      <svg width="1080" height="1920" style={{position: 'absolute', inset: 0}}>
        <polyline
          points="520,430 470,610 560,760 500,910 610,1110 560,1300"
          fill="none"
          stroke={palette.warning}
          strokeWidth="12"
          strokeLinecap="square"
          strokeDasharray="1300"
          strokeDashoffset={(1 - crack) * 1300}
        />
      </svg>
      <div
        style={{
          position: 'absolute',
          left: 78,
          right: 78,
          top: 610,
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 18,
        }}
      >
        {points.map((point, i) => (
          <div
            key={point}
            style={{
              gridColumn: i === 2 ? '1 / span 2' : undefined,
              minHeight: i === 2 ? 170 : 250,
              padding: 28,
              background: i === 0 ? palette.hot : i === 1 ? palette.panel : 'rgba(255,255,255,0.92)',
              color: i === 2 ? '#111827' : palette.ink,
              outline: `1px solid ${palette.line}`,
              fontSize: i === 2 ? 50 : 38,
              fontWeight: 900,
              lineHeight: 0.98,
              opacity: ease(frame, [46 + i * 16, 74 + i * 16]),
              transform: `translateY(${Math.sin((frame + i * 18) / 12) * 5}px)`,
            }}
          >
            {point}
          </div>
        ))}
      </div>
      <div
        style={{
          position: 'absolute',
          left: 78,
          right: 78,
          bottom: 184,
          color: palette.dim,
          fontSize: 31,
          lineHeight: 1.16,
          fontWeight: 800,
        }}
      >
        {page.normalizedText.subheadline}
      </div>
    </>
  );
};

const OpenEnding: React.FC<
  SceneProps & {palette: Palette; frame: number; durationFrames: number}
> = ({page, palette, frame, durationFrames}) => {
  const reveal = softEase(frame, [16, 70]);
  const stat = page.normalizedText.keyStat || '52 trang';
  const fade = 1 - ease(frame, [durationFrames - 26, durationFrames]);

  return (
    <>
      <div
        style={{
          position: 'absolute',
          inset: '168px 70px 214px 70px',
          color: palette.ink,
          opacity: fade,
        }}
      >
        <div style={{fontSize: 24, fontWeight: 900, color: palette.warning, textTransform: 'uppercase'}}>
          unclosed file
        </div>
        <div
          style={{
            fontSize: 104,
            lineHeight: 0.86,
            fontWeight: 900,
            whiteSpace: 'pre-line',
            marginTop: 26,
            transform: `translateY(${(1 - reveal) * 50}px)`,
            opacity: reveal,
          }}
        >
          {page.normalizedText.headline}
        </div>
        <div style={{marginTop: 54, height: 420, position: 'relative'}}>
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              style={{
                position: 'absolute',
                left: 50 + i * 58,
                top: 36 + i * 22,
                width: 590,
                height: 320,
                background: i === 3 ? '#f8fafc' : palette.panel,
                outline: `1px solid ${palette.line}`,
                transform: `rotate(${-7 + i * 3}deg) translateY(${(1 - reveal) * 70}px)`,
                opacity: ease(frame, [30 + i * 8, 54 + i * 8]),
              }}
            >
              {i === 3 ? (
                <div style={{padding: 42, color: '#111827'}}>
                  <div style={{fontSize: 94, fontWeight: 900, lineHeight: 0.86}}>{stat}</div>
                  <div style={{marginTop: 24, height: 7, background: palette.hot, width: '76%'}} />
                  <div style={{fontSize: 28, fontWeight: 900, marginTop: 26, textTransform: 'uppercase'}}>
                    memo remains active
                  </div>
                </div>
              ) : null}
            </div>
          ))}
        </div>
        <div style={{fontSize: 34, lineHeight: 1.13, fontWeight: 800, color: palette.dim, marginTop: 14}}>
          {page.normalizedText.subheadline}
        </div>
      </div>
    </>
  );
};

const SceneRenderer: React.FC<SceneProps> = ({page, index, segment, timeline}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const durationFrames = msToFrames(page.durationMs, fps);
  const localMs = (frame / fps) * 1000;
  const palette = paletteFor(index);
  const mode = modeFor(page, index);
  const captions = getCaptionLines(segment, localMs, page);
  const highCaption = mode === 'memo-impact' || mode === 'structure-fault';

  return (
    <AbsoluteFill style={{fontFamily, overflow: 'hidden'}}>
      <LayeredBackdrop palette={palette} frame={frame} durationFrames={durationFrames} mode={mode} />
      <SourceBug props={timeline} palette={palette} frame={frame} />
      {mode === 'memo-impact' ? (
        <MemoImpact page={page} index={index} segment={segment} timeline={timeline} palette={palette} frame={frame} durationFrames={durationFrames} />
      ) : null}
      {mode === 'quote-deposition' ? (
        <QuoteDeposition page={page} index={index} segment={segment} timeline={timeline} palette={palette} frame={frame} />
      ) : null}
      {mode === 'question-pressure' ? (
        <QuestionPressure page={page} index={index} segment={segment} timeline={timeline} palette={palette} frame={frame} />
      ) : null}
      {mode === 'evidence-topology' ? (
        <EvidenceTopology page={page} index={index} segment={segment} timeline={timeline} palette={palette} frame={frame} />
      ) : null}
      {mode === 'workload-friction' ? (
        <WorkloadFriction page={page} index={index} segment={segment} timeline={timeline} palette={palette} frame={frame} />
      ) : null}
      {mode === 'behavior-trail' ? (
        <BehaviorTrail page={page} index={index} segment={segment} timeline={timeline} palette={palette} frame={frame} />
      ) : null}
      {mode === 'contradiction-lock' ? (
        <ContradictionLock page={page} index={index} segment={segment} timeline={timeline} palette={palette} frame={frame} />
      ) : null}
      {mode === 'safety-gate' ? (
        <SafetyGate page={page} index={index} segment={segment} timeline={timeline} palette={palette} frame={frame} />
      ) : null}
      {mode === 'structure-fault' ? (
        <StructureFault page={page} index={index} segment={segment} timeline={timeline} palette={palette} frame={frame} />
      ) : null}
      {mode === 'open-ending' ? (
        <OpenEnding page={page} index={index} segment={segment} timeline={timeline} palette={palette} frame={frame} durationFrames={durationFrames} />
      ) : null}
      <CaptionRail lines={captions} palette={palette} frame={frame} high={highCaption} />
    </AbsoluteFill>
  );
};

const AudioLayer: React.FC<{props: TimelineProps}> = ({props}) => {
  const {fps} = useVideoConfig();
  const totalFrames = msToFrames(props.totalDurationMs, fps);
  const bgSrc = srcFor(props.audio?.backgroundMusic?.webSrc ?? props.audio?.backgroundMusic?.file);
  const bg = props.audio?.backgroundMusic;
  const cueList = getAudioCues(props);

  return (
    <>
      {bgSrc ? (
        <Audio
          src={bgSrc}
          loop
          volume={(frame) => {
            const fadeIn = ease(frame, [0, msToFrames(bg?.fadeInMs ?? 600, fps)]);
            const fadeOut =
              1 -
              ease(frame, [
                Math.max(0, totalFrames - msToFrames(bg?.fadeOutMs ?? 900, fps)),
                totalFrames,
              ]);

            return dbToLinear(bg?.volumeWhenVoiceDb ?? -24) * fadeIn * fadeOut;
          }}
        />
      ) : null}

      {(props.audio?.segments ?? [])
        .filter((segment: AudioSegment) =>
          Boolean(srcFor(segment.webSrc ?? segment.voice?.file ?? segment.ttsPath))
        )
        .map((segment: AudioSegment, index: number) => {
          const voiceSrc = srcFor(segment.webSrc ?? segment.voice?.file ?? segment.ttsPath)!;

          return (
            <Sequence
              key={`${segment.sceneId ?? segment.id ?? index}-voice`}
              from={msToFrames(segment.startMs, fps)}
              durationInFrames={msToFrames(segmentDurationMs(segment), fps)}
              premountFor={fps}
            >
              <Audio src={voiceSrc} volume={1} />
            </Sequence>
          );
        })}

      {cueList
        .filter((cue: AudioCue) => Boolean(srcFor(cue.file)))
        .map((cue: AudioCue) => {
          const src = srcFor(cue.file)!;

          return (
            <Sequence
              key={`${cue.cueId}-${cue.atMs}`}
              from={msToFrames(cue.atMs, fps)}
              durationInFrames={Math.max(8, fps * 4)}
              premountFor={fps}
            >
              <Audio src={src} volume={dbToLinear(cue.volumeDb)} />
            </Sequence>
          );
        })}
    </>
  );
};

export const DailyAiNewsDynamicV9: React.FC<TimelineProps> = (props) => {
  const {fps} = useVideoConfig();
  const pages = getPages(props);

  return (
    <AbsoluteFill style={{backgroundColor: '#050609'}}>
      {pages.map((page: RenderPlanPage, index: number) => {
        const segment = getSegment(props, page);

        return (
          <Sequence
            key={page.pageId}
            from={msToFrames(page.startMs, fps)}
            durationInFrames={msToFrames(page.durationMs, fps)}
            premountFor={fps}
          >
            <SceneRenderer page={page} index={index} segment={segment} timeline={props} />
          </Sequence>
        );
      })}
      <AudioLayer props={props} />
    </AbsoluteFill>
  );
};