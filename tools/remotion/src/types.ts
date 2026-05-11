export type SfxItem = {
  type: string;
  path?: string;
  webSrc: string;
  atMs: number;
  volumeDb: number;
};

export type CaptionPhrase = {
  phraseIndex: number;
  text: string;
  lines: string[];
  startMs: number;
  endMs: number;
  wordCount?: number;
  lineCount?: number;
  charCount?: number;
};

export type SegmentVisual = {
  component?: string;
  backgroundStyle?: string;
  animationPreset?: string;
  headlineText?: string;
  bodyText?: string;
  visualRole?: string;
  importance?: string;
  supportingPoints?: string[];
  keyStat?: string;
  quoteText?: string;
  motionEnergy?: string;
  transitionHint?: string;
};

export type PageVisual = {
  pageId: string;
  sourceSceneId: string;
  pageType: string;
  durationMs: number;
  startMs?: number;
  endMs?: number;
  visual: SegmentVisual;
};

export type AudioSegment = {
  id?: string;
  sceneId?: string;
  text?: string;
  spokenText?: string;
  screenText?: string;
  ttsPath?: string;
  webSrc?: string;
  startMs: number;
  endMs?: number;
  durationMs?: number;
  pauseAfterMs: number;
  needHighlight?: boolean;
  captionMode?: string;
  captions?:
    | CaptionPhrase[]
    | {
        captionFile?: string;
        subtitleFile?: string;
        mode?: string;
        phraseCount?: number;
      };
  sfx?: SfxItem[];
  audio?: {
    sceneSelection?: string;
    highlightSfx?: Array<Record<string, unknown>>;
    ambience?: Record<string, unknown> | null;
  };
  sceneType?: string;
  headlineText?: string;
  bodyText?: string;
  visual?: SegmentVisual;
  pageVisuals?: PageVisual[];
  voice?: {
    file?: string;
    subtitleFile?: string;
    durationMs?: number;
  };
};

export type BeatWindow = {
  startOffsetMs: number;
  endOffsetMs: number;
};

export type CaptionGroup = {
  groupId: string;
  sceneId: string;
  captionFile?: string;
  subtitleFile?: string;
  mode: string;
  phraseIndex: number;
  startMs: number;
  durationMs: number;
};

export type AudioCue = {
  cueId: string;
  type: string;
  assetId?: string;
  file?: string;
  webSrc?: string;
  atMs: number;
  volumeDb: number;
  reason: string;
};

export type RenderPlanPage = {
  pageId: string;
  sourceSceneId: string;
  pageType: string;
  durationMs: number;
  startMs: number;
  endMs: number;
  durationHintMs?: number;
  timingWeight?: number;
  narrativeRole?: string;
  motionEnergy: string;
  transitionHint?: string;
  transition?: {
    hint: string;
    preset: string;
    durationMs: number;
    startOffsetMs: number;
  };
  beats: {
    activation: BeatWindow;
    primaryReveal: BeatWindow;
    supportBeat: BeatWindow;
    meaningBeat: BeatWindow;
    exitPrep: BeatWindow;
  };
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
  mediaStrategy?: string;
  mediaAsset?: {
    mode?: string;
    resolved?: string;
  };
  factSourceRefs?: Array<Record<string, unknown>>;
  theme?: {
    backgroundStyle?: string;
    motionPreset?: string;
  };
};

export type RenderPlanScene = {
  sceneId: string;
  sceneType?: string;
  startMs: number;
  endMs: number;
  voiceDurationMs: number;
  pauseAfterMs: number;
  pageCount?: number;
  pages: RenderPlanPage[];
};

export type RenderPlan = {
  version: number;
  video: {
    totalDurationMs: number;
    initialOffsetMs?: number;
    endingPadMs?: number;
  };
  scenes: RenderPlanScene[];
  pages: RenderPlanPage[];
};

export type TimelineProps = {
  videoId: string;
  title: string;
  language: string;
  format: string;
  templateId?: string;
  totalDurationMs: number;
  article?: Record<string, unknown>;
  renderPlan?: RenderPlan;
  audio: {
    backgroundMusic: {
      webSrc?: string;
      file?: string;
      volumeWhenVoiceDb: number;
      volumeWhenNoVoiceDb: number;
      fadeInMs: number;
      fadeOutMs: number;
    };
    segments: AudioSegment[];
  };
  scenes?: AudioSegment[];
  output: {
    videoPath: string;
    metadataPath: string;
  };
};
