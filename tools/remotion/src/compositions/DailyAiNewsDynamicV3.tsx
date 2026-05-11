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
import type {AudioSegment, PageVisual, TimelineProps} from '../types';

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
    bg: 'radial-gradient(circle at 18% 20%, rgba(255,90,31,0.28) 0%, transparent 26%), radial-gradient(circle at 82% 16%, rgba(255,0,128,0.24) 0%, transparent 24%), linear-gradient(140deg, #09090f 0%, #1a0f2e 38%, #311054 66%, #0f172a 100%)',
    accent: '#ff7a18',
    edge: '#ff006e',
    panel: 'rgba(13,10,24,0.72)',
    text: '#fff7ed',
    glow: 'rgba(255,122,24,0.34)',
  },
  stat_spotlight: {
    bg: 'radial-gradient(circle at 18% 16%, rgba(45,212,191,0.26) 0%, transparent 24%), radial-gradient(circle at 84% 20%, rgba(59,130,246,0.22) 0%, transparent 24%), linear-gradient(140deg, #04111a 0%, #0b1b3a 42%, #073b4c 72%, #041018 100%)',
    accent: '#2dd4bf',
    edge: '#60a5fa',
    panel: 'rgba(5,15,27,0.74)',
    text: '#ecfeff',
    glow: 'rgba(45,212,191,0.30)',
  },
  comparison_split: {
    bg: 'radial-gradient(circle at 24% 80%, rgba(244,63,94,0.25) 0%, transparent 24%), radial-gradient(circle at 80% 14%, rgba(56,189,248,0.24) 0%, transparent 22%), linear-gradient(140deg, #10040d 0%, #2a0e2a 40%, #10213f 74%, #050816 100%)',
    accent: '#fb7185',
    edge: '#38bdf8',
    panel: 'rgba(17,8,24,0.74)',
    text: '#fff1f2',
    glow: 'rgba(251,113,133,0.28)',
  },
  impact_card: {
    bg: 'radial-gradient(circle at 82% 16%, rgba(250,204,21,0.22) 0%, transparent 24%), radial-gradient(circle at 16% 80%, rgba(239,68,68,0.25) 0%, transparent 24%), linear-gradient(140deg, #140709 0%, #2d0d14 40%, #4c1d95 72%, #0b1020 100%)',
    accent: '#facc15',
    edge: '#ef4444',
    panel: 'rgba(24,10,15,0.76)',
    text: '#fffef2',
    glow: 'rgba(250,204,21,0.26)',
  },
  summary_punch: {
    bg: 'radial-gradient(circle at 22% 22%, rgba(125,211,252,0.24) 0%, transparent 24%), radial-gradient(circle at 82% 18%, rgba(192,132,252,0.22) 0%, transparent 24%), linear-gradient(140deg, #06101c 0%, #15274a 44%, #1d4ed8 74%, #0c1426 100%)',
    accent: '#7dd3fc',
    edge: '#c084fc',
    panel: 'rgba(8,17,31,0.74)',
    text: '#eff6ff',
    glow: 'rgba(125,211,252,0.28)',
  },
  quote_focus: {
    bg: 'radial-gradient(circle at 20% 18%, rgba(250,204,21,0.22) 0%, transparent 24%), radial-gradient(circle at 82% 22%, rgba(168,85,247,0.22) 0%, transparent 24%), linear-gradient(140deg, #120b1f 0%, #28163f 44%, #312e81 76%, #070b18 100%)',
    accent: '#fde047',
    edge: '#a855f7',
    panel: 'rgba(16,10,28,0.76)',
    text: '#fefce8',
    glow: 'rgba(250,204,21,0.24)',
  },
  timeline_flow: {
    bg: 'radial-gradient(circle at 18% 18%, rgba(34,211,238,0.22) 0%, transparent 24%), radial-gradient(circle at 84% 18%, rgba(74,222,128,0.20) 0%, transparent 22%), linear-gradient(140deg, #041118 0%, #10223f 42%, #0f766e 72%, #06101b 100%)',
    accent: '#22d3ee',
    edge: '#4ade80',
    panel: 'rgba(7,17,27,0.74)',
    text: '#ecfeff',
    glow: 'rgba(34,211,238,0.28)',
  },
  explainer_stack: {
    bg: 'radial-gradient(circle at 24% 18%, rgba(236,72,153,0.18) 0%, transparent 24%), radial-gradient(circle at 82% 22%, rgba(59,130,246,0.22) 0%, transparent 24%), linear-gradient(140deg, #070915 0%, #151b3b 42%, #172554 72%, #050814 100%)',
    accent: '#f472b6',
    edge: '#60a5fa',
    panel: 'rgba(8,14,28,0.74)',
    text: '#fdf2f8',
    glow: 'rgba(244,114,182,0.24)',
  },
};

