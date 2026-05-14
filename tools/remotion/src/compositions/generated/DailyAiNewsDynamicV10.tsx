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

type Mode =
  | 'memo'
  | 'quote'
  | 'question'
  | 'evidence'
  | 'friction'
  | 'pattern'
  | 'contradiction'
  | 'safety'
  | 'structure'
  | 'final';

type Palette = {
  bg: string;
  ink: string;
  dim: string;
  line: string;
  panel: string;
  hot: string;
  cool: string;
};

const baseText: React.CSSProperties = {
  fontFamily,
  letterSpacing: 0,
  color: '#fff',
};

const clamp = (value: number, min = 0, max = 1) =>
  Math.max(min, Math.min(max, value));

const msToFrames = (ms: number, fps: number) =>
  Math.max(1, Math.round((Math.max(0, ms) / 1000) * fps));

const dbToLinear = (db: number) => Math.pow(10, db / 20);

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

const asStrings = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    : typeof value === 'string' && value.trim()
      ? [value]
      : [];

const normalized = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

const linesOf = (text: string) =>
  text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

const ellipsis = (text: string, max = 150) => {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length <= max ? clean : `${clean.slice(0, max - 1).trim()}...`;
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

const slow = (
  frame: number,
  input: [number, number],
  output: [number, number] = [0, 1],
) =>
  interpolate(frame, input, output, {
    easing: Easing.bezier(0.45, 0, 0.55, 1),
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

const pop = (
  frame: number,
  input: [number, number],
  output: [number, number] = [0, 1],
) =>
  interpolate(frame, input, output, {
    easing: Easing.bezier(0.34, 1.56, 0.64, 1),
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

const palette = (mode: Mode): Palette => {
  if (mode === 'memo') {
    return {
      bg: '#07070a',
      ink: '#fff7ed',
      dim: '#fed7aa',
      line: 'rgba(255,247,237,0.2)',
      panel: 'rgba(255,247,237,0.08)',
      hot: '#ff3b21',
      cool: '#22d3ee',
    };
  }
  if (mode === 'quote') {
    return {
      bg: '#080c13',
      ink: '#eff6ff',
      dim: '#bfdbfe',
      line: 'rgba(191,219,254,0.2)',
      panel: 'rgba(239,246,255,0.075)',
      hot: '#f43f5e',
      cool: '#60a5fa',
    };
  }
  if (mode === 'question' || mode === 'contradiction') {
    return {
      bg: '#12070b',
      ink: '#fff1f2',
      dim: '#fecdd3',
      line: 'rgba(254,205,211,0.22)',
      panel: 'rgba(255,241,242,0.075)',
      hot: '#fb7185',
      cool: '#38bdf8',
    };
  }
  if (mode === 'safety') {
    return {
      bg: '#06120d',
      ink: '#ecfdf5',
      dim: '#bbf7d0',
      line: 'rgba(187,247,208,0.2)',
      panel: 'rgba(236,253,245,0.075)',
      hot: '#f59e0b',
      cool: '#22c55e',
    };
  }
  if (mode === 'final') {
    return {
      bg: '#0d0b08',
      ink: '#fff7ed',
      dim: '#fdba74',
      line: 'rgba(253,186,116,0.22)',
      panel: 'rgba(255,247,237,0.075)',
      hot: '#f97316',
      cool: '#facc15',
    };
  }
  return {
    bg: '#070812',
    ink: '#f8fafc',
    dim: '#cbd5e1',
    line: 'rgba(203,213,225,0.2)',
    panel: 'rgba(248,250,252,0.075)',
    hot: '#ef4444',
    cool: '#22d3ee',
  };
};

const segmentDurationMs = (segment: AudioSegment) =>
  segment.voice?.durationMs ??
  segment.durationMs ??
  Math.max(
    1,
    (segment.endMs ?? segment.startMs + 6000) - segment.startMs - (segment.pauseAfterMs ?? 0),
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
      headline: visual.headlineText ?? segment.screenText ?? '',
      subheadline: visual.bodyText ?? segment.spokenText ?? '',
      supportingPoints: asStrings(visual.supportingPoints),
      keyStat: visual.keyStat ?? '',
      quoteText: visual.quoteText ?? '',
      visualEmphasis: asStrings(visual.visualRole),
      captionMode: segment.captionMode ?? 'phrase_v1',
    },
    captionGroups: [],
    audioCues: [],
    mediaStrategy: visual.component,
    mediaAsset: {mode: visual.component, resolved: 'fallback'},
    factSourceRefs: [],
    theme: {backgroundStyle: visual.backgroundStyle},
  };
};

const getPages = (props: TimelineProps): RenderPlanPage[] => {
  if (props.renderPlan?.pages?.length) {
    return [...props.renderPlan.pages].sort(
      (a: RenderPlanPage, b: RenderPlanPage) => a.startMs - b.startMs,
    );
  }

  const segments = props.scenes?.length ? props.scenes : props.audio.segments;
  return segments
    .map((segment: AudioSegment, index: number) => fallbackPage(segment, index))
    .sort((a: RenderPlanPage, b: RenderPlanPage) => a.startMs - b.startMs);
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
    const direct = Array.isArray(segment.audio?.highlightSfx) ? segment.audio.highlightSfx : [];
    const sfx = Array.isArray(segment.sfx) ? segment.sfx : [];

    return [...direct, ...sfx]
      .map((item: unknown) => cueFromUnknown(item))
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

const captionLines = (
  segment: AudioSegment | undefined,
  page: RenderPlanPage,
  localMs: number,
) => {
  const captions = segment?.captions;

  if (Array.isArray(captions) && captions.length > 0) {
    const active =
      captions.find(
        (caption: CaptionPhrase) => localMs >= caption.startMs && localMs < caption.endMs,
      ) ?? captions[captions.length - 1];

    if (active?.lines?.length) return active.lines;
    if (active?.text) return active.text.split('\n');
  }

  const activeGroup = (page.captionGroups ?? []).find(
    (group) =>
      localMs + page.startMs >= group.startMs &&
      localMs + page.startMs < group.startMs + group.durationMs,
  );

  if (activeGroup && page.normalizedText.supportingPoints.length) {
    return [
      page.normalizedText.supportingPoints[
        activeGroup.phraseIndex % page.normalizedText.supportingPoints.length
      ],
    ];
  }

  return page.normalizedText.supportingPoints.length
    ? [page.normalizedText.supportingPoints[0]]
    : [page.normalizedText.headline.replace(/\n/g, ' ')];
};

const chooseMode = (page: RenderPlanPage, index: number): Mode => {
  const text = normalized(
    [
      page.pageType,
      page.normalizedText.headline,
      page.normalizedText.subheadline,
      page.normalizedText.supportingPoints.join(' '),
      page.normalizedText.visualEmphasis.join(' '),
    ].join(' '),
  );

  if (index === 0 || text.includes('52 trang')) return 'memo';
  if (text.includes('quote') || text.includes('tuyen bo')) return 'quote';
  if (text.includes('cau hoi')) return 'question';
  if (text.includes('toan canh') || text.includes('minh bach')) return 'evidence';
  if (text.includes('cong viec') || text.includes('kho khan')) return 'friction';
  if (text.includes('hanh vi') || text.includes('noi doi')) return 'pattern';
  if (text.includes('khong trung') || text.includes('jason kwon')) return 'contradiction';
  if (text.includes('hoi dong') || text.includes('an toan')) return 'safety';
  if (text.includes('cau truc') || text.includes('tieu chuan')) return 'structure';
  return 'final';
};

const Background: React.FC<{mode: Mode; frame: number; progress: number}> = ({
  mode,
  frame,
  progress,
}) => {
  const p = palette(mode);
  const grid = mode === 'quote' ? 44 : mode === 'safety' ? 62 : 54;
  const drift = frame * (mode === 'memo' ? 2.4 : 0.7);

  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(circle at ${18 + progress * 55}% 10%, ${
          p.panel
        } 0, transparent 36%), linear-gradient(155deg, ${p.bg}, #020304 84%)`,
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          position: 'absolute',
          inset: 0,
          opacity: 0.3,
          backgroundImage: `linear-gradient(${p.line} 1px, transparent 1px), linear-gradient(90deg, ${p.line} 1px, transparent 1px)`,
          backgroundSize: `${grid}px ${grid}px`,
          transform: `translateY(${-(drift % grid)}px)`,
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: -190,
          top: mode === 'question' ? 20 : 90,
          width: 520,
          height: 1180,
          background: `linear-gradient(90deg, transparent, ${p.hot}, transparent)`,
          opacity: mode === 'memo' ? 0.16 : 0.09,
          transform: `rotate(${mode === 'question' ? -28 : -16}deg) translateX(${
            progress * 190
          }px)`,
        }}
      />
      <div
        style={{
          position: 'absolute',
          right: -230,
          bottom: -190,
          width: 650,
          height: 650,
          borderRadius: 999,
          border: `1px solid ${p.line}`,
          opacity: 0.42,
          transform: `scale(${0.78 + progress * 0.35})`,
        }}
      />
    </AbsoluteFill>
  );
};

const MetaStrip: React.FC<{
  page: RenderPlanPage;
  mode: Mode;
  index: number;
  frame: number;
}> = ({page, mode, index, frame}) => {
  const p = palette(mode);
  const on = ease(frame, [6, 28]);

  return (
    <div
      style={{
        ...baseText,
        position: 'absolute',
        top: 34,
        left: 38,
        right: 38,
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        opacity: on * 0.88,
        fontSize: 19,
        fontWeight: 900,
        textTransform: 'uppercase',
      }}
    >
      <span style={{color: p.dim}}>AI NEWS / COURT FILE</span>
      <span
        style={{
          color: p.ink,
          border: `1px solid ${p.line}`,
          padding: '8px 12px',
        }}
      >
        {String(index + 1).padStart(2, '0')} / {page.pageType}
      </span>
    </div>
  );
};

const Headline: React.FC<{
  text: string;
  mode: Mode;
  frame: number;
  top?: number;
  left?: number;
  size?: number;
  align?: 'left' | 'center';
}> = ({text, mode, frame, top = 116, left = 48, size = 84, align = 'left'}) => {
  const p = palette(mode);
  const on = pop(frame, [4, 30]);
  const headlineLines = linesOf(text);

  return (
    <div
      style={{
        ...baseText,
        position: 'absolute',
        top,
        left,
        right: left,
        textAlign: align,
        opacity: on,
        transform: `translateY(${(1 - on) * 32}px) scale(${0.96 + on * 0.04})`,
      }}
    >
      {headlineLines.map((line: string, i: number) => (
        <div
          key={`${line}-${i}`}
          style={{
            fontSize: i === 0 ? size : size * 0.92,
            lineHeight: 0.9,
            fontWeight: 900,
            color: i === headlineLines.length - 1 ? p.hot : p.ink,
            textTransform: 'uppercase',
          }}
        >
          {line}
        </div>
      ))}
    </div>
  );
};

const CaptionRail: React.FC<{lines: string[]; mode: Mode; frame: number}> = ({
  lines,
  mode,
  frame,
}) => {
  const p = palette(mode);
  const on = ease(frame, [12, 32]);
  const pulse = 0.72 + 0.28 * Math.sin(frame / 7);

  return (
    <div
      style={{
        ...baseText,
        position: 'absolute',
        left: 42,
        right: 42,
        bottom: 42,
        minHeight: 104,
        display: 'flex',
        alignItems: 'center',
        gap: 16,
        opacity: on,
      }}
    >
      <div style={{width: 8, height: 76, background: p.hot, opacity: pulse}} />
      <div
        style={{
          flex: 1,
          background: 'rgba(0,0,0,0.45)',
          border: `1px solid ${p.line}`,
          padding: '18px 22px',
          boxShadow: '0 18px 60px rgba(0,0,0,0.35)',
        }}
      >
        {lines.slice(0, 2).map((line: string, i: number) => (
          <div
            key={`${line}-${i}`}
            style={{
              fontSize: i === 0 ? 34 : 27,
              lineHeight: 1.12,
              fontWeight: i === 0 ? 900 : 700,
              color: i === 0 ? p.ink : p.dim,
            }}
          >
            {line}
          </div>
        ))}
      </div>
    </div>
  );
};

const BodyCopy: React.FC<{
  text: string;
  mode: Mode;
  frame: number;
  top: number;
  center?: boolean;
}> = ({text, mode, frame, top, center = false}) => {
  const p = palette(mode);

  return (
    <div
      style={{
        ...baseText,
        position: 'absolute',
        left: 58,
        right: 58,
        top,
        fontSize: 31,
        lineHeight: 1.16,
        fontWeight: 800,
        color: p.dim,
        opacity: ease(frame, [78, 110]),
        textAlign: center ? 'center' : 'left',
      }}
    >
      {ellipsis(text, 160)}
    </div>
  );
};

const PointStack: React.FC<{
  points: string[];
  mode: Mode;
  frame: number;
  top: number;
  columns?: boolean;
}> = ({points, mode, frame, top, columns = false}) => {
  const p = palette(mode);

  return (
    <div
      style={{
        position: 'absolute',
        left: 58,
        right: 58,
        top,
        display: 'grid',
        gridTemplateColumns: columns ? 'repeat(3, 1fr)' : '1fr',
        gap: 12,
      }}
    >
      {points.slice(0, 3).map((point: string, i: number) => (
        <div
          key={point}
          style={{
            ...baseText,
            minHeight: columns ? 88 : 64,
            padding: columns ? 14 : '15px 18px',
            background: i === 1 ? `${p.cool}22` : p.panel,
            border: `1px solid ${i === 1 ? p.cool : p.line}`,
            borderLeft: columns
              ? `1px solid ${i === 1 ? p.cool : p.line}`
              : `7px solid ${i === 0 ? p.hot : p.cool}`,
            fontSize: columns ? 20 : 28,
            lineHeight: 1.06,
            fontWeight: 900,
            color: i === 0 ? p.hot : p.ink,
            opacity: ease(frame, [70 + i * 10, 92 + i * 10]),
          }}
        >
          {point}
        </div>
      ))}
    </div>
  );
};

const MemoScene: React.FC<{page: RenderPlanPage; frame: number; duration: number}> = ({
  page,
  frame,
  duration,
}) => {
  const p = palette('memo');
  const pageIn = pop(frame, [0, 24]);
  const reveal = ease(frame, [22, 58]);
  const exit = ease(frame, [duration - 22, duration], [1, 0]);
  const stat = page.normalizedText.keyStat || '52 trang';
  const number = stat.split(' ')[0] ?? '52';
  const unit = stat.replace(number, '').trim() || 'trang';

  return (
    <AbsoluteFill style={{opacity: exit}}>
      <div
        style={{
          position: 'absolute',
          left: 76,
          top: 124,
          width: 520,
          height: 720,
          background: '#f8fafc',
          transform: `rotate(${-8 + reveal * 3}deg) translateY(${(1 - pageIn) * -90}px)`,
          boxShadow: '0 34px 90px rgba(0,0,0,0.55)',
        }}
      >
        {Array.from({length: 18}).map((_: unknown, i: number) => (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: 40,
              right: 40,
              top: 70 + i * 31,
              height: i % 5 === 0 ? 18 : 8,
              background: i % 5 === 0 ? '#111827' : '#cbd5e1',
              opacity: i % 5 === 0 ? 0.92 : 0.65,
            }}
          />
        ))}
      </div>
      <div
        style={{
          ...baseText,
          position: 'absolute',
          right: 34,
          top: 126,
          width: 366,
          borderLeft: `2px solid ${p.hot}`,
          paddingLeft: 24,
          opacity: reveal,
          transform: `translateX(${(1 - reveal) * 120}px)`,
        }}
      >
        <div style={{fontSize: 30, color: p.dim, fontWeight: 900}}>MEMO</div>
        <div style={{fontSize: 130, lineHeight: 0.85, fontWeight: 900, color: p.hot}}>
          {number}
        </div>
        <div style={{fontSize: 42, fontWeight: 900, color: p.ink}}>{unit}</div>
      </div>
      <Headline text={page.normalizedText.headline} mode="memo" frame={frame} top={760} size={72} />
      <PointStack points={page.normalizedText.supportingPoints} mode="memo" frame={frame} top={922} />
    </AbsoluteFill>
  );
};

