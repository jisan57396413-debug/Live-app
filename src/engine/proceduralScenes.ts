import { DemoSceneId, VideoSource } from '../types';

export interface DemoSceneMeta {
  id: DemoSceneId;
  titleBn: string;
  titleEn: string;
  subtitleBn: string;
  subtitleEn: string;
  duration: number;
  width: number;
  height: number;
}

export const DEMO_SCENES: DemoSceneMeta[] = [
  {
    id: 'rain-neon',
    titleBn: 'বৃষ্টির রাত ও নিয়ন আলো',
    titleEn: 'Rainy Night Neon',
    subtitleBn: 'জানালার কাঁচের বৃষ্টির ফোঁটা ও শহরের আলো',
    subtitleEn: 'Window raindrops & glowing city bokeh',
    duration: 4.0,
    width: 720,
    height: 1280,
  },
  {
    id: 'sunset-ocean',
    titleBn: 'গোধূলি সমুদ্রের ঢেউ',
    titleEn: 'Golden Ocean Tide',
    subtitleBn: 'সোনালি সূর্যাস্ত ও শান্ত ঢেউয়ের ছন্দ',
    subtitleEn: 'Warm sunset reflection on rolling waves',
    duration: 4.0,
    width: 720,
    height: 1280,
  },
  {
    id: 'vinyl-coffee',
    titleBn: 'সকালের কফি ও ভিনাইল',
    titleEn: 'Morning Vinyl & Steam',
    subtitleBn: 'উষ্ণ কফির ধোঁয়া ও ঘূর্ণায়মান রেকর্ড',
    subtitleEn: 'Sunlit rising steam beside spinning vinyl',
    duration: 4.0,
    width: 720,
    height: 1280,
  },
];

export function demoMetaToSource(meta: DemoSceneMeta, lang: 'bn' | 'en'): VideoSource {
  return {
    id: `demo-${meta.id}`,
    name: lang === 'bn' ? meta.titleBn : meta.titleEn,
    kind: 'procedural',
    demoId: meta.id,
    duration: meta.duration,
    width: meta.width,
    height: meta.height,
    hasAudio: false,
  };
}

/**
 * Deterministic 60fps procedural video renderer for instant zero-latency testing
 * of Key Frames, Boomerang, Live Reveal, and Cinemagraph Brush.
 */
