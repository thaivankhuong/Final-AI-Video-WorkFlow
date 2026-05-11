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

const PAGE_THEME: Record<string, {bg: string; accent: string; glow: string; panel: string}> = {
  hook_blast: {bg: 'linear-gradient(135deg, #09090f 0%, #1f1147 48%, #0f2942 100%)', accent: '#8b5cf6', glow: 'rgba(139,92,246,0.35)', panel: 'rgba(10,12,24,0.68)'},
  stat_spotlight: {bg: 'linear-gradient(135deg, #08131f 0%, #0f3551 46%, #10212f 100%)', accent: '#22d3ee', glow: 'rgba(34,211,238,0.32)', panel: 'rgba(8,18,28,0.70)'},
  timeline_flow: {bg: 'linear-gradient(135deg, #0d1017 0%, #1a2840 46%, #143f57 100%)', accent: '#60a5fa', glow: 'rgba(96,165,250,0.30)', panel: 'rgba(11,17,30,0.70)'},
  comparison_split: {bg: 'linear-gradient(135deg, #120d1d 0%, #2a1334 45%, #10243f 100%)', accent: '#f472b6', glow: 'rgba(244,114,182,0.30)', panel: 'rgba(20,12,28,0.72)'},
  quote_focus: {bg: 'linear-gradient(135deg, #0f1016 0%, #22203c 45%, #2e2154 100%)', accent: '#f59e0b', glow: 'rgba(245,158,11,0.28)', panel: 'rgba(18,18,30,0.72)'},
  explainer_stack: {bg: 'linear-gradient(135deg, #08131f 0%, #11344c 48%, #0d2236 100%)', accent: '#34d399', glow: 'rgba(52,211,153,0.28)', panel: 'rgba(8,18,27,0.72)'},
  impact_card: {bg: 'linear-gradient(135deg, #110b12 0%, #39111f 44%, #58131a 100%)', accent: '#fb7185', glow: 'rgba(251,113,133,0.32)', panel: 'rgba(24,10,16,0.74)'},
  summary_punch: {bg: 'linear-gradient(135deg, #11131a 0%, #1e2c40 46%, #103149 100%)', accent: '#fbbf24', glow: 'rgba(251,191,36,0.28)', panel: 'rgba(14,18,28,0.72)'},
};

const getPageTheme = (pageType: string) => PAGE_THEME[pageType] ?? PAGE_THEME.explainer_stack;

const BackgroundLayer: React.FC<{pageType: string; progress: number}> = ({pageType, progress}) => {
  const theme = getPageTheme(pageType);
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{background: theme.bg}} />
      <div
        style={{
          position: 'absolute',
          inset: '-10%',
          background: `radial-gradient(circle at ${20 + progress * 40}% ${25 + progress * 18}%, ${theme.glow} 0%, transparent 42%)`,
          filter: 'blur(28px)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          inset: 0,
          opacity: 0.16,
          backgroundImage: 'linear-gradient(rgba(255,255,255,0.10) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.06) 1px, transparent 1px)',
          backgroundSize: '110px 110px',
          transform: `translate(${progress * 60}px, ${-progress * 50}px) scale(1.04)`,
        }}
      />
    </AbsoluteFill>
  );
};

