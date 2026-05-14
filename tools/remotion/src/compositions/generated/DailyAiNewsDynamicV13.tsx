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
  RenderPlanPage,
  TimelineProps,
} from '../../types';

const {fontFamily} = loadFont('normal', {
  weights: ['400', '500', '700', '800', '900'],
  subsets: ['latin', 'vietnamese'],
});

type Bundle = {
  page: RenderPlanPage;
  segment?: AudioSegment;
  index: number;
  headline: string;
  body: string;
  points: string[];
};

const c = {
  bg: '#05060a',
  ink: '#f8fafc',
  dim: 'rgba(248,250,252,0.66)',
  line: 'rgba(248,250,252,0.22)',
  red: '#ff3f58',
  amber: '#ffcf5a',
  blue: '#49b7ff',
  cyan: '#5ef5ff',
  green: '#4dff9d',
  paper: '#e7ebf2',
  darkPaper: '#151923',
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const readString = (value: unknown, fallback = '') =>
  typeof value === 'string' && value.trim() ? value : fallback;

const readNumber = (value: unknown, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

const readStrings = (value: unknown) =>
  Array.isArray(value)
    ? value.filter(
        (item): item is string => typeof item === 'string' && item.trim().length > 0,
      )
    : [];

const srcFor = (value?: string | null) => {
  if (!value) return null;
  if (/^https?:\/\//i.test(value)) return value;
  return staticFile(value.replace(/\\/g, '/').replace(/^\/+/, ''));
};

const dbToLinear = (db: number) => Math.pow(10, db / 20);

const msToFrames = (ms: number, fps: number) =>
  Math.max(1, Math.round((Math.max(0, ms) / 1000) * fps));

const clean = (value: string, fallback = '') =>
  value
    .replace(/â€¦$/g, '')
    .replace(/\s+/g, ' ')
    .replace(/\n /g, '\n')
    .trim() || fallback;

const linesOf = (value: string) =>
  value
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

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

const slow = (
  frame: number,
  input: [number, number],
  output: [number, number] = [0, 1],
) =>
  interpolate(frame, input, output, {
    easing: Easing.bezier(0.45, 0, 0.55, 1),
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

const pop = (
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
  Math.max(1, (segment.endMs ?? segment.startMs + 6000) - segment.startMs);

const fallbackPage = (segment: AudioSegment, index: number): RenderPlanPage => {
  const visual = segment.visual ?? segment.pageVisuals?.[0]?.visual ?? {};
  const durationMs = segmentDurationMs(segment);

  return {
    pageId: segment.sceneId ?? `page_${index + 1}`,
    sourceSceneId: segment.sceneId ?? `scene_${index + 1}`,
    pageType: segment.pageVisuals?.[0]?.pageType ?? segment.sceneType ?? 'news',
    startMs: segment.startMs,
    endMs: segment.startMs + durationMs,
    durationMs,
    motionEnergy: visual.motionEnergy ?? 'medium',
    transitionHint: visual.transitionHint,
    beats: {
      activation: {startOffsetMs: 0, endOffsetMs: Math.round(durationMs * 0.08)},
      primaryReveal: {
        startOffsetMs: Math.round(durationMs * 0.08),
        endOffsetMs: Math.round(durationMs * 0.22),
      },
      supportBeat: {
        startOffsetMs: Math.round(durationMs * 0.22),
        endOffsetMs: Math.round(durationMs * 0.34),
      },
      meaningBeat: {
        startOffsetMs: Math.round(durationMs * 0.34),
        endOffsetMs: Math.round(durationMs * 0.9),
      },
      exitPrep: {startOffsetMs: Math.round(durationMs * 0.9), endOffsetMs: durationMs},
    },
    normalizedText: {
      headline: visual.headlineText ?? segment.screenText ?? segment.headlineText ?? '',
      subheadline: visual.bodyText ?? segment.bodyText ?? segment.spokenText ?? '',
      supportingPoints: readStrings(visual.supportingPoints),
      keyStat: visual.keyStat ?? '',
      quoteText: visual.quoteText ?? '',
      visualEmphasis: readStrings(visual.visualRole),
      captionMode: segment.captionMode ?? 'phrase_v1',
    },
    captionGroups: [],
    audioCues: [],
    mediaStrategy: visual.component,
    mediaAsset: {mode: visual.component, resolved: 'fallback'},
    factSourceRefs: [],
    theme: {backgroundStyle: visual.backgroundStyle, motionPreset: visual.motionEnergy},
  };
};

const getPages = (props: TimelineProps): RenderPlanPage[] => {
  if (props.renderPlan?.pages?.length) {
    return [...props.renderPlan.pages].sort(
      (a: RenderPlanPage, b: RenderPlanPage) => a.startMs - b.startMs,
    );
  }

  const scenes = props.scenes?.length ? props.scenes : props.audio.segments;
  return scenes
    .map((segment: AudioSegment, index: number) => fallbackPage(segment, index))
    .sort((a: RenderPlanPage, b: RenderPlanPage) => a.startMs - b.startMs);
};

const getSegment = (props: TimelineProps, page: RenderPlanPage) =>
  [...(props.scenes ?? []), ...(props.audio?.segments ?? [])].find(
    (segment: AudioSegment) => segment.sceneId === page.sourceSceneId,
  );

const makeBundle = (props: TimelineProps, page: RenderPlanPage, index: number): Bundle => {
  const segment = getSegment(props, page);
  const headline = clean(page.normalizedText.headline || segment?.screenText || '', props.title);
  const body = clean(page.normalizedText.subheadline || segment?.spokenText || '', props.title);
  const points = page.normalizedText.supportingPoints.length
    ? page.normalizedText.supportingPoints
    : [headline, body];

  return {page, segment, index, headline, body, points};
};

const cueFromUnknown = (value: unknown): AudioCue | null => {
  if (!isRecord(value)) return null;
  const file =
    readString(value.file) ||
    readString(value.webSrc) ||
    readString(value.path) ||
    readString(value.src);

  if (!file) return null;

  return {
    cueId: readString(value.cueId) || readString(value.id) || file,
    type: readString(value.type, 'semantic_sfx'),
    assetId: readString(value.assetId) || readString(value.id),
    file,
    webSrc: readString(value.webSrc) || undefined,
    atMs: readNumber(value.atMs, 0),
    volumeDb: readNumber(value.volumeDb, -14),
    reason: readString(value.reason, 'scene emphasis'),
  };
};

const getAudioCues = (props: TimelineProps): AudioCue[] => {
  const pageCues = getPages(props).flatMap((page: RenderPlanPage) => page.audioCues ?? []);
  const segmentCues = (props.audio?.segments ?? []).flatMap((segment: AudioSegment) => {
    const direct = Array.isArray(segment.audio?.highlightSfx) ? segment.audio.highlightSfx : [];
    const sfx = Array.isArray(segment.sfx) ? segment.sfx : [];
    return [...direct, ...sfx]
      .map(cueFromUnknown)
      .filter((cue): cue is AudioCue => Boolean(cue));
  });

  const seen = new Set<string>();
  return [...pageCues, ...segmentCues].filter((cue: AudioCue) => {
    const key = `${cue.file ?? cue.webSrc}|${cue.atMs}|${cue.volumeDb}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return Boolean(cue.file ?? cue.webSrc);
  });
};

const Truncated: React.FC<{text: string; max?: number; style?: React.CSSProperties}> = ({
  text,
  max = 130,
  style,
}) => {
  const value = clean(text);
  return <div style={style}>{value.length > max ? `${value.slice(0, max - 3).trim()}...` : value}</div>;
};

const CaptionRail: React.FC<{bundle: Bundle}> = ({bundle}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const localMs = (frame / fps) * 1000;
  const groups = bundle.page.captionGroups ?? [];
  const fallback = bundle.points.length ? bundle.points : [bundle.headline];

  const groupIndex = groups.findIndex(
    (group) =>
      localMs >= group.startMs - bundle.page.startMs &&
      localMs < group.startMs - bundle.page.startMs + group.durationMs,
  );

  const index = groupIndex >= 0 ? groupIndex : Math.min(fallback.length - 1, Math.floor(localMs / 1200));
  const text = fallback[Math.max(0, index)] ?? bundle.headline;
  const enter = pop(frame, [3, 18]);

  return (
    <div
      style={{
        position: 'absolute',
        left: 54,
        right: 54,
        bottom: 54,
        display: 'flex',
        justifyContent: 'center',
        opacity: ease(frame, [0, 12]),
        transform: `translateY(${(1 - enter) * 24}px)`,
      }}
    >
      <div
        style={{
          maxWidth: 900,
          minHeight: 82,
          padding: '18px 26px',
          background: 'rgba(5,6,10,0.82)',
          borderLeft: `7px solid ${c.cyan}`,
          boxShadow: '0 24px 70px rgba(0,0,0,0.45)',
          color: c.ink,
          fontFamily,
          fontSize: 34,
          fontWeight: 900,
          lineHeight: 1.08,
          textAlign: 'center',
          textTransform: 'uppercase',
          letterSpacing: 0,
          whiteSpace: 'pre-line',
        }}
      >
        {text}
      </div>
    </div>
  );
};

const Shell: React.FC<{
  children: React.ReactNode;
  tone: 'signal' | 'paper' | 'dark' | 'alert';
}> = ({children, tone}) => {
  const frame = useCurrentFrame();
  const drift = slow(frame, [0, 220]);

  const background =
    tone === 'paper'
      ? `linear-gradient(180deg, ${c.paper} 0%, #d4dae4 100%)`
      : tone === 'alert'
        ? `radial-gradient(circle at 15% 15%, rgba(255,63,88,0.45), transparent 30%),
           radial-gradient(circle at 90% 70%, rgba(73,183,255,0.24), transparent 36%),
           linear-gradient(145deg, #12050a 0%, #05060a 56%, #0b1020 100%)`
        : tone === 'signal'
          ? `radial-gradient(circle at ${30 + drift * 45}% 20%, rgba(94,245,255,0.28), transparent 26%),
             linear-gradient(160deg, #02040a 0%, #09121d 50%, #04050a 100%)`
          : `linear-gradient(145deg, #05060a 0%, #0b1020 48%, #06080d 100%)`;

  return (
    <AbsoluteFill style={{background, overflow: 'hidden', fontFamily}}>
      {Array.from({length: 18}).map((_, i: number) => (
        <div
          key={i}
          style={{
            position: 'absolute',
            left: `${(i * 37) % 100}%`,
            top: `${(i * 19) % 100}%`,
            width: 1,
            height: 210,
            background: tone === 'paper' ? 'rgba(20,24,32,0.12)' : 'rgba(248,250,252,0.09)',
            transform: `rotate(${(i % 2 ? -1 : 1) * 18}deg) translateY(${Math.sin((frame + i * 9) / 22) * 18}px)`,
          }}
        />
      ))}
      {children}
    </AbsoluteFill>
  );
};

const KineticHook: React.FC<{bundle: Bundle}> = ({bundle}) => {
  const frame = useCurrentFrame();
  const {width, height} = useVideoConfig();
  const scan = slow(frame, [18, 120]);
  const shock = pop(frame, [0, 18]);

  return (
    <Shell tone="signal">
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'repeating-linear-gradient(0deg, rgba(255,255,255,0.08) 0px, rgba(255,255,255,0.08) 1px, transparent 1px, transparent 9px)',
          opacity: 0.18 + Math.sin(frame / 3) * 0.06,
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: -width * 0.2 + scan * width * 0.8,
          top: 0,
          width: 210,
          height,
          background: 'linear-gradient(90deg, transparent, rgba(94,245,255,0.48), transparent)',
          transform: 'skewX(-18deg)',
          opacity: 0.7,
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: 54,
          top: 86,
          color: c.cyan,
          fontSize: 28,
          fontWeight: 900,
          letterSpacing: 0,
        }}
      >
        SIGNAL / QUESTION LOCK
      </div>
      <div
        style={{
          position: 'absolute',
          left: 52,
          right: 52,
          top: 188,
          transform: `scale(${0.78 + shock * 0.22}) rotate(${(1 - shock) * -3}deg)`,
          transformOrigin: 'left center',
        }}
      >
        {linesOf(bundle.headline).map((line: string, i: number) => {
          const t = pop(frame, [4 + i * 5, 22 + i * 5]);
          return (
            <div
              key={line}
              style={{
                opacity: t,
                color: c.ink,
                transform: `translateY(${(1 - t) * 46}px) scale(${0.88 + t * 0.12})`,
                fontSize: 118,
                fontWeight: 900,
                lineHeight: 0.88,
                letterSpacing: 0,
                textTransform: 'uppercase',
                textShadow: '0 0 50px rgba(94,245,255,0.26)',
              }}
            >
              {line}
            </div>
          );
        })}
      </div>
      <div style={{position: 'absolute', left: 64, right: 64, top: 500, display: 'grid', gap: 14}}>
        {bundle.points.slice(0, 3).map((point: string, i: number) => {
          const t = ease(frame, [36 + i * 10, 58 + i * 10]);
          return (
            <div
              key={point}
              style={{
                opacity: t,
                transform: `translateX(${(1 - t) * -80}px)`,
                border: `1px solid ${i === 1 ? c.red : c.line}`,
                padding: '16px 20px',
                color: i === 1 ? c.red : c.dim,
                fontSize: 31,
                fontWeight: 800,
                textTransform: 'uppercase',
                whiteSpace: 'pre-line',
                background: 'rgba(0,0,0,0.28)',
              }}
            >
              {point}
            </div>
          );
        })}
      </div>
      <CaptionRail bundle={bundle} />
    </Shell>
  );
};

const DocketTimeline: React.FC<{bundle: Bundle}> = ({bundle}) => {
  const frame = useCurrentFrame();
  const reveal = ease(frame, [8, 38]);

  return (
    <Shell tone="paper">
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'linear-gradient(90deg, rgba(10,15,24,0.06) 1px, transparent 1px), linear-gradient(0deg, rgba(10,15,24,0.06) 1px, transparent 1px)',
          backgroundSize: '54px 54px',
        }}
      />
      <div style={{position: 'absolute', left: 58, top: 72, color: c.darkPaper, fontSize: 30, fontWeight: 900}}>
        COURT WEEK / 02
      </div>
      <div
        style={{
          position: 'absolute',
          left: 70,
          top: 180,
          bottom: 240,
          width: 5,
          background: c.darkPaper,
          transformOrigin: 'top',
          transform: `scaleY(${reveal})`,
        }}
      />
      <div style={{position: 'absolute', left: 106, right: 52, top: 156}}>
        {bundle.points.slice(0, 3).map((point: string, i: number) => {
          const t = ease(frame, [20 + i * 20, 46 + i * 20]);
          return (
            <div
              key={point}
              style={{
                marginBottom: 38,
                minHeight: 146,
                opacity: t,
                transform: `translateX(${(1 - t) * 120}px)`,
                color: c.darkPaper,
                borderBottom: '3px solid rgba(21,25,35,0.18)',
                display: 'grid',
                gridTemplateColumns: '92px 1fr',
                alignItems: 'center',
              }}
            >
              <div
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: 999,
                  background: i === 0 ? c.red : c.darkPaper,
                  color: '#fff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 24,
                  fontWeight: 900,
                }}
              >
                {i + 1}
              </div>
              <div
                style={{
                  fontSize: i === 0 ? 68 : 48,
                  fontWeight: 900,
                  lineHeight: 0.95,
                  whiteSpace: 'pre-line',
                  textTransform: 'uppercase',
                }}
              >
                {point}
              </div>
            </div>
          );
        })}
      </div>
      <Truncated
        text={bundle.body}
        max={126}
        style={{
          position: 'absolute',
          left: 58,
          right: 58,
          bottom: 168,
          color: c.darkPaper,
          fontSize: 28,
          fontWeight: 700,
          lineHeight: 1.2,
          opacity: ease(frame, [86, 116]),
        }}
      />
      <CaptionRail bundle={bundle} />
    </Shell>
  );
};

const GlobalRadar: React.FC<{bundle: Bundle}> = ({bundle}) => {
  const frame = useCurrentFrame();
  const pulse = 0.5 + Math.sin(frame / 9) * 0.5;

  return (
    <Shell tone="dark">
      <div
        style={{
          position: 'absolute',
          left: 130,
          top: 180,
          width: 820,
          height: 820,
          borderRadius: 999,
          border: `2px solid rgba(94,245,255,${0.2 + pulse * 0.2})`,
          boxShadow: `0 0 ${70 + pulse * 40}px rgba(94,245,255,0.16) inset`,
          transform: `scale(${0.82 + ease(frame, [0, 70]) * 0.18})`,
        }}
      />
      {Array.from({length: 5}).map((_, i: number) => {
        const t = ease(frame, [16 + i * 8, 46 + i * 8]);
        return (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: 540 + Math.cos(i * 1.35 + frame / 80) * (120 + i * 60),
              top: 590 + Math.sin(i * 1.35 + frame / 80) * (120 + i * 54),
              width: 18 + i * 5,
              height: 18 + i * 5,
              borderRadius: 999,
              background: i % 2 ? c.amber : c.cyan,
              opacity: t,
              boxShadow: `0 0 34px ${i % 2 ? 'rgba(255,207,90,0.5)' : 'rgba(94,245,255,0.5)'}`,
            }}
          />
        );
      })}
      <div
        style={{
          position: 'absolute',
          left: 70,
          right: 70,
          top: 118,
          color: c.cyan,
          fontSize: 28,
          fontWeight: 900,
          textTransform: 'uppercase',
        }}
      >
        Global attention field
      </div>
      <div
        style={{
          position: 'absolute',
          left: 86,
          right: 86,
          top: 358,
          color: c.ink,
          fontSize: 94,
          lineHeight: 0.9,
          fontWeight: 900,
          textAlign: 'center',
          whiteSpace: 'pre-line',
          textTransform: 'uppercase',
          opacity: pop(frame, [10, 42]),
        }}
      >
        {bundle.headline}
      </div>
      <div style={{position: 'absolute', left: 92, right: 92, top: 680, display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12}}>
        {bundle.points.slice(0, 3).map((point: string, i: number) => {
          const t = ease(frame, [58 + i * 12, 84 + i * 12]);
          return (
            <div
              key={point}
              style={{
                opacity: t,
                minHeight: 126,
                padding: 16,
                color: i === 0 ? c.cyan : c.dim,
                border: `1px solid ${c.line}`,
                background: 'rgba(248,250,252,0.06)',
                fontSize: 25,
                fontWeight: 900,
                lineHeight: 1,
                textAlign: 'center',
                textTransform: 'uppercase',
                whiteSpace: 'pre-line',
              }}
            >
              {point}
            </div>
          );
        })}
      </div>
      <CaptionRail bundle={bundle} />
    </Shell>
  );
};

const EvidenceDeposition: React.FC<{bundle: Bundle}> = ({bundle}) => {
  const frame = useCurrentFrame();

  return (
    <Shell tone="paper">
      <div
        style={{
          position: 'absolute',
          left: 62,
          right: 62,
          top: 80,
          color: c.darkPaper,
          fontSize: 27,
          fontWeight: 900,
          textTransform: 'uppercase',
        }}
      >
        deposition board / promise under review
      </div>
      <div
        style={{
          position: 'absolute',
          left: 54,
          top: 156,
          width: 420,
          height: 590,
          background: '#f8fafc',
          boxShadow: '0 30px 90px rgba(21,25,35,0.24)',
          transform: `rotate(${-4 + slow(frame, [0, 80]) * 2}deg)`,
          padding: 34,
        }}
      >
        <div style={{color: c.red, fontSize: 24, fontWeight: 900}}>EXHIBIT A</div>
        <div
          style={{
            marginTop: 62,
            color: c.darkPaper,
            fontSize: 58,
            fontWeight: 900,
            lineHeight: 0.92,
            textTransform: 'uppercase',
            whiteSpace: 'pre-line',
          }}
        >
          {bundle.headline}
        </div>
      </div>
      <div style={{position: 'absolute', left: 520, right: 56, top: 178}}>
        {bundle.points.slice(0, 3).map((point: string, i: number) => {
          const t = ease(frame, [36 + i * 18, 62 + i * 18]);
          return (
            <div
              key={point}
              style={{
                opacity: t,
                transform: `translateX(${(1 - t) * 90}px)`,
                marginBottom: 28,
                padding: '22px 24px',
                background: i === 0 ? c.darkPaper : 'rgba(21,25,35,0.1)',
                color: i === 0 ? c.ink : c.darkPaper,
                borderLeft: `7px solid ${i === 2 ? c.red : c.blue}`,
                fontSize: 35,
                fontWeight: 900,
                lineHeight: 1,
                textTransform: 'uppercase',
                whiteSpace: 'pre-line',
              }}
            >
              {point}
            </div>
          );
        })}
      </div>
      <Truncated
        text={bundle.body}
        max={145}
        style={{
          position: 'absolute',
          left: 76,
          right: 76,
          bottom: 170,
          color: c.darkPaper,
          fontSize: 28,
          fontWeight: 700,
          lineHeight: 1.18,
          opacity: ease(frame, [106, 138]),
        }}
      />
      <CaptionRail bundle={bundle} />
    </Shell>
  );
};

const RedactedBrief: React.FC<{bundle: Bundle}> = ({bundle}) => {
  const frame = useCurrentFrame();

  return (
    <Shell tone="paper">
      <div
        style={{
          position: 'absolute',
          left: 46,
          right: 46,
          top: 70,
          bottom: 150,
          background: '#f4f1e8',
          boxShadow: '0 32px 120px rgba(0,0,0,0.28)',
          padding: 42,
          color: '#171717',
        }}
      >
        <div style={{fontSize: 24, fontWeight: 900, color: c.red, textTransform: 'uppercase'}}>
          legal update / details pending
        </div>
        <div
          style={{
            marginTop: 38,
            fontSize: 86,
            lineHeight: 0.88,
            fontWeight: 900,
            textTransform: 'uppercase',
            whiteSpace: 'pre-line',
          }}
        >
          {bundle.headline}
        </div>
        <div style={{marginTop: 44}}>
          {bundle.points.slice(0, 3).map((point: string, i: number) => {
            const t = ease(frame, [50 + i * 14, 74 + i * 14]);
            return (
              <div
                key={point}
                style={{
                  position: 'relative',
                  marginBottom: 22,
                  minHeight: 78,
                  opacity: t,
                  fontSize: 34,
                  fontWeight: 900,
                  whiteSpace: 'pre-line',
                  transform: `translateY(${(1 - t) * 26}px)`,
                }}
              >
                <span>{point}</span>
                <div
                  style={{
                    position: 'absolute',
                    left: 0,
                    right: i === 0 ? 180 : 60,
                    top: 34,
                    height: 24,
                    background: '#161616',
                    transformOrigin: 'left',
                    transform: `scaleX(${i === 0 ? 0.28 + ease(frame, [86, 116]) * 0.4 : 0.92})`,
                    opacity: i === 0 ? 0.92 : 0.18,
                  }}
                />
              </div>
            );
          })}
        </div>
        <Truncated
          text={bundle.body}
          max={130}
          style={{
            position: 'absolute',
            left: 42,
            right: 42,
            bottom: 70,
            color: '#323232',
            fontSize: 27,
            fontWeight: 700,
            lineHeight: 1.18,
          }}
        />
      </div>
      <CaptionRail bundle={bundle} />
    </Shell>
  );
};

const ScannerTimeline: React.FC<{bundle: Bundle}> = ({bundle}) => {
  const frame = useCurrentFrame();
  const scanY = interpolate(frame % 110, [0, 110], [120, 820]);

  return (
    <Shell tone="signal">
      <div
        style={{
          position: 'absolute',
          left: 64,
          top: 86,
          right: 64,
          color: c.dim,
          fontSize: 26,
          fontWeight: 900,
          textTransform: 'uppercase',
        }}
      >
        recap scanner / week-two trace
      </div>
      <div
        style={{
          position: 'absolute',
          left: 72,
          right: 72,
          top: 184,
          height: 610,
          border: `1px solid ${c.line}`,
          background: 'linear-gradient(180deg, rgba(73,183,255,0.08), rgba(77,255,157,0.05))',
        }}
      >
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: scanY - 184,
            height: 3,
            background: c.green,
            boxShadow: '0 0 34px rgba(77,255,157,0.7)',
          }}
        />
        <div
          style={{
            position: 'absolute',
            left: 32,
            top: 46,
            color: c.ink,
            fontSize: 82,
            fontWeight: 900,
            lineHeight: 0.9,
            textTransform: 'uppercase',
            whiteSpace: 'pre-line',
          }}
        >
          {bundle.headline}
        </div>
        {bundle.points.slice(0, 3).map((point: string, i: number) => {
          const t = ease(frame, [54 + i * 22, 80 + i * 22]);
          return (
            <div
              key={point}
              style={{
                position: 'absolute',
                left: 38,
                right: 38,
                top: 280 + i * 92,
                opacity: t,
                color: i === 0 ? c.green : c.dim,
                fontSize: 31,
                fontWeight: 900,
                textTransform: 'uppercase',
                whiteSpace: 'pre-line',
                transform: `translateX(${(1 - t) * 82}px)`,
              }}
            >
              {String(i + 1).padStart(2, '0')} / {point}
            </div>
          );
        })}
      </div>
      <Truncated
        text={bundle.body}
        max={118}
        style={{
          position: 'absolute',
          left: 80,
          right: 80,
          top: 844,
          color: c.dim,
          fontSize: 28,
          lineHeight: 1.2,
          fontWeight: 700,
          opacity: ease(frame, [110, 140]),
        }}
      />
      <CaptionRail bundle={bundle} />
    </Shell>
  );
};

