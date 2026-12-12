import { AspectRatioId, ColorFilterId, ExportResolution, LivePhotoSettings } from '../types';

export function getDimensionsForAspect(
  aspect: AspectRatioId,
  resolution: ExportResolution
): { width: number; height: number } {
  const base = resolution === '1080p' ? 1080 : 720;
  if (aspect === '9:16') {
    return { width: base, height: Math.round((base * 16) / 9) };
  }
  if (aspect === '4:5') {
    return { width: base, height: Math.round((base * 5) / 4) };
  }
  return { width: base, height: base };
}

export function getFilterCss(filter: ColorFilterId): string {
  switch (filter) {
    case 'kodak-warm':
      return 'sepia(0.20) saturate(1.24) contrast(1.06) brightness(1.03)';
    case 'fuji-crisp':
      return 'contrast(1.12) saturate(1.16) brightness(1.02) hue-rotate(-4deg)';
    case 'noir':
      return 'grayscale(1) contrast(1.26) brightness(0.98)';
    case 'moody-dusk':
      return 'contrast(1.16) brightness(0.92) saturate(0.84) hue-rotate(8deg)';
    case 'vivid':
      return 'saturate(1.38) contrast(1.08) brightness(1.02)';
    case 'none':
    default:
      return 'none';
  }
}

export interface ScratchBuffers {
  compositeCanvas: HTMLCanvasElement;
  liveMaskedCanvas: HTMLCanvasElement;
}

export function createScratchBuffers(): ScratchBuffers {
  return {
    compositeCanvas: document.createElement('canvas'),
    liveMaskedCanvas: document.createElement('canvas'),
  };
}

function getSourceDimensions(
  media: HTMLVideoElement | HTMLCanvasElement | ImageBitmap
): { sw: number; sh: number } {
  if (media instanceof HTMLVideoElement) {
    return { sw: media.videoWidth || 720, sh: media.videoHeight || 1280 };
  }
  return { sw: media.width || 720, sh: media.height || 1280 };
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  media: HTMLVideoElement | HTMLCanvasElement | ImageBitmap,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  zoom: number
) {
  const { sw, sh } = getSourceDimensions(media);
  if (sw === 0 || sh === 0) return;

  const targetRatio = dw / dh;
  const srcRatio = sw / sh;

  let drawW = dw;
  let drawH = dh;
  if (srcRatio > targetRatio) {
    drawH = dh;
    drawW = dh * srcRatio;
  } else {
    drawW = dw;
    drawH = dw / srcRatio;
  }

  drawW *= zoom;
  drawH *= zoom;

  const offsetX = dx + (dw - drawW) / 2;
  const offsetY = dy + (dh - drawH) / 2;

  ctx.drawImage(media, offsetX, offsetY, drawW, drawH);
}

