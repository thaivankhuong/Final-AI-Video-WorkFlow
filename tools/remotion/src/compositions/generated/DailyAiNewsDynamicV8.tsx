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
import type {AudioCue, AudioSegment, RenderPlanPage, TimelineProps} from '../../types';

const {fontFamily: beVietnamFontFamily} = loadFont('normal', {
  weights: ['400', '700', '900'],
  subsets: ['latin', 'vietnamese'],
});

const DISPLAY_FONT_FAMILY = beVietnamFontFamily;

const dbToLinear = (db: number) => Math.pow(10, db / 20);
const clamp = (value: number, min = 0, max = 1) => Math.max(min, Math.min(max, value));
const msToFrames = (ms: number, fps: number) => Math.max(1, Math.round((Math.max(0, ms) / 1000) * fps));

const assetSrc = (src?: string | null) => {
  if (!src) return null;
  if (/^https?:\/\//i.test(src)) return src;
  return staticFile(src.replace(/\\/g, '/').replace(/^\/+/, ''));
};

const readString = (value: unknown, fallback = '') =>
  typeof value === 'string' && value.trim().length > 0 ? value : fallback;

const readNumber = (value: unknown, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

const safeList = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    : [];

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

const ease = (frame: number, range: [number, number], output: [number, number] = [0, 1]) =>
  interpolate(frame, range, output, {
    easing: Easing.bezier(0.16, 1, 0.3, 1),
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

const editorialEase = (frame: number, range: [number, number], output: [number, number] = [0, 1]) =>
  interpolate(frame, range, output, {
    easing: Easing.bezier(0.45, 0, 0.55, 1),
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

const exitFade = (frame: number, durationFrames: number) =>
  1 - ease(frame, [Math.max(1, durationFrames - 18), durationFrames], [0, 1]);

const segmentDurationMs = (segment: AudioSegment) =>
  segment.voice?.durationMs ??
  segment.durationMs ??
  Math.max(1, (segment.endMs ?? segment.startMs + 6000) - segment.startMs - (segment.pauseAfterMs ?? 0));

const segmentEndMs = (segment: AudioSegment) =>
  segment.endMs ?? segment.startMs + segmentDurationMs(segment) + (segment.pauseAfterMs ?? 0);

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
      subheadline: visual.bodyText ?? segment.bodyText ?? segment.spokenText ?? '',
      supportingPoints: safeList(visual.supportingPoints),
      keyStat: visual.keyStat ?? '',
      quoteText: visual.quoteText ?? '',
      visualEmphasis: safeList(visual.visualRole),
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
  if (props.renderPlan?.pages?.length) return props.renderPlan.pages;
  const scenes = props.scenes?.length ? props.scenes : props.audio.segments;
  return scenes.map(fallbackPage);
};

const findSegment = (props: TimelineProps, page: RenderPlanPage) =>
  [...(props.scenes ?? []), ...(props.audio?.segments ?? [])].find(
    (segment) => segment.sceneId === page.sourceSceneId,
  );

const cueFromUnknown = (item: unknown): AudioCue | null => {
  if (!item || typeof item !== 'object') return null;
  const record = item as Record<string, unknown>;
  const file =
    readString(record.file) || readString(record.webSrc) || readString(record.path) || readString(record.src);
  if (!file) return null;

  return {
    cueId: readString(record.cueId) || readString(record.id) || file,
    type: readString(record.type, 'semantic_sfx'),
    assetId: readString(record.assetId) || readString(record.id),
    file,
    atMs: readNumber(record.atMs, 0),
    volumeDb: readNumber(record.volumeDb, -14),
    reason: readString(record.reason, 'scene emphasis'),
  };
};

const getAudioCues = (props: TimelineProps) => {
  const fromPages = getPages(props).flatMap((page) => page.audioCues ?? []);
  const fromSegments = (props.audio?.segments ?? []).flatMap((segment) => {
    const direct = Array.isArray(segment.audio?.highlightSfx) ? segment.audio.highlightSfx : [];
    const sfx = Array.isArray(segment.sfx) ? segment.sfx : [];
    return [...direct, ...sfx].map(cueFromUnknown).filter((cue): cue is AudioCue => Boolean(cue));
  });

  const seen = new Set<string>();
  return [...fromPages, ...fromSegments].filter((cue) => {
    const key = `${cue.file}-${cue.atMs}-${cue.volumeDb}`;
    if (!cue.file || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

type Palette = {
  bg: string;
  ink: string;
  muted: string;
  line: string;
  panel: string;
  hot: string;
  cool: string;
  warning: string;
};

const palettes: Palette[] = [
  {bg: '#050609', ink: '#fff7ed', muted: '#fed7aa', line: 'rgba(255,247,237,0.26)', panel: 'rgba(255,247,237,0.08)', hot: '#ff3b21', cool: '#22d3ee', warning: '#facc15'},
  {bg: '#071014', ink: '#ecfeff', muted: '#a5f3fc', line: 'rgba(165,243,252,0.24)', panel: 'rgba(236,254,255,0.08)', hot: '#f97316', cool: '#22d3ee', warning: '#a3e635'},
  {bg: '#10090b', ink: '#fff1f2', muted: '#fecdd3', line: 'rgba(254,205,211,0.24)', panel: 'rgba(255,241,242,0.08)', hot: '#fb7185', cool: '#38bdf8', warning: '#fbbf24'},
  {bg: '#06110d', ink: '#f0fdf4', muted: '#bbf7d0', line: 'rgba(187,247,208,0.24)', panel: 'rgba(240,253,244,0.08)', hot: '#f59e0b', cool: '#22c55e', warning: '#38bdf8'},
  {bg: '#090a13', ink: '#f8fafc', muted: '#ddd6fe', line: 'rgba(221,214,254,0.24)', panel: 'rgba(248,250,252,0.08)', hot: '#8b5cf6', cool: '#7dd3fc', warning: '#facc15'},
];

const paletteFor = (index: number) => palettes[index % palettes.length];

type SceneMode =
  | 'rename-shock'
  | 'disclosure-brief'
  | 'absorption'
  | 'dossier'
  | 'center-shift'
  | 'name-decoder'
  | 'ambition-matrix'
  | 'orbit-system'
  | 'market-heat'
  | 'cosmic-afterimage';

const modeFor = (page: RenderPlanPage, index: number): SceneMode => {
  const text = normalize(
    `${page.pageType} ${page.mediaStrategy ?? ''} ${page.normalizedText.headline} ${page.normalizedText.subheadline}`,
  );

  if (index === 0 || text.includes('doi ten')) return 'rename-shock';
  if (text.includes('anthropic') || text.includes('cong bo')) return 'disclosure-brief';
  if (text.includes('sap nhap') || text.includes('khong con ton tai')) return 'absorption';
  if (text.includes('thau tom')) return 'dossier';
  if (text.includes('trung tam') || text.includes('manh ghep')) return 'center-shift';
  if (text.includes('phan anh thuc te') || text.includes('cai ten')) return 'name-decoder';
  if (text.includes('tham vong')) return 'ambition-matrix';
  if (text.includes('ten lua') || text.includes('ve tinh')) return 'orbit-system';
  if (text.includes('thi truong') || text.includes('nong')) return 'market-heat';
  return 'cosmic-afterimage';
};

const getText = (page: RenderPlanPage, segment?: AudioSegment) => {
  const visual = segment?.visual ?? {};
  const headline =
    page.normalizedText.headline ||
    visual.headlineText ||
    segment?.screenText ||
    segment?.headlineText ||
    'Daily AI News';
  const body =
    page.normalizedText.subheadline ||
    visual.bodyText ||
    segment?.bodyText ||
    segment?.spokenText ||
    '';
  const points =
    page.normalizedText.supportingPoints.length > 0
      ? page.normalizedText.supportingPoints
      : safeList(visual.supportingPoints).length > 0
        ? safeList(visual.supportingPoints)
        : [headline];

  return {headline, lines: splitLines(headline), body, points};
};

const FrameGrid: React.FC<{palette: Palette; frame: number; mode: SceneMode}> = ({palette, frame, mode}) => {
  const drift = frame * (mode === 'orbit-system' ? 0.7 : 0.35);
  return (
    <AbsoluteFill style={{backgroundColor: palette.bg, overflow: 'hidden'}}>
      <div
        style={{
          position: 'absolute',
          inset: -160,
          background:
            mode === 'market-heat'
              ? `radial-gradient(circle at 50% 20%, ${palette.hot}55, transparent 24%), radial-gradient(circle at 18% 82%, ${palette.warning}44, transparent 25%), linear-gradient(160deg, ${palette.bg}, #200b0b 60%, #070707)`
              : mode === 'cosmic-afterimage'
                ? `radial-gradient(circle at 50% 18%, ${palette.cool}55, transparent 18%), radial-gradient(circle at 50% 92%, ${palette.hot}33, transparent 26%), linear-gradient(180deg, #030712, ${palette.bg})`
                : `radial-gradient(circle at 18% 18%, ${palette.hot}44, transparent 22%), radial-gradient(circle at 82% 78%, ${palette.cool}3d, transparent 28%), linear-gradient(145deg, ${palette.bg}, #101827)`,
          transform: `translate3d(${Math.sin(frame / 41) * 20}px, ${Math.cos(frame / 53) * 18}px, 0) scale(1.08)`,
        }}
      />
      <div
        style={{
          position: 'absolute',
          inset: 0,
          opacity: 0.3,
          backgroundImage: `linear-gradient(${palette.line} 1px, transparent 1px), linear-gradient(90deg, ${palette.line} 1px, transparent 1px)`,
          backgroundSize: mode === 'disclosure-brief' ? '54px 54px' : '82px 82px',
          transform: `translateY(${drift % 82}px)`,
        }}
      />
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'linear-gradient(180deg, rgba(0,0,0,0.38), transparent 26%, transparent 72%, rgba(0,0,0,0.58))',
        }}
      />
    </AbsoluteFill>
  );
};

const TextLines: React.FC<{
  lines: string[];
  palette: Palette;
  frame: number;
  size: number;
  delay?: number;
  align?: React.CSSProperties['textAlign'];
  uppercase?: boolean;
}> = ({lines, palette, frame, size, delay = 0, align = 'left', uppercase = false}) => (
  <div style={{display: 'flex', flexDirection: 'column', gap: 8, textAlign: align}}>
    {lines.map((line, lineIndex) => {
      const p = ease(frame - delay - lineIndex * 7, [0, 22]);
      return (
        <div
          key={`${line}-${lineIndex}`}
          style={{
            color: palette.ink,
            fontFamily: DISPLAY_FONT_FAMILY,
            fontSize: size,
            fontWeight: 950,
            lineHeight: 0.92,
            letterSpacing: 0,
            textTransform: uppercase ? 'uppercase' : 'none',
            opacity: p,
            transform: `translate3d(${(1 - p) * -42}px, ${(1 - p) * 20}px, 0)`,
            textShadow: `0 0 32px ${palette.hot}66`,
          }}
        >
          {line}
        </div>
      );
    })}
  </div>
);

const CaptionRail: React.FC<{page: RenderPlanPage; points: string[]; palette: Palette}> = ({page, points, palette}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const localMs = (frame / fps) * 1000;
  const active =
    page.captionGroups.find((group) => {
      const start = group.startMs - page.startMs;
      return localMs >= start && localMs < start + group.durationMs;
    }) ?? null;
  const index = active?.phraseIndex ?? Math.min(points.length - 1, Math.floor((localMs / Math.max(1, page.durationMs)) * points.length));
  const text = points[index % Math.max(1, points.length)] ?? page.normalizedText.headline;
  const p = active ? ease(localMs, [active.startMs - page.startMs, active.startMs - page.startMs + 140]) : 1;

  return (
    <div
      style={{
        position: 'absolute',
        left: 54,
        right: 54,
        bottom: 48,
        minHeight: 76,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px 22px',
        background: 'rgba(0,0,0,0.52)',
        outline: `1px solid ${palette.line}`,
        boxShadow: `0 0 34px ${palette.cool}22`,
        opacity: p,
        transform: `translateY(${(1 - p) * 18}px)`,
      }}
    >
      <div
        style={{
          color: palette.ink,
          fontFamily: DISPLAY_FONT_FAMILY,
          fontSize: 32,
          lineHeight: 1.06,
          fontWeight: 850,
          textAlign: 'center',
        }}
      >
        {text}
      </div>
    </div>
  );
};

const SignalFlash: React.FC<{page: RenderPlanPage; palette: Palette}> = ({page, palette}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const localMs = (frame / fps) * 1000;
  const transitionMs = page.transition?.startOffsetMs ?? page.durationMs - 420;
  const flash = ease(localMs, [transitionMs, transitionMs + 90], [0, 1]) - ease(localMs, [transitionMs + 90, transitionMs + 330], [0, 1]);
  const initial = 1 - ease(frame, [0, 10], [0, 1]);

  return (
    <>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: palette.ink,
          opacity: Math.max(flash, initial * 0.6) * 0.72,
          mixBlendMode: 'screen',
        }}
      />
      <div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundImage: `repeating-linear-gradient(0deg, transparent 0, transparent 9px, ${palette.ink} 10px, transparent 11px)`,
          opacity: (flash + initial) * 0.25,
        }}
      />
    </>
  );
};

type SceneProps = {
  page: RenderPlanPage;
  segment?: AudioSegment;
  index: number;
  total: number;
  durationFrames: number;
};

const RenameShock: React.FC<SceneProps & {palette: Palette}> = ({page, segment, durationFrames, palette}) => {
  const frame = useCurrentFrame();
  const text = getText(page, segment);
  const blast = ease(frame, [0, 18]);
  const second = ease(frame, [22, 45]);
  const pulse = 1 + Math.sin(frame / 3) * 0.015;

  return (
    <AbsoluteFill style={{opacity: exitFade(frame, durationFrames)}}>
      <FrameGrid palette={palette} frame={frame} mode="rename-shock" />
      <div
        style={{
          position: 'absolute',
          top: 90,
          left: 54,
          right: 54,
          color: palette.warning,
          fontFamily: DISPLAY_FONT_FAMILY,
          fontSize: 28,
          fontWeight: 900,
          textTransform: 'uppercase',
        }}
      >
        official-name signal detected
      </div>
      <div
        style={{
          position: 'absolute',
          left: 42,
          right: 42,
          top: 195,
          transform: `scale(${pulse}) translateY(${(1 - blast) * 36}px)`,
          opacity: blast,
        }}
      >
        <TextLines lines={text.lines} palette={palette} frame={frame} size={92} uppercase />
      </div>
      <div
        style={{
          position: 'absolute',
          left: 56,
          right: 56,
          top: 520,
          height: 152,
          outline: `2px solid ${palette.hot}`,
          background: `linear-gradient(90deg, ${palette.hot}22, transparent)`,
          overflow: 'hidden',
          opacity: second,
        }}
      >
        <div
          style={{
            position: 'absolute',
            inset: 0,
            width: `${30 + second * 70}%`,
            background: `${palette.hot}26`,
          }}
        />
        <div
          style={{
            position: 'absolute',
            left: 28,
            top: 22,
            color: palette.ink,
            fontFamily: DISPLAY_FONT_FAMILY,
            fontSize: 42,
            fontWeight: 950,
          }}
        >
          xAI
        </div>
        <div
          style={{
            position: 'absolute',
            right: 28,
            bottom: 20,
            color: palette.cool,
            fontFamily: DISPLAY_FONT_FAMILY,
            fontSize: 50,
            fontWeight: 950,
          }}
        >
          SpaceXAI
        </div>
      </div>
      <div
        style={{
          position: 'absolute',
          left: 56,
          right: 56,
          top: 720,
          color: palette.muted,
          fontFamily: DISPLAY_FONT_FAMILY,
          fontSize: 31,
          lineHeight: 1.18,
          fontWeight: 760,
          opacity: ease(frame, [42, 70]),
        }}
      >
        {text.body}
      </div>
      <CaptionRail page={page} points={text.points} palette={palette} />
      <SignalFlash page={page} palette={palette} />
    </AbsoluteFill>
  );
};

const DisclosureBrief: React.FC<SceneProps & {palette: Palette}> = ({page, segment, durationFrames, palette}) => {
  const frame = useCurrentFrame();
  const text = getText(page, segment);
  const scan = ease(frame, [5, 38]);
  const bodyP = ease(frame, [36, 70]);

  return (
    <AbsoluteFill style={{opacity: exitFade(frame, durationFrames)}}>
      <FrameGrid palette={palette} frame={frame} mode="disclosure-brief" />
      <div
        style={{
          position: 'absolute',
          top: 68,
          left: 44,
          right: 44,
          height: 84,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          color: palette.muted,
          fontFamily: DISPLAY_FONT_FAMILY,
          fontSize: 24,
          fontWeight: 850,
          textTransform: 'uppercase',
          outline: `1px solid ${palette.line}`,
          padding: '0 22px',
          background: 'rgba(0,0,0,0.28)',
        }}
      >
        <span>compute partnership</span>
        <span>anthropic memo</span>
      </div>
      <div
        style={{
          position: 'absolute',
          left: 48,
          right: 48,
          top: 205,
          bottom: 230,
          outline: `1px solid ${palette.line}`,
          background: 'rgba(0,0,0,0.34)',
        }}
      >
        <div
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: `${scan * 78}%`,
            width: 5,
            background: palette.cool,
            boxShadow: `0 0 28px ${palette.cool}`,
          }}
        />
        <div style={{position: 'absolute', top: 54, left: 34, right: 34}}>
          <TextLines lines={text.lines} palette={palette} frame={frame} size={66} />
        </div>
        <div
          style={{
            position: 'absolute',
            left: 36,
            right: 36,
            bottom: 42,
            color: palette.ink,
            fontFamily: DISPLAY_FONT_FAMILY,
            fontSize: 31,
            lineHeight: 1.2,
            fontWeight: 720,
            opacity: bodyP,
          }}
        >
          {text.body}
        </div>
        {text.points.slice(0, 3).map((point, pointIndex) => {
          const p = ease(frame, [64 + pointIndex * 12, 86 + pointIndex * 12]);
          return (
            <div
              key={point}
              style={{
                position: 'absolute',
                left: 36,
                top: 300 + pointIndex * 76,
                color: pointIndex === 0 ? palette.warning : palette.muted,
                fontFamily: DISPLAY_FONT_FAMILY,
                fontSize: 27,
                fontWeight: 850,
                opacity: p,
                transform: `translateX(${(1 - p) * 34}px)`,
              }}
            >
              {String(pointIndex + 1).padStart(2, '0')} / {point}
            </div>
          );
        })}
      </div>
      <CaptionRail page={page} points={text.points} palette={palette} />
      <SignalFlash page={page} palette={palette} />
    </AbsoluteFill>
  );
};

const Absorption: React.FC<SceneProps & {palette: Palette}> = ({page, segment, durationFrames, palette}) => {
  const frame = useCurrentFrame();
  const text = getText(page, segment);
  const left = ease(frame, [0, 36]);
  const merge = editorialEase(frame, [42, 95]);
  const lock = ease(frame, [78, 110]);

  return (
    <AbsoluteFill style={{opacity: exitFade(frame, durationFrames)}}>
      <FrameGrid palette={palette} frame={frame} mode="absorption" />
      <div style={{position: 'absolute', top: 94, left: 54, right: 54}}>
        <TextLines lines={text.lines} palette={palette} frame={frame} size={72} />
      </div>
      <div
        style={{
          position: 'absolute',
          left: 70 + merge * 92,
          top: 410,
          width: 280,
          height: 280,
          outline: `3px solid ${palette.hot}`,
          background: `${palette.hot}1a`,
          opacity: left,
          transform: `rotate(${merge * 22}deg)`,
        }}
      >
        <div style={{padding: 24, color: palette.ink, fontSize: 54, fontWeight: 950, fontFamily: 'Arial'}}>
          xAI
        </div>
      </div>
      <div
        style={{
          position: 'absolute',
          right: 70 - merge * 92,
          top: 388,
          width: 355,
          height: 355,
          outline: `3px solid ${palette.cool}`,
          background: `${palette.cool}1a`,
          opacity: ease(frame, [15, 48]),
          transform: `rotate(${-merge * 10}deg) scale(${1 + merge * 0.12})`,
        }}
      >
        <div style={{position: 'absolute', right: 24, bottom: 24, color: palette.cool, fontSize: 47, fontWeight: 950, fontFamily: 'Arial'}}>
          SpaceX
        </div>
      </div>
      <div
        style={{
          position: 'absolute',
          left: 86,
          right: 86,
          top: 750,
          color: palette.warning,
          fontFamily: DISPLAY_FONT_FAMILY,
          fontSize: 42,
          fontWeight: 950,
          textAlign: 'center',
          opacity: lock,
          transform: `scale(${0.92 + lock * 0.08})`,
        }}
      >
        {'riêng biệt -> hợp nhất'}
      </div>
      <div
        style={{
          position: 'absolute',
          left: 70,
          right: 70,
          top: 835,
          color: palette.ink,
          fontSize: 29,
          lineHeight: 1.18,
          fontWeight: 720,
          fontFamily: DISPLAY_FONT_FAMILY,
          textAlign: 'center',
          opacity: lock,
        }}
      >
        {text.body}
      </div>
      <CaptionRail page={page} points={text.points} palette={palette} />
      <SignalFlash page={page} palette={palette} />
    </AbsoluteFill>
  );
};

const Dossier: React.FC<SceneProps & {palette: Palette}> = ({page, segment, durationFrames, palette}) => {
  const frame = useCurrentFrame();
  const text = getText(page, segment);
  const stamp = ease(frame, [50, 72]);

  return (
    <AbsoluteFill style={{opacity: exitFade(frame, durationFrames)}}>
      <FrameGrid palette={palette} frame={frame} mode="dossier" />
      <div
        style={{
          position: 'absolute',
          top: 72,
          left: 48,
          right: 48,
          color: palette.warning,
          fontSize: 26,
          fontWeight: 900,
          fontFamily: DISPLAY_FONT_FAMILY,
          textTransform: 'uppercase',
        }}
      >
        acquisition context
      </div>
      {[0, 1, 2].map((card) => {
        const p = ease(frame, [card * 12, card * 12 + 30]);
        return (
          <div
            key={card}
            style={{
              position: 'absolute',
              left: 60 + card * 22,
              right: 60 - card * 22,
              top: 170 + card * 126,
              height: 170,
              background: palette.panel,
              outline: `1px solid ${palette.line}`,
              transform: `translateY(${(1 - p) * 38}px) rotate(${(card - 1) * 1.8}deg)`,
              opacity: p,
            }}
          >
            <div style={{padding: 24, color: card === 0 ? palette.ink : palette.muted, fontSize: card === 0 ? 52 : 31, fontWeight: 930, fontFamily: DISPLAY_FONT_FAMILY, lineHeight: 1}}>
              {card === 0 ? text.headline.replace('\n', ' ') : text.points[card] ?? text.body}
            </div>
          </div>
        );
      })}
      <div
        style={{
          position: 'absolute',
          top: 520,
          left: 100,
          width: 460,
          height: 160,
          outline: `5px solid ${palette.hot}`,
          color: palette.hot,
          fontFamily: DISPLAY_FONT_FAMILY,
          fontSize: 54,
          fontWeight: 950,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          textTransform: 'uppercase',
          opacity: stamp,
          transform: `rotate(-9deg) scale(${1.35 - stamp * 0.35})`,
        }}
      >
        absorbed
      </div>
      <div
        style={{
          position: 'absolute',
          left: 60,
          right: 60,
          bottom: 170,
          color: palette.ink,
          fontSize: 30,
          lineHeight: 1.16,
          fontFamily: DISPLAY_FONT_FAMILY,
          fontWeight: 720,
          opacity: ease(frame, [72, 100]),
        }}
      >
        {text.body}
      </div>
      <CaptionRail page={page} points={text.points} palette={palette} />
      <SignalFlash page={page} palette={palette} />
    </AbsoluteFill>
  );
};

const CenterShift: React.FC<SceneProps & {palette: Palette}> = ({page, segment, durationFrames, palette}) => {
  const frame = useCurrentFrame();
  const text = getText(page, segment);
  const shift = editorialEase(frame, [20, 86]);

  return (
    <AbsoluteFill style={{opacity: exitFade(frame, durationFrames)}}>
      <FrameGrid palette={palette} frame={frame} mode="center-shift" />
      <div style={{position: 'absolute', top: 86, left: 54, right: 54}}>
        <TextLines lines={text.lines} palette={palette} frame={frame} size={64} />
      </div>
      <div
        style={{
          position: 'absolute',
          left: 76,
          right: 76,
          top: 360,
          height: 360,
        }}
      >
        <div
          style={{
            position: 'absolute',
            left: `${8 + shift * 34}%`,
            top: `${30 - shift * 10}%`,
            width: 155,
            height: 155,
            background: `${palette.hot}30`,
            outline: `2px solid ${palette.hot}`,
            color: palette.ink,
            fontFamily: DISPLAY_FONT_FAMILY,
            fontSize: 32,
            fontWeight: 900,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            transform: `scale(${1 - shift * 0.18})`,
          }}
        >
          máº£nh ghÃ©p
        </div>
        <div
          style={{
            position: 'absolute',
            left: `${35 - shift * 12}%`,
            top: `${18 + shift * 8}%`,
            width: 245 + shift * 110,
            height: 245 + shift * 110,
            borderRadius: '50%',
            background: `radial-gradient(circle, ${palette.cool}44, transparent 68%)`,
            outline: `3px solid ${palette.cool}`,
            color: palette.ink,
            fontFamily: DISPLAY_FONT_FAMILY,
            fontSize: 50,
            fontWeight: 950,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: `0 0 70px ${palette.cool}55`,
          }}
        >
          AI
        </div>
      </div>
      <div
        style={{
          position: 'absolute',
          left: 64,
          right: 64,
          bottom: 170,
          color: palette.muted,
          fontSize: 31,
          fontWeight: 750,
          lineHeight: 1.17,
          fontFamily: DISPLAY_FONT_FAMILY,
          opacity: ease(frame, [68, 96]),
        }}
      >
        {text.body}
      </div>
      <CaptionRail page={page} points={text.points} palette={palette} />
      <SignalFlash page={page} palette={palette} />
    </AbsoluteFill>
  );
};

const NameDecoder: React.FC<SceneProps & {palette: Palette}> = ({page, segment, durationFrames, palette}) => {
  const frame = useCurrentFrame();
  const text = getText(page, segment);
  const letters = ['S', 'p', 'a', 'c', 'e', 'X', 'A', 'I'];

  return (
    <AbsoluteFill style={{opacity: exitFade(frame, durationFrames)}}>
      <FrameGrid palette={palette} frame={frame} mode="name-decoder" />
      <div
        style={{
          position: 'absolute',
          top: 82,
          left: 54,
          right: 54,
          color: palette.muted,
          fontSize: 25,
          fontWeight: 900,
          fontFamily: DISPLAY_FONT_FAMILY,
          textTransform: 'uppercase',
        }}
      >
        name explains structure
      </div>
      <div
        style={{
          position: 'absolute',
          top: 172,
          left: 52,
          right: 52,
          display: 'grid',
          gridTemplateColumns: 'repeat(4, 1fr)',
          gap: 12,
        }}
      >
        {letters.map((letter, i) => {
          const p = ease(frame, [i * 5, i * 5 + 20]);
          return (
            <div
              key={`${letter}-${i}`}
              style={{
                height: 136,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: i >= 6 ? `${palette.cool}28` : `${palette.hot}22`,
                outline: `1px solid ${i >= 6 ? palette.cool : palette.hot}`,
                color: palette.ink,
                fontFamily: DISPLAY_FONT_FAMILY,
                fontSize: 72,
                fontWeight: 950,
                opacity: p,
                transform: `translateY(${(1 - p) * 30}px)`,
              }}
            >
              {letter}
            </div>
          );
        })}
      </div>
      <div style={{position: 'absolute', left: 56, right: 56, top: 525}}>
        <TextLines lines={text.lines} palette={palette} frame={frame} size={66} delay={34} />
      </div>
      <div
        style={{
          position: 'absolute',
          left: 58,
          right: 58,
          top: 718,
          color: palette.ink,
          fontSize: 30,
          fontFamily: DISPLAY_FONT_FAMILY,
          lineHeight: 1.2,
          fontWeight: 720,
          opacity: ease(frame, [74, 104]),
        }}
      >
        {text.body}
      </div>
      <CaptionRail page={page} points={text.points} palette={palette} />
      <SignalFlash page={page} palette={palette} />
    </AbsoluteFill>
  );
};

const AmbitionMatrix: React.FC<SceneProps & {palette: Palette}> = ({page, segment, durationFrames, palette}) => {
  const frame = useCurrentFrame();
  const text = getText(page, segment);
  const cells = ['giá»¯ láº¡i', 'má»Ÿ rá»™ng', 'quy mÃ´', 'táº§m áº£nh hÆ°á»Ÿng', 'chiáº¿n lÆ°á»£c', 'AI'];
  const punch = ease(frame, [56, 88]);

  return (
    <AbsoluteFill style={{opacity: exitFade(frame, durationFrames)}}>
      <FrameGrid palette={palette} frame={frame} mode="ambition-matrix" />
      <div style={{position: 'absolute', top: 76, left: 52, right: 52}}>
        <TextLines lines={text.lines} palette={palette} frame={frame} size={63} uppercase />
      </div>
      <div
        style={{
          position: 'absolute',
          left: 52,
          right: 52,
          top: 355,
          display: 'grid',
          gridTemplateColumns: 'repeat(2, 1fr)',
          gap: 14,
        }}
      >
        {cells.map((cell, i) => {
          const p = ease(frame, [i * 7 + 18, i * 7 + 38]);
          return (
            <div
              key={cell}
              style={{
                height: 118,
                background: i === 5 ? `${palette.warning}2f` : palette.panel,
                outline: `1px solid ${i === 5 ? palette.warning : palette.line}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: i === 5 ? palette.warning : palette.ink,
                fontFamily: DISPLAY_FONT_FAMILY,
                fontSize: i === 5 ? 58 : 34,
                fontWeight: 950,
                opacity: p,
                transform: `scale(${0.94 + p * 0.06})`,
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
          left: 66,
          right: 66,
          bottom: 164,
          color: palette.ink,
          fontSize: 29,
          lineHeight: 1.18,
          fontFamily: DISPLAY_FONT_FAMILY,
          fontWeight: 720,
          opacity: punch,
          textAlign: 'center',
        }}
      >
        {text.body}
      </div>
      <CaptionRail page={page} points={text.points} palette={palette} />
      <SignalFlash page={page} palette={palette} />
    </AbsoluteFill>
  );
};

const OrbitSystem: React.FC<SceneProps & {palette: Palette}> = ({page, segment, durationFrames, palette}) => {
  const frame = useCurrentFrame();
  const text = getText(page, segment);
  const orbit = frame * 0.025;
  const reveal = ease(frame, [18, 56]);

  return (
    <AbsoluteFill style={{opacity: exitFade(frame, durationFrames)}}>
      <FrameGrid palette={palette} frame={frame} mode="orbit-system" />
      <div style={{position: 'absolute', top: 78, left: 50, right: 50}}>
        <TextLines lines={text.lines} palette={palette} frame={frame} size={64} />
      </div>
      <div
        style={{
          position: 'absolute',
          left: 110,
          top: 350,
          width: 500,
          height: 500,
          borderRadius: '50%',
          outline: `2px solid ${palette.line}`,
          transform: `rotate(${orbit}rad)`,
          opacity: reveal,
        }}
      >
        {[0, 1, 2].map((i) => {
          const angle = orbit + i * 2.09;
          const radius = i === 0 ? 210 : 175;
          return (
            <div
              key={i}
              style={{
                position: 'absolute',
                left: 230 + Math.cos(angle) * radius,
                top: 230 + Math.sin(angle) * radius,
                width: i === 0 ? 88 : 66,
                height: i === 0 ? 88 : 66,
                borderRadius: '50%',
                background: i === 0 ? palette.hot : palette.cool,
                boxShadow: `0 0 36px ${i === 0 ? palette.hot : palette.cool}`,
              }}
            />
          );
        })}
        <div
          style={{
            position: 'absolute',
            left: 155,
            top: 155,
            width: 190,
            height: 190,
            borderRadius: '50%',
            background: `${palette.warning}28`,
            outline: `3px solid ${palette.warning}`,
            color: palette.ink,
            fontFamily: DISPLAY_FONT_FAMILY,
            fontWeight: 950,
            fontSize: 48,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            transform: `rotate(${-orbit}rad)`,
          }}
        >
          AI
        </div>
      </div>
      <div
        style={{
          position: 'absolute',
          left: 58,
          right: 58,
          bottom: 164,
          color: palette.ink,
          fontFamily: DISPLAY_FONT_FAMILY,
          fontSize: 29,
          fontWeight: 720,
          lineHeight: 1.19,
          opacity: ease(frame, [58, 88]),
        }}
      >
        {text.body}
      </div>
      <CaptionRail page={page} points={text.points} palette={palette} />
      <SignalFlash page={page} palette={palette} />
    </AbsoluteFill>
  );
};

const MarketHeat: React.FC<SceneProps & {palette: Palette}> = ({page, segment, durationFrames, palette}) => {
  const frame = useCurrentFrame();
  const text = getText(page, segment);
  const heat = ease(frame, [20, 85]);

  return (
    <AbsoluteFill style={{opacity: exitFade(frame, durationFrames)}}>
      <FrameGrid palette={palette} frame={frame} mode="market-heat" />
      <div style={{position: 'absolute', top: 78, left: 48, right: 48}}>
        <TextLines lines={text.lines} palette={palette} frame={frame} size={72} uppercase />
      </div>
      <div
        style={{
          position: 'absolute',
          left: 54,
          right: 54,
          top: 360,
          height: 320,
          display: 'flex',
          alignItems: 'flex-end',
          gap: 10,
        }}
      >
        {Array.from({length: 14}).map((_, i) => {
          const p = ease(frame, [i * 4 + 22, i * 4 + 52]);
          const h = 70 + ((i * 37) % 190) + heat * 72;
          return (
            <div
              key={i}
              style={{
                flex: 1,
                height: h * p,
                background: i % 3 === 0 ? palette.warning : i % 2 === 0 ? palette.hot : palette.cool,
                boxShadow: `0 0 24px ${palette.hot}55`,
              }}
            />
          );
        })}
      </div>
      <div
        style={{
          position: 'absolute',
          left: 60,
          right: 60,
          top: 726,
          color: palette.ink,
          fontFamily: DISPLAY_FONT_FAMILY,
          fontSize: 30,
          lineHeight: 1.18,
          fontWeight: 730,
          opacity: ease(frame, [64, 96]),
        }}
      >
        {text.body}
      </div>
      <CaptionRail page={page} points={text.points} palette={palette} />
      <SignalFlash page={page} palette={palette} />
    </AbsoluteFill>
  );
};

const CosmicAfterimage: React.FC<SceneProps & {palette: Palette}> = ({page, segment, durationFrames, palette}) => {
  const frame = useCurrentFrame();
  const text = getText(page, segment);
  const rise = editorialEase(frame, [0, durationFrames]);
  const glow = ease(frame, [22, 66]);

  return (
    <AbsoluteFill style={{opacity: exitFade(frame, durationFrames)}}>
      <FrameGrid palette={palette} frame={frame} mode="cosmic-afterimage" />
      <div
        style={{
          position: 'absolute',
          left: 120,
          right: 120,
          top: 210 - rise * 80,
          height: 420,
          borderRadius: '50%',
          background: `radial-gradient(circle, ${palette.cool}55, ${palette.hot}22 35%, transparent 68%)`,
          filter: 'blur(0.2px)',
          opacity: glow,
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: 54,
          right: 54,
          top: 206,
          textAlign: 'center',
        }}
      >
        <TextLines lines={text.lines} palette={palette} frame={frame} size={70} align="center" />
      </div>
      <div
        style={{
          position: 'absolute',
          left: 64,
          right: 64,
          top: 570,
          color: palette.muted,
          fontFamily: DISPLAY_FONT_FAMILY,
          fontSize: 33,
          lineHeight: 1.22,
          fontWeight: 760,
          textAlign: 'center',
          opacity: ease(frame, [58, 96]),
        }}
      >
        {text.body}
      </div>
      <div
        style={{
          position: 'absolute',
          left: 150,
          right: 150,
          bottom: 164,
          height: 2,
          background: `linear-gradient(90deg, transparent, ${palette.cool}, ${palette.warning}, transparent)`,
          opacity: ease(frame, [76, 110]),
        }}
      />
      <CaptionRail page={page} points={text.points} palette={palette} />
      <SignalFlash page={page} palette={palette} />
    </AbsoluteFill>
  );
};

const DirectedScene: React.FC<SceneProps> = (props) => {
  const palette = paletteFor(props.index);
  const mode = modeFor(props.page, props.index);

  if (mode === 'rename-shock') return <RenameShock {...props} palette={palette} />;
  if (mode === 'disclosure-brief') return <DisclosureBrief {...props} palette={palette} />;
  if (mode === 'absorption') return <Absorption {...props} palette={palette} />;
  if (mode === 'dossier') return <Dossier {...props} palette={palette} />;
  if (mode === 'center-shift') return <CenterShift {...props} palette={palette} />;
  if (mode === 'name-decoder') return <NameDecoder {...props} palette={palette} />;
  if (mode === 'ambition-matrix') return <AmbitionMatrix {...props} palette={palette} />;
  if (mode === 'orbit-system') return <OrbitSystem {...props} palette={palette} />;
  if (mode === 'market-heat') return <MarketHeat {...props} palette={palette} />;
  return <CosmicAfterimage {...props} palette={palette} />;
};

const canRenderCue = (src?: string | null) => {
  if (!src) return false;
  if (/^https?:\/\//i.test(src)) return true;

  const normalized = src.replace(/\\/g, '/').replace(/^\/+/, '').toLowerCase();
  return normalized.startsWith('output/') || normalized.startsWith('tts/') || normalized.startsWith('captions/');
};

export const DailyAiNewsDynamicV8: React.FC<TimelineProps> = (props) => {
  const {fps} = useVideoConfig();
  const pages = getPages(props);
  const cues = getAudioCues(props);
  const bgm = assetSrc(props.audio?.backgroundMusic?.webSrc ?? props.audio?.backgroundMusic?.file);
  const bgmVoiceDb = readNumber(props.audio?.backgroundMusic?.volumeWhenVoiceDb, -24);
  const bgmNoVoiceDb = readNumber(props.audio?.backgroundMusic?.volumeWhenNoVoiceDb, -22);
  const fadeInMs = readNumber(props.audio?.backgroundMusic?.fadeInMs, 800);
  const fadeOutMs = readNumber(props.audio?.backgroundMusic?.fadeOutMs, 900);
  const totalMs = props.totalDurationMs || props.renderPlan?.video?.totalDurationMs || 90000;

  return (
    <AbsoluteFill style={{backgroundColor: '#050609'}}>
      {bgm ? (
        <Audio
          src={bgm}
          loop
          volume={(frame) => {
            const ms = (frame / fps) * 1000;
            const intro = clamp(ms / fadeInMs);
            const outro = clamp((totalMs - ms) / fadeOutMs);
            const base = ms > 1200 && ms < totalMs - 1200 ? bgmVoiceDb : bgmNoVoiceDb;
            return dbToLinear(base) * Math.min(intro, outro);
          }}
        />
      ) : null}

      {pages.map((page, index) => {
        const from = msToFrames(page.startMs, fps);
        const duration = msToFrames(Math.max(1, page.endMs - page.startMs), fps);
        const segment = findSegment(props, page);

        return (
          <Sequence
            key={`${page.pageId}-${index}`}
            from={from}
            durationInFrames={duration}
            premountFor={fps}
          >
            <DirectedScene
              page={page}
              segment={segment}
              index={index}
              total={pages.length}
              durationFrames={duration}
            />
          </Sequence>
        );
      })}

      {(props.audio?.segments ?? []).map((segment, index) => {
        const src = assetSrc(segment.webSrc ?? segment.voice?.file ?? segment.ttsPath);
        if (!src) return null;
        const from = msToFrames(segment.startMs, fps);
        const duration = msToFrames(segmentEndMs(segment) - segment.startMs, fps);

        return (
          <Sequence key={`voice-${segment.sceneId ?? index}`} from={from} durationInFrames={duration} premountFor={fps}>
            <Audio src={src} />
          </Sequence>
        );
      })}

      {cues.map((cue, index) => {
        if (!canRenderCue(cue.file)) return null;
        const src = assetSrc(cue.file);
        if (!src) return null;
        return (
          <Sequence key={`cue-${cue.cueId}-${index}`} from={msToFrames(cue.atMs, fps)} durationInFrames={msToFrames(3200, fps)} premountFor={fps}>
            <Audio src={src} volume={dbToLinear(cue.volumeDb)} />
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};
