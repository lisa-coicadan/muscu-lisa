import { useCallback, useEffect, useRef } from 'react';
import { brandMarkSvg } from '@/lib/brandMark';
import { drawShareCard } from '@/lib/shareCard';
import { sessionShareCard, sessionShareColor, SessionShareInput } from '@/lib/sessionShareCard';
import { trackUsage } from '@/lib/usageLog';

// Logo dessiné sur l'image partagée : même source que l'écran d'accueil (brandMark.ts).
const LOGO_SRC = `data:image/svg+xml;base64,${btoa(brandMarkSvg())}`;

// Celles que dessine shareCard.ts.
const SHARE_FONTS = ["400 40px 'Space Grotesk'", "600 40px 'Space Grotesk'", "700 40px 'Space Grotesk'", "700 40px 'JetBrains Mono'"];

const loadImage = (src: string) => new Promise<HTMLImageElement>((resolve, reject) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = reject;
  img.src = src;
});

// Turns a data: URL (from canvas.toDataURL, itself synchronous) into a Blob without any
// async step — see the `logoRef` comment below for why this matters.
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

/**
 * Partage une séance sous forme d'image (story 9:16). Le SEUL chemin de partage d'une séance :
 * tout bouton « Partager » doit passer par ici, jamais par un `navigator.share({ text })`.
 */
export function useSessionShare() {
  // Pre-loaded ahead of the share click so the handler has zero `await` before it can call
  // navigator.share — iOS Safari only allows the Web Share API within the synchronous tail
  // of a user gesture; any real async wait first (an image load, canvas.toBlob's callback)
  // silently expires that window, and the rejection then looks identical to a cancel.
  const logoRef = useRef<HTMLImageElement | null>(null);
  useEffect(() => {
    loadImage(LOGO_SRC)
      .then(img => { logoRef.current = img; })
      .catch(() => { /* share falls back to loading it inline if this never resolved */ });
    // Les polices de l'image ne sont chargées par le navigateur que si l'écran s'en sert : sans
    // ceci, les chiffres pouvaient sortir dans une police de secours.
    SHARE_FONTS.forEach(font => { document.fonts?.load?.(font).catch(() => { /* police de secours */ }); });
  }, []);

  return useCallback(async (input: SessionShareInput) => {
    trackUsage('share_image');
    const { session } = input;
    const raw = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    // Only wait on the rare chance the mount effect hasn't resolved yet.
    const logo = logoRef.current ?? await loadImage(LOGO_SRC);
    // Jamais d'attente des polices ici : sur un réseau lent, elle ferait expirer le toucher et
    // l'iPhone refuserait le partage. Au pire, l'image sort dans une police de secours.

    const canvas = document.createElement('canvas');
    drawShareCard(canvas, sessionShareCard(input), {
      background: raw('--background'),
      foreground: raw('--foreground'),
      muted: raw('--muted-foreground'),
      success: raw('--success'),
      accent: sessionShareColor(session, input.workoutTypes),
    }, logo);

    // toDataURL is SYNCHRONOUS (unlike canvas.toBlob's callback): navigator.share below runs
    // with zero real async gap since the click, which is what iOS Safari requires.
    const blob = dataUrlToBlob(canvas.toDataURL('image/png'));
    const file = new File([blob], `${session.workoutTypeName}-${session.date}.png`, { type: 'image/png' });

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
}