function drawLiveBadge(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  isLiveActive: boolean
) {
  ctx.save();
  const h = 30 * scale;
  const w = 80 * scale;
  const r = h / 2;

  ctx.fillStyle = 'rgba(9, 9, 11, 0.62)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();

  ctx.strokeStyle = isLiveActive ? 'rgba(244, 63, 94, 0.7)' : 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = Math.max(1, 1.25 * scale);
  ctx.stroke();

  // Concentric Live Photo icon
  const iconX = x + 17 * scale;
  const iconY = y + h / 2;
  const accent = isLiveActive ? '#F43F5E' : '#F4F4F5';

  ctx.strokeStyle = accent;
  ctx.lineWidth = Math.max(1.2, 1.5 * scale);
  ctx.setLineDash([2.5 * scale, 2.2 * scale]);
  ctx.beginPath();
  ctx.arc(iconX, iconY, 7.5 * scale, 0, Math.PI * 2);
  ctx.stroke();

  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.arc(iconX, iconY, 4.2 * scale, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(iconX, iconY, 1.7 * scale, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#FAFAFA';
  ctx.font = `600 ${Math.round(11.5 * scale)}px "Outfit", sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.fillText('LIVE', x + 31 * scale, iconY + 0.5 * scale);
  ctx.restore();
}

export interface RenderFrameParams {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  liveMedia: HTMLVideoElement | HTMLCanvasElement | ImageBitmap | null;
  keyFrameMedia: HTMLVideoElement | HTMLCanvasElement | ImageBitmap | null;
  maskCanvas: HTMLCanvasElement | null;
  isPlayingLive: boolean;
  liveMixAlpha: number; // 0 = frozen key frame, 1 = full live frame
  settings: LivePhotoSettings;
  scratch: ScratchBuffers;
  showMaskOverlay?: boolean;
}

export interface ApertureRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function getApertureRect(
  width: number,
  height: number,
  frameStyle: LivePhotoSettings['frameStyle']
): ApertureRect {
  if (frameStyle === 'polaroid') {
    const cardW = width * 0.84;
    const cardH = Math.min(height * 0.84, cardW * 1.28);
    const cardX = (width - cardW) / 2;
    const cardY = (height - cardH) / 2;
    const pad = cardW * 0.065;
    const photoW = cardW - pad * 2;
    const photoH = cardH - pad - cardW * 0.24;
    return { x: cardX + pad, y: cardY + pad, w: photoW, h: photoH };
  }
  if (frameStyle === 'cinema') {
    const padX = width * 0.065;
    const padTop = height * 0.075;
    const padBottom = height * 0.135;
    return {
      x: padX,
      y: padTop,
      w: width - padX * 2,
      h: height - padTop - padBottom,
    };
  }
  return { x: 0, y: 0, w: width, h: height };
}

export function composeLiveFrame({
  ctx,
  width,
  height,
  liveMedia,
  keyFrameMedia,
  maskCanvas,
  isPlayingLive,
  liveMixAlpha,
  settings,
  scratch,
  showMaskOverlay = false,
}: RenderFrameParams) {
  ctx.clearRect(0, 0, width, height);

  const aperture = getApertureRect(width, height, settings.frameStyle);
  const scale = width / 720;

  // 1. Frame Backdrop & Outer Card
  if (settings.frameStyle === 'polaroid') {
    const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
    bgGrad.addColorStop(0, '#141418');
    bgGrad.addColorStop(1, '#09090B');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    const cardW = width * 0.84;
    const cardH = Math.min(height * 0.84, cardW * 1.28);
    const cardX = (width - cardW) / 2;
    const cardY = (height - cardH) / 2;

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = 40 * scale;
    ctx.shadowOffsetY = 18 * scale;
    ctx.fillStyle = '#F5F2EB';
    ctx.beginPath();
    ctx.roundRect(cardX, cardY, cardW, cardH, 10 * scale);
    ctx.fill();
    ctx.restore();
  } else if (settings.frameStyle === 'cinema') {
    ctx.fillStyle = '#070709';
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = '#27272A';
    ctx.lineWidth = Math.max(1, 1.5 * scale);
    ctx.strokeRect(
      aperture.x - 1,
      aperture.y - 1,
      aperture.w + 2,
      aperture.h + 2
    );
  }

  // 2. Render Media Inside Aperture
  const aw = Math.max(2, Math.round(aperture.w));
  const ah = Math.max(2, Math.round(aperture.h));

  if (scratch.compositeCanvas.width !== aw || scratch.compositeCanvas.height !== ah) {
    scratch.compositeCanvas.width = aw;
    scratch.compositeCanvas.height = ah;
  }
  const compCtx = scratch.compositeCanvas.getContext('2d');
  if (!compCtx) return;

  compCtx.save();
  compCtx.clearRect(0, 0, aw, ah);
  compCtx.filter = getFilterCss(settings.colorFilter);

  const baseStill = keyFrameMedia || liveMedia;
  const activeLive = liveMedia || keyFrameMedia;

  if (settings.motionMode === 'cinemagraph' && baseStill && activeLive && maskCanvas) {
    // Draw frozen Key Photo across the entire aperture
    drawCover(compCtx, baseStill, 0, 0, aw, ah, settings.zoom);

    if (liveMixAlpha > 0.01) {
      if (scratch.liveMaskedCanvas.width !== aw || scratch.liveMaskedCanvas.height !== ah) {
        scratch.liveMaskedCanvas.width = aw;
        scratch.liveMaskedCanvas.height = ah;
      }
      const mCtx = scratch.liveMaskedCanvas.getContext('2d');
      if (mCtx) {
        mCtx.save();
        mCtx.clearRect(0, 0, aw, ah);
        mCtx.filter = getFilterCss(settings.colorFilter);
        drawCover(mCtx, activeLive, 0, 0, aw, ah, settings.zoom);
        mCtx.filter = 'none';
        mCtx.globalCompositeOperation = 'destination-in';
        mCtx.drawImage(maskCanvas, 0, 0, aw, ah);
        mCtx.restore();

        compCtx.save();
        compCtx.filter = 'none';
        compCtx.globalAlpha = liveMixAlpha;
        compCtx.drawImage(scratch.liveMaskedCanvas, 0, 0, aw, ah);
        compCtx.restore();
      }
    }
  } else {
    // Standard full-frame Live Photo compositing
    if (baseStill && liveMixAlpha < 0.999) {
      drawCover(compCtx, baseStill, 0, 0, aw, ah, settings.zoom);
    }
    if (activeLive && liveMixAlpha > 0.001) {
      compCtx.globalAlpha = liveMixAlpha;
      drawCover(compCtx, activeLive, 0, 0, aw, ah, settings.zoom);
    }
  }
  compCtx.restore();

  // Clip and blit compositeCanvas to destination
  ctx.save();
  ctx.beginPath();
  const radius = settings.frameStyle === 'polaroid' ? 4 * scale : settings.frameStyle === 'cinema' ? 6 * scale : 0;
  ctx.roundRect(aperture.x, aperture.y, aperture.w, aperture.h, radius);
  ctx.clip();
  ctx.drawImage(scratch.compositeCanvas, aperture.x, aperture.y, aperture.w, aperture.h);

  // Optional editor-only brush mask overlay tint
  if (showMaskOverlay && settings.motionMode === 'cinemagraph' && maskCanvas) {
    ctx.save();
    ctx.globalAlpha = 0.28;
    ctx.drawImage(maskCanvas, aperture.x, aperture.y, aperture.w, aperture.h);
    ctx.restore();
  }

  // Optional LIVE Photo stamp inside aperture
  if (settings.showLiveBadge) {
    drawLiveBadge(
      ctx,
      aperture.x + 18 * scale,
      aperture.y + 18 * scale,
      scale,
      isPlayingLive && liveMixAlpha > 0.25
    );
  }
  ctx.restore();

  // 3. Polaroid / Cinema Caption Chin
  if (settings.frameStyle === 'polaroid') {
    const cardW = width * 0.84;
    const cardH = Math.min(height * 0.84, cardW * 1.28);
    const cardX = (width - cardW) / 2;
    const cardY = (height - cardH) / 2;
    const pad = cardW * 0.065;
    const chinTop = aperture.y + aperture.h;
    const chinBottom = cardY + cardH;
    const chinMidY = (chinTop + chinBottom) / 2;

    const captionText = settings.caption.trim() || 'Live Moment';
    ctx.save();
    ctx.fillStyle = '#18181B';
    ctx.font = `600 ${Math.round(22 * scale)}px "Outfit", "Noto Sans Bengali", sans-serif`;
    ctx.textBaseline = 'middle';
    ctx.fillText(captionText, cardX + pad, chinMidY - 8 * scale, cardW - pad * 2 - 80 * scale);

    ctx.fillStyle = '#71717A';
    ctx.font = `500 ${Math.round(12 * scale)}px "JetBrains Mono", monospace`;
    ctx.fillText('LIVE PHOTO · 9:16', cardX + pad, chinMidY + 18 * scale);
    ctx.restore();
  } else if (settings.frameStyle === 'cinema') {
    const chinY = aperture.y + aperture.h + (height - (aperture.y + aperture.h)) / 2;
    const captionText = settings.caption.trim();
    ctx.save();
    ctx.fillStyle = '#E4E4E7';
    ctx.font = `500 ${Math.round(18 * scale)}px "Outfit", "Noto Sans Bengali", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (captionText) {
      ctx.fillText(captionText, width / 2, chinY - 6 * scale, aperture.w);
    }
    ctx.fillStyle = '#71717A';
    ctx.font = `500 ${Math.round(11 * scale)}px "JetBrains Mono", monospace`;
    ctx.fillText('LIVEFRAME · MOTION STILL', width / 2, captionText ? chinY + 16 * scale : chinY);
    ctx.restore();
  }
}
