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
import type {
  AudioCue,
  AudioSegment,
  CaptionGroup,
  RenderPlanPage,
  TimelineProps,
} from '../../types';

type PageModel = {
  pageId: string;
  sourceSceneId: string;
  pageType: string;
  startMs: number;
  endMs: number;
  durationMs: number;
  motionEnergy?: string;
  transitionHint?: string;
  normalizedText: {
    headline: string;
    subheadline: string;
    supportingPoints: string[];
    keyStat: string;
    quoteText: string;
    visualEmphasis: string[];
    captionMode: string;
  };
  captionGroups: CaptionGroup[];
  audioCues: AudioCue[];
};

type Mode =
  | 'name_break'
  | 'control_room'
  | 'merger_flow'
  | 'evidence_board'
  | 'center_shift'
  | 'truth_stamp'
  | 'ambition_matrix'
  | 'orbital_telemetry'
  | 'market_heat'
  | 'future_space';

const clamp = (value: number, min = 0, max = 1) =>
  Math.max(min, Math.min(max, value));

const dbToLinear = (db: number) => Math.pow(10, db / 20);

const msToFrames = (ms: number, fps: number) => Math.round((ms / 1000) * fps);

const ease = (
  frame: number,
  input: [number, number],
  output: [number, number] = [0, 1],
) =>
  interpolate(frame, input, output, {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.16, 1, 0.3, 1),
  });

