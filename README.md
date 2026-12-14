# Navvora Tweet Studio (Version 1.0)

Convert public X (Twitter) posts into Instagram Reel-ready **9:16 (`1080 × 1920`) PNG** images — completely free, client-side, with zero login or API keys.

## Features (Version 1.0)

- **Public X / Twitter URL Extraction**: Supports `x.com`, `twitter.com`, `mobile.x.com`, and `mobile.twitter.com` post links via free public metadata endpoints (`api.fxtwitter.com` and `api.vxtwitter.com` in parallel, with automatic fallback to X Syndication and official `publish.x.com/oembed`).
- **Accurate Reel-Ready Layout (`1080 × 1920`, `#FFFFFF`)**:
  - Circular profile picture, bold display name, optional verification badge (`Blue`, `Gold`, `Grey`), `@username`, and right-aligned `X.com` branding.
  - Multi-paragraph text rendering with emoji preservation, automatic line wrapping, and X-blue styling for `#hashtags`, `@mentions`, `$cashtags`, and URLs.
  - Clean, uninterrupted white bottom region reserved for placing videos in CapCut or Instagram Reels.
- **Live Studio Editing**:
  - Replace profile picture with a custom uploaded image or remove it for an initials fallback.
  - Edit display name, username, verification badge visibility/color, `X.com` branding visibility, and tweet text.
  - Adjust text size, profile image size, and vertical top positioning with instant live preview.
- **CORS-Safe High-Quality PNG Export**:
  - Exports exact `1080 × 1920` `Navvora-Tweet-Studio.png` directly from HTML5 Canvas.
  - Fetches external profile avatars safely via CORS/Blob with proxy and initials fallbacks so PNG export never breaks.
- **Mobile-First Responsive UI**: Dark editor interface optimized for both desktop and Android mobile browsers without horizontal scrolling.

## Tech Stack

- React 19 + TypeScript + Vite 6
- HTML5 2D Canvas API
- Vitest for automated testing
- Zero backend servers, zero databases, zero paid APIs

## Local Development

```bash
npm install
npm run dev
```

Run tests and production build:

```bash
npm test
npm run build
```

## Architecture (Future-Ready)

```text
src/
  types/tweet.ts                  # Shared domain types & extensible template IDs
  utils/tweetUrl.ts               # X/Twitter URL parsing & validation
  utils/textTokens.ts             # Hashtag/mention/link tokenization & wrapping
  services/tweetExtractor.ts      # Multi-provider extractor (FxEmbed/VxTwitter -> Syndication/X oEmbed)
  services/avatarLoader.ts        # CORS-safe image loader & fallback handling
  rendering/
    templates/classicWhiteReel.ts # 1080x1920 white Reel template
    tweetCanvasRenderer.ts        # Canvas rendering & PNG export pipeline
  components/                     # Header, URL bar, live editor, 9:16 preview
```

## Free Deployment on GitHub Pages

The project is pre-configured with `base: './'` in `vite.config.ts` and an automated GitHub Actions workflow in `.github/workflows/deploy.yml`.

1. Create a new repository on GitHub and push this project to the `main` branch:
   ```bash
   git init
   git add .
   git commit -m "Initial Navvora Tweet Studio v1.0"
   git branch -M main
   git remote add origin https://github.com/<your-username>/<your-repo>.git
   git push -u origin main
   ```
2. In your GitHub repository, open **Settings → Pages**.
3. Under **Build and deployment → Source**, choose **GitHub Actions**.
4. Wait ~1 minute for the **Deploy Navvora Tweet Studio to GitHub Pages** workflow to finish.
5. Your app will be live at `https://<your-username>.github.io/<your-repo>/`.
