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
import type {
  AudioCue,
  AudioSegment,
  CaptionGroup,
  RenderPlanPage,
  TimelineProps,
} from '../types';

const dbToLinear = (db: number) => Math.pow(10, db / 20);
const clamp01 = (value: number) => Math.max(0, Math.min(1, value));

const PAGE_THEME: Record<
  string,
  {
    bg: string;
    accent: string;
    edge: string;
    panel: string;
    text: string;
    glow: string;
  }
> = {
  hook_blast: {
    bg: 'radial-gradient(circle at 18% 18%, rgba(250,204,21,0.22) 0%, transparent 26%), radial-gradient(circle at 84% 14%, rgba(236,72,153,0.24) 0%, transparent 24%), linear-gradient(145deg, #09090f 0%, #1d1034 38%, #221b52 68%, #08111f 100%)',
    accent: '#fbbf24',
    edge: '#ec4899',
    panel: 'rgba(11,12,26,0.74)',
    text: '#fffdf5',
    glow: 'rgba(251,191,36,0.28)',
  },
  stat_spotlight: {
    bg: 'radial-gradient(circle at 16% 20%, rgba(34,211,238,0.22) 0%, transparent 24%), radial-gradient(circle at 84% 18%, rgba(59,130,246,0.24) 0%, transparent 24%), linear-gradient(145deg, #041018 0%, #0b2037 42%, #0e4f63 74%, #06111d 100%)',
    accent: '#22d3ee',
    edge: '#60a5fa',
    panel: 'rgba(6,14,28,0.74)',
    text: '#ecfeff',
    glow: 'rgba(34,211,238,0.28)',
  },
  comparison_split: {
    bg: 'radial-gradient(circle at 22% 80%, rgba(244,63,94,0.22) 0%, transparent 24%), radial-gradient(circle at 82% 18%, rgba(56,189,248,0.24) 0%, transparent 22%), linear-gradient(145deg, #100510 0%, #281334 42%, #152949 74%, #050916 100%)',
    accent: '#fb7185',
    edge: '#38bdf8',
    panel: 'rgba(16,8,24,0.76)',
    text: '#fff1f2',
    glow: 'rgba(251,113,133,0.28)',
  },
  timeline_flow: {
    bg: 'radial-gradient(circle at 18% 18%, rgba(74,222,128,0.20) 0%, transparent 24%), radial-gradient(circle at 84% 18%, rgba(34,211,238,0.22) 0%, transparent 24%), linear-gradient(145deg, #071118 0%, #10233d 38%, #0f766e 72%, #07111b 100%)',
    accent: '#4ade80',
    edge: '#22d3ee',
    panel: 'rgba(7,16,26,0.74)',
    text: '#f0fdf4',
    glow: 'rgba(74,222,128,0.26)',
  },
  quote_focus: {
    bg: 'radial-gradient(circle at 18% 16%, rgba(245,158,11,0.22) 0%, transparent 24%), radial-gradient(circle at 82% 20%, rgba(168,85,247,0.24) 0%, transparent 24%), linear-gradient(145deg, #120b1f 0%, #28163f 42%, #312e81 74%, #070b18 100%)',
    accent: '#f59e0b',
    edge: '#a855f7',
    panel: 'rgba(16,10,28,0.76)',
    text: '#fff7ed',
    glow: 'rgba(245,158,11,0.24)',
  },
  explainer_stack: {
    bg: 'radial-gradient(circle at 22% 16%, rgba(236,72,153,0.18) 0%, transparent 24%), radial-gradient(circle at 82% 22%, rgba(59,130,246,0.24) 0%, transparent 24%), linear-gradient(145deg, #070915 0%, #151b3b 42%, #172554 74%, #050814 100%)',
    accent: '#f472b6',
    edge: '#60a5fa',
    panel: 'rgba(8,14,28,0.74)',
    text: '#fdf2f8',
    glow: 'rgba(244,114,182,0.24)',
  },
  impact_matrix: {
    bg: 'radial-gradient(circle at 80% 18%, rgba(250,204,21,0.22) 0%, transparent 24%), radial-gradient(circle at 18% 80%, rgba(239,68,68,0.24) 0%, transparent 24%), linear-gradient(145deg, #140709 0%, #2d0d14 42%, #4c1d95 74%, #0b1020 100%)',
    accent: '#facc15',
    edge: '#ef4444',
    panel: 'rgba(24,10,15,0.76)',
    text: '#fffef2',
    glow: 'rgba(250,204,21,0.26)',
  },
  takeaway_punch: {
    bg: 'radial-gradient(circle at 22% 22%, rgba(125,211,252,0.22) 0%, transparent 24%), radial-gradient(circle at 82% 18%, rgba(192,132,252,0.22) 0%, transparent 24%), linear-gradient(145deg, #06101c 0%, #15274a 44%, #1d4ed8 74%, #0c1426 100%)',
    accent: '#7dd3fc',
    edge: '#c084fc',
    panel: 'rgba(8,17,31,0.74)',
    text: '#eff6ff',
    glow: 'rgba(125,211,252,0.28)',
  },
};