const pulse = (frame: number, speed = 18, amount = 1) =>
  (0.5 + 0.5 * Math.sin(frame / speed)) * amount;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const readNumber = (value: unknown, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

const readString = (value: unknown, fallback = '') =>
  typeof value === 'string' ? value : fallback;

const toSrc = (file?: string) => {
  if (!file) return undefined;
  if (/^https?:\/\//i.test(file)) return file;
  return staticFile(file.replace(/\\/g, '/'));
};

const splitHeadline = (headline: string) =>
  headline
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

const asStringArray = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : typeof value === 'string' && value.trim()
      ? [value]
      : [];

const shortText = (text: string, max = 118) => {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1).trim()}...`;
};

const getSegmentId = (segment: AudioSegment, index: number) =>
  segment.sceneId ?? segment.id ?? `segment_${index}`;

const getSegmentEndMs = (segment: AudioSegment) =>
  segment.endMs ??
  segment.startMs +
    (segment.voice?.durationMs ?? segment.durationMs ?? 5000) +
    segment.pauseAfterMs;

const visualFromSegment = (segment: AudioSegment) => segment.visual ?? {};

const pageFromPlan = (page: RenderPlanPage): PageModel => ({
  pageId: page.pageId,
  sourceSceneId: page.sourceSceneId,
  pageType: page.pageType,
  startMs: page.startMs,
  endMs: page.endMs,
  durationMs: page.durationMs,
  motionEnergy: page.motionEnergy,
  transitionHint: page.transitionHint,
  normalizedText: page.normalizedText,
  captionGroups: page.captionGroups ?? [],
  audioCues: page.audioCues ?? [],
});

const pageFromSegment = (
  segment: AudioSegment,
  index: number,
  visualIndex: number,
): PageModel => {
  const visual = visualFromSegment(segment);
  const pageVisual = segment.pageVisuals?.[visualIndex];
  const durationMs = pageVisual?.durationMs ?? segment.voice?.durationMs ?? 5000;
  const startMs = pageVisual?.startMs ?? segment.startMs;
  const headline =
    pageVisual?.visual.headlineText ??
    visual.headlineText ??
    segment.screenText ??
    segment.headlineText ??
    segment.text ??
    '';
  const subheadline =
    pageVisual?.visual.bodyText ??
    visual.bodyText ??
    segment.bodyText ??
    segment.spokenText ??
    '';

  return {
    pageId: pageVisual?.pageId ?? `${getSegmentId(segment, index)}_page_${visualIndex}`,
    sourceSceneId: pageVisual?.sourceSceneId ?? getSegmentId(segment, index),
    pageType:
      pageVisual?.pageType ??
      (visual.component === 'ComparisonSplitPage'
        ? 'comparison_split'
        : visual.component === 'ImpactMatrixPage'
          ? 'impact_matrix'
          : visual.component === 'TakeawayPunchPage'
            ? 'takeaway_punch'
            : visual.component === 'StatSpotlightPage'
              ? 'stat_spotlight'
              : visual.component === 'HookBlastPage'
                ? 'hook_blast'
                : 'explainer_stack'),
    startMs,
    endMs: pageVisual?.endMs ?? startMs + durationMs,
    durationMs,
    motionEnergy: pageVisual?.visual.motionEnergy ?? visual.motionEnergy,
    transitionHint: pageVisual?.visual.transitionHint ?? visual.transitionHint,
    normalizedText: {
      headline,
      subheadline,
      supportingPoints: asStringArray(
        pageVisual?.visual.supportingPoints ?? visual.supportingPoints,
      ),
      keyStat: pageVisual?.visual.keyStat ?? visual.keyStat ?? '',
      quoteText: pageVisual?.visual.quoteText ?? visual.quoteText ?? '',
      visualEmphasis: asStringArray(
        pageVisual?.visual.visualRole ?? visual.visualRole,
      ),
      captionMode:
        typeof segment.captions === 'object' && !Array.isArray(segment.captions)
          ? segment.captions.mode ?? 'phrase_v1'
          : 'phrase_v1',
    },
    captionGroups: [],
    audioCues: [],
  };
};

const buildPages = (props: TimelineProps): PageModel[] => {
  if (props.renderPlan?.pages?.length) {
    return props.renderPlan.pages.map(pageFromPlan);
  }

  const source = props.scenes?.length ? props.scenes : props.audio.segments;
  return source.flatMap((segment, index) => {
    if (segment.pageVisuals?.length) {
      return segment.pageVisuals.map((_, visualIndex) =>
        pageFromSegment(segment, index, visualIndex),
      );
    }
    return [pageFromSegment(segment, index, 0)];
  });
};

const findSegment = (segments: AudioSegment[], page: PageModel) =>
  segments.find((segment, index) => getSegmentId(segment, index) === page.sourceSceneId) ??
  segments.find((segment) => page.startMs >= segment.startMs && page.startMs < getSegmentEndMs(segment));

const selectMode = (page: PageModel, index: number): Mode => {
  const text = `${page.pageType} ${page.normalizedText.headline} ${page.normalizedText.subheadline}`.toLowerCase();

  if (index === 0 || text.includes('đổi tên') || text.includes('spacexai')) {
    return 'name_break';
  }
  if (text.includes('anthropic') || text.includes('công bố')) {
    return 'control_room';
  }
  if (text.includes('sáp nhập')) {
    return 'merger_flow';
  }
  if (text.includes('thâu tóm')) {
    return 'evidence_board';
  }
  if (text.includes('mảnh') || text.includes('trung tâm')) {
    return 'center_shift';
  }
  if (text.includes('tên mới') || text.includes('bản chất')) {
    return 'truth_stamp';
  }
  if (text.includes('tham vọng')) {
    return 'ambition_matrix';
  }
  if (text.includes('tên lửa') || text.includes('vệ tinh')) {
    return 'orbital_telemetry';
  }
  if (text.includes('thị trường') || text.includes('nóng')) {
    return 'market_heat';
  }
  return 'future_space';
};

const paletteFor = (mode: Mode) => {
  const palettes: Record<Mode, { bg: string; a: string; b: string; c: string; text: string }> = {
    name_break: { bg: '#05070d', a: '#f8fafc', b: '#ff4d6d', c: '#45f3ff', text: '#ffffff' },
    control_room: { bg: '#061013', a: '#5eead4', b: '#a7f3d0', c: '#fbbf24', text: '#ecfeff' },
    merger_flow: { bg: '#080b15', a: '#7dd3fc', b: '#c084fc', c: '#f472b6', text: '#f8fbff' },
    evidence_board: { bg: '#100b08', a: '#f59e0b', b: '#fb7185', c: '#fde68a', text: '#fff7ed' },
    center_shift: { bg: '#060816', a: '#38bdf8', b: '#f97316', c: '#f8fafc', text: '#f8fafc' },
    truth_stamp: { bg: '#07110f', a: '#34d399', b: '#facc15', c: '#f0fdf4', text: '#f0fdf4' },
    ambition_matrix: { bg: '#12070b', a: '#ef4444', b: '#facc15', c: '#fb7185', text: '#fff7ed' },
    orbital_telemetry: { bg: '#030915', a: '#93c5fd', b: '#22d3ee', c: '#f8fafc', text: '#eff6ff' },
    market_heat: { bg: '#13080b', a: '#fb7185', b: '#f97316', c: '#fef3c7', text: '#fff1f2' },
    future_space: { bg: '#020617', a: '#60a5fa', b: '#c084fc', c: '#e0f2fe', text: '#f8fbff' },
  };
  return palettes[mode];
};

const BackgroundField: React.FC<{ mode: Mode; progress: number }> = ({
  mode,
  progress,
}) => {
  const frame = useCurrentFrame();
  const p = paletteFor(mode);

  return (
    <AbsoluteFill
      style={{
        background:
          `radial-gradient(circle at ${18 + progress * 42}% 18%, ${p.a}33 0%, transparent 24%), ` +
          `radial-gradient(circle at ${82 - progress * 34}% 78%, ${p.b}2d 0%, transparent 26%), ` +
          `linear-gradient(160deg, ${p.bg} 0%, #060712 52%, #02030a 100%)`,
        overflow: 'hidden',
      }}
    >
      {Array.from({ length: 22 }).map((_, i) => {
        const left = (i * 47 + 13) % 100;
        const top = (i * 31 + 9 + progress * 12) % 100;
        const alpha = 0.12 + ((i % 5) / 5) * 0.2;
        return (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: `${left}%`,
              top: `${top}%`,
              width: i % 4 === 0 ? 3 : 2,
              height: i % 4 === 0 ? 3 : 2,
              borderRadius: 4,
              background: i % 2 === 0 ? p.a : p.b,
              opacity: alpha + pulse(frame + i * 7, 16, 0.18),
              transform: `scale(${0.8 + pulse(frame + i * 3, 21, 1.4)})`,
            }}
          />
        );
      })}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'linear-gradient(rgba(255,255,255,0.035) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.026) 1px, transparent 1px)',
          backgroundSize: '54px 54px',
          transform: `translateY(${-28 + progress * 54}px)`,
          opacity: 0.35,
        }}
      />
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'linear-gradient(180deg, transparent 0%, rgba(255,255,255,0.05) 48%, transparent 52%)',
          transform: `translateY(${interpolate(frame % 110, [0, 110], [-900, 900])}px)`,
          opacity: mode === 'name_break' || mode === 'control_room' ? 0.55 : 0.22,
        }}
      />
    </AbsoluteFill>
  );
};