const getTheme = (pageType: string) => PAGE_THEME[pageType] ?? PAGE_THEME.explainer_stack;

const ViralBackdrop: React.FC<{pageType: string; progress: number}> = ({pageType, progress}) => {
  const frame = useCurrentFrame();
  const theme = getTheme(pageType);
  const sweep = (frame * 2.6) % 360;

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
          transform: `translate(${progress * 48}px, ${-progress * 28}px) scale(1.08)`,
        }}
      />
      <div
        style={{
          position: 'absolute',
          right: -140,
          top: -140,
          width: 620,
          height: 620,
          borderRadius: '50%',
          border: '1px solid rgba(255,255,255,0.08)',
          boxShadow: `0 0 140px ${theme.glow}`,
          opacity: 0.85,
        }}
      />
      <div
        style={{
          position: 'absolute',
          right: 110,
          top: 90,
          width: 420,
          height: 420,
          borderRadius: '50%',
          background: `conic-gradient(from ${sweep}deg, transparent 0deg, ${theme.edge}44 36deg, transparent 84deg, transparent 360deg)`,
          filter: 'blur(2px)',
          opacity: 0.95,
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: `${10 + progress * 62}%`,
          bottom: `${4 + progress * 12}%`,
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
          inset: 0,
          background: 'linear-gradient(180deg, rgba(0,0,0,0.12) 0%, rgba(0,0,0,0) 24%, rgba(0,0,0,0) 76%, rgba(0,0,0,0.34) 100%)',
        }}
      />
    </AbsoluteFill>
  );
};