const QuestionMatrix: React.FC<{bundle: Bundle}> = ({bundle}) => {
  const frame = useCurrentFrame();
  const cells = [
    bundle.points[0] ?? bundle.headline,
    bundle.points[1] ?? 'OpenAI\nphản bác gì?',
    bundle.points[2] ?? 'Điều gì\nthay đổi?',
    'Sứ mệnh\nhay thị trường?',
  ];

  return (
    <Shell tone="alert">
      <div
        style={{
          position: 'absolute',
          left: 54,
          right: 54,
          top: 74,
          display: 'flex',
          justifyContent: 'space-between',
          color: c.amber,
          fontSize: 25,
          fontWeight: 900,
          textTransform: 'uppercase',
        }}
      >
        <span>impact matrix</span>
        <span>open question</span>
      </div>
      <div
        style={{
          position: 'absolute',
          left: 56,
          right: 56,
          top: 150,
          color: c.ink,
          fontSize: 76,
          lineHeight: 0.92,
          fontWeight: 900,
          textTransform: 'uppercase',
          whiteSpace: 'pre-line',
          opacity: ease(frame, [0, 26]),
          transform: `translateY(${(1 - ease(frame, [0, 26])) * 40}px)`,
        }}
      >
        {bundle.headline}
      </div>
      <div
        style={{
          position: 'absolute',
          left: 54,
          right: 54,
          top: 392,
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 18,
        }}
      >
        {cells.map((cell: string, i: number) => {
          const t = pop(frame, [38 + i * 12, 62 + i * 12]);
          return (
            <div
              key={`${cell}-${i}`}
              style={{
                height: 190,
                border: `2px solid ${i === 0 ? c.red : c.line}`,
                background:
                  i === 0
                    ? 'rgba(255,63,88,0.16)'
                    : i === 3
                      ? 'rgba(255,207,90,0.13)'
                      : 'rgba(248,250,252,0.07)',
                color: i === 0 ? c.red : c.ink,
                padding: 22,
                fontSize: 34,
                fontWeight: 900,
                lineHeight: 1,
                textTransform: 'uppercase',
                whiteSpace: 'pre-line',
                opacity: t,
                transform: `scale(${0.84 + t * 0.16})`,
              }}
            >
              <div style={{fontSize: 21, color: c.dim, marginBottom: 20}}>
                NODE {String(i + 1).padStart(2, '0')}
              </div>
              {cell}
            </div>
          );
        })}
      </div>
      <Truncated
        text={bundle.body}
        max={128}
        style={{
          position: 'absolute',
          left: 70,
          right: 70,
          top: 850,
          color: c.dim,
          fontSize: 27,
          lineHeight: 1.18,
          fontWeight: 700,
          opacity: ease(frame, [98, 130]),
        }}
      />
      <CaptionRail bundle={bundle} />
    </Shell>
  );
};

