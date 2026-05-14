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
  weights: ['400', '700', '800', '900'],
  subsets: ['latin', 'vietnamese'],
});

const dbToLinear = (db: number) => Math.pow(10, db / 20);
const clamp = (value: number, min = 0, max = 1) => Math.max(min, Math.min(max, value));
const msToFrames = (ms: number, fps: number) => Math.max(1, Math.round((Math.max(0, ms) / 1000) * fps));

const ease = (frame: number, input: [number, number], output: [number, number] = [0, 1]) =>
  interpolate(frame, input, output, {
    easing: Easing.bezier(0.16, 1, 0.3, 1),
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

const soft = (frame: number, input: [number, number], output: [number, number] = [0, 1]) =>
  interpolate(frame, input, output, {
    easing: Easing.bezier(0.45, 0, 0.55, 1),
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

const punch = (frame: number, input: [number, number], output: [number, number] = [0, 1]) =>
  interpolate(frame, input, output, {
    easing: Easing.bezier(0.34, 1.56, 0.64, 1),
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const readString = (value: unknown, fallback = '') =>
  typeof value === 'string' && value.trim().length > 0 ? value : fallback;

const readNumber = (value: unknown, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

const safeStrings = (value: unknown) =>
  Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    : typeof value === 'string' && value.trim().length > 0
      ? [value]
      : [];

const srcFor = (src?: string | null) => {
  if (!src) return null;
  if (/^https?:\/\//i.test(src)) return src;
  return staticFile(src.replace(/\\/g, '/').replace(/^\/+/, ''));
};

const segmentDurationMs = (segment?: AudioSegment) =>
  segment
    ? segment.voice?.durationMs ??
      segment.durationMs ??
      Math.max(1, (segment.endMs ?? segment.startMs + 6000) - segment.startMs - (segment.pauseAfterMs ?? 0))
    : 6000;

const words = (text: string) => text.split(/\s+/).map((word) => word.trim()).filter(Boolean);

const normalized = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

const truncate = (text: string, max = 148) => {
  if (text.length <= max) return text;
  return `${text.slice(0, max).trim()}...`;
};

const fallbackPage = (segment: AudioSegment, index: number): RenderPlanPage => {
  const visual = segment.visual ?? segment.pageVisuals?.[0]?.visual ?? {};
  const durationMs = segmentDurationMs(segment);
  const pageType =
    segment.pageVisuals?.[0]?.pageType ??
    (segment.sceneType === 'hook'
      ? 'hook_blast'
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
      activation: {startOffsetMs: 0, endOffsetMs: 420},
      primaryReveal: {startOffsetMs: 420, endOffsetMs: 1300},
      supportBeat: {startOffsetMs: 1300, endOffsetMs: 2200},
      meaningBeat: {startOffsetMs: 2200, endOffsetMs: Math.max(2300, durationMs - 700)},
      exitPrep: {startOffsetMs: Math.max(2300, durationMs - 700), endOffsetMs: durationMs},
    },
    normalizedText: {
      headline: visual.headlineText ?? segment.screenText ?? segment.headlineText ?? '',
      subheadline: visual.bodyText ?? segment.bodyText ?? segment.spokenText ?? '',
      supportingPoints: visual.supportingPoints ?? [],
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

const pagesFor = (props: TimelineProps) => {
  if (props.renderPlan?.pages?.length) {
    return [...props.renderPlan.pages].sort((a, b) => a.startMs - b.startMs);
  }
  const segments = props.scenes?.length ? props.scenes : props.audio?.segments ?? [];
  return segments.map(fallbackPage).sort((a, b) => a.startMs - b.startMs);
};

const segmentFor = (props: TimelineProps, page: RenderPlanPage) =>
  [...(props.scenes ?? []), ...(props.audio?.segments ?? [])].find((segment) => segment.sceneId === page.sourceSceneId);

const cueFromUnknown = (item: unknown): AudioCue | null => {
  if (!isRecord(item)) return null;
  const file = readString(item.file) || readString(item.webSrc) || readString(item.path) || readString(item.src);
  if (!file) return null;

  return {
    cueId: readString(item.cueId) || readString(item.id) || file,
    type: readString(item.type, 'semantic_sfx'),
    assetId: readString(item.assetId) || readString(item.id),
    file,
    webSrc: readString(item.webSrc) || undefined,
    atMs: readNumber(item.atMs, 0),
    volumeDb: readNumber(item.volumeDb, -14),
    reason: readString(item.reason, 'scene emphasis'),
  };
};

const audioCuesFor = (props: TimelineProps) => {
  const pageCues = pagesFor(props).flatMap((page) => page.audioCues ?? []);
  const segmentCues = (props.audio?.segments ?? []).flatMap((segment) => {
    const highlights = Array.isArray(segment.audio?.highlightSfx) ? segment.audio.highlightSfx : [];
    const direct = Array.isArray(segment.sfx) ? segment.sfx : [];
    return [...highlights, ...direct].map(cueFromUnknown).filter((cue): cue is AudioCue => Boolean(cue));
  });

  const seen = new Set<string>();
  return [...pageCues, ...segmentCues].filter((cue) => {
    const src = cue.webSrc ?? cue.file;
    const key = `${src}|${cue.atMs}|${cue.volumeDb}`;
    if (!src || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

const phraseFromText = (text: string, localMs: number, durationMs: number, countHint: number) => {
  const all = words(text);
  if (!all.length) return '';
  const count = Math.max(1, countHint || Math.ceil(durationMs / 1150));
  const index = clamp(Math.floor((localMs / Math.max(1, durationMs)) * count), 0, count - 1);
  const size = Math.max(4, Math.ceil(all.length / count));
  return all.slice(index * size, index * size + size + 2).join(' ');
};

const captionLines = (segment: AudioSegment | undefined, page: RenderPlanPage, localMs: number) => {
  const captions = segment?.captions;
  if (Array.isArray(captions) && captions.length > 0) {
    const active =
      captions.find((caption: CaptionPhrase) => localMs >= caption.startMs && localMs < caption.endMs) ??
      captions[captions.length - 1];
    if (active?.lines?.length) return active.lines;
    if (active?.text) return [active.text];
  }

  const captionMeta = isRecord(captions) ? captions : {};
  const phraseCount = readNumber(captionMeta.phraseCount, page.captionGroups?.length || 0);
  const spoken = segment?.spokenText ?? segment?.text ?? page.normalizedText.subheadline ?? page.normalizedText.headline;
  const phrase = phraseFromText(spoken, localMs, page.durationMs, phraseCount);
  return phrase ? [phrase] : [truncate(page.normalizedText.headline, 80)];
};

type Palette = {
  bg: string;
  ink: string;
  muted: string;
  panel: string;
  line: string;
  hot: string;
  cool: string;
  gold: string;
  paper: string;
};

const palettes: Palette[] = [
  {
    bg: '#05070c',
    ink: '#f8fafc',
    muted: '#b6f0ff',
    panel: 'rgba(13, 22, 34, 0.72)',
    line: 'rgba(182, 240, 255, 0.22)',
    hot: '#ff4d2d',
    cool: '#1be7ff',
    gold: '#ffe45e',
    paper: '#fff7ed',
  },
  {
    bg: '#07100d',
    ink: '#f7fee7',
    muted: '#bbf7d0',
    panel: 'rgba(8, 28, 19, 0.72)',
    line: 'rgba(187, 247, 208, 0.22)',
    hot: '#f97316',
    cool: '#34d399',
    gold: '#facc15',
    paper: '#f8fafc',
  },
  {
    bg: '#0c0710',
    ink: '#fff1f2',
    muted: '#fecdd3',
    panel: 'rgba(31, 12, 28, 0.72)',
    line: 'rgba(254, 205, 211, 0.22)',
    hot: '#fb7185',
    cool: '#38bdf8',
    gold: '#fde047',
    paper: '#fff7ed',
  },
  {
    bg: '#07111a',
    ink: '#eff6ff',
    muted: '#bfdbfe',
    panel: 'rgba(8, 18, 36, 0.74)',
    line: 'rgba(191, 219, 254, 0.22)',
    hot: '#a78bfa',
    cool: '#38bdf8',
    gold: '#f59e0b',
    paper: '#f8fafc',
  },
  {
    bg: '#100809',
    ink: '#fff7ed',
    muted: '#fed7aa',
    panel: 'rgba(37, 13, 13, 0.74)',
    line: 'rgba(254, 215, 170, 0.22)',
    hot: '#ef4444',
    cool: '#22d3ee',
    gold: '#facc15',
    paper: '#fffbeb',
  },
  {
    bg: '#061018',
    ink: '#ecfeff',
    muted: '#a5f3fc',
    panel: 'rgba(5, 21, 34, 0.72)',
    line: 'rgba(165, 243, 252, 0.22)',
    hot: '#f59e0b',
    cool: '#7dd3fc',
    gold: '#fef08a',
    paper: '#f8fafc',
  },
];

type SceneKind =
  | 'campus-takeover'
  | 'access-gateway'
  | 'selection-filter'
  | 'bottom-up-network'
  | 'diffusion-matrix'
  | 'vietnam-launchpad';

const kindFor = (page: RenderPlanPage, index: number): SceneKind => {
  const text = normalized(`${page.pageType} ${page.mediaStrategy ?? ''} ${page.normalizedText.headline} ${page.normalizedText.subheadline}`);
  if (index === 0 || text.includes('hook')) return 'campus-takeover';
  if (text.includes('canh cong') || text.includes('cong cu') || text.includes('su kien')) return 'access-gateway';
  if (text.includes('khong chi mo cua') || text.includes('sang loc') || text.includes('nghiem tuc')) return 'selection-filter';
  if (text.includes('duoi len') || text.includes('diem phat song')) return 'bottom-up-network';
  if (text.includes('hang tram') || text.includes('giang duong') || text.includes('phong lab')) return 'diffusion-matrix';
  return 'vietnam-launchpad';
};

const SceneBackdrop: React.FC<{palette: Palette; frame: number; kind: SceneKind; durationFrames: number}> = ({
  palette,
  frame,
  kind,
  durationFrames,
}) => {
  const drift = soft(frame, [0, durationFrames], [0, 1]);
  const scan = (frame % 120) / 120;
  const dense = kind === 'diffusion-matrix' || kind === 'bottom-up-network';

  return (
    <AbsoluteFill style={{backgroundColor: palette.bg, overflow: 'hidden'}}>
      <AbsoluteFill
        style={{
          background: `
            radial-gradient(circle at ${18 + drift * 50}% ${12 + drift * 20}%, ${palette.cool}33 0%, transparent 28%),
            radial-gradient(circle at ${86 - drift * 42}% ${76 - drift * 28}%, ${palette.hot}2e 0%, transparent 25%),
            linear-gradient(145deg, ${palette.bg} 0%, #0f172a 52%, ${palette.bg} 100%)
          `,
        }}
      />
      <AbsoluteFill
        style={{
          opacity: dense ? 0.26 : 0.16,
          backgroundImage: `linear-gradient(${palette.line} 1px, transparent 1px), linear-gradient(90deg, ${palette.line} 1px, transparent 1px)`,
          backgroundSize: dense ? '62px 62px' : '96px 96px',
          transform: `translateY(${-drift * 80}px)`,
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: `${scan * 100}%`,
          height: 2,
          opacity: kind === 'campus-takeover' ? 0.45 : 0.22,
          background: `linear-gradient(90deg, transparent, ${palette.cool}, ${palette.gold}, transparent)`,
        }}
      />
    </AbsoluteFill>
  );
};

const TopSignal: React.FC<{timeline: TimelineProps; palette: Palette; frame: number; label: string}> = ({
  timeline,
  palette,
  frame,
  label,
}) => {
  const article = isRecord(timeline.article) ? timeline.article : {};
  const source = readString(article.source, 'AI NEWS');
  const score = readNumber(article.score, 0);
  const enter = ease(frame, [0, 18]);

  return (
    <div
      style={{
        position: 'absolute',
        top: 38,
        left: 44,
        right: 44,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        opacity: 0.78 * enter,
        color: palette.muted,
        fontSize: 20,
        fontWeight: 900,
        textTransform: 'uppercase',
      }}
    >
      <span>{source} / campus signal</span>
      <span>{label}{score ? ` / ${score.toFixed(1)}` : ''}</span>
    </div>
  );
};

const CaptionDeck: React.FC<{lines: string[]; palette: Palette; frame: number; align?: 'left' | 'center'}> = ({
  lines,
  palette,
  frame,
  align = 'center',
}) => {
  const enter = punch(frame, [6, 22]);
  return (
    <div
      style={{
        position: 'absolute',
        left: 54,
        right: 54,
        bottom: 52,
        display: 'flex',
        justifyContent: align === 'left' ? 'flex-start' : 'center',
        opacity: enter,
        transform: `translateY(${(1 - enter) * 22}px)`,
      }}
    >
      <div
        style={{
          maxWidth: align === 'left' ? 760 : 900,
          padding: '18px 24px',
          background: 'rgba(0,0,0,0.54)',
          outline: `1px solid ${palette.line}`,
          boxShadow: '0 28px 88px rgba(0,0,0,0.38)',
        }}
      >
        {lines.map((line, index) => (
          <div
            key={`${line}-${index}`}
            style={{
              color: index === 0 ? palette.ink : palette.muted,
              fontSize: 39,
              lineHeight: 1.08,
              fontWeight: index === 0 ? 900 : 800,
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

type SceneProps = {
  page: RenderPlanPage;
  segment: AudioSegment | undefined;
  timeline: TimelineProps;
  index: number;
  palette: Palette;
  frame: number;
  durationFrames: number;
};

const CampusTakeover: React.FC<SceneProps> = ({page, segment, palette, frame, durationFrames}) => {
  const headline = page.normalizedText.headline || segment?.screenText || '';
  const body = segment?.spokenText ?? page.normalizedText.subheadline;
  const slam = punch(frame, [3, 24]);
  const map = ease(frame, [30, 84]);
  const exit = 1 - ease(frame, [durationFrames - 22, durationFrames]);

  return (
    <>
      <div
        style={{
          position: 'absolute',
          inset: '148px 58px 610px 58px',
          color: palette.ink,
          opacity: exit,
          transform: `scale(${0.94 + slam * 0.06}) translateY(${(1 - slam) * 50}px)`,
        }}
      >
        <div style={{fontSize: 26, color: palette.gold, fontWeight: 900, textTransform: 'uppercase'}}>
          incoming campus takeover
        </div>
        <div style={{fontSize: 108, lineHeight: 0.88, fontWeight: 900, marginTop: 22}}>
          {headline}
        </div>
      </div>

      <svg width="1080" height="1920" style={{position: 'absolute', inset: 0}}>
        {[0, 1, 2, 3, 4, 5, 6].map((i) => {
          const p = ease(frame, [46 + i * 8, 88 + i * 8]);
          const y = 770 + i * 88;
          const x1 = i % 2 ? 120 : 260;
          const x2 = i % 2 ? 870 : 720;
          return (
            <line
              key={i}
              x1={x1}
              y1={y}
              x2={x1 + (x2 - x1) * p}
              y2={y - 180 * p}
              stroke={i % 2 ? palette.cool : palette.gold}
              strokeWidth={5}
              opacity={0.22 + p * 0.55}
            />
          );
        })}
      </svg>

      {['STUDENT CLUBS', 'AI TOOLS', 'GLOBAL NETWORK'].map((label, i) => {
        const p = ease(frame, [58 + i * 16, 88 + i * 16]);
        return (
          <div
            key={label}
            style={{
              position: 'absolute',
              left: [80, 430, 210][i],
              top: [700, 850, 1030][i],
              width: [370, 430, 520][i],
              padding: '24px 26px',
              color: i === 1 ? '#07100d' : palette.ink,
              background: i === 1 ? palette.gold : palette.panel,
              outline: `1px solid ${i === 1 ? palette.gold : palette.line}`,
              fontSize: i === 1 ? 42 : 34,
              lineHeight: 1,
              fontWeight: 900,
              opacity: p,
              transform: `translateY(${(1 - p) * 70}px) rotate(${[-3, 2, -1.2][i]}deg)`,
              boxShadow: '0 24px 80px rgba(0,0,0,0.34)',
            }}
          >
            {label}
          </div>
        );
      })}

      <div
        style={{
          position: 'absolute',
          left: 70,
          right: 70,
          bottom: 190,
          color: palette.muted,
          fontSize: 30,
          fontWeight: 800,
          lineHeight: 1.16,
          opacity: map,
        }}
      >
        {truncate(body, 230)}
      </div>
    </>
  );
};

const AccessGateway: React.FC<SceneProps> = ({page, segment, palette, frame}) => {
  const body = segment?.spokenText ?? page.normalizedText.subheadline;
  const open = ease(frame, [18, 64]);
  const wordsList = words(body);
  const revealWords = Math.floor(ease(frame, [54, 180], [0, Math.min(wordsList.length, 34)]));

  return (
    <>
      <div style={{position: 'absolute', left: 64, right: 64, top: 132, color: palette.ink}}>
        <div style={{fontSize: 25, color: palette.cool, fontWeight: 900, textTransform: 'uppercase'}}>access gateway</div>
        <div style={{fontSize: 78, lineHeight: 0.94, fontWeight: 900, marginTop: 18}}>
          {page.normalizedText.headline}
        </div>
      </div>

      <div
        style={{
          position: 'absolute',
          left: 94,
          right: 94,
          top: 558,
          height: 520,
          outline: `2px solid ${palette.line}`,
          background: 'rgba(0,0,0,0.24)',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: `linear-gradient(90deg, ${palette.cool}24, transparent 42%, ${palette.gold}18)`,
            transform: `translateX(${(open - 1) * 100}%)`,
          }}
        />
        <div
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: `${50 - open * 43}%`,
            width: '50%',
            background: palette.bg,
            borderRight: `3px solid ${palette.cool}`,
          }}
        />
        <div
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            right: `${50 - open * 43}%`,
            width: '50%',
            background: palette.bg,
            borderLeft: `3px solid ${palette.gold}`,
          }}
        />
        <div
          style={{
            position: 'absolute',
            left: 52,
            right: 52,
            top: 78,
            color: palette.ink,
            fontSize: 45,
            lineHeight: 1.06,
            fontWeight: 900,
          }}
        >
          {wordsList.slice(0, revealWords).join(' ')}
        </div>
      </div>

      <div style={{position: 'absolute', left: 84, right: 84, bottom: 190, display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12}}>
        {['TOOLS', 'EVENTS', 'COMMUNITY'].map((item, i) => {
          const p = punch(frame, [82 + i * 10, 106 + i * 10]);
          return (
            <div
              key={item}
              style={{
                height: 92,
                display: 'grid',
                placeItems: 'center',
                color: i === 0 ? '#061018' : palette.ink,
                background: i === 0 ? palette.cool : palette.panel,
                outline: `1px solid ${palette.line}`,
                fontSize: 25,
                fontWeight: 900,
                opacity: p,
                transform: `translateY(${(1 - p) * 35}px)`,
              }}
            >
              {item}
            </div>
          );
        })}
      </div>
    </>
  );
};

const SelectionFilter: React.FC<SceneProps> = ({page, segment, palette, frame}) => {
  const body = segment?.spokenText ?? page.normalizedText.subheadline;
  const sweep = ease(frame, [34, 118]);
  const titleEnter = punch(frame, [8, 34]);
  const criteria = ['CO TO CHUC', 'CO TAM NHIN', 'SAN SANG DONG HANH'];

  return (
    <>
      <div
        style={{
          position: 'absolute',
          left: 60,
          right: 60,
          top: 122,
          color: palette.ink,
          opacity: titleEnter,
          transform: `translateX(${(1 - titleEnter) * -80}px)`,
        }}
      >
        <div style={{fontSize: 24, color: palette.hot, fontWeight: 900, textTransform: 'uppercase'}}>not an open door</div>
        <div style={{fontSize: 92, lineHeight: 0.88, fontWeight: 900, marginTop: 22}}>
          {page.normalizedText.headline}
        </div>
      </div>

      <div style={{position: 'absolute', left: 78, right: 78, top: 590, height: 520}}>
        {criteria.map((criterion, i) => {
          const p = ease(frame, [46 + i * 20, 78 + i * 20]);
          const pass = sweep > (i + 1) / 4;
          return (
            <div
              key={criterion}
              style={{
                position: 'absolute',
                left: i % 2 ? 110 : 0,
                right: i % 2 ? 0 : 110,
                top: i * 142,
                height: 112,
                padding: '26px 30px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                background: pass ? palette.paper : palette.panel,
                color: pass ? '#101827' : palette.ink,
                outline: `1px solid ${pass ? palette.paper : palette.line}`,
                fontSize: 34,
                fontWeight: 900,
                opacity: p,
                transform: `translateX(${(1 - p) * (i % 2 ? 90 : -90)}px)`,
              }}
            >
              <span>{criterion}</span>
              <span style={{color: pass ? palette.hot : palette.muted}}>{pass ? 'PASS' : 'SCAN'}</span>
            </div>
          );
        })}
        <div
          style={{
            position: 'absolute',
            left: `${sweep * 82}%`,
            top: -20,
            bottom: -20,
            width: 8,
            background: palette.cool,
            boxShadow: `0 0 42px ${palette.cool}`,
          }}
        />
      </div>

      <div style={{position: 'absolute', left: 78, right: 78, bottom: 185, color: palette.muted, fontSize: 31, lineHeight: 1.16, fontWeight: 800}}>
        {truncate(body, 230)}
      </div>
    </>
  );
};

const BottomUpNetwork: React.FC<SceneProps> = ({page, segment, palette, frame}) => {
  const body = segment?.spokenText ?? page.normalizedText.subheadline;
  const rise = ease(frame, [18, 100]);

  return (
    <>
      <div style={{position: 'absolute', inset: '0 0 0 0'}}>
        {[0, 1, 2, 3, 4].map((i) => {
          const p = ease(frame, [30 + i * 13, 72 + i * 13]);
          return (
            <div
              key={i}
              style={{
                position: 'absolute',
                left: 100 + i * 178,
                bottom: 560 + Math.sin(i) * 54,
                width: 28 + i * 2,
                height: 28 + i * 2,
                borderRadius: 999,
                background: i === 2 ? palette.gold : palette.cool,
                opacity: p,
                boxShadow: `0 0 50px ${i === 2 ? palette.gold : palette.cool}`,
                transform: `translateY(${(1 - p) * 320}px) scale(${0.7 + p * 0.3})`,
              }}
            />
          );
        })}
      </div>

      <svg width="1080" height="1920" style={{position: 'absolute', inset: 0}}>
        {[0, 1, 2, 3].map((i) => {
          const p = ease(frame, [54 + i * 10, 96 + i * 10]);
          return (
            <line
              key={i}
              x1={114 + i * 178}
              y1={1360 + Math.sin(i) * 54}
              x2={114 + i * 178 + 178 * p}
              y2={1360 + Math.sin(i + 1) * 54 - 230 * rise}
              stroke={i === 1 ? palette.gold : palette.cool}
              strokeWidth={6}
              opacity={0.72}
            />
          );
        })}
      </svg>

      <div style={{position: 'absolute', left: 58, right: 58, top: 136, color: palette.ink}}>
        <div style={{fontSize: 25, color: palette.gold, fontWeight: 900, textTransform: 'uppercase'}}>bottom-up network</div>
        <div style={{fontSize: 88, lineHeight: 0.9, fontWeight: 900, marginTop: 22}}>
          {page.normalizedText.headline}
        </div>
      </div>

      <div
        style={{
          position: 'absolute',
          left: 88,
          right: 88,
          top: 660,
          padding: '34px 34px 38px',
          background: 'rgba(255,255,255,0.92)',
          color: '#0f172a',
          boxShadow: '0 30px 90px rgba(0,0,0,0.36)',
          transform: `translateY(${(1 - rise) * 70}px)`,
          opacity: rise,
        }}
      >
        <div style={{fontSize: 32, fontWeight: 900, color: '#0f766e', textTransform: 'uppercase'}}>from individuals</div>
        <div style={{fontSize: 66, lineHeight: 0.9, fontWeight: 900, marginTop: 18}}>to campus broadcasters</div>
      </div>

      <div style={{position: 'absolute', left: 72, right: 72, bottom: 190, color: palette.muted, fontSize: 31, lineHeight: 1.16, fontWeight: 800}}>
        {truncate(body, 225)}
      </div>
    </>
  );
};

const DiffusionMatrix: React.FC<SceneProps> = ({page, segment, palette, frame, durationFrames}) => {
  const body = segment?.spokenText ?? page.normalizedText.subheadline;
  const cells = Array.from({length: 42});
  const sweep = ease(frame, [20, durationFrames - 42]);

  return (
    <>
      <div style={{position: 'absolute', left: 54, right: 54, top: 116, color: palette.ink}}>
        <div style={{fontSize: 24, color: palette.hot, fontWeight: 900, textTransform: 'uppercase'}}>impact diffusion</div>
        <div style={{fontSize: 86, lineHeight: 0.9, fontWeight: 900, marginTop: 22}}>
          {page.normalizedText.headline}
        </div>
      </div>

      <div
        style={{
          position: 'absolute',
          left: 62,
          right: 62,
          top: 600,
          display: 'grid',
          gridTemplateColumns: 'repeat(6, 1fr)',
          gap: 10,
        }}
      >
        {cells.map((_, i) => {
          const row = Math.floor(i / 6);
          const col = i % 6;
          const threshold = (row + col) / 12;
          const active = sweep > threshold;
          const p = ease(frame, [36 + i * 2, 58 + i * 2]);
          return (
            <div
              key={i}
              style={{
                height: 84,
                background: active ? (i % 5 === 0 ? palette.hot : palette.gold) : palette.panel,
                outline: `1px solid ${active ? 'rgba(255,255,255,0.58)' : palette.line}`,
                opacity: p,
                transform: `scale(${active ? 1 : 0.86})`,
                boxShadow: active ? `0 0 34px ${i % 5 === 0 ? palette.hot : palette.gold}66` : 'none',
              }}
            />
          );
        })}
      </div>

      {['LECTURE HALL', 'LAB', 'COMPETITION'].map((label, i) => {
        const p = punch(frame, [88 + i * 18, 116 + i * 18]);
        return (
          <div
            key={label}
            style={{
              position: 'absolute',
              left: [74, 326, 594][i],
              top: 1096 + i * 72,
              width: [390, 420, 410][i],
              padding: '22px 24px',
              background: i === 1 ? palette.paper : 'rgba(0,0,0,0.52)',
              color: i === 1 ? '#111827' : palette.ink,
              outline: `1px solid ${palette.line}`,
              fontSize: 32,
              fontWeight: 900,
              opacity: p,
              transform: `translateX(${(1 - p) * (i === 1 ? -60 : 60)}px)`,
            }}
          >
            {label}
          </div>
        );
      })}

      <div style={{position: 'absolute', left: 68, right: 68, bottom: 185, color: palette.muted, fontSize: 30, lineHeight: 1.14, fontWeight: 800}}>
        {truncate(body, 255)}
      </div>
    </>
  );
};

const VietnamLaunchpad: React.FC<SceneProps> = ({page, segment, palette, frame, durationFrames}) => {
  const body = segment?.spokenText ?? page.normalizedText.subheadline;
  const lift = punch(frame, [18, 62]);
  const trail = soft(frame, [50, durationFrames - 18]);

  return (
    <>
      <div style={{position: 'absolute', left: 60, right: 60, top: 126, color: palette.ink, textAlign: 'center'}}>
        <div style={{fontSize: 25, color: palette.gold, fontWeight: 900, textTransform: 'uppercase'}}>vietnam launch window</div>
        <div style={{fontSize: 82, lineHeight: 0.92, fontWeight: 900, marginTop: 22}}>
          {page.normalizedText.headline}
        </div>
      </div>

      <div
        style={{
          position: 'absolute',
          left: 178,
          right: 178,
          top: 640,
          height: 520,
          borderRadius: 260,
          outline: `3px solid ${palette.cool}`,
          boxShadow: `0 0 90px ${palette.cool}33`,
          overflow: 'hidden',
          transform: `scale(${0.88 + lift * 0.12})`,
        }}
      >
        <div
          style={{
            position: 'absolute',
            left: `${20 + trail * 54}%`,
            top: `${62 - trail * 42}%`,
            width: 74,
            height: 74,
            borderRadius: 999,
            background: palette.gold,
            boxShadow: `0 0 60px ${palette.gold}`,
          }}
        />
        <div
          style={{
            position: 'absolute',
            left: 72,
            right: 72,
            bottom: 82,
            height: 12,
            background: `linear-gradient(90deg, ${palette.cool}, ${palette.gold})`,
            transform: `scaleX(${trail})`,
            transformOrigin: 'left',
          }}
        />
        <div
          style={{
            position: 'absolute',
            inset: 56,
            display: 'grid',
            placeItems: 'center',
            color: palette.ink,
            background: 'rgba(0,0,0,0.36)',
            borderRadius: 230,
            fontSize: 56,
            lineHeight: 0.96,
            fontWeight: 900,
            textAlign: 'center',
            padding: 28,
          }}
        >
          HOC HOI
          <br />
          +
          <br />
          DONG GOP
        </div>
      </div>

      <div
        style={{
          position: 'absolute',
          left: 78,
          right: 78,
          bottom: 188,
          padding: '28px 30px',
          background: palette.paper,
          color: '#0f172a',
          fontSize: 34,
          lineHeight: 1.12,
          fontWeight: 900,
          opacity: lift,
          transform: `translateY(${(1 - lift) * 40}px)`,
        }}
      >
        {truncate(body, 210)}
      </div>
    </>
  );
};

const SceneRenderer: React.FC<Omit<SceneProps, 'palette' | 'frame' | 'durationFrames'>> = ({
  page,
  segment,
  timeline,
  index,
}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const durationFrames = msToFrames(page.durationMs, fps);
  const localMs = (frame / fps) * 1000;
  const palette = palettes[index % palettes.length];
  const kind = kindFor(page, index);
  const captions = captionLines(segment, page, localMs);
  const common = {page, segment, timeline, index, palette, frame, durationFrames};
  const labels: Record<SceneKind, string> = {
    'campus-takeover': 'hook',
    'access-gateway': 'gateway',
    'selection-filter': 'filter',
    'bottom-up-network': 'network',
    'diffusion-matrix': 'impact',
    'vietnam-launchpad': 'takeaway',
  };

  return (
    <AbsoluteFill style={{fontFamily, overflow: 'hidden'}}>
      <SceneBackdrop palette={palette} frame={frame} kind={kind} durationFrames={durationFrames} />
      <TopSignal timeline={timeline} palette={palette} frame={frame} label={labels[kind]} />
      {kind === 'campus-takeover' ? <CampusTakeover {...common} /> : null}
      {kind === 'access-gateway' ? <AccessGateway {...common} /> : null}
      {kind === 'selection-filter' ? <SelectionFilter {...common} /> : null}
      {kind === 'bottom-up-network' ? <BottomUpNetwork {...common} /> : null}
      {kind === 'diffusion-matrix' ? <DiffusionMatrix {...common} /> : null}
      {kind === 'vietnam-launchpad' ? <VietnamLaunchpad {...common} /> : null}
      <CaptionDeck lines={captions} palette={palette} frame={frame} align={kind === 'campus-takeover' || kind === 'diffusion-matrix' ? 'left' : 'center'} />
    </AbsoluteFill>
  );
};

const AudioLayer: React.FC<{props: TimelineProps}> = ({props}) => {
  const {fps} = useVideoConfig();
  const totalFrames = msToFrames(props.totalDurationMs, fps);
  const bgRecord: Record<string, unknown> = isRecord(props.audio?.backgroundMusic) ? props.audio.backgroundMusic : {};
  const bgSrc = srcFor(readString(bgRecord.webSrc) || readString(bgRecord.file));
  const bgDb =
    readNumber(bgRecord.volumeWhenVoiceDb, NaN) ||
    readNumber(bgRecord.duck_under_voice_db, NaN) ||
    readNumber(bgRecord.recommended_volume_db, -24);
  const fadeInMs = readNumber(bgRecord.fadeInMs, 700);
  const fadeOutMs = readNumber(bgRecord.fadeOutMs, 1200);

  const segments = (props.audio?.segments ?? []).filter((segment) => srcFor(segment.webSrc ?? segment.voice?.file ?? segment.ttsPath));
  const cues = audioCuesFor(props).filter((cue) => srcFor(cue.webSrc ?? cue.file));

  return (
    <>
      {bgSrc ? (
        <Audio
          src={bgSrc}
          loop
          volume={(frame) => {
            const fadeIn = ease(frame, [0, msToFrames(fadeInMs, fps)]);
            const fadeOut = 1 - ease(frame, [Math.max(0, totalFrames - msToFrames(fadeOutMs, fps)), totalFrames]);
            return dbToLinear(bgDb) * fadeIn * fadeOut;
          }}
        />
      ) : null}

      {segments.map((segment, index) => {
        const voiceSrc = srcFor(segment.webSrc ?? segment.voice?.file ?? segment.ttsPath);
        return (
          <Sequence
            key={`${segment.sceneId ?? segment.id ?? index}-voice`}
            from={msToFrames(segment.startMs, fps)}
            durationInFrames={msToFrames(segmentDurationMs(segment), fps)}
            premountFor={fps}
          >
            <Audio src={voiceSrc!} volume={1} />
          </Sequence>
        );
      })}

      {cues.map((cue) => {
        const src = srcFor(cue.webSrc ?? cue.file);
        return (
          <Sequence
            key={`${cue.cueId}-${cue.atMs}`}
            from={msToFrames(cue.atMs, fps)}
            durationInFrames={Math.max(8, fps * 4)}
            premountFor={fps}
          >
            <Audio src={src!} volume={dbToLinear(cue.volumeDb)} />
          </Sequence>
        );
      })}
    </>
  );
};

export const DailyAiNewsDynamicV14: React.FC<TimelineProps> = (props) => {
  const {fps} = useVideoConfig();
  const pages = pagesFor(props);

  return (
    <AbsoluteFill style={{backgroundColor: '#05070c'}}>
      {pages.map((page, index) => {
        const segment = segmentFor(props, page);
        return (
          <Sequence
            key={`${page.pageId}-${index}`}
            from={msToFrames(page.startMs, fps)}
            durationInFrames={msToFrames(page.durationMs, fps)}
            premountFor={fps}
          >
            <SceneRenderer page={page} segment={segment} timeline={props} index={index} />
          </Sequence>
        );
      })}
      <AudioLayer props={props} />
    </AbsoluteFill>
  );
};