const getTheme = (pageType: string) => PAGE_THEME[pageType] ?? PAGE_THEME.explainer_stack;

const buildPages = (props: TimelineProps): RenderPlanPage[] => {
  if (props.renderPlan?.pages?.length) {
    return props.renderPlan.pages;
  }

  return props.audio.segments.flatMap((segment) =>
    (segment.pageVisuals ?? []).map((page) => ({
      pageId: page.pageId,
      sourceSceneId: page.sourceSceneId,
      pageType: page.pageType,
      startMs: page.startMs ?? segment.startMs,
      durationMs: page.durationMs,
      endMs: page.endMs ?? (page.startMs ?? segment.startMs) + page.durationMs,
      motionEnergy: page.visual.motionEnergy ?? 'medium',
      transitionHint: page.visual.transitionHint,
      beats: {
        activation: {startOffsetMs: 0, endOffsetMs: Math.round(page.durationMs * 0.18)},
        primaryReveal: {startOffsetMs: Math.round(page.durationMs * 0.18), endOffsetMs: Math.round(page.durationMs * 0.46)},
        supportBeat: {startOffsetMs: Math.round(page.durationMs * 0.46), endOffsetMs: Math.round(page.durationMs * 0.68)},
        meaningBeat: {startOffsetMs: Math.round(page.durationMs * 0.68), endOffsetMs: Math.round(page.durationMs * 0.86)},
        exitPrep: {startOffsetMs: Math.round(page.durationMs * 0.86), endOffsetMs: page.durationMs},
      },
      normalizedText: {
        headline: page.visual.headlineText ?? '',
        subheadline: page.visual.bodyText ?? '',
        supportingPoints: page.visual.supportingPoints ?? [],
        keyStat: page.visual.keyStat ?? '',
        quoteText: page.visual.quoteText ?? '',
        visualEmphasis: [],
        captionMode: 'phrase_v1',
      },
      captionGroups: [],
      audioCues: [],
      mediaStrategy: page.visual.visualRole ?? 'icon_stack',
      mediaAsset: {mode: page.visual.visualRole ?? 'icon_stack', resolved: 'legacy'},
      factSourceRefs: [],
      theme: {
        backgroundStyle: page.visual.backgroundStyle ?? `theme_${page.pageType}`,
        motionPreset: page.visual.animationPreset ?? page.visual.motionEnergy ?? 'medium',
      },
    })),
  );
};

const findSegmentForPage = (segments: AudioSegment[], page: RenderPlanPage) => {
  return (
    segments.find((segment) => segment.sceneId === page.sourceSceneId) ??
    segments.find((segment) => page.startMs >= segment.startMs && page.startMs < segment.startMs + (segment.durationMs ?? 0))
  );
};

