import type {
  ExtractionErrorCode,
  TweetData,
  TweetExtractionResponse,
  VerificationBadgeType,
} from '../types/tweet';
import { normalizeUsername, parseTweetUrl } from '../utils/tweetUrl';

interface FxTwitterResponse {
  code?: number;
  message?: string;
  tweet?: {
    url?: string;
    id?: string;
    text?: string;
    raw_text?: {
      text?: string;
    };
    author?: {
      name?: string;
      screen_name?: string;
      avatar_url?: string | null;
      protected?: boolean;
      verification?: {
        verified?: boolean;
        type?: string | null;
      };
    };
  } | null;
}

interface VxTwitterResponse {
  tweetID?: string;
  tweetURL?: string;
  text?: string;
  user_name?: string;
  user_screen_name?: string;
  user_profile_image_url?: string | null;
  error?: string;
}

interface SyndicationTweetPayload {
  __typename?: string;
  id_str?: string;
  text?: string;
  note_tweet?: {
    text?: string;
  };
  user?: {
    name?: string;
    screen_name?: string;
    is_blue_verified?: boolean;
    verified?: boolean;
    verified_type?: string | null;
    profile_image_url_https?: string | null;
  };
}

interface ReactTweetApiResponse {
  data?: SyndicationTweetPayload | null;
}

interface OEmbedResponse {
  url?: string;
  author_name?: string;
  author_url?: string;
  html?: string;
}

const DIRECT_TIMEOUT_MS = 8000;
const FALLBACK_TIMEOUT_MS = 10000;

/**
 * Upgrades Twitter's small `_normal` / `_200x200` avatar suffix to `_400x400`
 * for crisp rendering at 1080×1920 resolution.
 */
export function upgradeTwitterAvatarUrl(url: string | null | undefined): string | null {
  if (!url || !url.trim()) return null;
  const trimmed = url.trim();
  if (trimmed.includes('pbs.twimg.com/profile_images/')) {
    return trimmed.replace(/_(normal|bigger|mini|200x200)(\.[a-zA-Z0-9]+)(\?.*)?$/, '_400x400$2$3');
  }
  return trimmed;
}

function mapFxVerificationBadge(verification?: { verified?: boolean; type?: string | null }): {
  verified: boolean;
  badgeType: VerificationBadgeType;
} {
  if (!verification?.verified) {
    return { verified: false, badgeType: 'blue' };
  }
  const type = (verification.type ?? '').toLowerCase();
  if (type === 'business' || type === 'gold') {
    return { verified: true, badgeType: 'gold' };
  }
  if (type === 'government' || type === 'grey' || type === 'gray') {
    return { verified: true, badgeType: 'grey' };
  }
  return { verified: true, badgeType: 'blue' };
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&nbsp;/g, ' ');
}

function computeSyndicationToken(tweetId: string): string {
  const num = Number(tweetId);
  if (!Number.isFinite(num) || num <= 0) return 'x';
  return ((num / 1e15) * Math.PI).toString(36).replace(/(0+|\.)/g, '') || 'x';
}

/**
 * Extracts clean plain text from an X oEmbed blockquote HTML snippet,
 * preserving line breaks, emojis, hashtags, mentions, and links.
 */
export function parseOEmbedHtmlText(html: string): string {
  if (!html) return '';

  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const paragraph = doc.querySelector('blockquote p') ?? doc.querySelector('p');
    if (paragraph) {
      for (const br of paragraph.querySelectorAll('br')) {
        br.replaceWith('\n');
      }
      return (paragraph.textContent ?? '').trim();
    }
  }

  const pMatch = html.match(/<p[^>]*>([\s\S]*?)<\/p>/i);
  const rawBody = pMatch ? pMatch[1] : html;
  return decodeHtmlEntities(
    rawBody
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, '')
  ).trim();
}

