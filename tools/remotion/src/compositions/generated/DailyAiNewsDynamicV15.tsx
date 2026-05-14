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

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const readString = (value: unknown, fallback = '') =>
  typeof value === 'string' && value.trim() ? value : fallback;

const readNumber = (value: unknown, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

const readStringArray = (value: unknown) =>
  Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    : [];

const normalizeAssetPath = (src?: string | null) => {
  if (!src) return null;
  if (/^https?:\/\//i.test(src)) return src;
  return staticFile(src.replace(/\\/g, '/').replace(/^\/+/, ''));
};

const dbToLinear = (db: number) => Math.pow(10, db / 20);

const msToFrames = (ms: number, fps: number) =>
  Math.max(1, Math.round((Math.max(0, ms) / 1000) * fps));

const clamp = (value: number, min = 0, max = 1) => Math.max(min, Math.min(max, value));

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

const soft = (
  frame: number,
  input: [number, number],
  output: [number, number] = [0, 1],
) =>
  interpolate(frame, input, output, {
    easing: Easing.bezier(0.45, 0, 0.55, 1),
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

const segmentDurationMs = (segment: AudioSegment) =>
  segment.voice?.durationMs ??
  segment.durationMs ??
  Math.max(1, (segment.endMs ?? segment.startMs + 6000) - segment.startMs - (segment.pauseAfterMs ?? 0));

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
      activation: {startOffsetMs: 0, endOffsetMs: Math.round(durationMs * 0.08)},
      primaryReveal: {startOffsetMs: Math.round(durationMs * 0.08), endOffsetMs: Math.round(durationMs * 0.22)},
      supportBeat: {startOffsetMs: Math.round(durationMs * 0.22), endOffsetMs: Math.round(durationMs * 0.34)},
      meaningBeat: {startOffsetMs: Math.round(durationMs * 0.34), endOffsetMs: Math.round(durationMs * 0.9)},
      exitPrep: {startOffsetMs: Math.round(durationMs * 0.9), endOffsetMs: durationMs},
    },
    normalizedText: {
      headline: visual.headlineText ?? segment.screenText ?? segment.headlineText ?? '',
      subheadline: visual.bodyText ?? segment.bodyText ?? segment.spokenText ?? segment.text ?? '',
      supportingPoints: readStringArray(visual.supportingPoints),
      keyStat: visual.keyStat ?? '',
      quoteText: visual.quoteText ?? '',
      visualEmphasis: readStringArray(visual.visualRole),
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

const getPages = (props: TimelineProps) => {
  if (props.renderPlan?.pages?.length) {
    return [...props.renderPlan.pages].sort((a, b) => a.startMs - b.startMs);
  }

  const scenes = props.scenes?.length ? props.scenes : props.audio.segments;
  return scenes.map(fallbackPage).sort((a, b) => a.startMs - b.startMs);
};

const getSegment = (props: TimelineProps, page: RenderPlanPage) =>
  [...(props.scenes ?? []), ...(props.audio?.segments ?? [])].find(
    (segment) => segment.sceneId === page.sourceSceneId,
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
    webSrc: readString(item.webSrc),
    atMs: readNumber(item.atMs, 0),
    volumeDb: readNumber(item.volumeDb, -14),
    reason: readString(item.reason, 'scene emphasis'),
  };
};

const getAudioCues = (props: TimelineProps) => {
  const pageCues = getPages(props).flatMap((page) => page.audioCues ?? []);
  const segmentCues = (props.audio?.segments ?? []).flatMap((segment) => {
    const audio = isRecord(segment.audio) ? segment.audio : {};
    const direct = Array.isArray(audio.highlightSfx) ? audio.highlightSfx : [];
    const sfx = Array.isArray(segment.sfx) ? segment.sfx : [];
    return [...direct, ...sfx].map(cueFromUnknown).filter((cue): cue is AudioCue => Boolean(cue));
  });

  const seen = new Set<string>();
  return [...pageCues, ...segmentCues].filter((cue) => {
    const src = cue.file ?? cue.webSrc;
    const key = `${src}|${cue.atMs}|${cue.volumeDb}`;
    if (!src || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

const getCaptionLines = (segment: AudioSegment | undefined, localMs: number, page: RenderPlanPage) => {
  const captions = segment?.captions;

  if (Array.isArray(captions) && captions.length > 0) {
    const active =
      captions.find((caption: CaptionPhrase) => localMs >= caption.startMs && localMs < caption.endMs) ??
      captions[captions.length - 1];

    if (active?.lines?.length) return active.lines;
    if (active?.text) return active.text.split('\n');
  }

  const groups = page.captionGroups ?? [];
  const activeGroup = groups.find(
    (group) => localMs + page.startMs >= group.startMs && localMs + page.startMs < group.startMs + group.durationMs,
  );

  if (activeGroup && page.normalizedText.supportingPoints.length) {
    const point =
      page.normalizedText.supportingPoints[
        activeGroup.phraseIndex % page.normalizedText.supportingPoints.length
      ];
    if (point) return [point];
  }

  const source =
    page.normalizedText.supportingPoints[0] ||
    page.normalizedText.subheadline ||
    page.normalizedText.headline;

  return [source.replace(/\n/g, ' ')];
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
  deep: string;
};

const palettes: Palette[] = [
  {bg: '#05070b', ink: '#f8fafc', dim: '#cbd5e1', line: 'rgba(248,250,252,0.18)', panel: 'rgba(248,250,252,0.07)', hot: '#ff3b30', cool: '#22d3ee', warning: '#facc15', deep: '#111827'},
  {bg: '#061113', ink: '#ecfeff', dim: '#a5f3fc', line: 'rgba(165,243,252,0.2)', panel: 'rgba(236,254,255,0.075)', hot: '#fb923c', cool: '#06b6d4', warning: '#bef264', deep: '#0f172a'},
  {bg: '#0d0711', ink: '#fdf4ff', dim: '#e9d5ff', line: 'rgba(233,213,255,0.2)', panel: 'rgba(253,244,255,0.075)', hot: '#f43f5e', cool: '#38bdf8', warning: '#fbbf24', deep: '#18181b'},
  {bg: '#06110d', ink: '#f0fdf4', dim: '#bbf7d0', line: 'rgba(187,247,208,0.2)', panel: 'rgba(240,253,244,0.075)', hot: '#f59e0b', cool: '#22c55e', warning: '#67e8f9', deep: '#052e16'},
  {bg: '#0b0a06', ink: '#fff7ed', dim: '#fed7aa', line: 'rgba(254,215,170,0.22)', panel: 'rgba(255,247,237,0.075)', hot: '#f97316', cool: '#14b8a6', warning: '#fde047', deep: '#1c1917'},
];

const paletteFor = (index: number) => palettes[index % palettes.length];

type SceneMode =
  | 'experiment-graveyard'
  | 'scale-architecture'
  | 'trust-xray'
  | 'governance-console'
  | 'chaos-to-workflow'
  | 'value-chain-radar'
  | 'quality-risk'
  | 'pillar-orbit'
  | 'compound-loop'
  | 'multiplier-matrix'
  | 'final-fork';

const modeFor = (page: RenderPlanPage, index: number): SceneMode => {
  const text = strip(`${page.sourceSceneId} ${page.pageType} ${page.normalizedText.headline} ${page.normalizedText.subheadline}`);

  if (text.includes('scene_001') || page.pageType === 'hook_blast') return 'experiment-graveyard';
  if (text.includes('scene_002') || text.includes('bon tru cot')) return 'scale-architecture';
  if (text.includes('minh bach') || text.includes('niem tin theo kieu cam tinh')) return 'trust-xray';
  if (text.includes('quan tri ro rang') || text.includes('ai duoc phep')) return 'governance-console';
  if (text.includes('hon don') || text.includes('quy trinh lam viec')) return 'chaos-to-workflow';
  if (text.includes('chuoi gia tri') || page.pageType === 'stat_spotlight') return 'value-chain-radar';
  if (text.includes('90%') || text.includes('hang tram sai sot') || page.pageType === 'quote_focus') return 'quality-risk';
  if (text.includes('bo tro lan nhau') || text.includes('khong ton tai doc lap')) return 'pillar-orbit';
  if (text.includes('vong lap') || text.includes('hieu ung kep')) return 'compound-loop';
  if (text.includes('khong nam o cong nghe') || page.pageType === 'impact_matrix') return 'multiplier-matrix';
  if (text.includes('ky nguyen ai quy mo lon') || page.pageType === 'takeaway_punch') return 'final-fork';

  return ([
    'scale-architecture',
    'trust-xray',
    'governance-console',
    'chaos-to-workflow',
    'pillar-orbit',
  ] as SceneMode[])[index % 5];
};

const Backdrop: React.FC<{
  palette: Palette;
  frame: number;
  durationFrames: number;
  mode: SceneMode;
}> = ({palette, frame, durationFrames, mode}) => {
  const drift = soft(frame, [0, durationFrames], [0, 1]);
  const scan = (frame % 80) / 80;
  const alert = mode === 'chaos-to-workflow' || mode === 'quality-risk' || mode === 'multiplier-matrix';

  return (
    <AbsoluteFill style={{backgroundColor: palette.bg, overflow: 'hidden'}}>
      <AbsoluteFill
        style={{
          background: `radial-gradient(circle at ${20 + drift * 45}% ${10 + drift * 18}%, ${alert ? 'rgba(244,63,94,0.26)' : 'rgba(34,211,238,0.2)'} 0%, transparent 30%),
          radial-gradient(circle at ${85 - drift * 36}% ${80 - drift * 22}%, rgba(250,204,21,0.13) 0%, transparent 26%),
          linear-gradient(145deg, ${palette.bg} 0%, ${palette.deep} 54%, ${palette.bg} 100%)`,
        }}
      />
      <AbsoluteFill
        style={{
          opacity: mode === 'experiment-graveyard' ? 0.16 : 0.26,
          backgroundImage: `linear-gradient(${palette.line} 1px, transparent 1px), linear-gradient(90deg, ${palette.line} 1px, transparent 1px)`,
          backgroundSize: mode === 'governance-console' ? '72px 72px' : '96px 96px',
          transform: `translateY(${-80 * drift}px)`,
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: `${scan * 100}%`,
          height: 2,
          background: `linear-gradient(90deg, transparent, ${alert ? palette.hot : palette.cool}, transparent)`,
          opacity: 0.36,
        }}
      />
    </AbsoluteFill>
  );
};

const Bug: React.FC<{props: TimelineProps; palette: Palette; frame: number}> = ({props, palette, frame}) => {
  const article = isRecord(props.article) ? props.article : {};
  const source = readString(article.source, 'ai signal');
  const publishedAt = readString(article.publishedAt).slice(0, 10);
  const enter = ease(frame, [0, 22]);

  return (
    <div
      style={{
        position: 'absolute',
        top: 36,
        left: 44,
        right: 44,
        display: 'flex',
        justifyContent: 'space-between',
        color: palette.dim,
        fontSize: 20,
        fontWeight: 900,
        textTransform: 'uppercase',
        opacity: 0.72 * enter,
      }}
    >
      <span>{source}</span>
      <span>{publishedAt || props.language}</span>
    </div>
  );
};

const CaptionRail: React.FC<{lines: string[]; palette: Palette; frame: number; left?: boolean}> = ({
  lines,
  palette,
  frame,
  left,
}) => {
  const enter = ease(frame, [8, 24]);

  return (
    <div
      style={{
        position: 'absolute',
        left: 56,
        right: 56,
        bottom: 52,
        display: 'flex',
        justifyContent: left ? 'flex-start' : 'center',
        opacity: enter,
        transform: `translateY(${(1 - enter) * 24}px)`,
      }}
    >
      <div
        style={{
          maxWidth: left ? 780 : 910,
          padding: '18px 24px',
          background: 'rgba(0,0,0,0.52)',
          outline: `1px solid ${palette.line}`,
          boxShadow: '0 22px 90px rgba(0,0,0,0.42)',
        }}
      >
        {lines.slice(0, 2).map((line, index) => (
          <div
            key={`${line}-${index}`}
            style={{
              color: index === 0 ? palette.ink : palette.dim,
              fontSize: left ? 40 : 37,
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

type SceneProps = {
  page: RenderPlanPage;
  index: number;
  segment: AudioSegment | undefined;
  timeline: TimelineProps;
};

const splitText = (text: string, max = 4) =>
  text
    .replace(/…/g, '')
    .split(/[,.!?;:]+/)
    .map((part) => part.trim())
    .filter(Boolean)
    .slice(0, max);

const pointsFor = (page: RenderPlanPage, segment?: AudioSegment, max = 4) => {
  const direct = page.normalizedText.supportingPoints.filter(Boolean);
  if (direct.length > 1) return direct.slice(0, max);
  const source = segment?.spokenText || page.normalizedText.subheadline || page.normalizedText.headline;
  const parts = splitText(source, max);
  return parts.length ? parts : direct.slice(0, max);
};

const ExperimentGraveyard: React.FC<SceneProps & {palette: Palette; frame: number; durationFrames: number}> = ({
  page,
  segment,
  palette,
  frame,
  durationFrames,
}) => {
  const points = pointsFor(page, segment, 4);
  const title = page.normalizedText.headline.replace(/…/g, '');
  const slam = punch(frame, [4, 28]);
  const exit = 1 - ease(frame, [durationFrames - 24, durationFrames]);

  return (
    <>
      <div
        style={{
          position: 'absolute',
          left: 52,
          top: 118,
          right: 52,
          color: palette.ink,
          opacity: exit,
          transform: `scale(${0.94 + slam * 0.06}) translateY(${(1 - slam) * 28}px)`,
        }}
      >
        <div style={{fontSize: 26, fontWeight: 900, color: palette.hot, textTransform: 'uppercase'}}>
          experiment cemetery
        </div>
        <div style={{fontSize: 102, lineHeight: 0.88, fontWeight: 900, marginTop: 22}}>
          {title}
        </div>
      </div>
      <div style={{position: 'absolute', inset: '520px 64px 255px 64px'}}>
        {points.map((point, i) => {
          const p = ease(frame, [34 + i * 16, 62 + i * 16]);
          return (
            <div
              key={`${point}-${i}`}
              style={{
                position: 'absolute',
                left: `${i % 2 === 0 ? 0 : 18}%`,
                top: `${i * 20}%`,
                width: i === 3 ? 760 : 690,
                padding: '26px 30px',
                background: i === points.length - 1 ? palette.hot : 'rgba(255,255,255,0.92)',
                color: i === points.length - 1 ? '#fff' : '#111827',
                boxShadow: `0 28px 100px rgba(0,0,0,0.38), ${i % 2 === 0 ? '-12px' : '12px'} 12px 0 ${palette.cool}`,
                fontSize: i === points.length - 1 ? 48 : 38,
                lineHeight: 0.98,
                fontWeight: 900,
                opacity: p,
                transform: `translateX(${(1 - p) * (i % 2 === 0 ? -120 : 120)}px) rotate(${[-3, 2, -1, 1][i]}deg)`,
              }}
            >
              {point}
            </div>
          );
        })}
      </div>
    </>
  );
};

const ScaleArchitecture: React.FC<SceneProps & {palette: Palette; frame: number}> = ({page, segment, palette, frame}) => {
  const points = ['NIỀM TIN', 'QUẢN TRỊ', 'QUY TRÌNH', 'CHẤT LƯỢNG'];
  const source = page.normalizedText.subheadline || segment?.spokenText || '';
  const build = ease(frame, [18, 64]);

  return (
    <>
      <div style={{position: 'absolute', left: 62, top: 126, right: 62, color: palette.ink}}>
        <div style={{fontSize: 24, color: palette.cool, fontWeight: 900, textTransform: 'uppercase'}}>
          from scattered pilots to scale
        </div>
        <div style={{fontSize: 84, lineHeight: 0.94, fontWeight: 900, marginTop: 22}}>
          {page.normalizedText.headline.replace(/…/g, '')}
        </div>
      </div>
      <div style={{position: 'absolute', left: 92, top: 540, right: 92, height: 760}}>
        <svg width="100%" height="100%" viewBox="0 0 896 760" style={{position: 'absolute'}}>
          <path
            d="M80 640 C260 480 330 520 448 380 C585 220 690 260 820 120"
            fill="none"
            stroke={palette.cool}
            strokeWidth="10"
            strokeDasharray="1200"
            strokeDashoffset={(1 - build) * 1200}
            opacity="0.9"
          />
        </svg>
        {points.map((point, i) => {
          const p = ease(frame, [36 + i * 16, 62 + i * 16]);
          const positions = [
            {left: 0, top: 540},
            {left: 178, top: 390},
            {left: 410, top: 248},
            {left: 610, top: 70},
          ];
          return (
            <div
              key={point}
              style={{
                position: 'absolute',
                ...positions[i],
                width: 250,
                height: 150,
                display: 'grid',
                placeItems: 'center',
                textAlign: 'center',
                background: i === 3 ? palette.warning : palette.panel,
                color: i === 3 ? '#111827' : palette.ink,
                outline: `1px solid ${palette.line}`,
                fontSize: 31,
                fontWeight: 900,
                opacity: p,
                transform: `translateY(${(1 - p) * 70}px)`,
              }}
            >
              {point}
            </div>
          );
        })}
      </div>
      <div style={{position: 'absolute', left: 74, right: 74, bottom: 190, color: palette.dim, fontSize: 31, lineHeight: 1.15, fontWeight: 800}}>
        {source}
      </div>
    </>
  );
};

const TrustXray: React.FC<SceneProps & {palette: Palette; frame: number}> = ({page, segment, palette, frame}) => {
  const scan = ease(frame, [24, 92]);
  const points = ['AI hoạt động ra sao', 'Dựa trên cơ sở nào', 'Có thể sai ở đâu'];

  return (
    <>
      <div style={{position: 'absolute', left: 64, top: 132, right: 64, color: palette.ink}}>
        <div style={{fontSize: 25, fontWeight: 900, color: palette.warning, textTransform: 'uppercase'}}>
          trust is engineered
        </div>
        <div style={{fontSize: 92, lineHeight: 0.9, fontWeight: 900, marginTop: 24}}>
          {page.normalizedText.headline.replace(/…/g, '')}
        </div>
      </div>
      <div style={{position: 'absolute', left: 118, right: 118, top: 570, height: 520, outline: `2px solid ${palette.cool}`, background: 'rgba(0,0,0,0.24)', overflow: 'hidden'}}>
        <div style={{position: 'absolute', left: 0, right: 0, top: `${scan * 88}%`, height: 18, background: palette.cool, boxShadow: `0 0 48px ${palette.cool}`}} />
        {points.map((point, i) => {
          const p = ease(frame, [40 + i * 18, 70 + i * 18]);
          return (
            <div
              key={point}
              style={{
                position: 'absolute',
                left: 44,
                right: 44,
                top: 64 + i * 132,
                padding: '18px 22px',
                background: i === 2 ? 'rgba(255,59,48,0.28)' : palette.panel,
                outline: `1px solid ${palette.line}`,
                color: palette.ink,
                fontSize: 38,
                fontWeight: 900,
                opacity: p,
                transform: `translateX(${(1 - p) * -80}px)`,
              }}
            >
              {point}
            </div>
          );
        })}
      </div>
      <div style={{position: 'absolute', left: 80, right: 80, bottom: 198, color: palette.dim, fontSize: 30, lineHeight: 1.16, fontWeight: 800}}>
        {segment?.spokenText || page.normalizedText.subheadline}
      </div>
    </>
  );
};

const GovernanceConsole: React.FC<SceneProps & {palette: Palette; frame: number}> = ({page, segment, palette, frame}) => {
  const rules = ['AI dùng bởi ai?', 'Dùng để làm gì?', 'Ai chịu trách nhiệm?'];

  return (
    <>
      <div style={{position: 'absolute', left: 58, top: 124, right: 58, color: palette.ink}}>
        <div style={{fontSize: 25, color: palette.cool, fontWeight: 900, textTransform: 'uppercase'}}>
          governance console
        </div>
        <div style={{fontSize: 84, lineHeight: 0.92, fontWeight: 900, marginTop: 22}}>
          {page.normalizedText.headline.replace(/…/g, '')}
        </div>
      </div>
      <div style={{position: 'absolute', left: 70, right: 70, top: 540, display: 'grid', gridTemplateRows: 'repeat(3, 170px)', gap: 18}}>
        {rules.map((rule, i) => {
          const p = ease(frame, [26 + i * 18, 56 + i * 18]);
          return (
            <div
              key={rule}
              style={{
                display: 'grid',
                gridTemplateColumns: '84px 1fr 112px',
                alignItems: 'center',
                padding: '0 28px',
                background: i === 2 ? palette.warning : palette.panel,
                color: i === 2 ? '#111827' : palette.ink,
                outline: `1px solid ${palette.line}`,
                opacity: p,
                transform: `translateX(${(1 - p) * (i % 2 === 0 ? -90 : 90)}px)`,
              }}
            >
              <div style={{fontSize: 42, fontWeight: 900}}>0{i + 1}</div>
              <div style={{fontSize: 45, fontWeight: 900}}>{rule}</div>
              <div style={{fontSize: 28, fontWeight: 900, textAlign: 'right'}}>LOCK</div>
            </div>
          );
        })}
      </div>
      <div style={{position: 'absolute', left: 76, right: 76, bottom: 190, color: palette.dim, fontSize: 30, lineHeight: 1.16, fontWeight: 800}}>
        {segment?.spokenText || page.normalizedText.subheadline}
      </div>
    </>
  );
};

const ChaosToWorkflow: React.FC<SceneProps & {palette: Palette; frame: number}> = ({page, segment, palette, frame}) => {
  const points = ['Hỗn độn', 'Quy trình', 'Con người + AI', 'Giá trị gấp bội'];
  const push = ease(frame, [24, 90]);

  return (
    <>
      <div style={{position: 'absolute', left: 60, top: 128, right: 60, color: palette.ink}}>
        <div style={{fontSize: 24, color: palette.hot, fontWeight: 900, textTransform: 'uppercase'}}>
          chaos gets routed
        </div>
        <div style={{fontSize: 90, lineHeight: 0.9, fontWeight: 900, marginTop: 22}}>
          {page.normalizedText.headline.replace(/…/g, '')}
        </div>
      </div>
      <div style={{position: 'absolute', left: 72, right: 72, top: 570, height: 560, outline: `1px solid ${palette.line}`, overflow: 'hidden'}}>
        <div style={{position: 'absolute', left: `${push * 61}%`, top: 0, bottom: 0, width: 9, background: palette.ink, boxShadow: `0 0 40px ${palette.hot}`}} />
        {points.map((point, i) => {
          const p = ease(frame, [36 + i * 14, 60 + i * 14]);
          return (
            <div
              key={point}
              style={{
                position: 'absolute',
                left: i < 2 ? 28 : 420,
                top: 40 + i * 116,
                width: i < 2 ? 330 : 450,
                padding: '24px 26px',
                background: i === 0 ? palette.hot : i === 3 ? palette.cool : palette.panel,
                color: i === 0 || i === 3 ? '#061014' : palette.ink,
                fontSize: 39,
                fontWeight: 900,
                lineHeight: 0.98,
                opacity: p,
                transform: `rotate(${[-5, 2, -2, 1][i]}deg) translateY(${Math.sin((frame + i * 12) / 9) * 5}px)`,
              }}
            >
              {point}
            </div>
          );
        })}
      </div>
      <div style={{position: 'absolute', left: 76, right: 76, bottom: 190, color: palette.dim, fontSize: 30, lineHeight: 1.16, fontWeight: 800}}>
        {segment?.spokenText || page.normalizedText.subheadline}
      </div>
    </>
  );
};

const ValueChainRadar: React.FC<SceneProps & {palette: Palette; frame: number}> = ({page, segment, palette, frame}) => {
  const sweep = (frame % 120) / 120;
  const labels = ['phân tích', 'tăng tốc', 'giảm lỗi', 'chất lượng'];

  return (
    <>
      <div style={{position: 'absolute', left: 60, top: 122, right: 60, color: palette.ink}}>
        <div style={{fontSize: 24, color: palette.cool, fontWeight: 900, textTransform: 'uppercase'}}>
          value-chain radar
        </div>
        <div style={{fontSize: 82, lineHeight: 0.93, fontWeight: 900, marginTop: 22}}>
          {page.normalizedText.headline.replace(/…/g, '')}
        </div>
      </div>
      <div style={{position: 'absolute', left: 150, right: 150, top: 560, height: 620, borderRadius: 310, outline: `3px solid ${palette.line}`, overflow: 'hidden'}}>
        <div style={{position: 'absolute', inset: 0, background: `conic-gradient(from ${sweep * 360}deg, ${palette.cool}, transparent 18%, transparent)` , opacity: 0.38}} />
        <div style={{position: 'absolute', inset: 90, borderRadius: 230, outline: `2px solid ${palette.line}`}} />
        <div style={{position: 'absolute', inset: 190, borderRadius: 120, outline: `2px solid ${palette.line}`}} />
        {labels.map((label, i) => {
          const p = ease(frame, [36 + i * 18, 62 + i * 18]);
          const angle = (-70 + i * 56) * (Math.PI / 180);
          const x = 300 + Math.cos(angle) * 220;
          const y = 300 + Math.sin(angle) * 220;
          return (
            <div
              key={label}
              style={{
                position: 'absolute',
                left: x - 90,
                top: y - 36,
                width: 180,
                height: 72,
                display: 'grid',
                placeItems: 'center',
                background: i === 3 ? palette.warning : palette.panel,
                color: i === 3 ? '#111827' : palette.ink,
                outline: `1px solid ${palette.line}`,
                fontSize: 22,
                fontWeight: 900,
                textTransform: 'uppercase',
                opacity: p,
              }}
            >
              {label}
            </div>
          );
        })}
      </div>
      <div style={{position: 'absolute', left: 76, right: 76, bottom: 188, color: palette.dim, fontSize: 30, lineHeight: 1.16, fontWeight: 800}}>
        {segment?.spokenText || page.normalizedText.subheadline}
      </div>
    </>
  );
};

const QualityRisk: React.FC<SceneProps & {palette: Palette; frame: number}> = ({page, segment, palette, frame}) => {
  const risk = punch(frame, [30, 70]);
  const source = segment?.spokenText || page.normalizedText.quoteText || page.normalizedText.subheadline;
  const chips = ['90%', 'hàng nghìn', 'hàng triệu', 'sai sót'];

  return (
    <>
      <div style={{position: 'absolute', left: 54, top: 116, right: 54, color: palette.ink}}>
        <div style={{fontSize: 24, color: palette.hot, fontWeight: 900, textTransform: 'uppercase'}}>
          small error, massive blast radius
        </div>
        <div style={{fontSize: 84, lineHeight: 0.92, fontWeight: 900, marginTop: 22}}>
          {page.normalizedText.headline.replace(/…/g, '')}
        </div>
      </div>
      <div style={{position: 'absolute', left: 78, right: 78, top: 530, height: 560, background: 'rgba(255,255,255,0.94)', color: '#111827', padding: 42, boxShadow: `0 36px 110px rgba(0,0,0,0.44), inset 10px 0 0 ${palette.hot}`}}>
        <div style={{fontSize: 152, lineHeight: 0.8, fontWeight: 900, color: palette.hot, transform: `scale(${0.86 + risk * 0.14})`}}>90%</div>
        <div style={{fontSize: 36, lineHeight: 1.14, fontWeight: 900, marginTop: 28}}>
          {source}
        </div>
      </div>
      <div style={{position: 'absolute', left: 82, right: 82, top: 1135, display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10}}>
        {chips.map((chip, i) => (
          <div
            key={chip}
            style={{
              padding: '18px 8px',
              textAlign: 'center',
              background: i === 3 ? palette.hot : palette.panel,
              color: palette.ink,
              outline: `1px solid ${palette.line}`,
              fontSize: 24,
              fontWeight: 900,
              opacity: ease(frame, [70 + i * 8, 88 + i * 8]),
            }}
          >
            {chip}
          </div>
        ))}
      </div>
    </>
  );
};

const PillarOrbit: React.FC<SceneProps & {palette: Palette; frame: number}> = ({page, segment, palette, frame}) => {
  const pillars = ['Tin cậy', 'Quản trị', 'Quy trình', 'Chất lượng'];
  const t = frame / 60;

  return (
    <>
      <div style={{position: 'absolute', left: 58, top: 126, right: 58, color: palette.ink}}>
        <div style={{fontSize: 24, color: palette.warning, fontWeight: 900, textTransform: 'uppercase'}}>
          interlocking system
        </div>
        <div style={{fontSize: 84, lineHeight: 0.92, fontWeight: 900, marginTop: 22}}>
          {page.normalizedText.headline.replace(/…/g, '')}
        </div>
      </div>
      <div style={{position: 'absolute', left: 100, right: 100, top: 565, height: 620}}>
        <div style={{position: 'absolute', left: '50%', top: '50%', width: 240, height: 240, marginLeft: -120, marginTop: -120, borderRadius: 120, background: palette.warning, color: '#111827', display: 'grid', placeItems: 'center', textAlign: 'center', fontSize: 42, fontWeight: 900}}>
          LỢI TỨC KÉP
        </div>
        {pillars.map((pillar, i) => {
          const p = ease(frame, [26 + i * 12, 50 + i * 12]);
          const angle = t + i * Math.PI * 0.5;
          const x = 390 + Math.cos(angle) * 300;
          const y = 300 + Math.sin(angle) * 230;
          return (
            <div
              key={pillar}
              style={{
                position: 'absolute',
                left: x - 115,
                top: y - 58,
                width: 230,
                height: 116,
                display: 'grid',
                placeItems: 'center',
                textAlign: 'center',
                background: palette.panel,
                outline: `1px solid ${palette.line}`,
                color: palette.ink,
                fontSize: 27,
                fontWeight: 900,
                opacity: p,
              }}
            >
              {pillar}
            </div>
          );
        })}
      </div>
      <div style={{position: 'absolute', left: 76, right: 76, bottom: 188, color: palette.dim, fontSize: 30, lineHeight: 1.16, fontWeight: 800}}>
        {segment?.spokenText || page.normalizedText.subheadline}
      </div>
    </>
  );
};

const CompoundLoop: React.FC<SceneProps & {palette: Palette; frame: number}> = ({page, segment, palette, frame}) => {
  const loop = ease(frame, [24, 120]);
  const points = ['vận hành trơn tru hơn', 'nhiều giá trị hơn', 'mở rộng phạm vi', 'khoảng cách tách biệt'];

  return (
    <>
      <div style={{position: 'absolute', left: 58, top: 126, right: 58, color: palette.ink}}>
        <div style={{fontSize: 24, color: palette.cool, fontWeight: 900, textTransform: 'uppercase'}}>
          compounding loop
        </div>
        <div style={{fontSize: 84, lineHeight: 0.92, fontWeight: 900, marginTop: 22}}>
          {page.normalizedText.headline.replace(/…/g, '')}
        </div>
      </div>
      <svg width="1080" height="1920" style={{position: 'absolute', inset: 0}}>
        <path
          d="M250 840 C250 620 820 620 820 840 C820 1080 250 1080 250 840"
          fill="none"
          stroke={palette.cool}
          strokeWidth="12"
          strokeDasharray="1800"
          strokeDashoffset={(1 - loop) * 1800}
          opacity="0.9"
        />
        <path d="M805 815 L870 842 L805 872" fill="none" stroke={palette.cool} strokeWidth="12" strokeLinecap="square" />
      </svg>
      {points.map((point, i) => {
        const p = ease(frame, [38 + i * 18, 64 + i * 18]);
        const positions = [
          {left: 150, top: 655},
          {left: 610, top: 655},
          {left: 620, top: 1000},
          {left: 130, top: 1000},
        ];
        return (
          <div
            key={point}
            style={{
              position: 'absolute',
              ...positions[i],
              width: 315,
              padding: '24px 22px',
              background: i === 3 ? palette.hot : palette.panel,
              color: palette.ink,
              outline: `1px solid ${palette.line}`,
              fontSize: 31,
              fontWeight: 900,
              lineHeight: 1,
              opacity: p,
              transform: `scale(${0.9 + p * 0.1})`,
            }}
          >
            {point}
          </div>
        );
      })}
      <div style={{position: 'absolute', left: 76, right: 76, bottom: 188, color: palette.dim, fontSize: 30, lineHeight: 1.16, fontWeight: 800}}>
        {segment?.spokenText || page.normalizedText.subheadline}
      </div>
    </>
  );
};

const MultiplierMatrix: React.FC<SceneProps & {palette: Palette; frame: number}> = ({page, segment, palette, frame}) => {
  const cells = ['Công nghệ', 'Con người', 'Quy trình', 'Hệ thống', 'Cộng lại', 'Nhân lên'];

  return (
    <>
      <div style={{position: 'absolute', left: 54, top: 118, right: 54, color: palette.ink}}>
        <div style={{fontSize: 24, color: palette.warning, fontWeight: 900, textTransform: 'uppercase'}}>
          the lesson is not the model
        </div>
        <div style={{fontSize: 93, lineHeight: 0.88, fontWeight: 900, marginTop: 22}}>
          {page.normalizedText.headline.replace(/…/g, '')}
        </div>
      </div>
      <div style={{position: 'absolute', left: 66, right: 66, top: 560, display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 14}}>
        {cells.map((cell, i) => {
          const p = ease(frame, [24 + i * 9, 48 + i * 9]);
          return (
            <div
              key={cell}
              style={{
                minHeight: i >= 4 ? 180 : 140,
                display: 'grid',
                placeItems: 'center',
                textAlign: 'center',
                padding: 18,
                background: i === 5 ? palette.warning : i === 4 ? palette.hot : palette.panel,
                color: i === 5 ? '#111827' : palette.ink,
                outline: `1px solid ${palette.line}`,
                fontSize: i >= 4 ? 54 : 36,
                lineHeight: 0.95,
                fontWeight: 900,
                opacity: p,
                transform: `translateY(${(1 - p) * 58}px)`,
              }}
            >
              {cell}
            </div>
          );
        })}
      </div>
      <div style={{position: 'absolute', left: 76, right: 76, bottom: 186, color: palette.dim, fontSize: 30, lineHeight: 1.16, fontWeight: 800}}>
        {segment?.spokenText || page.normalizedText.subheadline}
      </div>
    </>
  );
};

const FinalFork: React.FC<SceneProps & {palette: Palette; frame: number; durationFrames: number}> = ({
  page,
  segment,
  palette,
  frame,
  durationFrames,
}) => {
  const reveal = soft(frame, [12, 56]);
  const fork = ease(frame, [46, 104]);
  const fade = 1 - ease(frame, [durationFrames - 22, durationFrames]);

  return (
    <>
      <div style={{position: 'absolute', left: 58, top: 132, right: 58, color: palette.ink, opacity: fade}}>
        <div style={{fontSize: 24, color: palette.warning, fontWeight: 900, textTransform: 'uppercase'}}>
          choose the operating system
        </div>
        <div style={{fontSize: 98, lineHeight: 0.88, fontWeight: 900, marginTop: 22, transform: `translateY(${(1 - reveal) * 42}px)`, opacity: reveal}}>
          {page.normalizedText.headline.replace(/…/g, '')}
        </div>
      </div>
      <div style={{position: 'absolute', left: 78, right: 78, top: 610, height: 530}}>
        <div style={{position: 'absolute', left: 0, top: 185, width: `${fork * 45}%`, height: 10, background: palette.hot}} />
        <div style={{position: 'absolute', right: 0, top: 185, width: `${fork * 45}%`, height: 10, background: palette.cool}} />
        <div style={{position: 'absolute', left: 0, top: 245, width: 410, padding: 30, background: palette.hot, color: '#fff', fontSize: 44, lineHeight: 0.95, fontWeight: 900, opacity: ease(frame, [68, 96])}}>
          Mãi ở giai đoạn thử nghiệm
        </div>
        <div style={{position: 'absolute', right: 0, top: 60, width: 470, padding: 34, background: palette.warning, color: '#111827', fontSize: 50, lineHeight: 0.95, fontWeight: 900, opacity: ease(frame, [86, 114])}}>
          Bước vào AI quy mô lớn
        </div>
      </div>
      <div style={{position: 'absolute', left: 76, right: 76, bottom: 188, color: palette.dim, fontSize: 31, lineHeight: 1.16, fontWeight: 800}}>
        {segment?.spokenText || page.normalizedText.subheadline}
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

  return (
    <AbsoluteFill style={{fontFamily, overflow: 'hidden'}}>
      <Backdrop palette={palette} frame={frame} durationFrames={durationFrames} mode={mode} />
      <Bug props={timeline} palette={palette} frame={frame} />

      {mode === 'experiment-graveyard' ? (
        <ExperimentGraveyard page={page} index={index} segment={segment} timeline={timeline} palette={palette} frame={frame} durationFrames={durationFrames} />
      ) : null}
      {mode === 'scale-architecture' ? (
        <ScaleArchitecture page={page} index={index} segment={segment} timeline={timeline} palette={palette} frame={frame} />
      ) : null}
      {mode === 'trust-xray' ? (
        <TrustXray page={page} index={index} segment={segment} timeline={timeline} palette={palette} frame={frame} />
      ) : null}
      {mode === 'governance-console' ? (
        <GovernanceConsole page={page} index={index} segment={segment} timeline={timeline} palette={palette} frame={frame} />
      ) : null}
      {mode === 'chaos-to-workflow' ? (
        <ChaosToWorkflow page={page} index={index} segment={segment} timeline={timeline} palette={palette} frame={frame} />
      ) : null}
      {mode === 'value-chain-radar' ? (
        <ValueChainRadar page={page} index={index} segment={segment} timeline={timeline} palette={palette} frame={frame} />
      ) : null}
      {mode === 'quality-risk' ? (
        <QualityRisk page={page} index={index} segment={segment} timeline={timeline} palette={palette} frame={frame} />
      ) : null}
      {mode === 'pillar-orbit' ? (
        <PillarOrbit page={page} index={index} segment={segment} timeline={timeline} palette={palette} frame={frame} />
      ) : null}
      {mode === 'compound-loop' ? (
        <CompoundLoop page={page} index={index} segment={segment} timeline={timeline} palette={palette} frame={frame} />
      ) : null}
      {mode === 'multiplier-matrix' ? (
        <MultiplierMatrix page={page} index={index} segment={segment} timeline={timeline} palette={palette} frame={frame} />
      ) : null}
      {mode === 'final-fork' ? (
        <FinalFork page={page} index={index} segment={segment} timeline={timeline} palette={palette} frame={frame} durationFrames={durationFrames} />
      ) : null}

      <CaptionRail
        lines={captions}
        palette={palette}
        frame={frame}
        left={mode === 'experiment-graveyard' || mode === 'multiplier-matrix'}
      />
    </AbsoluteFill>
  );
};

const AudioLayer: React.FC<{props: TimelineProps}> = ({props}) => {
  const {fps} = useVideoConfig();
  const totalFrames = msToFrames(props.totalDurationMs, fps);
  const bgRecord = props.audio?.backgroundMusic as unknown as Record<string, unknown> | undefined;
  const bgSrc = normalizeAssetPath(
    readString(bgRecord?.webSrc) ||
      readString(bgRecord?.file),
  );
  const voiceDb =
    readNumber(bgRecord?.volumeWhenVoiceDb, NaN) ||
    readNumber(bgRecord?.duck_under_voice_db, -24);
  const fadeInMs = readNumber(bgRecord?.fadeInMs, 600);
  const fadeOutMs = readNumber(bgRecord?.fadeOutMs, 900);
  const cueList = getAudioCues(props);

  const validSegments = (props.audio?.segments ?? []).filter((segment) => {
    const voiceSrc = normalizeAssetPath(segment.webSrc ?? segment.voice?.file ?? segment.ttsPath);
    return Boolean(voiceSrc);
  });

  const validCues = cueList.filter((cue) => Boolean(normalizeAssetPath(cue.webSrc ?? cue.file)));

  return (
    <>
      {bgSrc ? (
        <Audio
          src={bgSrc}
          loop
          volume={(frame) => {
            const fadeIn = ease(frame, [0, msToFrames(fadeInMs, fps)]);
            const fadeOut = 1 - ease(frame, [Math.max(0, totalFrames - msToFrames(fadeOutMs, fps)), totalFrames]);
            return dbToLinear(voiceDb) * fadeIn * fadeOut;
          }}
        />
      ) : null}

      {validSegments.map((segment, index) => {
        const voiceSrc = normalizeAssetPath(segment.webSrc ?? segment.voice?.file ?? segment.ttsPath);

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

      {validCues.map((cue) => {
        const src = normalizeAssetPath(cue.webSrc ?? cue.file);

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

export const DailyAiNewsDynamicV15: React.FC<TimelineProps> = (props) => {
  const {fps} = useVideoConfig();
  const pages = getPages(props);

  return (
    <AbsoluteFill style={{backgroundColor: '#05070b'}}>
      {pages.map((page, index) => {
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