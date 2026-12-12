import { ExportResult, LivePhotoSettings, VideoSource } from '../types';
import { drawProceduralScene } from './proceduralScenes';
import {
  composeLiveFrame,
  createScratchBuffers,
  getDimensionsForAspect,
} from './renderLiveFrame';

function createSafeMediaRecorder(
  stream: MediaStream,
  hasAudioTrack: boolean,
  videoBitsPerSecond: number
): { recorder: MediaRecorder; mimeType: string; extension: 'mp4' | 'webm' } {
  const candidates: Array<{ mimeType: string; extension: 'mp4' | 'webm'; needsAudio: boolean }> = [
    ...(hasAudioTrack
      ? [
          { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', extension: 'mp4' as const, needsAudio: true },
          { mimeType: 'video/webm;codecs=vp9,opus', extension: 'webm' as const, needsAudio: true },
        ]
      : []),
    { mimeType: 'video/mp4;codecs=avc1.42E01E', extension: 'mp4', needsAudio: false },
    { mimeType: 'video/mp4', extension: 'mp4', needsAudio: false },
    { mimeType: 'video/webm;codecs=vp9', extension: 'webm', needsAudio: false },
    { mimeType: 'video/webm;codecs=vp8', extension: 'webm', needsAudio: false },
    { mimeType: 'video/webm', extension: 'webm', needsAudio: false },
  ];

  for (const item of candidates) {
    try {
      if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(item.mimeType)) {
        const rec = new MediaRecorder(stream, {
          mimeType: item.mimeType,
          videoBitsPerSecond,
        });
        return { recorder: rec, mimeType: item.mimeType, extension: item.extension };
      }
    } catch {
      // Try next supported codec
    }
  }

  const fallback = new MediaRecorder(stream);
  const fallbackMime = fallback.mimeType || 'video/webm';
  const ext: 'mp4' | 'webm' = fallbackMime.includes('mp4') ? 'mp4' : 'webm';
  return { recorder: fallback, mimeType: fallbackMime, extension: ext };
}

function seekVideoTo(video: HTMLVideoElement, timeSec: number): Promise<void> {
  return new Promise((resolve) => {
    const clamped = Math.max(0, Math.min(video.duration || timeSec, timeSec));
    if (Math.abs(video.currentTime - clamped) < 0.015 && video.readyState >= 2) {
      resolve();
      return;
    }
    const onSeeked = () => {
      video.removeEventListener('seeked', onSeeked);
      resolve();
    };
    video.addEventListener('seeked', onSeeked, { once: true });
    video.currentTime = clamped;
  });
}

async function captureFrameBitmap(
  sourceEl: HTMLVideoElement | HTMLCanvasElement,
  targetW: number,
  targetH: number
): Promise<HTMLCanvasElement> {
  const c = document.createElement('canvas');
  c.width = targetW;
  c.height = targetH;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.drawImage(sourceEl, 0, 0, targetW, targetH);
  }
  return c;
}

export async function exportKeyPhotoPng(
  source: VideoSource,
  videoEl: HTMLVideoElement | null,
  settings: LivePhotoSettings,
  maskCanvas: HTMLCanvasElement | null
): Promise<string> {
  const { width, height } = getDimensionsForAspect(
    settings.aspectRatio,
    settings.exportResolution
  );
  const outCanvas = document.createElement('canvas');
  outCanvas.width = width;
  outCanvas.height = height;
  const ctx = outCanvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');

  const scratch = createScratchBuffers();
  let keyMedia: HTMLCanvasElement | HTMLVideoElement | null = null;

  if (source.kind === 'procedural' && source.demoId) {
    const procCanvas = document.createElement('canvas');
    procCanvas.width = source.width;
    procCanvas.height = source.height;
    const pCtx = procCanvas.getContext('2d');
    if (pCtx) {
      drawProceduralScene(pCtx, source.demoId, settings.keyTime, source.width, source.height);
    }
    keyMedia = procCanvas;
  } else if (videoEl) {
    await seekVideoTo(videoEl, settings.keyTime);
    keyMedia = await captureFrameBitmap(videoEl, videoEl.videoWidth || 720, videoEl.videoHeight || 1280);
  }

  composeLiveFrame({
    ctx,
    width,
    height,
    liveMedia: keyMedia,
    keyFrameMedia: keyMedia,
    maskCanvas,
    isPlayingLive: false,
    liveMixAlpha: 0,
    settings,
    scratch,
    showMaskOverlay: false,
  });

  return outCanvas.toDataURL('image/png');
}

