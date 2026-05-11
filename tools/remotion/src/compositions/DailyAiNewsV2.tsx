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
import type {AudioSegment, CaptionPhrase, TimelineProps} from '../types';

const dbToLinear = (db: number) => Math.pow(10, db / 20);
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

const getSegmentDurationMs = (segment: AudioSegment) => {
  return (
    segment.voice?.durationMs ??
    segment.durationMs ??
    (segment.endMs !== undefined ? Math.max(0, segment.endMs - segment.startMs - segment.pauseAfterMs) : 0)
  );
};

const isCaptionArray = (captions: AudioSegment['captions']): captions is CaptionPhrase[] => {
  return Array.isArray(captions);
};

type Palette = {
  bg1: string;
  bg2: string;
  bg3: string;
  accent: string;
  accentSoft: string;
  accent2: string;
  ink: string;
  panel: string;
  panelStrong: string;
  chip: string;
};

type Variant = 'hook' | 'news' | 'explain' | 'important' | 'ending';

type SceneContext = {
  frame: number;
  fps: number;
  durationInFrames: number;
  segment: AudioSegment;
  palette: Palette;
  localMs: number;
  variant: Variant;
  progressInStory: number;
  phrase?: CaptionPhrase;
};

const palettes: Record<Variant, Palette> = {
  hook: {
    bg1: '#09090f',
    bg2: '#19122f',
    bg3: '#0b2531',
    accent: '#7c3aed',
    accentSoft: 'rgba(124,58,237,0.24)',
    accent2: '#06b6d4',
    ink: '#f5f7fb',
    panel: 'rgba(10,12,22,0.50)',
    panelStrong: 'rgba(13,15,28,0.80)',
    chip: 'rgba(124,58,237,0.18)',
  },
  news: {
    bg1: '#0d1117',
    bg2: '#17202a',
    bg3: '#0f3550',
    accent: '#4da3ff',
    accentSoft: 'rgba(77,163,255,0.22)',
    accent2: '#ffb300',
    ink: '#f5f7fb',
    panel: 'rgba(11,16,24,0.52)',
    panelStrong: 'rgba(13,18,28,0.80)',
    chip: 'rgba(77,163,255,0.16)',
  },
  explain: {
    bg1: '#09131c',
    bg2: '#123246',
    bg3: '#123c54',
    accent: '#22c55e',
    accentSoft: 'rgba(34,197,94,0.20)',
    accent2: '#7dd3fc',
    ink: '#eef6ff',
    panel: 'rgba(8,18,27,0.54)',
    panelStrong: 'rgba(10,22,34,0.80)',
    chip: 'rgba(34,197,94,0.14)',
  },
  important: {
    bg1: '#0b0b0f',
    bg2: '#271015',
    bg3: '#411419',
    accent: '#c1121f',
    accentSoft: 'rgba(193,18,31,0.24)',
    accent2: '#39ff14',
    ink: '#fff7f7',
    panel: 'rgba(15,10,12,0.58)',
    panelStrong: 'rgba(24,11,13,0.84)',
    chip: 'rgba(193,18,31,0.18)',
  },
  ending: {
    bg1: '#0d1016',
    bg2: '#18212d',
    bg3: '#102b40',
    accent: '#c9a84c',
    accentSoft: 'rgba(201,168,76,0.22)',
    accent2: '#7da4ff',
    ink: '#faf8f2',
    panel: 'rgba(13,16,22,0.54)',
    panelStrong: 'rgba(16,20,28,0.80)',
    chip: 'rgba(201,168,76,0.16)',
  },
};

const componentLabels: Record<string, string> = {
  HeadlineCard: 'SIGNAL LOCK',
  TextPanel: 'GRID CONTEXT',
  HighlightCard: 'SHOCK WINDOW',
};

const inferVariant = (segment: AudioSegment): Variant => {
  const sceneType = segment.sceneType ?? '';
  if (sceneType === 'hook') return 'hook';
  if (sceneType === 'important') return 'important';
  if (sceneType === 'ending' || sceneType === 'payoff') return 'ending';
  if (sceneType === 'news') return 'news';
  return 'explain';
};

