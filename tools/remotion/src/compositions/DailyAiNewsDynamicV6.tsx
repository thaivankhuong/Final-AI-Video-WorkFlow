import React from 'react';
import {
  AbsoluteFill,
  Audio,
  Sequence,
  Easing,
  interpolate,
  spring,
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
} from '../types';

const dbToLinear = (db: number) => Math.pow(10, db / 20);
const clamp01 = (value: number) => Math.max(0, Math.min(1, value));

type Theme = {
  bg: string;
  accent: string;
  accent2: string;
  panel: string;
  text: string;
  glow: string;
  glow2: string;
  scan: string;
};

const PAGE_THEMES: Record<
  'hook_blast' | 'stat_spotlight' | 'comparison_split' | 'explainer_stack' | 'impact_matrix' | 'takeaway_punch',
  Theme
> = {
  hook_blast: {
    bg: 'radial-gradient(circle at 18% 18%, rgba(251,191,36,0.24) 0%, transparent 24%), radial-gradient(circle at 82% 16%, rgba(244,63,94,0.22) 0%, transparent 24%), linear-gradient(145deg, #050815 0%, #121735 38%, #1f275d 68%, #05070f 100%)',
    accent: '#fbbf24',
    accent2: '#fb7185',
    panel: 'rgba(7,10,24,0.74)',
    text: '#fff9ef',
    glow: 'rgba(251,191,36,0.30)',
    glow2: 'rgba(251,113,133,0.22)',
    scan: 'rgba(251,191,36,0.18)',
  },
  stat_spotlight: {
    bg: 'radial-gradient(circle at 14% 20%, rgba(34,211,238,0.24) 0%, transparent 24%), radial-gradient(circle at 84% 18%, rgba(59,130,246,0.22) 0%, transparent 24%), linear-gradient(145deg, #03111a 0%, #0a2037 42%, #0f4c63 74%, #040b14 100%)',
    accent: '#22d3ee',
    accent2: '#60a5fa',
    panel: 'rgba(5,14,28,0.74)',
    text: '#ecfeff',
    glow: 'rgba(34,211,238,0.30)',
    glow2: 'rgba(96,165,250,0.22)',
    scan: 'rgba(34,211,238,0.18)',
  },
  comparison_split: {
    bg: 'radial-gradient(circle at 22% 80%, rgba(244,63,94,0.24) 0%, transparent 24%), radial-gradient(circle at 82% 16%, rgba(56,189,248,0.22) 0%, transparent 24%), linear-gradient(145deg, #0f0610 0%, #261034 42%, #132a4a 74%, #04070f 100%)',
    accent: '#fb7185',
    accent2: '#38bdf8',
    panel: 'rgba(14,8,22,0.74)',
    text: '#fff1f2',
    glow: 'rgba(251,113,133,0.30)',
    glow2: 'rgba(56,189,248,0.20)',
    scan: 'rgba(251,113,133,0.18)',
  },
  explainer_stack: {
    bg: 'radial-gradient(circle at 20% 18%, rgba(244,114,182,0.20) 0%, transparent 24%), radial-gradient(circle at 82% 20%, rgba(96,165,250,0.22) 0%, transparent 24%), linear-gradient(145deg, #060815 0%, #141b3a 42%, #172554 74%, #04070f 100%)',
    accent: '#f472b6',
    accent2: '#60a5fa',
    panel: 'rgba(7,12,26,0.74)',
    text: '#fdf2f8',
    glow: 'rgba(244,114,182,0.28)',
    glow2: 'rgba(96,165,250,0.20)',
    scan: 'rgba(244,114,182,0.16)',
  },
  impact_matrix: {
    bg: 'radial-gradient(circle at 82% 18%, rgba(250,204,21,0.22) 0%, transparent 24%), radial-gradient(circle at 18% 78%, rgba(239,68,68,0.24) 0%, transparent 24%), linear-gradient(145deg, #130708 0%, #281018 42%, #451a87 74%, #070b15 100%)',
    accent: '#facc15',
    accent2: '#ef4444',
    panel: 'rgba(19,9,14,0.76)',
    text: '#fffef2',
    glow: 'rgba(250,204,21,0.28)',
    glow2: 'rgba(239,68,68,0.22)',
    scan: 'rgba(250,204,21,0.16)',
  },
  takeaway_punch: {
    bg: 'radial-gradient(circle at 20% 20%, rgba(125,211,252,0.22) 0%, transparent 24%), radial-gradient(circle at 82% 16%, rgba(192,132,252,0.20) 0%, transparent 24%), linear-gradient(145deg, #04111c 0%, #132548 44%, #1d4ed8 74%, #060b14 100%)',
    accent: '#7dd3fc',
    accent2: '#c084fc',
    panel: 'rgba(7,15,28,0.74)',
    text: '#eff6ff',
    glow: 'rgba(125,211,252,0.30)',
    glow2: 'rgba(192,132,252,0.22)',
    scan: 'rgba(125,211,252,0.16)',
  },
};

const VARIANT_LABELS: Record<keyof typeof PAGE_THEMES, string> = {
  hook_blast: 'Breaking signal',
  stat_spotlight: 'Evidence stack',
  comparison_split: 'Contrast reveal',
  explainer_stack: 'Context build',
  impact_matrix: 'Impact matrix',
  takeaway_punch: 'Closing punch',
};

const dbOr = (value: unknown, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const readString = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim().length > 0 ? value : undefined;

const readNumber = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) ? value : undefined;

const normalizeStringList = (value: unknown): string[] => {
  if (Array.isArray(value)) {
    return value.flatMap((item) => normalizeStringList(item));
  }
  const text = readString(value);
  return text ? [text] : [];
};

const normalizeVisualRole = (value: unknown): string[] => {
  const items = normalizeStringList(value).map((item) => item.trim()).filter(Boolean);
  return Array.from(new Set(items));
};

