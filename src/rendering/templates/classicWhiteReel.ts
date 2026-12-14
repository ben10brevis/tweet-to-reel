import type { CanvasLayoutConfig, TweetData, VerificationBadgeType } from '../../types/tweet';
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

export interface RenderMetrics {
  headerBottomY: number;
  contentBottomY: number;
  remainingBottomSpace: number;
  overflowedBottom: boolean;
}

function getInitials(displayName: string, username: string): string {
  const source = (displayName || username || 'X').trim();
  const words = source.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${Array.from(words[0])[0] ?? ''}${Array.from(words[1])[0] ?? ''}`.toUpperCase();
  }
  return Array.from(source).slice(0, 2).join('').toUpperCase() || 'X';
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

  // Subtle hairline ring for clean definition against pure white background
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

/**
 * Draws a crisp vector X/Twitter verified badge (scalloped seal + checkmark).
 */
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

  // Scalloped 8-lobe badge silhouette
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

  // Inner circle smooths the seal cleanly
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.83, 0, Math.PI * 2);
  ctx.fill();

  // Checkmark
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

/**
 * Draws the stylized "𝕏.com" branding aligned to the right edge of the header.
 * Returns total rendered width so the display name can avoid overlapping it.
 */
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

  // Draw '.com'
  ctx.fillText(dotComText, startX + logoSize + gap, centerY + 1);

  // Draw crisp vector X logo (official proportions normalized to 24x24 viewBox)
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

/**
 * Renders the Classic White Instagram Reel 9:16 Tweet template onto the supplied 2D context.
 */
export function renderClassicWhiteReel(
  ctx: CanvasRenderingContext2D,
  tweet: TweetData,
  config: CanvasLayoutConfig,
  avatarImage: HTMLImageElement | null
): RenderMetrics {
  const { width, height, horizontalPadding, topOffset, avatarSize, textSize, showXBranding } = config;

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
  const headerScale = Math.max(0.82, Math.min(1.18, avatarSize / 100));
  let brandingReservedWidth = 0;
  if (showXBranding) {
    brandingReservedWidth = drawXDotComBranding(ctx, contentRight, headerCenterY, headerScale) + 24;
  }

  // 4. Display Name, Verification Badge, and @username
  const textStartX = avatarX + avatarSize + Math.round(22 * headerScale);
  const maxHeaderTextWidth = Math.max(120, contentRight - brandingReservedWidth - textStartX);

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
    Math.max(60, maxHeaderTextWidth - reservedForBadge)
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
  const bodyStartY = headerBottomY + Math.round(42 * Math.max(0.85, textSize / 37));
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

  const contentBottomY = cursorY;
  const remainingBottomSpace = Math.max(0, height - contentBottomY);

  return {
    headerBottomY,
    contentBottomY,
    remainingBottomSpace,
    overflowedBottom: contentBottomY > height - 80,
  };
}
