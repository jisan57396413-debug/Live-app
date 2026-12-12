import { Upload } from 'lucide-react';
import { t } from '../i18n';
import { Language } from '../types';

interface TopBarProps {
  lang: Language;
  onUploadClick: () => void;
}

export function TopBar({ lang, onUploadClick }: TopBarProps) {
  const copy = t(lang);

  return (
    <header className="sticky top-0 z-40 border-b border-zinc-800/80 bg-[#09090B]/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Single-element Brand Wordmark */}
        <a
          href="#studio"
          className="font-display text-xl font-bold tracking-tight text-zinc-50 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 rounded"
        >
          {copy.brand}
        </a>

        {/* Zone 2: 4 concise single-line nav links */}
        <nav
          aria-label="Primary"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-zinc-400"
        >
          <a
            href="#studio"
            className="whitespace-nowrap shrink-0 py-1 hover:text-zinc-100 transition-colors"
          >
            {copy.navStudio}
          </a>
          <a
            href="#samples"
            className="whitespace-nowrap shrink-0 py-1 hover:text-zinc-100 transition-colors"
          >
            {copy.navSamples}
          </a>
          <a
            href="#gallery"
            className="whitespace-nowrap shrink-0 py-1 hover:text-zinc-100 transition-colors"
          >
            {copy.navGallery}
          </a>
          <a
            href="#guide"
            className="whitespace-nowrap shrink-0 py-1 hover:text-zinc-100 transition-colors"
          >
            {copy.navGuide}
          </a>
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onUploadClick}
            className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-500 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
          >
            <Upload className="h-4 w-4 shrink-0" />
            <span>{copy.uploadVideo}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