const QuoteScene: React.FC<{page: RenderPlanPage; frame: number; duration: number}> = ({
  page,
  frame,
  duration,
}) => {
  const p = palette('quote');
  const quote = page.normalizedText.quoteText || page.normalizedText.subheadline;
  const typed = Math.floor(
    interpolate(frame, [28, Math.max(80, duration - 36)], [0, quote.length], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    }),
  );
  const card = ease(frame, [8, 34]);

  return (
    <AbsoluteFill>
      <div
        style={{
          ...baseText,
          position: 'absolute',
          left: 54,
          right: 54,
          top: 128,
          color: p.dim,
          fontSize: 25,
          fontWeight: 900,
        }}
      >
        CLAIM ENTERED INTO RECORD
      </div>
      <div
        style={{
          ...baseText,
          position: 'absolute',
          left: 46,
          right: 46,
          top: 214,
          minHeight: 456,
          padding: '36px 34px',
          border: `1px solid ${p.line}`,
          background: p.panel,
          opacity: card,
          transform: `translateY(${(1 - card) * 54}px)`,
          boxShadow: '0 26px 86px rgba(0,0,0,0.42)',
        }}
      >
        <div style={{fontSize: 88, lineHeight: 0.75, color: p.hot, fontWeight: 900}}>"</div>
        <div style={{fontSize: 40, lineHeight: 1.06, fontWeight: 900, color: p.ink}}>
          {quote.slice(0, typed)}
          <span style={{color: p.hot}}>{typed < quote.length ? '_' : ''}</span>
        </div>
      </div>
      <Headline text={page.normalizedText.headline} mode="quote" frame={frame} top={732} size={68} />
    </AbsoluteFill>
  );
};

