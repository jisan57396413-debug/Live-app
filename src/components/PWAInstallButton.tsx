import { useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Check, Copy, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import { Language } from '../types';

interface PWAInstallButtonProps {
  lang: Language;
}

export function PWAInstallButton({ lang }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copied, setCopied] = useState(false);

  if (isInstalled || Capacitor.isNativePlatform()) {
    return null;
  }

  const label = lang === 'bn' ? 'অ্যাপ ইনস্টল' : 'Install App';

  const handleClick = async () => {
    if (isInstallable) {
      const ok = await install();
      if (ok) return;
    }
    setShowGuide(true);
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-100 hover:border-rose-500/60 hover:bg-zinc-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
      >
        <Smartphone className="h-3.5 w-3.5 text-rose-400 shrink-0" />
        <span>{label}</span>
      </button>

      {showGuide && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-zinc-800 bg-[#111114] p-6 shadow-2xl flex flex-col gap-4">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <img
                  src="/pwa-192x192.png"
                  alt="LiveFrame App Icon"
                  className="h-11 w-11 rounded-xl border border-zinc-800 shrink-0"
                />
                <div>
                  <h3 className="font-display text-base font-semibold text-zinc-50">
                    {lang === 'bn' ? 'ফোন বা কম্পিউটারে অ্যাপ ইনস্টল করুন' : 'Install LiveFrame as an App'}
                  </h3>
                  <p className="text-xs text-zinc-400">
                    {lang === 'bn' ? 'অফলাইন সাপোর্ট সহ পূর্ণাঙ্গ স্ট্যান্ডঅ্যালোন অ্যাপ' : 'Standalone app with offline support'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close"
                className="p-1 text-zinc-400 hover:text-zinc-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="text-sm text-zinc-300 space-y-2 border-t border-zinc-800 pt-3">
                <li>
                  {lang === 'bn'
                    ? '১. সাফারি ব্রাউজারের নিচে Share আইকনে ট্যাপ করুন।'
                    : '1. Tap the Share button in the Safari toolbar.'}
                </li>
                <li>
                  {lang === 'bn'
                    ? '২. স্ক্রল করে "Add to Home Screen" অপশনটি বেছে নিন।'
                    : '2. Scroll down and tap "Add to Home Screen".'}
                </li>
              </ol>
            ) : (
              <ol className="text-sm text-zinc-300 space-y-2 border-t border-zinc-800 pt-3">
                <li>
                  {lang === 'bn'
                    ? '১. নিচের লিংকটি কপি করে আপনার ব্রাউজারের নতুন ট্যাবে খুলুন।'
                    : '1. Copy the app link below and open it directly in Chrome or Edge.'}
                </li>
                <li>
                  {lang === 'bn'
                    ? '২. ব্রাউজার মেনু (⋮) থেকে "Install App" বা "Add to Home Screen" এ ট্যাপ করুন।'
                    : '2. Click the install icon in the address bar or Menu (⋮) → "Install app".'}
                </li>
              </ol>
            )}

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleCopyUrl}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-500 transition-colors cursor-pointer whitespace-nowrap"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>
                  {copied
                    ? lang === 'bn'
                      ? 'লিংক কপি হয়েছে'
                      : 'Link Copied'
                    : lang === 'bn'
                      ? 'অ্যাপ লিংক কপি করুন'
                      : 'Copy App Link'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="rounded-lg border border-zinc-800 bg-zinc-900 px-4 py-2 text-xs font-medium text-zinc-300 hover:text-zinc-100 cursor-pointer whitespace-nowrap"
              >
                {lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function OfflineIndicator({ lang }: { lang: Language }) {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg border border-amber-500/40 bg-zinc-950/95 px-3 py-2 text-xs font-medium text-amber-300 shadow-lg">
      <WifiOff className="h-3.5 w-3.5 shrink-0" />
      <span>
        {lang === 'bn'
          ? 'অফলাইন মোড — স্টুডিও সচল রয়েছে'
          : 'Offline mode — Studio ready'}
      </span>
    </div>
  );
}