const SceneChrome: React.FC<{page: PageVisual; children: React.ReactNode}> = ({page, children}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const durationFrames = Math.max(1, Math.round((page.durationMs / 1000) * fps));
  const theme = getTheme(page.pageType);
  const opacity = interpolate(frame, [0, 8, durationFrames - 9, durationFrames], [0, 1, 1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.22, 1, 0.36, 1),
  });
  const scale = interpolate(frame, [0, 14], [1.05, 1], {extrapolateRight: 'clamp'});
  const drift = interpolate(frame, [0, durationFrames], [0, -18]);

  return (
    <AbsoluteFill style={{opacity, transform: `scale(${scale}) translateY(${drift}px)`, color: theme.text}}>
      <ViralBackdrop pageType={page.pageType} progress={frame / durationFrames} />
      <div
        style={{
          position: 'absolute',
          top: 40,
          left: 46,
          right: 46,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <div
          style={{
            padding: '14px 20px',
            borderRadius: 9999,
            border: `1px solid ${theme.accent}66`,
            background: 'rgba(255,255,255,0.06)',
            backdropFilter: 'blur(12px)',
            fontSize: 19,
            letterSpacing: 3.8,
            fontWeight: 950,
            boxShadow: `0 0 28px ${theme.glow}`,
          }}
        >
          DAILY AI NEWS / DYNAMIC V3
        </div>
        <div
          style={{
            padding: '12px 18px',
            borderRadius: 9999,
            background: 'rgba(255,255,255,0.05)',
            border: '1px solid rgba(255,255,255,0.10)',
            fontSize: 16,
            letterSpacing: 3.6,
            color: 'rgba(255,255,255,0.82)',
            fontWeight: 900,
          }}
        >
          VIRAL MODE / {(page.visual.motionEnergy ?? 'HIGH').toUpperCase()}
        </div>
      </div>
      {children}
    </AbsoluteFill>
  );
};

const HookBlastPage: React.FC<{page: PageVisual}> = ({page}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const punch = 0.9 + spring({fps, frame, config: {damping: 12, stiffness: 150}}) * 0.1;
  const flare = 0.46 + Math.sin(frame / 5.2) * 0.18;
  const theme = getTheme(page.pageType);

  return (
    <SceneChrome page={page}>
      <div style={{position: 'absolute', left: 62, right: 62, top: 176}}>
        <div style={{display: 'inline-flex', padding: '10px 18px', borderRadius: 9999, background: 'rgba(255,255,255,0.08)', border: `1px solid ${theme.edge}66`, color: theme.accent, fontSize: 22, letterSpacing: 5, fontWeight: 950}}>
          BREAKING WAVE
        </div>
        <div
          style={{
            marginTop: 22,
            fontSize: 122,
            fontWeight: 980,
            letterSpacing: -6,
            lineHeight: 0.88,
            textTransform: 'uppercase',
            transform: `scale(${punch})`,
            transformOrigin: 'left center',
            textShadow: `0 0 38px rgba(255,255,255,${flare})`,
            maxWidth: 980,
          }}
        >
          {page.visual.headlineText}
        </div>
        <div style={{marginTop: 22, display: 'flex', gap: 14, flexWrap: 'wrap'}}>
          {(page.visual.supportingPoints ?? []).slice(0, 3).map((point, index) => (
            <div key={index} style={{padding: '12px 18px', borderRadius: 18, background: 'rgba(255,255,255,0.07)', border: '1px solid rgba(255,255,255,0.12)', fontSize: 24, fontWeight: 800}}>
              {point}
            </div>
          ))}
        </div>
        <div style={{marginTop: 28, maxWidth: 940, fontSize: 42, lineHeight: 1.15, color: 'rgba(255,255,255,0.92)'}}>
          {page.visual.bodyText}
        </div>
      </div>
    </SceneChrome>
  );
};

const StatSpotlightPage: React.FC<{page: PageVisual}> = ({page}) => {
  const frame = useCurrentFrame();
  const theme = getTheme(page.pageType);
  const lift = interpolate(frame, [0, 12], [42, 0], {extrapolateRight: 'clamp'});

  return (
    <SceneChrome page={page}>
      <div style={{position: 'absolute', left: 56, right: 56, top: 194, bottom: 210, display: 'grid', gridTemplateColumns: '0.9fr 1.1fr', gap: 22}}>
        <div
          style={{
            borderRadius: 40,
            background: 'rgba(255,255,255,0.07)',
            border: `1px solid ${theme.accent}55`,
            boxShadow: `0 30px 80px ${theme.glow}`,
            padding: 32,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            transform: `translateY(${lift}px)`,
          }}
        >
          <div style={{fontSize: 18, letterSpacing: 4, color: theme.accent, fontWeight: 950}}>SURGE METRIC</div>
          <div style={{fontSize: 140, lineHeight: 0.86, fontWeight: 980, letterSpacing: -7}}>{page.visual.keyStat || '40K'}</div>
          <div style={{display: 'grid', gap: 10}}>
            {(page.visual.supportingPoints ?? []).slice(0, 2).map((point, index) => (
              <div key={index} style={{fontSize: 26, lineHeight: 1.15, color: 'rgba(255,255,255,0.86)'}}>
                {point}
              </div>
            ))}
          </div>
        </div>
        <div style={{borderRadius: 40, background: 'rgba(6,11,22,0.68)', border: '1px solid rgba(255,255,255,0.12)', padding: '34px 36px'}}>
          <div style={{fontSize: 96, lineHeight: 0.9, fontWeight: 960, letterSpacing: -4}}>{page.visual.headlineText}</div>
          <div style={{marginTop: 20, fontSize: 38, lineHeight: 1.16, color: 'rgba(255,255,255,0.92)'}}>{page.visual.bodyText}</div>
          <div style={{marginTop: 26, height: 16, borderRadius: 9999, background: 'rgba(255,255,255,0.08)', overflow: 'hidden'}}>
            <div style={{width: '88%', height: '100%', background: `linear-gradient(90deg, ${theme.accent} 0%, ${theme.edge} 100%)`, boxShadow: `0 0 24px ${theme.glow}`}} />
          </div>
        </div>
      </div>
    </SceneChrome>
  );
};

const ComparisonSplitPage: React.FC<{page: PageVisual}> = ({page}) => {
  const theme = getTheme(page.pageType);
  const points = (page.visual.supportingPoints ?? []).slice(0, 4);

  return (
    <SceneChrome page={page}>
      <div style={{position: 'absolute', left: 62, right: 62, top: 196, bottom: 214, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 18}}>
        <div style={{borderRadius: 38, background: 'rgba(255,255,255,0.06)', border: `1px solid ${theme.accent}55`, padding: 32, boxShadow: `0 28px 72px ${theme.glow}`}}>
          <div style={{fontSize: 19, letterSpacing: 4.4, color: theme.accent, fontWeight: 950}}>FLASHPOINT</div>
          <div style={{marginTop: 18, fontSize: 88, lineHeight: 0.92, fontWeight: 960, letterSpacing: -4}}>{page.visual.headlineText}</div>
          <div style={{marginTop: 22, fontSize: 34, lineHeight: 1.16, color: 'rgba(255,255,255,0.90)'}}>{page.visual.bodyText}</div>
        </div>
        <div style={{borderRadius: 38, background: 'rgba(5,10,22,0.68)', border: `1px solid ${theme.edge}55`, padding: 32}}>
          <div style={{fontSize: 19, letterSpacing: 4.4, color: theme.edge, fontWeight: 950}}>COLLISION MAP</div>
          <div style={{marginTop: 20, display: 'grid', gap: 12}}>
            {points.map((point, index) => (
              <div key={index} style={{padding: '16px 18px', borderRadius: 20, background: 'rgba(255,255,255,0.06)', fontSize: 28, lineHeight: 1.14, fontWeight: 750}}>
                {point}
              </div>
            ))}
          </div>
        </div>
      </div>
    </SceneChrome>
  );
};

const ExplainerStackPage: React.FC<{page: PageVisual}> = ({page}) => {
  const frame = useCurrentFrame();
  const theme = getTheme(page.pageType);
  const points = (page.visual.supportingPoints ?? []).slice(0, 3);

  return (
    <SceneChrome page={page}>
      <div style={{position: 'absolute', left: 66, right: 66, top: 194, bottom: 212, display: 'grid', gridTemplateColumns: '1.08fr 0.92fr', gap: 22}}>
        <div style={{borderRadius: 40, background: 'rgba(6,11,24,0.70)', border: '1px solid rgba(255,255,255,0.12)', padding: '34px 36px'}}>
          <div style={{fontSize: 20, letterSpacing: 4.2, color: theme.accent, fontWeight: 950}}>WHY IT MATTERS</div>
          <div style={{marginTop: 18, fontSize: 92, lineHeight: 0.92, fontWeight: 960, letterSpacing: -4}}>{page.visual.headlineText}</div>
          <div style={{marginTop: 24, fontSize: 38, lineHeight: 1.17, color: 'rgba(255,255,255,0.92)'}}>{page.visual.bodyText}</div>
        </div>
        <div style={{display: 'grid', gap: 12}}>
          {points.map((point, index) => {
            const reveal = interpolate(frame, [index * 4, index * 4 + 12], [54, 0], {extrapolateRight: 'clamp'});
            return (
              <div
                key={index}
                style={{
                  borderRadius: 24,
                  background: 'rgba(255,255,255,0.06)',
                  border: '1px solid rgba(255,255,255,0.12)',
                  padding: 22,
                  fontSize: 28,
                  lineHeight: 1.14,
                  fontWeight: 780,
                  transform: `translateX(${reveal}px)`,
                  boxShadow: `0 16px 42px ${theme.glow}`,
                }}
              >
                {point}
              </div>
            );
          })}
        </div>
      </div>
    </SceneChrome>
  );
};

const ImpactCardPage: React.FC<{page: PageVisual}> = ({page}) => {
  const theme = getTheme(page.pageType);
  return (
    <SceneChrome page={page}>
      <div style={{position: 'absolute', left: 76, right: 76, top: 212, borderRadius: 44, background: 'rgba(18,8,16,0.78)', border: `1px solid ${theme.edge}55`, boxShadow: `0 34px 92px ${theme.glow}`, padding: '38px 40px'}}>
        <div style={{fontSize: 20, letterSpacing: 5, color: theme.accent, fontWeight: 950}}>SHOCK ZONE</div>
        <div style={{marginTop: 18, fontSize: 116, lineHeight: 0.88, fontWeight: 980, letterSpacing: -6, textTransform: 'uppercase'}}>{page.visual.headlineText}</div>
        <div style={{marginTop: 22, fontSize: 40, lineHeight: 1.17, color: 'rgba(255,255,255,0.92)'}}>{page.visual.bodyText}</div>
      </div>
    </SceneChrome>
  );
};

const SummaryPunchPage: React.FC<{page: PageVisual}> = ({page}) => {
  const theme = getTheme(page.pageType);
  return (
    <SceneChrome page={page}>
      <div style={{position: 'absolute', left: 86, right: 86, top: 162, bottom: 286, borderRadius: 48, background: 'rgba(7,14,28,0.76)', border: `1px solid ${theme.accent}44`, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', textAlign: 'center', padding: '42px 54px', boxShadow: `0 30px 86px ${theme.glow}`}}>
        <div style={{fontSize: 20, letterSpacing: 5, color: theme.accent, fontWeight: 950}}>FINAL PULSE</div>
        <div style={{marginTop: 20, fontSize: 106, lineHeight: 0.9, fontWeight: 980, letterSpacing: -5, textTransform: 'uppercase'}}>{page.visual.headlineText}</div>
        <div style={{marginTop: 24, maxWidth: 860, fontSize: 40, lineHeight: 1.18, color: 'rgba(255,255,255,0.92)'}}>{page.visual.bodyText}</div>
      </div>
    </SceneChrome>
  );
};

const QuoteFocusPage: React.FC<{page: PageVisual}> = ({page}) => {
  const theme = getTheme(page.pageType);
  return (
    <SceneChrome page={page}>
      <div style={{position: 'absolute', left: 86, right: 86, top: 212, bottom: 224, borderRadius: 44, background: 'rgba(12,10,26,0.80)', border: `1px solid ${theme.accent}55`, padding: '40px 44px', display: 'flex', flexDirection: 'column', justifyContent: 'center', textAlign: 'center', boxShadow: `0 28px 84px ${theme.glow}`}}>
        <div style={{fontSize: 20, letterSpacing: 5, color: theme.accent, fontWeight: 950}}>QUOTE TRIGGER</div>
        <div style={{marginTop: 18, fontSize: 84, lineHeight: 0.94, fontWeight: 960, letterSpacing: -4}}>{page.visual.headlineText}</div>
        <div style={{marginTop: 22, fontSize: 48, lineHeight: 1.16, fontStyle: 'italic', color: 'rgba(255,255,255,0.94)'}}>{page.visual.quoteText || page.visual.bodyText}</div>
      </div>
    </SceneChrome>
  );
};

const PageRenderer: React.FC<{page: PageVisual}> = ({page}) => {
  switch (page.pageType) {
    case 'hook_blast':
      return <HookBlastPage page={page} />;
    case 'stat_spotlight':
      return <StatSpotlightPage page={page} />;
    case 'comparison_split':
      return <ComparisonSplitPage page={page} />;
    case 'impact_card':
      return <ImpactCardPage page={page} />;
    case 'summary_punch':
      return <SummaryPunchPage page={page} />;
    case 'quote_focus':
      return <QuoteFocusPage page={page} />;
    case 'timeline_flow':
    case 'explainer_stack':
    default:
      return <ExplainerStackPage page={page} />;
  }
};

const VoiceCaptionOverlay: React.FC<{segment: AudioSegment}> = ({segment}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const localMs = (frame / fps) * 1000;
  const phrases = Array.isArray(segment.captions) ? segment.captions : [];
  const activePhrase = phrases.find((item) => localMs >= item.startMs && localMs < item.endMs) ?? phrases[phrases.length - 1];
  const lines = activePhrase?.lines?.length ? activePhrase.lines : [segment.text || segment.screenText || segment.spokenText || ''];
  const progress = activePhrase
    ? clamp01((localMs - activePhrase.startMs) / Math.max(1, activePhrase.endMs - activePhrase.startMs))
    : 1;

  return (
    <div style={{position: 'absolute', left: 46, right: 46, bottom: 82}}>
      <div style={{borderRadius: 30, background: 'rgba(7,9,18,0.82)', border: '1px solid rgba(255,255,255,0.14)', boxShadow: '0 28px 90px rgba(0,0,0,0.42)', padding: '20px 24px', backdropFilter: 'blur(16px)'}}>
        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10}}>
          <div style={{fontSize: 15, letterSpacing: 4.2, color: 'rgba(255,255,255,0.72)', fontWeight: 900}}>VOICE LOCK</div>
          <div style={{fontSize: 14, letterSpacing: 3.2, color: '#f472b6', fontWeight: 900}}>{Math.round(progress * 100)}%</div>
        </div>
        <div style={{display: 'flex', flexDirection: 'column', gap: 8}}>
          {lines.map((line, index) => (
            <div key={`${segment.sceneId ?? segment.id ?? 'segment'}-${index}`} style={{position: 'relative', fontSize: 56, lineHeight: 1.04, fontWeight: 950, letterSpacing: -1.4, color: 'rgba(255,255,255,0.18)', textTransform: 'uppercase'}}>
              {line}
              <div style={{position: 'absolute', inset: 0, width: `${progress * 100}%`, overflow: 'hidden', whiteSpace: 'nowrap', color: '#ffffff', textShadow: '0 0 18px rgba(255,255,255,0.38)'}}>{line}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export const DailyAiNewsDynamicV3: React.FC<TimelineProps> = (props) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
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

      {segments.flatMap((segment) =>
        (segment.pageVisuals ?? []).map((page) => {
          const startFrame = Math.round(((page.startMs ?? segment.startMs) / 1000) * fps);
          const durationFrames = Math.max(1, Math.round((page.durationMs / 1000) * fps));
          return (
            <Sequence key={`${page.pageId}-visual`} from={startFrame} durationInFrames={durationFrames}>
              <PageRenderer page={page} />
            </Sequence>
          );
        }),
      )}

      {segments.map((segment) => {
        const startFrame = Math.round((segment.startMs / 1000) * fps);
        const durationFrames = Math.max(1, Math.round(((segment.durationMs ?? 0) / 1000) * fps));
        return (
          <Sequence key={`${segment.sceneId ?? segment.id}-caption`} from={startFrame} durationInFrames={durationFrames}>
            <VoiceCaptionOverlay segment={segment} />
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