const toAssetSrc = (src?: string) => {
  if (!src) return null;
  if (/^https?:\/\//i.test(src)) return src;
  return staticFile(src.replace(/\\/g, '/').replace(/^\/+/, ''));
};

const msToFrames = (ms: number, fps: number) => Math.max(1, Math.round((ms / 1000) * fps));

const getSpeechDurationMs = (segment: AudioSegment) =>
  segment.voice?.durationMs ??
  segment.durationMs ??
  Math.max(0, (segment.endMs ?? segment.startMs) - segment.startMs - (segment.pauseAfterMs ?? 0));

const getSegmentEndMs = (segment: AudioSegment) =>
  segment.endMs ?? segment.startMs + getSpeechDurationMs(segment);

const getPageKey = (page: RenderPlanPage, index: number) => `${page.pageId}-${index}`;

const getSegmentKey = (segment: AudioSegment, index: number) =>
  segment.sceneId ?? segment.id ?? `segment-${index}`;

const getPageVariant = (page: RenderPlanPage): keyof typeof PAGE_THEMES => {
  const candidates = [
    page.theme?.backgroundStyle,
    page.pageType,
    page.mediaStrategy,
    page.mediaAsset?.mode,
  ];

  for (const candidate of candidates) {
    switch (candidate) {
      case 'hook_blast':
      case 'theme_hook_blast':
      case 'gradient_hook_fire':
        return 'hook_blast';
      case 'stat_spotlight':
      case 'theme_stat_spotlight':
      case 'gradient_stat_signal':
        return 'stat_spotlight';
      case 'comparison_split':
      case 'theme_comparison_split':
      case 'gradient_conflict_split':
        return 'comparison_split';
      case 'explainer_stack':
      case 'theme_explainer_stack':
      case 'gradient_explainer_grid':
        return 'explainer_stack';
      case 'impact_matrix':
      case 'theme_impact_matrix':
      case 'gradient_impact_alert':
        return 'impact_matrix';
      case 'takeaway_punch':
      case 'theme_takeaway_punch':
      case 'gradient_summary_gold':
        return 'takeaway_punch';
      default:
        continue;
    }
  }

  return 'explainer_stack';
};

const getTheme = (page: RenderPlanPage) => PAGE_THEMES[getPageVariant(page)];

const getVariantLabel = (page: RenderPlanPage) => VARIANT_LABELS[getPageVariant(page)];

const normalizeAudioCue = (item: unknown): AudioCue | null => {
  if (!isRecord(item)) return null;

  const src =
    readString(item.file) ??
    readString(item.webSrc) ??
    readString(item.path) ??
    readString(item.src);

  const atMs = readNumber(item.atMs) ?? 0;
  const volumeDb = readNumber(item.volumeDb) ?? -14;
  const reason =
    readString(item.reason) ??
    readString(item.title) ??
    readString(item.assetId) ??
    readString(item.id) ??
    'audio cue';

  if (!src) return null;

  return {
    cueId:
      readString(item.cueId) ??
      readString(item.assetId) ??
      readString(item.id) ??
      `cue-${atMs}`,
    type:
      readString(item.type) ??
      readString(item.group) ??
      readString(item.category) ??
      'sfx',
    assetId: readString(item.assetId) ?? readString(item.id),
    file: src,
    atMs,
    volumeDb,
    reason,
  };
};

const normalizeAudioCueList = (value: unknown): AudioCue[] => {
  if (!Array.isArray(value)) return [];
  return value.map(normalizeAudioCue).filter((item): item is AudioCue => Boolean(item));
};

const normalizePagePoints = (value: unknown): string[] => normalizeStringList(value);

const createFallbackPage = (segment: AudioSegment, index: number): RenderPlanPage => {
  const durationMs =
    segment.voice?.durationMs ??
    segment.durationMs ??
    Math.max(1000, (segment.endMs ?? segment.startMs + 6000) - segment.startMs);
  const pageType = segment.visual?.component
    ? segment.visual.component
        .replace(/Page$/, '')
        .replace(/([a-z])([A-Z])/g, '$1_$2')
        .toLowerCase()
    : 'explainer_stack';

  const visual = segment.visual ?? {};

  return {
    pageId: `page_${String(index + 1).padStart(3, '0')}`,
    sourceSceneId: segment.sceneId ?? `scene_${String(index + 1).padStart(3, '0')}`,
    pageType:
      pageType === 'hookblast'
        ? 'hook_blast'
        : pageType === 'statspotlight'
          ? 'stat_spotlight'
          : pageType === 'comparisonsplit'
            ? 'comparison_split'
            : pageType === 'impactmatrix'
              ? 'impact_matrix'
              : pageType === 'takeawaypunch'
                ? 'takeaway_punch'
                : pageType === 'explainerstack'
                  ? 'explainer_stack'
                  : 'explainer_stack',
    durationMs,
    startMs: segment.startMs,
    endMs: segment.endMs ?? segment.startMs + durationMs,
    motionEnergy: readString(visual.motionEnergy) ?? readString(segment.visual?.motionEnergy) ?? 'medium',
    transitionHint: readString(visual.transitionHint) ?? readString(segment.visual?.transitionHint),
    beats: {
      activation: {startOffsetMs: 0, endOffsetMs: Math.round(durationMs * 0.12)},
      primaryReveal: {startOffsetMs: Math.round(durationMs * 0.12), endOffsetMs: Math.round(durationMs * 0.33)},
      supportBeat: {startOffsetMs: Math.round(durationMs * 0.33), endOffsetMs: Math.round(durationMs * 0.57)},
      meaningBeat: {startOffsetMs: Math.round(durationMs * 0.57), endOffsetMs: Math.round(durationMs * 0.86)},
      exitPrep: {startOffsetMs: Math.round(durationMs * 0.86), endOffsetMs: durationMs},
    },
    normalizedText: {
      headline: readString(visual.headlineText) ?? readString(segment.screenText) ?? readString(segment.headlineText) ?? '',
      subheadline: readString(visual.bodyText) ?? readString(segment.bodyText) ?? readString(segment.spokenText) ?? '',
      supportingPoints: normalizePagePoints(visual.supportingPoints),
      keyStat: readString(visual.keyStat) ?? '',
      quoteText: readString(visual.quoteText) ?? '',
      visualEmphasis: normalizeVisualRole(visual.visualRole),
      captionMode: 'phrase_v1',
    },
    captionGroups: [],
    audioCues: [
      ...normalizeAudioCueList(segment.audio?.highlightSfx),
      ...normalizeAudioCueList(segment.sfx),
    ],
    mediaStrategy: readString(segment.visual?.component) ?? 'fallback',
    mediaAsset: {
      mode: readString(segment.visual?.component) ?? 'fallback',
      resolved: 'legacy',
    },
    factSourceRefs: [],
    theme: {
      backgroundStyle: readString(visual.backgroundStyle) ?? `theme_${pageType}`,
      motionPreset: readString(visual.animationPreset) ?? readString(visual.motionEnergy) ?? 'medium',
    },
  };
};

const getPages = (props: TimelineProps) => {
  if (props.renderPlan?.pages?.length) {
    return [...props.renderPlan.pages].sort((a, b) => a.startMs - b.startMs);
  }

  const sourceSegments = props.scenes?.length ? props.scenes : props.audio.segments;
  return sourceSegments.flatMap((segment, index) => {
    if (segment.pageVisuals?.length) {
      return segment.pageVisuals.map((page, pageIndex) => ({
        pageId: page.pageId,
        sourceSceneId: page.sourceSceneId,
        pageType: page.pageType,
        durationMs: page.durationMs,
        startMs: page.startMs ?? segment.startMs,
        endMs: page.endMs ?? (page.startMs ?? segment.startMs) + page.durationMs,
        durationHintMs: page.durationMs,
        timingWeight: 1,
        motionEnergy: readString(page.visual.motionEnergy) ?? readString(segment.visual?.motionEnergy) ?? 'medium',
        transitionHint: readString(page.visual.transitionHint) ?? readString(segment.visual?.transitionHint),
        transition: page.visual.transitionHint
          ? {
              hint: page.visual.transitionHint,
              preset:
                page.visual.transitionHint === 'signal_cut'
                  ? 'overlay_flash'
                  : page.visual.transitionHint === 'match_cut'
                    ? 'slide'
                    : page.visual.transitionHint === 'hold_then_punch'
                      ? 'fade'
                      : 'wipe',
              durationMs: Math.max(240, Math.round(page.durationMs * 0.08)),
              startOffsetMs: Math.max(0, page.durationMs - Math.round(page.durationMs * 0.12)),
            }
          : undefined,
        beats: {
          activation: {startOffsetMs: 0, endOffsetMs: Math.round(page.durationMs * 0.12)},
          primaryReveal: {startOffsetMs: Math.round(page.durationMs * 0.12), endOffsetMs: Math.round(page.durationMs * 0.34)},
          supportBeat: {startOffsetMs: Math.round(page.durationMs * 0.34), endOffsetMs: Math.round(page.durationMs * 0.58)},
          meaningBeat: {startOffsetMs: Math.round(page.durationMs * 0.58), endOffsetMs: Math.round(page.durationMs * 0.86)},
          exitPrep: {startOffsetMs: Math.round(page.durationMs * 0.86), endOffsetMs: page.durationMs},
        },
        normalizedText: {
          headline: readString(page.visual.headlineText) ?? readString(segment.screenText) ?? readString(segment.headlineText) ?? '',
          subheadline: readString(page.visual.bodyText) ?? readString(segment.bodyText) ?? readString(segment.spokenText) ?? '',
          supportingPoints: normalizePagePoints(page.visual.supportingPoints),
          keyStat: readString(page.visual.keyStat) ?? '',
          quoteText: readString(page.visual.quoteText) ?? '',
          visualEmphasis: normalizeVisualRole(page.visual.visualRole),
          captionMode: 'phrase_v1',
        },
        captionGroups: [],
        audioCues: [
          ...normalizeAudioCueList(segment.audio?.highlightSfx),
          ...normalizeAudioCueList(segment.sfx),
        ],
        mediaStrategy: readString(page.visual.component) ?? 'fallback',
        mediaAsset: {
          mode: readString(page.visual.component) ?? 'fallback',
          resolved: 'legacy',
        },
        factSourceRefs: [],
        theme: {
          backgroundStyle: readString(page.visual.backgroundStyle) ?? `theme_${page.pageType}`,
          motionPreset: readString(page.visual.animationPreset) ?? readString(page.visual.motionEnergy) ?? 'medium',
        },
      }));
    }

    return [createFallbackPage(segment, index)];
  });
};

const findSegmentForPage = (segments: AudioSegment[], page: RenderPlanPage) => {
  return (
    segments.find((segment) => segment.sceneId === page.sourceSceneId) ??
    segments.find((segment) => page.startMs >= segment.startMs && page.startMs < getSegmentEndMs(segment))
  );
};

const getActiveCue = (cues: AudioCue[], absoluteMs: number) =>
  cues.find((cue) => Math.abs(absoluteMs - cue.atMs) <= 220);

const getPageText = (page: RenderPlanPage, segment?: AudioSegment) => {
  const headline =
    readString(page.normalizedText.headline) ??
    readString(segment?.screenText) ??
    readString(segment?.headlineText) ??
    readString(segment?.spokenText) ??
    'AI News';
  const subheadline =
    readString(page.normalizedText.subheadline) ??
    readString(segment?.spokenText) ??
    readString(segment?.bodyText) ??
    '';
  return {headline, subheadline};
};

const Backdrop: React.FC<{page: RenderPlanPage; progress: number}> = ({page, progress}) => {
  const theme = getTheme(page);
  const drift = page.motionEnergy === 'high' ? 1.12 : page.motionEnergy === 'low' ? 1.02 : 1.06;

  return (
    <AbsoluteFill>
      <AbsoluteFill style={{background: theme.bg}} />
      <div
        style={{
          position: 'absolute',
          inset: '-12%',
          background:
            'repeating-linear-gradient(90deg, rgba(255,255,255,0.05) 0px, rgba(255,255,255,0.05) 1px, transparent 1px, transparent 88px), repeating-linear-gradient(0deg, rgba(255,255,255,0.04) 0px, rgba(255,255,255,0.04) 1px, transparent 1px, transparent 88px)',
          opacity: 0.14,
          transform: `translate(${progress * 48}px, ${-progress * 28}px) scale(${drift})`,
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: `${10 + progress * 46}%`,
          bottom: `${6 + progress * 10}%`,
          width: 340,
          height: 340,
          borderRadius: '50%',
          background: `radial-gradient(circle, ${theme.glow} 0%, ${theme.glow2} 24%, transparent 70%)`,
          filter: 'blur(24px)',
          opacity: 0.9,
        }}
      />
      <div
        style={{
          position: 'absolute',
          right: -160,
          top: -150,
          width: 640,
          height: 640,
          borderRadius: '50%',
          border: '1px solid rgba(255,255,255,0.08)',
          boxShadow: `0 0 160px ${theme.glow}`,
          opacity: 0.84,
        }}
      />
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'linear-gradient(180deg, rgba(0,0,0,0.12) 0%, rgba(0,0,0,0) 22%, rgba(0,0,0,0) 76%, rgba(0,0,0,0.34) 100%)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: `linear-gradient(90deg, transparent 0%, ${theme.scan} 40%, transparent 60%)`,
          opacity: 0.16 + progress * 0.12,
          mixBlendMode: 'screen',
        }}
      />
    </AbsoluteFill>
  );
};

