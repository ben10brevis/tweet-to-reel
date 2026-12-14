import type {
  CanvasLayoutConfig,
  MediaAspectPreset,
  MediaFrameRect,
  MediaLayoutConfig,
  TweetData,
  VerificationBadgeType,
} from '../../types/tweet';
import { normalizeUsername } from '../../utils/tweetUrl';
import { wrapTweetText } from '../../utils/textTokens';

export const DEFAULT_LAYOUT_CONFIG: CanvasLayoutConfig = {
  width: 1080,
  height: 1920,
  templateId: 'classic-white-reel',
  textSize: 37,
  avatarSize: 100,
  topOffset: 190,
  horizontalPadding: 72,
  showXBranding: true,
};

export const DEFAULT_MEDIA_LAYOUT: MediaLayoutConfig = {
  fitMode: 'contain',
  aspectPreset: 'original',
  scalePercent: 100,
  gapBelowText: 38,
  offsetX: 0,
  cornerRadius: 20,
};

export const CANVAS_FONT_STACK =
  '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji"';

const COLORS = {
  background: '#FFFFFF',
  textPrimary: '#0F1419',
  textSecondary: '#536471',
  xBlue: '#1D9BF0',
  badgeGold: '#EAB308',
  badgeGrey: '#829AAB',
  avatarFallbackBg: '#EFF3F4',
  avatarFallbackText: '#536471',
  avatarBorder: 'rgba(15, 20, 25, 0.08)',
};

export type MediaDrawable = HTMLImageElement | HTMLVideoElement | HTMLCanvasElement;

export interface MediaSourceInput {
  drawable: MediaDrawable | null;
  naturalWidth: number;
  naturalHeight: number;
  layout: MediaLayoutConfig;
}

export interface RenderMetrics {
  headerBottomY: number;
  contentBottomY: number;
  remainingBottomSpace: number;
  overflowedBottom: boolean;
  mediaRect: MediaFrameRect | null;
}