async function fetchWithTimeout(url: string, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    // Simple CORS GET (no custom headers) avoids unnecessary OPTIONS preflight roundtrips
    return await fetch(url, {
      method: 'GET',
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

interface ProviderOutcome {
  ok: true;
  provider: 'fxtwitter' | 'vxtwitter' | 'react-tweet' | 'syndication' | 'oembed';
  tweet: TweetData;
  warnings: string[];
}

interface ProviderError {
  ok: false;
  code: ExtractionErrorCode;
  message: string;
}

type ProviderResponse = ProviderOutcome | ProviderError;

function mapSyndicationPayload(
  data: SyndicationTweetPayload | null | undefined,
  provider: 'react-tweet' | 'syndication',
  fallbackUsername: string,
  tweetId: string,
  canonicalUrl: string
): ProviderResponse {
  if (!data?.user?.screen_name || (data.text === undefined && !data.note_tweet?.text)) {
    return {
      ok: false,
      code: 'NOT_FOUND',
      message: 'Tweet not found or unavailable.',
    };
  }

  const verified = Boolean(data.user.is_blue_verified || data.user.verified);
  const badgeRaw = (data.user.verified_type ?? '').toLowerCase();
  const badgeType: VerificationBadgeType =
    badgeRaw === 'business' ? 'gold' : badgeRaw === 'government' ? 'grey' : 'blue';

  const avatarUrl = upgradeTwitterAvatarUrl(data.user.profile_image_url_https);
  const warnings: string[] = [];
  if (!avatarUrl) {
    warnings.push('Profile picture URL was unavailable; using a clean fallback avatar.');
  }

  const resolvedUser = normalizeUsername(data.user.screen_name || fallbackUsername);
  const rawText = data.note_tweet?.text ?? data.text ?? '';

  return {
    ok: true,
    provider,
    tweet: {
      displayName: decodeHtmlEntities(data.user.name || resolvedUser),
      username: resolvedUser,
      verified,
      badgeType,
      text: decodeHtmlEntities(rawText).trim(),
      avatarUrl,
      originalUrl: canonicalUrl.includes('/i/status/')
        ? `https://x.com/${resolvedUser}/status/${tweetId}`
        : canonicalUrl,
      isCustomAvatar: false,
    },
    warnings,
  };
}

async function tryFxTwitter(
  username: string,
  tweetId: string,
  canonicalUrl: string
): Promise<ProviderResponse> {
  const endpoint = `https://api.fxtwitter.com/${encodeURIComponent(username)}/status/${encodeURIComponent(tweetId)}`;

  let res: Response;
  try {
    res = await fetchWithTimeout(endpoint, DIRECT_TIMEOUT_MS);
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      code: 'NETWORK_ERROR',
      message: isTimeout
        ? 'Request timed out while contacting the public tweet endpoint.'
        : 'Network error while fetching tweet metadata.',
    };
  }

  let data: FxTwitterResponse | null = null;
  try {
    data = (await res.json()) as FxTwitterResponse;
  } catch {
    // Response was not valid JSON
  }

  const code = data?.code ?? res.status;
  const apiMessage = (data?.message ?? '').toUpperCase();

  if (code === 429 || res.status === 429) {
    return {
      ok: false,
      code: 'RATE_LIMITED',
      message: 'Public extraction endpoint is temporarily rate-limited. Please wait a moment and try again.',
    };
  }

  if (code === 401 || apiMessage.includes('PRIVATE') || data?.tweet?.author?.protected) {
    return {
      ok: false,
      code: 'PRIVATE_ACCOUNT',
      message: 'This post belongs to a private or protected X account and cannot be extracted publicly.',
    };
  }

  if (code === 404 || apiMessage.includes('NOT_FOUND') || !res.ok || !data?.tweet) {
    return {
      ok: false,
      code: 'NOT_FOUND',
      message: 'Tweet not found. It may have been deleted, suspended, or made private.',
    };
  }

  const tweet = data.tweet;
  const author = tweet.author;
  if (!author?.screen_name && !author?.name) {
    return {
      ok: false,
      code: 'PARSE_ERROR',
      message: 'Public endpoint returned incomplete author metadata.',
    };
  }

  const rawText = tweet.raw_text?.text ?? tweet.text ?? '';
  const text = decodeHtmlEntities(rawText).trim();
  const { verified, badgeType } = mapFxVerificationBadge(author.verification);
  const avatarUrl = upgradeTwitterAvatarUrl(author.avatar_url);
  const warnings: string[] = [];

  if (!avatarUrl) {
    warnings.push('Profile picture URL was unavailable; using a clean fallback avatar (you can upload one manually).');
  }

  return {
    ok: true,
    provider: 'fxtwitter',
    tweet: {
      displayName: decodeHtmlEntities(author.name ?? author.screen_name ?? 'X User'),
      username: normalizeUsername(author.screen_name ?? username),
      verified,
      badgeType,
      text,
      avatarUrl,
      originalUrl: tweet.url || canonicalUrl,
      isCustomAvatar: false,
    },
    warnings,
  };
}

async function tryReactTweetApi(
  username: string,
  tweetId: string,
  canonicalUrl: string
): Promise<ProviderResponse> {
  const endpoint = `https://react-tweet.vercel.app/api/tweet/${encodeURIComponent(tweetId)}`;

  let res: Response;
  try {
    res = await fetchWithTimeout(endpoint, DIRECT_TIMEOUT_MS);
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      code: 'NETWORK_ERROR',
      message: isTimeout
        ? 'React-Tweet metadata request timed out.'
        : 'Network error while contacting React-Tweet metadata endpoint.',
    };
  }

  if (res.status === 429) {
    return {
      ok: false,
      code: 'RATE_LIMITED',
      message: 'Public extraction endpoint is temporarily rate-limited.',
    };
  }

  let payload: ReactTweetApiResponse | null = null;
  try {
    payload = (await res.json()) as ReactTweetApiResponse;
  } catch {
    return {
      ok: false,
      code: 'PARSE_ERROR',
      message: 'Metadata endpoint returned unreadable data.',
    };
  }

  if (res.status === 404 || !payload?.data) {
    return {
      ok: false,
      code: 'NOT_FOUND',
      message: 'Tweet not found. It may have been deleted or belongs to a private account.',
    };
  }

  return mapSyndicationPayload(payload.data, 'react-tweet', username, tweetId, canonicalUrl);
}

async function tryVxTwitter(
  username: string,
  tweetId: string,
  canonicalUrl: string
): Promise<ProviderResponse> {
  const endpoint = `https://api.vxtwitter.com/${encodeURIComponent(username)}/status/${encodeURIComponent(tweetId)}`;

  let res: Response;
  try {
    res = await fetchWithTimeout(endpoint, DIRECT_TIMEOUT_MS);
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      code: 'NETWORK_ERROR',
      message: isTimeout
        ? 'Fallback tweet endpoint timed out.'
        : 'Network error while contacting fallback tweet endpoint.',
    };
  }

  if (res.status === 429) {
    return {
      ok: false,
      code: 'RATE_LIMITED',
      message: 'Public extraction endpoints are currently rate-limited. Please try again shortly or enter the tweet manually.',
    };
  }

  let data: VxTwitterResponse | null = null;
  try {
    data = (await res.json()) as VxTwitterResponse;
  } catch {
    return {
      ok: false,
      code: 'PARSE_ERROR',
      message: 'Fallback endpoint returned unreadable data.',
    };
  }

  if (!res.ok || data?.error || (!data?.user_screen_name && !data?.text)) {
    const errText = (data?.error ?? '').toLowerCase();
    if (errText.includes('private') || errText.includes('protected')) {
      return {
        ok: false,
        code: 'PRIVATE_ACCOUNT',
        message: 'This post belongs to a private or protected X account.',
      };
    }
    return {
      ok: false,
      code: 'NOT_FOUND',
      message: 'Tweet could not be found. It may be deleted, from a private account, or temporarily unavailable.',
    };
  }

  const avatarUrl = upgradeTwitterAvatarUrl(data.user_profile_image_url);
  const warnings: string[] = [
    'Extracted via fallback metadata endpoint (verification badge status may need manual confirmation).',
  ];

  if (!avatarUrl) {
    warnings.push('Profile picture URL was unavailable; using a clean fallback avatar.');
  }

  return {
    ok: true,
    provider: 'vxtwitter',
    tweet: {
      displayName: decodeHtmlEntities(data.user_name || data.user_screen_name || 'X User'),
      username: normalizeUsername(data.user_screen_name || username),
      verified: false,
      badgeType: 'blue',
      text: decodeHtmlEntities(data.text ?? '').trim(),
      avatarUrl,
      originalUrl: data.tweetURL || canonicalUrl,
      isCustomAvatar: false,
    },
    warnings,
  };
}