const splitHeadline = (segment: AudioSegment) => {
  const text = segment.visual?.headlineText || segment.headlineText || segment.text || '';
  return text.split('\n').filter(Boolean).slice(0, 3);
};

const bodyText = (segment: AudioSegment) => segment.visual?.bodyText || segment.bodyText || segment.text;

const getActivePhrase = (segment: AudioSegment, localMs: number): CaptionPhrase | undefined => {
  const phrases = isCaptionArray(segment.captions) ? segment.captions : [];
  return phrases.find((phrase: CaptionPhrase) => localMs >= phrase.startMs && localMs < phrase.endMs) ?? phrases[phrases.length - 1];
};

const sceneOpacity = (frame: number, durationInFrames: number) => {
  const fadeIn = interpolate(frame, [0, 12], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.22, 1, 0.36, 1),
  });
  const fadeOut = interpolate(frame, [durationInFrames - 12, durationInFrames], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.4, 0, 1, 1),
  });
  return Math.min(fadeIn, fadeOut);
};

const sceneLift = (frame: number, durationInFrames: number) => {
  const intro = interpolate(frame, [0, 14], [90, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.16, 1, 0.3, 1),
  });
  const outro = interpolate(frame, [durationInFrames - 14, durationInFrames], [0, -70], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.7, 0, 0.84, 0),
  });
  return frame > durationInFrames - 14 ? outro : intro;
};

const AmbientBackground: React.FC<{ctx: SceneContext}> = ({ctx}) => {
  const {frame, durationInFrames, palette, variant} = ctx;
  const slowZoom = interpolate(frame, [0, durationInFrames], [1, 1.12], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.linear,
  });
  const tilt = interpolate(frame, [0, durationInFrames], [-3, 3], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.inOut(Easing.ease),
  });
  const drift = interpolate(frame, [0, durationInFrames], [0, 120], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.linear,
  });

  return (
    <AbsoluteFill>
      <AbsoluteFill
        style={{
          background: `linear-gradient(135deg, ${palette.bg1} 0%, ${palette.bg2} 52%, ${palette.bg3} 100%)`,
          transform: `scale(${slowZoom}) rotate(${tilt}deg)`,
        }}
      />
      <div
        style={{
          position: 'absolute',
          width: 920,
          height: 920,
          left: -160 + drift,
          top: -220,
          borderRadius: 9999,
          background: `radial-gradient(circle, ${palette.accentSoft} 0%, transparent 68%)`,
          filter: 'blur(18px)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          width: 820,
          height: 820,
          right: -180 - drift * 0.45,
          bottom: -180,
          borderRadius: 9999,
          background: `radial-gradient(circle, ${palette.accent2}38 0%, transparent 66%)`,
          filter: 'blur(16px)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          inset: 0,
          opacity: variant === 'important' ? 0.22 : 0.12,
          backgroundImage:
            variant === 'hook'
              ? 'repeating-linear-gradient(90deg, rgba(255,255,255,0.08) 0 1px, transparent 1px 80px)'
              : 'linear-gradient(rgba(255,255,255,0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.06) 1px, transparent 1px)',
          backgroundSize: variant === 'hook' ? '120px 120px' : '120px 120px',
          transform: `translate3d(${drift * 0.4}px, ${-drift * 0.28}px, 0) scale(1.05)`,
          mixBlendMode: 'overlay',
        }}
      />
    </AbsoluteFill>
  );
};