const CaptionRail: React.FC<{ page: PageModel; segment?: AudioSegment }> = ({
  page,
  segment,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const absoluteMs = page.startMs + (frame / fps) * 1000;
  const groups = page.captionGroups;
  const activeIndex = groups.findIndex(
    (group) =>
      absoluteMs >= group.startMs &&
      absoluteMs < group.startMs + group.durationMs,
  );
  const support = page.normalizedText.supportingPoints;
  const fallbackCount =
    typeof segment?.captions === 'object' && !Array.isArray(segment.captions)
      ? segment.captions.phraseCount ?? support.length
      : support.length;
  const count = Math.max(1, groups.length || fallbackCount || support.length || 1);
  const index = activeIndex >= 0 ? activeIndex : Math.min(count - 1, Math.floor(clamp((absoluteMs - page.startMs) / page.durationMs) * count));
  const p = paletteFor(selectMode(page, 0));
  const text = support[index % Math.max(1, support.length)] ?? page.normalizedText.headline.replace(/\n/g, ' ');

  return (
    <div
      style={{
        position: 'absolute',
        left: 54,
        right: 54,
        bottom: 48,
        height: 92,
        display: 'flex',
        alignItems: 'center',
        gap: 14,
      }}
    >
      <div style={{ display: 'flex', gap: 7 }}>
        {Array.from({ length: count }).map((_, i) => (
          <div
            key={i}
            style={{
              width: i === index ? 34 : 9,
              height: 9,
              borderRadius: 99,
              background: i === index ? p.a : 'rgba(255,255,255,0.24)',
              boxShadow: i === index ? `0 0 20px ${p.a}77` : 'none',
            }}
          />
        ))}
      </div>
      <div
        style={{
          flex: 1,
          color: p.text,
          fontSize: 25,
          lineHeight: 1.15,
          fontWeight: 800,
          letterSpacing: 0,
          textTransform: 'uppercase',
          opacity: 0.92,
          whiteSpace: 'normal',
        }}
      >
        {shortText(text, 74)}
      </div>
    </div>
  );
};

const SourceBug: React.FC<{ props: TimelineProps; page: PageModel }> = ({
  props,
  page,
}) => {
  const article = isRecord(props.article) ? props.article : {};
  const source = readString(article.source, 'daily ai news');
  const published = readString(article.publishedAt, '');
  return (
    <div
      style={{
        position: 'absolute',
        top: 38,
        left: 42,
        right: 42,
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        color: 'rgba(255,255,255,0.72)',
        fontSize: 19,
        fontWeight: 800,
        letterSpacing: 0,
        textTransform: 'uppercase',
      }}
    >
      <span>{source}</span>
      <span>{page.sourceSceneId.replace('scene_', '#')}</span>
      <span>{published.slice(0, 10)}</span>
    </div>
  );
};

const NameBreak: React.FC<{ page: PageModel; progress: number }> = ({
  page,
  progress,
}) => {
  const frame = useCurrentFrame();
  const p = paletteFor('name_break');
  const lines = splitHeadline(page.normalizedText.headline);
  const shock = ease(frame, [0, 18]);
  const split = ease(frame, [18, 42]);

  return (
    <AbsoluteFill>
      <BackgroundField mode="name_break" progress={progress} />
      <div
        style={{
          position: 'absolute',
          inset: 0,
          transform: `scale(${1.08 - shock * 0.08}) rotate(${(1 - shock) * -1.8}deg)`,
        }}
      >
        <div
          style={{
            position: 'absolute',
            left: 44,
            top: 116,
            color: p.b,
            fontSize: 34,
            fontWeight: 1000,
            letterSpacing: 0,
          }}
        >
          FORMERLY xAI
        </div>
        <div
          style={{
            position: 'absolute',
            left: 38,
            right: 38,
            top: 205,
            height: 180,
            borderTop: `5px solid ${p.a}`,
            borderBottom: `5px solid ${p.b}`,
            transform: `translateX(${interpolate(split, [0, 1], [-580, 0])}px)`,
          }}
        />
        <div
          style={{
            position: 'absolute',
            left: 52,
            right: 52,
            top: 210,
            color: p.text,
            fontSize: 94,
            lineHeight: 0.88,
            fontWeight: 1000,
            letterSpacing: 0,
            textTransform: 'uppercase',
            textShadow: `0 0 30px ${p.b}55`,
          }}
        >
          <div style={{ transform: `translateX(${interpolate(split, [0, 1], [-120, 0])}px)` }}>
            {lines[0] ?? 'xAI'}
          </div>
          <div
            style={{
              color: p.a,
              transform: `translateX(${interpolate(split, [0, 1], [160, 0])}px)`,
            }}
          >
            {lines[1] ?? 'SpaceXAI'}
          </div>
        </div>
        <div
          style={{
            position: 'absolute',
            left: 60,
            top: 470,
            width: 260,
            height: 260,
            borderRadius: 999,
            border: `4px solid ${p.c}`,
            opacity: 0.86,
            transform: `scale(${0.75 + split * 0.55})`,
          }}
        />
        <div
          style={{
            position: 'absolute',
            left: 120,
            top: 530,
            width: 140,
            height: 140,
            borderRadius: 18,
            outline: `5px solid ${p.b}`,
            transform: `rotate(${45 + frame * 0.18}deg)`,
          }}
        />
        <div
          style={{
            position: 'absolute',
            left: 350,
            right: 52,
            top: 500,
            color: 'rgba(255,255,255,0.86)',
            fontSize: 35,
            lineHeight: 1.18,
            fontWeight: 780,
          }}
        >
          {shortText(page.normalizedText.subheadline, 132)}
        </div>
      </div>
    </AbsoluteFill>
  );
};

const ControlRoom: React.FC<{ page: PageModel; progress: number }> = ({
  page,
  progress,
}) => {
  const frame = useCurrentFrame();
  const p = paletteFor('control_room');
  const lines = splitHeadline(page.normalizedText.headline);
  const reveal = ease(frame, [0, 28]);

  return (
    <AbsoluteFill>
      <BackgroundField mode="control_room" progress={progress} />
      <div
        style={{
          position: 'absolute',
          inset: 54,
          top: 108,
          display: 'grid',
          gridTemplateRows: '180px 1fr 150px',
          gap: 20,
        }}
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 180px',
            gap: 18,
            transform: `translateY(${(1 - reveal) * 34}px)`,
            opacity: reveal,
          }}
        >
          <div
            style={{
              borderLeft: `6px solid ${p.a}`,
              paddingLeft: 18,
              color: p.text,
              fontSize: 58,
              lineHeight: 0.98,
              fontWeight: 950,
              textTransform: 'uppercase',
            }}
          >
            {lines.map((line) => (
              <div key={line}>{line}</div>
            ))}
          </div>
          <div
            style={{
              border: `2px solid ${p.a}88`,
              color: p.a,
              display: 'grid',
              placeItems: 'center',
              fontSize: 58,
              fontWeight: 1000,
              boxShadow: `0 0 34px ${p.a}2c inset`,
            }}
          >
            LIVE
          </div>
        </div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1.2fr 0.8fr',
            gap: 18,
          }}
        >
          <div
            style={{
              position: 'relative',
              border: '1px solid rgba(255,255,255,0.22)',
              padding: 24,
              overflow: 'hidden',
              background: 'rgba(255,255,255,0.045)',
            }}
          >
            {Array.from({ length: 9 }).map((_, i) => (
              <div
                key={i}
                style={{
                  height: 16 + ((i * 17) % 54),
                  width: `${34 + ((i * 19) % 52)}%`,
                  marginBottom: 16,
                  background: i === 3 ? p.c : i % 2 ? p.a : 'rgba(255,255,255,0.25)',
                  transform: `translateX(${interpolate(reveal, [0, 1], [-180 - i * 20, 0])}px)`,
                  opacity: 0.28 + (i === 3 ? 0.6 : 0.2),
                }}
              />
            ))}
            <div
              style={{
                position: 'absolute',
                left: 22,
                bottom: 22,
                color: 'rgba(255,255,255,0.84)',
                fontSize: 30,
                lineHeight: 1.18,
                fontWeight: 760,
              }}
            >
              {shortText(page.normalizedText.subheadline, 105)}
            </div>
          </div>
          <div
            style={{
              border: `2px solid ${p.b}55`,
              display: 'grid',
              gridTemplateRows: '1fr 1fr 1fr',
              gap: 12,
              padding: 18,
            }}
          >
            {page.normalizedText.supportingPoints.slice(0, 3).map((point, i) => (
              <div
                key={point}
                style={{
                  background: i === 0 ? `${p.a}22` : 'rgba(255,255,255,0.06)',
                  color: p.text,
                  padding: 16,
                  fontSize: 24,
                  fontWeight: 850,
                  lineHeight: 1.08,
                  transform: `translateX(${interpolate(frame, [8 + i * 8, 28 + i * 8], [90, 0], {
                    extrapolateLeft: 'clamp',
                    extrapolateRight: 'clamp',
                    easing: Easing.bezier(0.16, 1, 0.3, 1),
                  })}px)`,
                }}
              >
                {point}
              </div>
            ))}
          </div>
        </div>
        <div
          style={{
            color: p.a,
            fontSize: 23,
            fontWeight: 900,
            display: 'flex',
            justifyContent: 'space-between',
            textTransform: 'uppercase',
          }}
        >
          <span>Compute partnership signal</span>
          <span>{Math.round(progress * 100)}%</span>
        </div>
      </div>
    </AbsoluteFill>
  );
};