const getCaptionText = (group: CaptionGroup | undefined, segment: AudioSegment | undefined, localMs: number) => {
  if (segment && Array.isArray(segment.captions) && segment.captions.length > 0) {
    const phrase =
      segment.captions.find((item) => localMs >= item.startMs && localMs < item.endMs) ??
      segment.captions[segment.captions.length - 1];
    if (phrase?.lines?.length) {
      return phrase.lines;
    }
  }

  if (segment?.text || segment?.screenText || segment?.spokenText) {
    return [segment.text || segment.screenText || segment.spokenText || ''];
  }

  if (group?.subtitleFile || group?.captionFile) {
    return ['CAPTION TRACK READY'];
  }

  return [];
};

const getCueAtPage = (audioCues: AudioCue[], localMs: number) => {
  return audioCues.find((cue) => Math.abs(localMs - cue.atMs) <= 240);
};

const Backdrop: React.FC<{page: RenderPlanPage; progress: number}> = ({page, progress}) => {
  const theme = getTheme(page.pageType);
  const energy = page.motionEnergy ?? 'medium';
  const flowScale = energy === 'high' ? 1.08 : energy === 'low' ? 1.02 : 1.05;

  return (
    <AbsoluteFill>
      <AbsoluteFill style={{background: theme.bg}} />
      <div
        style={{
          position: 'absolute',
          inset: '-12%',
          background:
            'repeating-linear-gradient(90deg, rgba(255,255,255,0.05) 0px, rgba(255,255,255,0.05) 1px, transparent 1px, transparent 84px), repeating-linear-gradient(0deg, rgba(255,255,255,0.04) 0px, rgba(255,255,255,0.04) 1px, transparent 1px, transparent 84px)',
          opacity: 0.16,
          transform: `translate(${progress * 52}px, ${-progress * 30}px) scale(${flowScale})`,
        }}
      />
      <div
        style={{
          position: 'absolute',
          right: -120,
          top: -140,
          width: 560,
          height: 560,
          borderRadius: '50%',
          boxShadow: `0 0 150px ${theme.glow}`,
          opacity: 0.82,
          border: '1px solid rgba(255,255,255,0.08)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: `${12 + progress * 58}%`,
          bottom: `${6 + progress * 12}%`,
          width: 340,
          height: 340,
          borderRadius: '50%',
          background: `radial-gradient(circle, ${theme.glow} 0%, transparent 68%)`,
          filter: 'blur(24px)',
          opacity: 0.95,
        }}
      />
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: 'linear-gradient(180deg, rgba(0,0,0,0.12) 0%, rgba(0,0,0,0) 24%, rgba(0,0,0,0) 76%, rgba(0,0,0,0.34) 100%)',
        }}
      />
    </AbsoluteFill>
  );
};

