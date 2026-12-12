import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result as string;
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('Failed to encode file'));
    reader.readAsDataURL(blob);
  });
}

function dataUrlToBase64(dataUrl: string): string {
  return dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
}

export async function saveOrShareFile(options: {
  fileName: string;
  blobUrl?: string;
  dataUrl?: string;
  title?: string;
}) {
  const { fileName, blobUrl, dataUrl, title } = options;

  if (Capacitor.isNativePlatform()) {
    let base64Data = '';
    if (dataUrl) {
      base64Data = dataUrlToBase64(dataUrl);
    } else if (blobUrl) {
      const resp = await fetch(blobUrl);
      const blob = await resp.blob();
      base64Data = await blobToBase64(blob);
    }

    if (!base64Data) return;

    const saved = await Filesystem.writeFile({
      path: fileName,
      data: base64Data,
      directory: Directory.Cache,
    });

    await Share.share({
      title: title || 'LiveFrame Studio',
      text: 'TikTok Live Photo',
      url: saved.uri,
    });
    return;
  }

  // Standard Web / PWA download
  const href = dataUrl || blobUrl;
  if (!href) return;
  const a = document.createElement('a');
  a.href = href;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
}