function getInitials(displayName: string, username: string): string {
  const source = (displayName || username || 'X').trim();
  const words = source.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${Array.from(words[0])[0] ?? ''}${Array.from(words[1])[0] ?? ''}`.toUpperCase();
  }
  return Array.from(source).slice(0, 2).join('').toUpperCase() || 'X';
}

function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
): void {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function toEven(value: number): number {
  const rounded = Math.round(value);
  return Math.max(2, rounded % 2 === 0 ? rounded : rounded - 1);
}

function resolveAspectRatio(
  preset: MediaAspectPreset,
  naturalWidth: number,
  naturalHeight: number
): number {
  const safeNatural = naturalWidth > 0 && naturalHeight > 0 ? naturalWidth / naturalHeight : 1;
  switch (preset) {
    case '16:9':
      return 16 / 9;
    case '4:3':
      return 4 / 3;
    case '1:1':
      return 1;
    case '4:5':
      return 4 / 5;
    case 'original':
    default:
      return safeNatural;
  }
}

/**
 * Computes the exact integer media frame rectangle (guaranteed even dimensions for H.264)
 * placed immediately below the tweet text and centered horizontally inside the white canvas.
 */
export function computeMediaFrameRect(params: {
  outputWidth: number;
  outputHeight: number;
  contentWidth: number;
  headerBottomY: number;
  contentBottomY: number;
  naturalWidth: number;
  naturalHeight: number;
  mediaLayout: MediaLayoutConfig;
}): MediaFrameRect {
  const {
    outputWidth,
    outputHeight,
    contentWidth,
    headerBottomY,
    contentBottomY,
    naturalWidth,
    naturalHeight,
    mediaLayout,
  } = params;

  const resScale = outputWidth / 1080;
  const clampedScale = Math.max(40, Math.min(100, mediaLayout.scalePercent));
  let frameWidth = toEven(contentWidth * (clampedScale / 100));

  const targetRatio = resolveAspectRatio(
    mediaLayout.aspectPreset,
    naturalWidth,
    naturalHeight
  );
  let frameHeight = toEven(frameWidth / targetRatio);

  const minY = Math.round(headerBottomY + 18 * resScale);
  const desiredY = Math.round(contentBottomY + mediaLayout.gapBelowText * resScale);
  const maxY = Math.round(outputHeight - 160 * resScale);
  const frameY = Math.max(minY, Math.min(maxY, desiredY));

  const bottomSafeMargin = Math.round(72 * resScale);
  const maxAvailableHeight = toEven(Math.max(120 * resScale, outputHeight - frameY - bottomSafeMargin));

  if (frameHeight > maxAvailableHeight) {
    if (mediaLayout.aspectPreset === 'original' || mediaLayout.fitMode === 'contain') {
      const shrink = maxAvailableHeight / frameHeight;
      frameHeight = maxAvailableHeight;
      frameWidth = toEven(Math.max(120 * resScale, frameWidth * shrink));
    } else {
      frameHeight = maxAvailableHeight;
    }
  }

  const sideMargin = Math.round(16 * resScale);
  const rawX = (outputWidth - frameWidth) / 2 + mediaLayout.offsetX * resScale;
  const frameX = Math.round(
    Math.max(sideMargin, Math.min(outputWidth - frameWidth - sideMargin, rawX))
  );

  const cornerRadius = Math.min(
    Math.round(mediaLayout.cornerRadius * resScale),
    Math.floor(Math.min(frameWidth, frameHeight) / 2)
  );

  return {
    x: frameX,
    y: frameY,
    width: frameWidth,
    height: frameHeight,
    cornerRadius,
  };
}

function drawCoverAvatar(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  x: number,
  y: number,
  size: number
): void {
  const imgW = image.naturalWidth || image.width;
  const imgH = image.naturalHeight || image.height;
  if (!imgW || !imgH) return;

  const scale = Math.max(size / imgW, size / imgH);
  const drawW = imgW * scale;
  const drawH = imgH * scale;
  const drawX = x + (size - drawW) / 2;
  const drawY = y + (size - drawH) / 2;

  ctx.save();
  ctx.beginPath();
  ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, drawX, drawY, drawW, drawH);
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.arc(x + size / 2, y + size / 2, size / 2 - 0.5, 0, Math.PI * 2);
  ctx.strokeStyle = COLORS.avatarBorder;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}

function drawFallbackAvatar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  displayName: string,
  username: string
): void {
  const cx = x + size / 2;
  const cy = y + size / 2;

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, size / 2, 0, Math.PI * 2);
  ctx.fillStyle = COLORS.avatarFallbackBg;
  ctx.fill();
  ctx.strokeStyle = COLORS.avatarBorder;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const initials = getInitials(displayName, username);
  ctx.fillStyle = COLORS.avatarFallbackText;
  ctx.font = `700 ${Math.round(size * 0.36)}px ${CANVAS_FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(initials, cx, cy + 1);
  ctx.restore();
}

function drawVerifiedBadge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  diameter: number,
  badgeType: VerificationBadgeType
): void {
  const radius = diameter / 2;
  const fillColor =
    badgeType === 'gold'
      ? COLORS.badgeGold
      : badgeType === 'grey'
        ? COLORS.badgeGrey
        : COLORS.xBlue;

  ctx.save();
  ctx.translate(cx, cy);

  const lobes = 8;
  const outerR = radius;
  const innerR = radius * 0.82;
  ctx.beginPath();
  for (let i = 0; i < lobes * 2; i++) {
    const angle = (i * Math.PI) / lobes - Math.PI / 2;
    const r = i % 2 === 0 ? outerR : innerR;
    const px = Math.cos(angle) * r;
    const py = Math.sin(angle) * r;
    if (i === 0) {
      ctx.moveTo(px, py);
    } else {
      ctx.lineTo(px, py);
    }
  }
  ctx.closePath();
  ctx.fillStyle = fillColor;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.83, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(-radius * 0.36, radius * 0.03);
  ctx.lineTo(-radius * 0.1, radius * 0.28);
  ctx.lineTo(radius * 0.38, -radius * 0.25);
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = Math.max(2.2, diameter * 0.13);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();

  ctx.restore();
}

function drawXDotComBranding(
  ctx: CanvasRenderingContext2D,
  rightEdgeX: number,
  centerY: number,
  scaleFactor: number
): number {
  const logoSize = Math.round(33 * scaleFactor);
  const dotComFontSize = Math.round(31 * scaleFactor);
  const dotComText = '.com';

  ctx.save();
  ctx.font = `700 ${dotComFontSize}px ${CANVAS_FONT_STACK}`;
  ctx.fillStyle = COLORS.textPrimary;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  const dotComWidth = ctx.measureText(dotComText).width;
  const gap = Math.round(2 * scaleFactor);
  const totalWidth = logoSize + gap + dotComWidth;
  const startX = rightEdgeX - totalWidth;

  ctx.fillText(dotComText, startX + logoSize + gap, centerY + 1);

  const scale = logoSize / 24;
  const logoTopY = centerY - logoSize / 2;
  ctx.translate(startX, logoTopY);
  ctx.scale(scale, scale);

  const path = new Path2D(
    'M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z'
  );
  ctx.fillStyle = COLORS.textPrimary;
  ctx.fill(path);

  ctx.restore();
  return totalWidth;
}