const QuestionScene: React.FC<{page: RenderPlanPage; frame: number}> = ({page, frame}) => {
  const p = palette('question');
  const pressure = slow(frame, [18, 112]);

  return (
    <AbsoluteFill>
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          bottom: 0,
          width: `${50 - pressure * 10}%`,
          background: `${p.cool}16`,
          borderRight: `2px solid ${p.cool}`,
        }}
      />
      <div
        style={{
          position: 'absolute',
          right: 0,
          top: 0,
          bottom: 0,
          width: `${50 + pressure * 10}%`,
          background: `${p.hot}16`,
          borderLeft: `2px solid ${p.hot}`,
        }}
      />
      <Headline text={page.normalizedText.headline} mode="question" frame={frame} top={132} size={84} align="center" />
      <div
        style={{
          ...baseText,
          position: 'absolute',
          left: 120,
          right: 120,
          top: 388,
          height: 260,
          display: 'grid',
          placeItems: 'center',
          border: `3px solid ${p.hot}`,
          background: 'rgba(0,0,0,0.56)',
          color: p.hot,
          fontSize: 170,
          lineHeight: 1,
          fontWeight: 900,
          opacity: pop(frame, [38, 70]),
          transform: `rotate(${Math.sin(frame / 5) * 1.8}deg)`,
        }}
      >
        ?
      </div>
      <BodyCopy text={page.normalizedText.subheadline} mode="question" frame={frame} top={724} center />
    </AbsoluteFill>
  );
};