const MergerFlow: React.FC<{ page: PageModel; progress: number }> = ({
  page,
  progress,
}) => {
  const frame = useCurrentFrame();
  const p = paletteFor('merger_flow');
  const reveal = ease(frame, [0, 34]);
  const join = ease(frame, [28, 66]);
  const lines = splitHeadline(page.normalizedText.headline);

  return (
    <AbsoluteFill>
      <BackgroundField mode="merger_flow" progress={progress} />
      <div
        style={{
          position: 'absolute',
          left: 62,
          right: 62,
          top: 142,
          bottom: 136,
        }}
      >
        <div
          style={{
            color: p.text,
            fontSize: 64,
            lineHeight: 0.98,
            fontWeight: 970,
            textTransform: 'uppercase',
            opacity: reveal,
          }}
        >
          {lines.map((line) => (
            <div key={line}>{line}</div>
          ))}
        </div>
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: 260,
            height: 340,
          }}
        >
          <div
            style={{
              position: 'absolute',
              left: interpolate(join, [0, 1], [0, 170]),
              top: 70,
              width: 220,
              height: 220,
              borderRadius: 28,
              border: `4px solid ${p.b}`,
              display: 'grid',
              placeItems: 'center',
              color: p.b,
              fontSize: 48,
              fontWeight: 1000,
              background: 'rgba(255,255,255,0.04)',
            }}
          >
            xAI
          </div>
          <div
            style={{
              position: 'absolute',
              right: interpolate(join, [0, 1], [0, 150]),
              top: 30,
              width: 260,
              height: 260,
              borderRadius: 999,
              border: `4px solid ${p.a}`,
              display: 'grid',
              placeItems: 'center',
              color: p.a,
              fontSize: 42,
              fontWeight: 1000,
              background: 'rgba(255,255,255,0.04)',
            }}
          >
            SpaceX
          </div>
          <div
            style={{
              position: 'absolute',
              left: 250,
              right: 250,
              top: 160,
              height: 5,
              background: `linear-gradient(90deg, ${p.b}, ${p.a})`,
              transform: `scaleX(${join})`,
              transformOrigin: 'center',
              boxShadow: `0 0 28px ${p.a}77`,
            }}
          />
          <div
            style={{
              position: 'absolute',
              left: 190,
              right: 190,
              top: 270,
              color: p.c,
              fontSize: 46,
              fontWeight: 1000,
              textAlign: 'center',
              opacity: join,
              transform: `translateY(${(1 - join) * 30}px)`,
            }}
          >
            SpaceXAI
          </div>
        </div>
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 18,
            color: 'rgba(255,255,255,0.84)',
            fontSize: 32,
            lineHeight: 1.22,
            fontWeight: 760,
          }}
        >
          {shortText(page.normalizedText.subheadline, 145)}
        </div>
      </div>
    </AbsoluteFill>
  );
};