function truncateTextToWidth(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) {
    return text;
  }
  const ellipsis = '…';
  let chars = Array.from(text);
  while (chars.length > 0 && ctx.measureText(chars.join('') + ellipsis).width > maxWidth) {
    chars = chars.slice(0, -1);
  }
  return chars.join('') + ellipsis;
}

function drawMediaIntoRoundedFrame(
  ctx: CanvasRenderingContext2D,
  drawable: MediaDrawable,
  naturalWidth: number,
  naturalHeight: number,
  rect: MediaFrameRect,
  fitMode: 'contain' | 'cover'
): void {
  if (!naturalWidth || !naturalHeight) return;

  ctx.save();
  traceRoundedRect(ctx, rect.x, rect.y, rect.width, rect.height, rect.cornerRadius);
  ctx.clip();

  // Keep white canvas background behind contain-fitted media
  ctx.fillStyle = COLORS.background;
  ctx.fillRect(rect.x, rect.y, rect.width, rect.height);

  const scale =
    fitMode === 'cover'
      ? Math.max(rect.width / naturalWidth, rect.height / naturalHeight)
      : Math.min(rect.width / naturalWidth, rect.height / naturalHeight);

  const drawW = naturalWidth * scale;
  const drawH = naturalHeight * scale;
  const drawX = rect.x + (rect.width - drawW) / 2;
  const drawY = rect.y + (rect.height - drawH) / 2;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(drawable, drawX, drawY, drawW, drawH);
  ctx.restore();
}

/**
 * Renders the Classic White Instagram Reel 9:16 Tweet template (with optional embedded image/video frame).
 */
