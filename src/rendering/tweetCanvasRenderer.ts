import type {
  CanvasLayoutConfig,
  MediaFrameRect,
  MediaLayoutConfig,
  TweetData,
} from '../types/tweet';
import { loadSafeAvatarImage } from '../services/avatarLoader';
import {
  DEFAULT_LAYOUT_CONFIG,
  renderClassicWhiteReel,
  renderTweetOverlayWithMediaCutout,
  type MediaSourceInput,
  type RenderMetrics,
} from './templates/classicWhiteReel';

export interface RenderCanvasResult {
  metrics: RenderMetrics;
  avatarWarning: string | null;
}

/**
 * Renders the Tweet Studio composition onto an HTMLCanvasElement at exact configured dimensions.
 */
export async function renderTweetToCanvas(
  canvas: HTMLCanvasElement,
  tweet: TweetData,
  config: CanvasLayoutConfig = DEFAULT_LAYOUT_CONFIG,
  preloadedAvatar?: HTMLImageElement | null,
  media?: MediaSourceInput | null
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

  const metrics = renderClassicWhiteReel(ctx, tweet, config, avatarImage, media);
  return { metrics, avatarWarning };
}

/**
 * Exports a rendered 9:16 PNG Blob (tweet only, tweet + image, or tweet + selected video frame).
 */
export async function exportTweetAsPngBlob(
  tweet: TweetData,
  config: CanvasLayoutConfig = DEFAULT_LAYOUT_CONFIG,
  media?: MediaSourceInput | null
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

  const { avatarWarning } = await renderTweetToCanvas(
    exportCanvas,
    tweet,
    config,
    undefined,
    media
  );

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
 * Generates the RGBA overlay PNG (with transparent rounded media cutout) and exact frame rect
 * for pixel-identical MP4 compositing via FFmpeg.wasm.
 */
export async function generateVideoOverlayPng(
  tweet: TweetData,
  config: CanvasLayoutConfig,
  naturalWidth: number,
  naturalHeight: number,
  mediaLayout: MediaLayoutConfig
): Promise<{ pngBytes: Uint8Array; mediaRect: MediaFrameRect; avatarWarning: string | null }> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed with fallback fonts
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = config.width;
  canvas.height = config.height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not acquire 2D canvas context');
  }

  const loaded = await loadSafeAvatarImage(tweet.avatarUrl);
  const mediaRect = renderTweetOverlayWithMediaCutout(
    ctx,
    tweet,
    config,
    loaded.image,
    naturalWidth,
    naturalHeight,
    mediaLayout
  );

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) => {
        if (result) {
          resolve(result);
        } else {
          reject(new Error('Overlay PNG encoding failed'));
        }
      },
      'image/png',
      1.0
    );
  });

  const buffer = await blob.arrayBuffer();
  return {
    pngBytes: new Uint8Array(buffer),
    mediaRect,
    avatarWarning: loaded.warning,
  };
}

/**
 * Triggers a cross-browser (Desktop + Android Chrome/WebView) file download.
 */
export function triggerFileDownload(blob: Blob, filename: string): void {
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  // Delay revocation for Android Chrome download manager compatibility
  setTimeout(() => {
    URL.revokeObjectURL(objectUrl);
  }, 5000);
}

export function triggerPngDownload(blob: Blob, filename = 'Navvora-Tweet-Studio.png'): void {
  triggerFileDownload(blob, filename);
}