const EvidenceBoard: React.FC<{ page: PageModel; progress: number }> = ({
  page,
  progress,
}) => {
  const frame = useCurrentFrame();
  const p = paletteFor('evidence_board');
  const lines = splitHeadline(page.normalizedText.headline);

  return (
    <AbsoluteFill>
      <BackgroundField mode="evidence_board" progress={progress} />
      <div
        style={{
          position: 'absolute',
          inset: 48,
          top: 112,
        }}
      >
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            color: p.text,
            fontSize: 68,
            lineHeight: 0.95,
            fontWeight: 970,
            textTransform: 'uppercase',
          }}
        >
          {lines.map((line, i) => (
            <div
              key={line}
              style={{
                transform: `translateX(${interpolate(frame, [i * 8, 28 + i * 8], [-90, 0], {
                  extrapolateLeft: 'clamp',
                  extrapolateRight: 'clamp',
                  easing: Easing.bezier(0.16, 1, 0.3, 1),
                })}px)`,
                color: i === 1 ? p.a : p.text,
              }}
            >
              {line}
            </div>
          ))}
        </div>
        {page.normalizedText.supportingPoints.slice(0, 3).map((point, i) => {
          const enter = ease(frame, [18 + i * 12, 48 + i * 12]);
          return (
            <div
              key={point}
              style={{
                position: 'absolute',
                left: i === 1 ? 72 : i === 2 ? 24 : 0,
                right: i === 0 ? 74 : i === 2 ? 34 : 0,
                top: 250 + i * 128,
                padding: 22,
                background: i === 0 ? `${p.a}1f` : 'rgba(255,255,255,0.055)',
                outline: `2px solid ${i === 0 ? p.a : 'rgba(255,255,255,0.18)'}`,
                color: p.text,
                fontSize: 31,
                lineHeight: 1.08,
                fontWeight: 860,
                transform: `rotate(${[-2.2, 1.4, -0.8][i]}deg) translateY(${(1 - enter) * 34}px)`,
                opacity: enter,
              }}
            >
              <span style={{ color: p.c, marginRight: 12 }}>EVIDENCE {i + 1}</span>
              {point}
            </div>
          );
        })}
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 26,
            color: 'rgba(255,247,237,0.84)',
            fontSize: 30,
            lineHeight: 1.2,
            fontWeight: 740,
          }}
        >
          {shortText(page.normalizedText.subheadline, 142)}
        </div>
      </div>
    </AbsoluteFill>
  );
};

const CenterShift: React.FC<{ page: PageModel; progress: number }> = ({
  page,
  progress,
}) => {
  const frame = useCurrentFrame();
  const p = paletteFor('center_shift');
  const lines = splitHeadline(page.normalizedText.headline);
  const shift = ease(frame, [8, 52]);

  return (
    <AbsoluteFill>
      <BackgroundField mode="center_shift" progress={progress} />
      <div
        style={{
          position: 'absolute',
          inset: 0,
        }}
      >
        <div
          style={{
            position: 'absolute',
            left: 92,
            top: 180,
            width: 230,
            height: 230,
            borderRadius: 999,
            border: `3px solid ${p.b}`,
            opacity: 1 - shift * 0.35,
            transform: `scale(${1 - shift * 0.32})`,
          }}
        />
        <div
          style={{
            position: 'absolute',
            left: 402,
            top: 345,
            width: 310,
            height: 310,
            borderRadius: 999,
            border: `6px solid ${p.a}`,
            boxShadow: `0 0 ${40 + pulse(frame, 12, 26)}px ${p.a}77`,
            transform: `scale(${0.72 + shift * 0.46})`,
          }}
        />
        <div
          style={{
            position: 'absolute',
            left: 72,
            right: 72,
            top: 130,
            color: p.text,
            fontSize: 62,
            lineHeight: 0.97,
            fontWeight: 980,
            textTransform: 'uppercase',
          }}
        >
          <div>{lines[0] ?? ''}</div>
          <div style={{ color: p.a, fontSize: 74 }}>{lines[1] ?? ''}</div>
        </div>
        <div
          style={{
            position: 'absolute',
            left: 72,
            right: 72,
            bottom: 200,
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 18,
          }}
        >
          <div
            style={{
              color: p.b,
              fontSize: 28,
              fontWeight: 900,
              borderBottom: `4px solid ${p.b}`,
              paddingBottom: 14,
              opacity: 0.72,
            }}
          >
            BEFORE: mảnh ghép
          </div>
          <div
            style={{
              color: p.a,
              fontSize: 34,
              fontWeight: 1000,
              borderBottom: `5px solid ${p.a}`,
              paddingBottom: 14,
              transform: `translateY(${(1 - shift) * 28}px)`,
            }}
          >
            NOW: trung tâm
          </div>
        </div>
        <div
          style={{
            position: 'absolute',
            left: 72,
            right: 72,
            bottom: 100,
            color: 'rgba(255,255,255,0.82)',
            fontSize: 29,
            lineHeight: 1.2,
            fontWeight: 760,
          }}
        >
          {shortText(page.normalizedText.subheadline, 132)}
        </div>
      </div>
    </AbsoluteFill>
  );
};

