export type VerificationBadgeType = 'blue' | 'gold' | 'grey';

/**
 * Extensible template identifier for future Version 2+ layouts
 * (e.g., dark card, custom branding, video-overlay presets).
 */
export type StudioTemplateId = 'classic-white-reel';

export interface TweetData {
  /** Display name shown in bold next to the avatar */
  displayName: string;
  /** Handle without leading '@' (normalized during rendering) */
  username: string;
  /** Whether the verification badge is displayed */
  verified: boolean;
  /** Verification badge variant when verified is true */
  badgeType: VerificationBadgeType;
  /** Tweet body text (supports paragraphs, emojis, #hashtags, @mentions, URLs) */
  text: string;
  /** Remote avatar URL or local Data/Object URL uploaded by the user */
  avatarUrl: string | null;
  /** Original public tweet URL if extracted */
  originalUrl: string;
  /** True when the avatar was uploaded locally by the user */
  isCustomAvatar: boolean;
}

export interface CanvasLayoutConfig {
  /** Canvas export width in pixels (fixed 1080 for v1) */
  width: number;
  /** Canvas export height in pixels (fixed 1920 for v1) */
  height: number;
  /** Template identifier */
  templateId: StudioTemplateId;
  /** Tweet body font size in canvas pixels */
  textSize: number;
  /** Circular profile image diameter in canvas pixels */
  avatarSize: number;
  /** Top offset (Y coordinate) where the tweet header starts in canvas pixels */
  topOffset: number;
  /** Horizontal canvas padding in pixels */
  horizontalPadding: number;
  /** Show X.com branding on the top right */
  showXBranding: boolean;
}

export type ExtractionErrorCode =
  | 'INVALID_URL'
  | 'UNSUPPORTED_URL'
  | 'NOT_FOUND'
  | 'PRIVATE_ACCOUNT'
  | 'RATE_LIMITED'
  | 'NETWORK_ERROR'
  | 'PARSE_ERROR';

export interface ExtractionResult {
  ok: true;
  tweet: TweetData;
  provider: 'fxtwitter' | 'vxtwitter' | 'react-tweet' | 'syndication' | 'oembed';
  warnings: string[];
}

export interface ExtractionFailure {
  ok: false;
  code: ExtractionErrorCode;
  message: string;
  details?: string;
}

export type TweetExtractionResponse = ExtractionResult | ExtractionFailure;
