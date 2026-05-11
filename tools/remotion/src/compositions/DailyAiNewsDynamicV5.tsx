import React from 'react';
import {
  AbsoluteFill,
  Audio,
  Easing,
  Sequence,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import type {AudioCue, AudioSegment, RenderPlanPage, TimelineProps} from '../types';

const dbToLinear = (db: number) => Math.pow(10, db / 20);
const clamp01 = (value: number) => Math.max(0, Math.min(1, value));

type Theme = {
  bg: string;
  accent: string;
  accent2: string;
  panel: string;
  text: string;
  glow: string;
  scan: string;
};

const PAGE_THEMES: Record<string, Theme> = {
  hook_blast: {
    bg: 'radial-gradient(circle at 18% 18%, rgba(251,191,36,0.26) 0%, transparent 24%), radial-gradient(circle at 84% 16%, rgba(244,63,94,0.22) 0%, transparent 22%), linear-gradient(145deg, #060816 0%, #111632 38%, #1c2356 68%, #05070f 100%)',
    accent: '#fbbf24',
    accent2: '#fb7185',
    panel: 'rgba(7,10,24,0.72)',
    text: '#fff7ed',
    glow: 'rgba(251,191,36,0.28)',
    scan: 'rgba(251,191,36,0.24)',
  },
  stat_spotlight: {
    bg: 'radial-gradient(circle at 14% 20%, rgba(34,211,238,0.24) 0%, transparent 24%), radial-gradient(circle at 84% 18%, rgba(59,130,246,0.22) 0%, transparent 22%), linear-gradient(145deg, #03111a 0%, #0a2037 42%, #0f4c63 74%, #040b14 100%)',
    accent: '#22d3ee',
    accent2: '#60a5fa',
    panel: 'rgba(5,14,28,0.74)',
    text: '#ecfeff',
    glow: 'rgba(34,211,238,0.28)',
    scan: 'rgba(34,211,238,0.22)',
  },
  comparison_split: {
    bg: 'radial-gradient(circle at 22% 80%, rgba(244,63,94,0.24) 0%, transparent 24%), radial-gradient(circle at 82% 16%, rgba(56,189,248,0.22) 0%, transparent 22%), linear-gradient(145deg, #0f0610 0%, #261034 42%, #132a4a 74%, #04070f 100%)',
    accent: '#fb7185',
    accent2: '#38bdf8',
    panel: 'rgba(14,8,22,0.74)',
    text: '#fff1f2',
    glow: 'rgba(251,113,133,0.28)',
    scan: 'rgba(251,113,133,0.22)',
  },
  explainer_stack: {
    bg: 'radial-gradient(circle at 20% 18%, rgba(244,114,182,0.20) 0%, transparent 24%), radial-gradient(circle at 82% 20%, rgba(96,165,250,0.22) 0%, transparent 24%), linear-gradient(145deg, #060815 0%, #141b3a 42%, #172554 74%, #04070f 100%)',
    accent: '#f472b6',
    accent2: '#60a5fa',
    panel: 'rgba(7,12,26,0.74)',
    text: '#fdf2f8',
    glow: 'rgba(244,114,182,0.26)',
    scan: 'rgba(244,114,182,0.20)',
  },
  impact_matrix: {
    bg: 'radial-gradient(circle at 82% 18%, rgba(250,204,21,0.22) 0%, transparent 24%), radial-gradient(circle at 18% 78%, rgba(239,68,68,0.24) 0%, transparent 24%), linear-gradient(145deg, #130708 0%, #281018 42%, #451a87 74%, #070b15 100%)',
    accent: '#facc15',
    accent2: '#ef4444',
    panel: 'rgba(19,9,14,0.76)',
    text: '#fffef2',
    glow: 'rgba(250,204,21,0.28)',
    scan: 'rgba(250,204,21,0.20)',
  },
  takeaway_punch: {
    bg: 'radial-gradient(circle at 20% 20%, rgba(125,211,252,0.22) 0%, transparent 24%), radial-gradient(circle at 82% 16%, rgba(192,132,252,0.20) 0%, transparent 24%), linear-gradient(145deg, #04111c 0%, #132548 44%, #1d4ed8 74%, #060b14 100%)',
    accent: '#7dd3fc',
    accent2: '#c084fc',
    panel: 'rgba(7,15,28,0.74)',
    text: '#eff6ff',
    glow: 'rgba(125,211,252,0.28)',
    scan: 'rgba(125,211,252,0.20)',
  },
};

const getTheme = (page: RenderPlanPage): Theme => {
  const key = page.theme?.backgroundStyle ?? page.pageType;
  return PAGE_THEMES[key] ?? PAGE_THEMES.explainer_stack;
};

const toAssetSrc = (src?: string) => {
  if (!src) return null;
  if (/^https?:\/\//i.test(src)) return src;
  return staticFile(src.replace(/\\/g, '/').replace(/^\/+/, ''));
};

const msToFrames = (ms: number, fps: number) => Math.max(1, Math.round((ms / 1000) * fps));

const isRecord = (value: unknown): value is Record<string, unknown> => {
  return typeof value === 'object' && value !== null;
};

const readString = (value: unknown): string | undefined => {
  return typeof value === 'string' && value.trim() ? value : undefined;
};

const readNumber = (value: unknown): number | undefined => {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
};

type NormalizedSfx = {
  src: string;
  atMs: number;
  volumeDb: number;
  label: string | undefined;
};

const normalizeSfx = (value: unknown): NormalizedSfx[] => {
  if (!Array.isArray(value)) return [];

  return value
    .map((item) => {
      if (!isRecord(item)) return null;
      const src = readString(item.webSrc) ?? readString(item.file) ?? readString(item.path);
      const atMs = readNumber(item.atMs) ?? 0;
      const volumeDb = readNumber(item.volumeDb) ?? -14;
      if (!src) return null;
      return {
        src,
        atMs,
        volumeDb,
        label: readString(item.reason) ?? readString(item.title) ?? readString(item.assetId),
      };
    })
    .filter((item): item is NormalizedSfx => Boolean(item));
};

const dedupeSfx = (items: NormalizedSfx[]) => {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = `${item.src}|${item.atMs}|${item.volumeDb}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

const getSpeechDurationMs = (segment: AudioSegment) => {
  return (
    segment.voice?.durationMs ??
    segment.durationMs ??
    Math.max(0, (segment.endMs ?? segment.startMs) - segment.startMs - (segment.pauseAfterMs ?? 0))
  );
};

const getSegmentKey = (segment: AudioSegment, index: number) => {
  return segment.sceneId ?? segment.id ?? `segment-${index}`;
};

const getPageKey = (page: RenderPlanPage, index: number) => {
  return `${page.pageId}-${index}`;
};

const getCaptionLines = (segment: AudioSegment | undefined, localMs: number, fallback: string[]): string[] => {
  if (segment && Array.isArray(segment.captions) && segment.captions.length > 0) {
    const relativeMs = Math.max(0, localMs);
    const activePhrase =
      segment.captions.find((phrase) => relativeMs >= phrase.startMs && relativeMs < phrase.endMs) ??
      segment.captions[segment.captions.length - 1];

    if (activePhrase?.lines?.length) {
      return activePhrase.lines;
    }

    if (activePhrase?.text) {
      return activePhrase.text.split('\n');
    }
  }

  if (fallback.length > 0) {
    return fallback;
  }

  return [''];
};

const getActiveCue = (cues: AudioCue[], localMs: number) => {
  return cues.find((cue) => Math.abs(localMs - cue.atMs) <= 220);
};

const getPages = (props: TimelineProps) => {
  if (props.renderPlan?.pages?.length) {
    return [...props.renderPlan.pages].sort((a, b) => a.startMs - b.startMs);
  }

  const pages = props.audio.segments.flatMap((segment) =>
    (segment.pageVisuals ?? []).map((page) => ({
      pageId: page.pageId,
      sourceSceneId: page.sourceSceneId,
      pageType: page.pageType,
      durationMs: page.durationMs,
      startMs: page.startMs ?? segment.startMs,
      endMs: page.endMs ?? (page.startMs ?? segment.startMs) + page.durationMs,
      motionEnergy: page.visual.motionEnergy ?? 'medium',
      transitionHint: page.visual.transitionHint,
      transition: page.visual.transitionHint
        ? {
            hint: page.visual.transitionHint,
            preset: page.visual.transitionHint === 'signal_cut' ? 'overlay_flash' : 'wipe',
            durationMs: Math.max(240, Math.round(page.durationMs * 0.08)),
            startOffsetMs: Math.max(0, page.durationMs - Math.round(page.durationMs * 0.12)),
          }
        : undefined,
      beats: {
        activation: {startOffsetMs: 0, endOffsetMs: Math.round(page.durationMs * 0.12)},
        primaryReveal: {startOffsetMs: Math.round(page.durationMs * 0.12), endOffsetMs: Math.round(page.durationMs * 0.35)},
        supportBeat: {startOffsetMs: Math.round(page.durationMs * 0.35), endOffsetMs: Math.round(page.durationMs * 0.58)},
        meaningBeat: {startOffsetMs: Math.round(page.durationMs * 0.58), endOffsetMs: Math.round(page.durationMs * 0.86)},
        exitPrep: {startOffsetMs: Math.round(page.durationMs * 0.86), endOffsetMs: page.durationMs},
      },
      normalizedText: {
        headline: page.visual.headlineText ?? '',
        subheadline: page.visual.bodyText ?? '',
        supportingPoints: page.visual.supportingPoints ?? [],
        keyStat: page.visual.keyStat ?? '',
        quoteText: page.visual.quoteText ?? '',
        visualEmphasis: page.visual.visualRole ? [page.visual.visualRole] : [],
        captionMode: 'phrase_v1',
      },
      captionGroups: [],
      audioCues: [],
      mediaStrategy: page.visual.visualRole,
      mediaAsset: {
        mode: page.visual.visualRole,
        resolved: 'legacy',
      },
      factSourceRefs: [],
      theme: {
        backgroundStyle: page.visual.backgroundStyle ?? page.pageType,
        motionPreset: page.visual.animationPreset ?? page.visual.motionEnergy ?? 'medium',
      },
    })),
  );

  return pages.sort((a, b) => a.startMs - b.startMs);
};

const findSegmentForPage = (segments: AudioSegment[], page: RenderPlanPage) => {
  return (
    segments.find((segment) => segment.sceneId === page.sourceSceneId) ??
    segments.find((segment) => page.startMs >= segment.startMs && page.startMs < segment.startMs + getSpeechDurationMs(segment))
  );
};

const Backdrop: React.FC<{
  page: RenderPlanPage;
  progress: number;
}> = ({page, progress}) => {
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
          left: `${12 + progress * 50}%`,
          bottom: `${7 + progress * 10}%`,
          width: 360,
          height: 360,
          borderRadius: '50%',
          background: `radial-gradient(circle, ${theme.glow} 0%, transparent 68%)`,
          filter: 'blur(24px)',
          opacity: 0.9,
        }}
      />
      <div
        style={{
          position: 'absolute',
          right: -140,
          top: -150,
          width: 640,
          height: 640,
          borderRadius: '50%',
          border: '1px solid rgba(255,255,255,0.08)',
          boxShadow: `0 0 150px ${theme.glow}`,
          opacity: 0.85,
        }}
      />
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'linear-gradient(180deg, rgba(0,0,0,0.10) 0%, rgba(0,0,0,0) 20%, rgba(0,0,0,0) 76%, rgba(0,0,0,0.36) 100%)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: `linear-gradient(90deg, transparent 0%, ${theme.scan} 38%, transparent 60%)`,
          opacity: 0.18 + progress * 0.16,
          mixBlendMode: 'screen',
        }}
      />
    </AbsoluteFill>
  );
};

const SceneShell: React.FC<{
  page: RenderPlanPage;
  children: React.ReactNode;
}> = ({page, children}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const durationFrames = Math.max(1, msToFrames(page.durationMs, fps));
  const theme = getTheme(page);
  const intro = interpolate(frame, [0, 10], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.18, 1, 0.32, 1),
  });
  const exit = interpolate(frame, [Math.max(0, durationFrames - 10), durationFrames], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.42, 0, 1, 1),
  });
  const opacity = Math.min(intro, exit);
  const translateY = interpolate(frame, [0, 12], [42, 0], {extrapolateRight: 'clamp'});
  const scale = interpolate(frame, [0, 12], [1.03, 1], {extrapolateRight: 'clamp'});

  return (
    <AbsoluteFill style={{opacity, color: theme.text, transform: `translateY(${translateY}px) scale(${scale})`}}>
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
            padding: '14px 20px',
            borderRadius: 9999,
            border: `1px solid ${theme.accent}66`,
            background: 'rgba(255,255,255,0.06)',
            backdropFilter: 'blur(14px)',
            fontSize: 18,
            letterSpacing: 3.6,
            fontWeight: 950,
            boxShadow: `0 0 28px ${theme.glow}`,
            textTransform: 'uppercase',
          }}
        >
          Daily AI News / Dynamic V5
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

const Badge: React.FC<{
  label: string;
  tone: string;
}> = ({label, tone}) => (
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
      lineHeight: 0.9,
      fontWeight: 980,
      letterSpacing: -5,
      textTransform: 'uppercase',
      color: 'white',
      textShadow: `0 0 28px ${tone}44`,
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
      bottom: 250,
      maxWidth: 360,
      padding: '14px 18px',
      borderRadius: 20,
      background: 'rgba(255,255,255,0.08)',
      border: `1px solid ${tone}55`,
      boxShadow: '0 18px 48px rgba(0,0,0,0.30)',
      backdropFilter: 'blur(16px)',
    }}
  >
    <div style={{fontSize: 13, letterSpacing: 3.2, color: 'rgba(255,255,255,0.64)', fontWeight: 900}}>{cue.type.toUpperCase()}</div>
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

const CaptionStack: React.FC<{
  segment?: AudioSegment;
  page: RenderPlanPage;
}> = ({segment, page}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const localMs = (frame / fps) * 1000;
  const pageLocalMs = Math.max(0, page.startMs - (segment?.startMs ?? page.startMs)) + localMs;
  const lines = getCaptionLines(segment, pageLocalMs, [
    page.normalizedText.headline,
    page.normalizedText.subheadline,
  ]);
  const theme = getTheme(page);
  const isEmpty = lines.length === 0 || (lines.length === 1 && lines[0] === '');
  if (isEmpty) return null;

  return (
    <div style={{position: 'absolute', left: 46, right: 46, bottom: 84}}>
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
          <div style={{fontSize: 14, letterSpacing: 4.2, color: 'rgba(255,255,255,0.70)', fontWeight: 900}}>CAPTION</div>
          <div style={{fontSize: 13, letterSpacing: 3.2, color: theme.accent, fontWeight: 900}}>
            {segment?.sceneId ?? page.sourceSceneId}
          </div>
        </div>
        <div style={{display: 'flex', flexDirection: 'column', gap: 8}}>
          {lines.map((line, index) => (
            <div
              key={`${page.pageId}-caption-${index}`}
              style={{
                position: 'relative',
                fontSize: lines.length > 1 ? 48 : 56,
                lineHeight: 1.05,
                fontWeight: 960,
                letterSpacing: -1.2,
                color: 'rgba(255,255,255,0.20)',
                textTransform: 'uppercase',
              }}
            >
              {line}
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  width: '100%',
                  overflow: 'hidden',
                  whiteSpace: 'nowrap',
                  color: '#ffffff',
                  textShadow: '0 0 18px rgba(255,255,255,0.34)',
                }}
              >
                {line}
              </div>
            </div>
          ))}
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
  const local = frame;
  if (local < startFrame || local > startFrame + durationFrames) {
    return null;
  }

  const t = clamp01((local - startFrame) / durationFrames);
  const strength = transition.preset === 'overlay_flash' ? 1 - Math.abs(t * 2 - 1) : 1 - t;

  if (transition.preset === 'overlay_flash') {
    return (
      <AbsoluteFill
        style={{
          pointerEvents: 'none',
          background: `radial-gradient(circle at 50% 50%, rgba(255,255,255,${0.32 * strength}) 0%, rgba(255,255,255,${0.16 * strength}) 26%, transparent 68%)`,
          mixBlendMode: 'screen',
          opacity: 0.8 * strength,
        }}
      />
    );
  }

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
          background: `linear-gradient(90deg, transparent 0%, ${theme.accent}22 50%, transparent 100%)`,
          opacity: 0.4,
        }}
      />
    </AbsoluteFill>
  );
};

const HookBlastPage: React.FC<{page: RenderPlanPage; segment?: AudioSegment}> = ({page, segment}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const theme = getTheme(page);
  const punch = 0.92 + spring({fps, frame, config: {damping: 13, stiffness: 140}}) * 0.08;
  const scale = interpolate(frame, [0, 14], [1.06, 1], {extrapolateRight: 'clamp'});
  const cue = getActiveCue(page.audioCues, page.startMs + (frame / fps) * 1000);

  return (
    <SceneShell page={page}>
      <div style={{position: 'absolute', left: 62, right: 62, top: 176}}>
        <Badge label="Breaking signal" tone={theme.accent} />
        <div style={{height: 18}} />
        <div style={{transform: `scale(${scale * punch})`, transformOrigin: 'left center'}}>
          <SectionTitle title={page.normalizedText.headline} tone={theme.accent} size={118} />
        </div>
        <div style={{height: 20}} />
        <Pills items={page.normalizedText.supportingPoints} tone={theme.accent} />
        <div style={{height: 28}} />
        <div style={{maxWidth: 980, fontSize: 42, lineHeight: 1.16, color: 'rgba(255,255,255,0.92)'}}>
          {page.normalizedText.subheadline}
        </div>
      </div>
      {cue ? <CueBadge cue={cue} tone={theme.accent} /> : null}
      <CaptionStack page={page} segment={segment} />
      <TransitionFlash page={page} />
    </SceneShell>
  );
};

const StatSpotlightPage: React.FC<{page: RenderPlanPage; segment?: AudioSegment}> = ({page, segment}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const theme = getTheme(page);
  const statPulse = 0.94 + spring({fps, frame, config: {damping: 16, stiffness: 120}}) * 0.06;
  const digitLift = interpolate(frame, [0, 12], [46, 0], {extrapolateRight: 'clamp'});
  const cue = getActiveCue(page.audioCues, page.startMs + (frame / fps) * 1000);

  return (
    <SceneShell page={page}>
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
            {page.normalizedText.keyStat || 'AI'}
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
          <div style={{fontSize: 96, lineHeight: 0.9, fontWeight: 960, letterSpacing: -4, transform: `translateY(${digitLift}px)`}}>
            {page.normalizedText.headline}
          </div>
          <div style={{height: 18}} />
          <div style={{fontSize: 38, lineHeight: 1.16, color: 'rgba(255,255,255,0.92)'}}>
            {page.normalizedText.subheadline}
          </div>
        </div>
      </div>
      {cue ? <CueBadge cue={cue} tone={theme.accent} /> : null}
      <CaptionStack page={page} segment={segment} />
      <TransitionFlash page={page} />
    </SceneShell>
  );
};

const ComparisonSplitPage: React.FC<{page: RenderPlanPage; segment?: AudioSegment}> = ({page, segment}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const theme = getTheme(page);
  const cue = getActiveCue(page.audioCues, page.startMs + (frame / fps) * 1000);
  return (
    <SceneShell page={page}>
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
          <div style={{fontSize: 18, letterSpacing: 4.4, color: theme.accent, fontWeight: 950}}>Conflict line</div>
          <div style={{height: 16}} />
          <SectionTitle title={page.normalizedText.headline} tone={theme.accent} size={88} />
          <div style={{height: 22}} />
          <div style={{fontSize: 34, lineHeight: 1.16, color: 'rgba(255,255,255,0.90)'}}>
            {page.normalizedText.subheadline}
          </div>
        </div>
        <div
          style={{
            borderRadius: 38,
            background: 'rgba(5,10,22,0.68)',
            border: '1px solid rgba(255,255,255,0.12)',
            padding: 32,
          }}
        >
          <div style={{fontSize: 18, letterSpacing: 4.4, color: theme.accent2, fontWeight: 950}}>Pressure map</div>
          <div style={{height: 16}} />
          <div style={{display: 'grid', gap: 12}}>
            {page.normalizedText.supportingPoints.slice(0, 4).map((point, index) => (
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
      <CaptionStack page={page} segment={segment} />
      <TransitionFlash page={page} />
    </SceneShell>
  );
};

const ExplainerStackPage: React.FC<{page: RenderPlanPage; segment?: AudioSegment}> = ({page, segment}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const theme = getTheme(page);
  const cue = getActiveCue(page.audioCues, page.startMs + (frame / fps) * 1000);
  return (
    <SceneShell page={page}>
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
          <SectionTitle title={page.normalizedText.headline} tone={theme.accent} size={92} />
          <div style={{height: 22}} />
          <div style={{fontSize: 38, lineHeight: 1.17, color: 'rgba(255,255,255,0.92)'}}>
            {page.normalizedText.subheadline}
          </div>
        </div>
        <div style={{display: 'grid', gap: 12}}>
          {page.normalizedText.supportingPoints.slice(0, 3).map((point, index) => (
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
      <CaptionStack page={page} segment={segment} />
      <TransitionFlash page={page} />
    </SceneShell>
  );
};

const ImpactMatrixPage: React.FC<{page: RenderPlanPage; segment?: AudioSegment}> = ({page, segment}) => {
  const theme = getTheme(page);
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const cue = getActiveCue(page.audioCues, page.startMs + (frame / fps) * 1000);
  const pulse = 0.94 + spring({fps, frame, config: {damping: 15, stiffness: 130}}) * 0.06;
  return (
    <SceneShell page={page}>
      <div
        style={{
          position: 'absolute',
          left: 74,
          right: 74,
          top: 200,
          bottom: 210,
          display: 'grid',
          gridTemplateColumns: '1.12fr 0.88fr',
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
            <SectionTitle title={page.normalizedText.headline} tone={theme.accent} size={108} />
          </div>
          <div style={{height: 22}} />
          <div style={{fontSize: 40, lineHeight: 1.17, color: 'rgba(255,255,255,0.92)'}}>
            {page.normalizedText.subheadline}
          </div>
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
          {(page.normalizedText.visualEmphasis.length > 0
            ? page.normalizedText.visualEmphasis
            : page.normalizedText.supportingPoints
          )
            .slice(0, 4)
            .map((item, index) => (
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
      <CaptionStack page={page} segment={segment} />
      <TransitionFlash page={page} />
    </SceneShell>
  );
};

const TakeawayPunchPage: React.FC<{page: RenderPlanPage; segment?: AudioSegment}> = ({page, segment}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const theme = getTheme(page);
  const cue = getActiveCue(page.audioCues, page.startMs + (frame / fps) * 1000);
  return (
    <SceneShell page={page}>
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
        <SectionTitle title={page.normalizedText.headline} tone={theme.accent} size={104} />
        <div style={{height: 24}} />
        <div style={{maxWidth: 860, fontSize: 40, lineHeight: 1.18, color: 'rgba(255,255,255,0.92)'}}>
          {page.normalizedText.subheadline}
        </div>
        <div style={{height: 26}} />
        <Pills items={page.normalizedText.supportingPoints} tone={theme.accent} />
      </div>
      {cue ? <CueBadge cue={cue} tone={theme.accent} /> : null}
      <CaptionStack page={page} segment={segment} />
      <TransitionFlash page={page} />
    </SceneShell>
  );
};

const PageRenderer: React.FC<{
  page: RenderPlanPage;
  segment?: AudioSegment;
}> = ({page, segment}) => {
  switch (page.pageType) {
    case 'hook_blast':
      return <HookBlastPage page={page} segment={segment} />;
    case 'stat_spotlight':
      return <StatSpotlightPage page={page} segment={segment} />;
    case 'comparison_split':
      return <ComparisonSplitPage page={page} segment={segment} />;
    case 'impact_matrix':
      return <ImpactMatrixPage page={page} segment={segment} />;
    case 'takeaway_punch':
      return <TakeawayPunchPage page={page} segment={segment} />;
    case 'explainer_stack':
    default:
      return <ExplainerStackPage page={page} segment={segment} />;
  }
};

const MetaBar: React.FC<{
  props: TimelineProps;
  progress: number;
}> = ({props, progress}) => {
  const article = isRecord(props.article) ? props.article : undefined;
  const source = readString(article?.source) ?? 'news';
  const publishedAt = readString(article?.publishedAt);
  const publishedLabel = publishedAt ? new Date(publishedAt).toLocaleDateString('vi-VN') : null;
  return (
    <div style={{position: 'absolute', left: 42, right: 42, top: 108, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16}}>
      <div
        style={{
          maxWidth: '62%',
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

export const DailyAiNewsDynamicV5: React.FC<TimelineProps> = (props) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const pages = getPages(props);
  const segments = [...props.audio.segments].sort((a, b) => a.startMs - b.startMs);
  const totalFrames = Math.max(1, msToFrames(props.totalDurationMs, fps));
  const bgmSrc = toAssetSrc(props.audio.backgroundMusic.webSrc ?? props.audio.backgroundMusic.file);
  const speakVolume = dbToLinear(props.audio.backgroundMusic.volumeWhenVoiceDb);
  const idleVolume = dbToLinear(props.audio.backgroundMusic.volumeWhenNoVoiceDb);

  const allSfx = dedupeSfx(
    segments.flatMap((segment) => {
      const directSfx = normalizeSfx(segment.sfx);
      const audioCues = normalizeSfx(isRecord(segment.audio) ? segment.audio.highlightSfx : undefined);
      return [...directSfx, ...audioCues];
    }),
  );

  return (
    <AbsoluteFill style={{backgroundColor: '#04050b', color: '#fff', fontFamily: '"Arial Black", "Helvetica Neue", Arial, sans-serif'}}>
      {bgmSrc ? (
        <Audio
          src={bgmSrc}
          volume={(f) => {
            const ms = (f / fps) * 1000;
            const inVoice = segments.some((segment) => {
              const speechEnd = segment.startMs + getSpeechDurationMs(segment);
              return ms >= segment.startMs && ms < speechEnd;
            });
            return inVoice ? speakVolume : idleVolume;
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
          <Sequence key={`${key}-voice`} from={startFrame} durationInFrames={durationFrames}>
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

      {allSfx.map((sfx, index) => {
        const startFrame = msToFrames(sfx.atMs, fps);
        const durationFrames = msToFrames(1100, fps);
        return (
          <Sequence key={`${sfx.src}-${index}`} from={startFrame} durationInFrames={durationFrames}>
            <Audio src={toAssetSrc(sfx.src) ?? sfx.src} volume={dbToLinear(sfx.volumeDb)} />
          </Sequence>
        );
      })}

      {pages.map((page, index) => {
        const startFrame = msToFrames(page.startMs, fps);
        const durationFrames = Math.max(1, msToFrames(page.durationMs, fps));
        const segment = findSegmentForPage(segments, page);
        return (
          <Sequence key={getPageKey(page, index)} from={startFrame} durationInFrames={durationFrames}>
            <PageRenderer page={page} segment={segment} />
          </Sequence>
        );
      })}

      <MetaBar
        props={props}
        progress={clamp01(frame / totalFrames)}
      />
      <TimelineBar progress={clamp01(frame / totalFrames)} tone={getTheme(pages[0] ?? {
        pageId: 'fallback',
        sourceSceneId: 'fallback',
        pageType: 'explainer_stack',
        durationMs: props.totalDurationMs,
        startMs: 0,
        endMs: props.totalDurationMs,
        motionEnergy: 'medium',
        beats: {
          activation: {startOffsetMs: 0, endOffsetMs: 1},
          primaryReveal: {startOffsetMs: 1, endOffsetMs: 2},
          supportBeat: {startOffsetMs: 2, endOffsetMs: 3},
          meaningBeat: {startOffsetMs: 3, endOffsetMs: 4},
          exitPrep: {startOffsetMs: 4, endOffsetMs: 5},
        },
        normalizedText: {
          headline: props.title,
          subheadline: props.title,
          supportingPoints: [],
          keyStat: '',
          quoteText: '',
          visualEmphasis: [],
          captionMode: 'phrase_v1',
        },
        captionGroups: [],
        audioCues: [],
      }).accent} />
    </AbsoluteFill>
  );
};
