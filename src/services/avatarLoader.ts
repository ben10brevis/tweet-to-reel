export interface LoadedAvatar {
  image: HTMLImageElement | null;
  usedFallback: boolean;
  warning: string | null;
}

const IMAGE_FETCH_TIMEOUT_MS = 8000;
const avatarCache = new Map<string, LoadedAvatar>();

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Image failed to decode'));
    img.src = src;
  });
}

async function fetchImageAsSafeBlobImage(url: string): Promise<HTMLImageElement> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), IMAGE_FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      mode: 'cors',
      credentials: 'omit',
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const blob = await response.blob();
    if (!blob.type.startsWith('image/')) {
      throw new Error('Non-image response');
    }
    const objectUrl = URL.createObjectURL(blob);
    try {
      const img = await loadImageElement(objectUrl);
      // Keep decoded bitmap ready; objectUrl can be revoked after image is loaded into memory,
      // though waiting a microtask or keeping it until next draw is safest.
      return img;
    } catch (err) {
      URL.revokeObjectURL(objectUrl);
      throw err;
    }
  } finally {
    clearTimeout(timer);
  }
}

function buildAvatarCandidates(url: string): string[] {
  const candidates: string[] = [url];

  if (url.includes('pbs.twimg.com/profile_images/') && url.includes('_400x400')) {
    candidates.push(url.replace('_400x400', '_200x200'));
    candidates.push(url.replace('_400x400', '_normal'));
  }

  // CORS-safe proxy fallback in case direct host blocks CORS
  candidates.push(`https://wsrv.nl/?url=${encodeURIComponent(url)}&output=png`);

  return Array.from(new Set(candidates));
}

/**
 * Loads an avatar image into a CORS-safe HTMLImageElement so Canvas.toBlob()
 * never fails with SecurityError (tainted canvas).
 */
export async function loadSafeAvatarImage(avatarUrl: string | null): Promise<LoadedAvatar> {
  if (!avatarUrl || !avatarUrl.trim()) {
    return {
      image: null,
      usedFallback: false,
      warning: null,
    };
  }

  const trimmed = avatarUrl.trim();
  const cached = avatarCache.get(trimmed);
  if (cached) {
    return cached;
  }

  // Local uploaded Data URL or Blob URL
  if (trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
    try {
      const image = await loadImageElement(trimmed);
      const result: LoadedAvatar = { image, usedFallback: false, warning: null };
      avatarCache.set(trimmed, result);
      return result;
    } catch {
      return {
        image: null,
        usedFallback: true,
        warning: 'Uploaded profile image could not be decoded. Using fallback avatar.',
      };
    }
  }

  const candidates = buildAvatarCandidates(trimmed);
  for (const candidate of candidates) {
    try {
      const image = await fetchImageAsSafeBlobImage(candidate);
      const result: LoadedAvatar = {
        image,
        usedFallback: false,
        warning: null,
      };
      avatarCache.set(trimmed, result);
      return result;
    } catch {
      // Try next candidate
    }
  }

  const fallbackResult: LoadedAvatar = {
    image: null,
    usedFallback: true,
    warning:
      'External profile image could not be loaded cleanly due to network or CORS restrictions. Rendered a fallback avatar instead so PNG export remains crisp and unrestricted.',
  };
  return fallbackResult;
}
