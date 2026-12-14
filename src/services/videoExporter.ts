import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile, toBlobURL } from '@ffmpeg/util';
import { generateVideoOverlayPng } from '../rendering/tweetCanvasRenderer';
import type {
  CanvasLayoutConfig,
  MediaFitMode,
  MediaFrameRect,
  MediaLayoutConfig,
  TweetData,
  UploadedMedia,
  VideoExportProgress,
} from '../types/tweet';

const CORE_CDN_BASES = [
  'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/esm',
  'https://unpkg.com/@ffmpeg/core@0.12.10/dist/esm',
];

let ffmpegInstance: FFmpeg | null = null;
let ffmpegLoaded = false;

export interface FilterGraphParams {
  outputWidth: number;
  outputHeight: number;
  mediaRect: MediaFrameRect;
  fitMode: MediaFitMode;
}

/**
 * Builds the FFmpeg filter_complex graph that places the source video inside the exact
 * rounded media rectangle on a pure white canvas, preserving aspect ratio and duration.
 */
export function buildFfmpegFilterGraph({
  outputWidth,
  outputHeight,
  mediaRect,
  fitMode,
}: FilterGraphParams): string {
  const { x, y, width, height } = mediaRect;

  if (fitMode === 'cover') {
    return [
      `[0:v]scale=${width}:${height}:force_original_aspect_ratio=increase:flags=lanczos`,
      `crop=${width}:${height}`,
      `setsar=1`,
      `pad=${outputWidth}:${outputHeight}:${x}:${y}:color=white[bg]`,
    ].join(',') + `;[bg][1:v]overlay=0:0:eof_action=repeat,format=yuv420p[outv]`;
  }

  return [
    `[0:v]scale=${width}:${height}:force_original_aspect_ratio=decrease:flags=lanczos`,
    `setsar=1`,
    `pad=${outputWidth}:${outputHeight}:${x}+(${width}-iw)/2:${y}+(${height}-ih)/2:color=white[bg]`,
  ].join(',') + `;[bg][1:v]overlay=0:0:eof_action=repeat,format=yuv420p[outv]`;
}

function getSafeInputExtension(file: File): string {
  const match = file.name.match(/\.([a-zA-Z0-9]+)$/);
  const ext = match ? match[1].toLowerCase() : '';
  if (['mp4', 'webm', 'mov', 'm4v', 'mkv', 'ogv'].includes(ext)) {
    return ext;
  }
  if (file.type.includes('webm')) return 'webm';
  if (file.type.includes('quicktime')) return 'mov';
  return 'mp4';
}

async function ensureFfmpegLoaded(
  onProgress: (progress: VideoExportProgress) => void
): Promise<FFmpeg> {
  if (ffmpegInstance && ffmpegLoaded) {
    return ffmpegInstance;
  }

  const ffmpeg = new FFmpeg();
  ffmpegInstance = ffmpeg;

  onProgress({
    stage: 'loading-engine',
    percent: 4,
    message: 'Loading browser MP4 video engine (FFmpeg.wasm)…',
  });

  let lastError: unknown = null;
  for (const baseUrl of CORE_CDN_BASES) {
    try {
      const [coreURL, wasmURL] = await Promise.all([
        toBlobURL(`${baseUrl}/ffmpeg-core.js`, 'text/javascript'),
        toBlobURL(`${baseUrl}/ffmpeg-core.wasm`, 'application/wasm'),
      ]);

      await ffmpeg.load({ coreURL, wasmURL });
      ffmpegLoaded = true;
      return ffmpeg;
    } catch (err) {
      lastError = err;
    }
  }

  ffmpegInstance = null;
  ffmpegLoaded = false;
  throw new Error(
    `Could not load the browser MP4 engine (FFmpeg.wasm). Check your internet connection or ad-blocker and try again. (${lastError instanceof Error ? lastError.message : 'Unknown load error'})`
  );
}

/**
 * Cancels an active FFmpeg export and frees its WASM worker memory.
 */
export function cancelVideoExport(): void {
  if (ffmpegInstance) {
    try {
      ffmpegInstance.terminate();
    } catch {
      // Ignore terminate errors
    }
  }
  ffmpegInstance = null;
  ffmpegLoaded = false;
}

export interface ExportMp4Result {
  blob: Blob;
  audioMode: 'copied' | 'transcoded-aac';
  avatarWarning: string | null;
}

/**
 * Composites the static tweet header/text overlay with the uploaded video inside
 * the rounded media frame and exports a 9:16 MP4 directly in the browser.
 */
