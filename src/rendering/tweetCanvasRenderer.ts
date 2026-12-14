import type { CanvasLayoutConfig, TweetData } from '../types/tweet';
import { loadSafeAvatarImage } from '../services/avatarLoader';
import {
  DEFAULT_LAYOUT_CONFIG,
  renderClassicWhiteReel,
  type RenderMetrics,
} from './templates/classicWhiteReel';

export interface RenderCanvasResult {
  metrics: RenderMetrics;
  avatarWarning: string | null;
}

/**
 * Renders the Tweet Studio composition onto an HTMLCanvasElement at exact configured dimensions (1080×1920).
 */
export async function renderTweetToCanvas(
  canvas: HTMLCanvasElement,
  tweet: TweetData,
  config: CanvasLayoutConfig = DEFAULT_LAYOUT_CONFIG,
  preloadedAvatar?: HTMLImageElement | null
): Promise<RenderCanvasResult> {
  if (canvas.width !== config.width) {
    canvas.width = config.width;
  }
  if (canvas.height !== config.height) {
    canvas.height = config.height;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not acquire 2D canvas context');
  }

  let avatarImage = preloadedAvatar ?? null;
  let avatarWarning: string | null = null;

  if (preloadedAvatar === undefined) {
    const loaded = await loadSafeAvatarImage(tweet.avatarUrl);
    avatarImage = loaded.image;
    avatarWarning = loaded.warning;
  }

  const metrics = renderClassicWhiteReel(ctx, tweet, config, avatarImage);
  return { metrics, avatarWarning };
}

/**
 * Exports a rendered 1080×1920 PNG Blob from a dedicated offscreen canvas,
 * ensuring exact pixel output and CORS-safe image embedding.
 */
export async function exportTweetAsPngBlob(
  tweet: TweetData,
  config: CanvasLayoutConfig = DEFAULT_LAYOUT_CONFIG
): Promise<{ blob: Blob; avatarWarning: string | null }> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed with system fallback fonts if font loading fails
    }
  }

  const exportCanvas = document.createElement('canvas');
  exportCanvas.width = config.width;
  exportCanvas.height = config.height;

  const { avatarWarning } = await renderTweetToCanvas(exportCanvas, tweet, config);

  const blob = await new Promise<Blob>((resolve, reject) => {
    exportCanvas.toBlob(
      (result) => {
        if (result) {
          resolve(result);
        } else {
          reject(new Error('PNG encoding failed'));
        }
      },
      'image/png',
      1.0
    );
  });

  return { blob, avatarWarning };
}

/**
 * Triggers a cross-browser (Desktop + Android Chrome/WebView) PNG download.
 */
export function triggerPngDownload(blob: Blob, filename = 'Navvora-Tweet-Studio.png'): void {
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  // Delay revocation slightly for Android Chrome download manager compatibility
  setTimeout(() => {
    URL.revokeObjectURL(objectUrl);
  }, 5000);
}