const TruthStamp: React.FC<{ page: PageModel; progress: number }> = ({
  page,
  progress,
}) => {
  const frame = useCurrentFrame();
  const p = paletteFor('truth_stamp');
  const lines = splitHeadline(page.normalizedText.headline);
  const stamp = ease(frame, [24, 42]);

  return (
    <AbsoluteFill>
      <BackgroundField mode="truth_stamp" progress={progress} />
      <div
        style={{
          position: 'absolute',
          left: 52,
          right: 52,
          top: 130,
          bottom: 126,
        }}
      >
        <div
          style={{
            color: p.text,
            fontSize: 70,
            lineHeight: 0.94,
            fontWeight: 980,
            textTransform: 'uppercase',
          }}
        >
          {lines.map((line) => (
            <div key={line}>{line}</div>
          ))}
        </div>
        <div
          style={{
            position: 'absolute',
            top: 250,
            left: 0,
            right: 0,
            height: 260,
            border: `2px dashed ${p.a}99`,
            background: 'rgba(255,255,255,0.04)',
            padding: 26,
            color: 'rgba(255,255,255,0.84)',
            fontSize: 31,
            lineHeight: 1.18,
            fontWeight: 760,
          }}
        >
          {shortText(page.normalizedText.subheadline, 160)}
        </div>
        <div
          style={{
            position: 'absolute',
            right: 18,
            top: 384,
            width: 280,
            height: 120,
            border: `7px solid ${p.b}`,
            color: p.b,
            display: 'grid',
            placeItems: 'center',
            fontSize: 42,
            fontWeight: 1000,
            transform: `rotate(-9deg) scale(${0.4 + stamp * 0.6})`,
            opacity: stamp,
            boxShadow: `0 0 22px ${p.b}55`,
          }}
        >
          FITS REALITY
        </div>
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 20,
            display: 'grid',
            gap: 12,
          }}
        >
          {page.normalizedText.supportingPoints.slice(0, 3).map((point, i) => (
            <div
              key={point}
              style={{
                color: p.text,
                fontSize: 28,
                fontWeight: 860,
                padding: '12px 16px',
                background: i === 0 ? `${p.a}1f` : 'rgba(255,255,255,0.055)',
                transform: `translateX(${interpolate(frame, [38 + i * 7, 58 + i * 7], [-70, 0], {
                  extrapolateLeft: 'clamp',
                  extrapolateRight: 'clamp',
                  easing: Easing.bezier(0.16, 1, 0.3, 1),
                })}px)`,
              }}
            >
              {point}
            </div>
          ))}
        </div>
      </div>
    </AbsoluteFill>
  );
};

const AmbitionMatrix: React.FC<{ page: PageModel; progress: number }> = ({
  page,
  progress,
}) => {
  const frame = useCurrentFrame();
  const p = paletteFor('ambition_matrix');
  const lines = splitHeadline(page.normalizedText.headline);

  return (
    <AbsoluteFill>
      <BackgroundField mode="ambition_matrix" progress={progress} />
      <div
        style={{
          position: 'absolute',
          left: 48,
          right: 48,
          top: 118,
          bottom: 126,
        }}
      >
        <div
          style={{
            color: p.text,
            fontSize: 63,
            lineHeight: 0.96,
            fontWeight: 990,
            textTransform: 'uppercase',
          }}
        >
          {lines.map((line, i) => (
            <div key={line} style={{ color: i === 1 ? p.b : p.text }}>
              {line}
            </div>
          ))}
        </div>
        <div
          style={{
            position: 'absolute',
            top: 248,
            left: 0,
            right: 0,
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 14,
          }}
        >
          {['KEEP', 'SCALE', 'INTEGRATE', 'CONTROL'].map((label, i) => {
            const enter = ease(frame, [18 + i * 8, 44 + i * 8]);
            return (
              <div
                key={label}
                style={{
                  height: 156,
                  padding: 18,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  background:
                    i === 0 || i === 2
                      ? `${p.a}22`
                      : 'rgba(255,255,255,0.055)',
                  outline: `2px solid ${i === 3 ? p.b : 'rgba(255,255,255,0.18)'}`,
                  color: p.text,
                  transform: `scale(${0.88 + enter * 0.12})`,
                  opacity: enter,
                }}
              >
                <div style={{ fontSize: 22, fontWeight: 900, color: i === 3 ? p.b : p.a }}>
                  {label}
                </div>
                <div style={{ fontSize: 31, fontWeight: 980, lineHeight: 0.95 }}>
                  {page.normalizedText.supportingPoints[i % page.normalizedText.supportingPoints.length] ?? label}
                </div>
              </div>
            );
          })}
        </div>
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 32,
            color: 'rgba(255,247,237,0.84)',
            fontSize: 30,
            lineHeight: 1.2,
            fontWeight: 760,
          }}
        >
          {shortText(page.normalizedText.subheadline, 142)}
        </div>
      </div>
    </AbsoluteFill>
  );
};

const OrbitalTelemetry: React.FC<{ page: PageModel; progress: number }> = ({
  page,
  progress,
}) => {
  const frame = useCurrentFrame();
  const p = paletteFor('orbital_telemetry');
  const lines = splitHeadline(page.normalizedText.headline);
  const orbit = frame * 0.018;

  return (
    <AbsoluteFill>
      <BackgroundField mode="orbital_telemetry" progress={progress} />
      <div
        style={{
          position: 'absolute',
          inset: 0,
        }}
      >
        <div
          style={{
            position: 'absolute',
            left: 108,
            top: 210,
            width: 500,
            height: 500,
            borderRadius: 999,
            border: `2px solid ${p.a}70`,
            transform: `rotate(${orbit}rad)`,
          }}
        />
        <div
          style={{
            position: 'absolute',
            left: 232,
            top: 334,
            width: 252,
            height: 252,
            borderRadius: 999,
            border: `3px solid ${p.b}`,
            boxShadow: `0 0 42px ${p.b}55`,
          }}
        />
        <div
          style={{
            position: 'absolute',
            left: 334 + Math.cos(orbit * 4) * 238,
            top: 438 + Math.sin(orbit * 4) * 238,
            width: 34,
            height: 34,
            borderRadius: 999,
            background: p.c,
            boxShadow: `0 0 28px ${p.c}`,
          }}
        />
        <div
          style={{
            position: 'absolute',
            left: 56,
            right: 56,
            top: 118,
            color: p.text,
            fontSize: 66,
            lineHeight: 0.96,
            fontWeight: 980,
            textTransform: 'uppercase',
          }}
        >
          {lines.map((line) => (
            <div key={line}>{line}</div>
          ))}
        </div>
        <div
          style={{
            position: 'absolute',
            left: 56,
            right: 56,
            bottom: 178,
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 14,
          }}
        >
          {['ROCKET OPS', 'SAT DATA'].map((label, i) => (
            <div
              key={label}
              style={{
                padding: 18,
                color: p.text,
                background: 'rgba(255,255,255,0.06)',
                outline: `2px solid ${i === 0 ? p.a : p.b}77`,
                fontSize: 28,
                fontWeight: 940,
              }}
            >
              {label}
            </div>
          ))}
        </div>
        <div
          style={{
            position: 'absolute',
            left: 56,
            right: 56,
            bottom: 80,
            color: 'rgba(239,246,255,0.86)',
            fontSize: 29,
            lineHeight: 1.2,
            fontWeight: 760,
          }}
        >
          {shortText(page.normalizedText.subheadline, 132)}
        </div>
      </div>
    </AbsoluteFill>
  );
};