const SceneShell: React.FC<{
  page: RenderPlanPage;
  timeline: TimelineProps;
  children: React.ReactNode;
}> = ({page, timeline, children}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const theme = getTheme(page);
  const durationFrames = Math.max(1, msToFrames(page.durationMs, fps));
  const intro = interpolate(frame, [0, 12], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.16, 1, 0.3, 1),
  });
  const exit = interpolate(frame, [Math.max(0, durationFrames - 14), durationFrames], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.42, 0, 1, 1),
  });
  const opacity = Math.min(intro, exit);
  const translateY = interpolate(frame, [0, 14], [38, 0], {extrapolateRight: 'clamp'});
  const scale = interpolate(frame, [0, 14], [1.03, 1], {extrapolateRight: 'clamp'});
  const topLine = timeline.templateId ?? 'DailyAiNewsDynamicV6';

  return (
    <AbsoluteFill
      style={{
        opacity,
        color: theme.text,
        transform: `translateY(${translateY}px) scale(${scale})`,
      }}
    >
      <Backdrop page={page} progress={frame / durationFrames} />
      <div
        style={{
          position: 'absolute',
          top: 42,
          left: 46,
          right: 46,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 16,
        }}
      >
        <div
          style={{
            maxWidth: '56%',
            padding: '14px 20px',
            borderRadius: 9999,
            border: `1px solid ${theme.accent}66`,
            background: 'rgba(255,255,255,0.06)',
            backdropFilter: 'blur(14px)',
            fontSize: 18,
            letterSpacing: 3.4,
            fontWeight: 950,
            boxShadow: `0 0 28px ${theme.glow}`,
            textTransform: 'uppercase',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {topLine}
        </div>
        <div
          style={{
            display: 'flex',
            gap: 10,
            alignItems: 'center',
            flexWrap: 'wrap',
            justifyContent: 'flex-end',
          }}
        >
          <div
            style={{
              padding: '12px 16px',
              borderRadius: 9999,
              background: 'rgba(255,255,255,0.05)',
              border: '1px solid rgba(255,255,255,0.10)',
              fontSize: 14,
              letterSpacing: 3.1,
              color: 'rgba(255,255,255,0.78)',
              fontWeight: 900,
              textTransform: 'uppercase',
            }}
          >
            {page.pageType.replace(/_/g, ' ')}
          </div>
          <div
            style={{
              padding: '12px 16px',
              borderRadius: 9999,
              background: 'rgba(255,255,255,0.05)',
              border: '1px solid rgba(255,255,255,0.10)',
              fontSize: 14,
              letterSpacing: 3.1,
              color: 'rgba(255,255,255,0.78)',
              fontWeight: 900,
              textTransform: 'uppercase',
            }}
          >
            {(page.motionEnergy ?? 'medium').toUpperCase()}
          </div>
        </div>
      </div>
      {children}
    </AbsoluteFill>
  );
};

const Badge: React.FC<{label: string; tone: string}> = ({label, tone}) => (
  <div
    style={{
      display: 'inline-flex',
      alignItems: 'center',
      padding: '10px 14px',
      borderRadius: 9999,
      background: 'rgba(255,255,255,0.08)',
      border: `1px solid ${tone}55`,
      fontSize: 15,
      letterSpacing: 2.8,
      fontWeight: 900,
      textTransform: 'uppercase',
      whiteSpace: 'nowrap',
    }}
  >
    {label}
  </div>
);

const SectionTitle: React.FC<{
  title: string;
  tone: string;
  size?: number;
}> = ({title, tone, size = 94}) => (
  <div
    style={{
      fontSize: size,
      lineHeight: 0.92,
      fontWeight: 980,
      letterSpacing: -5,
      textTransform: 'uppercase',
      color: 'white',
      textShadow: `0 0 28px ${tone}44`,
      whiteSpace: 'pre-wrap',
    }}
  >
    {title}
  </div>
);

const Pills: React.FC<{
  items: string[];
  tone: string;
}> = ({items, tone}) => (
  <div style={{display: 'flex', gap: 12, flexWrap: 'wrap'}}>
    {items.slice(0, 3).map((item, index) => (
      <div
        key={`${item}-${index}`}
        style={{
          padding: '12px 16px',
          borderRadius: 18,
          background: 'rgba(255,255,255,0.07)',
          border: `1px solid ${tone}33`,
          fontSize: 22,
          lineHeight: 1.14,
          fontWeight: 780,
        }}
      >
        {item}
      </div>
    ))}
  </div>
);

const CueBadge: React.FC<{cue: AudioCue; tone: string}> = ({cue, tone}) => (
  <div
    style={{
      position: 'absolute',
      right: 48,
      bottom: 256,
      maxWidth: 360,
      padding: '14px 18px',
      borderRadius: 20,
      background: 'rgba(255,255,255,0.08)',
      border: `1px solid ${tone}55`,
      boxShadow: '0 18px 48px rgba(0,0,0,0.30)',
      backdropFilter: 'blur(16px)',
    }}
  >
    <div style={{fontSize: 13, letterSpacing: 3.2, color: 'rgba(255,255,255,0.64)', fontWeight: 900}}>
      {cue.type.toUpperCase()}
    </div>
    <div style={{marginTop: 6, fontSize: 22, lineHeight: 1.08, fontWeight: 850}}>{cue.reason}</div>
  </div>
);

const TimelineBar: React.FC<{progress: number; tone: string}> = ({progress, tone}) => (
  <div style={{position: 'absolute', left: 42, right: 42, bottom: 28}}>
    <div
      style={{
        height: 12,
        borderRadius: 9999,
        background: 'rgba(255,255,255,0.12)',
        overflow: 'hidden',
        boxShadow: 'inset 0 0 18px rgba(255,255,255,0.06)',
      }}
    >
      <div
        style={{
          height: '100%',
          width: `${Math.min(100, progress * 100)}%`,
          background: `linear-gradient(90deg, ${tone} 0%, #fb7185 36%, #c084fc 72%, #7dd3fc 100%)`,
          boxShadow: '0 0 28px rgba(255,255,255,0.28)',
        }}
      />
    </div>
  </div>
);

const CaptionRail: React.FC<{
  page: RenderPlanPage;
  segment?: AudioSegment;
}> = ({page, segment}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const theme = getTheme(page);
  const absoluteMs = page.startMs + (frame / fps) * 1000;
  const activeGroup =
    page.captionGroups.find((group) => absoluteMs >= group.startMs && absoluteMs < group.startMs + group.durationMs) ??
    page.captionGroups[page.captionGroups.length - 1];
  const groupIndex = activeGroup ? page.captionGroups.indexOf(activeGroup) : -1;
  const groupLabel = activeGroup
    ? `${String(groupIndex + 1).padStart(2, '0')} / ${String(page.captionGroups.length).padStart(2, '0')}`
    : segment?.captions && !Array.isArray(segment.captions) && segment.captions.phraseCount
      ? `0 / ${segment.captions.phraseCount}`
      : 'CAPTION';

  const headline =
    readString(segment?.screenText) ??
    readString(page.normalizedText.headline) ??
    readString(segment?.spokenText) ??
    'AI NEWS';
  const body =
    readString(page.normalizedText.subheadline) ??
    readString(segment?.spokenText) ??
    readString(segment?.bodyText) ??
    '';

  const progress = clamp01((frame / fps * 1000) / Math.max(1, page.durationMs));

  return (
    <div style={{position: 'absolute', left: 46, right: 46, bottom: 82}}>
      <div
        style={{
          borderRadius: 30,
          background: 'rgba(6,8,17,0.82)',
          border: '1px solid rgba(255,255,255,0.14)',
          boxShadow: '0 28px 90px rgba(0,0,0,0.42)',
          padding: '20px 24px',
          backdropFilter: 'blur(16px)',
        }}
      >
        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10}}>
          <div style={{fontSize: 14, letterSpacing: 4.2, color: 'rgba(255,255,255,0.70)', fontWeight: 900}}>
            CAPTION
          </div>
          <div style={{fontSize: 13, letterSpacing: 3.2, color: theme.accent, fontWeight: 900}}>{groupLabel}</div>
        </div>
        <div style={{display: 'flex', flexDirection: 'column', gap: 8}}>
          <div
            style={{
              fontSize: 50,
              lineHeight: 1.04,
              fontWeight: 970,
              letterSpacing: -1.2,
              color: 'rgba(255,255,255,0.22)',
              textTransform: 'uppercase',
              whiteSpace: 'pre-wrap',
            }}
          >
            {headline}
          </div>
          {body ? (
            <div
              style={{
                fontSize: 28,
                lineHeight: 1.18,
                color: 'rgba(255,255,255,0.88)',
                maxWidth: '92%',
              }}
            >
              {body}
            </div>
          ) : null}
          <div
            style={{
              marginTop: 8,
              height: 8,
              borderRadius: 9999,
              background: 'rgba(255,255,255,0.08)',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                height: '100%',
                width: `${progress * 100}%`,
                background: `linear-gradient(90deg, ${theme.accent} 0%, ${theme.accent2} 100%)`,
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

const TransitionFlash: React.FC<{
  page: RenderPlanPage;
}> = ({page}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const theme = getTheme(page);
  const transition = page.transition;

  if (!transition) return null;

  const startFrame = msToFrames(transition.startOffsetMs, fps);
  const durationFrames = Math.max(1, msToFrames(transition.durationMs, fps));
  if (frame < startFrame || frame > startFrame + durationFrames) {
    return null;
  }

  const t = clamp01((frame - startFrame) / durationFrames);
  const strength = transition.preset === 'overlay_flash' ? 1 - Math.abs(t * 2 - 1) : 1 - t;

  if (transition.preset === 'overlay_flash') {
    return (
      <AbsoluteFill
        style={{
          pointerEvents: 'none',
          background: `radial-gradient(circle at 50% 50%, rgba(255,255,255,${0.34 * strength}) 0%, rgba(255,255,255,${0.16 * strength}) 26%, transparent 68%)`,
          mixBlendMode: 'screen',
          opacity: 0.82 * strength,
        }}
      />
    );
  }

  if (transition.preset === 'slide') {
    return (
      <AbsoluteFill
        style={{
          pointerEvents: 'none',
          opacity: 0.9 * strength,
        }}
      >
        <div
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: `${-28 + t * 112}%`,
            width: '24%',
            background: `linear-gradient(90deg, transparent 0%, ${theme.accent}80 45%, transparent 100%)`,
            filter: 'blur(2px)',
          }}
        />
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: `linear-gradient(90deg, transparent 0%, ${theme.accent}18 50%, transparent 100%)`,
            opacity: 0.4,
          }}
        />
      </AbsoluteFill>
    );
  }

  if (transition.preset === 'fade') {
    return (
      <AbsoluteFill
        style={{
          pointerEvents: 'none',
          background: `radial-gradient(circle at 50% 50%, ${theme.glow} 0%, transparent 64%)`,
          opacity: 0.4 * strength,
        }}
      />
    );
  }

  return (
    <AbsoluteFill
      style={{
        pointerEvents: 'none',
        background: `linear-gradient(90deg, transparent 0%, ${theme.scan} 40%, transparent 60%)`,
        opacity: 0.34 * strength,
      }}
    />
  );
};

