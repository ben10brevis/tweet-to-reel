import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  extractTweetFromUrl,
  parseOEmbedHtmlText,
  upgradeTwitterAvatarUrl,
} from '../src/services/tweetExtractor';

describe('upgradeTwitterAvatarUrl', () => {
  it('upgrades _normal and _200x200 Twitter avatar URLs to _400x400', () => {
    expect(
      upgradeTwitterAvatarUrl('https://pbs.twimg.com/profile_images/123/abc_normal.jpg')
    ).toBe('https://pbs.twimg.com/profile_images/123/abc_400x400.jpg');
    expect(
      upgradeTwitterAvatarUrl('https://pbs.twimg.com/profile_images/123/abc_200x200.png')
    ).toBe('https://pbs.twimg.com/profile_images/123/abc_400x400.png');
    expect(upgradeTwitterAvatarUrl(null)).toBeNull();
  });
});

describe('parseOEmbedHtmlText', () => {
  it('extracts multi-paragraph text and preserves line breaks from oEmbed blockquote HTML', () => {
    const html =
      '<blockquote class="twitter-tweet"><p lang="en" dir="ltr">First line #Prabhas<br><br>Second line @VivekOberoi ❤️</p>&mdash; User (@user)</blockquote>';
    expect(parseOEmbedHtmlText(html)).toBe('First line #Prabhas\n\nSecond line @VivekOberoi ❤️');
  });
});

describe('extractTweetFromUrl', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('extracts tweet details when FxTwitter succeeds', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('api.fxtwitter.com')) {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                code: 200,
                message: 'OK',
                tweet: {
                  url: 'https://x.com/HailPrabhas007/status/12345',
                  raw_text: {
                    text: "Another day talking about #Prabhas's &amp; @VivekOberoi ❤️",
                  },
                  author: {
                    name: 'Hail Prabhas',
                    screen_name: 'HailPrabhas007',
                    avatar_url: 'https://pbs.twimg.com/profile_images/1/pic_200x200.jpg',
                    verification: { verified: true, type: 'individual' },
                  },
                },
              }),
              { status: 200 }
            )
          );
        }
        return Promise.resolve(new Response(JSON.stringify({ error: 'skip' }), { status: 500 }));
      })
    );

    const res = await extractTweetFromUrl('https://x.com/HailPrabhas007/status/12345');
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.provider).toBe('fxtwitter');
      expect(res.tweet.displayName).toBe('Hail Prabhas');
      expect(res.tweet.username).toBe('HailPrabhas007');
      expect(res.tweet.verified).toBe(true);
      expect(res.tweet.badgeType).toBe('blue');
      expect(res.tweet.avatarUrl).toBe('https://pbs.twimg.com/profile_images/1/pic_400x400.jpg');
      expect(res.tweet.text).toBe("Another day talking about #Prabhas's & @VivekOberoi ❤️");
    }
  });

  it('returns honest NOT_FOUND failure when tweet is deleted', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ code: 404, message: 'NOT_FOUND', tweet: null }), {
          status: 404,
        })
      )
    );

    const res = await extractTweetFromUrl('https://x.com/jack/status/999999999999');
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.code).toBe('NOT_FOUND');
    }
  });

  it('returns PRIVATE_ACCOUNT error when tweet is protected', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ code: 401, message: 'PRIVATE_TWEET', tweet: null }), {
          status: 401,
        })
      )
    );

    const res = await extractTweetFromUrl('https://x.com/privateuser/status/123');
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.code).toBe('PRIVATE_ACCOUNT');
    }
  });

  it('falls back to VxTwitter when FxTwitter fails with network error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('api.fxtwitter.com')) {
          return Promise.reject(new Error('Network down'));
        }
        return Promise.resolve(
          new Response(
            JSON.stringify({
              tweetID: '20',
              tweetURL: 'https://twitter.com/jack/status/20',
              text: 'just setting up my twttr',
              user_name: 'jack',
              user_screen_name: 'jack',
              user_profile_image_url: null,
            }),
            { status: 200 }
          )
        );
      })
    );

    const res = await extractTweetFromUrl('https://twitter.com/jack/status/20');
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.provider).toBe('vxtwitter');
      expect(res.tweet.text).toBe('just setting up my twttr');
      expect(res.tweet.avatarUrl).toBeNull();
    }
  });

  it('falls back to official X oEmbed when third-party endpoints are blocked', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('publish.x.com/oembed')) {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                url: 'https://x.com/jack/status/20',
                author_name: 'jack',
                author_url: 'https://x.com/jack',
                html: '<blockquote class="twitter-tweet"><p>just setting up my twttr</p></blockquote>',
              }),
              { status: 200 }
            )
          );
        }
        return Promise.reject(new Error('Blocked by ISP'));
      })
    );

    const res = await extractTweetFromUrl('https://x.com/jack/status/20');
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.provider).toBe('oembed');
      expect(res.tweet.displayName).toBe('jack');
      expect(res.tweet.username).toBe('jack');
      expect(res.tweet.text).toBe('just setting up my twttr');
      expect(res.tweet.avatarUrl).toBe('https://unavatar.io/x/jack');
    }
  });

  it('extracts via React-Tweet endpoint when FxTwitter and VxTwitter are blocked', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('react-tweet.vercel.app')) {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                data: {
                  __typename: 'Tweet',
                  id_str: '1770825760162353449',
                  text: '@jack Hello from the future',
                  user: {
                    name: 'Lex Fridman',
                    screen_name: 'lexfridman',
                    is_blue_verified: true,
                    profile_image_url_https:
                      'https://pbs.twimg.com/profile_images/1854713863817646088/nTmsz7jR_normal.jpg',
                  },
                },
              }),
              { status: 200 }
            )
          );
        }
        return Promise.reject(new Error('Blocked by ISP'));
      })
    );

    const res = await extractTweetFromUrl('https://x.com/lexfridman/status/1770825760162353449');
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.provider).toBe('react-tweet');
      expect(res.tweet.displayName).toBe('Lex Fridman');
      expect(res.tweet.username).toBe('lexfridman');
      expect(res.tweet.verified).toBe(true);
      expect(res.tweet.avatarUrl).toBe(
        'https://pbs.twimg.com/profile_images/1854713863817646088/nTmsz7jR_400x400.jpg'
      );
    }
  });
});