const FollowThread: React.FC<{bundle: Bundle}> = ({bundle}) => {
  const frame = useCurrentFrame();

  return (
    <Shell tone="dark">
      <div
        style={{
          position: 'absolute',
          left: 62,
          right: 62,
          top: 84,
          color: c.green,
          fontSize: 28,
          fontWeight: 900,
          textTransform: 'uppercase',
        }}
      >
        continuing thread / not over at week two
      </div>
      <div
        style={{
          position: 'absolute',
          left: 62,
          top: 178,
          width: 320,
          height: 320,
          borderRadius: 999,
          border: `3px solid ${c.green}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: c.ink,
          fontSize: 54,
          fontWeight: 900,
          lineHeight: 0.92,
          textAlign: 'center',
          textTransform: 'uppercase',
          whiteSpace: 'pre-line',
          transform: `scale(${0.82 + pop(frame, [4, 32]) * 0.18})`,
        }}
      >
        {bundle.headline}
      </div>
      <div style={{position: 'absolute', left: 430, right: 58, top: 188}}>
        {bundle.points.slice(0, 3).map((point: string, i: number) => {
          const t = ease(frame, [34 + i * 18, 58 + i * 18]);
          return (
            <div
              key={point}
              style={{
                marginBottom: 26,
                padding: '22px 24px',
                color: c.ink,
                background: 'rgba(248,250,252,0.08)',
                borderLeft: `6px solid ${i === 0 ? c.green : c.blue}`,
                fontSize: 34,
                fontWeight: 900,
                lineHeight: 1.02,
                whiteSpace: 'pre-line',
                opacity: t,
                transform: `translateX(${(1 - t) * 80}px)`,
              }}
            >
              {point}
            </div>
          );
        })}
      </div>
      <Truncated
        text={bundle.body}
        max={122}
        style={{
          position: 'absolute',
          left: 74,
          right: 74,
          bottom: 180,
          color: c.dim,
          fontSize: 32,
          fontWeight: 800,
          lineHeight: 1.16,
          opacity: ease(frame, [90, 126]),
        }}
      />
      <CaptionRail bundle={bundle} />
    </Shell>
  );
};

const VerdictPressure: React.FC<{bundle: Bundle}> = ({bundle}) => {
  const frame = useCurrentFrame();
  const push = ease(frame, [20, 90]);

  return (
    <Shell tone="alert">
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: `linear-gradient(${90 + push * 22}deg, rgba(255,63,88,0.24) 0%, transparent 46%, rgba(73,183,255,0.18) 100%)`,
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: 50,
          right: 50,
          top: 92,
          color: c.ink,
          fontSize: 106,
          fontWeight: 900,
          lineHeight: 0.86,
          textTransform: 'uppercase',
          whiteSpace: 'pre-line',
          transform: `translateX(${(1 - ease(frame, [0, 28])) * -90}px)`,
          opacity: ease(frame, [0, 28]),
        }}
      >
        {bundle.headline}
      </div>
      <div
        style={{
          position: 'absolute',
          left: 54,
          right: 54,
          top: 388,
          height: 8,
          background: c.red,
          transformOrigin: 'left',
          transform: `scaleX(${push})`,
          boxShadow: '0 0 38px rgba(255,63,88,0.5)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: 54,
          right: 54,
          top: 450,
          display: 'grid',
          gridTemplateRows: 'repeat(3, 1fr)',
          gap: 16,
        }}
      >
        {bundle.points.slice(0, 3).map((point: string, i: number) => {
          const t = pop(frame, [52 + i * 16, 76 + i * 16]);
          return (
            <div
              key={point}
              style={{
                minHeight: 116,
                opacity: t,
                transform: `translateX(${(1 - t) * (i % 2 ? 90 : -90)}px)`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: i % 2 ? 'flex-end' : 'flex-start',
                padding: '0 28px',
                border: `1px solid ${c.line}`,
                background: i === 0 ? 'rgba(255,63,88,0.16)' : 'rgba(0,0,0,0.22)',
                color: i === 0 ? c.red : c.ink,
                fontSize: 38,
                fontWeight: 900,
                textTransform: 'uppercase',
                whiteSpace: 'pre-line',
                textAlign: i % 2 ? 'right' : 'left',
              }}
            >
              {point}
            </div>
          );
        })}
      </div>
      <CaptionRail bundle={bundle} />
    </Shell>
  );
};

const ClosingSignal: React.FC<{bundle: Bundle}> = ({bundle}) => {
  const frame = useCurrentFrame();
  const glow = 0.5 + Math.sin(frame / 16) * 0.5;

  return (
    <Shell tone="signal">
      <div
        style={{
          position: 'absolute',
          left: 72,
          right: 72,
          top: 124,
          height: 520,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          border: `1px solid rgba(255,207,90,${0.3 + glow * 0.3})`,
          boxShadow: `0 0 ${90 + glow * 50}px rgba(255,207,90,0.13) inset`,
          background: 'rgba(255,207,90,0.06)',
          opacity: ease(frame, [0, 30]),
        }}
      >
        <div
          style={{
            color: c.ink,
            fontSize: 104,
            fontWeight: 900,
            lineHeight: 0.88,
            textTransform: 'uppercase',
            textAlign: 'center',
            whiteSpace: 'pre-line',
            transform: `scale(${0.86 + pop(frame, [10, 44]) * 0.14})`,
          }}
        >
          {bundle.headline}
        </div>
      </div>
      <div
        style={{
          position: 'absolute',
          left: 88,
          right: 88,
          top: 700,
          display: 'grid',
          gridTemplateColumns: '1fr',
          gap: 14,
        }}
      >
        {bundle.points.slice(0, 3).map((point: string, i: number) => {
          const t = ease(frame, [54 + i * 12, 78 + i * 12]);
          return (
            <div
              key={point}
              style={{
                opacity: t,
                color: i === 1 ? c.amber : c.dim,
                fontSize: 34,
                fontWeight: 900,
                textAlign: 'center',
                textTransform: 'uppercase',
                whiteSpace: 'pre-line',
                transform: `translateY(${(1 - t) * 32}px)`,
              }}
            >
              {point}
            </div>
          );
        })}
      </div>
      <CaptionRail bundle={bundle} />
    </Shell>
  );
};

const DirectedScene: React.FC<{bundle: Bundle}> = ({bundle}) => {
  const id = bundle.page.sourceSceneId;
  const pageType = bundle.page.pageType;

  if (id.endsWith('001') || pageType === 'hook_blast') return <KineticHook bundle={bundle} />;
  if (id.endsWith('002')) return <DocketTimeline bundle={bundle} />;
  if (id.endsWith('003')) return <GlobalRadar bundle={bundle} />;
  if (id.endsWith('004')) return <EvidenceDeposition bundle={bundle} />;
  if (id.endsWith('005')) return <RedactedBrief bundle={bundle} />;
  if (id.endsWith('006')) return <ScannerTimeline bundle={bundle} />;
  if (id.endsWith('007') || pageType === 'impact_matrix') return <QuestionMatrix bundle={bundle} />;
  if (id.endsWith('008')) return <FollowThread bundle={bundle} />;
  if (id.endsWith('009')) return <VerdictPressure bundle={bundle} />;
  return <ClosingSignal bundle={bundle} />;
};

const TransitionWash: React.FC<{bundle: Bundle}> = ({bundle}) => {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const duration = msToFrames(bundle.page.transition?.durationMs ?? 420, fps);
  const start = Math.max(
    0,
    msToFrames(bundle.page.transition?.startOffsetMs ?? bundle.page.durationMs - 420, fps),
  );
  const t = ease(frame, [start, start + duration]);
  const hint = bundle.page.transitionHint ?? bundle.page.transition?.hint ?? '';

  if (t <= 0) return null;

  const signal = hint.includes('signal') || hint.includes('punch');
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        opacity: 1 - t,
        background: signal
          ? `linear-gradient(90deg, transparent 0%, rgba(94,245,255,0.8) ${25 + t * 40}%, rgba(255,255,255,0.9) ${38 + t * 30}%, transparent 100%)`
          : 'rgba(255,255,255,0.35)',
        clipPath: signal
          ? `polygon(${t * 100}% 0, 100% 0, 100% 100%, ${Math.max(0, t * 100 - 28)}% 100%)`
          : `circle(${t * Math.max(width, height)}px at ${hint.includes('timeline') ? 10 : 50}% 50%)`,
        mixBlendMode: 'screen',
      }}
    />
  );
};

const AudioLayer: React.FC<{props: TimelineProps}> = ({props}) => {
  const {fps} = useVideoConfig();
  const totalFrames = msToFrames(props.totalDurationMs, fps);
  const bgmUnknown: unknown = props.audio?.backgroundMusic;
  const bgm = isRecord(bgmUnknown) ? bgmUnknown : {};
  const bgmSrc = srcFor(readString(bgm.webSrc) || readString(bgm.file));
  const voiceDb = readNumber(
    bgm.volumeWhenVoiceDb,
    readNumber(bgm.duck_under_voice_db, readNumber(bgm.recommended_volume_db, -24)),
  );

  return (
    <>
      {bgmSrc ? (
        <Audio
          src={bgmSrc}
          loop
          volume={(frame: number) => {
            const fadeIn = ease(frame, [0, msToFrames(readNumber(bgm.fadeInMs, 900), fps)]);
            const fadeOut = interpolate(
              frame,
              [Math.max(0, totalFrames - msToFrames(readNumber(bgm.fadeOutMs, 1200), fps)), totalFrames],
              [1, 0],
              {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
            );
            return dbToLinear(voiceDb) * fadeIn * fadeOut;
          }}
        />
      ) : null}

      {(props.audio?.segments ?? []).map((segment: AudioSegment, i: number) => {
        const src = srcFor(segment.voice?.file ?? segment.ttsPath ?? segment.webSrc);
        if (!src) return null;

        return (
          <Sequence key={`${segment.sceneId ?? i}-voice`} from={msToFrames(segment.startMs, fps)} layout="none">
            <Audio src={src} volume={1} />
          </Sequence>
        );
      })}

      {getAudioCues(props).map((cue: AudioCue, i: number) => {
        const src = srcFor(cue.webSrc ?? cue.file);
        if (!src) return null;

        return (
          <Sequence key={`${cue.cueId}-${i}`} from={msToFrames(cue.atMs, fps)} layout="none">
            <Audio src={src} volume={dbToLinear(cue.volumeDb)} />
          </Sequence>
        );
      })}
    </>
  );
};

export const DailyAiNewsDynamicV13: React.FC<TimelineProps> = (props) => {
  const {fps} = useVideoConfig();
  const pages = getPages(props);
  const bundles = pages.map((page: RenderPlanPage, index: number) =>
    makeBundle(props, page, index),
  );

  return (
    <AbsoluteFill style={{backgroundColor: c.bg, fontFamily}}>
      <AudioLayer props={props} />
      {bundles.map((bundle: Bundle) => (
        <Sequence
          key={bundle.page.pageId}
          from={msToFrames(bundle.page.startMs, fps)}
          durationInFrames={msToFrames(bundle.page.durationMs, fps)}
          premountFor={fps}
        >
          <DirectedScene bundle={bundle} />
          <TransitionWash bundle={bundle} />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};