const PageFrame: React.FC<{
  page: RenderPlanPage;
  timeline: TimelineProps;
  segment?: AudioSegment;
  children: React.ReactNode;
}> = ({page, timeline, segment, children}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const theme = getTheme(page);
  const durationFrames = Math.max(1, msToFrames(page.durationMs, fps));
  const pulse =
    page.motionEnergy === 'high'
      ? spring({fps, frame, config: {damping: 14, stiffness: 140}})
      : page.motionEnergy === 'low'
        ? spring({fps, frame, config: {damping: 22, stiffness: 95}})
        : spring({fps, frame, config: {damping: 18, stiffness: 115}});
  const entryScale = interpolate(frame, [0, 12], [1.04, 1], {extrapolateRight: 'clamp'});
  const fade = Math.min(
    interpolate(frame, [0, 10], [0, 1], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
      easing: Easing.bezier(0.16, 1, 0.3, 1),
    }),
    interpolate(frame, [Math.max(0, durationFrames - 10), durationFrames], [1, 0], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
      easing: Easing.bezier(0.42, 0, 1, 1),
    }),
  );
  const activeLabel = getVariantLabel(page);

  return (
    <AbsoluteFill
      style={{
        opacity: fade,
        transform: `scale(${entryScale})`,
        color: theme.text,
      }}
    >
      <Backdrop page={page} progress={frame / durationFrames} />
      <div
        style={{
          position: 'absolute',
          top: 108,
          left: 42,
          right: 42,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 16,
        }}
      >
        <div
          style={{
            padding: '12px 18px',
            borderRadius: 18,
            background: 'rgba(0,0,0,0.18)',
            border: '1px solid rgba(255,255,255,0.08)',
            color: 'rgba(255,255,255,0.86)',
            fontSize: 18,
            lineHeight: 1.18,
            fontWeight: 700,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            maxWidth: '60%',
          }}
        >
          {timeline.title}
        </div>
        <div
          style={{
            display: 'flex',
            gap: 10,
            alignItems: 'center',
            justifyContent: 'flex-end',
            flexWrap: 'wrap',
          }}
        >
          <div
            style={{
              padding: '12px 16px',
              borderRadius: 18,
              background: 'rgba(0,0,0,0.18)',
              border: '1px solid rgba(255,255,255,0.08)',
              color: 'rgba(255,255,255,0.78)',
              fontSize: 14,
              letterSpacing: 2.8,
              fontWeight: 900,
              textTransform: 'uppercase',
            }}
          >
            {activeLabel}
          </div>
          <div
            style={{
              padding: '12px 16px',
              borderRadius: 18,
              background: 'rgba(0,0,0,0.18)',
              border: '1px solid rgba(255,255,255,0.08)',
              color: 'rgba(255,255,255,0.78)',
              fontSize: 14,
              letterSpacing: 2.8,
              fontWeight: 900,
              textTransform: 'uppercase',
            }}
          >
            {(page.motionEnergy ?? 'medium').toUpperCase()}
          </div>
          <div
            style={{
              padding: '12px 16px',
              borderRadius: 18,
              background: 'rgba(0,0,0,0.18)',
              border: '1px solid rgba(255,255,255,0.08)',
              color: 'rgba(255,255,255,0.78)',
              fontSize: 14,
              letterSpacing: 2.8,
              fontWeight: 900,
              textTransform: 'uppercase',
            }}
          >
            {timeline.language}
          </div>
          <div
            style={{
              padding: '12px 16px',
              borderRadius: 18,
              background: 'rgba(0,0,0,0.18)',
              border: '1px solid rgba(255,255,255,0.08)',
              color: 'rgba(255,255,255,0.78)',
              fontSize: 14,
              letterSpacing: 2.8,
              fontWeight: 900,
              textTransform: 'uppercase',
            }}
          >
            {timeline.format}
          </div>
        </div>
      </div>

      <div
        style={{
          position: 'absolute',
          left: 54,
          top: 146,
          width: 10,
          height: 10,
          borderRadius: '50%',
          background: theme.accent,
          boxShadow: `0 0 24px ${theme.glow}`,
          opacity: 0.8 + pulse * 0.2,
        }}
      />

      {children}

      <CaptionRail page={page} segment={segment} />
      <TimelineBar progress={clamp01(frame / durationFrames)} tone={theme.accent} />
      <TransitionFlash page={page} />
    </AbsoluteFill>
  );
};

