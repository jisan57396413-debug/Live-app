import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import { LivePhotoStage } from './components/LivePhotoStage';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { SamplesAndLibrary } from './components/SamplesAndLibrary';
import { StudioInspector } from './components/StudioInspector';
import { TopBar } from './components/TopBar';
import { exportKeyPhotoPng, exportLivePhotoVideo } from './engine/exportVideo';
import { DEMO_SCENES, DemoSceneMeta, demoMetaToSource } from './engine/proceduralScenes';
import { t } from './i18n';
import { saveOrShareFile } from './utils/nativeDownload';
import {
  ExportResult,
  Language,
  LivePhotoSettings,
  SavedCreation,
  VideoSource,
} from './types';

const STORAGE_KEY = 'liveframe_saved_creations_v1';

const DEFAULT_SETTINGS: LivePhotoSettings = {
  motionMode: 'live-reveal',
  frameStyle: 'polaroid',
  colorFilter: 'none',
  aspectRatio: '9:16',
  trimStart: 0.4,
  trimEnd: 3.4,
  keyTime: 1.0,
  speed: 1.0,
  holdDuration: 0.6,
  loopCount: 2,
  showLiveBadge: true,
  caption: 'Live Moment',
  zoom: 1.0,
  includeAudio: false,
  exportResolution: '1080p',
  brushSize: 38,
  brushMode: 'reveal',
};

function initDefaultMaskCanvas(mode: 'center' | 'freeze-all' | 'live-all' = 'center'): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 270;
  c.height = 480;
  const ctx = c.getContext('2d');
  if (ctx) {
    if (mode === 'live-all') {
      ctx.fillStyle = 'rgba(244, 63, 94, 1)';
      ctx.fillRect(0, 0, c.width, c.height);
    } else if (mode === 'center') {
      const grad = ctx.createRadialGradient(
        c.width * 0.5,
        c.height * 0.45,
        c.width * 0.08,
        c.width * 0.5,
        c.height * 0.45,
        c.width * 0.42
      );
      grad.addColorStop(0, 'rgba(244, 63, 94, 1)');
      grad.addColorStop(1, 'rgba(244, 63, 94, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, c.width, c.height);
    }
  }
  return c;
}