export async function exportLivePhotoVideo(
  source: VideoSource,
  settings: LivePhotoSettings,
  maskCanvas: HTMLCanvasElement | null,
  onProgress: (pct: number) => void
): Promise<ExportResult> {
  const { width, height } = getDimensionsForAspect(
    settings.aspectRatio,
    settings.exportResolution
  );

  const fps = 30;
  const frameIntervalMs = 1000 / fps;
  const trimLen = Math.max(0.6, settings.trimEnd - settings.trimStart);
  const clipPlayDuration = trimLen / Math.max(0.25, settings.speed);

  const exportCanvas = document.createElement('canvas');
  exportCanvas.width = width;
  exportCanvas.height = height;
  const exportCtx = exportCanvas.getContext('2d');
  if (!exportCtx) throw new Error('Canvas 2D context unavailable');

  const scratch = createScratchBuffers();

  onProgress(4);

  // Prepare key frame + sampled frames for deterministic zero-drop encoding
  let keyFrameMedia: HTMLCanvasElement | null = null;
  const sampledFrames: HTMLCanvasElement[] = [];

  // For uploaded video: use an isolated hidden video element so we don't disturb preview
  let isolatedVideo: HTMLVideoElement | null = null;
  let audioStream: MediaStream | null = null;
  let audioCtx: AudioContext | null = null;

  const sampleWidth = Math.min(width, source.width || width);
  const sampleHeight = Math.round(
    sampleWidth * ((source.height || height) / Math.max(1, source.width || width))
  );

  if (source.kind === 'uploaded' && source.url) {
    isolatedVideo = document.createElement('video');
    isolatedVideo.src = source.url;
    isolatedVideo.crossOrigin = 'anonymous';
    isolatedVideo.playsInline = true;
    isolatedVideo.preload = 'auto';
    isolatedVideo.muted = true;

    await new Promise<void>((resolve, reject) => {
      if (!isolatedVideo) return reject(new Error('No video'));
      isolatedVideo.onloadeddata = () => resolve();
      isolatedVideo.onerror = () => reject(new Error('Failed to load video for export'));
    });

    // Capture Key Frame
    await seekVideoTo(isolatedVideo, settings.keyTime);
    keyFrameMedia = await captureFrameBitmap(
      isolatedVideo,
      isolatedVideo.videoWidth || sampleWidth,
      isolatedVideo.videoHeight || sampleHeight
    );

    // Pre-sample frames across [trimStart, trimEnd] for Boomerang / Live Reveal / Cinemagraph / Smooth Loop
    const sampleCount = Math.min(135, Math.max(18, Math.round(clipPlayDuration * fps)));
    for (let i = 0; i < sampleCount; i++) {
      const ratio = sampleCount > 1 ? i / (sampleCount - 1) : 0;
      const t = settings.trimStart + ratio * trimLen;
      await seekVideoTo(isolatedVideo, t);
      const frame = await captureFrameBitmap(isolatedVideo, sampleWidth, sampleHeight);
      sampledFrames.push(frame);
      onProgress(5 + Math.round(((i + 1) / sampleCount) * 35));
    }

    // Optional Audio Stream (for live-reveal or smooth-loop when video has audio)
    if (
      settings.includeAudio &&
      source.hasAudio &&
      (settings.motionMode === 'smooth-loop' || settings.motionMode === 'live-reveal')
    ) {
      try {
        isolatedVideo.muted = false;
        audioCtx = new AudioContext();
        const mediaSource = audioCtx.createMediaElementSource(isolatedVideo);
        const dest = audioCtx.createMediaStreamDestination();
        mediaSource.connect(dest);
        audioStream = dest.stream;
      } catch {
        audioStream = null;
      }
    }
  } else if (source.kind === 'procedural' && source.demoId) {
    const pCanvas = document.createElement('canvas');
    pCanvas.width = source.width;
    pCanvas.height = source.height;
    const pCtx = pCanvas.getContext('2d');
    if (pCtx) {
      drawProceduralScene(pCtx, source.demoId, settings.keyTime, source.width, source.height);
    }
    keyFrameMedia = pCanvas;
    onProgress(40);
  }

  // Compute timeline schedule in frames
  const holdFrames =
    settings.motionMode === 'live-reveal'
      ? Math.round(settings.holdDuration * fps)
      : 0;
  const endHoldFrames =
    settings.motionMode === 'live-reveal' ? Math.round(0.45 * fps) : 0;
  const fadeFrames = Math.round(0.22 * fps);
  const clipFrames = Math.max(15, Math.round(clipPlayDuration * fps));

  let cycleFrames = clipFrames;
  if (settings.motionMode === 'boomerang') {
    cycleFrames = clipFrames * 2;
  } else if (settings.motionMode === 'live-reveal') {
    cycleFrames = holdFrames + clipFrames + endHoldFrames;
  }

  const totalCycles = Math.max(1, settings.loopCount);
  const totalFrames =
    settings.motionMode === 'live-reveal'
      ? holdFrames + clipFrames * totalCycles + endHoldFrames
      : cycleFrames * totalCycles;
  const totalDurationSec = totalFrames / fps;

  // Build MediaRecorder stream
  const canvasStream = exportCanvas.captureStream(fps);
  const combinedTracks = [...canvasStream.getVideoTracks()];
  if (audioStream) {
    for (const track of audioStream.getAudioTracks()) {
      combinedTracks.push(track);
    }
  }
  const recordStream = new MediaStream(combinedTracks);
  const hasAudioTrack = Boolean(audioStream && audioStream.getAudioTracks().length > 0);
  const bitrate = settings.exportResolution === '1080p' ? 8_000_000 : 4_500_000;

  const chunks: BlobPart[] = [];
  const { recorder, mimeType, extension } = createSafeMediaRecorder(
    recordStream,
    hasAudioTrack,
    bitrate
  );

  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) {
      chunks.push(e.data);
    }
  };

  const recorderStopped = new Promise<Blob>((resolve) => {
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: mimeType }));
    };
  });

  // Reusable procedural frame canvas
  const procLiveCanvas = document.createElement('canvas');
  procLiveCanvas.width = source.width || 720;
  procLiveCanvas.height = source.height || 1280;
  const procLiveCtx = procLiveCanvas.getContext('2d');

  // Helper to evaluate live frame at normalized progress u in [0, 1]
  const getLiveMediaAt = (u: number): HTMLCanvasElement | null => {
    const clamped = Math.max(0, Math.min(1, u));
    if (source.kind === 'procedural' && source.demoId && procLiveCtx) {
      const timeSec = settings.trimStart + clamped * trimLen;
      drawProceduralScene(
        procLiveCtx,
        source.demoId,
        timeSec,
        procLiveCanvas.width,
        procLiveCanvas.height
      );
      return procLiveCanvas;
    }
    if (sampledFrames.length > 0) {
      const idx = Math.min(
        sampledFrames.length - 1,
        Math.round(clamped * (sampledFrames.length - 1))
      );
      return sampledFrames[idx];
    }
    return keyFrameMedia;
  };

  // Start recording & render frame-by-frame synced to wall-clock ticks
  recorder.start(200);

  if (isolatedVideo && audioStream) {
    isolatedVideo.currentTime = settings.trimStart;
    isolatedVideo.playbackRate = settings.speed;
    if (settings.motionMode === 'smooth-loop') {
      void isolatedVideo.play();
    }
  }

  for (let f = 0; f < totalFrames; f++) {
    const tickStart = performance.now();

    let u = 0;
    let mixAlpha = 1;
    let isLive = true;

    if (settings.motionMode === 'live-reveal') {
      if (f < holdFrames) {
        u = 0;
        mixAlpha = 0;
        isLive = false;
      } else if (f >= totalFrames - endHoldFrames) {
        u = 1;
        const outProgress = (f - (totalFrames - endHoldFrames)) / Math.max(1, fadeFrames);
        mixAlpha = Math.max(0, 1 - outProgress);
        isLive = mixAlpha > 0.2;
      } else {
        const activeIdx = f - holdFrames;
        const cyclePos = activeIdx % clipFrames;
        u = clipFrames > 1 ? cyclePos / (clipFrames - 1) : 0;
        const inAlpha = Math.min(1, activeIdx / Math.max(1, fadeFrames));
        mixAlpha = inAlpha;
        isLive = true;

        if (isolatedVideo && audioStream && activeIdx === 0) {
          isolatedVideo.currentTime = settings.trimStart;
          void isolatedVideo.play();
        }
      }
    } else if (settings.motionMode === 'boomerang') {
      const cyclePos = f % cycleFrames;
      if (cyclePos < clipFrames) {
        u = clipFrames > 1 ? cyclePos / (clipFrames - 1) : 0;
      } else {
        const revIdx = cyclePos - clipFrames;
        u = clipFrames > 1 ? 1 - revIdx / (clipFrames - 1) : 0;
      }
      mixAlpha = 1;
      isLive = true;
    } else {
      // smooth-loop or cinemagraph
      const cyclePos = f % clipFrames;
      u = clipFrames > 1 ? cyclePos / (clipFrames - 1) : 0;
      mixAlpha = 1;
      isLive = true;
    }

    const liveMedia = getLiveMediaAt(u);
    composeLiveFrame({
      ctx: exportCtx,
      width,
      height,
      liveMedia,
      keyFrameMedia,
      maskCanvas,
      isPlayingLive: isLive,
      liveMixAlpha: mixAlpha,
      settings,
      scratch,
      showMaskOverlay: false,
    });

    onProgress(40 + Math.round(((f + 1) / totalFrames) * 58));

    const elapsed = performance.now() - tickStart;
    const waitMs = Math.max(4, frameIntervalMs - elapsed);
    await new Promise((r) => setTimeout(r, waitMs));
  }

  if (recorder.state === 'recording') {
    try {
      recorder.requestData();
    } catch {
      // Some browsers flush on stop automatically
    }
    recorder.stop();
  }
  const blob = await recorderStopped;

  if (isolatedVideo) {
    isolatedVideo.pause();
    isolatedVideo.src = '';
  }
  if (audioCtx) {
    void audioCtx.close();
  }

  onProgress(100);

  return {
    blobUrl: URL.createObjectURL(blob),
    mimeType,
    extension,
    sizeBytes: blob.size,
    durationSec: totalDurationSec,
    width,
    height,
  };
}
