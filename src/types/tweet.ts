export type VerificationBadgeType = 'blue' | 'gold' | 'grey';

/**
 * Extensible template identifier for layouts.
 */
export type StudioTemplateId = 'classic-white-reel';

export type MediaKind = 'image' | 'video';
export type MediaFitMode = 'contain' | 'cover';
export type MediaAspectPreset = 'original' | '16:9' | '4:3' | '1:1' | '4:5';
export type OutputFormat = 'png' | 'mp4';
export type OutputResolutionPreset = '1080x1920' | '720x1280';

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
  /** Canvas export width in pixels (e.g. 1080 or 720) */
  width: number;
  /** Canvas export height in pixels (e.g. 1920 or 1280) */
  height: number;
  /** Template identifier */
  templateId: StudioTemplateId;
  /** Tweet body font size in 1080p reference pixels */
  textSize: number;
  /** Circular profile image diameter in 1080p reference pixels */
  avatarSize: number;
  /** Top offset (Y coordinate) where the tweet header starts in 1080p reference pixels */
  topOffset: number;
  /** Horizontal canvas padding in 1080p reference pixels */
  horizontalPadding: number;
  /** Show X.com branding on the top right */
  showXBranding: boolean;
}

export interface UploadedMedia {
  kind: MediaKind;
  file: File;
  objectUrl: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  naturalWidth: number;
  naturalHeight: number;
  durationSeconds: number;
}

export interface MediaLayoutConfig {
  /** 'contain' preserves full source without cropping; 'cover' fills frame cleanly */
  fitMode: MediaFitMode;
  /** Frame aspect ratio preset ('original' matches source proportions) */
  aspectPreset: MediaAspectPreset;
  /** Frame width as percentage of tweet content column (50–100%) */
  scalePercent: number;
  /** Vertical spacing below the last line of tweet text (1080p reference pixels) */
  gapBelowText: number;
  /** Horizontal nudge from centered alignment (1080p reference pixels) */
  offsetX: number;
  /** Corner radius of the rounded media frame (1080p reference pixels, default 20) */
  cornerRadius: number;
}

export interface MediaFrameRect {
  x: number;
  y: number;
  width: number;
  height: number;
  cornerRadius: number;
}

export interface VideoExportProgress {
  stage: 'loading-engine' | 'preparing' | 'encoding' | 'finalizing';
  percent: number;
  message: string;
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