const HookBlastPage: React.FC<{
  page: RenderPlanPage;
  timeline: TimelineProps;
  segment?: AudioSegment;
}> = ({page, timeline, segment}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const theme = getTheme(page);
  const pulse = 0.92 + spring({fps, frame, config: {damping: 13, stiffness: 140}}) * 0.08;
  const scale = interpolate(frame, [0, 14], [1.06, 1], {extrapolateRight: 'clamp'});
  const cue = getActiveCue(page.audioCues, page.startMs + (frame / fps) * 1000);
  const {headline, subheadline} = getPageText(page, segment);

  return (
    <PageFrame page={page} timeline={timeline} segment={segment}>
      <div style={{position: 'absolute', left: 62, right: 62, top: 176}}>
        <Badge label="Breaking signal" tone={theme.accent} />
        <div style={{height: 18}} />
        <div style={{transform: `scale(${scale * pulse})`, transformOrigin: 'left center'}}>
          <SectionTitle title={headline} tone={theme.accent} size={116} />
        </div>
        <div style={{height: 20}} />
        <Pills items={page.normalizedText.supportingPoints} tone={theme.accent} />
        <div style={{height: 28}} />
        <div style={{maxWidth: 980, fontSize: 42, lineHeight: 1.16, color: 'rgba(255,255,255,0.92)'}}>
          {subheadline}
        </div>
      </div>
      <div
        style={{
          position: 'absolute',
          right: 86,
          top: 246,
          width: 340,
          height: 340,
          borderRadius: '50%',
          background: `radial-gradient(circle, ${theme.glow} 0%, transparent 64%)`,
          filter: 'blur(10px)',
          opacity: 0.78,
        }}
      />
      {cue ? <CueBadge cue={cue} tone={theme.accent} /> : null}
    </PageFrame>
  );
};