async function trySyndicationViaProxy(
  username: string,
  tweetId: string,
  canonicalUrl: string
): Promise<ProviderResponse> {
  const token = computeSyndicationToken(tweetId);
  const targetUrl = `https://cdn.syndication.twimg.com/tweet-result?id=${encodeURIComponent(tweetId)}&token=${encodeURIComponent(token)}`;
  const proxiedUrl = `https://api.allorigins.win/raw?url=${encodeURIComponent(targetUrl)}`;

  let res: Response;
  try {
    res = await fetchWithTimeout(proxiedUrl, FALLBACK_TIMEOUT_MS);
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      code: 'NETWORK_ERROR',
      message: isTimeout
        ? 'Syndication metadata request timed out.'
        : 'Network error while contacting X syndication metadata.',
    };
  }

  if (!res.ok) {
    return {
      ok: false,
      code: res.status === 404 ? 'NOT_FOUND' : 'NETWORK_ERROR',
      message: 'Could not retrieve tweet from X syndication endpoint.',
    };
  }

  let data: SyndicationTweetPayload | null = null;
  try {
    data = (await res.json()) as SyndicationTweetPayload;
  } catch {
    return {
      ok: false,
      code: 'PARSE_ERROR',
      message: 'X syndication returned non-JSON response (tweet may be deleted or unavailable).',
    };
  }

  return mapSyndicationPayload(data, 'syndication', username, tweetId, canonicalUrl);
}

