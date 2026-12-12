import { useMemo } from 'react';
import { Download, Play, Trash2 } from 'lucide-react';
import { DEMO_SCENES, DemoSceneMeta, generateDemoThumbnail } from '../engine/proceduralScenes';
import { t } from '../i18n';
import { saveOrShareFile } from '../utils/nativeDownload';
import { Language, SavedCreation } from '../types';

interface SamplesAndLibraryProps {
  lang: Language;
  activeSourceId: string;
  savedCreations: SavedCreation[];
  onSelectDemo: (demo: DemoSceneMeta) => void;
  onDeleteCreation: (id: string) => void;
}

export function SamplesAndLibrary({
  lang,
  activeSourceId,
  savedCreations,
  onSelectDemo,
  onDeleteCreation,
}: SamplesAndLibraryProps) {
  const copy = t(lang);

  const demoThumbs = useMemo(() => {
    const map: Record<string, string> = {};
    for (const demo of DEMO_SCENES) {
      map[demo.id] = generateDemoThumbnail(demo.id);
    }
    return map;
  }, []);

  return (
    <div className="flex flex-col gap-16 pt-14 pb-20">
      {/* Studio Sample Clips */}
      <section id="samples" className="scroll-mt-24 flex flex-col gap-6">
        <div className="flex flex-col gap-1">
          <h2 className="font-display text-2xl font-semibold tracking-tight text-zinc-50">
            {copy.samplesHeading}
          </h2>
          <p className="text-sm text-zinc-400">{copy.samplesSub}</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {DEMO_SCENES.map((demo) => {
            const isSelected = activeSourceId === `demo-${demo.id}`;
            const title = lang === 'bn' ? demo.titleBn : demo.titleEn;
            const sub = lang === 'bn' ? demo.subtitleBn : demo.subtitleEn;

            return (
              <button
                key={demo.id}
                type="button"
                onClick={() => onSelectDemo(demo)}
                className={`group text-left rounded-xl border overflow-hidden transition-colors cursor-pointer bg-[#111114] ${
                  isSelected
                    ? 'border-rose-500'
                    : 'border-zinc-800 hover:border-zinc-700'
                }`}
              >
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-zinc-950">
                  <img
                    src={demoThumbs[demo.id]}
                    alt={title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                  <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between text-xs text-zinc-200">
                    <span className="font-mono-tabular">9:16 · {demo.duration.toFixed(1)}s</span>
                    <span className="inline-flex items-center gap-1 font-medium text-rose-400">
                      <Play className="h-3 w-3 fill-current" />
                      {copy.loadPreset}
                    </span>
                  </div>
                </div>
                <div className="p-4 flex flex-col gap-1">
                  <h3 className="font-display text-base font-semibold text-zinc-100 truncate">
                    {title}
                  </h3>
                  <p className="text-xs text-zinc-400 line-clamp-1">{sub}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Saved Live Photos Gallery */}
      <section id="gallery" className="scroll-mt-24 flex flex-col gap-6 border-t border-zinc-800/80 pt-12">
        <div className="flex flex-col gap-1">
          <h2 className="font-display text-2xl font-semibold tracking-tight text-zinc-50">
            {copy.galleryHeading}
          </h2>
          <p className="text-sm text-zinc-400">{copy.gallerySub}</p>
        </div>

        {savedCreations.length === 0 ? (
          <div className="rounded-xl border border-zinc-800 bg-[#111114] px-6 py-10 text-center">
            <p className="text-sm text-zinc-400">{copy.galleryEmpty}</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {savedCreations.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-zinc-800 bg-[#111114] overflow-hidden flex flex-col"
              >
                <div className="relative aspect-[9/12] w-full bg-zinc-950 overflow-hidden">
                  <img
                    src={item.thumbnailDataUrl}
                    alt={item.title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                </div>
                <div className="p-4 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-zinc-100 truncate">{item.title}</h3>
                    <p className="mt-0.5 text-xs text-zinc-400 font-mono-tabular truncate">
                      {item.aspectRatio} · {item.durationLabel}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        void saveOrShareFile({
                          fileName: `${item.title.slice(0, 20) || 'liveframe'}.png`,
                          dataUrl: item.thumbnailDataUrl,
                          title: item.title,
                        });
                      }}
                      aria-label={copy.quickDownload}
                      className="p-2 text-zinc-400 hover:text-zinc-100 transition-colors cursor-pointer"
                    >
                      <Download className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteCreation(item.id)}
                      aria-label={copy.deleteItem}
                      className="p-2 text-zinc-500 hover:text-rose-400 transition-colors cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* TikTok Posting Guide */}
      <section id="guide" className="scroll-mt-24 flex flex-col gap-6 border-t border-zinc-800/80 pt-12">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-zinc-50">
          {copy.guideHeading}
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {copy.guideSteps.map((step) => (
            <div
              key={step.title}
              className="border-t border-zinc-800 pt-4 flex flex-col gap-2"
            >
              <h3 className="font-display text-base font-semibold text-zinc-100">
                {step.title}
              </h3>
              <p className="text-sm leading-relaxed text-zinc-400">{step.body}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
