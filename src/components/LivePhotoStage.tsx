import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Download,
  Hand,
  Pause,
  Play,
  RotateCcw,
  Upload,
} from 'lucide-react';
import { drawProceduralScene } from '../engine/proceduralScenes';
import {
  composeLiveFrame,
  createScratchBuffers,
  getApertureRect,
} from '../engine/renderLiveFrame';
import { t } from '../i18n';
import { Language, LivePhotoSettings, VideoSource } from '../types';

interface LivePhotoStageProps {
  lang: Language;
  source: VideoSource;
  settings: LivePhotoSettings;
  videoEl: HTMLVideoElement | null;
  maskCanvas: HTMLCanvasElement | null;
  isLoadingVideo: boolean;
  videoError: string | null;
  isExporting: boolean;
  exportProgress: number;
  onUpdateSettings: (patch: Partial<LivePhotoSettings>) => void;
  onUploadFile: (file: File) => void;
  onUploadClick: () => void;
  onMaskChanged: () => void;
  onQuickDownloadVideo: () => void;
}

function formatTime(sec: number): string {
  const s = Math.max(0, sec);
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${rem.toFixed(2).padStart(5, '0')}`;
}

export function LivePhotoStage({
  lang,
  source,
  settings,
  videoEl,
  maskCanvas,
  isLoadingVideo,
  videoError,
  isExporting,
  exportProgress,
  onUpdateSettings,
  onUploadFile,
  onUploadClick,
  onMaskChanged,
  onQuickDownloadVideo,
}: LivePhotoStageProps) {
  const copy = t(lang);
  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const scratchRef = useRef(createScratchBuffers());
  const keyFrameCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const procCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const boomerangCacheRef = useRef<{
    key: string;
    frames: HTMLCanvasElement[];
  }>({ key: '', frames: [] });

  const [autoPreview, setAutoPreview] = useState(true);
  const [isHoldingLive, setIsHoldingLive] = useState(false);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [playheadTime, setPlayheadTime] = useState(settings.keyTime);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [isPaintingMask, setIsPaintingMask] = useState(false);
  const [liveStatusLabel, setLiveStatusLabel] = useState<'still' | 'live'>('live');
  const lastUiSyncRef = useRef(0);
  const lastStatusRef = useRef<'still' | 'live'>('live');
  const scrubTimeRef = useRef(settings.keyTime);

  // Preview resolution scaled nicely for crisp 60fps canvas rendering
  const previewDims =
    settings.aspectRatio === '9:16'
      ? { w: 450, h: 800 }
      : settings.aspectRatio === '4:5'
        ? { w: 480, h: 600 }
        : { w: 540, h: 540 };

  // Capture / refresh the Key Photo still frame whenever keyTime or source changes
  useEffect(() => {
    let cancelled = false;

    const captureKeyFrame = async () => {
      if (!keyFrameCanvasRef.current) {
        keyFrameCanvasRef.current = document.createElement('canvas');
      }
      const kc = keyFrameCanvasRef.current;

      if (source.kind === 'procedural' && source.demoId) {
        kc.width = source.width;
        kc.height = source.height;
        const kCtx = kc.getContext('2d');
        if (kCtx) {
          drawProceduralScene(kCtx, source.demoId, settings.keyTime, source.width, source.height);
        }
        return;
      }

      if (videoEl && videoEl.readyState >= 2) {
        const vw = videoEl.videoWidth || 720;
        const vh = videoEl.videoHeight || 1280;
        kc.width = vw;
        kc.height = vh;

        // If we are not actively playing, seek to keyTime to sample exact still frame
        const prevTime = videoEl.currentTime;
        const wasPaused = videoEl.paused;
        if (Math.abs(prevTime - settings.keyTime) > 0.04) {
          videoEl.pause();
          await new Promise<void>((resolve) => {
            const done = () => {
              videoEl.removeEventListener('seeked', done);
              resolve();
            };
            videoEl.addEventListener('seeked', done, { once: true });
            videoEl.currentTime = Math.max(0, Math.min(videoEl.duration || settings.keyTime, settings.keyTime));
            setTimeout(done, 250);
          });
        }
        if (cancelled) return;
        const kCtx = kc.getContext('2d');
        if (kCtx) {
          kCtx.drawImage(videoEl, 0, 0, vw, vh);
        }
        if (!wasPaused && autoPreview) {
          void videoEl.play().catch(() => {});
        }
      }
    };

    void captureKeyFrame();
    return () => {
      cancelled = true;
    };
  }, [source, settings.keyTime, videoEl, autoPreview]);

  // Reset boomerang cache if source or trim changes
  useEffect(() => {
    boomerangCacheRef.current = { key: '', frames: [] };
  }, [source.id, settings.trimStart, settings.trimEnd]);

  // Pre-build smooth boomerang frame buffer for uploaded videos (non-blocking)
  useEffect(() => {
    if (
      settings.motionMode !== 'boomerang' ||
      source.kind !== 'uploaded' ||
      !videoEl ||
      videoEl.readyState < 2
    ) {
      return;
    }
    const cacheKey = `${source.id}:${settings.trimStart.toFixed(2)}:${settings.trimEnd.toFixed(2)}`;
    if (boomerangCacheRef.current.key === cacheKey && boomerangCacheRef.current.frames.length > 0) {
      return;
    }

    let cancelled = false;
    const sampleBoomerang = async () => {
      const tempVideo = document.createElement('video');
      tempVideo.src = source.url || '';
      tempVideo.muted = true;
      tempVideo.playsInline = true;
      tempVideo.crossOrigin = 'anonymous';
      await new Promise<void>((resolve) => {
        tempVideo.onloadeddata = () => resolve();
        tempVideo.onerror = () => resolve();
      });
      if (cancelled || tempVideo.readyState < 2) return;

      const trimLen = Math.max(0.5, settings.trimEnd - settings.trimStart);
      const count = Math.min(48, Math.max(16, Math.round(trimLen * 18)));
      const sw = Math.min(480, tempVideo.videoWidth || 480);
      const sh = Math.round(sw * ((tempVideo.videoHeight || 854) / Math.max(1, tempVideo.videoWidth || 480)));
      const frames: HTMLCanvasElement[] = [];

      for (let i = 0; i < count; i++) {
        if (cancelled) return;
        const tTarget = settings.trimStart + (i / Math.max(1, count - 1)) * trimLen;
        await new Promise<void>((resolve) => {
          const onS = () => {
            tempVideo.removeEventListener('seeked', onS);
            resolve();
          };
          tempVideo.addEventListener('seeked', onS, { once: true });
          tempVideo.currentTime = tTarget;
          setTimeout(onS, 200);
        });
        const fc = document.createElement('canvas');
        fc.width = sw;
        fc.height = sh;
        const fCtx = fc.getContext('2d');
        if (fCtx) fCtx.drawImage(tempVideo, 0, 0, sw, sh);
        frames.push(fc);
      }
      if (!cancelled) {
        boomerangCacheRef.current = { key: cacheKey, frames };
      }
      tempVideo.src = '';
    };

    void sampleBoomerang();
    return () => {
      cancelled = true;
    };
  }, [settings.motionMode, source, videoEl, settings.trimStart, settings.trimEnd]);

  // Main 60fps animation & compositing loop
  useEffect(() => {
    let rafId = 0;
    const startClock = performance.now();

    if (!procCanvasRef.current) {
      procCanvasRef.current = document.createElement('canvas');
    }

    const renderTick = (now: number) => {
      const canvas = displayCanvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx) {
        rafId = requestAnimationFrame(renderTick);
        return;
      }

      const trimLen = Math.max(0.5, settings.trimEnd - settings.trimStart);
      const speed = Math.max(0.25, settings.speed);
      const clipDuration = trimLen / speed;

      const shouldAnimate =
        !isScrubbing && (autoPreview || isHoldingLive);

      let u = 0;
      let mixAlpha = 0;
      let isPlayingLive = false;
      let currentSourceTime = settings.keyTime;

      if (shouldAnimate) {
        const elapsedSec = (now - startClock) / 1000;

        if (settings.motionMode === 'live-reveal') {
          const hold = isHoldingLive ? 0.15 : settings.holdDuration;
          const endHold = 0.45;
          const cycle = hold + clipDuration + endHold;
          const pos = elapsedSec % cycle;
          if (pos < hold) {
            u = 0;
            mixAlpha = 0;
            isPlayingLive = false;
            currentSourceTime = settings.keyTime;
          } else if (pos < hold + clipDuration) {
            const active = pos - hold;
            u = active / clipDuration;
            mixAlpha = Math.min(1, active / 0.22);
            isPlayingLive = true;
            currentSourceTime = settings.trimStart + u * trimLen;
          } else {
            u = 1;
            const out = pos - (hold + clipDuration);
            mixAlpha = Math.max(0, 1 - out / 0.22);
            isPlayingLive = mixAlpha > 0.2;
            currentSourceTime = settings.trimEnd;
          }
        } else if (settings.motionMode === 'boomerang') {
          const cycle = clipDuration * 2;
          const pos = elapsedSec % cycle;
          if (pos < clipDuration) {
            u = pos / clipDuration;
          } else {
            u = 1 - (pos - clipDuration) / clipDuration;
          }
          mixAlpha = 1;
          isPlayingLive = true;
          currentSourceTime = settings.trimStart + u * trimLen;
        } else {
          // smooth-loop or cinemagraph
          const pos = elapsedSec % clipDuration;
          u = pos / clipDuration;
          mixAlpha = 1;
          isPlayingLive = true;
          currentSourceTime = settings.trimStart + u * trimLen;
        }
      } else {
        // Still photo (or scrubbing)
        mixAlpha = isScrubbing ? 1 : 0;
        isPlayingLive = false;
        currentSourceTime = isScrubbing ? scrubTimeRef.current : settings.keyTime;
      }

      const nextStatus: 'still' | 'live' = isPlayingLive ? 'live' : 'still';
      if (lastStatusRef.current !== nextStatus) {
        lastStatusRef.current = nextStatus;
        setLiveStatusLabel(nextStatus);
      }

      // Resolve live media source
      let liveMedia: HTMLVideoElement | HTMLCanvasElement | null = null;
      if (source.kind === 'procedural' && source.demoId) {
        const pc = procCanvasRef.current!;
        if (pc.width !== source.width || pc.height !== source.height) {
          pc.width = source.width;
          pc.height = source.height;
        }
        const pCtx = pc.getContext('2d');
        if (pCtx) {
          drawProceduralScene(pCtx, source.demoId, currentSourceTime, pc.width, pc.height);
        }
        liveMedia = pc;
      } else if (videoEl && videoEl.readyState >= 2) {
        if (
          settings.motionMode === 'boomerang' &&
          !isScrubbing &&
          boomerangCacheRef.current.frames.length > 0
        ) {
          const frames = boomerangCacheRef.current.frames;
          const idx = Math.min(frames.length - 1, Math.max(0, Math.round(u * (frames.length - 1))));
          liveMedia = frames[idx];
          if (!videoEl.paused) videoEl.pause();
        } else {
          // Drive native <video> element smoothly
          if (shouldAnimate && isPlayingLive) {
            if (videoEl.paused) {
              videoEl.currentTime = settings.trimStart;
              videoEl.playbackRate = speed;
              void videoEl.play().catch(() => {});
            } else {
              videoEl.playbackRate = speed;
              if (
                videoEl.currentTime < settings.trimStart - 0.08 ||
                videoEl.currentTime >= settings.trimEnd
              ) {
                videoEl.currentTime = settings.trimStart;
              }
            }
            currentSourceTime = videoEl.currentTime;
          } else if (!isScrubbing && !videoEl.paused) {
            videoEl.pause();
          }
          liveMedia = videoEl;
        }
      }

      if (shouldAnimate && now - lastUiSyncRef.current > 95) {
        lastUiSyncRef.current = now;
        setPlayheadTime(currentSourceTime);
      }

      composeLiveFrame({
        ctx,
        width: canvas.width,
        height: canvas.height,
        liveMedia,
        keyFrameMedia: keyFrameCanvasRef.current || liveMedia,
        maskCanvas,
        isPlayingLive,
        liveMixAlpha: mixAlpha,
        settings,
        scratch: scratchRef.current,
        showMaskOverlay: settings.motionMode === 'cinemagraph' && isPaintingMask,
      });

      rafId = requestAnimationFrame(renderTick);
    };

    rafId = requestAnimationFrame(renderTick);
    return () => cancelAnimationFrame(rafId);
  }, [
    source,
    settings,
    videoEl,
    maskCanvas,
    autoPreview,
    isHoldingLive,
    isScrubbing,
    isPaintingMask,
  ]);

  // Handle Cinemagraph brush painting on canvas
  const paintAtClientCoords = useCallback(
    (clientX: number, clientY: number) => {
      if (settings.motionMode !== 'cinemagraph' || !maskCanvas || !displayCanvasRef.current) {
        return;
      }
      const rect = displayCanvasRef.current.getBoundingClientRect();
      const canvasX = ((clientX - rect.left) / rect.width) * displayCanvasRef.current.width;
      const canvasY = ((clientY - rect.top) / rect.height) * displayCanvasRef.current.height;

      const aperture = getApertureRect(
        displayCanvasRef.current.width,
        displayCanvasRef.current.height,
        settings.frameStyle
      );

      const relX = (canvasX - aperture.x) / aperture.w;
      const relY = (canvasY - aperture.y) / aperture.h;
      if (relX < 0 || relX > 1 || relY < 0 || relY > 1) return;

      const mx = relX * maskCanvas.width;
      const my = relY * maskCanvas.height;
      const radius = (settings.brushSize / 100) * (maskCanvas.width * 0.22);

      const mCtx = maskCanvas.getContext('2d');
      if (!mCtx) return;

      mCtx.save();
      if (settings.brushMode === 'freeze') {
        mCtx.globalCompositeOperation = 'destination-out';
      } else {
        mCtx.globalCompositeOperation = 'source-over';
      }
      const grad = mCtx.createRadialGradient(mx, my, radius * 0.2, mx, my, radius);
      grad.addColorStop(0, 'rgba(244, 63, 94, 1)');
      grad.addColorStop(1, 'rgba(244, 63, 94, 0)');
      mCtx.fillStyle = grad;
      mCtx.beginPath();
      mCtx.arc(mx, my, radius, 0, Math.PI * 2);
      mCtx.fill();
      mCtx.restore();

      onMaskChanged();
    },
    [settings.motionMode, settings.frameStyle, settings.brushSize, settings.brushMode, maskCanvas, onMaskChanged]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (settings.motionMode === 'cinemagraph') {
      e.currentTarget.setPointerCapture(e.pointerId);
      setIsPaintingMask(true);
      paintAtClientCoords(e.clientX, e.clientY);
    } else {
      setIsHoldingLive(true);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (settings.motionMode === 'cinemagraph' && isPaintingMask) {
      paintAtClientCoords(e.clientX, e.clientY);
    }
  };

  const handlePointerUp = () => {
    setIsPaintingMask(false);
    setIsHoldingLive(false);
  };

  const handleScrubChange = (newTime: number) => {
    setIsScrubbing(true);
    scrubTimeRef.current = newTime;
    setPlayheadTime(newTime);
    if (videoEl && source.kind === 'uploaded') {
      videoEl.pause();
      videoEl.currentTime = newTime;
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('video/')) {
      onUploadFile(file);
    }
  };

  const duration = Math.max(0.5, source.duration);

  return (
    <div
      className="flex flex-col gap-4"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingOver(true);
      }}
      onDragLeave={() => setIsDraggingOver(false)}
      onDrop={handleDrop}
    >
      {/* Top Preview Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800/80 pb-3">
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-sm font-medium text-zinc-100 truncate max-w-[200px] sm:max-w-[280px]">
            {source.name}
          </span>
          <span className="text-zinc-600" aria-hidden="true">·</span>
          <span className="font-mono-tabular text-xs text-zinc-400 whitespace-nowrap shrink-0">
            {settings.aspectRatio}
          </span>
          <span className="text-zinc-600" aria-hidden="true">·</span>
          <span className="font-mono-tabular text-xs text-zinc-400 whitespace-nowrap shrink-0">
            {liveStatusLabel === 'live' ? copy.livePlaying : copy.stillMode}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setAutoPreview((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              autoPreview
                ? 'bg-zinc-100 text-zinc-950'
                : 'bg-zinc-900 text-zinc-300 border border-zinc-800 hover:text-zinc-100'
            }`}
          >
            {autoPreview ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{copy.autoPreview}</span>
          </button>

          {!autoPreview && (
            <button
              type="button"
              onPointerDown={() => setIsHoldingLive(true)}
              onPointerUp={() => setIsHoldingLive(false)}
              onPointerLeave={() => setIsHoldingLive(false)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-zinc-700 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer select-none"
            >
              <Hand className="h-3.5 w-3.5" />
              <span>{copy.holdToPlay}</span>
            </button>
          )}

          <button
            type="button"
            disabled={isExporting}
            onClick={onQuickDownloadVideo}
            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-60 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 shrink-0" />
            <span>
              {isExporting ? `${exportProgress}%` : copy.quickDownload}
            </span>
          </button>
        </div>
      </div>

      {/* Main Live Photo Stage Viewport */}
      <div className="relative flex min-h-[440px] lg:min-h-[540px] items-center justify-center rounded-xl border border-zinc-800 bg-[#050507] p-4 sm:p-6 overflow-hidden">
        {isLoadingVideo && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-zinc-950/80 backdrop-blur-sm gap-2">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-zinc-700 border-t-rose-500" />
            <p className="text-sm text-zinc-300">{copy.loadingVideo}</p>
          </div>
        )}

        {videoError && (
          <div className="absolute top-4 left-4 right-4 z-20 rounded-lg border border-rose-500/40 bg-rose-950/80 px-4 py-2.5 text-xs text-rose-200 flex items-center justify-between gap-3">
            <span>{videoError}</span>
            <button
              type="button"
              onClick={onUploadClick}
              className="underline font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copy.chooseFile}
            </button>
          </div>
        )}

        {isDraggingOver && (
          <div className="absolute inset-0 z-30 flex flex-col items-center justify-center border-2 border-dashed border-rose-500 bg-zinc-950/90 rounded-xl gap-2">
            <Upload className="h-8 w-8 text-rose-500" />
            <p className="font-display text-base font-semibold text-zinc-100">{copy.dropTitle}</p>
          </div>
        )}

        <div className="relative flex items-center justify-center">
          <canvas
            ref={displayCanvasRef}
            width={previewDims.w}
            height={previewDims.h}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className={`max-h-[500px] lg:max-h-[560px] w-auto rounded-lg shadow-2xl touch-none ${
              settings.motionMode === 'cinemagraph' ? 'cursor-crosshair' : 'cursor-pointer'
            }`}
            style={{ aspectRatio: `${previewDims.w} / ${previewDims.h}` }}
          />
        </div>

        {/* Subtle interactive hint inside stage footer */}
        <div className="pointer-events-none absolute bottom-3 left-4 right-4 flex items-center justify-between text-[11px] text-zinc-500">
          <span>
            {settings.motionMode === 'cinemagraph'
              ? copy.brushHint
              : autoPreview
                ? copy.modes[settings.motionMode].desc
                : copy.holdToPlay}
          </span>
          <span className="font-mono-tabular">
            {previewDims.w === 450 ? '1080×1920' : previewDims.w === 480 ? '1080×1350' : '1080×1080'}
          </span>
        </div>
      </div>

      {/* Timeline Scrubber, Key Photo Frame Picker & Trim Range */}
      <div className="rounded-xl border border-zinc-800 bg-[#111114] p-4 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="text-xs font-semibold text-zinc-300">{copy.keyFrameLabel}</span>
            <span className="font-mono-tabular text-xs text-rose-400">
              {formatTime(settings.keyTime)}
            </span>
            <span className="text-zinc-700" aria-hidden="true">/</span>
            <span className="font-mono-tabular text-xs text-zinc-500">
              {formatTime(duration)}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onUpdateSettings({ keyTime: playheadTime });
                setIsScrubbing(false);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-100 hover:border-rose-500/60 hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Camera className="h-3.5 w-3.5 text-rose-400" />
              <span>{copy.setKeyPhoto}</span>
            </button>

            {isScrubbing && (
              <button
                type="button"
                onClick={() => setIsScrubbing(false)}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs text-zinc-400 hover:text-zinc-100 cursor-pointer whitespace-nowrap shrink-0"
                title="Resume preview"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Visual Timeline Track with Playhead & Trim Bar */}
        <div className="flex flex-col gap-3">
          <div className="relative flex items-center">
            <input
              type="range"
              aria-label={copy.keyFrameLabel}
              min={0}
              max={duration}
              step={0.02}
              value={Math.min(duration, playheadTime)}
              onChange={(e) => handleScrubChange(parseFloat(e.target.value))}
              onMouseUp={() => setIsScrubbing(false)}
              onTouchEnd={() => setIsScrubbing(false)}
              className="studio-slider w-full z-10"
            />
            {/* Key frame marker dot */}
            <div
              className="pointer-events-none absolute top-1/2 -translate-y-1/2 h-3 w-1 rounded-full bg-amber-400"
              style={{ left: `${(settings.keyTime / duration) * 100}%` }}
            />
          </div>

          {/* Trim Start / Trim End Sliders */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-zinc-800/70">
            <label className="flex items-center justify-between gap-3 text-xs text-zinc-400">
              <span className="whitespace-nowrap shrink-0">
                {copy.trimRange} (In)
              </span>
              <div className="flex items-center gap-2 flex-1 max-w-[200px]">
                <input
                  type="range"
                  min={0}
                  max={Math.max(0, settings.trimEnd - 0.5)}
                  step={0.05}
                  value={settings.trimStart}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    onUpdateSettings({ trimStart: v });
                  }}
                  className="studio-slider w-full"
                />
                <span className="font-mono-tabular text-[11px] text-zinc-300 w-11 text-right">
                  {settings.trimStart.toFixed(1)}s
                </span>
              </div>
            </label>

            <label className="flex items-center justify-between gap-3 text-xs text-zinc-400">
              <span className="whitespace-nowrap shrink-0">
                {copy.trimRange} (Out)
              </span>
              <div className="flex items-center gap-2 flex-1 max-w-[200px]">
                <input
                  type="range"
                  min={Math.min(duration, settings.trimStart + 0.5)}
                  max={duration}
                  step={0.05}
                  value={settings.trimEnd}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    onUpdateSettings({ trimEnd: v });
                  }}
                  className="studio-slider w-full"
                />
                <span className="font-mono-tabular text-[11px] text-zinc-300 w-11 text-right">
                  {settings.trimEnd.toFixed(1)}s
                </span>
              </div>
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}
