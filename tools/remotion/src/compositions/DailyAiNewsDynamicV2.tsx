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
    signal: string;
    panel: string;
    text: string;
  }
> = {
  hook_blast: {
    bg: 'radial-gradient(circle at 20% 20%, rgba(251,191,36,0.22) 0%, transparent 28%), linear-gradient(145deg, #050816 0%, #0f172a 48%, #1d4ed8 100%)',
    accent: '#fbbf24',
    signal: 'rgba(251,191,36,0.38)',
    panel: 'rgba(9,15,29,0.72)',
    text: '#f8fafc',
  },
  stat_spotlight: {
    bg: 'radial-gradient(circle at 80% 22%, rgba(34,197,94,0.18) 0%, transparent 26%), linear-gradient(145deg, #03111f 0%, #0b2540 50%, #0f766e 100%)',
    accent: '#22c55e',
    signal: 'rgba(34,197,94,0.34)',
    panel: 'rgba(4,18,31,0.74)',
    text: '#ecfeff',
  },
  comparison_split: {
    bg: 'radial-gradient(circle at 25% 75%, rgba(244,114,182,0.20) 0%, transparent 24%), linear-gradient(145deg, #110814 0%, #1f1637 45%, #0f2c4f 100%)',
    accent: '#f472b6',
    signal: 'rgba(244,114,182,0.30)',
    panel: 'rgba(19,12,31,0.74)',
    text: '#fdf2f8',
  },
  impact_card: {
    bg: 'radial-gradient(circle at 65% 18%, rgba(239,68,68,0.20) 0%, transparent 28%), linear-gradient(145deg, #140809 0%, #2f1020 42%, #7f1d1d 100%)',
    accent: '#fb7185',
    signal: 'rgba(251,113,133,0.34)',
    panel: 'rgba(24,10,17,0.76)',
    text: '#fff1f2',
  },
  summary_punch: {
    bg: 'radial-gradient(circle at 82% 16%, rgba(125,211,252,0.18) 0%, transparent 26%), linear-gradient(145deg, #06101a 0%, #11253e 46%, #164e63 100%)',
    accent: '#7dd3fc',
    signal: 'rgba(125,211,252,0.30)',
    panel: 'rgba(8,18,30,0.74)',
    text: '#f0f9ff',
  },
  quote_focus: {
    bg: 'radial-gradient(circle at 28% 18%, rgba(250,204,21,0.18) 0%, transparent 28%), linear-gradient(145deg, #0f0a18 0%, #231942 46%, #4338ca 100%)',
    accent: '#facc15',
    signal: 'rgba(250,204,21,0.26)',
    panel: 'rgba(16,10,24,0.76)',
    text: '#fefce8',
  },
  timeline_flow: {
    bg: 'radial-gradient(circle at 76% 18%, rgba(59,130,246,0.20) 0%, transparent 26%), linear-gradient(145deg, #050816 0%, #13233e 45%, #0f766e 100%)',
    accent: '#38bdf8',
    signal: 'rgba(56,189,248,0.28)',
    panel: 'rgba(6,17,28,0.74)',
    text: '#e0f2fe',
  },
  explainer_stack: {
    bg: 'radial-gradient(circle at 22% 18%, rgba(168,85,247,0.18) 0%, transparent 26%), linear-gradient(145deg, #060815 0%, #16213b 50%, #0f3c68 100%)',
    accent: '#a855f7',
    signal: 'rgba(168,85,247,0.28)',
    panel: 'rgba(7,16,30,0.74)',
    text: '#f5f3ff',
  },
};

const getTheme = (pageType: string) => PAGE_THEME[pageType] ?? PAGE_THEME.explainer_stack;

