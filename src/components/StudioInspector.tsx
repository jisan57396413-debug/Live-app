import {
  Bookmark,
  Brush,
  Download,
  Eraser,
  Film,
  Image as ImageIcon,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { t } from '../i18n';
import { saveOrShareFile } from '../utils/nativeDownload';
import {
  AspectRatioId,
  ColorFilterId,
  ExportResult,
  FrameStyle,
  Language,
  LivePhotoSettings,
  MotionMode,
  VideoSource,
} from '../types';

interface StudioInspectorProps {
  lang: Language;
  source: VideoSource;
  settings: LivePhotoSettings;
  isExporting: boolean;
  exportProgress: number;
  exportResult: ExportResult | null;
  exportError: string | null;
  justSaved: boolean;
  onUpdateSettings: (patch: Partial<LivePhotoSettings>) => void;
  onResetMask: (mode: 'freeze-all' | 'live-all') => void;
  onExportVideo: () => void;
  onExportKeyPhoto: () => void;
  onSaveToLibrary: () => void;
}

const MOTION_MODES: MotionMode[] = [
  'live-reveal',
  'boomerang',
  'smooth-loop',
  'cinemagraph',
];

const FRAME_STYLES: FrameStyle[] = ['full', 'polaroid', 'cinema'];
const ASPECT_RATIOS: AspectRatioId[] = ['9:16', '4:5', '1:1'];
const COLOR_FILTERS: ColorFilterId[] = [
  'none',
  'kodak-warm',
  'fuji-crisp',
  'noir',
  'moody-dusk',
  'vivid',
];

const FILTER_SWATCH: Record<ColorFilterId, string> = {
  none: 'bg-zinc-600',
  'kodak-warm': 'bg-amber-500',
  'fuji-crisp': 'bg-emerald-500',
  noir: 'bg-zinc-300',
  'moody-dusk': 'bg-indigo-400',
  vivid: 'bg-rose-500',
};

export function StudioInspector({
  lang,
  source,
  settings,
  isExporting,
  exportProgress,
  exportResult,
  exportError,
  justSaved,
  onUpdateSettings,
  onResetMask,
  onExportVideo,
  onExportKeyPhoto,
  onSaveToLibrary,
}: StudioInspectorProps) {
  const copy = t(lang);

  const audioSupportedForMode =
    source.kind === 'uploaded' &&
    source.hasAudio &&
    (settings.motionMode === 'smooth-loop' || settings.motionMode === 'live-reveal');

  return (
    <aside className="rounded-xl border border-zinc-800 bg-[#111114] divide-y divide-zinc-800/80">
      {/* 1. Motion Mode */}
      <section className="p-5 flex flex-col gap-3">
        <h2 className="font-display text-sm font-semibold text-zinc-100">
          {copy.motionMode}
        </h2>
        <div className="grid grid-cols-2 gap-2">
          {MOTION_MODES.map((mode) => {
            const active = settings.motionMode === mode;
            const info = copy.modes[mode];
            return (
              <button
                key={mode}
                type="button"
                onClick={() => onUpdateSettings({ motionMode: mode })}
                className={`flex flex-col items-start text-left rounded-lg border px-3 py-2.5 transition-colors cursor-pointer ${
                  active
                    ? 'border-rose-500 bg-rose-500/10 text-zinc-50'
                    : 'border-zinc-800 bg-zinc-900/60 text-zinc-300 hover:border-zinc-700 hover:text-zinc-100'
                }`}
              >
                <span className="text-xs font-semibold whitespace-nowrap">{info.label}</span>
                <span className="mt-0.5 text-[11px] leading-snug text-zinc-400 line-clamp-2">
                  {info.desc}
                </span>
              </button>
            );
          })}
        </div>

        {/* Cinemagraph Brush Controls */}
        {settings.motionMode === 'cinemagraph' && (
          <div className="mt-2 pt-3 border-t border-zinc-800/70 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-zinc-300">{copy.brushTools}</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onResetMask('freeze-all')}
                  className="px-2 py-1 text-[11px] font-medium text-zinc-400 hover:text-zinc-100 rounded border border-zinc-800 hover:border-zinc-700 cursor-pointer whitespace-nowrap shrink-0"
                >
                  {copy.brushClear}
                </button>
                <button
                  type="button"
                  onClick={() => onResetMask('live-all')}
                  className="px-2 py-1 text-[11px] font-medium text-zinc-400 hover:text-zinc-100 rounded border border-zinc-800 hover:border-zinc-700 cursor-pointer whitespace-nowrap shrink-0"
                >
                  {copy.brushFull}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onUpdateSettings({ brushMode: 'reveal' })}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium border cursor-pointer whitespace-nowrap ${
                  settings.brushMode === 'reveal'
                    ? 'border-rose-500 bg-rose-500/15 text-rose-200'
                    : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Brush className="h-3.5 w-3.5" />
                <span>{copy.brushReveal}</span>
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({ brushMode: 'freeze' })}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium border cursor-pointer whitespace-nowrap ${
                  settings.brushMode === 'freeze'
                    ? 'border-zinc-200 bg-zinc-800 text-zinc-100'
                    : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Eraser className="h-3.5 w-3.5" />
                <span>{copy.brushFreeze}</span>
              </button>
            </div>

            <label className="flex items-center justify-between gap-3 text-xs text-zinc-400">
              <span className="whitespace-nowrap shrink-0">{copy.brushSize}</span>
              <div className="flex items-center gap-2 flex-1 max-w-[180px]">
                <input
                  type="range"
                  min={12}
                  max={80}
                  step={2}
                  value={settings.brushSize}
                  onChange={(e) => onUpdateSettings({ brushSize: Number(e.target.value) })}
                  className="studio-slider w-full"
                />
                <span className="font-mono-tabular text-[11px] text-zinc-300 w-8 text-right">
                  {settings.brushSize}
                </span>
              </div>
            </label>
          </div>
        )}
      </section>

      {/* 2. Photo Frame & Canvas Ratio */}
      <section className="p-5 flex flex-col gap-3.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-sm font-semibold text-zinc-100">
            {copy.frameStyle}
          </h2>
          <div className="flex items-center gap-1 bg-zinc-900 p-0.5 rounded-lg border border-zinc-800">
            {ASPECT_RATIOS.map((ratio) => (
              <button
                key={ratio}
                type="button"
                onClick={() => onUpdateSettings({ aspectRatio: ratio })}
                className={`px-2 py-1 text-[11px] font-mono-tabular font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  settings.aspectRatio === ratio
                    ? 'bg-zinc-100 text-zinc-950'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {ratio}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {FRAME_STYLES.map((frame) => {
            const active = settings.frameStyle === frame;
            return (
              <button
                key={frame}
                type="button"
                onClick={() => onUpdateSettings({ frameStyle: frame })}
                className={`rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap truncate ${
                  active
                    ? 'border-rose-500 bg-rose-500/10 text-zinc-50'
                    : 'border-zinc-800 bg-zinc-900/60 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                }`}
              >
                {copy.frames[frame]}
              </button>
            );
          })}
        </div>

        {(settings.frameStyle === 'polaroid' || settings.frameStyle === 'cinema') && (
          <input
            type="text"
            maxLength={42}
            value={settings.caption}
            onChange={(e) => onUpdateSettings({ caption: e.target.value })}
            placeholder={copy.captionPlaceholder}
            className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none"
          />
        )}

        <label className="flex items-center justify-between text-xs text-zinc-300 cursor-pointer pt-0.5">
          <span>{copy.showLiveBadge}</span>
          <input
            type="checkbox"
            checked={settings.showLiveBadge}
            onChange={(e) => onUpdateSettings({ showLiveBadge: e.target.checked })}
            className="h-4 w-4 accent-rose-600 rounded cursor-pointer"
          />
        </label>
      </section>

      {/* 3. Color Tone & Timing */}
      <section className="p-5 flex flex-col gap-3.5">
        <h2 className="font-display text-sm font-semibold text-zinc-100">
          {copy.colorLook}
        </h2>

        <div className="grid grid-cols-3 gap-2">
          {COLOR_FILTERS.map((f) => {
            const active = settings.colorFilter === f;
            return (
              <button
                key={f}
                type="button"
                onClick={() => onUpdateSettings({ colorFilter: f })}
                className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap truncate ${
                  active
                    ? 'border-zinc-200 bg-zinc-800 text-zinc-50'
                    : 'border-zinc-800 bg-zinc-900/50 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <span className={`h-2.5 w-2.5 rounded-full shrink-0 ${FILTER_SWATCH[f]}`} />
                <span className="truncate">{copy.filters[f]}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-col gap-2.5 pt-1">
          <label className="flex items-center justify-between gap-3 text-xs text-zinc-400">
            <span className="whitespace-nowrap shrink-0">{copy.speedLabel}</span>
            <div className="flex items-center gap-2 flex-1 max-w-[180px]">
              <input
                type="range"
                min={0.5}
                max={2.0}
                step={0.1}
                value={settings.speed}
                onChange={(e) => onUpdateSettings({ speed: parseFloat(e.target.value) })}
                className="studio-slider w-full"
              />
              <span className="font-mono-tabular text-[11px] text-zinc-200 w-9 text-right">
                {settings.speed.toFixed(1)}x
              </span>
            </div>
          </label>

          {settings.motionMode === 'live-reveal' && (
            <label className="flex items-center justify-between gap-3 text-xs text-zinc-400">
              <span className="whitespace-nowrap shrink-0">{copy.holdLabel}</span>
              <div className="flex items-center gap-2 flex-1 max-w-[180px]">
                <input
                  type="range"
                  min={0.2}
                  max={1.5}
                  step={0.1}
                  value={settings.holdDuration}
                  onChange={(e) => onUpdateSettings({ holdDuration: parseFloat(e.target.value) })}
                  className="studio-slider w-full"
                />
                <span className="font-mono-tabular text-[11px] text-zinc-200 w-9 text-right">
                  {settings.holdDuration.toFixed(1)}s
                </span>
              </div>
            </label>
          )}

          <label className="flex items-center justify-between gap-3 text-xs text-zinc-400">
            <span className="whitespace-nowrap shrink-0">{copy.zoomLabel}</span>
            <div className="flex items-center gap-2 flex-1 max-w-[180px]">
              <input
                type="range"
                min={1.0}
                max={1.5}
                step={0.05}
                value={settings.zoom}
                onChange={(e) => onUpdateSettings({ zoom: parseFloat(e.target.value) })}
                className="studio-slider w-full"
              />
              <span className="font-mono-tabular text-[11px] text-zinc-200 w-9 text-right">
                {Math.round(settings.zoom * 100)}%
              </span>
            </div>
          </label>

          <label className="flex items-center justify-between gap-3 text-xs text-zinc-400">
            <span className="whitespace-nowrap shrink-0">{copy.repeatLabel}</span>
            <div className="flex items-center gap-1.5">
              {[1, 2, 3].map((count) => (
                <button
                  key={count}
                  type="button"
                  onClick={() => onUpdateSettings({ loopCount: count })}
                  className={`px-2.5 py-1 rounded text-[11px] font-mono-tabular font-medium border cursor-pointer ${
                    settings.loopCount === count
                      ? 'border-rose-500 bg-rose-500/15 text-rose-200'
                      : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {count}x
                </button>
              ))}
            </div>
          </label>
        </div>
      </section>

      {/* 4. TikTok Export */}
      <section className="p-5 flex flex-col gap-3.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-sm font-semibold text-zinc-100">
            {copy.exportSection}
          </h2>
          <div className="flex items-center gap-1 bg-zinc-900 p-0.5 rounded-lg border border-zinc-800">
            {(['720p', '1080p'] as const).map((res) => (
              <button
                key={res}
                type="button"
                onClick={() => onUpdateSettings({ exportResolution: res })}
                className={`px-2 py-1 text-[11px] font-mono-tabular font-medium rounded-md cursor-pointer ${
                  settings.exportResolution === res
                    ? 'bg-zinc-100 text-zinc-950'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {res}
              </button>
            ))}
          </div>
        </div>

        {audioSupportedForMode && (
          <label className="flex items-center justify-between text-xs text-zinc-300 cursor-pointer">
            <span className="inline-flex items-center gap-2">
              {settings.includeAudio ? (
                <Volume2 className="h-3.5 w-3.5 text-rose-400" />
              ) : (
                <VolumeX className="h-3.5 w-3.5 text-zinc-500" />
              )}
              <span>{copy.keepAudio}</span>
            </span>
            <input
              type="checkbox"
              checked={settings.includeAudio}
              onChange={(e) => onUpdateSettings({ includeAudio: e.target.checked })}
              className="h-4 w-4 accent-rose-600 rounded cursor-pointer"
            />
          </label>
        )}

        <div className="flex flex-col gap-2">
          <button
            type="button"
            disabled={isExporting}
            onClick={onExportVideo}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-500 disabled:opacity-60 disabled:cursor-not-allowed transition-all cursor-pointer whitespace-nowrap"
          >
            <Film className="h-4 w-4 shrink-0" />
            <span>
              {isExporting ? `${copy.exporting} ${exportProgress}%` : copy.exportVideoBtn}
            </span>
          </button>

          {isExporting && (
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
              <div
                className="h-full bg-rose-500 transition-all duration-150"
                style={{ width: `${exportProgress}%` }}
              />
            </div>
          )}

          <button
            type="button"
            disabled={isExporting}
            onClick={onExportKeyPhoto}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900 px-4 py-2 text-xs font-medium text-zinc-200 hover:border-zinc-700 hover:bg-zinc-800 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            <ImageIcon className="h-3.5 w-3.5 shrink-0" />
            <span>{copy.exportPhotoBtn}</span>
          </button>
        </div>

        {exportError && (
          <p className="text-xs text-rose-400">{exportError}</p>
        )}

        {exportResult && !isExporting && (
          <div className="pt-3 border-t border-zinc-800 flex flex-col gap-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-emerald-400">{copy.downloadReady}</span>
              <span className="font-mono-tabular text-zinc-400">
                {exportResult.extension.toUpperCase()} · {exportResult.durationSec.toFixed(1)}s ·{' '}
                {(exportResult.sizeBytes / (1024 * 1024)).toFixed(1)} MB
              </span>
            </div>

            <div className="overflow-hidden rounded-lg border border-zinc-800 bg-black">
              <video
                src={exportResult.blobUrl}
                controls
                loop
                playsInline
                muted
                className="max-h-56 w-full object-contain"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  void saveOrShareFile({
                    fileName: `liveframe-tiktok.${exportResult.extension}`,
                    blobUrl: exportResult.blobUrl,
                    title: settings.caption.trim() || source.name,
                  });
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-zinc-100 px-3 py-2 text-xs font-semibold text-zinc-950 hover:bg-white transition-colors cursor-pointer whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5 shrink-0" />
                <span>{copy.downloadVideo}</span>
              </button>
              <button
                type="button"
                onClick={onSaveToLibrary}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-100 hover:bg-zinc-800 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Bookmark className="h-3.5 w-3.5 shrink-0" />
                <span>{justSaved ? copy.savedToast : copy.saveToGallery}</span>
              </button>
            </div>
          </div>
        )}
      </section>
    </aside>
  );
}