const EvidenceScene: React.FC<{page: RenderPlanPage; frame: number}> = ({page, frame}) => {
  const p = palette('evidence');
  const nodes = page.normalizedText.supportingPoints.length
    ? page.normalizedText.supportingPoints
    : ['Van de lon hon', 'Thieu minh bach', 'Cau truc'];

  return (
    <AbsoluteFill>
      <Headline text={page.normalizedText.headline} mode="evidence" frame={frame} top={96} size={80} />
      <svg width="100%" height="100%" style={{position: 'absolute', inset: 0, opacity: ease(frame, [40, 86])}}>
        <path d="M180 410 C330 330 500 520 700 430 S880 560 930 690" fill="none" stroke={p.cool} strokeWidth={3} />
        <path d="M180 620 C380 710 560 560 840 740" fill="none" stroke={p.hot} strokeWidth={3} />
      </svg>
      {nodes.slice(0, 3).map((node: string, i: number) => {
        const on = pop(frame, [26 + i * 18, 54 + i * 18]);
        const positions = [
          {left: 72, top: 384},
          {left: 394, top: 514},
          {left: 642, top: 688},
        ];
        const pos = positions[i] ?? positions[0];

        return (
          <div
            key={node}
            style={{
              ...baseText,
              position: 'absolute',
              left: pos.left,
              top: pos.top,
              width: 316,
              minHeight: 142,
              padding: 22,
              background: p.panel,
              border: `1px solid ${i === 1 ? p.hot : p.line}`,
              opacity: on,
              transform: `scale(${0.9 + on * 0.1})`,
            }}
          >
            <div style={{fontSize: 18, color: i === 1 ? p.hot : p.cool, fontWeight: 900}}>
              EVIDENCE {i + 1}
            </div>
            <div style={{fontSize: 32, lineHeight: 1.04, fontWeight: 900}}>{node}</div>
          </div>
        );
      })}
      <BodyCopy text={page.normalizedText.subheadline} mode="evidence" frame={frame} top={838} />
    </AbsoluteFill>
  );
};

