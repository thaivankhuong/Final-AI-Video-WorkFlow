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
};

export type AudioSegment = {
  id: string;
  text: string;
  ttsPath?: string;
  webSrc: string;
  startMs: number;
  durationMs: number;
  pauseAfterMs: number;
  needHighlight: boolean;
  captionMode?: string;
  captions?: CaptionPhrase[];
  sfx: SfxItem[];
  sceneType?: string;
  headlineText?: string;
  bodyText?: string;
  visual?: SegmentVisual;
};

export type TimelineProps = {
  videoId: string;
  title: string;
  language: string;
  format: string;
  totalDurationMs: number;
  audio: {
    backgroundMusic: {
      webSrc: string;
      volumeWhenVoiceDb: number;
      volumeWhenNoVoiceDb: number;
      fadeInMs: number;
      fadeOutMs: number;
    };
    segments: AudioSegment[];
  };
  output: {
    videoPath: string;
    metadataPath: string;
  };
};
