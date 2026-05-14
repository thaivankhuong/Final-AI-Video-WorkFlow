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
import type {
  AudioCue,
  AudioSegment,
  CaptionGroup,
  RenderPlanPage,
  TimelineProps,
} from '../../types';

const clamp = (value: number, min = 0, max = 1) =>
  Math.max(min, Math.min(max, value));

const dbToLinear = (db: number) => Math.pow(10, db / 20);

const msToFrames = (ms: number, fps: number) =>
  Math.max(1, Math.round((Math.max(0, ms) / 1000) * fps));

const readRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' ? (value as Record<string, unknown>) : {};

const readString = (value: unknown, fallback = '') =>
  typeof value === 'string' && value.trim() ? value : fallback;

const readNumber = (value: unknown, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

const toAssetSrc = (src?: string | null) => {
  if (!src) return null;
  if (/^https?:\/\//i.test(src)) return src;
  return staticFile(src.replace(/\\/g, '/').replace(/^\/+/, ''));
};

const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

const splitLines = (text: string) =>
  text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

const safePoints = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    : [];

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

const lateFade = (frame: number, durationFrames: number) =>
  1 -
  interpolate(frame, [Math.max(1, durationFrames - 18), durationFrames], [0, 1], {
    easing: Easing.in(Easing.cubic),
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

const getSegmentDurationMs = (segment: AudioSegment) =>
  segment.voice?.durationMs ??
  segment.durationMs ??
  Math.max(1, (segment.endMs ?? segment.startMs + 6000) - segment.startMs - (segment.pauseAfterMs ?? 0));

const getSegmentEndMs = (segment: AudioSegment) =>
  segment.endMs ?? segment.startMs + getSegmentDurationMs(segment) + (segment.pauseAfterMs ?? 0);

const buildFallbackPage = (segment: AudioSegment, index: number): RenderPlanPage => {
  const visual = segment.visual ?? segment.pageVisuals?.[0]?.visual ?? {};
  const startMs = segment.startMs;
  const durationMs = getSegmentDurationMs(segment);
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
    startMs,
    durationMs,
    endMs: startMs + durationMs,
    motionEnergy: visual.motionEnergy ?? 'medium',
    transitionHint: visual.transitionHint,
    beats: {
      activation: {startOffsetMs: 0, endOffsetMs: Math.round(durationMs * 0.08)},
      primaryReveal: {startOffsetMs: Math.round(durationMs * 0.08), endOffsetMs: Math.round(durationMs * 0.22)},
      supportBeat: {startOffsetMs: Math.round(durationMs * 0.22), endOffsetMs: Math.round(durationMs * 0.35)},
      meaningBeat: {startOffsetMs: Math.round(durationMs * 0.35), endOffsetMs: Math.round(durationMs * 0.9)},
      exitPrep: {startOffsetMs: Math.round(durationMs * 0.9), endOffsetMs: durationMs},
    },
    normalizedText: {
      headline: visual.headlineText ?? segment.screenText ?? segment.headlineText ?? '',
      subheadline: visual.bodyText ?? segment.bodyText ?? segment.spokenText ?? '',
      supportingPoints: safePoints(visual.supportingPoints),
      keyStat: visual.keyStat ?? '',
      quoteText: visual.quoteText ?? '',
      visualEmphasis: Array.isArray(visual.visualRole) ? visual.visualRole : [],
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
  if (props.renderPlan?.pages?.length) return props.renderPlan.pages;
  return (props.scenes?.length ? props.scenes : props.audio.segments).map(buildFallbackPage);
};

const findSegment = (props: TimelineProps, sceneId: string) =>
  [...(props.scenes ?? []), ...(props.audio?.segments ?? [])].find(
    (segment: AudioSegment) => segment.sceneId === sceneId,
  );

const cueFromUnknown = (item: unknown): AudioCue | null => {
  const record = readRecord(item);
  const src =
    readString(record.file) ||
    readString(record.webSrc) ||
    readString(record.path) ||
    readString(record.src);

  if (!src) return null;

  return {
    cueId: readString(record.cueId) || readString(record.id) || src,
    type: readString(record.type, 'semantic_sfx'),
    assetId: readString(record.assetId) || readString(record.id),
    file: src,
    atMs: readNumber(record.atMs, 0),
    volumeDb: readNumber(record.volumeDb, -14),
    reason: readString(record.reason, 'scene emphasis'),
  };
};

const getAudioCues = (props: TimelineProps): AudioCue[] => {
  const fromPages = getPages(props).flatMap((page: RenderPlanPage) => page.audioCues ?? []);
  const fromSegments = (props.audio?.segments ?? []).flatMap((segment: AudioSegment) =>
    Array.isArray(segment.audio?.highlightSfx)
      ? segment.audio.highlightSfx
          .map((cue: Record<string, unknown>) => cueFromUnknown(cue))
          .filter((cue: AudioCue | null): cue is AudioCue => Boolean(cue))
      : [],
  );

  const seen = new Set<string>();
  return [...fromPages, ...fromSegments].filter((cue: AudioCue) => {
    const key = `${cue.file}-${cue.atMs}-${cue.volumeDb}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return Boolean(cue.file);
  });
};

type Theme = {
  bg: string;
  ink: string;
  muted: string;
  accent: string;
  accent2: string;
  danger: string;
  panel: string;
  line: string;
};

const THEMES: Theme[] = [
  {bg: '#05070b', ink: '#fff7ed', muted: '#facc15', accent: '#ff3b21', accent2: '#22d3ee', danger: '#fb7185', panel: 'rgba(255,247,237,0.08)', line: 'rgba(255,247,237,0.22)'},
  {bg: '#071014', ink: '#ecfeff', muted: '#67e8f9', accent: '#22d3ee', accent2: '#a3e635', danger: '#f59e0b', panel: 'rgba(236,254,255,0.08)', line: 'rgba(103,232,249,0.24)'},
  {bg: '#0d0b08', ink: '#fffaf0', muted: '#fbbf24', accent: '#f97316', accent2: '#14b8a6', danger: '#ef4444', panel: 'rgba(255,250,240,0.08)', line: 'rgba(251,191,36,0.24)'},
  {bg: '#06110d', ink: '#f0fdf4', muted: '#86efac', accent: '#22c55e', accent2: '#38bdf8', danger: '#f43f5e', panel: 'rgba(240,253,244,0.08)', line: 'rgba(134,239,172,0.24)'},
  {bg: '#090a13', ink: '#f8fafc', muted: '#c4b5fd', accent: '#8b5cf6', accent2: '#facc15', danger: '#fb7185', panel: 'rgba(248,250,252,0.08)', line: 'rgba(196,181,253,0.24)'},
];

const themeFor = (index: number) => THEMES[index % THEMES.length];

type SceneData = {
  page: RenderPlanPage;
  segment?: AudioSegment;
  index: number;
  total: number;
  durationFrames: number;
};

const TextBlock: React.FC<{
  lines: string[];
  theme: Theme;
  frame: number;
  size?: number;
  align?: React.CSSProperties['textAlign'];
}> = ({lines, theme, frame, size = 72, align = 'left'}) => (
  <div style={{textAlign: align}}>
    {lines.map((line: string, lineIndex: number) => {
      const p = ease(frame, [8 + lineIndex * 6, 28 + lineIndex * 6]);
      return (
        <div
          key={`${line}-${lineIndex}`}
          style={{
            color: lineIndex === lines.length - 1 ? theme.accent2 : theme.ink,
            fontSize: size,
            fontWeight: 950,
            lineHeight: 0.9,
            letterSpacing: 0,
            textTransform: 'uppercase',
            transform: `translateY(${(1 - p) * 34}px) scale(${0.96 + p * 0.04})`,
            opacity: p,
            textShadow: `0 0 ${28 * p}px ${theme.accent}66`,
          }}
        >
          {line}
        </div>
      );
    })}
  </div>
);

const CaptionRail: React.FC<{
  page: RenderPlanPage;
  localFrame: number;
  sceneStartMs: number;
  fps: number;
  theme: Theme;
}> = ({page, localFrame, sceneStartMs, fps, theme}) => {
  const groups: CaptionGroup[] = page.captionGroups ?? [];
  if (!groups.length) return null;

  const localMs = (localFrame / fps) * 1000;
  const activeIndex = groups.findIndex(
    (group: CaptionGroup) =>
      localMs >= group.startMs - sceneStartMs &&
      localMs < group.startMs - sceneStartMs + group.durationMs,
  );
  const points = page.normalizedText.supportingPoints.length
    ? page.normalizedText.supportingPoints
    : splitLines(page.normalizedText.headline);

  return (
    <div
      style={{
        position: 'absolute',
        left: 46,
        right: 46,
        bottom: 48,
        display: 'flex',
        gap: 8,
        alignItems: 'center',
      }}
    >
      {groups.slice(0, 8).map((group: CaptionGroup, index: number) => {
        const active = activeIndex === index;
        return (
          <div
            key={group.groupId}
            style={{
              flex: active ? 2.8 : 1,
              height: active ? 54 : 12,
              background: active ? theme.ink : theme.line,
              color: theme.bg,
              borderRadius: 3,
              overflow: 'hidden',
              display: 'flex',
              alignItems: 'center',
              padding: active ? '0 14px' : 0,
              fontSize: 18,
              fontWeight: 900,
              opacity: activeIndex < 0 || index <= activeIndex ? 1 : 0.35,
            }}
          >
            {active ? points[index % Math.max(1, points.length)] : null}
          </div>
        );
      })}
    </div>
  );
};

const Shell: React.FC<{data: SceneData; theme: Theme; children: React.ReactNode}> = ({
  data,
  theme,
  children,
}) => {
  const frame = useCurrentFrame();
  const wipe = ease(frame, [0, 20]);
  const drift = frame * (data.index % 2 === 0 ? 0.55 : -0.45);

  return (
    <AbsoluteFill
      style={{
        background: theme.bg,
        color: theme.ink,
        overflow: 'hidden',
        fontFamily: 'Inter, Arial, Helvetica, sans-serif',
        opacity: lateFade(frame, data.durationFrames),
      }}
    >
      <AbsoluteFill
        style={{
          background: `radial-gradient(circle at ${20 + data.index * 7}% 18%, ${theme.accent}42 0%, transparent 28%), radial-gradient(circle at 78% 82%, ${theme.accent2}32 0%, transparent 34%)`,
        }}
      />
      <div
        style={{
          position: 'absolute',
          inset: -80,
          opacity: 0.22,
          transform: `translateY(${drift}px) rotate(${data.index % 2 ? -2 : 2}deg)`,
          backgroundImage: `linear-gradient(${theme.line} 1px, transparent 1px), linear-gradient(90deg, ${theme.line} 1px, transparent 1px)`,
          backgroundSize: data.index % 3 === 0 ? '54px 54px' : '72px 38px',
        }}
      />
      <div
        style={{
          position: 'absolute',
          top: 26,
          left: 34,
          right: 34,
          display: 'flex',
          justifyContent: 'space-between',
          color: theme.muted,
          fontSize: 16,
          fontWeight: 900,
          textTransform: 'uppercase',
          opacity: 0.85,
        }}
      >
        <span>{String(data.index + 1).padStart(2, '0')} / {String(data.total).padStart(2, '0')}</span>
        <span>{data.page.motionEnergy || 'signal'}</span>
      </div>
      <div
        style={{
          position: 'absolute',
          top: 0,
          bottom: 0,
          left: 0,
          width: `${interpolate(wipe, [0, 1], [100, 0])}%`,
          background: theme.ink,
          opacity: 0.94,
        }}
      />
      {children}
      <CaptionRail page={data.page} localFrame={frame} sceneStartMs={data.page.startMs} fps={30} theme={theme} />
    </AbsoluteFill>
  );
};

const HookMutation: React.FC<{data: SceneData; theme: Theme}> = ({data, theme}) => {
  const frame = useCurrentFrame();
  const lines = splitLines(data.page.normalizedText.headline);
  const scan = (frame % 18) / 18;

  return (
    <Shell data={data} theme={theme}>
      <div style={{position: 'absolute', top: 120, left: -30, fontSize: 185, fontWeight: 950, lineHeight: 0.8, opacity: 0.08}}>
        xAI
      </div>
      <div style={{position: 'absolute', top: 226, left: 54, right: 54}}>
        <div style={{fontSize: 21, fontWeight: 950, color: theme.danger, marginBottom: 22, opacity: ease(frame, [0, 10])}}>
          SIGNAL NAME CHANGE
        </div>
        <TextBlock lines={lines} theme={theme} frame={frame} size={86} />
      </div>
      <div
        style={{
          position: 'absolute',
          left: 58,
          right: 58,
          top: 512,
          height: 3,
          background: theme.accent,
          transform: `scaleX(${ease(frame, [34, 58])})`,
          transformOrigin: 'left',
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: 58,
          right: 58,
          top: 546,
          fontSize: 29,
          fontWeight: 780,
          lineHeight: 1.16,
          opacity: ease(frame, [52, 86]),
        }}
      >
        {data.page.normalizedText.subheadline}
      </div>
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: `${16 + scan * 70}%`,
          height: 9,
          background: theme.ink,
          opacity: 0.16,
        }}
      />
    </Shell>
  );
};

const DispatchNotice: React.FC<{data: SceneData; theme: Theme}> = ({data, theme}) => {
  const frame = useCurrentFrame();
  const points = data.page.normalizedText.supportingPoints;

  return (
    <Shell data={data} theme={theme}>
      <div style={{position: 'absolute', left: 46, right: 46, top: 122}}>
        <div style={{fontSize: 17, fontWeight: 950, color: theme.accent2, marginBottom: 18}}>
          COMPUTE PARTNERSHIP NOTICE
        </div>
        <TextBlock lines={splitLines(data.page.normalizedText.headline)} theme={theme} frame={frame} size={62} />
      </div>
      <div style={{position: 'absolute', left: 46, right: 46, top: 372}}>
        {points.map((point: string, index: number) => {
          const p = ease(frame, [38 + index * 10, 66 + index * 10]);
          return (
            <div
              key={point}
              style={{
                height: 112,
                marginBottom: 14,
                background: index === 0 ? theme.ink : theme.panel,
                color: index === 0 ? theme.bg : theme.ink,
                outline: `2px solid ${theme.line}`,
                padding: '20px 22px',
                fontSize: 28,
                fontWeight: 900,
                display: 'flex',
                alignItems: 'center',
                transform: `translateX(${(1 - p) * (index % 2 ? 80 : -80)}px)`,
                opacity: p,
              }}
            >
              <span style={{color: index === 0 ? theme.accent : theme.accent2, marginRight: 16}}>
                {String(index + 1).padStart(2, '0')}
              </span>
              {point}
            </div>
          );
        })}
      </div>
      <div style={{position: 'absolute', left: 48, right: 48, bottom: 154, fontSize: 24, fontWeight: 740, lineHeight: 1.18, opacity: ease(frame, [84, 118])}}>
        {data.page.normalizedText.subheadline}
      </div>
    </Shell>
  );
};

const MergerGravity: React.FC<{data: SceneData; theme: Theme}> = ({data, theme}) => {
  const frame = useCurrentFrame();
  const pull = ease(frame, [26, 96]);
  const lines = splitLines(data.page.normalizedText.headline);

  return (
    <Shell data={data} theme={theme}>
      <div style={{position: 'absolute', inset: 0}}>
        <div style={{position: 'absolute', left: 70 - pull * 22, top: 220, width: 230, height: 230, borderRadius: 999, outline: `5px solid ${theme.accent}`, background: theme.panel, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 62, fontWeight: 950}}>
          xAI
        </div>
        <div style={{position: 'absolute', right: 46, top: 180, width: 310, height: 310, borderRadius: 999, outline: `5px solid ${theme.accent2}`, background: theme.ink, color: theme.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 55, fontWeight: 950}}>
          SpaceX
        </div>
        <div style={{position: 'absolute', left: 285, right: 340, top: 330, height: 8, background: theme.accent2, transform: `scaleX(${pull})`, transformOrigin: 'left'}} />
      </div>
      <div style={{position: 'absolute', left: 48, right: 48, top: 558}}>
        <TextBlock lines={lines} theme={theme} frame={frame} size={62} />
      </div>
      <div style={{position: 'absolute', left: 48, right: 48, bottom: 146, fontSize: 27, fontWeight: 760, lineHeight: 1.18, opacity: ease(frame, [88, 120])}}>
        {data.page.normalizedText.subheadline}
      </div>
    </Shell>
  );
};

const AcquisitionLedger: React.FC<{data: SceneData; theme: Theme}> = ({data, theme}) => {
  const frame = useCurrentFrame();
  const points = data.page.normalizedText.supportingPoints;

  return (
    <Shell data={data} theme={theme}>
      <div style={{position: 'absolute', left: 48, top: 126, right: 48}}>
        <div style={{fontSize: 18, color: theme.muted, fontWeight: 950, marginBottom: 20}}>EVIDENCE LEDGER</div>
        <TextBlock lines={splitLines(data.page.normalizedText.headline)} theme={theme} frame={frame} size={72} />
      </div>
      <div style={{position: 'absolute', left: 58, right: 58, top: 380, bottom: 170, outline: `3px solid ${theme.line}`, background: 'rgba(0,0,0,0.22)'}}>
        {points.map((point: string, index: number) => {
          const p = ease(frame, [42 + index * 16, 76 + index * 16]);
          return (
            <div key={point} style={{position: 'absolute', left: 0, right: 0, top: 38 + index * 118, height: 86, opacity: p}}>
              <div style={{position: 'absolute', left: 26, top: 0, width: 72, height: 72, background: index === 0 ? theme.accent : theme.panel, color: theme.ink, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 24, fontWeight: 950}}>
                OK
              </div>
              <div style={{position: 'absolute', left: 118, right: 24, top: 4, fontSize: 27, fontWeight: 900, lineHeight: 1.1}}>
                {point}
              </div>
              <div style={{position: 'absolute', left: 118, right: 24, bottom: 0, height: 2, background: theme.line, transform: `scaleX(${p})`, transformOrigin: 'left'}} />
            </div>
          );
        })}
      </div>
    </Shell>
  );
};

const CenterShift: React.FC<{data: SceneData; theme: Theme}> = ({data, theme}) => {
  const frame = useCurrentFrame();
  const shift = ease(frame, [28, 82]);

  return (
    <Shell data={data} theme={theme}>
      <div style={{position: 'absolute', inset: 0, display: 'flex'}}>
        <div style={{width: `${58 - shift * 24}%`, background: theme.panel, padding: '148px 34px'}}>
          <div style={{fontSize: 21, fontWeight: 950, color: theme.muted, marginBottom: 18}}>BEFORE</div>
          <div style={{fontSize: 52, fontWeight: 950, lineHeight: 0.94, opacity: 0.7}}>AI as a component</div>
        </div>
        <div style={{flex: 1, background: theme.ink, color: theme.bg, padding: '148px 34px'}}>
          <div style={{fontSize: 21, fontWeight: 950, color: theme.accent, marginBottom: 18}}>NOW</div>
          <div style={{fontSize: 58, fontWeight: 950, lineHeight: 0.94}}>AI at the center</div>
        </div>
      </div>
      <div style={{position: 'absolute', left: 46, right: 46, top: 492}}>
        <TextBlock lines={splitLines(data.page.normalizedText.headline)} theme={theme} frame={frame} size={62} />
      </div>
      <div style={{position: 'absolute', left: 46, right: 46, bottom: 150, fontSize: 26, fontWeight: 760, lineHeight: 1.18, opacity: ease(frame, [86, 116])}}>
        {data.page.normalizedText.subheadline}
      </div>
    </Shell>
  );
};

const NameDecoder: React.FC<{data: SceneData; theme: Theme}> = ({data, theme}) => {
  const frame = useCurrentFrame();
  const reveal = ease(frame, [36, 92]);

  return (
    <Shell data={data} theme={theme}>
      <div style={{position: 'absolute', top: 134, left: 48, right: 48, textAlign: 'center'}}>
        <div style={{fontSize: 28, fontWeight: 950, color: theme.muted, marginBottom: 30}}>NAME DECODER</div>
        <div style={{fontSize: 72, fontWeight: 950, lineHeight: 0.9, opacity: 0.42}}>xAI</div>
        <div style={{height: 88, position: 'relative'}}>
          <div style={{position: 'absolute', left: `${50 - reveal * 32}%`, right: `${50 - reveal * 32}%`, top: 39, height: 9, background: theme.accent2}} />
        </div>
        <div style={{fontSize: 82, fontWeight: 950, lineHeight: 0.9, color: theme.accent2}}>SpaceXAI</div>
      </div>
      <div style={{position: 'absolute', left: 48, right: 48, top: 545}}>
        <TextBlock lines={splitLines(data.page.normalizedText.headline)} theme={theme} frame={frame} size={58} align="center" />
      </div>
      <div style={{position: 'absolute', left: 54, right: 54, bottom: 148, textAlign: 'center', fontSize: 28, fontWeight: 760, lineHeight: 1.18, opacity: ease(frame, [82, 116])}}>
        {data.page.normalizedText.subheadline}
      </div>
    </Shell>
  );
};

const AmbitionMatrix: React.FC<{data: SceneData; theme: Theme}> = ({data, theme}) => {
  const frame = useCurrentFrame();
  const points = data.page.normalizedText.supportingPoints;

  return (
    <Shell data={data} theme={theme}>
      <div style={{position: 'absolute', left: 46, right: 46, top: 112}}>
        <TextBlock lines={splitLines(data.page.normalizedText.headline)} theme={theme} frame={frame} size={58} />
      </div>
      <div style={{position: 'absolute', left: 42, right: 42, top: 342, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14}}>
        {Array.from({length: 6}).map((_: unknown, index: number) => {
          const p = ease(frame, [32 + index * 8, 58 + index * 8]);
          const hot = index === 1 || index === 4;
          return (
            <div key={index} style={{height: 128, background: hot ? theme.accent : theme.panel, color: hot ? theme.bg : theme.ink, outline: `2px solid ${theme.line}`, padding: 18, opacity: p, transform: `scale(${0.94 + p * 0.06})`}}>
              <div style={{fontSize: 16, fontWeight: 950, color: hot ? theme.bg : theme.muted}}>IMPACT {index + 1}</div>
              <div style={{fontSize: 24, fontWeight: 920, lineHeight: 1.05, marginTop: 16}}>
                {points[index % Math.max(1, points.length)] ?? data.page.normalizedText.headline}
              </div>
            </div>
          );
        })}
      </div>
      <div style={{position: 'absolute', left: 48, right: 48, bottom: 148, fontSize: 25, fontWeight: 760, lineHeight: 1.18, opacity: ease(frame, [92, 124])}}>
        {data.page.normalizedText.subheadline}
      </div>
    </Shell>
  );
};

const RocketSatellite: React.FC<{data: SceneData; theme: Theme}> = ({data, theme}) => {
  const frame = useCurrentFrame();
  const travel = ease(frame, [24, 118]);

  return (
    <Shell data={data} theme={theme}>
      <div style={{position: 'absolute', left: 54, right: 54, top: 110}}>
        <TextBlock lines={splitLines(data.page.normalizedText.headline)} theme={theme} frame={frame} size={62} />
      </div>
      <div style={{position: 'absolute', left: 80, right: 80, top: 376, height: 420}}>
        <div style={{position: 'absolute', left: 20, bottom: 20, fontSize: 90, fontWeight: 950, transform: `translate(${travel * 250}px, ${-travel * 210}px) rotate(-18deg)`, color: theme.ink}}>
          AI
        </div>
        <div style={{position: 'absolute', right: 12, top: 8, width: 154, height: 154, borderRadius: 999, outline: `5px solid ${theme.accent2}`, background: theme.panel}} />
        <div style={{position: 'absolute', left: 82, right: 104, bottom: 108, height: 7, background: theme.accent, transform: `scaleX(${travel})`, transformOrigin: 'left rotate(-28deg)'}} />
        <div style={{position: 'absolute', left: 0, bottom: 0, width: 120, height: 220, background: theme.ink, clipPath: 'polygon(50% 0, 100% 100%, 0 100%)'}} />
      </div>
      <div style={{position: 'absolute', left: 52, right: 52, bottom: 142, fontSize: 26, fontWeight: 760, lineHeight: 1.18, opacity: ease(frame, [72, 104])}}>
        {data.page.normalizedText.subheadline}
      </div>
    </Shell>
  );
};

const MarketHeat: React.FC<{data: SceneData; theme: Theme}> = ({data, theme}) => {
  const frame = useCurrentFrame();

  return (
    <Shell data={data} theme={theme}>
      <div style={{position: 'absolute', left: 40, right: 40, top: 112, textAlign: 'center'}}>
        <TextBlock lines={splitLines(data.page.normalizedText.headline)} theme={theme} frame={frame} size={70} align="center" />
      </div>
      <div style={{position: 'absolute', left: 44, right: 44, top: 374, height: 250, display: 'flex', alignItems: 'flex-end', gap: 10}}>
        {Array.from({length: 13}).map((_: unknown, index: number) => {
          const p = ease(frame, [26 + index * 5, 56 + index * 5]);
          const h = 44 + ((index * 37) % 150);
          return (
            <div key={index} style={{flex: 1, height: h * p, background: index > 8 ? theme.danger : theme.accent, opacity: 0.88}} />
          );
        })}
      </div>
      <div style={{position: 'absolute', left: 52, right: 52, top: 666, fontSize: 31, fontWeight: 900, lineHeight: 1.1, color: theme.accent2, opacity: ease(frame, [78, 108])}}>
        {data.page.normalizedText.supportingPoints[1] ?? data.page.normalizedText.subheadline}
      </div>
      <div style={{position: 'absolute', left: 52, right: 52, bottom: 146, fontSize: 25, fontWeight: 760, lineHeight: 1.18, opacity: ease(frame, [92, 124])}}>
        {data.page.normalizedText.subheadline}
      </div>
    </Shell>
  );
};

const SpaceHorizon: React.FC<{data: SceneData; theme: Theme}> = ({data, theme}) => {
  const frame = useCurrentFrame();
  const rise = ease(frame, [36, 120]);

  return (
    <Shell data={data} theme={theme}>
      <div style={{position: 'absolute', left: 44, right: 44, top: 122, textAlign: 'center'}}>
        <TextBlock lines={splitLines(data.page.normalizedText.headline)} theme={theme} frame={frame} size={66} align="center" />
      </div>
      <div style={{position: 'absolute', left: -120, right: -120, bottom: -260, height: 520, borderRadius: '50% 50% 0 0', background: theme.ink, opacity: 0.95, transform: `translateY(${(1 - rise) * 90}px)`}} />
      <div style={{position: 'absolute', left: 112, right: 112, bottom: 250, height: 4, background: `linear-gradient(90deg, transparent, ${theme.accent2}, transparent)`, opacity: ease(frame, [80, 120])}} />
      <div style={{position: 'absolute', left: 52, right: 52, top: 390, textAlign: 'center', fontSize: 29, fontWeight: 760, lineHeight: 1.2, opacity: ease(frame, [70, 104])}}>
        {data.page.normalizedText.subheadline}
      </div>
    </Shell>
  );
};

const SceneDirector: React.FC<SceneData> = (data) => {
  const theme = themeFor(data.index);
  const text = normalize(`${data.page.pageType} ${data.page.sourceSceneId} ${data.page.normalizedText.headline}`);

  if (data.index === 0 || text.includes('doi ten')) return <HookMutation data={data} theme={theme} />;
  if (text.includes('anthropic') || data.page.sourceSceneId.endsWith('002')) return <DispatchNotice data={data} theme={theme} />;
  if (text.includes('sap nhap') || data.page.sourceSceneId.endsWith('003')) return <MergerGravity data={data} theme={theme} />;
  if (text.includes('thau') || data.page.sourceSceneId.endsWith('004')) return <AcquisitionLedger data={data} theme={theme} />;
  if (text.includes('trung tam') || data.page.pageType === 'comparison_split') return <CenterShift data={data} theme={theme} />;
  if (text.includes('ten moi') || data.page.sourceSceneId.endsWith('006')) return <NameDecoder data={data} theme={theme} />;
  if (text.includes('tham vong') || data.page.pageType === 'impact_matrix') return <AmbitionMatrix data={data} theme={theme} />;
  if (text.includes('ten lua') || text.includes('ve tinh') || data.page.sourceSceneId.endsWith('008')) return <RocketSatellite data={data} theme={theme} />;
  if (text.includes('thi truong') || data.page.sourceSceneId.endsWith('009')) return <MarketHeat data={data} theme={theme} />;
  return <SpaceHorizon data={data} theme={theme} />;
};

const VoiceAudio: React.FC<{propsData: TimelineProps; fps: number}> = ({propsData, fps}) => {
  const segments: AudioSegment[] = propsData.audio?.segments ?? [];
  return (
    <>
      {segments.map((segment: AudioSegment, index: number) => {
        const src = toAssetSrc(segment.voice?.file ?? segment.webSrc ?? segment.ttsPath);
        if (!src) return null;

        return (
          <Sequence
            key={`${segment.sceneId ?? index}-voice`}
            from={msToFrames(segment.startMs, fps)}
            durationInFrames={msToFrames(getSegmentDurationMs(segment), fps)}
            premountFor={fps}
          >
            <Audio src={src} volume={1} />
          </Sequence>
        );
      })}
    </>
  );
};

const MusicBed: React.FC<{propsData: TimelineProps}> = ({propsData}) => {
  const music = readRecord(propsData.audio?.backgroundMusic);
  const src = toAssetSrc(readString(music.file) || readString(music.webSrc));
  if (!src) return null;

  const voiceDb =
    readNumber(music.volumeWhenVoiceDb, NaN) ||
    readNumber(music.duck_under_voice_db, NaN) ||
    readNumber(music.recommended_volume_db, -24);

  return <Audio src={src} loop volume={dbToLinear(Number.isFinite(voiceDb) ? voiceDb : -24)} />;
};

const SfxLayer: React.FC<{propsData: TimelineProps; fps: number}> = ({propsData, fps}) => {
  const cues = getAudioCues(propsData);
  return (
    <>
      {cues.map((cue: AudioCue, index: number) => {
        const src = toAssetSrc(cue.file);
        if (!src) return null;

        return (
          <Sequence
            key={`${cue.cueId}-${index}`}
            from={msToFrames(cue.atMs, fps)}
            durationInFrames={Math.round(4 * fps)}
            premountFor={fps}
          >
            <Audio src={src} volume={dbToLinear(cue.volumeDb)} />
          </Sequence>
        );
      })}
    </>
  );
};

export const DailyAiNewsDynamicV7: React.FC<TimelineProps> = (props) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const pages = getPages(props);
  const totalMs =
    props.totalDurationMs ??
    props.renderPlan?.video?.totalDurationMs ??
    Math.max(...(props.audio?.segments ?? []).map((segment: AudioSegment) => getSegmentEndMs(segment)), 0);

  return (
    <AbsoluteFill style={{backgroundColor: '#05070b'}}>
      <MusicBed propsData={props} />
      <VoiceAudio propsData={props} fps={fps} />
      <SfxLayer propsData={props} fps={fps} />

      {pages.map((page: RenderPlanPage, index: number) => {
        const from = msToFrames(page.startMs, fps);
        const durationFrames = msToFrames(Math.max(1, page.endMs - page.startMs), fps);
        const segment = findSegment(props, page.sourceSceneId);

        return (
          <Sequence
            key={`${page.pageId}-${index}`}
            from={from}
            durationInFrames={durationFrames}
            premountFor={fps}
          >
            <SceneDirector
              page={page}
              segment={segment}
              index={index}
              total={pages.length}
              durationFrames={durationFrames}
            />
          </Sequence>
        );
      })}

      <div
        style={{
          position: 'absolute',
          left: 0,
          bottom: 0,
          height: 4,
          width: `${clamp((frame / msToFrames(totalMs, fps)) * 100, 0, 100)}%`,
          background: 'linear-gradient(90deg, #fff7ed, #22d3ee, #facc15)',
          opacity: 0.72,
        }}
      />
    </AbsoluteFill>
  );
};