const DataGridBackdrop: React.FC<{pageType: string; progress: number}> = ({pageType, progress}) => {
  const theme = getTheme(pageType);
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{background: theme.bg}} />
      <div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundImage:
            'linear-gradient(rgba(255,255,255,0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.06) 1px, transparent 1px)',
          backgroundSize: '96px 96px',
          opacity: 0.14,
          transform: `translate(${progress * 40}px, ${-progress * 28}px) scale(1.02)`,
        }}
      />
      <div
        style={{
          position: 'absolute',
          top: '10%',
          left: `${12 + progress * 56}%`,
          width: 360,
          height: 360,
          borderRadius: '50%',
          background: `radial-gradient(circle, ${theme.signal} 0%, transparent 66%)`,
          filter: 'blur(20px)',
          opacity: 0.95,
        }}
      />
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'linear-gradient(180deg, rgba(2,6,23,0.12) 0%, rgba(2,6,23,0) 18%, rgba(2,6,23,0) 82%, rgba(2,6,23,0.42) 100%)',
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
  const opacity = interpolate(frame, [0, 8, durationFrames - 8, durationFrames], [0, 1, 1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.22, 1, 0.36, 1),
  });
  const scale = interpolate(frame, [0, 12], [1.04, 1], {extrapolateRight: 'clamp'});
  return (
    <AbsoluteFill style={{opacity, transform: `scale(${scale})`, color: theme.text}}>
      <DataGridBackdrop pageType={page.pageType} progress={frame / durationFrames} />
      <div
        style={{
          position: 'absolute',
          top: 44,
          left: 52,
          right: 52,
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
            fontSize: 20,
            letterSpacing: 3,
            fontWeight: 900,
          }}
        >
          DAILY AI NEWS / DYNAMIC V2
        </div>
        <div
          style={{
            fontSize: 18,
            letterSpacing: 4,
            color: 'rgba(255,255,255,0.72)',
            fontWeight: 700,
          }}
        >
          {page.visual.motionEnergy?.toUpperCase() ?? 'MEDIUM'} SIGNAL
        </div>
      </div>
      {children}
    </AbsoluteFill>
  );
};

const HookBlastPage: React.FC<{page: PageVisual}> = ({page}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const punch = 0.92 + spring({fps, frame, config: {damping: 14, stiffness: 132}}) * 0.08;
  const glow = 0.4 + Math.sin(frame / 6) * 0.16;
  const theme = getTheme(page.pageType);
  return (
    <SceneChrome page={page}>
      <div style={{position: 'absolute', left: 68, right: 68, top: 200}}>
        <div style={{fontSize: 24, letterSpacing: 6, color: theme.accent, fontWeight: 900}}>POWER SURGE</div>
        <div
          style={{
            marginTop: 26,
            fontSize: 118,
            fontWeight: 950,
            letterSpacing: -5,
            lineHeight: 0.9,
            textTransform: 'uppercase',
            transform: `scale(${punch})`,
            transformOrigin: 'left center',
            textShadow: `0 0 30px rgba(255,255,255,${glow})`,
          }}
        >
          {page.visual.headlineText}
        </div>
        <div style={{marginTop: 28, maxWidth: 860, fontSize: 44, lineHeight: 1.16, color: 'rgba(255,255,255,0.92)'}}>
          {page.visual.bodyText}
        </div>
      </div>
    </SceneChrome>
  );
};