const FrictionScene: React.FC<{page: RenderPlanPage; frame: number}> = ({page, frame}) => {
  const p = palette('friction');
  const stress = slow(frame, [20, 122]);

  return (
    <AbsoluteFill>
      <Headline text={page.normalizedText.headline} mode="friction" frame={frame} top={92} size={82} />
      <div
        style={{
          position: 'absolute',
          left: 46,
          right: 46,
          top: 350,
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 14,
        }}
      >
        {Array.from({length: 12}).map((_: unknown, i: number) => {
          const on = ease(frame, [18 + i * 5, 38 + i * 5]);

          return (
            <div
              key={i}
              style={{
                height: 74 + (i % 3) * 22,
                border: `1px solid ${i % 4 === 0 ? p.hot : p.line}`,
                background: i % 4 === 0 ? `${p.hot}22` : p.panel,
                opacity: on,
                transform: `translateY(${(1 - on) * 32}px) skewY(${
                  stress * (i % 2 === 0 ? 1 : -1) * 2
                }deg)`,
              }}
            />
          );
        })}
      </div>
      <PointStack points={page.normalizedText.supportingPoints} mode="friction" frame={frame} top={774} />
    </AbsoluteFill>
  );
};

const PatternScene: React.FC<{page: RenderPlanPage; frame: number}> = ({page, frame}) => {
  const p = palette('pattern');

  return (
    <AbsoluteFill>
      <div style={{...baseText, position: 'absolute', left: 42, right: 42, top: 104}}>
        <div style={{fontSize: 24, fontWeight: 900, color: p.hot}}>PATTERN REVEAL</div>
      </div>
      <Headline text={page.normalizedText.headline} mode="pattern" frame={frame} top={154} size={78} />
      <div style={{position: 'absolute', left: 70, top: 368, bottom: 190, width: 5, background: p.line}} />
      {page.normalizedText.supportingPoints.slice(0, 3).map((point: string, i: number) => {
        const on = pop(frame, [34 + i * 26, 60 + i * 26]);

        return (
          <div
            key={point}
            style={{
              ...baseText,
              position: 'absolute',
              left: 102 + i * 22,
              right: 54,
              top: 342 + i * 150,
              padding: '22px 24px',
              background: p.panel,
              border: `1px solid ${i === 2 ? p.hot : p.line}`,
              opacity: on,
              transform: `translateX(${(1 - on) * 90}px)`,
            }}
          >
            <div style={{fontSize: 18, fontWeight: 900, color: p.cool}}>
              SIGNAL {String(i + 1).padStart(2, '0')}
            </div>
            <div style={{fontSize: 35, lineHeight: 1.02, fontWeight: 900}}>{point}</div>
          </div>
        );
      })}
      <BodyCopy text={page.normalizedText.subheadline} mode="pattern" frame={frame} top={828} />
    </AbsoluteFill>
  );
};

