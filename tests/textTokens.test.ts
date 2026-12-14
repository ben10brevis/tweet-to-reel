import { describe, expect, it } from 'vitest';
import { tokenizeLine, wrapTweetText } from '../src/utils/textTokens';

describe('tokenizeLine', () => {
  it('highlights hashtags, mentions, and URLs while preserving surrounding text', () => {
    const spans = tokenizeLine("Another day talking about #Prabhas's character ❤️ and @VivekOberoi");
    expect(spans).toEqual([
      { text: 'Another day talking about ', isHighlight: false },
      { text: '#Prabhas', isHighlight: true },
      { text: "'s character ❤️ and ", isHighlight: false },
      { text: '@VivekOberoi', isHighlight: true },
    ]);
  });

  it('excludes trailing sentence punctuation from highlighted URLs', () => {
    const spans = tokenizeLine('Check https://x.com/jack/status/20.');
    expect(spans).toEqual([
      { text: 'Check ', isHighlight: false },
      { text: 'https://x.com/jack/status/20', isHighlight: true },
      { text: '.', isHighlight: false },
    ]);
  });
});

describe('wrapTweetText', () => {
  const fixedMeasure = (str: string) => Array.from(str).length * 10;

  it('preserves blank paragraph lines and wraps lines within maxWidth', () => {
    const input = 'Hello world from #Navvora\n\nSecond paragraph with @mention 🔥';
    const lines = wrapTweetText(input, 160, fixedMeasure);

    expect(lines.some((l) => l.isEmptyLine)).toBe(true);
    for (const line of lines) {
      if (!line.isEmptyLine) {
        const lineText = line.spans.map((s) => s.text).join('');
        expect(fixedMeasure(lineText)).toBeLessThanOrEqual(160);
      }
    }
  });

  it('safely breaks long unbroken URLs across lines without overflowing maxWidth', () => {
    const longUrl = 'https://example.com/' + 'a'.repeat(50);
    const lines = wrapTweetText(longUrl, 120, fixedMeasure);
    expect(lines.length).toBeGreaterThan(2);
    for (const line of lines) {
      const lineText = line.spans.map((s) => s.text).join('');
      expect(fixedMeasure(lineText)).toBeLessThanOrEqual(120);
    }
  });
});