const StatSpotlightPage: React.FC<{
  page: RenderPlanPage;
  timeline: TimelineProps;
  segment?: AudioSegment;
}> = ({page, timeline, segment}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const theme = getTheme(page);
  const statPulse = 0.94 + spring({fps, frame, config: {damping: 16, stiffness: 120}}) * 0.06;
  const digitLift = interpolate(frame, [0, 12], [46, 0], {extrapolateRight: 'clamp'});
  const cue = getActiveCue(page.audioCues, page.startMs + (frame / fps) * 1000);
  const {headline, subheadline} = getPageText(page, segment);
  const stat = readString(page.normalizedText.keyStat) || 'AI';

  return (
    <PageFrame page={page} timeline={timeline} segment={segment}>
      <div
        style={{
          position: 'absolute',
          left: 56,
          right: 56,
          top: 194,
          bottom: 210,
          display: 'grid',
          gridTemplateColumns: '0.92fr 1.08fr',
          gap: 22,
        }}
      >
        <div
          style={{
            borderRadius: 42,
            background: 'rgba(255,255,255,0.07)',
            border: '1px solid rgba(255,255,255,0.10)',
            padding: 32,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}
        >
          <div style={{fontSize: 18, letterSpacing: 4, color: theme.accent, fontWeight: 950}}>Metric focus</div>
          <div
            style={{
              fontSize: 144,
              lineHeight: 0.86,
              fontWeight: 980,
              letterSpacing: -7,
              transform: `scale(${statPulse})`,
              transformOrigin: 'left center',
            }}
          >
            {stat}
          </div>
          <div style={{display: 'grid', gap: 10}}>
            {page.normalizedText.supportingPoints.slice(0, 2).map((point, index) => (
              <div key={`${point}-${index}`} style={{fontSize: 26, lineHeight: 1.15, color: 'rgba(255,255,255,0.88)'}}>
                {point}
              </div>
            ))}
          </div>
        </div>
        <div
          style={{
            borderRadius: 42,
            background: 'rgba(5,9,18,0.70)',
            border: '1px solid rgba(255,255,255,0.12)',
            padding: '34px 36px',
          }}
        >
          <div style={{fontSize: 16, letterSpacing: 4, color: theme.accent2, fontWeight: 950}}>Context card</div>
          <div style={{height: 14}} />
          <div
            style={{
              fontSize: 96,
              lineHeight: 0.9,
              fontWeight: 960,
              letterSpacing: -4,
              transform: `translateY(${digitLift}px)`,
              whiteSpace: 'pre-wrap',
            }}
          >
            {headline}
          </div>
          <div style={{height: 18}} />
          <div style={{fontSize: 38, lineHeight: 1.16, color: 'rgba(255,255,255,0.92)'}}>{subheadline}</div>
        </div>
      </div>
      {cue ? <CueBadge cue={cue} tone={theme.accent} /> : null}
    </PageFrame>
  );
};

const ComparisonSplitPage: React.FC<{
  page: RenderPlanPage;
  timeline: TimelineProps;
  segment?: AudioSegment;
}> = ({page, timeline, segment}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const theme = getTheme(page);
  const cue = getActiveCue(page.audioCues, page.startMs + (frame / fps) * 1000);
  const {headline, subheadline} = getPageText(page, segment);

  return (
    <PageFrame page={page} timeline={timeline} segment={segment}>
      <div
        style={{
          position: 'absolute',
          left: 62,
          right: 62,
          top: 196,
          bottom: 214,
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 18,
        }}
      >
        <div
          style={{
            borderRadius: 38,
            background: 'rgba(255,255,255,0.06)',
            border: '1px solid rgba(255,255,255,0.10)',
            padding: 32,
          }}
        >
          <div style={{fontSize: 19, letterSpacing: 4.4, color: theme.accent, fontWeight: 950}}>Conflict line</div>
          <div style={{height: 18}} />
          <SectionTitle title={headline} tone={theme.accent} size={88} />
          <div style={{height: 22}} />
          <div style={{fontSize: 34, lineHeight: 1.16, color: 'rgba(255,255,255,0.90)'}}>{subheadline}</div>
        </div>
        <div
          style={{
            borderRadius: 38,
            background: 'rgba(5,10,22,0.68)',
            border: '1px solid rgba(255,255,255,0.12)',
            padding: 32,
          }}
        >
          <div style={{fontSize: 19, letterSpacing: 4.4, color: theme.accent2, fontWeight: 950}}>Pressure map</div>
          <div style={{height: 16}} />
          <div style={{display: 'grid', gap: 12}}>
            {(page.normalizedText.supportingPoints.length > 0
              ? page.normalizedText.supportingPoints
              : normalizePagePoints(segment?.screenText)
            )
              .slice(0, 4)
              .map((point, index) => (
                <div
                  key={`${point}-${index}`}
                  style={{
                    padding: '16px 18px',
                    borderRadius: 20,
                    background: 'rgba(255,255,255,0.06)',
                    fontSize: 28,
                    lineHeight: 1.14,
                    fontWeight: 760,
                  }}
                >
                  {point}
                </div>
              ))}
          </div>
        </div>
      </div>
      {cue ? <CueBadge cue={cue} tone={theme.accent} /> : null}
    </PageFrame>
  );
};

const ExplainerStackPage: React.FC<{
  page: RenderPlanPage;
  timeline: TimelineProps;
  segment?: AudioSegment;
}> = ({page, timeline, segment}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const theme = getTheme(page);
  const cue = getActiveCue(page.audioCues, page.startMs + (frame / fps) * 1000);
  const {headline, subheadline} = getPageText(page, segment);

  return (
    <PageFrame page={page} timeline={timeline} segment={segment}>
      <div
        style={{
          position: 'absolute',
          left: 66,
          right: 66,
          top: 194,
          bottom: 212,
          display: 'grid',
          gridTemplateColumns: '1.06fr 0.94fr',
          gap: 22,
        }}
      >
        <div
          style={{
            borderRadius: 40,
            background: 'rgba(6,11,24,0.72)',
            border: '1px solid rgba(255,255,255,0.12)',
            padding: '34px 36px',
          }}
        >
          <div style={{fontSize: 18, letterSpacing: 4.2, color: theme.accent, fontWeight: 950}}>Why it matters</div>
          <div style={{height: 16}} />
          <SectionTitle title={headline} tone={theme.accent} size={92} />
          <div style={{height: 22}} />
          <div style={{fontSize: 38, lineHeight: 1.17, color: 'rgba(255,255,255,0.92)'}}>{subheadline}</div>
        </div>
        <div style={{display: 'grid', gap: 12}}>
          {(page.normalizedText.supportingPoints.length > 0
            ? page.normalizedText.supportingPoints
            : normalizePagePoints(segment?.spokenText)
          )
            .slice(0, 3)
            .map((point, index) => (
              <div
                key={`${point}-${index}`}
                style={{
                  borderRadius: 24,
                  background: 'rgba(255,255,255,0.06)',
                  border: '1px solid rgba(255,255,255,0.12)',
                  padding: 22,
                  fontSize: 28,
                  lineHeight: 1.14,
                  fontWeight: 780,
                }}
              >
                {point}
              </div>
            ))}
        </div>
      </div>
      {cue ? <CueBadge cue={cue} tone={theme.accent} /> : null}
    </PageFrame>
  );
};

const ImpactMatrixPage: React.FC<{
  page: RenderPlanPage;
  timeline: TimelineProps;
  segment?: AudioSegment;
}> = ({page, timeline, segment}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const theme = getTheme(page);
  const cue = getActiveCue(page.audioCues, page.startMs + (frame / fps) * 1000);
  const pulse = 0.94 + spring({fps, frame, config: {damping: 15, stiffness: 130}}) * 0.06;
  const {headline, subheadline} = getPageText(page, segment);
  const items = page.normalizedText.visualEmphasis.length > 0 ? page.normalizedText.visualEmphasis : page.normalizedText.supportingPoints;

  return (
    <PageFrame page={page} timeline={timeline} segment={segment}>
      <div
        style={{
          position: 'absolute',
          left: 74,
          right: 74,
          top: 200,
          bottom: 210,
          display: 'grid',
          gridTemplateColumns: '1.15fr 0.85fr',
          gap: 20,
        }}
      >
        <div
          style={{
            borderRadius: 42,
            background: 'rgba(18,8,16,0.78)',
            border: '1px solid rgba(255,255,255,0.12)',
            padding: '36px 38px',
          }}
        >
          <div style={{fontSize: 18, letterSpacing: 4.6, color: theme.accent, fontWeight: 950}}>Impact matrix</div>
          <div style={{height: 16}} />
          <div
            style={{
              transform: `scale(${pulse})`,
              transformOrigin: 'left center',
            }}
          >
            <SectionTitle title={headline} tone={theme.accent} size={108} />
          </div>
          <div style={{height: 22}} />
          <div style={{fontSize: 40, lineHeight: 1.17, color: 'rgba(255,255,255,0.92)'}}>{subheadline}</div>
        </div>
        <div
          style={{
            borderRadius: 34,
            background: 'rgba(255,255,255,0.06)',
            border: '1px solid rgba(255,255,255,0.12)',
            padding: 24,
            display: 'grid',
            gap: 12,
          }}
        >
          {items.slice(0, 4).map((item, index) => (
            <div
              key={`${item}-${index}`}
              style={{
                borderRadius: 18,
                background: 'rgba(255,255,255,0.08)',
                padding: '18px 16px',
                fontSize: 24,
                lineHeight: 1.12,
                fontWeight: 800,
              }}
            >
              {item}
            </div>
          ))}
        </div>
      </div>
      {cue ? <CueBadge cue={cue} tone={theme.accent} /> : null}
    </PageFrame>
  );
};

const TakeawayPunchPage: React.FC<{
  page: RenderPlanPage;
  timeline: TimelineProps;
  segment?: AudioSegment;
}> = ({page, timeline, segment}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const theme = getTheme(page);
  const cue = getActiveCue(page.audioCues, page.startMs + (frame / fps) * 1000);
  const {headline, subheadline} = getPageText(page, segment);

  return (
    <PageFrame page={page} timeline={timeline} segment={segment}>
      <div
        style={{
          position: 'absolute',
          left: 86,
          right: 86,
          top: 162,
          bottom: 286,
          borderRadius: 48,
          background: 'rgba(7,14,28,0.76)',
          border: '1px solid rgba(255,255,255,0.12)',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          alignItems: 'center',
          textAlign: 'center',
          padding: '42px 54px',
        }}
      >
        <Badge label="Final pulse" tone={theme.accent} />
        <div style={{height: 18}} />
        <SectionTitle title={headline} tone={theme.accent} size={104} />
        <div style={{height: 24}} />
        <div style={{maxWidth: 860, fontSize: 40, lineHeight: 1.18, color: 'rgba(255,255,255,0.92)'}}>
          {subheadline}
        </div>
        <div style={{height: 26}} />
        <Pills items={page.normalizedText.supportingPoints} tone={theme.accent} />
      </div>
      {cue ? <CueBadge cue={cue} tone={theme.accent} /> : null}
    </PageFrame>
  );
};

const PageRenderer: React.FC<{
  page: RenderPlanPage;
  timeline: TimelineProps;
  segment?: AudioSegment;
}> = ({page, timeline, segment}) => {
  switch (getPageVariant(page)) {
    case 'hook_blast':
      return <HookBlastPage page={page} timeline={timeline} segment={segment} />;
    case 'stat_spotlight':
      return <StatSpotlightPage page={page} timeline={timeline} segment={segment} />;
    case 'comparison_split':
      return <ComparisonSplitPage page={page} timeline={timeline} segment={segment} />;
    case 'impact_matrix':
      return <ImpactMatrixPage page={page} timeline={timeline} segment={segment} />;
    case 'takeaway_punch':
      return <TakeawayPunchPage page={page} timeline={timeline} segment={segment} />;
    case 'explainer_stack':
    default:
      return <ExplainerStackPage page={page} timeline={timeline} segment={segment} />;
  }
};

const SceneMeta: React.FC<{
  props: TimelineProps;
  currentPage?: RenderPlanPage;
  progress: number;
}> = ({props, currentPage, progress}) => {
  const article = isRecord(props.article) ? props.article : undefined;
  const source = readString(article?.source) ?? 'news';
  const publishedAt = readString(article?.publishedAt);
  const publishedLabel = publishedAt
    ? new Date(publishedAt).toLocaleDateString('vi-VN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      })
    : null;

  return (
    <div
      style={{
        position: 'absolute',
        left: 42,
        right: 42,
        top: 108,
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 16,
      }}
    >
      <div
        style={{
          maxWidth: '58%',
          padding: '12px 16px',
          borderRadius: 18,
          background: 'rgba(0,0,0,0.18)',
          border: '1px solid rgba(255,255,255,0.08)',
          color: 'rgba(255,255,255,0.86)',
          fontSize: 18,
          lineHeight: 1.18,
          fontWeight: 700,
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        }}
      >
        {props.title}
      </div>
      <div
        style={{
          display: 'flex',
          gap: 10,
          alignItems: 'center',
          justifyContent: 'flex-end',
          flexWrap: 'wrap',
        }}
      >
        <div
          style={{
            padding: '12px 16px',
            borderRadius: 18,
            background: 'rgba(0,0,0,0.18)',
            border: '1px solid rgba(255,255,255,0.08)',
            color: 'rgba(255,255,255,0.78)',
            fontSize: 14,
            letterSpacing: 2.8,
            fontWeight: 900,
            textTransform: 'uppercase',
          }}
        >
          {source}
        </div>
        {publishedLabel ? (
          <div
            style={{
              padding: '12px 16px',
              borderRadius: 18,
              background: 'rgba(0,0,0,0.18)',
              border: '1px solid rgba(255,255,255,0.08)',
              color: 'rgba(255,255,255,0.78)',
              fontSize: 14,
              letterSpacing: 2.8,
              fontWeight: 900,
              textTransform: 'uppercase',
            }}
          >
            {publishedLabel}
          </div>
        ) : null}
        <div
          style={{
            padding: '12px 16px',
            borderRadius: 18,
            background: 'rgba(0,0,0,0.18)',
            border: '1px solid rgba(255,255,255,0.08)',
            color: 'rgba(255,255,255,0.78)',
            fontSize: 14,
            letterSpacing: 2.8,
            fontWeight: 900,
            textTransform: 'uppercase',
          }}
        >
          {props.language}
        </div>
        <div
          style={{
            padding: '12px 16px',
            borderRadius: 18,
            background: 'rgba(0,0,0,0.18)',
            border: '1px solid rgba(255,255,255,0.08)',
            color: 'rgba(255,255,255,0.78)',
            fontSize: 14,
            letterSpacing: 2.8,
            fontWeight: 900,
            textTransform: 'uppercase',
          }}
        >
          {props.format}
        </div>
        {currentPage ? (
          <div
            style={{
              padding: '12px 16px',
              borderRadius: 18,
              background: 'rgba(0,0,0,0.18)',
              border: '1px solid rgba(255,255,255,0.08)',
              color: 'rgba(255,255,255,0.78)',
              fontSize: 14,
              letterSpacing: 2.8,
              fontWeight: 900,
              textTransform: 'uppercase',
            }}
          >
            {currentPage.pageType.replace(/_/g, ' ')}
          </div>
        ) : null}
        <div
          style={{
            padding: '12px 16px',
            borderRadius: 18,
            background: 'rgba(0,0,0,0.18)',
            border: '1px solid rgba(255,255,255,0.08)',
            color: 'rgba(255,255,255,0.78)',
            fontSize: 14,
            letterSpacing: 2.8,
            fontWeight: 900,
            textTransform: 'uppercase',
          }}
        >
          {Math.round(progress * 100)}%
        </div>
      </div>
    </div>
  );
};

export const DailyAiNewsDynamicV6: React.FC<TimelineProps> = (props) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const pages = React.useMemo(() => getPages(props), [props]);
  const segments = React.useMemo(
    () => [...(props.scenes?.length ? props.scenes : props.audio.segments)].sort((a, b) => a.startMs - b.startMs),
    [props.scenes, props.audio.segments],
  );
  const totalMs = props.renderPlan?.video.totalDurationMs ?? props.totalDurationMs;
  const totalFrames = Math.max(1, msToFrames(totalMs, fps));
  const bgm = props.audio.backgroundMusic;
  const bgmSrc = toAssetSrc(bgm.webSrc ?? bgm.file);
  const voiceDuckLinear = dbToLinear(bgm.volumeWhenVoiceDb);
  const idleDuckLinear = dbToLinear(bgm.volumeWhenNoVoiceDb);
  const currentMs = (frame / fps) * 1000;
  const currentPage =
    pages.find((page) => currentMs >= page.startMs && currentMs < page.endMs) ??
    pages[pages.length - 1];

  const sfxTracks = React.useMemo(() => {
    const all = segments.flatMap((segment) => {
      const direct = normalizeAudioCueList(segment.audio?.highlightSfx);
      const itemSfx = normalizeAudioCueList(segment.sfx);
      return [...direct, ...itemSfx];
    });

    const seen = new Set<string>();
    return all.filter((cue) => {
      const key = `${cue.file}|${cue.atMs}|${cue.volumeDb}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [segments]);

  return (
    <AbsoluteFill
      style={{
        backgroundColor: '#04050b',
        color: '#fff',
        fontFamily: '"Aptos", "Segoe UI", Arial, sans-serif',
      }}
    >
      {bgmSrc ? (
        <Audio
          src={bgmSrc}
          loop
          loopVolumeCurveBehavior="extend"
          volume={(f) => {
            const ms = (f / fps) * 1000;
            const inVoice = segments.some((segment) => ms >= segment.startMs && ms < getSegmentEndMs(segment));
            const duckDb = inVoice ? bgm.volumeWhenVoiceDb : bgm.volumeWhenNoVoiceDb;
            const fadeIn = interpolate(ms, [0, bgm.fadeInMs], [0, 1], {
              extrapolateLeft: 'clamp',
              extrapolateRight: 'clamp',
              easing: Easing.bezier(0.16, 1, 0.3, 1),
            });
            const fadeOutStart = Math.max(0, totalMs - bgm.fadeOutMs);
            const fadeOut = interpolate(ms, [fadeOutStart, totalMs], [1, 0], {
              extrapolateLeft: 'clamp',
              extrapolateRight: 'clamp',
              easing: Easing.bezier(0.42, 0, 1, 1),
            });
            return dbToLinear(duckDb) * fadeIn * fadeOut;
          }}
        />
      ) : null}

      {segments.map((segment, index) => {
        const voiceSrc = toAssetSrc(segment.voice?.file ?? segment.webSrc ?? segment.ttsPath);
        if (!voiceSrc) return null;
        const startFrame = msToFrames(segment.startMs, fps);
        const durationFrames = msToFrames(getSpeechDurationMs(segment), fps);
        const key = getSegmentKey(segment, index);
        return (
          <Sequence key={`${key}-voice`} from={startFrame} durationInFrames={durationFrames} premountFor={fps}>
            <Audio
              src={voiceSrc}
              volume={(f) => {
                const fadeIn = interpolate(f, [0, Math.min(8, durationFrames)], [0, 1], {
                  extrapolateLeft: 'clamp',
                  extrapolateRight: 'clamp',
                });
                const fadeOut = interpolate(f, [Math.max(0, durationFrames - 8), durationFrames], [1, 0], {
                  extrapolateLeft: 'clamp',
                  extrapolateRight: 'clamp',
                });
                return Math.min(fadeIn, fadeOut);
              }}
            />
          </Sequence>
        );
      })}

      {sfxTracks.map((cue, index) => (
        <Sequence
          key={`${cue.cueId}-${index}`}
          from={msToFrames(cue.atMs, fps)}
          durationInFrames={msToFrames(2000, fps)}
          premountFor={Math.round(0.5 * fps)}
        >
          <Audio src={toAssetSrc(cue.file) ?? cue.file} volume={dbToLinear(cue.volumeDb)} />
        </Sequence>
      ))}

      {pages.map((page, index) => {
        const startFrame = msToFrames(page.startMs, fps);
        const durationFrames = Math.max(1, msToFrames(page.durationMs, fps));
        const segment = findSegmentForPage(segments, page);
        return (
          <Sequence
            key={getPageKey(page, index)}
            from={startFrame}
            durationInFrames={durationFrames}
            premountFor={Math.round(0.75 * fps)}
          >
            <PageRenderer page={page} timeline={props} segment={segment} />
          </Sequence>
        );
      })}

      <SceneMeta props={props} currentPage={currentPage} progress={clamp01(frame / totalFrames)} />
    </AbsoluteFill>
  );
};