export default function App() {
  const [lang, setLang] = useState<Language>('bn');
  const copy = t(lang);

  const [source, setSource] = useState<VideoSource>(() =>
    demoMetaToSource(DEMO_SCENES[0], 'bn')
  );
  const [settings, setSettings] = useState<LivePhotoSettings>(DEFAULT_SETTINGS);
  const [isLoadingVideo, setIsLoadingVideo] = useState(false);
  const [videoError, setVideoError] = useState<string | null>(null);

  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportResult, setExportResult] = useState<ExportResult | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);

  const [savedCreations, setSavedCreations] = useState<SavedCreation[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? (JSON.parse(raw) as SavedCreation[]) : [];
    } catch {
      return [];
    }
  });

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const [activeVideoEl, setActiveVideoEl] = useState<HTMLVideoElement | null>(null);
  const maskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [, setMaskRevision] = useState(0);

  if (!maskCanvasRef.current) {
    maskCanvasRef.current = initDefaultMaskCanvas('center');
  }

  // Sync demo source title when language toggles
  useEffect(() => {
    if (source.kind === 'procedural' && source.demoId) {
      const found = DEMO_SCENES.find((d) => d.id === source.demoId);
      if (found) {
        setSource((prev) => ({
          ...prev,
          name: lang === 'bn' ? found.titleBn : found.titleEn,
        }));
      }
    }
  }, [lang, source.kind, source.demoId]);

  // Persist saved creations to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(savedCreations));
    } catch {
      // Ignore quota exceeded safely
    }
  }, [savedCreations]);

  // Revoke previous uploaded object URL on unmount
  useEffect(() => {
    return () => {
      if (source.kind === 'uploaded' && source.url) {
        URL.revokeObjectURL(source.url);
      }
      if (exportResult?.blobUrl) {
        URL.revokeObjectURL(exportResult.blobUrl);
      }
    };
  }, [source, exportResult]);

  const handleUpdateSettings = useCallback((patch: Partial<LivePhotoSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleUploadClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileSelected = useCallback((file: File) => {
    setVideoError(null);
    setIsLoadingVideo(true);
    setExportResult(null);

    const objectUrl = URL.createObjectURL(file);
    const vid = videoElRef.current || document.createElement('video');
    videoElRef.current = vid;
    vid.playsInline = true;
    vid.muted = true;
    vid.crossOrigin = 'anonymous';
    vid.preload = 'auto';
    vid.src = objectUrl;

    const cleanupListeners = () => {
      vid.onloadeddata = null;
      vid.onerror = null;
    };

    vid.onloadeddata = () => {
      cleanupListeners();
      const dur = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : 4.0;
      const trimEnd = Math.min(dur, Math.max(1.5, Math.min(dur, 4.0)));
      const keyTime = Math.min(dur * 0.25, trimEnd * 0.5);

      const vidAny = vid as unknown as {
        mozHasAudio?: boolean;
        webkitAudioDecodedByteCount?: number;
        audioTracks?: { length: number };
      };
      const hasAudio =
        typeof vidAny.mozHasAudio === 'boolean'
          ? vidAny.mozHasAudio
          : typeof vidAny.audioTracks?.length === 'number'
            ? vidAny.audioTracks.length > 0
            : true;

      setSource((prev) => {
        if (prev.kind === 'uploaded' && prev.url) {
          URL.revokeObjectURL(prev.url);
        }
        return {
          id: `upload-${Date.now()}`,
          name: file.name.replace(/\.[^.]+$/, ''),
          kind: 'uploaded',
          url: objectUrl,
          duration: dur,
          width: vid.videoWidth || 720,
          height: vid.videoHeight || 1280,
          hasAudio,
        };
      });

      setSettings((prev) => ({
        ...prev,
        trimStart: 0,
        trimEnd,
        keyTime,
      }));
      setActiveVideoEl(vid);
      setIsLoadingVideo(false);
    };

    vid.onerror = () => {
      cleanupListeners();
      URL.revokeObjectURL(objectUrl);
      setIsLoadingVideo(false);
      setVideoError(copy.errorVideo);
    };
  }, [copy.errorVideo]);

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleFileSelected(file);
    }
    e.target.value = '';
  };

  const handleSelectDemo = (demo: DemoSceneMeta) => {
    setVideoError(null);
    setExportResult(null);
    setActiveVideoEl(null);
    setSource(demoMetaToSource(demo, lang));
    setSettings((prev) => ({
      ...prev,
      trimStart: 0.4,
      trimEnd: 3.4,
      keyTime: 1.0,
    }));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleResetMask = (mode: 'freeze-all' | 'live-all') => {
    const next = initDefaultMaskCanvas(mode);
    if (maskCanvasRef.current) {
      const ctx = maskCanvasRef.current.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, maskCanvasRef.current.width, maskCanvasRef.current.height);
        ctx.drawImage(next, 0, 0);
      }
    } else {
      maskCanvasRef.current = next;
    }
    setMaskRevision((n) => n + 1);
  };

  const handleExportVideo = async () => {
    setExportError(null);
    setIsExporting(true);
    setExportProgress(2);
    setJustSaved(false);
    try {
      if (exportResult?.blobUrl) {
        URL.revokeObjectURL(exportResult.blobUrl);
      }
      const res = await exportLivePhotoVideo(
        source,
        settings,
        maskCanvasRef.current,
        (pct) => setExportProgress(pct)
      );
      setExportResult(res);

      const fileName = `${(settings.caption.trim() || source.name || 'liveframe-tiktok').slice(0, 28)}.${res.extension}`;
      await saveOrShareFile({
        fileName,
        blobUrl: res.blobUrl,
        title: settings.caption.trim() || source.name,
      });
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : 'Export failed. Please try another browser or clip.'
      );
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportKeyPhoto = async () => {
    try {
      const dataUrl = await exportKeyPhotoPng(
        source,
        activeVideoEl,
        settings,
        maskCanvasRef.current
      );
      await saveOrShareFile({
        fileName: `${source.name.slice(0, 24) || 'liveframe'}-photo.png`,
        dataUrl,
        title: settings.caption.trim() || source.name,
      });
    } catch {
      setExportError('Could not export Key Photo PNG.');
    }
  };

  const handleSaveToLibrary = async () => {
    try {
      const thumb = await exportKeyPhotoPng(
        source,
        activeVideoEl,
        { ...settings, exportResolution: '720p' },
        maskCanvasRef.current
      );
      const item: SavedCreation = {
        id: `saved-${Date.now()}`,
        title: settings.caption.trim() || source.name,
        thumbnailDataUrl: thumb,
        createdAt: Date.now(),
        motionMode: settings.motionMode,
        frameStyle: settings.frameStyle,
        aspectRatio: settings.aspectRatio,
        durationLabel: exportResult ? `${exportResult.durationSec.toFixed(1)}s` : `${(settings.trimEnd - settings.trimStart).toFixed(1)}s`,
      };
      setSavedCreations((prev) => [item, ...prev].slice(0, 12));
      setJustSaved(true);
    } catch {
      // Ignore save error silently
    }
  };

  const handleDeleteCreation = (id: string) => {
    setSavedCreations((prev) => prev.filter((item) => item.id !== id));
  };

  return (
    <div className="min-h-screen bg-[#09090B] text-zinc-100">
      <input
        ref={fileInputRef}
        type="file"
        accept="video/*"
        onChange={handleFileInputChange}
        className="hidden"
      />

      <TopBar lang={lang} onUploadClick={handleUploadClick} />

      <main className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8 pt-6">
        {/* Workspace Title & Language Switcher Row (outside TopBar per contract) */}
        <section id="studio" className="scroll-mt-20">
          <div className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b border-zinc-800/80">
            <div className="max-w-2xl">
              <h1
                className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-zinc-50"
                style={{ textWrap: 'balance' }}
              >
                {lang === 'bn'
                  ? 'যেকোনো ভিডিওকে টিকটক লাইভ ফটোতে রূপান্তর করুন'
                  : 'Turn any video into a TikTok-ready Live Photo'}
              </h1>
              <p className="mt-1.5 text-sm text-zinc-400">
                {copy.dropSub}
              </p>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <PWAInstallButton lang={lang} />

              <button
                type="button"
                onClick={handleUploadClick}
                className="hidden sm:inline-flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:border-zinc-700 hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Upload className="h-3.5 w-3.5 text-rose-400" />
                <span>{copy.chooseFile}</span>
              </button>

              <div
                role="group"
                aria-label="Language"
                className="flex items-center rounded-lg border border-zinc-800 bg-zinc-900 p-0.5"
              >
                <button
                  type="button"
                  onClick={() => setLang('bn')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    lang === 'bn' ? 'bg-zinc-100 text-zinc-950' : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  বাংলা
                </button>
                <button
                  type="button"
                  onClick={() => setLang('en')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    lang === 'en' ? 'bg-zinc-100 text-zinc-950' : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  EN
                </button>
              </div>
            </div>
          </div>

          {/* Primary 2-Column Studio Grid */}
          <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 xl:col-span-8">
              <LivePhotoStage
                lang={lang}
                source={source}
                settings={settings}
                videoEl={activeVideoEl}
                maskCanvas={maskCanvasRef.current}
                isLoadingVideo={isLoadingVideo}
                videoError={videoError}
                isExporting={isExporting}
                exportProgress={exportProgress}
                onUpdateSettings={handleUpdateSettings}
                onUploadFile={handleFileSelected}
                onUploadClick={handleUploadClick}
                onMaskChanged={() => setMaskRevision((n) => n + 1)}
                onQuickDownloadVideo={handleExportVideo}
              />
            </div>

            <div className="lg:col-span-5 xl:col-span-4">
              <StudioInspector
                lang={lang}
                source={source}
                settings={settings}
                isExporting={isExporting}
                exportProgress={exportProgress}
                exportResult={exportResult}
                exportError={exportError}
                justSaved={justSaved}
                onUpdateSettings={handleUpdateSettings}
                onResetMask={handleResetMask}
                onExportVideo={handleExportVideo}
                onExportKeyPhoto={handleExportKeyPhoto}
                onSaveToLibrary={handleSaveToLibrary}
              />
            </div>
          </div>
        </section>

        <SamplesAndLibrary
          lang={lang}
          activeSourceId={source.id}
          savedCreations={savedCreations}
          onSelectDemo={handleSelectDemo}
          onDeleteCreation={handleDeleteCreation}
        />
      </main>

      <footer className="border-t border-zinc-800/80 py-6 text-center text-xs text-zinc-500">
        <div className="mx-auto max-w-[1440px] px-4 flex flex-wrap items-center justify-between gap-4">
          <span>LiveFrame Studio</span>
          <span>9:16 TikTok Live Photo Converter</span>
        </div>
      </footer>

      <OfflineIndicator lang={lang} />
    </div>
  );
}