const ContradictionScene: React.FC<{page: RenderPlanPage; frame: number}> = ({page, frame}) => {
  const p = palette('contradiction');
  const lock = pop(frame, [52, 80]);

  return (
    <AbsoluteFill>
      <Headline text={page.normalizedText.headline} mode="contradiction" frame={frame} top={92} size={76} />
      <div
        style={{
          position: 'absolute',
          left: 54,
          right: 54,
          top: 350,
          height: 286,
          display: 'grid',
          gridTemplateRows: '1fr 1fr',
          gap: 26,
        }}
      >
        {['ALT-MAN VERSION', 'KWON VERSION'].map((label: string, i: number) => {
          const on = ease(frame, [18 + i * 16, 46 + i * 16]);

          return (
            <div
              key={label}
              style={{
                ...baseText,
                border: `1px solid ${i === 1 ? p.hot : p.cool}`,
                background: i === 1 ? `${p.hot}18` : `${p.cool}18`,
                padding: 24,
                fontSize: 34,
                fontWeight: 900,
                opacity: on,
                transform: `translateX(${(1 - on) * (i === 0 ? -120 : 120)}px)`,
              }}
            >
              {label}
            </div>
          );
        })}
      </div>
      <div
        style={{
          ...baseText,
          position: 'absolute',
          left: 118,
          right: 118,
          top: 510,
          height: 156,
          display: 'grid',
          placeItems: 'center',
          fontSize: 82,
          fontWeight: 900,
          color: p.hot,
          border: `3px solid ${p.hot}`,
          background: 'rgba(0,0,0,0.72)',
          opacity: lock,
          transform: `scale(${1.28 - lock * 0.28}) rotate(${(1 - lock) * -8}deg)`,
        }}
      >
        NO MATCH
      </div>
      <BodyCopy text={page.normalizedText.subheadline} mode="contradiction" frame={frame} top={738} />
    </AbsoluteFill>
  );
};

const SafetyScene: React.FC<{page: RenderPlanPage; frame: number}> = ({page, frame}) => {
  const p = palette('safety');
  const gate = ease(frame, [38, 82]);

  return (
    <AbsoluteFill>
      <Headline text={page.normalizedText.headline} mode="safety" frame={frame} top={106} size={84} />
      <div
        style={{
          position: 'absolute',
          left: 80,
          right: 80,
          top: 360,
          height: 338,
          border: `2px solid ${p.line}`,
          background: p.panel,
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            bottom: 0,
            width: `${gate * 50}%`,
            borderRight: `3px solid ${p.cool}`,
            background: `${p.cool}18`,
          }}
        />
        <div
          style={{
            position: 'absolute',
            right: 0,
            top: 0,
            bottom: 0,
            width: `${gate * 50}%`,
            borderLeft: `3px solid ${p.cool}`,
            background: `${p.cool}18`,
          }}
        />
        <div
          style={{
            ...baseText,
            position: 'absolute',
            inset: 0,
            display: 'grid',
            placeItems: 'center',
            fontSize: 56,
            fontWeight: 900,
            color: p.cool,
            opacity: ease(frame, [66, 92]),
          }}
        >
          SAFETY REVIEW
        </div>
      </div>
      <BodyCopy text={page.normalizedText.subheadline} mode="safety" frame={frame} top={744} />
      <PointStack points={page.normalizedText.supportingPoints} mode="safety" frame={frame} top={880} columns />
    </AbsoluteFill>
  );
};