const PageChrome: React.FC<{page: RenderPlanPage; children: React.ReactNode}> = ({page, children}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const durationFrames = Math.max(1, Math.round((page.durationMs / 1000) * fps));
  const theme = getTheme(page.pageType);
  const beats = page.beats;
  const activationFrames = Math.max(1, Math.round(((beats.activation.endOffsetMs - beats.activation.startOffsetMs) / 1000) * fps));
  const exitStartFrames = Math.max(0, Math.round((beats.exitPrep.startOffsetMs / 1000) * fps));
  const opacity = interpolate(frame, [0, activationFrames, exitStartFrames, durationFrames], [0, 1, 1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.22, 1, 0.36, 1),
  });
  const lift = interpolate(frame, [0, activationFrames], [48, 0], {extrapolateRight: 'clamp'});

  return (
    <AbsoluteFill style={{opacity, transform: `translateY(${lift}px)`, color: theme.text}}>
      <Backdrop page={page} progress={frame / durationFrames} />
      <div style={{position: 'absolute', top: 42, left: 46, right: 46, display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
        <div style={{padding: '14px 20px', borderRadius: 9999, border: `1px solid ${theme.accent}66`, background: 'rgba(255,255,255,0.06)', backdropFilter: 'blur(12px)', fontSize: 19, letterSpacing: 3.6, fontWeight: 950, boxShadow: `0 0 28px ${theme.glow}`}}>
          DAILY AI NEWS / DYNAMIC V4
        </div>
        <div style={{padding: '12px 18px', borderRadius: 9999, background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.10)', fontSize: 15, letterSpacing: 3.4, color: 'rgba(255,255,255,0.82)', fontWeight: 900}}>
          {page.pageType.replace(/_/g, ' ').toUpperCase()} / {(page.motionEnergy ?? 'medium').toUpperCase()}
        </div>
      </div>
      {children}
    </AbsoluteFill>
  );
};

const HeroHeadline: React.FC<{page: RenderPlanPage}> = ({page}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const scale = 0.92 + spring({fps, frame, config: {damping: 14, stiffness: 130}}) * 0.08;
  return (
    <div style={{marginTop: 18, fontSize: 118, fontWeight: 980, letterSpacing: -6, lineHeight: 0.88, textTransform: 'uppercase', transform: `scale(${scale})`, transformOrigin: 'left center'}}>
      {page.normalizedText.headline}
    </div>
  );
};

const HookBlastPage: React.FC<{page: RenderPlanPage}> = ({page}) => (
  <PageChrome page={page}>
    <div style={{position: 'absolute', left: 62, right: 62, top: 176}}>
      <div style={{display: 'inline-flex', padding: '10px 18px', borderRadius: 9999, background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.14)', fontSize: 22, letterSpacing: 5, fontWeight: 950}}>
        BREAKING WAVE
      </div>
      <HeroHeadline page={page} />
      <div style={{marginTop: 22, display: 'flex', gap: 14, flexWrap: 'wrap'}}>
        {page.normalizedText.supportingPoints.slice(0, 3).map((point, index) => (
          <div key={index} style={{padding: '12px 18px', borderRadius: 18, background: 'rgba(255,255,255,0.07)', border: '1px solid rgba(255,255,255,0.12)', fontSize: 24, fontWeight: 800}}>
            {point}
          </div>
        ))}
      </div>
      <div style={{marginTop: 28, maxWidth: 940, fontSize: 42, lineHeight: 1.15, color: 'rgba(255,255,255,0.92)'}}>{page.normalizedText.subheadline}</div>
    </div>
  </PageChrome>
);

const StatSpotlightPage: React.FC<{page: RenderPlanPage}> = ({page}) => (
  <PageChrome page={page}>
    <div style={{position: 'absolute', left: 56, right: 56, top: 194, bottom: 210, display: 'grid', gridTemplateColumns: '0.9fr 1.1fr', gap: 22}}>
      <div style={{borderRadius: 40, background: 'rgba(255,255,255,0.07)', border: '1px solid rgba(255,255,255,0.10)', padding: 32, display: 'flex', flexDirection: 'column', justifyContent: 'space-between'}}>
        <div style={{fontSize: 18, letterSpacing: 4, color: '#67e8f9', fontWeight: 950}}>SURGE METRIC</div>
        <div style={{fontSize: 140, lineHeight: 0.86, fontWeight: 980, letterSpacing: -7}}>{page.normalizedText.keyStat || 'AI'}</div>
        <div style={{display: 'grid', gap: 10}}>
          {page.normalizedText.supportingPoints.slice(0, 2).map((point, index) => (
            <div key={index} style={{fontSize: 26, lineHeight: 1.15, color: 'rgba(255,255,255,0.86)'}}>{point}</div>
          ))}
        </div>
      </div>
      <div style={{borderRadius: 40, background: 'rgba(6,11,22,0.68)', border: '1px solid rgba(255,255,255,0.12)', padding: '34px 36px'}}>
        <div style={{fontSize: 96, lineHeight: 0.9, fontWeight: 960, letterSpacing: -4}}>{page.normalizedText.headline}</div>
        <div style={{marginTop: 20, fontSize: 38, lineHeight: 1.16, color: 'rgba(255,255,255,0.92)'}}>{page.normalizedText.subheadline}</div>
      </div>
    </div>
  </PageChrome>
);

const ComparisonSplitPage: React.FC<{page: RenderPlanPage}> = ({page}) => (
  <PageChrome page={page}>
    <div style={{position: 'absolute', left: 62, right: 62, top: 196, bottom: 214, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 18}}>
      <div style={{borderRadius: 38, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.10)', padding: 32}}>
        <div style={{fontSize: 19, letterSpacing: 4.4, color: '#fb7185', fontWeight: 950}}>FLASHPOINT</div>
        <div style={{marginTop: 18, fontSize: 88, lineHeight: 0.92, fontWeight: 960, letterSpacing: -4}}>{page.normalizedText.headline}</div>
        <div style={{marginTop: 22, fontSize: 34, lineHeight: 1.16, color: 'rgba(255,255,255,0.90)'}}>{page.normalizedText.subheadline}</div>
      </div>
      <div style={{borderRadius: 38, background: 'rgba(5,10,22,0.68)', border: '1px solid rgba(255,255,255,0.12)', padding: 32}}>
        <div style={{fontSize: 19, letterSpacing: 4.4, color: '#38bdf8', fontWeight: 950}}>COLLISION MAP</div>
        <div style={{marginTop: 20, display: 'grid', gap: 12}}>
          {page.normalizedText.supportingPoints.slice(0, 4).map((point, index) => (
            <div key={index} style={{padding: '16px 18px', borderRadius: 20, background: 'rgba(255,255,255,0.06)', fontSize: 28, lineHeight: 1.14, fontWeight: 750}}>{point}</div>
          ))}
        </div>
      </div>
    </div>
  </PageChrome>
);

const TimelineFlowPage: React.FC<{page: RenderPlanPage}> = ({page}) => (
  <PageChrome page={page}>
    <div style={{position: 'absolute', left: 70, right: 70, top: 188, bottom: 220}}>
      <div style={{fontSize: 20, letterSpacing: 4.4, color: '#4ade80', fontWeight: 950}}>TIMELINE FLOW</div>
      <div style={{marginTop: 16, fontSize: 94, lineHeight: 0.9, fontWeight: 970, letterSpacing: -4}}>{page.normalizedText.headline}</div>
      <div style={{marginTop: 20, fontSize: 38, lineHeight: 1.16, maxWidth: 860, color: 'rgba(255,255,255,0.92)'}}>{page.normalizedText.subheadline}</div>
      <div style={{marginTop: 36, display: 'grid', gap: 14}}>
        {page.normalizedText.supportingPoints.slice(0, 4).map((point, index) => (
          <div key={index} style={{display: 'grid', gridTemplateColumns: '78px 1fr', gap: 16, alignItems: 'center'}}>
            <div style={{height: 78, width: 78, borderRadius: '50%', background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 28, fontWeight: 900}}>
              {index + 1}
            </div>
            <div style={{padding: '18px 22px', borderRadius: 24, background: 'rgba(255,255,255,0.06)', fontSize: 28, lineHeight: 1.14, fontWeight: 760}}>{point}</div>
          </div>
        ))}
      </div>
    </div>
  </PageChrome>
);

const QuoteFocusPage: React.FC<{page: RenderPlanPage}> = ({page}) => (
  <PageChrome page={page}>
    <div style={{position: 'absolute', left: 86, right: 86, top: 212, bottom: 224, borderRadius: 44, background: 'rgba(12,10,26,0.80)', border: '1px solid rgba(255,255,255,0.12)', padding: '40px 44px', display: 'flex', flexDirection: 'column', justifyContent: 'center', textAlign: 'center'}}>
      <div style={{fontSize: 20, letterSpacing: 5, color: '#f59e0b', fontWeight: 950}}>QUOTE TRIGGER</div>
      <div style={{marginTop: 18, fontSize: 84, lineHeight: 0.94, fontWeight: 960, letterSpacing: -4}}>{page.normalizedText.headline}</div>
      <div style={{marginTop: 22, fontSize: 48, lineHeight: 1.16, fontStyle: 'italic', color: 'rgba(255,255,255,0.94)'}}>{page.normalizedText.quoteText || page.normalizedText.subheadline}</div>
    </div>
  </PageChrome>
);

const ExplainerStackPage: React.FC<{page: RenderPlanPage}> = ({page}) => (
  <PageChrome page={page}>
    <div style={{position: 'absolute', left: 66, right: 66, top: 194, bottom: 212, display: 'grid', gridTemplateColumns: '1.08fr 0.92fr', gap: 22}}>
      <div style={{borderRadius: 40, background: 'rgba(6,11,24,0.70)', border: '1px solid rgba(255,255,255,0.12)', padding: '34px 36px'}}>
        <div style={{fontSize: 20, letterSpacing: 4.2, color: '#f472b6', fontWeight: 950}}>WHY IT MATTERS</div>
        <div style={{marginTop: 18, fontSize: 92, lineHeight: 0.92, fontWeight: 960, letterSpacing: -4}}>{page.normalizedText.headline}</div>
        <div style={{marginTop: 24, fontSize: 38, lineHeight: 1.17, color: 'rgba(255,255,255,0.92)'}}>{page.normalizedText.subheadline}</div>
      </div>
      <div style={{display: 'grid', gap: 12}}>
        {page.normalizedText.supportingPoints.slice(0, 3).map((point, index) => (
          <div key={index} style={{borderRadius: 24, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', padding: 22, fontSize: 28, lineHeight: 1.14, fontWeight: 780}}>{point}</div>
        ))}
      </div>
    </div>
  </PageChrome>
);

const ImpactMatrixPage: React.FC<{page: RenderPlanPage}> = ({page}) => (
  <PageChrome page={page}>
    <div style={{position: 'absolute', left: 74, right: 74, top: 200, bottom: 210, display: 'grid', gridTemplateColumns: '1.15fr 0.85fr', gap: 20}}>
      <div style={{borderRadius: 42, background: 'rgba(18,8,16,0.78)', border: '1px solid rgba(255,255,255,0.12)', padding: '36px 38px'}}>
        <div style={{fontSize: 20, letterSpacing: 5, color: '#facc15', fontWeight: 950}}>IMPACT MATRIX</div>
        <div style={{marginTop: 18, fontSize: 112, lineHeight: 0.88, fontWeight: 980, letterSpacing: -6, textTransform: 'uppercase'}}>{page.normalizedText.headline}</div>
        <div style={{marginTop: 22, fontSize: 40, lineHeight: 1.17, color: 'rgba(255,255,255,0.92)'}}>{page.normalizedText.subheadline}</div>
      </div>
      <div style={{borderRadius: 34, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', padding: 24, display: 'grid', gap: 12}}>
        {page.normalizedText.visualEmphasis.slice(0, 3).map((item, index) => (
          <div key={index} style={{borderRadius: 18, background: 'rgba(255,255,255,0.08)', padding: '18px 16px', fontSize: 24, lineHeight: 1.12, fontWeight: 800}}>{item}</div>
        ))}
        {page.normalizedText.visualEmphasis.length === 0 && page.normalizedText.supportingPoints.slice(0, 3).map((item, index) => (
          <div key={index} style={{borderRadius: 18, background: 'rgba(255,255,255,0.08)', padding: '18px 16px', fontSize: 24, lineHeight: 1.12, fontWeight: 800}}>{item}</div>
        ))}
      </div>
    </div>
  </PageChrome>
);

const TakeawayPunchPage: React.FC<{page: RenderPlanPage}> = ({page}) => (
  <PageChrome page={page}>
    <div style={{position: 'absolute', left: 86, right: 86, top: 162, bottom: 286, borderRadius: 48, background: 'rgba(7,14,28,0.76)', border: '1px solid rgba(255,255,255,0.12)', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', textAlign: 'center', padding: '42px 54px'}}>
      <div style={{fontSize: 20, letterSpacing: 5, color: '#7dd3fc', fontWeight: 950}}>FINAL PULSE</div>
      <div style={{marginTop: 20, fontSize: 106, lineHeight: 0.9, fontWeight: 980, letterSpacing: -5, textTransform: 'uppercase'}}>{page.normalizedText.headline}</div>
      <div style={{marginTop: 24, maxWidth: 860, fontSize: 40, lineHeight: 1.18, color: 'rgba(255,255,255,0.92)'}}>{page.normalizedText.subheadline}</div>
    </div>
  </PageChrome>
);

const PageRenderer: React.FC<{page: RenderPlanPage}> = ({page}) => {
  switch (page.pageType) {
    case 'hook_blast':
      return <HookBlastPage page={page} />;
    case 'stat_spotlight':
      return <StatSpotlightPage page={page} />;
    case 'comparison_split':
      return <ComparisonSplitPage page={page} />;
    case 'timeline_flow':
      return <TimelineFlowPage page={page} />;
    case 'quote_focus':
      return <QuoteFocusPage page={page} />;
    case 'impact_matrix':
      return <ImpactMatrixPage page={page} />;
    case 'takeaway_punch':
      return <TakeawayPunchPage page={page} />;
    case 'explainer_stack':
    default:
      return <ExplainerStackPage page={page} />;
  }
};

const CaptionOverlay: React.FC<{page: RenderPlanPage; segment?: AudioSegment}> = ({page, segment}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const localMs = (frame / fps) * 1000;
  const group = page.captionGroups.find((item) => localMs >= item.startMs - page.startMs && localMs < item.startMs - page.startMs + item.durationMs) ?? page.captionGroups[page.captionGroups.length - 1];
  const lines = getCaptionText(group, segment, Math.max(0, localMs + page.startMs - (segment?.startMs ?? page.startMs)));
  if (lines.length === 0) {
    return null;
  }

  const progress = group
    ? clamp01((localMs - (group.startMs - page.startMs)) / Math.max(1, group.durationMs))
    : 1;

  return (
    <div style={{position: 'absolute', left: 46, right: 46, bottom: 82}}>
      <div style={{borderRadius: 30, background: 'rgba(7,9,18,0.82)', border: '1px solid rgba(255,255,255,0.14)', boxShadow: '0 28px 90px rgba(0,0,0,0.42)', padding: '20px 24px', backdropFilter: 'blur(16px)'}}>
        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10}}>
          <div style={{fontSize: 15, letterSpacing: 4.2, color: 'rgba(255,255,255,0.72)', fontWeight: 900}}>CAPTION GROUP</div>
          <div style={{fontSize: 14, letterSpacing: 3.2, color: '#f472b6', fontWeight: 900}}>{Math.round(progress * 100)}%</div>
        </div>
        <div style={{display: 'flex', flexDirection: 'column', gap: 8}}>
          {lines.map((line, index) => (
            <div key={`${page.pageId}-${index}`} style={{position: 'relative', fontSize: 56, lineHeight: 1.04, fontWeight: 950, letterSpacing: -1.4, color: 'rgba(255,255,255,0.18)', textTransform: 'uppercase'}}>
              {line}
              <div style={{position: 'absolute', inset: 0, width: `${progress * 100}%`, overflow: 'hidden', whiteSpace: 'nowrap', color: '#ffffff', textShadow: '0 0 18px rgba(255,255,255,0.38)'}}>{line}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

const CueOverlay: React.FC<{page: RenderPlanPage}> = ({page}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const localMs = page.startMs + (frame / fps) * 1000;
  const activeCue = getCueAtPage(page.audioCues, localMs);
  if (!activeCue) {
    return null;
  }

  return (
    <div style={{position: 'absolute', right: 48, bottom: 260, padding: '14px 18px', borderRadius: 20, background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.14)', boxShadow: '0 16px 48px rgba(0,0,0,0.28)'}}>
      <div style={{fontSize: 14, letterSpacing: 3.2, color: 'rgba(255,255,255,0.64)', fontWeight: 900}}>{activeCue.type.toUpperCase()}</div>
      <div style={{marginTop: 6, fontSize: 24, lineHeight: 1.08, fontWeight: 850, maxWidth: 300}}>{activeCue.reason}</div>
    </div>
  );
};

export const DailyAiNewsDynamicV4: React.FC<TimelineProps> = (props) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const pages = buildPages(props);
  const segments = props.audio.segments;
  const speakingVolume = dbToLinear(props.audio.backgroundMusic.volumeWhenVoiceDb);
  const silentVolume = dbToLinear(props.audio.backgroundMusic.volumeWhenNoVoiceDb);
  const totalFrames = Math.ceil((props.totalDurationMs / 1000) * fps);

  return (
    <AbsoluteFill style={{backgroundColor: '#04050b', color: '#fff', fontFamily: 'Inter, Arial, sans-serif'}}>
      {props.audio.backgroundMusic.webSrc ? (
        <Audio
          src={staticFile(props.audio.backgroundMusic.webSrc.replace(/^\//, ''))}
          volume={(f) => {
            const ms = (f / fps) * 1000;
            const inVoice = segments.some((segment) => ms >= segment.startMs && ms < segment.startMs + (segment.durationMs ?? 0));
            return inVoice ? speakingVolume : silentVolume;
          }}
        />
      ) : null}

      {segments.map((segment) => {
        const startFrame = Math.round((segment.startMs / 1000) * fps);
        if (!segment.webSrc) {
          return null;
        }
        return (
          <Sequence key={`${segment.sceneId ?? segment.id}-audio`} from={startFrame}>
            <Audio src={staticFile(segment.webSrc.replace(/^\//, ''))} />
          </Sequence>
        );
      })}

      {segments.flatMap((segment) =>
        (segment.sfx ?? []).map((sfx, index) => {
          const startFrame = Math.round((sfx.atMs / 1000) * fps);
          return (
            <Sequence key={`${segment.sceneId ?? segment.id}-sfx-${index}`} from={startFrame}>
              <Audio src={staticFile(sfx.webSrc.replace(/^\//, ''))} volume={dbToLinear(sfx.volumeDb)} />
            </Sequence>
          );
        }),
      )}

      {pages.map((page) => {
        const startFrame = Math.round((page.startMs / 1000) * fps);
        const durationFrames = Math.max(1, Math.round((page.durationMs / 1000) * fps));
        const segment = findSegmentForPage(segments, page);
        return (
          <Sequence key={`${page.pageId}-visual`} from={startFrame} durationInFrames={durationFrames}>
            <PageRenderer page={page} />
            <CaptionOverlay page={page} segment={segment} />
            <CueOverlay page={page} />
          </Sequence>
        );
      })}

      <div style={{position: 'absolute', left: 42, right: 42, bottom: 28}}>
        <div style={{height: 12, borderRadius: 9999, background: 'rgba(255,255,255,0.12)', overflow: 'hidden', boxShadow: 'inset 0 0 18px rgba(255,255,255,0.06)'}}>
          <div
            style={{
              height: '100%',
              width: `${Math.min(100, (frame / Math.max(1, totalFrames)) * 100)}%`,
              background: 'linear-gradient(90deg, #ff7a18 0%, #ff006e 38%, #7c3aed 72%, #38bdf8 100%)',
              boxShadow: '0 0 28px rgba(255,0,110,0.44)',
            }}
          />
        </div>
      </div>
    </AbsoluteFill>
  );
};