const MarketHeat: React.FC<{ page: PageModel; progress: number }> = ({
  page,
  progress,
}) => {
  const frame = useCurrentFrame();
  const p = paletteFor('market_heat');
  const lines = splitHeadline(page.normalizedText.headline);

  return (
    <AbsoluteFill>
      <BackgroundField mode="market_heat" progress={progress} />
      <div
        style={{
          position: 'absolute',
          left: 46,
          right: 46,
          top: 118,
          bottom: 124,
        }}
      >
        <div
          style={{
            color: p.text,
            fontSize: 73,
            lineHeight: 0.9,
            fontWeight: 1000,
            textTransform: 'uppercase',
            textShadow: `0 0 34px ${p.a}66`,
          }}
        >
          {lines.map((line, i) => (
            <div key={line} style={{ color: i === 1 ? p.a : p.text }}>
              {line}
            </div>
          ))}
        </div>
        <div
          style={{
            position: 'absolute',
            top: 242,
            left: 0,
            right: 0,
            height: 340,
            display: 'grid',
            gridTemplateColumns: 'repeat(4, 1fr)',
            gap: 10,
          }}
        >
          {Array.from({ length: 20 }).map((_, i) => {
            const active = (i + Math.floor(frame / 8)) % 5 === 0;
            return (
              <div
                key={i}
                style={{
                  background: active
                    ? `linear-gradient(180deg, ${p.a}, ${p.b})`
                    : 'rgba(255,255,255,0.075)',
                  opacity: active ? 1 : 0.45 + ((i % 4) * 0.08),
                  transform: `scale(${active ? 1.05 : 1})`,
                }}
              />
            );
          })}
        </div>
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 118,
            color: p.c,
            fontSize: 36,
            fontWeight: 1000,
            textTransform: 'uppercase',
          }}
        >
          Big players. Bigger bets.
        </div>
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 30,
            color: 'rgba(255,241,242,0.86)',
            fontSize: 29,
            lineHeight: 1.2,
            fontWeight: 760,
          }}
        >
          {shortText(page.normalizedText.subheadline, 136)}
        </div>
      </div>
    </AbsoluteFill>
  );
};

const FutureSpace: React.FC<{ page: PageModel; progress: number }> = ({
  page,
  progress,
}) => {
  const frame = useCurrentFrame();
  const p = paletteFor('future_space');
  const lines = splitHeadline(page.normalizedText.headline);
  const reveal = ease(frame, [10, 54]);

  return (
    <AbsoluteFill>
      <BackgroundField mode="future_space" progress={progress} />
      <div
        style={{
          position: 'absolute',
          left: 54,
          right: 54,
          top: 120,
          bottom: 120,
        }}
      >
        <div
          style={{
            position: 'absolute',
            left: 110,
            top: 250,
            width: 360,
            height: 360,
            borderRadius: 999,
            background: `radial-gradient(circle, ${p.a}33 0%, ${p.b}22 34%, transparent 65%)`,
            transform: `scale(${0.8 + reveal * 0.42})`,
            boxShadow: `0 0 70px ${p.a}44`,
          }}
        />
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: 0,
            color: p.text,
            fontSize: 70,
            lineHeight: 0.94,
            fontWeight: 1000,
            textTransform: 'uppercase',
            textAlign: 'left',
          }}
        >
          {lines.map((line, i) => (
            <div key={line} style={{ color: i === 1 ? p.a : p.text }}>
              {line}
            </div>
          ))}
        </div>
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 152,
            color: p.c,
            fontSize: 34,
            fontWeight: 960,
            textTransform: 'uppercase',
            opacity: reveal,
          }}
        >
          Watch the orbit change.
        </div>
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 42,
            color: 'rgba(248,251,255,0.86)',
            fontSize: 30,
            lineHeight: 1.22,
            fontWeight: 760,
          }}
        >
          {shortText(page.normalizedText.subheadline, 145)}
        </div>
      </div>
    </AbsoluteFill>
  );
};

const PageRenderer: React.FC<{
  page: PageModel;
  segment?: AudioSegment;
  timeline: TimelineProps;
  index: number;
}> = ({ page, segment, timeline, index }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const durationFrames = Math.max(1, msToFrames(page.durationMs, fps));
  const progress = clamp(frame / durationFrames);
  const mode = selectMode(page, index);

  let content: React.ReactNode;
  if (mode === 'name_break') {
    content = <NameBreak page={page} progress={progress} />;
  } else if (mode === 'control_room') {
    content = <ControlRoom page={page} progress={progress} />;
  } else if (mode === 'merger_flow') {
    content = <MergerFlow page={page} progress={progress} />;
  } else if (mode === 'evidence_board') {
    content = <EvidenceBoard page={page} progress={progress} />;
  } else if (mode === 'center_shift') {
    content = <CenterShift page={page} progress={progress} />;
  } else if (mode === 'truth_stamp') {
    content = <TruthStamp page={page} progress={progress} />;
  } else if (mode === 'ambition_matrix') {
    content = <AmbitionMatrix page={page} progress={progress} />;
  } else if (mode === 'orbital_telemetry') {
    content = <OrbitalTelemetry page={page} progress={progress} />;
  } else if (mode === 'market_heat') {
    content = <MarketHeat page={page} progress={progress} />;
  } else {
    content = <FutureSpace page={page} progress={progress} />;
  }

  const exit = ease(frame, [durationFrames - 18, durationFrames], [1, 0]);
  const flash =
    page.transitionHint?.includes('signal') || page.transitionHint?.includes('punch')
      ? interpolate(frame, [0, 5, 10], [0.35, 0, 0], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
        })
      : 0;

  return (
    <AbsoluteFill
      style={{
        opacity: exit,
        fontFamily: '"Arial", "Segoe UI", sans-serif',
        overflow: 'hidden',
      }}
    >
      {content}
      <SourceBug props={timeline} page={page} />
      <CaptionRail page={page} segment={segment} />
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: '#fff',
          opacity: flash,
          pointerEvents: 'none',
        }}
      />
    </AbsoluteFill>
  );
};