const StructureScene: React.FC<{page: RenderPlanPage; frame: number}> = ({page, frame}) => {
  const p = palette('structure');
  const crack = ease(frame, [54, 116]);

  return (
    <AbsoluteFill>
      <Headline text={page.normalizedText.headline} mode="structure" frame={frame} top={92} size={86} />
      <div
        style={{
          position: 'absolute',
          left: 62,
          right: 62,
          top: 376,
          height: 360,
          display: 'grid',
          gridTemplateColumns: 'repeat(5, 1fr)',
          gap: 12,
          alignItems: 'end',
        }}
      >
        {[260, 318, 236, 342, 282].map((height: number, i: number) => {
          const on = ease(frame, [22 + i * 9, 48 + i * 9]);

          return (
            <div
              key={i}
              style={{
                height,
                background: i === 3 ? `${p.hot}40` : p.panel,
                border: `1px solid ${i === 3 ? p.hot : p.line}`,
                opacity: on,
                transform: `translateY(${(1 - on) * 80}px) rotate(${crack * (i - 2) * 1.4}deg)`,
              }}
            />
          );
        })}
      </div>
      <svg width="100%" height="100%" style={{position: 'absolute', inset: 0, opacity: crack}}>
        <path d="M520 360 L484 470 L548 550 L500 658 L566 760" stroke={p.hot} strokeWidth={7} fill="none" />
      </svg>
      <BodyCopy text={page.normalizedText.subheadline} mode="structure" frame={frame} top={780} />
    </AbsoluteFill>
  );
};

const FinalScene: React.FC<{page: RenderPlanPage; frame: number}> = ({page, frame}) => {
  const p = palette('final');
  const reveal = slow(frame, [20, 86]);
  const stat = page.normalizedText.keyStat || '52 trang';

  return (
    <AbsoluteFill>
      {Array.from({length: 8}).map((_: unknown, i: number) => (
        <div
          key={i}
          style={{
            position: 'absolute',
            left: 110 + i * 18,
            top: 140 + i * 46,
            width: 430,
            height: 560,
            border: `1px solid ${p.line}`,
            background: i === 7 ? '#f8fafc' : p.panel,
            opacity: i === 7 ? 0.86 : 0.16 + i * 0.03,
            transform: `rotate(${-9 + i * 2 + reveal * 2}deg) translateY(${(1 - reveal) * 90}px)`,
          }}
        />
      ))}
      <div
        style={{
          ...baseText,
          position: 'absolute',
          left: 54,
          right: 54,
          top: 210,
          textAlign: 'center',
          opacity: ease(frame, [36, 68]),
        }}
      >
        <div style={{fontSize: 28, fontWeight: 900, color: p.dim}}>OPEN FILE REMAINS</div>
        <div style={{fontSize: 108, lineHeight: 0.9, fontWeight: 900, color: p.hot, marginTop: 20}}>
          {stat}
        </div>
      </div>
      <Headline text={page.normalizedText.headline} mode="final" frame={frame} top={650} size={76} align="center" />
      <BodyCopy text={page.normalizedText.subheadline} mode="final" frame={frame} top={820} center />
    </AbsoluteFill>
  );
};

const SceneBody: React.FC<{
  page: RenderPlanPage;
  mode: Mode;
  frame: number;
  duration: number;
}> = ({page, mode, frame, duration}) => {
  if (mode === 'memo') return <MemoScene page={page} frame={frame} duration={duration} />;
  if (mode === 'quote') return <QuoteScene page={page} frame={frame} duration={duration} />;
  if (mode === 'question') return <QuestionScene page={page} frame={frame} />;
  if (mode === 'evidence') return <EvidenceScene page={page} frame={frame} />;
  if (mode === 'friction') return <FrictionScene page={page} frame={frame} />;
  if (mode === 'pattern') return <PatternScene page={page} frame={frame} />;
  if (mode === 'contradiction') return <ContradictionScene page={page} frame={frame} />;
  if (mode === 'safety') return <SafetyScene page={page} frame={frame} />;
  if (mode === 'structure') return <StructureScene page={page} frame={frame} />;
  return <FinalScene page={page} frame={frame} />;
};