const StatSpotlightPage: React.FC<{page: PageVisual}> = ({page}) => {
  const frame = useCurrentFrame();
  const metricLift = interpolate(frame, [0, 10], [60, 0], {extrapolateRight: 'clamp'});
  return (
    <SceneChrome page={page}>
      <div style={{position: 'absolute', left: 66, right: 66, top: 204, bottom: 228, display: 'grid', gridTemplateColumns: '0.86fr 1.14fr', gap: 24}}>
        <div
          style={{
            borderRadius: 42,
            background: 'rgba(255,255,255,0.06)',
            border: '1px solid rgba(255,255,255,0.10)',
            padding: 34,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            transform: `translateY(${metricLift}px)`,
          }}
        >
          <div style={{fontSize: 18, letterSpacing: 4, color: '#86efac', fontWeight: 900}}>GRID LOAD</div>
          <div style={{fontSize: 132, lineHeight: 0.88, fontWeight: 950, letterSpacing: -6}}>{page.visual.keyStat || '9GW'}</div>
          <div style={{height: 16, borderRadius: 9999, background: 'rgba(255,255,255,0.08)', overflow: 'hidden'}}>
            <div style={{width: '84%', height: '100%', background: 'linear-gradient(90deg, #22c55e 0%, #38bdf8 100%)'}} />
          </div>
        </div>
        <div
          style={{
            borderRadius: 42,
            background: 'rgba(5,10,20,0.62)',
            border: '1px solid rgba(255,255,255,0.10)',
            padding: '38px 40px',
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          <div style={{fontSize: 94, lineHeight: 0.92, fontWeight: 930, letterSpacing: -4}}>{page.visual.headlineText}</div>
          <div style={{marginTop: 22, fontSize: 38, lineHeight: 1.18, color: 'rgba(255,255,255,0.9)'}}>{page.visual.bodyText}</div>
          <div style={{marginTop: 24, display: 'grid', gap: 14}}>
            {(page.visual.supportingPoints ?? []).slice(0, 3).map((point, index) => (
              <div key={index} style={{padding: '16px 18px', borderRadius: 22, background: 'rgba(255,255,255,0.05)', fontSize: 28, lineHeight: 1.18}}>
                {point}
              </div>
            ))}
          </div>
        </div>
      </div>
    </SceneChrome>
  );
};

const ComparisonSplitPage: React.FC<{page: PageVisual}> = ({page}) => {
  const points = (page.visual.supportingPoints ?? []).slice(0, 3);
  return (
    <SceneChrome page={page}>
      <div style={{position: 'absolute', left: 68, right: 68, top: 216, bottom: 230, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 18}}>
        <div style={{borderRadius: 40, background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.10)', padding: 34}}>
          <div style={{fontSize: 22, letterSpacing: 5, color: '#f9a8d4', fontWeight: 900}}>PRESSURE POINT</div>
          <div style={{marginTop: 20, fontSize: 84, lineHeight: 0.96, fontWeight: 930, letterSpacing: -3}}>{page.visual.headlineText}</div>
          <div style={{marginTop: 24, fontSize: 34, lineHeight: 1.18, color: 'rgba(255,255,255,0.9)'}}>{page.visual.bodyText}</div>
        </div>
        <div style={{borderRadius: 40, background: 'rgba(5,10,20,0.62)', border: '1px solid rgba(255,255,255,0.10)', padding: 34}}>
          <div style={{fontSize: 22, letterSpacing: 5, color: '#93c5fd', fontWeight: 900}}>WHAT COLLIDES</div>
          <div style={{marginTop: 20, display: 'flex', flexDirection: 'column', gap: 14}}>
            {points.map((point, index) => (
              <div key={index} style={{padding: '18px 20px', borderRadius: 22, background: 'rgba(255,255,255,0.05)', fontSize: 30, lineHeight: 1.18}}>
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
  const points = (page.visual.supportingPoints ?? []).slice(0, 3);
  const frame = useCurrentFrame();
  return (
    <SceneChrome page={page}>
      <div style={{position: 'absolute', left: 72, right: 72, top: 208, bottom: 224, display: 'grid', gridTemplateColumns: '1.1fr 0.9fr', gap: 26}}>
        <div style={{borderRadius: 42, background: 'rgba(8,16,30,0.66)', border: '1px solid rgba(255,255,255,0.10)', padding: '40px 40px'}}>
          <div style={{fontSize: 92, lineHeight: 0.94, fontWeight: 930, letterSpacing: -4}}>{page.visual.headlineText}</div>
          <div style={{marginTop: 24, fontSize: 40, lineHeight: 1.18, color: 'rgba(255,255,255,0.90)'}}>{page.visual.bodyText}</div>
        </div>
        <div style={{display: 'grid', gap: 14}}>
          {points.map((point, index) => {
            const reveal = interpolate(frame, [index * 5, index * 5 + 12], [50, 0], {extrapolateRight: 'clamp'});
            return (
              <div
                key={index}
                style={{
                  borderRadius: 28,
                  background: 'rgba(255,255,255,0.05)',
                  border: '1px solid rgba(255,255,255,0.10)',
                  padding: 24,
                  fontSize: 28,
                  lineHeight: 1.18,
                  display: 'flex',
                  alignItems: 'center',
                  transform: `translateX(${reveal}px)`,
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
  return (
    <SceneChrome page={page}>
      <div style={{position: 'absolute', left: 80, right: 80, top: 236, borderRadius: 44, background: 'rgba(29,10,18,0.76)', border: '1px solid rgba(255,255,255,0.12)', boxShadow: '0 32px 90px rgba(0,0,0,0.32)', padding: '40px 40px'}}>
        <div style={{fontSize: 20, letterSpacing: 5, color: '#fecdd3', fontWeight: 900}}>COMMUNITY SHOCK</div>
        <div style={{marginTop: 20, fontSize: 110, lineHeight: 0.9, fontWeight: 950, letterSpacing: -5, textTransform: 'uppercase'}}>{page.visual.headlineText}</div>
        <div style={{marginTop: 24, fontSize: 40, lineHeight: 1.18, color: 'rgba(255,255,255,0.92)'}}>{page.visual.bodyText}</div>
      </div>
    </SceneChrome>
  );
};

const SummaryPunchPage: React.FC<{page: PageVisual}> = ({page}) => {
  return (
    <SceneChrome page={page}>
      <div style={{position: 'absolute', left: 92, right: 92, top: 170, bottom: 316, borderRadius: 48, background: 'rgba(9,18,30,0.74)', border: '1px solid rgba(255,255,255,0.12)', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', textAlign: 'center', padding: '40px 50px'}}>
        <div style={{fontSize: 20, letterSpacing: 5, color: '#7dd3fc', fontWeight: 900}}>FINAL TAKE</div>
        <div style={{marginTop: 20, fontSize: 104, lineHeight: 0.92, fontWeight: 950, letterSpacing: -5, textTransform: 'uppercase'}}>{page.visual.headlineText}</div>
        <div style={{marginTop: 24, maxWidth: 820, fontSize: 40, lineHeight: 1.2, color: 'rgba(255,255,255,0.92)'}}>{page.visual.bodyText}</div>
      </div>
    </SceneChrome>
  );
};

const QuoteFocusPage: React.FC<{page: PageVisual}> = ({page}) => {
  return (
    <SceneChrome page={page}>
      <div style={{position: 'absolute', left: 92, right: 92, top: 238, bottom: 250, borderRadius: 48, background: 'rgba(12,10,24,0.74)', border: '1px solid rgba(255,255,255,0.12)', padding: '44px 48px', display: 'flex', flexDirection: 'column', justifyContent: 'center', textAlign: 'center'}}>
        <div style={{fontSize: 20, letterSpacing: 5, color: '#fde047', fontWeight: 900}}>QUOTE LOCK</div>
        <div style={{marginTop: 24, fontSize: 86, lineHeight: 0.96, fontWeight: 930, letterSpacing: -4}}>{page.visual.headlineText}</div>
        <div style={{marginTop: 24, fontSize: 48, lineHeight: 1.18, fontStyle: 'italic', color: 'rgba(255,255,255,0.92)'}}>{page.visual.quoteText || page.visual.bodyText}</div>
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
    <div style={{position: 'absolute', left: 58, right: 58, bottom: 92}}>
      <div style={{borderRadius: 32, background: 'rgba(6,10,22,0.74)', border: '1px solid rgba(255,255,255,0.14)', boxShadow: '0 24px 90px rgba(0,0,0,0.34)', padding: '20px 24px', backdropFilter: 'blur(16px)'}}>
        <div style={{fontSize: 16, letterSpacing: 4, color: 'rgba(255,255,255,0.72)', marginBottom: 12, fontWeight: 800}}>VOICE CURRENT</div>
        <div style={{display: 'flex', flexDirection: 'column', gap: 8}}>
          {lines.map((line, index) => (
            <div key={`${segment.sceneId ?? segment.id ?? 'segment'}-${index}`} style={{position: 'relative', fontSize: 54, lineHeight: 1.06, fontWeight: 900, letterSpacing: -1.2, color: 'rgba(255,255,255,0.20)'}}>
              {line}
              <div style={{position: 'absolute', inset: 0, width: `${progress * 100}%`, overflow: 'hidden', whiteSpace: 'nowrap', color: '#ffffff'}}>{line}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export const DailyAiNewsDynamicV2: React.FC<TimelineProps> = (props) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const segments = props.audio.segments;
  const speakingVolume = dbToLinear(props.audio.backgroundMusic.volumeWhenVoiceDb);
  const silentVolume = dbToLinear(props.audio.backgroundMusic.volumeWhenNoVoiceDb);
  const totalFrames = Math.ceil((props.totalDurationMs / 1000) * fps);

  return (
    <AbsoluteFill style={{backgroundColor: '#020617', color: '#fff', fontFamily: 'Inter, Arial, sans-serif'}}>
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

      <div style={{position: 'absolute', left: 54, right: 54, bottom: 34}}>
        <div style={{height: 10, borderRadius: 9999, background: 'rgba(255,255,255,0.14)', overflow: 'hidden'}}>
          <div
            style={{
              height: '100%',
              width: `${Math.min(100, (frame / Math.max(1, totalFrames)) * 100)}%`,
              background: 'linear-gradient(90deg, #22c55e 0%, #38bdf8 52%, #fbbf24 100%)',
              boxShadow: '0 0 24px rgba(56,189,248,0.5)',
            }}
          />
        </div>
      </div>
    </AbsoluteFill>
  );
};
