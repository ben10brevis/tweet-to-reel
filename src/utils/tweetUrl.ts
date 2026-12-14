export interface ParsedTweetUrl {
  tweetId: string;
  username: string;
  canonicalUrl: string;
}

export type ParseTweetUrlResult =
  | { ok: true; data: ParsedTweetUrl }
  | { ok: false; code: 'INVALID_URL' | 'UNSUPPORTED_URL'; message: string };

const SUPPORTED_HOSTS = new Set([
  'x.com',
  'www.x.com',
  'mobile.x.com',
  'twitter.com',
  'www.twitter.com',
  'mobile.twitter.com',
  'fxtwitter.com',
  'www.fxtwitter.com',
  'vxtwitter.com',
  'www.vxtwitter.com',
  'fixupx.com',
  'www.fixupx.com',
  'fixvx.com',
  'www.fixvx.com',
]);

/**
 * Parses and validates an X / Twitter post URL.
 * Accepts standard formats like:
 * - https://x.com/username/status/1234567890
 * - https://twitter.com/username/status/1234567890?s=20
 * - https://x.com/i/web/status/1234567890
 * - https://x.com/i/status/1234567890
 */
export function parseTweetUrl(rawInput: string): ParseTweetUrlResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      ok: false,
      code: 'INVALID_URL',
      message: 'Please paste an X or Twitter post URL.',
    };
  }

  const normalizedInput = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  let parsed: URL;
  try {
    parsed = new URL(normalizedInput);
  } catch {
    return {
      ok: false,
      code: 'INVALID_URL',
      message: 'That does not look like a valid URL. Example: https://x.com/username/status/123456789',
    };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return {
      ok: false,
      code: 'INVALID_URL',
      message: 'Unsupported URL protocol. Please use an https:// X or Twitter link.',
    };
  }

  const host = parsed.hostname.toLowerCase();
  if (!SUPPORTED_HOSTS.has(host)) {
    return {
      ok: false,
      code: 'UNSUPPORTED_URL',
      message: 'Unsupported domain. Please paste a link from x.com or twitter.com.',
    };
  }

  const segments = parsed.pathname.split('/').filter(Boolean);

  // Match /<username>/status/<id>
  if (segments.length >= 3 && segments[1].toLowerCase() === 'status' && /^\d{1,25}$/.test(segments[2])) {
    const username = segments[0];
    const tweetId = segments[2];
    if (username.toLowerCase() === 'i') {
      return {
        ok: true,
        data: {
          username: 'i',
          tweetId,
          canonicalUrl: `https://x.com/i/status/${tweetId}`,
        },
      };
    }

    if (!/^[A-Za-z0-9_]{1,30}$/.test(username)) {
      return {
        ok: false,
        code: 'UNSUPPORTED_URL',
        message: 'Unsupported X/Twitter post URL format.',
      };
    }

    return {
      ok: true,
      data: {
        username,
        tweetId,
        canonicalUrl: `https://x.com/${username}/status/${tweetId}`,
      },
    };
  }

  // Match /i/web/status/<id>
  if (
    segments.length >= 4 &&
    segments[0].toLowerCase() === 'i' &&
    segments[1].toLowerCase() === 'web' &&
    segments[2].toLowerCase() === 'status' &&
    /^\d{1,25}$/.test(segments[3])
  ) {
    const tweetId = segments[3];
    return {
      ok: true,
      data: {
        username: 'i',
        tweetId,
        canonicalUrl: `https://x.com/i/status/${tweetId}`,
      },
    };
  }

  return {
    ok: false,
    code: 'UNSUPPORTED_URL',
    message:
      'This link is not a specific X/Twitter post URL (missing /status/<id>). You can also edit the tweet fields manually below.',
  };
}

/**
 * Strips leading '@' and whitespace from a username handle.
 */
export function normalizeUsername(input: string): string {
  return input.trim().replace(/^@+/, '');
}
