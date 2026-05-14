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
  CaptionPhrase,
  RenderPlanPage,
  TimelineProps,
} from '../../types';

const {fontFamily} = loadFont('normal', {
  weights: ['400', '500', '700', '800', '900'],
  subsets: ['latin', 'vietnamese'],
});

type Mode =
  | 'hook-signal'
  | 'claim-dossier'
  | 'legal-rebuttal'
  | 'evidence-leak'
  | 'race-defense'
  | 'scale-question'
  | 'capital-fork'
  | 'industry-flow'
  | 'court-weight'
  | 'open-verdict';

type Bundle = {
  page: RenderPlanPage;
  segment?: AudioSegment;
  index: number;
  mode: Mode;
  headline: string;
  body: string;
  points: string[];
};

const C = {
  bg: '#050609',
  ink: '#f8fafc',
  mute: 'rgba(248,250,252,0.66)',
  line: 'rgba(248,250,252,0.18)',
  panel: 'rgba(248,250,252,0.08)',
  red: '#ff4d5e',
  blue: '#48b8ff',
  green: '#3ff0a3',
  gold: '#ffd166',
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const readString = (value: unknown, fallback = '') =>
  typeof value === 'string' && value.trim().length > 0 ? value : fallback;

const readNumber = (value: unknown, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

const readStrings = (value: unknown) =>
  Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    : [];

const dbToLinear = (db: number) => Math.pow(10, db / 20);

const msToFrames = (ms: number, fps: number) =>
  Math.max(1, Math.round((Math.max(0, ms) / 1000) * fps));

const srcFor = (value?: string | null) => {
  if (!value) return null;
  if (/^https?:\/\//i.test(value)) return value;
  return staticFile(value.replace(/\\/g, '/').replace(/^\/+/, ''));
};

const clean = (value: string, fallback: string) =>
  value.replace(/Ã¢â‚¬Â¦/g, '').replace(/ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¦/g, '').trim() || fallback;

const strip = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

const linesOf = (text: string) =>
  text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

const ease = (
  frame: number,
  range: [number, number],
  output: [number, number] = [0, 1],
) =>
  interpolate(frame, range, output, {
    easing: Easing.bezier(0.16, 1, 0.3, 1),
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

const slow = (
  frame: number,
  range: [number, number],
  output: [number, number] = [0, 1],
) =>
  interpolate(frame, range, output, {
    easing: Easing.bezier(0.45, 0, 0.55, 1),
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

const pop = (
  frame: number,
  range: [number, number],
  output: [number, number] = [0, 1],
) =>
  interpolate(frame, range, output, {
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
      primaryReveal: {startOffsetMs: Math.round(durationMs * 0.08), endOffsetMs: Math.round(durationMs * 0.22)},
      supportBeat: {startOffsetMs: Math.round(durationMs * 0.22), endOffsetMs: Math.round(durationMs * 0.34)},
      meaningBeat: {startOffsetMs: Math.round(durationMs * 0.34), endOffsetMs: Math.round(durationMs * 0.9)},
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

const getPages = (props: TimelineProps) => {
  if (props.renderPlan?.pages?.length) {
    return [...props.renderPlan.pages].sort((a, b) => a.startMs - b.startMs);
  }

  const scenes = props.scenes?.length ? props.scenes : props.audio.segments;
  return scenes.map(fallbackPage).sort((a, b) => a.startMs - b.startMs);
};

const getSegment = (props: TimelineProps, page: RenderPlanPage) =>
  [...(props.scenes ?? []), ...(props.audio?.segments ?? [])].find(
    (segment) => segment.sceneId === page.sourceSceneId,
  );

const chooseMode = (page: RenderPlanPage, segment: AudioSegment | undefined, index: number): Mode => {
  const text = strip(
    `${page.pageType} ${segment?.sceneType ?? ''} ${page.normalizedText.headline} ${page.normalizedText.subheadline} ${segment?.spokenText ?? ''}`,
  );

  if (index === 0 || text.includes('hook')) return 'hook-signal';
  if (text.includes('musk') || text.includes('cao buoc') || text.includes('su menh')) return 'claim-dossier';
  if (text.includes('phan bac') || text.includes('hop phap')) return 'legal-rebuttal';
  if (text.includes('email') || text.includes('bang chung')) return 'evidence-leak';
  if (text.includes('canh tranh') || text.includes('can thiet')) return 'race-defense';
  if (text.includes('khong chi') || text.includes('cau hoi lon')) return 'scale-question';
  if (text.includes('phi loi nhuan') || text.includes('von')) return 'capital-fork';
  if (text.includes('dinh hinh') || text.includes('nganh')) return 'industry-flow';
  if (text.includes('toa') || text.includes('nghiem tuc')) return 'court-weight';
  return 'open-verdict';
};

const makeBundle = (props: TimelineProps, page: RenderPlanPage, index: number): Bundle => {
  const segment = getSegment(props, page);
  const headline = clean(page.normalizedText.headline || segment?.screenText || '', props.title);
  const body = clean(page.normalizedText.subheadline || segment?.spokenText || '', props.title);
  const points = page.normalizedText.supportingPoints.length
    ? page.normalizedText.supportingPoints
    : [headline, body];

  return {
    page,
    segment,
    index,
    mode: chooseMode(page, segment, index),
    headline,
    body,
    points,
  };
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

const getAudioCues = (props: TimelineProps) => {
  const pageCues = getPages(props).flatMap((page) => page.audioCues ?? []);
  const segmentCues = (props.audio?.segments ?? []).flatMap((segment) => {
    const direct = Array.isArray(segment.audio?.highlightSfx) ? segment.audio.highlightSfx : [];
    const sfx = Array.isArray(segment.sfx) ? segment.sfx : [];
    return [...direct, ...sfx].map(cueFromUnknown).filter((cue): cue is AudioCue => Boolean(cue));
  });

  const seen = new Set<string>();
  return [...pageCues, ...segmentCues].filter((cue) => {
    const key = `${cue.file ?? cue.webSrc}|${cue.atMs}|${cue.volumeDb}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return Boolean(cue.file ?? cue.webSrc);
  });
};

const activeCaptionLines = (
  segment: AudioSegment | undefined,
  page: RenderPlanPage,
  localMs: number,
) => {
  const absoluteMs = page.startMs + localMs;
  const captions = segment?.captions;

  if (Array.isArray(captions) && captions.length) {
    const active =
      captions.find((caption: CaptionPhrase) => {
        const localHit = localMs >= caption.startMs && localMs < caption.endMs;
        const absoluteHit = absoluteMs >= caption.startMs && absoluteMs < caption.endMs;
        return localHit || absoluteHit;
      }) ?? captions[captions.length - 1];

    if (active.lines?.length) return active.lines;
    if (active.text) return linesOf(active.text);
  }

  const group = (page.captionGroups ?? []).find(
    (caption) => absoluteMs >= caption.startMs && absoluteMs < caption.startMs + caption.durationMs,
  );

  if (group) {
    const point =
      page.normalizedText.supportingPoints[
        group.phraseIndex % Math.max(1, page.normalizedText.supportingPoints.length)
      ] ?? page.normalizedText.headline;
    return linesOf(point);
  }

  return linesOf(page.normalizedText.headline);
};

const accentFor = (mode: Mode) => {
  if (mode === 'claim-dossier' || mode === 'court-weight') return C.red;
  if (mode === 'evidence-leak') return C.green;
  if (mode === 'capital-fork' || mode === 'open-verdict') return C.gold;
  return C.blue;
};

const Background: React.FC<{bundle: Bundle; frame: number}> = ({bundle, frame}) => {
  const accent = accentFor(bundle.mode);
  const sweep = (frame * (bundle.page.motionEnergy === 'high' ? 12 : 7)) % 1450;
  const pulse = 0.5 + 0.5 * Math.sin((frame + bundle.index * 17) / 14);

  return (
    <AbsoluteFill
      style={{
        overflow: 'hidden',
        background: `radial-gradient(circle at ${20 + bundle.index * 8}% ${16 + bundle.index * 6}%, ${accent}30, transparent 34%), linear-gradient(135deg, #050609 0%, #10141c 52%, #050609 100%)`,
      }}
    >
      {Array.from({length: 18}).map((_, index) => (
        <div
          key={index}
          style={{
            position: 'absolute',
            left: `${(index * 67 + bundle.index * 23) % 100}%`,
            top: -110,
            width: index % 5 === 0 ? 2 : 1,
            height: 2250,
            background: index % 4 === 0 ? `${accent}4d` : 'rgba(255,255,255,0.055)',
            transform: `rotate(${index % 2 === 0 ? -18 : 18}deg) translateY(${pulse * 22}px)`,
          }}
        />
      ))}
      <div
        style={{
          position: 'absolute',
          left: -240,
          top: sweep - 260,
          width: 1600,
          height: 160,
          background: `linear-gradient(180deg, transparent, ${accent}22, transparent)`,
          transform: 'rotate(-9deg)',
        }}
      />
    </AbsoluteFill>
  );
};

const CaptionRail: React.FC<{bundle: Bundle; frame: number}> = ({bundle, frame}) => {
  const localMs = (frame / 30) * 1000;
  const lines = activeCaptionLines(bundle.segment, bundle.page, localMs).slice(0, 2);
  const p = ease(frame, [8, 24]);
  const accent = accentFor(bundle.mode);

  return (
    <div
      style={{
        position: 'absolute',
        left: 56,
        right: 56,
        bottom: 70,
        minHeight: 112,
        display: 'flex',
        alignItems: 'center',
        justifyContent: bundle.index % 2 === 0 ? 'flex-start' : 'flex-end',
        opacity: p,
        transform: `translateY(${(1 - p) * 30}px)`,
      }}
    >
      <div
        style={{
          maxWidth: 760,
          padding: '18px 22px',
          background: 'rgba(5,6,9,0.74)',
          outline: `1px solid ${C.line}`,
          boxShadow: '0 18px 60px rgba(0,0,0,0.36)',
        }}
      >
        {lines.map((line, index) => (
          <div
            key={`${line}-${index}`}
            style={{
              color: index === 0 ? accent : C.ink,
              fontSize: index === 0 ? 37 : 31,
              lineHeight: 1.06,
              fontWeight: 900,
              letterSpacing: 0,
              textTransform: 'uppercase',
            }}
          >
            {line}
          </div>
        ))}
      </div>
    </div>
  );
};

const HookSignal: React.FC<{bundle: Bundle; frame: number}> = ({bundle, frame}) => {
  const hit = pop(frame, [0, 24]);
  const settle = slow(frame, [20, 92]);
  const titleLines = linesOf(bundle.headline);

  return (
    <AbsoluteFill style={{padding: 58}}>
      <div
        style={{
          position: 'absolute',
          inset: 42,
          outline: `2px solid ${C.red}`,
          opacity: 0.55 + hit * 0.35,
          transform: `scale(${1.08 - hit * 0.08})`,
        }}
      />
      <div style={{marginTop: 116, color: C.red, fontSize: 31, fontWeight: 900, textTransform: 'uppercase'}}>
        week two / legal signal
      </div>
      <div style={{marginTop: 52, opacity: hit, transform: `translateX(${(1 - hit) * -180}px)`}}>
        {titleLines.map((line, index) => (
          <div
            key={line}
            style={{
              color: index === 0 ? C.ink : C.red,
              fontSize: 142,
              lineHeight: 0.86,
              fontWeight: 900,
              textTransform: 'uppercase',
              textShadow: `${Math.sin(frame / 2) * 8}px 0 0 ${C.blue}66`,
            }}
          >
            {line}
          </div>
        ))}
      </div>
      <div
        style={{
          position: 'absolute',
          left: 72,
          right: 72,
          top: 560,
          color: C.mute,
          fontSize: 32,
          lineHeight: 1.2,
          fontWeight: 700,
          opacity: settle,
        }}
      >
        {bundle.body}
      </div>
      {bundle.points.slice(0, 3).map((point, index) => {
        const p = ease(frame, [34 + index * 10, 54 + index * 10]);
        return (
          <div
            key={point}
            style={{
              position: 'absolute',
              left: 72 + index * 38,
              bottom: 260 - index * 58,
              color: index === 1 ? C.blue : C.ink,
              fontSize: 34,
              lineHeight: 1,
              fontWeight: 900,
              opacity: p,
              transform: `translateX(${(1 - p) * -80}px)`,
            }}
          >
            {point}
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

const ClaimDossier: React.FC<{bundle: Bundle; frame: number}> = ({bundle, frame}) => {
  const title = ease(frame, [8, 30]);
  const stamp = pop(frame, [22, 48]);
  const words = ['PLAINTIFF', 'MISSION', 'NONPROFIT', 'ABANDONED'];

  return (
    <AbsoluteFill style={{padding: 54}}>
      <div style={{position: 'absolute', left: 52, top: 72, color: C.red, fontSize: 28, fontWeight: 900}}>
        accusation file
      </div>
      <div
        style={{
          position: 'absolute',
          left: 64,
          top: 150,
          width: 610,
          color: C.ink,
          fontSize: 92,
          lineHeight: 0.92,
          fontWeight: 900,
          textTransform: 'uppercase',
          opacity: title,
          transform: `translateY(${(1 - title) * 50}px)`,
        }}
      >
        {bundle.headline}
      </div>
      <div
        style={{
          position: 'absolute',
          right: 46,
          top: 210,
          width: 322,
          height: 322,
          borderRadius: 999,
          outline: `9px solid ${C.red}`,
          color: C.red,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
          fontSize: 38,
          fontWeight: 900,
          textTransform: 'uppercase',
          opacity: stamp,
          transform: `rotate(-14deg) scale(${0.7 + stamp * 0.3})`,
        }}
      >
        claim
        <br />
        locked
      </div>
      <div style={{position: 'absolute', left: 64, right: 64, top: 500}}>
        {bundle.points.slice(0, 3).map((point, index) => {
          const p = ease(frame, [42 + index * 12, 66 + index * 12]);
          return (
            <div
              key={point}
              style={{
                height: 112,
                marginBottom: 18,
                background: index === 0 ? `${C.red}24` : C.panel,
                outline: `1px solid ${index === 0 ? C.red : C.line}`,
                color: C.ink,
                fontSize: 37,
                lineHeight: 1,
                fontWeight: 900,
                display: 'flex',
                alignItems: 'center',
                paddingLeft: 28,
                opacity: p,
                transform: `translateX(${(1 - p) * (index % 2 === 0 ? -90 : 90)}px)`,
              }}
            >
              <span style={{color: C.red, marginRight: 22}}>0{index + 1}</span>
              {point}
            </div>
          );
        })}
      </div>
      {words.map((word, index) => (
        <div
          key={word}
          style={{
            position: 'absolute',
            right: 70,
            bottom: 410 - index * 58,
            color: index === 3 ? C.red : C.mute,
            fontSize: 30,
            fontWeight: 900,
            opacity: ease(frame, [70 + index * 8, 92 + index * 8]),
          }}
        >
          {word}
        </div>
      ))}
    </AbsoluteFill>
  );
};

const LegalRebuttal: React.FC<{bundle: Bundle; frame: number}> = ({bundle, frame}) => {
  const left = ease(frame, [6, 36]);
  const right = ease(frame, [24, 56]);
  const lock = pop(frame, [48, 80]);

  return (
    <AbsoluteFill style={{padding: 50}}>
      <div
        style={{
          position: 'absolute',
          left: 48,
          top: 118,
          width: 438,
          height: 720,
          background: `${C.red}18`,
          outline: `2px solid ${C.red}`,
          opacity: left,
          transform: `translateX(${(1 - left) * -180}px)`,
        }}
      />
      <div
        style={{
          position: 'absolute',
          right: 48,
          top: 118,
          width: 438,
          height: 720,
          background: `${C.blue}18`,
          outline: `2px solid ${C.blue}`,
          opacity: right,
          transform: `translateX(${(1 - right) * 180}px)`,
        }}
      />
      <div style={{position: 'absolute', left: 80, top: 160, color: C.red, fontSize: 31, fontWeight: 900}}>
        claim
      </div>
      <div style={{position: 'absolute', right: 80, top: 160, color: C.blue, fontSize: 31, fontWeight: 900}}>
        rebuttal
      </div>
      <div
        style={{
          position: 'absolute',
          left: 88,
          right: 88,
          top: 350,
          color: C.ink,
          fontSize: 88,
          lineHeight: 0.92,
          fontWeight: 900,
          textAlign: 'center',
          textTransform: 'uppercase',
          opacity: lock,
          transform: `scale(${0.86 + lock * 0.14})`,
        }}
      >
        {bundle.headline}
      </div>
      <div
        style={{
          position: 'absolute',
          left: 94,
          right: 94,
          top: 710,
          color: C.mute,
          fontSize: 33,
          lineHeight: 1.18,
          fontWeight: 700,
          textAlign: 'center',
          opacity: ease(frame, [70, 100]),
        }}
      >
        {bundle.body}
      </div>
    </AbsoluteFill>
  );
};

const EvidenceLeak: React.FC<{bundle: Bundle; frame: number}> = ({bundle, frame}) => {
  const reveal = ease(frame, [8, 48]);
  const scan = (frame * 9) % 560;

  return (
    <AbsoluteFill style={{padding: 50}}>
      <div
        style={{
          position: 'absolute',
          left: 62,
          right: 62,
          top: 92,
          height: 760,
          background: 'rgba(255,255,255,0.92)',
          color: '#111827',
          outline: `3px solid ${C.green}`,
          opacity: reveal,
          transform: `rotate(${-2 + reveal * 2}deg) translateY(${(1 - reveal) * 90}px)`,
        }}
      >
        <div style={{padding: '34px 38px', fontSize: 24, fontWeight: 900, color: '#0f766e'}}>
          INTERNAL EMAIL THREAD / EXHIBIT
        </div>
        <div style={{padding: '0 38px', fontSize: 72, lineHeight: 0.96, fontWeight: 900}}>
          {bundle.headline}
        </div>
        <div style={{padding: '30px 38px', fontSize: 28, lineHeight: 1.18, fontWeight: 700}}>
          {bundle.body}
        </div>
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: 190 + scan,
            height: 52,
            background: 'rgba(63,240,163,0.34)',
          }}
        />
      </div>
      {bundle.points.slice(0, 3).map((point, index) => (
        <div
          key={point}
          style={{
            position: 'absolute',
            left: 90 + index * 38,
            bottom: 330 - index * 64,
            width: 650,
            padding: '14px 18px',
            background: '#111827',
            outline: `1px solid ${C.green}`,
            color: index === 1 ? C.green : C.ink,
            fontSize: 30,
            lineHeight: 1,
            fontWeight: 900,
            opacity: ease(frame, [58 + index * 10, 78 + index * 10]),
          }}
        >
          {point}
        </div>
      ))}
    </AbsoluteFill>
  );
};

const RaceDefense: React.FC<{bundle: Bundle; frame: number}> = ({bundle, frame}) => {
  const speed = slow(frame, [8, 96]);
  const title = pop(frame, [26, 62]);

  return (
    <AbsoluteFill style={{padding: 54}}>
      <div style={{position: 'absolute', left: 70, top: 112, color: C.blue, fontSize: 30, fontWeight: 900}}>
        global ai race
      </div>
      <div
        style={{
          position: 'absolute',
          left: 80,
          right: 80,
          top: 250,
          height: 34,
          background: C.line,
        }}
      >
        <div style={{height: 34, width: `${18 + speed * 72}%`, background: C.blue}} />
      </div>
      <div
        style={{
          position: 'absolute',
          left: 80 + speed * 740,
          top: 206,
          width: 118,
          height: 118,
          borderRadius: 999,
          background: C.blue,
          boxShadow: `0 0 70px ${C.blue}55`,
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: 78,
          right: 78,
          top: 405,
          color: C.ink,
          fontSize: 88,
          lineHeight: 0.94,
          fontWeight: 900,
          textTransform: 'uppercase',
          opacity: title,
        }}
      >
        {bundle.headline}
      </div>
      <div style={{position: 'absolute', left: 78, right: 78, top: 660, color: C.mute, fontSize: 34, lineHeight: 1.18, fontWeight: 700}}>
        {bundle.body}
      </div>
      <div style={{position: 'absolute', left: 78, right: 78, bottom: 235, display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12}}>
        {bundle.points.slice(0, 3).map((point, index) => (
          <div
            key={point}
            style={{
              minHeight: 122,
              background: index === 0 ? `${C.blue}1f` : C.panel,
              outline: `1px solid ${index === 0 ? C.blue : C.line}`,
              color: index === 0 ? C.blue : C.ink,
              fontSize: 28,
              lineHeight: 1,
              fontWeight: 900,
              padding: 14,
              opacity: ease(frame, [74 + index * 8, 94 + index * 8]),
            }}
          >
            {point}
          </div>
        ))}
      </div>
    </AbsoluteFill>
  );
};

const ScaleQuestion: React.FC<{bundle: Bundle; frame: number}> = ({bundle, frame}) => {
  const pull = slow(frame, [0, 120]);
  const q = pop(frame, [40, 76]);

  return (
    <AbsoluteFill style={{padding: 54}}>
      <div
        style={{
          position: 'absolute',
          left: 190 - pull * 50,
          top: 178 - pull * 30,
          width: 700 + pull * 120,
          height: 700 + pull * 120,
          borderRadius: 999,
          outline: `2px solid ${C.line}`,
          boxShadow: `inset 0 0 120px ${C.blue}20, 0 0 90px rgba(70,183,255,0.16)`,
        }}
      />
      <div style={{position: 'absolute', left: 120, top: 145, color: C.blue, fontSize: 220, fontWeight: 900, opacity: q}}>
        ?
      </div>
      <div style={{position: 'absolute', left: 82, right: 82, top: 410, color: C.ink, fontSize: 82, lineHeight: 0.95, fontWeight: 900, textTransform: 'uppercase', opacity: ease(frame, [22, 62])}}>
        {bundle.headline}
      </div>
      <div style={{position: 'absolute', left: 82, right: 82, top: 650, color: C.mute, fontSize: 34, lineHeight: 1.18, fontWeight: 700, opacity: ease(frame, [62, 94])}}>
        {bundle.body}
      </div>
      <div style={{position: 'absolute', left: 82, right: 82, bottom: 226, display: 'grid', gridTemplateColumns: '1fr', gap: 14}}>
        {bundle.points.slice(0, 3).map((point, index) => (
          <div key={point} style={{padding: '16px 20px', color: index === 2 ? C.blue : C.ink, fontSize: 31, fontWeight: 900, outline: `1px solid ${index === 2 ? C.blue : C.line}`, background: index === 2 ? `${C.blue}18` : C.panel, opacity: ease(frame, [82 + index * 8, 102 + index * 8])}}>
            {point}
          </div>
        ))}
      </div>
    </AbsoluteFill>
  );
};

const CapitalFork: React.FC<{bundle: Bundle; frame: number}> = ({bundle, frame}) => {
  const split = ease(frame, [8, 42]);
  const lock = pop(frame, [52, 90]);

  return (
    <AbsoluteFill style={{padding: 48}}>
      <div style={{position: 'absolute', left: 54, top: 84, right: 54, color: C.gold, fontSize: 28, fontWeight: 900}}>
        core question / two operating systems
      </div>
      <div style={{position: 'absolute', left: 54, top: 170, width: 455, height: 620, background: `${C.green}17`, outline: `2px solid ${C.green}`, transform: `translateX(${(1 - split) * -210}px)`, opacity: split}}>
        <div style={{padding: 24, color: C.green, fontSize: 32, fontWeight: 900}}>NON-PROFIT</div>
      </div>
      <div style={{position: 'absolute', right: 54, top: 170, width: 455, height: 620, background: `${C.gold}17`, outline: `2px solid ${C.gold}`, transform: `translateX(${(1 - split) * 210}px)`, opacity: split}}>
        <div style={{padding: 24, color: C.gold, fontSize: 32, fontWeight: 900}}>CAPITAL</div>
      </div>
      <div style={{position: 'absolute', left: 120, right: 120, top: 365, color: C.ink, fontSize: 82, lineHeight: 0.94, fontWeight: 900, textAlign: 'center', textTransform: 'uppercase', opacity: lock, transform: `scale(${0.86 + lock * 0.14})`}}>
        {bundle.headline}
      </div>
      <div style={{position: 'absolute', left: 86, right: 86, top: 825, color: C.mute, fontSize: 32, lineHeight: 1.16, fontWeight: 700, textAlign: 'center', opacity: ease(frame, [72, 104])}}>
        {bundle.body}
      </div>
    </AbsoluteFill>
  );
};

const IndustryFlow: React.FC<{bundle: Bundle; frame: number}> = ({bundle, frame}) => {
  const draw = slow(frame, [10, 110]);
  const title = ease(frame, [16, 48]);

  return (
    <AbsoluteFill style={{padding: 54}}>
      <div style={{position: 'absolute', left: 90, top: 150, bottom: 260, width: 8, background: C.line}}>
        <div style={{width: 8, height: `${draw * 100}%`, background: C.blue}} />
      </div>
      {bundle.points.slice(0, 3).map((point, index) => {
        const p = ease(frame, [34 + index * 24, 58 + index * 24]);
        return (
          <div key={point} style={{position: 'absolute', left: 128, top: 190 + index * 210, right: 74, minHeight: 132, color: index === 0 ? C.blue : C.ink, fontSize: 39, lineHeight: 1.02, fontWeight: 900, opacity: p, transform: `translateX(${(1 - p) * 90}px)`}}>
            <span style={{color: C.mute, fontSize: 26, marginRight: 16}}>2026+{index}</span>
            {point}
          </div>
        );
      })}
      <div style={{position: 'absolute', left: 128, right: 70, top: 790, color: C.ink, fontSize: 86, lineHeight: 0.94, fontWeight: 900, textTransform: 'uppercase', opacity: title}}>
        {bundle.headline}
      </div>
      <div style={{position: 'absolute', left: 128, right: 70, top: 990, color: C.mute, fontSize: 31, lineHeight: 1.16, fontWeight: 700, opacity: ease(frame, [72, 104])}}>
        {bundle.body}
      </div>
    </AbsoluteFill>
  );
};

const CourtWeight: React.FC<{bundle: Bundle; frame: number}> = ({bundle, frame}) => {
  const drop = pop(frame, [8, 44]);
  const hold = ease(frame, [44, 76]);

  return (
    <AbsoluteFill style={{padding: 54}}>
      <div style={{position: 'absolute', left: 90, right: 90, top: 112, height: 120, background: C.red, transform: `translateY(${(1 - drop) * -210}px)`, boxShadow: '0 28px 80px rgba(255,77,94,0.26)'}} />
      <div style={{position: 'absolute', left: 160, right: 160, top: 690, height: 42, background: C.ink, transform: `scaleX(${hold})`}} />
      {Array.from({length: 4}).map((_, index) => (
        <div key={index} style={{position: 'absolute', left: 150 + index * 190, top: 280, width: 74, height: 410, background: index % 2 ? C.panel : 'rgba(255,255,255,0.11)', outline: `1px solid ${C.line}`, transform: `translateY(${(1 - ease(frame, [28 + index * 8, 58 + index * 8])) * 90}px)`}} />
      ))}
      <div style={{position: 'absolute', left: 84, right: 84, top: 300, color: C.ink, fontSize: 88, lineHeight: 0.92, fontWeight: 900, textAlign: 'center', textTransform: 'uppercase', opacity: hold}}>
        {bundle.headline}
      </div>
      <div style={{position: 'absolute', left: 82, right: 82, top: 792, color: C.mute, fontSize: 34, lineHeight: 1.18, fontWeight: 700, textAlign: 'center', opacity: ease(frame, [72, 102])}}>
        {bundle.body}
      </div>
    </AbsoluteFill>
  );
};

const OpenVerdict: React.FC<{bundle: Bundle; frame: number}> = ({bundle, frame}) => {
  const title = ease(frame, [12, 54]);
  const after = slow(frame, [58, 150]);

  return (
    <AbsoluteFill style={{padding: 54}}>
      <div style={{position: 'absolute', left: 82, right: 82, top: 110, height: 640, outline: `2px solid ${C.gold}`, background: 'rgba(255,209,102,0.08)', opacity: title}} />
      <div style={{position: 'absolute', left: 112, top: 165, right: 112, color: C.gold, fontSize: 28, fontWeight: 900, textTransform: 'uppercase'}}>
        verdict status
      </div>
      <div style={{position: 'absolute', left: 112, right: 112, top: 268, color: C.ink, fontSize: 105, lineHeight: 0.9, fontWeight: 900, textTransform: 'uppercase', opacity: title, transform: `translateY(${(1 - title) * 70}px)`}}>
        {linesOf(bundle.headline).map((line) => <div key={line}>{line}</div>)}
      </div>
      <div style={{position: 'absolute', left: 112, right: 112, top: 590, color: C.mute, fontSize: 32, lineHeight: 1.18, fontWeight: 700, opacity: after}}>
        {bundle.body}
      </div>
      <div style={{position: 'absolute', left: 102, right: 102, bottom: 238, height: 190, display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12, opacity: ease(frame, [92, 124])}}>
        {bundle.points.slice(0, 3).map((point, index) => (
          <div key={point} style={{padding: 14, background: index === 0 ? `${C.gold}1d` : C.panel, outline: `1px solid ${index === 0 ? C.gold : C.line}`, color: index === 0 ? C.gold : C.ink, fontSize: 28, lineHeight: 1, fontWeight: 900, display: 'flex', alignItems: 'center'}}>
            {point}
          </div>
        ))}
      </div>
    </AbsoluteFill>
  );
};

const SceneBody: React.FC<{bundle: Bundle}> = ({bundle}) => {
  const frame = useCurrentFrame();

  return (
    <AbsoluteFill style={{fontFamily}}>
      <Background bundle={bundle} frame={frame} />
      {bundle.mode === 'hook-signal' ? <HookSignal bundle={bundle} frame={frame} /> : null}
      {bundle.mode === 'claim-dossier' ? <ClaimDossier bundle={bundle} frame={frame} /> : null}
      {bundle.mode === 'legal-rebuttal' ? <LegalRebuttal bundle={bundle} frame={frame} /> : null}
      {bundle.mode === 'evidence-leak' ? <EvidenceLeak bundle={bundle} frame={frame} /> : null}
      {bundle.mode === 'race-defense' ? <RaceDefense bundle={bundle} frame={frame} /> : null}
      {bundle.mode === 'scale-question' ? <ScaleQuestion bundle={bundle} frame={frame} /> : null}
      {bundle.mode === 'capital-fork' ? <CapitalFork bundle={bundle} frame={frame} /> : null}
      {bundle.mode === 'industry-flow' ? <IndustryFlow bundle={bundle} frame={frame} /> : null}
      {bundle.mode === 'court-weight' ? <CourtWeight bundle={bundle} frame={frame} /> : null}
      {bundle.mode === 'open-verdict' ? <OpenVerdict bundle={bundle} frame={frame} /> : null}
      <CaptionRail bundle={bundle} frame={frame} />
    </AbsoluteFill>
  );
};

const EditorialFlash: React.FC<{bundle: Bundle}> = ({bundle}) => {
  const frame = useCurrentFrame();
  const accent = accentFor(bundle.mode);
  const flash = 1 - ease(frame, [0, 18]);
  const wipe = ease(frame, [4, 24]);

  return (
    <AbsoluteFill style={{pointerEvents: 'none'}}>
      <div style={{position: 'absolute', inset: 0, background: accent, opacity: flash * 0.34}} />
      <div
        style={{
          position: 'absolute',
          left: -120,
          top: 0,
          width: 220 + wipe * 1260,
          height: '100%',
          background: `linear-gradient(90deg, transparent, ${accent}33, transparent)`,
          transform: 'skewX(-18deg)',
          opacity: 0.95 - wipe * 0.45,
        }}
      />
    </AbsoluteFill>
  );
};

const AudioLayer: React.FC<{props: TimelineProps}> = ({props}) => {
  const {fps, durationInFrames} = useVideoConfig();
  const bgmRecord: Record<string, unknown> = isRecord(props.audio?.backgroundMusic)
    ? props.audio.backgroundMusic
    : {};
  const bgmSrc = srcFor(
    props.audio?.backgroundMusic?.webSrc ??
      props.audio?.backgroundMusic?.file ??
      readString(bgmRecord.file) ??
      readString(bgmRecord.webSrc),
  );
  const bgmDb =
    readNumber(bgmRecord.duck_under_voice_db, NaN) ||
    readNumber(bgmRecord.recommended_volume_db, NaN) ||
    readNumber(props.audio?.backgroundMusic?.volumeWhenVoiceDb, -24);
  const cues = getAudioCues(props);

  return (
    <>
      {bgmSrc ? (
        <Audio
          src={bgmSrc}
          loop
          volume={(frame) => {
            const fadeIn = interpolate(frame, [0, fps], [0, 1], {
              extrapolateLeft: 'clamp',
              extrapolateRight: 'clamp',
            });
            const fadeOut = interpolate(
              frame,
              [Math.max(0, durationInFrames - fps * 2), durationInFrames],
              [1, 0],
              {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
            );
            return dbToLinear(bgmDb) * Math.min(fadeIn, fadeOut);
          }}
        />
      ) : null}
      {(props.audio?.segments ?? []).map((segment, index) => {
        const src = srcFor(segment.voice?.file ?? segment.webSrc ?? segment.ttsPath);
        if (!src) return null;
        return (
          <Sequence key={`${segment.sceneId ?? index}-voice`} from={msToFrames(segment.startMs, fps)} premountFor={fps}>
            <Audio src={src} />
          </Sequence>
        );
      })}
      {cues.map((cue, index) => {
        const src = srcFor(cue.webSrc ?? cue.file);
        if (!src) return null;
        return (
          <Sequence key={`${cue.cueId}-${index}`} from={msToFrames(cue.atMs, fps)} premountFor={fps}>
            <Audio src={src} volume={dbToLinear(cue.volumeDb)} />
          </Sequence>
        );
      })}
    </>
  );
};

export const DailyAiNewsDynamicV12: React.FC<TimelineProps> = (props) => {
  const {fps} = useVideoConfig();
  const bundles = getPages(props).map((page, index) => makeBundle(props, page, index));

  return (
    <AbsoluteFill style={{backgroundColor: C.bg, fontFamily}}>
      {bundles.map((bundle) => {
        const from = msToFrames(bundle.page.startMs, fps);
        const duration = msToFrames(bundle.page.durationMs, fps);
        const transitionStart =
          bundle.page.transition?.startOffsetMs ?? Math.max(0, bundle.page.durationMs - 420);

        return (
          <Sequence
            key={bundle.page.pageId}
            from={from}
            durationInFrames={duration}
            premountFor={fps}
          >
            <SceneBody bundle={bundle} />
            <Sequence
              from={msToFrames(transitionStart, fps)}
              durationInFrames={msToFrames(bundle.page.transition?.durationMs ?? 420, fps)}
              premountFor={fps}
            >
              <EditorialFlash bundle={bundle} />
            </Sequence>
          </Sequence>
        );
      })}
      <AudioLayer props={props} />
    </AbsoluteFill>
  );
};