export const DailyAiNewsDynamicV6: React.FC<TimelineProps> = (props) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const segments = props.scenes?.length ? props.scenes : props.audio.segments;
  const pages = buildPages(props);
  const totalMs =
    props.renderPlan?.video.totalDurationMs ??
    props.totalDurationMs ??
    Math.max(...segments.map(getSegmentEndMs), 1);

  const bgm = props.audio.backgroundMusic;
  const bgmRecord = bgm as unknown as Record<string, unknown>;
  const bgmSrc = toSrc(bgm.webSrc ?? bgm.file);
  const volumeWhenVoiceDb = readNumber(bgmRecord.volumeWhenVoiceDb, readNumber(bgmRecord.duck_under_voice_db, -24));
  const volumeWhenNoVoiceDb = readNumber(bgmRecord.volumeWhenNoVoiceDb, readNumber(bgmRecord.recommended_volume_db, -22));
  const fadeInMs = readNumber(bgmRecord.fadeInMs, 700);
  const fadeOutMs = readNumber(bgmRecord.fadeOutMs, 900);

  const cues = pages.flatMap((page) => page.audioCues ?? []);
  const currentPage =
    pages.find((page) => {
      const ms = (frame / fps) * 1000;
      return ms >= page.startMs && ms < page.endMs;
    }) ?? pages[0];

  return (
    <AbsoluteFill
      style={{
        backgroundColor: '#02030a',
        color: '#fff',
        fontFamily: '"Arial", "Segoe UI", sans-serif',
      }}
    >
      {bgmSrc ? (
        <Audio
          src={bgmSrc}
          loop
          loopVolumeCurveBehavior="extend"
          volume={(f) => {
            const ms = (f / fps) * 1000;
            const inVoice = segments.some(
              (segment) => ms >= segment.startMs && ms < getSegmentEndMs(segment),
            );
            const fadeIn = interpolate(ms, [0, fadeInMs], [0, 1], {
              extrapolateLeft: 'clamp',
              extrapolateRight: 'clamp',
              easing: Easing.bezier(0.16, 1, 0.3, 1),
            });
            const fadeOut = interpolate(ms, [Math.max(0, totalMs - fadeOutMs), totalMs], [1, 0], {
              extrapolateLeft: 'clamp',
              extrapolateRight: 'clamp',
              easing: Easing.bezier(0.42, 0, 1, 1),
            });
            return dbToLinear(inVoice ? volumeWhenVoiceDb : volumeWhenNoVoiceDb) * fadeIn * fadeOut;
          }}
        />
      ) : null}

      {segments.map((segment, index) => {
        const src = toSrc(segment.voice?.file ?? segment.webSrc ?? segment.ttsPath);
        if (!src) return null;
        const start = msToFrames(segment.startMs, fps);
        const duration = Math.max(1, msToFrames(segment.voice?.durationMs ?? segment.durationMs ?? getSegmentEndMs(segment) - segment.startMs, fps));

        return (
          <Sequence
            key={`${getSegmentId(segment, index)}-voice`}
            from={start}
            durationInFrames={duration}
            premountFor={fps}
          >
            <Audio
              src={src}
              volume={(f) => {
                const fadeIn = interpolate(f, [0, Math.min(8, duration)], [0, 1], {
                  extrapolateLeft: 'clamp',
                  extrapolateRight: 'clamp',
                });
                const fadeOut = interpolate(f, [Math.max(0, duration - 8), duration], [1, 0], {
                  extrapolateLeft: 'clamp',
                  extrapolateRight: 'clamp',
                });
                return Math.min(fadeIn, fadeOut);
              }}
            />
          </Sequence>
        );
      })}

      {cues.map((cue, index) => {
        const src = toSrc(cue.file);
        if (!src) return null;
        return (
          <Sequence
            key={`${cue.cueId}-${index}`}
            from={msToFrames(cue.atMs, fps)}
            durationInFrames={msToFrames(2200, fps)}
            premountFor={Math.round(fps * 0.5)}
          >
            <Audio src={src} volume={dbToLinear(cue.volumeDb)} />
          </Sequence>
        );
      })}

      {pages.map((page, index) => {
        const start = msToFrames(page.startMs, fps);
        const duration = Math.max(1, msToFrames(page.durationMs, fps));
        return (
          <Sequence
            key={`${page.pageId}-${index}`}
            from={start}
            durationInFrames={duration}
            premountFor={Math.round(fps * 0.75)}
          >
            <PageRenderer
              page={page}
              segment={findSegment(segments, page)}
              timeline={props}
              index={index}
            />
          </Sequence>
        );
      })}

      <div
        style={{
          position: 'absolute',
          left: 0,
          bottom: 0,
          height: 5,
          width: `${clamp(frame / Math.max(1, durationInFrames)) * 100}%`,
          background: currentPage
            ? paletteFor(selectMode(currentPage, pages.indexOf(currentPage))).a
            : '#ffffff',
          boxShadow: currentPage
            ? `0 0 18px ${paletteFor(selectMode(currentPage, pages.indexOf(currentPage))).a}`
            : 'none',
        }}
      />
    </AbsoluteFill>
  );
};