export function renderClassicWhiteReel(
  ctx: CanvasRenderingContext2D,
  tweet: TweetData,
  config: CanvasLayoutConfig,
  avatarImage: HTMLImageElement | null,
  media?: MediaSourceInput | null
): RenderMetrics {
  const { width, height, showXBranding } = config;
  const resScale = width / 1080;

  const horizontalPadding = Math.round(config.horizontalPadding * resScale);
  const topOffset = Math.round(config.topOffset * resScale);
  const avatarSize = Math.round(config.avatarSize * resScale);
  const textSize = Math.round(config.textSize * resScale);

  // 1. Pure white background (#FFFFFF) — no borders, placeholders, or watermarks
  ctx.save();
  ctx.fillStyle = COLORS.background;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();

  const contentLeft = horizontalPadding;
  const contentRight = width - horizontalPadding;
  const contentWidth = contentRight - contentLeft;

  // 2. Profile Avatar
  const avatarX = contentLeft;
  const avatarY = topOffset;

  if (avatarImage) {
    drawCoverAvatar(ctx, avatarImage, avatarX, avatarY, avatarSize);
  } else {
    drawFallbackAvatar(ctx, avatarX, avatarY, avatarSize, tweet.displayName, tweet.username);
  }

  // 3. Right-side X.com branding
  const headerCenterY = avatarY + avatarSize / 2;
  const headerScale = Math.max(0.82, Math.min(1.18, config.avatarSize / 100)) * resScale;
  let brandingReservedWidth = 0;
  if (showXBranding) {
    brandingReservedWidth =
      drawXDotComBranding(ctx, contentRight, headerCenterY, headerScale) + Math.round(24 * resScale);
  }

  // 4. Display Name, Verification Badge, and @username
  const textStartX = avatarX + avatarSize + Math.round(22 * headerScale);
  const maxHeaderTextWidth = Math.max(
    Math.round(120 * resScale),
    contentRight - brandingReservedWidth - textStartX
  );

  const nameFontSize = Math.round(34 * headerScale);
  const handleFontSize = Math.round(29 * headerScale);
  const badgeDiameter = Math.round(30 * headerScale);
  const badgeGap = Math.round(9 * headerScale);

  const displayName = tweet.displayName.trim() || 'Display Name';
  const normalizedHandle = normalizeUsername(tweet.username) || 'username';
  const handleText = `@${normalizedHandle}`;

  const nameLineCenterY = avatarY + avatarSize * 0.34;
  const handleLineCenterY = avatarY + avatarSize * 0.72;

  ctx.save();
  ctx.font = `700 ${nameFontSize}px ${CANVAS_FONT_STACK}`;
  ctx.fillStyle = COLORS.textPrimary;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  const reservedForBadge = tweet.verified ? badgeDiameter + badgeGap : 0;
  const fittedName = truncateTextToWidth(
    ctx,
    displayName,
    Math.max(Math.round(60 * resScale), maxHeaderTextWidth - reservedForBadge)
  );
  ctx.fillText(fittedName, textStartX, nameLineCenterY);

  if (tweet.verified) {
    const nameWidth = ctx.measureText(fittedName).width;
    const badgeCenterX = textStartX + nameWidth + badgeGap + badgeDiameter / 2;
    drawVerifiedBadge(ctx, badgeCenterX, nameLineCenterY - 1, badgeDiameter, tweet.badgeType);
  }

  ctx.font = `400 ${handleFontSize}px ${CANVAS_FONT_STACK}`;
  ctx.fillStyle = COLORS.textSecondary;
  const fittedHandle = truncateTextToWidth(ctx, handleText, maxHeaderTextWidth);
  ctx.fillText(fittedHandle, textStartX, handleLineCenterY);
  ctx.restore();

  // 5. Tweet Text Content
  const headerBottomY = avatarY + avatarSize;
  const bodyStartY =
    headerBottomY + Math.round(42 * Math.max(0.85, config.textSize / 37) * resScale);
  const lineHeight = Math.round(textSize * 1.4);
  const emptyLineHeight = Math.round(textSize * 0.72);

  ctx.save();
  ctx.font = `400 ${textSize}px ${CANVAS_FONT_STACK}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  const wrappedLines = wrapTweetText(tweet.text, contentWidth, (str) => ctx.measureText(str).width);

  let cursorY = bodyStartY;
  for (const line of wrappedLines) {
    if (line.isEmptyLine) {
      cursorY += emptyLineHeight;
      continue;
    }

    let cursorX = contentLeft;
    for (const span of line.spans) {
      ctx.fillStyle = span.isHighlight ? COLORS.xBlue : COLORS.textPrimary;
      ctx.fillText(span.text, cursorX, cursorY);
      cursorX += ctx.measureText(span.text).width;
    }

    cursorY += lineHeight;
  }
  ctx.restore();

  // 6. Optional Media Section placed directly below tweet text
  let mediaRect: MediaFrameRect | null = null;
  let compositionBottomY = cursorY;

  if (media && media.naturalWidth > 0 && media.naturalHeight > 0) {
    mediaRect = computeMediaFrameRect({
      outputWidth: width,
      outputHeight: height,
      contentWidth,
      headerBottomY,
      contentBottomY: cursorY,
      naturalWidth: media.naturalWidth,
      naturalHeight: media.naturalHeight,
      mediaLayout: media.layout,
    });

    if (media.drawable) {
      drawMediaIntoRoundedFrame(
        ctx,
        media.drawable,
        media.naturalWidth,
        media.naturalHeight,
        mediaRect,
        media.layout.fitMode
      );
    }

    compositionBottomY = mediaRect.y + mediaRect.height;
  }

  const remainingBottomSpace = Math.max(0, height - compositionBottomY);

  return {
    headerBottomY,
    contentBottomY: cursorY,
    remainingBottomSpace,
    overflowedBottom: compositionBottomY > height - Math.round(60 * resScale),
    mediaRect,
  };
}

/**
 * Renders the static white tweet template with a transparent rounded-rect cutout
 * at the media frame position, ready for pixel-accurate FFmpeg video compositing.
 */
export function renderTweetOverlayWithMediaCutout(
  ctx: CanvasRenderingContext2D,
  tweet: TweetData,
  config: CanvasLayoutConfig,
  avatarImage: HTMLImageElement | null,
  naturalWidth: number,
  naturalHeight: number,
  mediaLayout: MediaLayoutConfig
): MediaFrameRect {
  const metrics = renderClassicWhiteReel(ctx, tweet, config, avatarImage, {
    drawable: null,
    naturalWidth,
    naturalHeight,
    layout: mediaLayout,
  });

  if (!metrics.mediaRect) {
    throw new Error('Could not compute media frame rectangle for video overlay');
  }

  const rect = metrics.mediaRect;

  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  traceRoundedRect(ctx, rect.x, rect.y, rect.width, rect.height, rect.cornerRadius);
  ctx.fillStyle = '#000000';
  ctx.fill();
  ctx.restore();

  return rect;
}
