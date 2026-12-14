import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_LAYOUT_CONFIG,
  renderClassicWhiteReel,
} from '../src/rendering/templates/classicWhiteReel';
import type { TweetData } from '../src/types/tweet';

function createMockContext() {
  const calls: { fillRect: number[][]; fillText: string[] } = {
    fillRect: [],
    fillText: [],
  };

  // Polyfill Path2D if absent in Node test environment
  if (typeof globalThis.Path2D === 'undefined') {
    (globalThis as unknown as { Path2D: unknown }).Path2D = class {
      constructor(_path?: string) {}
    };
  }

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
    save: vi.fn(),
    restore: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    arc: vi.fn(),
    clip: vi.fn(),
    translate: vi.fn(),
    scale: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    drawImage: vi.fn(),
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
    // Majority of lower canvas remains open white space for CapCut video
    expect(metrics.remainingBottomSpace).toBeGreaterThan(1000);
  });

  it('detects bottom overflow on extremely long multi-paragraph text', () => {
    const { ctx } = createMockContext();
    const longTweet: TweetData = {
      displayName: 'Unverified User',
      username: 'longwriter',
      verified: false,
      badgeType: 'blue',
      text: Array.from({ length: 45 }, (_, i) => `Line ${i + 1}: Long tweet paragraph content.`).join('\n'),
      avatarUrl: null,
      originalUrl: '',
      isCustomAvatar: false,
    };

    const metrics = renderClassicWhiteReel(ctx, longTweet, DEFAULT_LAYOUT_CONFIG, null);
    expect(metrics.overflowedBottom).toBe(true);
  });
});