const TopHud: React.FC<{ctx: SceneContext}> = ({ctx}) => {
  const label = componentLabels[ctx.segment.visual?.component ?? ''] ?? (ctx.segment.sceneType ?? 'NEWS').toUpperCase();
  const phase = Math.round(ctx.progressInStory * 100)
    .toString()
    .padStart(2, '0');

  return (
    <div style={{position: 'absolute', left: 58, right: 58, top: 48, display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
      <div
        style={{
          padding: '14px 22px',
          borderRadius: 9999,
          border: `1px solid ${ctx.palette.accent2}66`,
          background: ctx.palette.chip,
          fontSize: 22,
          fontWeight: 800,
          letterSpacing: 3,
          boxShadow: `0 0 40px ${ctx.palette.accentSoft}`,
        }}
      >
        {label}
      </div>
      <div style={{display: 'flex', alignItems: 'center', gap: 18}}>
        <div style={{fontSize: 18, color: 'rgba(255,255,255,0.74)', letterSpacing: 4}}>PHASE {phase}</div>
        <div style={{width: 120, height: 6, borderRadius: 9999, overflow: 'hidden', background: 'rgba(255,255,255,0.12)'}}>
          <div
            style={{
              width: `${phase}%`,
              height: '100%',
              background: `linear-gradient(90deg, ${ctx.palette.accent} 0%, ${ctx.palette.accent2} 100%)`,
            }}
          />
        </div>
      </div>
    </div>
  );
};

const HookScene: React.FC<{ctx: SceneContext}> = ({ctx}) => {
  const lines = splitHeadline(ctx.segment);
  const scale = 0.92 + spring({fps: ctx.fps, frame: ctx.frame, config: {damping: 18, stiffness: 110}}) * 0.08;
  const scan = interpolate(ctx.frame, [0, ctx.durationInFrames], [-340, 1260], {extrapolateRight: 'extend'});

  return (
    <>
      <div
        style={{
          position: 'absolute',
          left: scan,
          top: 220,
          width: 220,
          height: 1500,
          transform: 'rotate(18deg)',
          background: `linear-gradient(180deg, transparent 0%, ${ctx.palette.accentSoft} 40%, transparent 100%)`,
          filter: 'blur(8px)',
          opacity: 0.9,
        }}
      />
      <div style={{position: 'absolute', left: 76, right: 76, top: 230}}>
        <div style={{fontSize: 26, letterSpacing: 6, color: ctx.palette.accent2, fontWeight: 700}}>TECH CONFLICT / LIVE SIGNAL</div>
        <div style={{marginTop: 26, display: 'flex', flexDirection: 'column', gap: 6}}>
          {lines.map((line, index) => (
            <div
              key={`${ctx.segment.id}-hook-${index}`}
              style={{
                fontSize: 132 - index * 4,
                lineHeight: 0.9,
                fontWeight: 950,
                letterSpacing: -5,
                color: ctx.palette.ink,
                textTransform: 'uppercase',
                transform: `scale(${scale}) translateX(${index % 2 === 0 ? 0 : 18}px)`,
                transformOrigin: 'left center',
                textShadow: `0 0 26px ${ctx.palette.accentSoft}`,
              }}
            >
              {line}
            </div>
          ))}
        </div>
      </div>

      <div
        style={{
          position: 'absolute',
          left: 78,
          right: 78,
          top: 780,
          borderRadius: 38,
          padding: '32px 34px',
          background: ctx.palette.panelStrong,
          border: `1px solid ${ctx.palette.accent2}4a`,
          backdropFilter: 'blur(16px)',
          boxShadow: '0 28px 90px rgba(0,0,0,0.34)',
        }}
      >
        <div style={{fontSize: 22, color: 'rgba(255,255,255,0.70)', letterSpacing: 4, marginBottom: 16}}>WHY THIS MATTERS</div>
        <div style={{fontSize: 48, lineHeight: 1.16, fontWeight: 700, color: ctx.palette.ink}}>{bodyText(ctx.segment)}</div>
      </div>
    </>
  );
};

const NewsScene: React.FC<{ctx: SceneContext}> = ({ctx}) => {
  const lines = splitHeadline(ctx.segment);
  const trackX = interpolate(ctx.frame, [0, ctx.durationInFrames], [0, 180], {extrapolateRight: 'extend'});

  return (
    <>
      <div style={{position: 'absolute', left: 74, right: 74, top: 200, bottom: 320, display: 'grid', gridTemplateColumns: '0.95fr 1.2fr', gap: 28}}>
        <div
          style={{
            borderRadius: 40,
            padding: 34,
            background: ctx.palette.panelStrong,
            border: `1px solid ${ctx.palette.accent}4d`,
            boxShadow: '0 24px 80px rgba(0,0,0,0.28)',
            overflow: 'hidden',
            position: 'relative',
          }}
        >
          <div style={{fontSize: 18, color: '#cbd5e1', letterSpacing: 4}}>LIVE TIMELINE</div>
          <div style={{marginTop: 28, display: 'flex', flexDirection: 'column', gap: 26}}>
            {[0, 1, 2, 3].map((idx) => (
              <div key={idx} style={{display: 'flex', gap: 16, alignItems: 'center'}}>
                <div style={{width: 16, height: 16, borderRadius: 9999, background: idx <= 1 ? ctx.palette.accent : 'rgba(255,255,255,0.18)', boxShadow: idx <= 1 ? `0 0 20px ${ctx.palette.accentSoft}` : 'none'}} />
                <div style={{height: 2, flex: 1, background: idx === 1 ? `linear-gradient(90deg, ${ctx.palette.accent} 0%, rgba(255,255,255,0.12) 100%)` : 'rgba(255,255,255,0.10)'}} />
              </div>
            ))}
          </div>
          <div
            style={{
              position: 'absolute',
              left: -120 + trackX,
              bottom: -60,
              width: 320,
              height: 320,
              borderRadius: 9999,
              background: `radial-gradient(circle, ${ctx.palette.accentSoft} 0%, transparent 70%)`,
            }}
          />
        </div>
        <div
          style={{
            borderRadius: 44,
            padding: '38px 40px',
            background: ctx.palette.panel,
            border: `1px solid ${ctx.palette.accent2}42`,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            backdropFilter: 'blur(14px)',
          }}
        >
          <div>
            <div style={{fontSize: 24, color: ctx.palette.accent2, letterSpacing: 5, fontWeight: 700}}>WHAT HAPPENS NEXT</div>
            <div style={{marginTop: 20, display: 'flex', flexDirection: 'column', gap: 2}}>
              {lines.map((line, index) => (
                <div key={index} style={{fontSize: 104 - index * 8, fontWeight: 940, lineHeight: 0.92, letterSpacing: -4}}>{line}</div>
              ))}
            </div>
          </div>
          <div style={{fontSize: 42, lineHeight: 1.18, color: ctx.palette.ink, fontWeight: 650}}>{bodyText(ctx.segment)}</div>
        </div>
      </div>
    </>
  );
};

const ExplainScene: React.FC<{ctx: SceneContext}> = ({ctx}) => {
  const lines = splitHeadline(ctx.segment);
  const graph = Array.from({length: 18}).map((_, i) => 30 + ((Math.sin(ctx.frame / 6 + i * 0.6) + 1) / 2) * 120);

  return (
    <>
      <div style={{position: 'absolute', left: 76, right: 76, top: 210, display: 'grid', gridTemplateColumns: '1.25fr 0.85fr', gap: 30}}>
        <div
          style={{
            borderRadius: 44,
            padding: '40px 40px',
            background: ctx.palette.panelStrong,
            border: `1px solid ${ctx.palette.accent}40`,
            boxShadow: '0 26px 90px rgba(0,0,0,0.30)',
          }}
        >
          <div style={{fontSize: 22, color: ctx.palette.accent2, letterSpacing: 5, fontWeight: 700}}>DECODE THE STORY</div>
          <div style={{marginTop: 22, display: 'flex', flexDirection: 'column', gap: 4}}>
            {lines.map((line, index) => (
              <div key={index} style={{fontSize: 96 - index * 8, fontWeight: 900, lineHeight: 0.94, letterSpacing: -4}}>{line}</div>
            ))}
          </div>
          <div style={{marginTop: 28, fontSize: 40, lineHeight: 1.2, fontWeight: 650, color: ctx.palette.ink}}>{bodyText(ctx.segment)}</div>
        </div>

        <div
          style={{
            borderRadius: 36,
            padding: 28,
            background: ctx.palette.panel,
            border: `1px solid ${ctx.palette.accent2}33`,
            backdropFilter: 'blur(12px)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}
        >
          <div style={{fontSize: 18, color: '#d1fae5', letterSpacing: 4}}>SIGNAL GRAPH</div>
          <div style={{display: 'flex', gap: 8, alignItems: 'end', height: 220, marginTop: 16}}>
            {graph.map((bar, i) => (
              <div key={i} style={{flex: 1, height: bar, borderRadius: 9999, background: `linear-gradient(180deg, ${ctx.palette.accent2} 0%, ${ctx.palette.accent} 100%)`, opacity: 0.18 + i / 25}} />
            ))}
          </div>
          <div style={{marginTop: 18, fontSize: 24, lineHeight: 1.3, color: 'rgba(255,255,255,0.75)'}}>{ctx.segment.visual?.visualRole ?? 'analysis'}</div>
        </div>
      </div>
    </>
  );
};

const ImportantScene: React.FC<{ctx: SceneContext}> = ({ctx}) => {
  const lines = splitHeadline(ctx.segment);
  const alertScale = 0.96 + spring({fps: ctx.fps, frame: ctx.frame, config: {damping: 14, stiffness: 120}}) * 0.07;
  const diagonal = interpolate(ctx.frame, [0, ctx.durationInFrames], [-500, 1000], {extrapolateRight: 'extend'});

  return (
    <>
      <div
        style={{
          position: 'absolute',
          left: diagonal,
          top: -120,
          width: 240,
          height: 2400,
          transform: 'rotate(24deg)',
          background: `linear-gradient(180deg, transparent 0%, ${ctx.palette.accentSoft} 40%, transparent 100%)`,
          opacity: 0.9,
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: 78,
          right: 78,
          top: 250,
          borderRadius: 46,
          padding: '42px 42px',
          background: ctx.palette.panelStrong,
          border: `1px solid ${ctx.palette.accent2}55`,
          boxShadow: '0 32px 110px rgba(0,0,0,0.36)',
        }}
      >
        <div style={{fontSize: 20, color: '#ffe4d6', letterSpacing: 5, fontWeight: 800}}>HIGH IMPACT MOMENT</div>
        <div style={{marginTop: 20, display: 'flex', flexDirection: 'column', gap: 4}}>
          {lines.map((line, index) => (
            <div
              key={index}
              style={{
                fontSize: 116 - index * 8,
                lineHeight: 0.9,
                fontWeight: 950,
                letterSpacing: -5,
                transform: `scale(${alertScale}) translateX(${index * 8}px)`,
                transformOrigin: 'left center',
                textTransform: 'uppercase',
                textShadow: `0 0 22px ${ctx.palette.accentSoft}`,
              }}
            >
              {line}
            </div>
          ))}
        </div>
        <div style={{marginTop: 28, display: 'grid', gridTemplateColumns: '1.15fr 0.85fr', gap: 22}}>
          <div style={{fontSize: 42, lineHeight: 1.18, color: ctx.palette.ink, fontWeight: 700}}>{bodyText(ctx.segment)}</div>
          <div style={{borderRadius: 28, padding: '22px 22px', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.10)'}}>
            <div style={{fontSize: 18, color: '#fed7aa', letterSpacing: 4}}>ALERT</div>
            <div style={{marginTop: 18, display: 'flex', flexDirection: 'column', gap: 14}}>
              {[0, 1, 2].map((idx) => (
                <div key={idx} style={{height: 12, borderRadius: 9999, background: idx === 0 ? `linear-gradient(90deg, ${ctx.palette.accent} 0%, ${ctx.palette.accent2} 100%)` : 'rgba(255,255,255,0.16)'}} />
              ))}
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

const EndingScene: React.FC<{ctx: SceneContext}> = ({ctx}) => {
  const lines = splitHeadline(ctx.segment);
  const glow = 0.92 + Math.sin(ctx.frame / 10) * 0.05;

  return (
    <>
      <div
        style={{
          position: 'absolute',
          left: 110,
          right: 110,
          top: 180,
          bottom: 360,
          borderRadius: 48,
          background: `radial-gradient(circle at 50% 30%, ${ctx.palette.accentSoft} 0%, ${ctx.palette.panelStrong} 56%, rgba(0,0,0,0.12) 100%)`,
          border: `1px solid ${ctx.palette.accent2}44`,
          boxShadow: '0 34px 110px rgba(0,0,0,0.34)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
          padding: '40px 54px',
          transform: `scale(${glow})`,
        }}
      >
        <div style={{fontSize: 22, color: ctx.palette.accent2, letterSpacing: 5, fontWeight: 800}}>FINAL TAKEAWAY</div>
        <div style={{marginTop: 24, display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'center'}}>
          {lines.map((line, index) => (
            <div key={index} style={{fontSize: 112 - index * 8, fontWeight: 950, lineHeight: 0.92, letterSpacing: -5, textTransform: 'uppercase'}}>{line}</div>
          ))}
        </div>
        <div style={{marginTop: 28, fontSize: 42, lineHeight: 1.2, fontWeight: 650, maxWidth: 780, color: ctx.palette.ink}}>{bodyText(ctx.segment)}</div>
      </div>
    </>
  );
};

const SceneStage: React.FC<{ctx: SceneContext}> = ({ctx}) => {
  if (ctx.variant === 'hook') return <HookScene ctx={ctx} />;
  if (ctx.variant === 'news') return <NewsScene ctx={ctx} />;
  if (ctx.variant === 'important') return <ImportantScene ctx={ctx} />;
  if (ctx.variant === 'ending') return <EndingScene ctx={ctx} />;
  return <ExplainScene ctx={ctx} />;
};

const CaptionOverlay: React.FC<{ctx: SceneContext}> = ({ctx}) => {
  const phrase = ctx.phrase;
  const lines = phrase?.lines?.length ? phrase.lines : [ctx.segment.text];
  const phraseProgress = phrase ? clamp01((ctx.localMs - phrase.startMs) / Math.max(1, phrase.endMs - phrase.startMs)) : 1;
  const wipe = interpolate(phraseProgress, [0, 1], [0.2, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.22, 1, 0.36, 1),
  });

  return (
    <div style={{position: 'absolute', left: 70, right: 70, bottom: 102}}>
      <div
        style={{
          borderRadius: 36,
          padding: '24px 30px',
          background: 'rgba(4,10,24,0.68)',
          border: `1px solid ${ctx.palette.accent2}40`,
          backdropFilter: 'blur(16px)',
          boxShadow: '0 24px 80px rgba(0,0,0,0.34)',
        }}
      >
        <div style={{fontSize: 18, color: 'rgba(255,255,255,0.74)', letterSpacing: 4, marginBottom: 14}}>VOICE TRACK</div>
        <div style={{display: 'flex', flexDirection: 'column', gap: 8}}>
          {lines.map((line, index) => (
            <div
              key={`${ctx.segment.id}-${phrase?.phraseIndex ?? 'fallback'}-${index}`}
              style={{
                position: 'relative',
                fontSize: 60,
                lineHeight: 1.06,
                fontWeight: 900,
                letterSpacing: -1.4,
                color: 'rgba(255,255,255,0.24)',
              }}
            >
              {line}
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  width: `${wipe * 100}%`,
                  overflow: 'hidden',
                  whiteSpace: 'nowrap',
                  color: '#ffffff',
                  textShadow: `0 0 22px ${ctx.palette.accentSoft}`,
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

const SceneVisual: React.FC<{segment: AudioSegment; totalDurationMs: number}> = ({segment, totalDurationMs}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const segmentDurationMs = getSegmentDurationMs(segment);
  const durationInFrames = Math.max(1, Math.round((segmentDurationMs / 1000) * fps));
  const localMs = Math.min(segmentDurationMs, (frame / fps) * 1000);
  const variant = inferVariant(segment);
  const palette = palettes[variant];
  const phrase = getActivePhrase(segment, localMs);
  const ctx: SceneContext = {
    frame,
    fps,
    durationInFrames,
    segment,
    palette,
    localMs,
    variant,
    progressInStory: clamp01(segment.startMs / Math.max(totalDurationMs, 1)),
    phrase,
  };

  return (
    <AbsoluteFill style={{opacity: sceneOpacity(frame, durationInFrames), transform: `translateY(${sceneLift(frame, durationInFrames)}px)`}}>
      <AmbientBackground ctx={ctx} />
      <TopHud ctx={ctx} />
      <SceneStage ctx={ctx} />
      <CaptionOverlay ctx={ctx} />
      <div
        style={{
          position: 'absolute',
          right: -110,
          top: 160,
          transform: `rotate(90deg) translateX(${interpolate(frame, [0, durationInFrames], [24, -24])}px)`,
          transformOrigin: 'top right',
          fontSize: variant === 'important' ? 220 : 250,
          fontWeight: 950,
          letterSpacing: -8,
          color: 'rgba(255,255,255,0.05)',
        }}
      >
        {variant.toUpperCase()}
      </div>
    </AbsoluteFill>
  );
};

export const DailyAiNewsV2: React.FC<TimelineProps> = (props) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const bgmSpeakingVolume = dbToLinear(props.audio.backgroundMusic.volumeWhenVoiceDb);
  const bgmPauseVolume = dbToLinear(props.audio.backgroundMusic.volumeWhenNoVoiceDb);
  const totalFrames = Math.ceil((props.totalDurationMs / 1000) * fps);
  const bgmSrc = props.audio.backgroundMusic.webSrc ?? props.audio.backgroundMusic.file;

  return (
    <AbsoluteFill style={{backgroundColor: '#020617', color: 'white', fontFamily: 'Inter, Arial, sans-serif'}}>
      {bgmSrc ? (
        <Audio
          src={staticFile(bgmSrc.replace(/^\//, ''))}
          volume={(f) => {
            const ms = (f / fps) * 1000;
            const inVoice = props.audio.segments.some((segment) => ms >= segment.startMs && ms < segment.startMs + getSegmentDurationMs(segment));
            return inVoice ? bgmSpeakingVolume : bgmPauseVolume;
          }}
        />
      ) : null}

      {props.audio.segments.map((segment) => {
        const startFrame = Math.round((segment.startMs / 1000) * fps);
        const voiceSrc = segment.webSrc ?? segment.voice?.file ?? segment.ttsPath;
        if (!voiceSrc) {
          return null;
        }
        return (
          <Sequence key={`${segment.id}-audio`} from={startFrame}>
            <Audio src={staticFile(voiceSrc.replace(/^\//, ''))} />
          </Sequence>
        );
      })}

      {props.audio.segments.flatMap((segment) =>
        (segment.sfx ?? []).map((sfx, index) => {
          const startFrame = Math.round((sfx.atMs / 1000) * fps);
          return (
            <Sequence key={`${segment.id}-sfx-${index}`} from={startFrame}>
              <Audio src={staticFile(sfx.webSrc.replace(/^\//, ''))} volume={dbToLinear(sfx.volumeDb)} />
            </Sequence>
          );
        }),
      )}

      {props.audio.segments.map((segment) => {
        const startFrame = Math.round((segment.startMs / 1000) * fps);
        const durationFrames = Math.max(1, Math.round((getSegmentDurationMs(segment) / 1000) * fps));
        return (
          <Sequence key={`${segment.id}-visual`} from={startFrame} durationInFrames={durationFrames}>
            <SceneVisual segment={segment} totalDurationMs={props.totalDurationMs} />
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
