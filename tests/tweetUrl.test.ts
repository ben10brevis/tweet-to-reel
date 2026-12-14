import { describe, expect, it } from 'vitest';
import { normalizeUsername, parseTweetUrl } from '../src/utils/tweetUrl';

describe('parseTweetUrl', () => {
  it('accepts standard x.com and twitter.com post URLs', () => {
    const xRes = parseTweetUrl('https://x.com/HailPrabhas007/status/1899999999999999999?s=20');
    expect(xRes.ok).toBe(true);
    if (xRes.ok) {
      expect(xRes.data).toEqual({
        username: 'HailPrabhas007',
        tweetId: '1899999999999999999',
        canonicalUrl: 'https://x.com/HailPrabhas007/status/1899999999999999999',
      });
    }

    const twRes = parseTweetUrl('https://twitter.com/jack/status/20');
    expect(twRes.ok).toBe(true);
    if (twRes.ok) {
      expect(twRes.data).toEqual({
        username: 'jack',
        tweetId: '20',
        canonicalUrl: 'https://x.com/jack/status/20',
      });
    }
  });

  it('accepts mobile and /i/web/status URLs without explicit protocol', () => {
    const mobileRes = parseTweetUrl('mobile.twitter.com/user_1/status/123456789');
    expect(mobileRes.ok).toBe(true);

    const webRes = parseTweetUrl('https://x.com/i/web/status/987654321');
    expect(webRes.ok).toBe(true);
    if (webRes.ok) {
      expect(webRes.data.username).toBe('i');
      expect(webRes.data.tweetId).toBe('987654321');
    }
  });

  it('rejects empty, non-X domains, and non-status URLs', () => {
    expect(parseTweetUrl('').ok).toBe(false);
    expect(parseTweetUrl('not a url at all').ok).toBe(false);
    expect(parseTweetUrl('https://instagram.com/p/12345').ok).toBe(false);
    expect(parseTweetUrl('https://x.com/jack').ok).toBe(false);
    expect(parseTweetUrl('https://x.com/jack/status/abc').ok).toBe(false);
  });
});

describe('normalizeUsername', () => {
  it('strips leading @ symbols and surrounding whitespace', () => {
    expect(normalizeUsername('  @@HailPrabhas007  ')).toBe('HailPrabhas007');
    expect(normalizeUsername('jack')).toBe('jack');
  });
});
