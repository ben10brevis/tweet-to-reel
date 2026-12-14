import type { UploadedMedia } from '../types/tweet';

const MAX_IMAGE_BYTES = 25 * 1024 * 1024; // 25 MB
const MAX_VIDEO_BYTES = 350 * 1024 * 1024; // 350 MB safety cap for browser WASM memory

const SUPPORTED_IMAGE_EXTENSIONS = /\.(png|jpe?g|webp)$/i;
const SUPPORTED_VIDEO_EXTENSIONS = /\.(mp4|webm|mov|m4v|ogv)$/i;

export interface MediaLoadResult {
  ok: true;
  media: UploadedMedia;
  warning: string | null;
}

export interface MediaLoadError {
  ok: false;
  message: string;
}

function loadImageMetadata(objectUrl: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      if (!img.naturalWidth || !img.naturalHeight) {
        reject(new Error('Image has zero dimensions'));
        return;
      }
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
    };
    img.onerror = () => reject(new Error('Image could not be decoded by the browser'));
    img.src = objectUrl;
  });
}

function loadVideoMetadata(
  objectUrl: string
): Promise<{ width: number; height: number; duration: number }> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;

    const cleanup = () => {
      video.onloadedmetadata = null;
      video.onerror = null;
    };

    video.onloadedmetadata = () => {
      cleanup();
      if (!video.videoWidth || !video.videoHeight) {
        reject(
          new Error(
            'This video codec is not supported by your browser (no decodable video track found).'
          )
        );
        return;
      }
      const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
      resolve({ width: video.videoWidth, height: video.videoHeight, duration });
    };

    video.onerror = () => {
      cleanup();
      reject(
        new Error(
          'Could not decode this video file. Try an MP4 (H.264) or WebM video supported by your browser.'
        )
      );
    };

    video.src = objectUrl;
  });
}

/**
 * Validates and inspects an uploaded image (JPG, JPEG, PNG, WebP) or video (MP4, WebM, MOV).
 */
export async function loadUploadedMediaFile(
  file: File,
  expectedKind?: 'image' | 'video'
): Promise<MediaLoadResult | MediaLoadError> {
  const mime = (file.type || '').toLowerCase();
  const isImage =
    mime.startsWith('image/') || (!mime && SUPPORTED_IMAGE_EXTENSIONS.test(file.name));
  const isVideo =
    mime.startsWith('video/') || (!mime && SUPPORTED_VIDEO_EXTENSIONS.test(file.name));

  if (!isImage && !isVideo) {
    return {
      ok: false,
      message:
        'Unsupported file format. Upload a JPG, PNG, WebP image or an MP4, WebM, or MOV video.',
    };
  }

  if (expectedKind === 'image' && !isImage) {
    return {
      ok: false,
      message: 'Please select a JPG, JPEG, PNG, or WebP image file.',
    };
  }

  if (expectedKind === 'video' && !isVideo) {
    return {
      ok: false,
      message: 'Please select an MP4, WebM, or MOV video file.',
    };
  }

  if (isImage && file.size > MAX_IMAGE_BYTES) {
    return {
      ok: false,
      message: 'Image exceeds the 25 MB limit. Please choose a smaller image.',
    };
  }

  if (isVideo && file.size > MAX_VIDEO_BYTES) {
    return {
      ok: false,
      message:
        'Video exceeds 350 MB, which exceeds safe browser memory limits for in-browser MP4 export.',
    };
  }

  const objectUrl = URL.createObjectURL(file);

  if (isImage) {
    if (
      mime &&
      !['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(mime) &&
      !SUPPORTED_IMAGE_EXTENSIONS.test(file.name)
    ) {
      URL.revokeObjectURL(objectUrl);
      return {
        ok: false,
        message: 'Unsupported image format. Please use JPG, JPEG, PNG, or WebP.',
      };
    }

    try {
      const dims = await loadImageMetadata(objectUrl);
      return {
        ok: true,
        media: {
          kind: 'image',
          file,
          objectUrl,
          name: file.name,
          mimeType: mime || 'image/png',
          sizeBytes: file.size,
          naturalWidth: dims.width,
          naturalHeight: dims.height,
          durationSeconds: 0,
        },
        warning: null,
      };
    } catch (err) {
      URL.revokeObjectURL(objectUrl);
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Failed to load image.',
      };
    }
  }

  // Video file
  try {
    const meta = await loadVideoMetadata(objectUrl);
    let warning: string | null = null;
    if (file.size > 90 * 1024 * 1024 || meta.duration > 90) {
      warning =
        'Large or long video detected. Browser-side MP4 export may take extra time or memory—consider selecting 720 × 1280 output resolution if your device is on mobile.';
    }
    return {
      ok: true,
      media: {
        kind: 'video',
        file,
        objectUrl,
        name: file.name,
        mimeType: mime || 'video/mp4',
        sizeBytes: file.size,
        naturalWidth: meta.width,
        naturalHeight: meta.height,
        durationSeconds: meta.duration,
      },
      warning,
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Unsupported or unreadable video file.',
    };
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatTimeSeconds(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}