async function tryOfficialXOEmbed(
  username: string,
  tweetId: string,
  canonicalUrl: string
): Promise<ProviderResponse> {
  const endpoint = `https://publish.x.com/oembed?url=${encodeURIComponent(canonicalUrl)}&omit_script=1`;

  let res: Response;
  try {
    res = await fetchWithTimeout(endpoint, FALLBACK_TIMEOUT_MS);
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      code: 'NETWORK_ERROR',
      message: isTimeout
        ? 'Official X oEmbed endpoint timed out.'
        : 'Network error while contacting X oEmbed.',
    };
  }

  if (res.status === 404) {
    return {
      ok: false,
      code: 'NOT_FOUND',
      message: 'Tweet not found. It may have been deleted or belongs to a private account.',
    };
  }

  if (res.status === 403 || res.status === 401) {
    return {
      ok: false,
      code: 'PRIVATE_ACCOUNT',
      message: 'This post is private or restricted by X.',
    };
  }

  if (!res.ok) {
    return {
      ok: false,
      code: 'NETWORK_ERROR',
      message: 'X oEmbed returned an unexpected status.',
    };
  }

  let data: OEmbedResponse | null = null;
  try {
    data = (await res.json()) as OEmbedResponse;
  } catch {
    return {
      ok: false,
      code: 'PARSE_ERROR',
      message: 'Could not parse X oEmbed response.',
    };
  }

  if (!data?.html && !data?.author_name) {
    return {
      ok: false,
      code: 'NOT_FOUND',
      message: 'Tweet details were unavailable.',
    };
  }

  const authorHandleFromUrl = data.author_url?.split('/').filter(Boolean).pop();
  const resolvedUsername = normalizeUsername(
    authorHandleFromUrl || (username !== 'i' ? username : 'x')
  );
  const text = parseOEmbedHtmlText(data.html ?? '');

  return {
    ok: true,
    provider: 'oembed',
    tweet: {
      displayName: decodeHtmlEntities(data.author_name || resolvedUsername),
      username: resolvedUsername,
      verified: false,
      badgeType: 'blue',
      text,
      avatarUrl: resolvedUsername
        ? `https://unavatar.io/x/${encodeURIComponent(resolvedUsername)}`
        : null,
      originalUrl: data.url || canonicalUrl || `https://x.com/${resolvedUsername}/status/${tweetId}`,
      isCustomAvatar: false,
    },
    warnings: [
      'Extracted via X official oEmbed (please toggle Verification Badge manually if the account is verified).',
    ],
  };
}