const PageShell: React.FC<{
  page: PageVisual;
  children: React.ReactNode;
}> = ({page, children}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const durationFrames = Math.max(1, Math.round((page.durationMs / 1000) * fps));
  const opacity = interpolate(frame, [0, 10, durationFrames - 10, durationFrames], [0, 1, 1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.22, 1, 0.36, 1),
  });
  const lift = interpolate(frame, [0, 14], [70, 0], {extrapolateRight: 'clamp'});
  const theme = getPageTheme(page.pageType);

  return (
    <AbsoluteFill style={{opacity, transform: `translateY(${lift}px)`}}>
      <BackgroundLayer pageType={page.pageType} progress={frame / Math.max(durationFrames, 1)} />
      <div style={{position: 'absolute', top: 52, left: 58, right: 58, display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
        <div style={{padding: '14px 20px', borderRadius: 9999, background: 'rgba(255,255,255,0.06)', border: `1px solid ${theme.accent}55`, fontWeight: 800, fontSize: 22, letterSpacing: 3}}>
          {page.pageType.replace(/_/g, ' ').toUpperCase()}
        </div>
        <div style={{fontSize: 18, color: 'rgba(255,255,255,0.72)', letterSpacing: 4}}>{page.visual.motionEnergy?.toUpperCase() ?? 'MEDIUM'} ENERGY</div>
      </div>
      {children}
    </AbsoluteFill>
  );
};

const HookBlastPage: React.FC<{page: PageVisual}> = ({page}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const pop = 0.94 + spring({fps, frame, config: {damping: 16, stiffness: 120}}) * 0.08;
  return (
    <PageShell page={page}>
      <div style={{position: 'absolute', left: 72, right: 72, top: 220}}>
        <div style={{fontSize: 28, letterSpacing: 6, color: '#a5b4fc', fontWeight: 700}}>BREAKING SIGNAL</div>
        <div style={{marginTop: 26, fontSize: 132, lineHeight: 0.9, letterSpacing: -5, fontWeight: 950, textTransform: 'uppercase', transform: `scale(${pop})`, transformOrigin: 'left center'}}>
          {page.visual.headlineText}
        </div>
        <div style={{marginTop: 34, maxWidth: 820, fontSize: 48, lineHeight: 1.16, color: 'rgba(255,255,255,0.92)', fontWeight: 650}}>{page.visual.bodyText}</div>
      </div>
    </PageShell>
  );
};

const StatSpotlightPage: React.FC<{page: PageVisual}> = ({page}) => {
  return (
    <PageShell page={page}>
      <div style={{position: 'absolute', left: 74, right: 74, top: 220, bottom: 220, display: 'grid', gridTemplateColumns: '0.85fr 1.15fr', gap: 30}}>
        <div style={{borderRadius: 42, padding: 36, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.10)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between'}}>
          <div style={{fontSize: 20, letterSpacing: 4, color: '#67e8f9'}}>KEY METRIC</div>
          <div style={{fontSize: 132, lineHeight: 0.88, fontWeight: 950, letterSpacing: -6}}>{page.visual.keyStat || 'AI'}</div>
          <div style={{fontSize: 28, color: 'rgba(255,255,255,0.72)'}}>{page.visual.visualRole}</div>
        </div>
        <div style={{borderRadius: 42, padding: '38px 40px', background: 'rgba(5,10,20,0.54)', border: '1px solid rgba(255,255,255,0.10)', backdropFilter: 'blur(16px)'}}>
          <div style={{fontSize: 96, lineHeight: 0.94, fontWeight: 930, letterSpacing: -4}}>{page.visual.headlineText}</div>
          <div style={{marginTop: 28, fontSize: 42, lineHeight: 1.18, color: 'rgba(255,255,255,0.90)'}}>{page.visual.bodyText}</div>
          <div style={{marginTop: 30, display: 'flex', flexDirection: 'column', gap: 14}}>
            {(page.visual.supportingPoints ?? []).slice(0, 3).map((point, index) => (
              <div key={index} style={{padding: '16px 20px', borderRadius: 24, background: 'rgba(255,255,255,0.05)', fontSize: 28, lineHeight: 1.2}}>{point}</div>
            ))}
          </div>
        </div>
      </div>
    </PageShell>
  );
};

const ComparisonSplitPage: React.FC<{page: PageVisual}> = ({page}) => {
  const points = page.visual.supportingPoints ?? [];
  return (
    <PageShell page={page}>
      <div style={{position: 'absolute', left: 70, right: 70, top: 220, bottom: 220, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 18}}>
        <div style={{borderRadius: 42, padding: 36, background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.10)'}}>
          <div style={{fontSize: 22, letterSpacing: 5, color: '#f9a8d4'}}>TENSION</div>
          <div style={{marginTop: 22, fontSize: 82, lineHeight: 0.96, fontWeight: 900, letterSpacing: -3}}>{page.visual.headlineText}</div>
        </div>
        <div style={{borderRadius: 42, padding: 36, background: 'rgba(5,10,20,0.60)', border: '1px solid rgba(255,255,255,0.10)'}}>
          <div style={{fontSize: 22, letterSpacing: 5, color: '#93c5fd'}}>WHY IT SPLITS</div>
          <div style={{marginTop: 24, display: 'flex', flexDirection: 'column', gap: 16}}>
            {points.map((point, index) => (
              <div key={index} style={{fontSize: 32, lineHeight: 1.18, padding: '18px 20px', borderRadius: 24, background: 'rgba(255,255,255,0.05)'}}>{point}</div>
            ))}
          </div>
        </div>
      </div>
    </PageShell>
  );
};

const QuoteFocusPage: React.FC<{page: PageVisual}> = ({page}) => {
  return (
    <PageShell page={page}>
      <div style={{position: 'absolute', left: 88, right: 88, top: 240, bottom: 260, borderRadius: 48, padding: '50px 56px', background: 'rgba(8,10,20,0.62)', border: '1px solid rgba(255,255,255,0.12)', display: 'flex', flexDirection: 'column', justifyContent: 'center', textAlign: 'center'}}>
        <div style={{fontSize: 22, letterSpacing: 5, color: '#fcd34d'}}>QUOTE FOCUS</div>
        <div style={{marginTop: 24, fontSize: 84, lineHeight: 0.96, fontWeight: 920, letterSpacing: -4}}>{page.visual.headlineText}</div>
        <div style={{marginTop: 32, fontSize: 50, lineHeight: 1.18, fontStyle: 'italic', color: 'rgba(255,255,255,0.92)'}}>{page.visual.quoteText || page.visual.bodyText}</div>
      </div>
    </PageShell>
  );
};

const ExplainerStackPage: React.FC<{page: PageVisual}> = ({page}) => {
  const points = page.visual.supportingPoints ?? [];
  return (
    <PageShell page={page}>
      <div style={{position: 'absolute', left: 76, right: 76, top: 214, bottom: 220, display: 'grid', gridTemplateColumns: '1.15fr 0.85fr', gap: 28}}>
        <div style={{borderRadius: 44, padding: '40px 40px', background: 'rgba(8,16,26,0.62)', border: '1px solid rgba(255,255,255,0.10)'}}>
          <div style={{fontSize: 94, lineHeight: 0.94, fontWeight: 920, letterSpacing: -4}}>{page.visual.headlineText}</div>
          <div style={{marginTop: 26, fontSize: 42, lineHeight: 1.18, color: 'rgba(255,255,255,0.90)'}}>{page.visual.bodyText}</div>
        </div>
        <div style={{display: 'flex', flexDirection: 'column', gap: 16}}>
          {points.slice(0, 3).map((point, index) => (
            <div key={index} style={{flex: 1, borderRadius: 30, padding: 24, background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.10)', display: 'flex', alignItems: 'center', fontSize: 30, lineHeight: 1.18}}>{point}</div>
          ))}
        </div>
      </div>
    </PageShell>
  );
};

const ImpactCardPage: React.FC<{page: PageVisual}> = ({page}) => {
  return (
    <PageShell page={page}>
      <div style={{position: 'absolute', left: 78, right: 78, top: 250, borderRadius: 46, padding: '42px 42px', background: 'rgba(25,10,16,0.74)', border: '1px solid rgba(255,255,255,0.12)', boxShadow: '0 32px 110px rgba(0,0,0,0.36)'}}>
        <div style={{fontSize: 20, color: '#fecdd3', letterSpacing: 5, fontWeight: 800}}>HIGH IMPACT</div>
        <div style={{marginTop: 20, fontSize: 116, lineHeight: 0.9, fontWeight: 950, letterSpacing: -5, textTransform: 'uppercase'}}>{page.visual.headlineText}</div>
        <div style={{marginTop: 28, fontSize: 42, lineHeight: 1.18, color: 'rgba(255,255,255,0.94)', fontWeight: 700}}>{page.visual.bodyText}</div>
      </div>
    </PageShell>
  );
};

const SummaryPunchPage: React.FC<{page: PageVisual}> = ({page}) => {
  return (
    <PageShell page={page}>
      <div style={{position: 'absolute', left: 110, right: 110, top: 180, bottom: 340, borderRadius: 48, background: 'rgba(12,18,28,0.68)', border: '1px solid rgba(255,255,255,0.12)', boxShadow: '0 34px 110px rgba(0,0,0,0.34)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: '40px 54px'}}>
        <div style={{fontSize: 22, color: '#fde68a', letterSpacing: 5, fontWeight: 800}}>FINAL TAKEAWAY</div>
        <div style={{marginTop: 24, fontSize: 108, fontWeight: 950, lineHeight: 0.92, letterSpacing: -5, textTransform: 'uppercase'}}>{page.visual.headlineText}</div>
        <div style={{marginTop: 28, fontSize: 42, lineHeight: 1.2, fontWeight: 650, maxWidth: 780, color: 'rgba(255,255,255,0.92)'}}>{page.visual.bodyText}</div>
      </div>
    </PageShell>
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
    case 'quote_focus':
      return <QuoteFocusPage page={page} />;
    case 'impact_card':
      return <ImpactCardPage page={page} />;
    case 'summary_punch':
      return <SummaryPunchPage page={page} />;
    case 'timeline_flow':
    case 'explainer_stack':
    default:
      return <ExplainerStackPage page={page} />;
  }
};

const CaptionOverlay: React.FC<{segment: AudioSegment}> = ({segment}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const localMs = (frame / fps) * 1000;
  const phrases = Array.isArray(segment.captions) ? segment.captions : [];
  const phrase = phrases.find((item) => localMs >= item.startMs && localMs < item.endMs) ?? phrases[phrases.length - 1];
  const lines = phrase?.lines?.length ? phrase.lines : [segment.text || segment.screenText || segment.spokenText || ''];
  const progress = phrase ? clamp01((localMs - phrase.startMs) / Math.max(1, phrase.endMs - phrase.startMs)) : 1;

  return (
    <div style={{position: 'absolute', left: 70, right: 70, bottom: 102}}>
      <div style={{borderRadius: 36, padding: '24px 30px', background: 'rgba(4,10,24,0.68)', border: '1px solid rgba(255,255,255,0.14)', backdropFilter: 'blur(16px)', boxShadow: '0 24px 80px rgba(0,0,0,0.34)'}}>
        <div style={{fontSize: 18, color: 'rgba(255,255,255,0.74)', letterSpacing: 4, marginBottom: 14}}>VOICE TRACK</div>
        <div style={{display: 'flex', flexDirection: 'column', gap: 8}}>
          {lines.map((line, index) => (
            <div key={`${segment.sceneId ?? segment.id ?? 'segment'}-${index}`} style={{position: 'relative', fontSize: 60, lineHeight: 1.06, fontWeight: 900, letterSpacing: -1.4, color: 'rgba(255,255,255,0.24)'}}>
              {line}
              <div style={{position: 'absolute', inset: 0, width: `${progress * 100}%`, overflow: 'hidden', whiteSpace: 'nowrap', color: '#ffffff'}}>{line}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export const DailyAiNewsDynamicV1: React.FC<TimelineProps> = (props) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const segments = props.audio.segments;
  const bgmSpeakingVolume = dbToLinear(props.audio.backgroundMusic.volumeWhenVoiceDb);
  const bgmPauseVolume = dbToLinear(props.audio.backgroundMusic.volumeWhenNoVoiceDb);
  const totalFrames = Math.ceil((props.totalDurationMs / 1000) * fps);

  return (
    <AbsoluteFill style={{backgroundColor: '#020617', color: 'white', fontFamily: 'Inter, Arial, sans-serif'}}>
      {props.audio.backgroundMusic.webSrc ? (
        <Audio
          src={staticFile(props.audio.backgroundMusic.webSrc.replace(/^\//, ''))}
          volume={(f) => {
            const ms = (f / fps) * 1000;
            const inVoice = segments.some((segment) => ms >= segment.startMs && ms < segment.startMs + (segment.durationMs ?? 0));
            return inVoice ? bgmSpeakingVolume : bgmPauseVolume;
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

      {segments.flatMap((segment) => {
        const pages = segment.pageVisuals ?? [];
        return pages.map((page) => {
          const startFrame = Math.round(((page.startMs ?? segment.startMs) / 1000) * fps);
          const durationFrames = Math.max(1, Math.round((page.durationMs / 1000) * fps));
          return (
            <Sequence key={`${page.pageId}-visual`} from={startFrame} durationInFrames={durationFrames}>
              <PageRenderer page={page} />
            </Sequence>
          );
        });
      })}

      {segments.map((segment) => {
        const startFrame = Math.round((segment.startMs / 1000) * fps);
        const durationFrames = Math.max(1, Math.round(((segment.durationMs ?? 0) / 1000) * fps));
        return (
          <Sequence key={`${segment.sceneId ?? segment.id}-caption`} from={startFrame} durationInFrames={durationFrames}>
            <CaptionOverlay segment={segment} />
          </Sequence>
        );
      })}

      <div style={{position: 'absolute', left: 58, right: 58, bottom: 36}}>
        <div style={{height: 10, width: '100%', borderRadius: 9999, background: 'rgba(255,255,255,0.14)', overflow: 'hidden'}}>
          <div
            style={{
              height: '100%',
              width: `${Math.min(100, (frame / Math.max(1, totalFrames)) * 100)}%`,
              background: 'linear-gradient(90deg, #22d3ee 0%, #8b5cf6 48%, #f97316 100%)',
              boxShadow: '0 0 22px rgba(34,211,238,0.55)',
            }}
          />
        </div>
      </div>

      <AbsoluteFill style={{pointerEvents: 'none', background: 'linear-gradient(180deg, rgba(0,0,0,0.22) 0%, rgba(0,0,0,0) 18%, rgba(0,0,0,0) 82%, rgba(0,0,0,0.30) 100%)'}} />
    </AbsoluteFill>
  );
};
