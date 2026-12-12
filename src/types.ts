export type Language = 'bn' | 'en';

export type MotionMode = 'live-reveal' | 'boomerang' | 'smooth-loop' | 'cinemagraph';

export type FrameStyle = 'full' | 'polaroid' | 'cinema';

export type ColorFilterId =
  | 'none'
  | 'kodak-warm'
  | 'fuji-crisp'
  | 'noir'
  | 'moody-dusk'
  | 'vivid';

export type AspectRatioId = '9:16' | '4:5' | '1:1';

export type ExportResolution = '720p' | '1080p';

export type DemoSceneId = 'rain-neon' | 'sunset-ocean' | 'vinyl-coffee';

export interface VideoSource {
  id: string;
  name: string;
  kind: 'uploaded' | 'procedural';
  url?: string;
  demoId?: DemoSceneId;
  duration: number;
  width: number;
  height: number;
  hasAudio: boolean;
}

export interface LivePhotoSettings {
  motionMode: MotionMode;
  frameStyle: FrameStyle;
  colorFilter: ColorFilterId;
  aspectRatio: AspectRatioId;
  trimStart: number;
  trimEnd: number;
  keyTime: number;
  speed: number;
  holdDuration: number; // seconds photo holds still before live reveal
  loopCount: number; // export repeat cycles
  showLiveBadge: boolean;
  caption: string;
  zoom: number;
  includeAudio: boolean;
  exportResolution: ExportResolution;
  brushSize: number;
  brushMode: 'reveal' | 'freeze';
}

export interface SavedCreation {
  id: string;
  title: string;
  thumbnailDataUrl: string;
  createdAt: number;
  motionMode: MotionMode;
  frameStyle: FrameStyle;
  aspectRatio: AspectRatioId;
  durationLabel: string;
}

export interface ExportResult {
  blobUrl: string;
  mimeType: string;
  extension: 'mp4' | 'webm';
  sizeBytes: number;
  durationSec: number;
  width: number;
  height: number;
}