const TransitionSkin: React.FC<{
  page: RenderPlanPage;
  mode: Mode;
  frame: number;
  duration: number;
}> = ({page, mode, frame, duration}) => {
  const p = palette(mode);
  const transitionMs = page.transition?.durationMs ?? 420;
  const prepFrames = Math.max(10, Math.round((transitionMs / 1000) * 30));
  const exit = ease(frame, [duration - prepFrames, duration], [0, 1]);
  const hint = page.transitionHint ?? page.transition?.hint ?? '';

  if (exit <= 0) return null;

  if (hint.includes('wipe')) {
    return (
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: p.hot,
          opacity: 0.86,
          transform: `translateX(${(1 - exit) * -100}%)`,
        }}
      />
    );
  }

  if (hint.includes('cut') || hint.includes('signal')) {
    return (
      <AbsoluteFill
        style={{
          background: `repeating-linear-gradient(0deg, ${p.hot} 0 6px, transparent 6px 18px)`,
          opacity: exit * 0.58,
          mixBlendMode: 'screen',
        }}
      />
    );
  }

  return <AbsoluteFill style={{background: p.bg, opacity: exit}} />;
};

const Scene: React.FC<{
  page: RenderPlanPage;
  segment?: AudioSegment;
  index: number;
}> = ({page, segment, index}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const mode = chooseMode(page, index);
  const duration = msToFrames(page.durationMs, fps);
  const progress = clamp(frame / Math.max(1, duration - 1));
  const localMs = (frame / fps) * 1000;
  const captions = captionLines(segment, page, localMs);
  const voiceSrc = srcFor(segment?.voice?.file ?? segment?.webSrc ?? segment?.ttsPath);
  const p = palette(mode);

  return (
    <AbsoluteFill style={{backgroundColor: p.bg, overflow: 'hidden'}}>
      <Background mode={mode} frame={frame} progress={progress} />
      <MetaStrip page={page} mode={mode} index={index} frame={frame} />
      <SceneBody page={page} mode={mode} frame={frame} duration={duration} />
      <CaptionRail lines={captions} mode={mode} frame={frame} />
      <TransitionSkin page={page} mode={mode} frame={frame} duration={duration} />
      {voiceSrc ? <Audio src={voiceSrc} volume={1} /> : null}
    </AbsoluteFill>
  );
};

const AudioLayer: React.FC<{props: TimelineProps}> = ({props}) => {
  const {fps, durationInFrames} = useVideoConfig();
  const bgm =
    srcFor(props.audio?.backgroundMusic?.webSrc) ??
    srcFor(props.audio?.backgroundMusic?.file);
  const musicDb =
    props.audio?.backgroundMusic?.volumeWhenVoiceDb ??
    props.audio?.backgroundMusic?.volumeWhenNoVoiceDb ??
    -24;
  const cues = getAudioCues(props);

  return (
    <>
      {bgm ? (
        <Audio
          src={bgm}
          loop
          volume={(frame: number) => {
            const fadeIn = interpolate(frame, [0, fps * 1.2], [0, 1], {
              extrapolateLeft: 'clamp',
              extrapolateRight: 'clamp',
            });
            const fadeOut = interpolate(
              frame,
              [Math.max(0, durationInFrames - fps * 1.4), durationInFrames],
              [1, 0],
              {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
            );

            return dbToLinear(musicDb) * fadeIn * fadeOut;
          }}
        />
      ) : null}
      {cues.map((cue: AudioCue) => {
        const src = srcFor(cue.file);
        if (!src) return null;

        return (
          <Sequence
            key={`${cue.cueId}-${cue.atMs}-${cue.file}`}
            from={msToFrames(cue.atMs, fps)}
            durationInFrames={Math.max(1, fps * 4)}
            premountFor={fps}
          >
            <Audio src={src} volume={dbToLinear(cue.volumeDb)} />
          </Sequence>
        );
      })}
    </>
  );
};

export const DailyAiNewsDynamicV10: React.FC<TimelineProps> = (props) => {
  const {fps} = useVideoConfig();
  const pages = getPages(props);

  return (
    <AbsoluteFill style={{backgroundColor: '#020304'}}>
      <AudioLayer props={props} />
      {pages.map((page: RenderPlanPage, index: number) => {
        const segment = getSegment(props, page);

        return (
          <Sequence
            key={page.pageId}
            from={msToFrames(page.startMs, fps)}
            durationInFrames={msToFrames(page.durationMs, fps)}
            premountFor={fps}
          >
            <Scene page={page} segment={segment} index={index} />
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};