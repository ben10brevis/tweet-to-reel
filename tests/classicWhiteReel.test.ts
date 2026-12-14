import { describe, expect, it, vi } from 'vitest';
import {
  computeMediaFrameRect,
  DEFAULT_LAYOUT_CONFIG,
  DEFAULT_MEDIA_LAYOUT,
  renderClassicWhiteReel,
  renderTweetOverlayWithMediaCutout,
} from '../src/rendering/templates/classicWhiteReel';
import type { TweetData } from '../src/types/tweet';

function createMockContext() {
  const calls: {
    fillRect: number[][];
    fillText: string[];
    drawImage: number[][];
    compositeOps: string[];
  } = {
    fillRect: [],
    fillText: [],
    drawImage: [],
    compositeOps: [],
  };

  if (typeof globalThis.Path2D === 'undefined') {
    (globalThis as unknown as { Path2D: unknown }).Path2D = class {
      constructor(_path?: string) {}
    };
  }

  let _composite = 'source-over';
  const ctx = {
    fillStyle: '#000000',
    strokeStyle: '#000000',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    font: '16px sans-serif',
    textAlign: 'left',
    textBaseline: 'top',
    imageSmoothingEnabled: true,
    imageSmoothingQuality: 'high',
    get globalCompositeOperation() {
      return _composite;
    },
    set globalCompositeOperation(val: string) {
      _composite = val;
      calls.compositeOps.push(val);
    },
    save: vi.fn(),
    restore: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    arc: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    clip: vi.fn(),
    translate: vi.fn(),
    scale: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    drawImage: vi.fn((_img: unknown, dx: number, dy: number, dw: number, dh: number) => {
      calls.drawImage.push([dx, dy, dw, dh]);
    }),
    fillRect: vi.fn((x: number, y: number, w: number, h: number) => {
      calls.fillRect.push([x, y, w, h]);
    }),
    fillText: vi.fn((text: string) => {
      calls.fillText.push(text);
    }),
    measureText: vi.fn((text: string) => ({
      width: Array.from(text).length * 16,
    })),
  } as unknown as CanvasRenderingContext2D;

  return { ctx, calls };
}

describe('renderClassicWhiteReel', () => {
  it('renders 1080x1920 pure white canvas with generous blank lower video area', () => {
    const { ctx, calls } = createMockContext();
    const tweet: TweetData = {
      displayName: 'Hail Prabhas',
      username: 'HailPrabhas007',
      verified: true,
      badgeType: 'blue',
      text: "Another day, another actor talking about #Prabhas's off-screen character ❤️ ❤️\n\nAnd this time, it's @VivekOberoi from #Spirit 🔥",
      avatarUrl: null,
      originalUrl: 'https://x.com/HailPrabhas007/status/1',
      isCustomAvatar: false,
    };

    const metrics = renderClassicWhiteReel(ctx, tweet, DEFAULT_LAYOUT_CONFIG, null);

    expect(calls.fillRect[0]).toEqual([0, 0, 1080, 1920]);
    expect(calls.fillText).toContain('Hail Prabhas');
    expect(calls.fillText).toContain('@HailPrabhas007');
    expect(calls.fillText).toContain('.com');
    expect(metrics.overflowedBottom).toBe(false);
    expect(metrics.mediaRect).toBeNull();
    expect(metrics.remainingBottomSpace).toBeGreaterThan(1000);
  });

  it('places embedded media directly below tweet text preserving original aspect ratio', () => {
    const { ctx, calls } = createMockContext();
    const tweet: TweetData = {
      displayName: 'Hail Prabhas',
      username: 'HailPrabhas007',
      verified: true,
      badgeType: 'blue',
      text: 'Test tweet with embedded video frame',
      avatarUrl: null,
      originalUrl: '',
      isCustomAvatar: false,
    };

    const fakeImage = {} as HTMLImageElement;
    const metrics = renderClassicWhiteReel(ctx, tweet, DEFAULT_LAYOUT_CONFIG, null, {
      drawable: fakeImage,
      naturalWidth: 1920,
      naturalHeight: 1080,
      layout: DEFAULT_MEDIA_LAYOUT,
    });

    expect(metrics.mediaRect).not.toBeNull();
    if (metrics.mediaRect) {
      // Centered horizontally on 1080px canvas with width 936px
      expect(metrics.mediaRect.width).toBe(936);
      expect(metrics.mediaRect.x).toBe(72);
      // 16:9 ratio preserved without distortion (936 / (16/9) = 526.5 -> even 526)
      expect(metrics.mediaRect.height).toBe(526);
      expect(metrics.mediaRect.y).toBeGreaterThan(metrics.contentBottomY);
      expect(metrics.mediaRect.width % 2).toBe(0);
      expect(metrics.mediaRect.height % 2).toBe(0);
      expect(calls.drawImage.length).toBe(1);
    }
  });

  it('shrinks tall 9:16 portrait media proportionally without distorting aspect ratio or overflowing bottom', () => {
    const rect = computeMediaFrameRect({
      outputWidth: 1080,
      outputHeight: 1920,
      contentWidth: 936,
      headerBottomY: 290,
      contentBottomY: 450,
      naturalWidth: 1080,
      naturalHeight: 1920,
      mediaLayout: DEFAULT_MEDIA_LAYOUT,
    });

    expect(rect.y + rect.height).toBeLessThanOrEqual(1920 - 72);
    // Aspect ratio 9:16 = 0.5625 preserved within rounding to even pixels
    const ratio = rect.width / rect.height;
    expect(Math.abs(ratio - 1080 / 1920)).toBeLessThan(0.02);
    expect(rect.width % 2).toBe(0);
    expect(rect.height % 2).toBe(0);
  });

  it('renders transparent rounded cutout overlay for MP4 compositing', () => {
    const { ctx, calls } = createMockContext();
    const tweet: TweetData = {
      displayName: 'Navvora',
      username: 'navvora',
      verified: true,
      badgeType: 'blue',
      text: 'Video overlay test',
      avatarUrl: null,
      originalUrl: '',
      isCustomAvatar: false,
    };

    const rect = renderTweetOverlayWithMediaCutout(
      ctx,
      tweet,
      DEFAULT_LAYOUT_CONFIG,
      null,
      1080,
      1080,
      DEFAULT_MEDIA_LAYOUT
    );

    expect(rect.width).toBe(936);
    expect(rect.height).toBe(936);
    expect(calls.compositeOps).toContain('destination-out');
  });

  it('detects bottom overflow on extremely long multi-paragraph text', () => {
    const { ctx } = createMockContext();
    const longTweet: TweetData = {
      displayName: 'Unverified User',
      username: 'longwriter',
      verified: false,
      badgeType: 'blue',
      text: Array.from({ length: 45 }, (_, i) => `Line ${i + 1}: Long tweet paragraph content.`).join(
        '\n'
      ),
      avatarUrl: null,
      originalUrl: '',
      isCustomAvatar: false,
    };

    const metrics = renderClassicWhiteReel(ctx, longTweet, DEFAULT_LAYOUT_CONFIG, null);
    expect(metrics.overflowedBottom).toBe(true);
  });
});