/**
 * Resolves with the first provider promise returning `{ ok: true }`, without waiting for
 * slower/hanging providers. Returns `null` if every provider fails.
 */
async function raceFirstSuccess(
  promises: Promise<ProviderResponse>[]
): Promise<ProviderOutcome | null> {
  try {
    return await Promise.any(
      promises.map((p) =>
        p.then((res) => {
          if (res.ok) return res;
          throw res;
        })
      )
    );
  } catch {
    return null;
  }
}

/**
 * Extracts public tweet metadata from an X/Twitter URL without requiring API keys or backend services.
 *
 * Strategy:
 * 1. Race FxEmbed (api.fxtwitter.com), React-Tweet (react-tweet.vercel.app), and VxTwitter
 *    in parallel — returns immediately as soon as any succeeds.
 * 2. If all Tier 1 endpoints are blocked or fail on the user's network, race Official X oEmbed
 *    (publish.x.com/oembed) and X Syndication (via allOrigins CORS) in parallel.
 */
export async function extractTweetFromUrl(rawUrl: string): Promise<TweetExtractionResponse> {
  const parsed = parseTweetUrl(rawUrl);
  if (!parsed.ok) {
    return {
      ok: false,
      code: parsed.code,
      message: parsed.message,
    };
  }

  const { username, tweetId, canonicalUrl } = parsed.data;

  // Tier 1: Race FxTwitter, React-Tweet (Vercel), and VxTwitter in parallel
  const fxPromise = tryFxTwitter(username, tweetId, canonicalUrl);
  const reactTweetPromise = tryReactTweetApi(username, tweetId, canonicalUrl);
  const vxPromise = tryVxTwitter(username, tweetId, canonicalUrl);

  const tier1Success = await raceFirstSuccess([fxPromise, reactTweetPromise, vxPromise]);
  if (tier1Success) {
    return tier1Success;
  }

  const [fxRes, reactTweetRes, vxRes] = await Promise.all([
    fxPromise,
    reactTweetPromise,
    vxPromise,
  ]);
  if (fxRes.ok) return fxRes;
  if (reactTweetRes.ok) return reactTweetRes;
  if (vxRes.ok) return vxRes;

  if (fxRes.code === 'PRIVATE_ACCOUNT') {
    return fxRes;
  }
  if (
    fxRes.code === 'NOT_FOUND' &&
    (reactTweetRes.code === 'NOT_FOUND' || vxRes.code === 'NOT_FOUND')
  ) {
    return fxRes;
  }

  // Tier 2: Race Official X oEmbed and X Syndication (proxy) in parallel
  const oembedPromise = tryOfficialXOEmbed(username, tweetId, canonicalUrl);
  const syndicationPromise = trySyndicationViaProxy(username, tweetId, canonicalUrl);

  const tier2Success = await raceFirstSuccess([oembedPromise, syndicationPromise]);
  if (tier2Success) {
    return tier2Success;
  }

  const [oembedRes, syndicationRes] = await Promise.all([oembedPromise, syndicationPromise]);
  if (oembedRes.ok) return oembedRes;
  if (syndicationRes.ok) return syndicationRes;

  if (oembedRes.code === 'NOT_FOUND' || oembedRes.code === 'PRIVATE_ACCOUNT') {
    return oembedRes;
  }
  if (reactTweetRes.code === 'NOT_FOUND' || syndicationRes.code === 'NOT_FOUND') {
    return reactTweetRes.code === 'NOT_FOUND' ? reactTweetRes : syndicationRes;
  }
  if (fxRes.code === 'RATE_LIMITED') {
    return fxRes;
  }

  return {
    ok: false,
    code: oembedRes.code,
    message:
      'Could not reach public X metadata endpoints from this network (if using Brave Shields or an ad-blocker, try lowering shields for this site). You can still create your PNG by editing all fields manually below.',
  };
}