export function drawProceduralScene(
  ctx: CanvasRenderingContext2D,
  sceneId: DemoSceneId,
  timeSec: number,
  width: number,
  height: number
) {
  const t = ((timeSec % 4.0) + 4.0) % 4.0;
  const phase = (t / 4.0) * Math.PI * 2;

  ctx.save();

  if (sceneId === 'rain-neon') {
    // Deep moody midnight gradient sky/cityscape
    const bg = ctx.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, '#090D16');
    bg.addColorStop(0.55, '#131829');
    bg.addColorStop(1, '#1A1020');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    // Distant glowing bokeh orbs (drifting gently)
    const orbs = [
      { x: 0.22, y: 0.28, r: 0.14, color: 'rgba(244, 63, 94, 0.34)', dx: 0.015, dy: 0.01 },
      { x: 0.72, y: 0.24, r: 0.17, color: 'rgba(56, 189, 248, 0.28)', dx: -0.012, dy: 0.014 },
      { x: 0.48, y: 0.42, r: 0.20, color: 'rgba(251, 146, 60, 0.24)', dx: 0.01, dy: -0.01 },
      { x: 0.80, y: 0.56, r: 0.13, color: 'rgba(244, 63, 94, 0.26)', dx: -0.015, dy: 0.012 },
      { x: 0.20, y: 0.65, r: 0.15, color: 'rgba(14, 165, 233, 0.25)', dx: 0.018, dy: -0.008 },
      { x: 0.54, y: 0.72, r: 0.16, color: 'rgba(250, 204, 21, 0.20)', dx: -0.01, dy: 0.01 },
    ];
    for (let i = 0; i < orbs.length; i++) {
      const o = orbs[i];
      const ox = (o.x + Math.sin(phase + i) * o.dx) * width;
      const oy = (o.y + Math.cos(phase + i * 1.3) * o.dy) * height;
      const rad = o.r * width;
      const grad = ctx.createRadialGradient(ox, oy, rad * 0.1, ox, oy, rad);
      grad.addColorStop(0, o.color);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(ox, oy, rad, 0, Math.PI * 2);
      ctx.fill();
    }

    // Silhouette city skyline at lower third (ideal frozen element for cinemagraph!)
    ctx.fillStyle = '#07090F';
    const buildings = [
      [0, 0.70, 0.18, 0.30],
      [0.16, 0.62, 0.14, 0.38],
      [0.29, 0.74, 0.16, 0.26],
      [0.44, 0.58, 0.18, 0.42],
      [0.61, 0.67, 0.15, 0.33],
      [0.75, 0.60, 0.25, 0.40],
    ];
    for (const [bx, by, bw, bh] of buildings) {
      ctx.fillRect(bx * width, by * height, bw * width + 2, bh * height);
    }

    // Crisp static window sill reflection & lit windows
    ctx.fillStyle = 'rgba(253, 224, 71, 0.55)';
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 3; col++) {
        if ((row + col) % 2 === 0) {
          ctx.fillRect(
            (0.47 + col * 0.045) * width,
            (0.62 + row * 0.035) * height,
            width * 0.02,
            height * 0.015
          );
        }
      }
    }

    // Falling rain streaks (loop seamlessly over 4s)
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.38)';
    ctx.lineCap = 'round';
    for (let i = 0; i < 65; i++) {
      const seed = i * 73.13;
      const xBase = ((Math.sin(seed) * 0.5 + 0.5) * 1.1 - 0.05) * width;
      const speedFactor = 1 + (i % 3);
      const progress = ((t / 4.0) * speedFactor + (i * 0.173) % 1) % 1;
      const y = progress * (height + 80) - 40;
      const len = (18 + (i % 4) * 9) * (height / 1280);
      ctx.lineWidth = (1.1 + (i % 2) * 0.7) * (width / 720);
      ctx.beginPath();
      ctx.moveTo(xBase, y);
      ctx.lineTo(xBase - len * 0.14, y + len);
      ctx.stroke();
    }

    // Large glass raindrops sliding down
    for (let i = 0; i < 14; i++) {
      const rx = ((Math.cos(i * 41.7) * 0.5 + 0.5) * 0.86 + 0.07) * width;
      const prog = ((t / 4.0) + (i * 0.23)) % 1;
      const ry = prog * height;
      const rad = (4 + (i % 3) * 2) * (width / 720);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.beginPath();
      ctx.arc(rx, ry, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  } else if (sceneId === 'sunset-ocean') {
    // Warm dusk horizon sky
    const sky = ctx.createLinearGradient(0, 0, 0, height * 0.56);
    sky.addColorStop(0, '#1E1B2E');
    sky.addColorStop(0.45, '#7C2D48');
    sky.addColorStop(0.85, '#EA580C');
    sky.addColorStop(1, '#FDBA74');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height * 0.56);

    // Sun hovering near horizon (subtle breath)
    const sunY = height * 0.44 + Math.sin(phase) * (height * 0.006);
    const sunR = width * 0.15;
    const sunGlow = ctx.createRadialGradient(width * 0.5, sunY, sunR * 0.2, width * 0.5, sunY, sunR * 2.2);
    sunGlow.addColorStop(0, '#FEF08A');
    sunGlow.addColorStop(0.35, 'rgba(251, 146, 60, 0.65)');
    sunGlow.addColorStop(1, 'rgba(251, 146, 60, 0)');
    ctx.fillStyle = sunGlow;
    ctx.beginPath();
    ctx.arc(width * 0.5, sunY, sunR * 2.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FEF9C3';
    ctx.beginPath();
    ctx.arc(width * 0.5, sunY, sunR * 0.72, 0, Math.PI * 2);
    ctx.fill();

    // Soft drifting clouds
    ctx.fillStyle = 'rgba(255, 237, 213, 0.18)';
    for (let c = 0; c < 4; c++) {
      const cx = (((c * 0.32 + (t / 4.0) * 0.15) % 1.3) - 0.15) * width;
      const cy = (0.16 + c * 0.065) * height;
      ctx.beginPath();
      ctx.ellipse(cx, cy, width * 0.22, height * 0.022, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Ocean base
    const sea = ctx.createLinearGradient(0, height * 0.54, 0, height);
    sea.addColorStop(0, '#451A2B');
    sea.addColorStop(0.4, '#17253B');
    sea.addColorStop(1, '#090E1A');
    ctx.fillStyle = sea;
    ctx.fillRect(0, height * 0.54, width, height * 0.46);

    // Animated golden shimmer column & waves
    for (let w = 0; w < 22; w++) {
      const rowRatio = w / 22;
      const wy = height * (0.55 + rowRatio * 0.44);
      const waveAmp = (4 + rowRatio * 10) * (height / 1280);
      const shimmerW = width * (0.12 + rowRatio * 0.42);
      const offsetX = Math.sin(phase * 2 + w * 0.7) * (width * 0.04);

      ctx.strokeStyle = `rgba(253, 186, 116, ${0.42 - rowRatio * 0.22})`;
      ctx.lineWidth = (2 + rowRatio * 3.5) * (height / 1280);
      ctx.beginPath();
      for (let x = -20; x <= width + 20; x += 24) {
        const y = wy + Math.sin((x / width) * 6 + phase + w) * waveAmp;
        if (x === -20) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // Sun reflection glint
      ctx.fillStyle = `rgba(254, 240, 138, ${0.48 - rowRatio * 0.28})`;
      ctx.beginPath();
      ctx.ellipse(width * 0.5 + offsetX, wy, shimmerW * 0.35, 3 + rowRatio * 3, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Static foreground rocky shore silhouette (great contrast for Cinemagraph)
    ctx.fillStyle = '#09090D';
    ctx.beginPath();
    ctx.moveTo(0, height * 0.88);
    ctx.quadraticCurveTo(width * 0.25, height * 0.81, width * 0.52, height * 0.90);
    ctx.quadraticCurveTo(width * 0.78, height * 0.84, width, height * 0.89);
    ctx.lineTo(width, height);
    ctx.lineTo(0, height);
    ctx.closePath();
    ctx.fill();
  } else {
    // vinyl-coffee: Warm sunlit studio table with spinning vinyl & rising steam
    const bg = ctx.createLinearGradient(0, 0, width, height);
    bg.addColorStop(0, '#1C1613');
    bg.addColorStop(0.5, '#291E18');
    bg.addColorStop(1, '#120E0C');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    // Diagonal window sunlight beam
    ctx.save();
    ctx.fillStyle = 'rgba(253, 224, 171, 0.08)';
    ctx.beginPath();
    ctx.moveTo(width * 0.1, 0);
    ctx.lineTo(width * 0.65, 0);
    ctx.lineTo(width * 0.95, height);
    ctx.lineTo(width * 0.3, height);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Turntable plinth (static)
    const cx = width * 0.5;
    const cy = height * 0.40;
    const recR = width * 0.33;
    ctx.fillStyle = '#18181B';
    ctx.strokeStyle = '#3F3F46';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(cx - recR * 1.15, cy - recR * 1.15, recR * 2.3, recR * 2.3, 24);
    ctx.fill();
    ctx.stroke();

    // Spinning Vinyl Record
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(phase); // 1 full seamless revolution over 4s!
    ctx.fillStyle = '#09090B';
    ctx.beginPath();
    ctx.arc(0, 0, recR, 0, Math.PI * 2);
    ctx.fill();

    // Vinyl grooves
    for (let g = 0.42; g < 0.95; g += 0.07) {
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, recR * g, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Rotating specular highlight wedge
    const spec = ctx.createRadialGradient(0, 0, recR * 0.25, 0, 0, recR);
    spec.addColorStop(0, 'rgba(255,255,255,0)');
    spec.addColorStop(0.5, 'rgba(255,255,255,0.07)');
    spec.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = spec;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, recR, -0.35, 0.35);
    ctx.closePath();
    ctx.fill();

    // Center red-rose record label with marker line so spin is unmistakably visible
    ctx.fillStyle = '#E11D48';
    ctx.beginPath();
    ctx.arc(0, 0, recR * 0.32, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FEF3C7';
    ctx.fillRect(-recR * 0.22, -3, recR * 0.14, 6);
    ctx.fillStyle = '#09090B';
    ctx.beginPath();
    ctx.arc(0, 0, recR * 0.05, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Tonearm resting on record
    ctx.strokeStyle = '#D4D4D8';
    ctx.lineWidth = 6 * (width / 720);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx + recR * 0.95, cy - recR * 0.85);
    ctx.lineTo(cx + recR * 0.85, cy + recR * 0.1);
    ctx.lineTo(cx + recR * 0.55, cy + recR * 0.42);
    ctx.stroke();

    // Ceramic coffee mug in lower foreground
    const mugX = width * 0.5;
    const mugY = height * 0.78;
    const mugR = width * 0.14;
    ctx.fillStyle = '#F5F0E6';
    ctx.beginPath();
    ctx.arc(mugX, mugY, mugR, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3B2314';
    ctx.beginPath();
    ctx.arc(mugX, mugY, mugR * 0.82, 0, Math.PI * 2);
    ctx.fill();

    // Rising wispy coffee steam curls (loop seamlessly over 4s)
    for (let s = 0; s < 5; s++) {
      const prog = ((t / 4.0) + s * 0.2) % 1;
      const sx = mugX + Math.sin(prog * Math.PI * 3 + s) * (width * 0.045);
      const sy = mugY - prog * (height * 0.16);
      const alpha = Math.sin(prog * Math.PI) * 0.35;
      const rad = (10 + prog * 22) * (width / 720);
      ctx.fillStyle = `rgba(255, 250, 240, ${alpha})`;
      ctx.beginPath();
      ctx.arc(sx, sy, rad, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

export function generateDemoThumbnail(sceneId: DemoSceneId): string {
  const canvas = document.createElement('canvas');
  canvas.width = 270;
  canvas.height = 480;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    drawProceduralScene(ctx, sceneId, 1.2, 270, 480);
  }
  return canvas.toDataURL('image/jpeg', 0.82);
}
