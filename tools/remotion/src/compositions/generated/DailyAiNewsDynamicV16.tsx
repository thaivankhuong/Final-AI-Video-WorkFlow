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

const {fontFamily} = loadFont('normal', {
  weights: ['400', '700', '900'],
  subsets: ['latin', 'vietnamese'],
});

const msToFrames = (ms: number, fps: number): number =>
  Math.max(1, Math.round((Math.max(0, ms) / 1000) * fps));
const dbToLinear = (db: number): number => Math.pow(10, db / 20);

const toSrc = (v?: string | null): string | null => {
  if (!v) return null;
  if (/^https?:\/\//i.test(v)) return v;
  return staticFile(v.replace(/\\/g, '/').replace(/^\/+/, ''));
};

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null;
const toStringSafe = (v: unknown, fallback = ''): string =>
  typeof v === 'string' && v.trim() ? v : fallback;
const toNumberSafe = (v: unknown, fallback = 0): number =>
  typeof v === 'number' && Number.isFinite(v) ? v : fallback;

const clampInter = (
  frame: number,
  input: [number, number],
  output: [number, number] = [0, 1],
  easing = Easing.bezier(0.16, 1, 0.3, 1),
): number =>
  interpolate(frame, input, output, {
    easing,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

const getSceneDurationMs = (s: AudioSegment): number =>
  s.voice?.durationMs ??
  s.durationMs ??
  Math.max(1000, (s.endMs ?? s.startMs + 6000) - s.startMs - (s.pauseAfterMs ?? 0));

const fallbackPage = (segment: AudioSegment, idx: number): RenderPlanPage => {
  const visual = segment.visual ?? segment.pageVisuals?.[0]?.visual ?? {};
  const durationMs = getSceneDurationMs(segment);
  const pageType =
    segment.pageVisuals?.[0]?.pageType ??
    (segment.sceneType === 'hook'
      ? 'hook_blast'
      : segment.sceneType === 'important'
        ? 'comparison_split'
        : segment.sceneType === 'summary'
          ? 'takeaway_punch'
          : 'explainer_stack');

  return {
    pageId: segment.sceneId ?? `page_${idx + 1}`,
    sourceSceneId: segment.sceneId ?? `scene_${idx + 1}`,
    pageType,
    durationMs,
    startMs: segment.startMs,
    endMs: segment.startMs + durationMs,
    motionEnergy: visual.motionEnergy ?? 'medium',
    transitionHint: visual.transitionHint,
    beats: {
      activation: {startOffsetMs: 0, endOffsetMs: Math.round(durationMs * 0.08)},
      primaryReveal: {
        startOffsetMs: Math.round(durationMs * 0.08),
        endOffsetMs: Math.round(durationMs * 0.2),
      },
      supportBeat: {
        startOffsetMs: Math.round(durationMs * 0.2),
        endOffsetMs: Math.round(durationMs * 0.35),
      },
      meaningBeat: {
        startOffsetMs: Math.round(durationMs * 0.35),
        endOffsetMs: Math.round(durationMs * 0.9),
      },
      exitPrep: {startOffsetMs: Math.round(durationMs * 0.9), endOffsetMs: durationMs},
    },
    normalizedText: {
      headline: visual.headlineText ?? segment.screenText ?? '',
      subheadline: visual.bodyText ?? segment.spokenText ?? '',
      supportingPoints: Array.isArray(visual.supportingPoints)
        ? visual.supportingPoints.filter((x: unknown): x is string => typeof x === 'string')
        : [],
      keyStat: visual.keyStat ?? '',
      quoteText: visual.quoteText ?? '',
      visualEmphasis: Array.isArray(visual.visualRole)
        ? visual.visualRole.filter((x: unknown): x is string => typeof x === 'string')
        : [],
      captionMode: segment.captionMode ?? 'phrase_v1',
    },
    captionGroups: [],
    audioCues: [],
    mediaStrategy: pageType,
    mediaAsset: {mode: pageType, resolved: 'fallback'},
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
    .map((s: AudioSegment, i: number) => fallbackPage(s, i))
    .sort((a: RenderPlanPage, b: RenderPlanPage) => a.startMs - b.startMs);
};

const getSegment = (props: TimelineProps, page: RenderPlanPage): AudioSegment | undefined =>
  [...(props.scenes ?? []), ...(props.audio?.segments ?? [])].find(
    (s: AudioSegment) => s.sceneId === page.sourceSceneId,
  );

const cueFromUnknown = (item: unknown): AudioCue | null => {
  if (!isRecord(item)) return null;
  const file =
    toStringSafe(item.file) ||
    toStringSafe(item.webSrc) ||
    toStringSafe(item.path) ||
    toStringSafe(item.src);
  if (!file) return null;

  return {
    cueId: toStringSafe(item.cueId) || toStringSafe(item.id) || file,
    type: toStringSafe(item.type, 'semantic_sfx'),
    assetId: toStringSafe(item.assetId) || toStringSafe(item.id),
    file,
    atMs: toNumberSafe(item.atMs, 0),
    volumeDb: toNumberSafe(item.volumeDb, -14),
    reason: toStringSafe(item.reason, 'scene emphasis'),
  };
};

const getAllCues = (props: TimelineProps): AudioCue[] => {
  const pageCues: AudioCue[] = getPages(props).flatMap(
    (p: RenderPlanPage) => p.audioCues ?? [],
  );
  const segCues: AudioCue[] = (props.audio?.segments ?? []).flatMap((s: AudioSegment) => {
    const direct = Array.isArray(s.audio?.highlightSfx) ? s.audio.highlightSfx : [];
    const sfx = Array.isArray(s.sfx) ? s.sfx : [];
    return [...direct, ...sfx]
      .map((x: unknown) => cueFromUnknown(x))
      .filter((c: AudioCue | null): c is AudioCue => Boolean(c));
  });

  const seen = new Set<string>();
  return [...pageCues, ...segCues].filter((c: AudioCue) => {
    const key = `${c.file}|${c.atMs}|${c.volumeDb}`;
    if (seen.has(key) || !c.file) return false;
    seen.add(key);
    return true;
  });
};

type SceneVisualProps = {
  page: RenderPlanPage;
  segment?: AudioSegment;
  index: number;
};

const CaptionStrip: React.FC<{page: RenderPlanPage}> = ({page}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const localMs = (frame / fps) * 1000;
  const absoluteMs = localMs + page.startMs;
  const group = (page.captionGroups ?? []).find(
    (x) => absoluteMs >= x.startMs && absoluteMs < x.startMs + x.durationMs,
  );
  const points = page.normalizedText.supportingPoints;
  const text = group && points.length
    ? points[group.phraseIndex % points.length]
    : points[0] ?? page.normalizedText.headline;
  const enter = clampInter(frame, [8, 24]);

  return (
    <div
      style={{
        position: 'absolute',
        left: 42,
        right: 42,
        bottom: 44,
        opacity: enter,
        transform: `translateY(${(1 - enter) * 22}px)`,
      }}
    >
      <div
        style={{
          display: 'inline-block',
          maxWidth: 920,
          background: 'rgba(0,0,0,0.52)',
          border: '1px solid rgba(255,255,255,0.24)',
          padding: '14px 18px',
          color: '#f8fafc',
          fontWeight: 700,
          fontSize: 28,
          lineHeight: 1.2,
        }}
      >
        {text}
      </div>
    </div>
  );
};

const HookBlast: React.FC<SceneVisualProps> = ({page}) => {
  const frame = useCurrentFrame();
  const {durationInFrames} = useVideoConfig();
  const pulse = clampInter(frame, [0, 34], [0.8, 1], Easing.bezier(0.34, 1.56, 0.64, 1));
  const reveal = clampInter(frame, [12, 70]);
  const exit = 1 - clampInter(frame, [durationInFrames - 22, durationInFrames]);

  return (
    <AbsoluteFill style={{background: '#0a0a0a', overflow: 'hidden'}}>
      <AbsoluteFill
        style={{
          background:
            'radial-gradient(circle at 12% 16%, rgba(255,82,82,0.45) 0%, transparent 30%), radial-gradient(circle at 85% 84%, rgba(59,130,246,0.35) 0%, transparent 32%), linear-gradient(120deg,#12070d,#05070d 45%,#13080d)',
          transform: `scale(${pulse})`,
        }}
      />
      <div
        style={{
          position: 'absolute',
          top: 38,
          left: 42,
          color: '#fda4af',
          fontSize: 22,
          letterSpacing: 1.6,
          fontWeight: 900,
        }}
      >
        SIGNAL BREAK
      </div>
      <div
        style={{
          position: 'absolute',
          inset: '120px 40px 240px 40px',
          background: 'rgba(255,255,255,0.07)',
          border: '1px solid rgba(255,255,255,0.22)',
          boxShadow: '0 40px 100px rgba(0,0,0,0.45)',
          padding: 40,
          opacity: exit,
        }}
      >
        <div
          style={{
            fontSize: 88,
            lineHeight: 0.94,
            fontWeight: 900,
            color: '#fff1f2',
            textTransform: 'uppercase',
            transform: `translateY(${(1 - reveal) * 28}px)`,
          }}
        >
          {page.normalizedText.headline}
        </div>
        <div
          style={{
            height: 8,
            width: `${22 + reveal * 60}%`,
            marginTop: 22,
            background: 'linear-gradient(90deg,#fb7185,#fbbf24,#22d3ee)',
          }}
        />
        <div
          style={{
            fontSize: 34,
            lineHeight: 1.2,
            color: '#fee2e2',
            marginTop: 28,
            maxWidth: 820,
          }}
        >
          {page.normalizedText.subheadline}
        </div>
      </div>
    </AbsoluteFill>
  );
};

const OwnershipBoard: React.FC<SceneVisualProps> = ({page}) => {
  const frame = useCurrentFrame();
  const c1 = clampInter(frame, [6, 36]);
  const c2 = clampInter(frame, [26, 62]);
  const c3 = clampInter(frame, [50, 88]);

  return (
    <AbsoluteFill style={{background: '#08121a'}}>
      <AbsoluteFill style={{background: 'linear-gradient(145deg,#09131d,#0f1c2b 58%,#0b1220)'}} />
      <div
        style={{
          position: 'absolute',
          left: 44,
          top: 44,
          color: '#a5f3fc',
          fontSize: 21,
          fontWeight: 900,
          letterSpacing: 1.2,
        }}
      >
        OWNERSHIP CONTROL ROOM
      </div>
      <div style={{position: 'absolute', left: 44, right: 44, top: 112, display: 'grid', gap: 18}}>
        <div
          style={{
            opacity: c1,
            transform: `translateX(${(1 - c1) * -40}px)`,
            background: 'rgba(34,211,238,0.10)',
            border: '1px solid rgba(34,211,238,0.34)',
            padding: 18,
          }}
        >
          <div style={{color: '#67e8f9', fontSize: 20, fontWeight: 900}}>MOVE 01</div>
          <div style={{color: '#ecfeff', fontSize: 44, fontWeight: 900, marginTop: 6}}>
            Byron Allen nắm cổ phần chi phối
          </div>
        </div>
        <div
          style={{
            opacity: c2,
            transform: `translateX(${(1 - c2) * 40}px)`,
            background: 'rgba(251,191,36,0.10)',
            border: '1px solid rgba(251,191,36,0.36)',
            padding: 18,
          }}
        >
          <div style={{color: '#fde68a', fontSize: 20, fontWeight: 900}}>MOVE 02</div>
          <div style={{color: '#fefce8', fontSize: 44, fontWeight: 900, marginTop: 6}}>
            Allen thành Chairman + CEO
          </div>
        </div>
        <div
          style={{
            opacity: c3,
            transform: `translateY(${(1 - c3) * 30}px)`,
            background: 'rgba(248,113,113,0.10)',
            border: '1px solid rgba(248,113,113,0.36)',
            padding: 18,
          }}
        >
          <div style={{color: '#fca5a5', fontSize: 20, fontWeight: 900}}>MOVE 03</div>
          <div style={{color: '#fff1f2', fontSize: 40, fontWeight: 800, marginTop: 6}}>
            {page.normalizedText.subheadline}
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};

const TriFocus: React.FC<SceneVisualProps> = ({page}) => {
  const frame = useCurrentFrame();
  const p = clampInter(frame, [8, 44]);
  const h = clampInter(frame, [24, 68]);
  const items: string[] = ['Applied AI Research', 'Product Innovation', 'New Media Formats'];

  return (
    <AbsoluteFill style={{background: '#090b11'}}>
      <AbsoluteFill
        style={{
          background:
            'radial-gradient(circle at 30% 20%, rgba(59,130,246,0.25), transparent 40%), radial-gradient(circle at 80% 80%, rgba(168,85,247,0.22), transparent 42%), linear-gradient(160deg,#090b11,#0f172a)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: 48,
          top: 54,
          right: 48,
          color: '#dbeafe',
          fontSize: 66,
          fontWeight: 900,
          lineHeight: 0.98,
        }}
      >
        {page.normalizedText.headline}
      </div>
      <div
        style={{
          position: 'absolute',
          left: 52,
          right: 52,
          top: 250,
          bottom: 200,
          display: 'grid',
          gap: 16,
        }}
      >
        {items.map((item: string, i: number) => {
          const r = clampInter(frame, [26 + i * 16, 62 + i * 16]);
          return (
            <div
              key={item}
              style={{
                opacity: r * h,
                transform: `translateY(${(1 - r) * 24}px) scale(${0.96 + r * 0.04})`,
                background: 'rgba(255,255,255,0.06)',
                border: '1px solid rgba(191,219,254,0.30)',
                color: '#eff6ff',
                fontSize: 44 - i * 3,
                fontWeight: 800,
                padding: '18px 20px',
              }}
            >
              {item}
            </div>
          );
        })}
      </div>
      <div
        style={{
          position: 'absolute',
          left: 52,
          right: 52,
          bottom: 142,
          color: '#cbd5e1',
          fontSize: 30,
          lineHeight: 1.22,
          opacity: p,
        }}
      >
        {page.normalizedText.subheadline}
      </div>
    </AbsoluteFill>
  );
};

const ContrastSplit: React.FC<SceneVisualProps> = ({page}) => {
  const frame = useCurrentFrame();
  const leftIn = clampInter(frame, [0, 30]);
  const rightIn = clampInter(frame, [20, 54]);
  const bar = clampInter(frame, [44, 86]);

  return (
    <AbsoluteFill style={{background: '#09090b'}}>
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          bottom: 0,
          width: '50%',
          background: 'linear-gradient(160deg,#1f2937,#111827)',
          transform: `translateX(${(1 - leftIn) * -130}px)`,
        }}
      />
      <div
        style={{
          position: 'absolute',
          right: 0,
          top: 0,
          bottom: 0,
          width: '50%',
          background: 'linear-gradient(200deg,#3f0f1c,#111827)',
          transform: `translateX(${(1 - rightIn) * 130}px)`,
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: '50%',
          top: 80,
          bottom: 120,
          width: 4,
          background: 'linear-gradient(#22d3ee,#f43f5e)',
          opacity: bar,
        }}
      />
      <div style={{position: 'absolute', left: 34, top: 180, width: 470}}>
        <div style={{color: '#a5b4fc', fontSize: 24, fontWeight: 900, letterSpacing: 1.4}}>OLD ROLE</div>
        <div
          style={{color: '#e5e7eb', fontSize: 74, fontWeight: 900, lineHeight: 0.9, marginTop: 8}}
        >
          CEO
        </div>
      </div>
      <div style={{position: 'absolute', right: 34, top: 180, width: 470, textAlign: 'right'}}>
        <div style={{color: '#fda4af', fontSize: 24, fontWeight: 900, letterSpacing: 1.4}}>NEW ROLE</div>
        <div
          style={{
            color: '#fff1f2',
            fontSize: 62,
            fontWeight: 900,
            lineHeight: 0.95,
            marginTop: 8,
          }}
        >
          PRESIDENT OF AI
        </div>
      </div>
      <div
        style={{
          position: 'absolute',
          left: 44,
          right: 44,
          bottom: 180,
          color: '#f8fafc',
          fontSize: 38,
          fontWeight: 700,
          lineHeight: 1.18,
        }}
      >
        {page.normalizedText.subheadline}
      </div>
    </AbsoluteFill>
  );
};

const TakeawayPulse: React.FC<SceneVisualProps> = ({page}) => {
  const frame = useCurrentFrame();
  const enter = clampInter(frame, [2, 30], [0, 1], Easing.bezier(0.34, 1.56, 0.64, 1));
  const ring = clampInter(frame % 60, [0, 60], [0, 1], Easing.linear);

  return (
    <AbsoluteFill style={{background: '#0a0f0a', overflow: 'hidden'}}>
      <AbsoluteFill
        style={{
          background:
            'radial-gradient(circle at center, rgba(74,222,128,0.28), transparent 42%), linear-gradient(180deg,#071108,#0d1f10)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          width: 620,
          height: 620,
          left: '50%',
          top: '42%',
          marginLeft: -310,
          marginTop: -310,
          borderRadius: 620,
          border: '2px solid rgba(74,222,128,0.35)',
          transform: `scale(${0.84 + ring * 0.32})`,
          opacity: 0.36 - ring * 0.22,
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: 42,
          right: 42,
          top: 210,
          textAlign: 'center',
          transform: `translateY(${(1 - enter) * 34}px)`,
        }}
      >
        <div style={{color: '#bbf7d0', fontSize: 24, fontWeight: 900, letterSpacing: 1.8}}>
          FINAL SIGNAL
        </div>
        <div
          style={{
            color: '#f0fdf4',
            fontSize: 72,
            lineHeight: 0.96,
            fontWeight: 900,
            marginTop: 14,
            textTransform: 'uppercase',
          }}
        >
          {page.normalizedText.headline}
        </div>
        <div
          style={{
            color: '#dcfce7',
            fontSize: 36,
            lineHeight: 1.18,
            fontWeight: 700,
            marginTop: 24,
          }}
        >
          {page.normalizedText.subheadline}
        </div>
      </div>
    </AbsoluteFill>
  );
};

const SceneRenderer: React.FC<SceneVisualProps> = ({page, segment, index}) => {
  const sceneType = segment?.sceneType ?? '';
  const t = `${page.pageType} ${sceneType}`.toLowerCase();

  if (t.includes('hook')) return <HookBlast page={page} segment={segment} index={index} />;
  if (t.includes('news')) return <OwnershipBoard page={page} segment={segment} index={index} />;
  if (t.includes('explain')) return <TriFocus page={page} segment={segment} index={index} />;
  if (t.includes('important') || t.includes('comparison')) {
    return <ContrastSplit page={page} segment={segment} index={index} />;
  }
  return <TakeawayPulse page={page} segment={segment} index={index} />;
};

export const DailyAiNewsDynamicV16: React.FC<TimelineProps> = (props) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const pages = getPages(props);

  const bgmFile = toSrc(props.audio?.backgroundMusic?.webSrc) ?? toSrc(props.audio?.backgroundMusic?.file);

  const voiceTracks = (props.audio?.segments ?? [])
    .map((segment: AudioSegment) => {
      const src = toSrc(segment.voice?.file ?? segment.ttsPath ?? segment.webSrc);
      if (!src) return null;
      return {
        src,
        from: msToFrames(segment.startMs, fps),
        durationInFrames: msToFrames(getSceneDurationMs(segment), fps),
      };
    })
    .filter(
      (v: {src: string; from: number; durationInFrames: number} | null): v is {
        src: string;
        from: number;
        durationInFrames: number;
      } => Boolean(v),
    );

  const cues = getAllCues(props);

  const defaultVoiceDuckDb = props.audio?.backgroundMusic?.volumeWhenVoiceDb ?? -24;
  const defaultNoVoiceDb = props.audio?.backgroundMusic?.volumeWhenNoVoiceDb ?? -19;
  const fadeInFrames = msToFrames(props.audio?.backgroundMusic?.fadeInMs ?? 900, fps);
  const fadeOutFrames = msToFrames(props.audio?.backgroundMusic?.fadeOutMs ?? 1400, fps);
  const durationFrames = msToFrames(props.totalDurationMs, fps);

  const isVoiceActive = voiceTracks.some(
    (t: {src: string; from: number; durationInFrames: number}) =>
      frame >= t.from && frame < t.from + t.durationInFrames,
  );

  return (
    <AbsoluteFill style={{fontFamily, backgroundColor: '#000'}}>
      {bgmFile ? (
        <Audio
          src={bgmFile}
          loop
          volume={(f: number) => {
            const fadeIn = clampInter(f, [0, fadeInFrames], [0, 1]);
            const fadeOut = 1 - clampInter(f, [durationFrames - fadeOutFrames, durationFrames], [0, 1]);
            const base = isVoiceActive ? dbToLinear(defaultVoiceDuckDb) : dbToLinear(defaultNoVoiceDb);
            return base * fadeIn * fadeOut;
          }}
        />
      ) : null}

      {voiceTracks.map((v: {src: string; from: number; durationInFrames: number}) => (
        <Sequence
          key={`voice-${v.from}-${v.src}`}
          from={v.from}
          durationInFrames={v.durationInFrames}
          premountFor={fps}
        >
          <Audio src={v.src} />
        </Sequence>
      ))}

      {cues.map((cue: AudioCue) => {
        const src = toSrc(cue.file ?? cue.webSrc);
        if (!src) return null;
        return (
          <Sequence
            key={`${cue.cueId}-${cue.atMs}`}
            from={msToFrames(cue.atMs, fps)}
            durationInFrames={msToFrames(3200, fps)}
            premountFor={fps}
          >
            <Audio src={src} volume={dbToLinear(cue.volumeDb)} />
          </Sequence>
        );
      })}

      {pages.map((page: RenderPlanPage, index: number) => {
        const from = msToFrames(page.startMs, fps);
        const durationInFrames = msToFrames(page.durationMs, fps);
        const segment = getSegment(props, page);
        return (
          <Sequence key={page.pageId} from={from} durationInFrames={durationInFrames} premountFor={fps}>
            <SceneRenderer page={page} segment={segment} index={index} />
            <CaptionStrip page={page} />
          </Sequence>
        );
      })}

      <div
        style={{
          position: 'absolute',
          top: 26,
          right: 30,
          color: 'rgba(255,255,255,0.55)',
          fontSize: 18,
          fontWeight: 700,
          letterSpacing: 1.1,
        }}
      >
        {toStringSafe(isRecord(props.article) ? props.article.source : '', 'daily-ai-news')}
      </div>
    </AbsoluteFill>
  );
};