export async function exportTweetVideoAsMp4(params: {
  tweet: TweetData;
  layout: CanvasLayoutConfig;
  media: UploadedMedia;
  mediaLayout: MediaLayoutConfig;
  onProgress: (progress: VideoExportProgress) => void;
  abortSignal?: AbortSignal;
}): Promise<ExportMp4Result> {
  const { tweet, layout, media, mediaLayout, onProgress, abortSignal } = params;

  if (media.kind !== 'video') {
    throw new Error('MP4 export requires an uploaded video.');
  }

  if (abortSignal?.aborted) {
    throw new Error('Export cancelled.');
  }

  const ffmpeg = await ensureFfmpegLoaded(onProgress);

  if (abortSignal?.aborted) {
    throw new Error('Export cancelled.');
  }

  onProgress({
    stage: 'preparing',
    percent: 12,
    message: 'Rendering tweet overlay and preparing video frames…',
  });

  const { pngBytes, mediaRect, avatarWarning } = await generateVideoOverlayPng(
    tweet,
    layout,
    media.naturalWidth,
    media.naturalHeight,
    mediaLayout
  );

  const ext = getSafeInputExtension(media.file);
  const inputName = `input.${ext}`;
  const overlayName = 'overlay.png';
  const outputName = 'output.mp4';

  const recentLogs: string[] = [];
  const logHandler = ({ message }: { message: string }) => {
    recentLogs.push(message);
    if (recentLogs.length > 35) recentLogs.shift();
  };

  const progressHandler = ({ progress }: { progress: number }) => {
    if (abortSignal?.aborted) return;
    const clamped = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
    const mappedPercent = Math.min(97, Math.max(16, Math.round(16 + clamped * 80)));
    onProgress({
      stage: 'encoding',
      percent: mappedPercent,
      message: `Encoding ${layout.width} × ${layout.height} MP4 locally… ${mappedPercent}%`,
    });
  };

  ffmpeg.on('log', logHandler);
  ffmpeg.on('progress', progressHandler);

  try {
    const inputBytes = await fetchFile(media.file);
    await ffmpeg.writeFile(inputName, inputBytes);
    await ffmpeg.writeFile(overlayName, pngBytes);

    const filterGraph = buildFfmpegFilterGraph({
      outputWidth: layout.width,
      outputHeight: layout.height,
      mediaRect,
      fitMode: mediaLayout.fitMode,
    });

    const baseArgs = [
      '-i',
      inputName,
      '-i',
      overlayName,
      '-filter_complex',
      filterGraph,
      '-map',
      '[outv]',
      '-map',
      '0:a?',
      '-c:v',
      'libx264',
      '-preset',
      'ultrafast',
      '-crf',
      '20',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
    ];

    let audioMode: 'copied' | 'transcoded-aac' = 'copied';
    const preferStreamCopy = ['mp4', 'm4v', 'mov'].includes(ext);
    let exitCode = 1;

    if (preferStreamCopy) {
      onProgress({
        stage: 'encoding',
        percent: 16,
        message: 'Encoding MP4 (preserving original audio stream)…',
      });
      exitCode = await ffmpeg.exec([...baseArgs, '-c:a', 'copy', '-y', outputName]);
    }

    if (exitCode !== 0 && !abortSignal?.aborted) {
      audioMode = 'transcoded-aac';
      onProgress({
        stage: 'encoding',
        percent: 16,
        message: 'Encoding MP4 with AAC audio compatibility…',
      });
      exitCode = await ffmpeg.exec([
        ...baseArgs,
        '-c:a',
        'aac',
        '-b:a',
        '192k',
        '-ac',
        '2',
        '-y',
        outputName,
      ]);
    }

    if (abortSignal?.aborted) {
      throw new Error('Export cancelled.');
    }

    if (exitCode !== 0) {
      const logTail = recentLogs.slice(-6).join(' ');
      if (/out of memory|cannot enlarge memory|oom/i.test(logTail)) {
        throw new Error(
          'Browser ran out of memory while encoding this video. Try switching Output Resolution to 720 × 1280 or using a shorter clip.'
        );
      }
      throw new Error(
        'Video encoding failed (unsupported codec or container). Try converting the source to standard H.264 MP4 or export a 720 × 1280 / PNG frame instead.'
      );
    }

    onProgress({
      stage: 'finalizing',
      percent: 98,
      message: 'Finalizing Navvora-Tweet-Studio.mp4…',
    });

    const rawOut = await ffmpeg.readFile(outputName);
    const bytes = rawOut instanceof Uint8Array ? rawOut : new TextEncoder().encode(String(rawOut));
    // Copy into standard ArrayBuffer for strict BlobPart compatibility
    const copiedBuffer = bytes.slice().buffer;
    const blob = new Blob([copiedBuffer], { type: 'video/mp4' });

    if (blob.size === 0) {
      throw new Error('Generated MP4 file was empty.');
    }

    onProgress({
      stage: 'finalizing',
      percent: 100,
      message: 'MP4 export complete!',
    });

    return { blob, audioMode, avatarWarning };
  } finally {
    ffmpeg.off('log', logHandler);
    ffmpeg.off('progress', progressHandler);

    // Release virtual filesystem memory promptly
    await Promise.allSettled([
      ffmpeg.deleteFile(inputName),
      ffmpeg.deleteFile(overlayName),
      ffmpeg.deleteFile(outputName),
    ]);
  }
}
