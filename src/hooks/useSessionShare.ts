import { useCallback, useEffect, useState } from 'react';
import { brandMarkSvg } from '@/lib/brandMark';
import { trackUsage } from '@/lib/usageLog';

// Logo dessiné sur l'image partagée : même source que l'écran d'accueil (brandMark.ts).
const LOGO_SRC = `data:image/svg+xml;base64,${btoa(brandMarkSvg())}`;

// Celles que dessinent shareCard.ts et storyDraw.ts.
const SHARE_FONTS = ["400 40px 'Space Grotesk'", "500 40px 'Space Grotesk'", "600 40px 'Space Grotesk'", "700 40px 'Space Grotesk'", "700 40px 'JetBrains Mono'"];

const loadImage = (src: string) => new Promise<HTMLImageElement>((resolve, reject) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = reject;
  img.src = src;
});

/** Les polices ne sont chargées par le navigateur que si l'écran s'en sert : à demander d'avance,
 *  dès l'écran qui porte le bouton Partager. Ne rejette jamais (au pire, police de secours). */
export function loadShareFonts(): Promise<unknown> {
  return Promise.all(SHARE_FONTS.map(async font => { try { await document.fonts?.load?.(font); } catch { /* police de secours */ } }));
}

// Turns a data: URL (from canvas.toDataURL, itself synchronous) into a Blob without any async step.
function dataUrlToBlob(dataUrl: string): Blob {
  const [header, base64] = dataUrl.split(',');
  const mime = header.match(/:(.*?);/)?.[1] ?? 'image/png';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

const pngOf = (canvas: HTMLCanvasElement) => dataUrlToBlob(canvas.toDataURL('image/png'));

/** Copier une image : absent des vieux navigateurs, le bouton n'est alors pas montré. */
export const canCopyImage = (): boolean => typeof ClipboardItem !== 'undefined' && !!navigator.clipboard?.write;

/**
 * Partage une séance sous forme d'image. Le SEUL chemin de partage d'une séance : tout bouton
 * « Partager » doit passer par ici, jamais par un `navigator.share({ text })`.
 * L'image est déjà dessinée à l'écran quand on touche le bouton : aucun `await` avant
 * navigator.share, sinon l'iPhone refuse le partage (il ne l'accepte que dans la foulée du toucher).
 */
export function useSessionShare() {
  const [logo, setLogo] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    let alive = true;
    loadImage(LOGO_SRC).then(img => { if (alive) setLogo(img); }).catch(() => { /* logo inclus dans l'app */ });
    return () => { alive = false; };
  }, []);

  const share = useCallback(async (canvas: HTMLCanvasElement, filename: string, model: string) => {
    trackUsage('share_image', model);
    const blob = pngOf(canvas);
    const file = new File([blob], filename, { type: 'image/png' });
    if (navigator.share && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
      } catch (err) {
        // AbortError = she dismissed the share sheet herself; InvalidStateError = the sheet is
        // already open (double tap). Nothing to do for either. Anything else falls back to a
        // direct download instead of silently doing nothing.
        if (!['AbortError', 'InvalidStateError'].includes((err as { name?: string })?.name ?? '')) downloadBlob(blob, file.name);
      }
    } else {
      downloadBlob(blob, file.name);
    }
  }, []);

  /** Copie le PNG, à coller dans la story. Rend faux si le téléphone refuse. */
  const copy = useCallback(async (canvas: HTMLCanvasElement, model: string): Promise<boolean> => {
    trackUsage('copy_image', model);
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngOf(canvas) })]);
      return true;
    } catch { return false; }
  }, []);

  return { logo, share, copy };
}
