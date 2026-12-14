# Navvora Tweet Studio (Version 2.0)

Convert public X (Twitter) posts — with optional uploaded images or videos — into Instagram Reel-ready **9:16 (`1080 × 1920`) PNG** or **MP4** compositions completely free in your browser, with zero login, zero API keys, and zero server uploads.

## Features (Version 2.0)

- **All Version 1.0 Features Preserved**:
  - Public X / Twitter URL extraction (`x.com`, `twitter.com`, `mobile.*`, `/i/web/status/...`) via parallel multi-provider extraction (`api.fxtwitter.com`, `react-tweet.vercel.app`, `api.vxtwitter.com`, `publish.x.com/oembed`, and X Syndication fallback).
  - Pure `#FFFFFF` 9:16 layout with circular avatar, bold display name, optional verification badge (`Blue`, `Gold`, `Grey`), `@username`, right-aligned `𝕏.com` branding, and X-blue `#hashtags`, `@mentions`, and links.
  - Full manual editing when a tweet is private, deleted, or unreachable.
- **Embedded Image & Video Media Section**:
  - Upload **Images** (`JPG`, `JPEG`, `PNG`, `WebP`) or **Videos** (`MP4`, `WebM`, `MOV`) placed directly below the tweet text inside a centered, rounded-corner frame (`20px` default radius).
  - Preserves original aspect ratio (`Contain` mode without cropping or distortion, plus optional `Cover` mode, aspect presets, frame size, spacing below tweet, horizontal offset, and corner radius sliders).
- **Dual Output Selector (`[ PNG IMAGE ]` / `[ MP4 VIDEO ]`)**:
  - **PNG Export**: Exports static `1080 × 1920` (or `720 × 1280`) `Navvora-Tweet-Studio.png` with tweet only, tweet + image, or tweet + any scrubbed video frame.
  - **MP4 Export**: Processes locally in the browser using **FFmpeg.wasm (`@ffmpeg/ffmpeg`)**, keeping the white tweet header and text stationary while playing the uploaded video inside the rounded frame with original duration, frame rate, and audio preserved (`-c:a copy` when compatible, or AAC fallback).
- **Mobile-First Studio Interface**: Dark responsive editor with real-time 9:16 Canvas preview, video playback/frame scrubber, export progress bar, and cancel support.

## Browser-Side Video Processing & Free Hosting Notes

- **GitHub Pages Compatible**: Uses single-threaded `@ffmpeg/core@0.12.10` (`esm`), which runs without requiring `SharedArrayBuffer` or `COOP`/`COEP` server headers.
- **Audio & Codec Behavior**: Source MP4/MOV AAC audio tracks are stream-copied directly without re-encoding (`-c:a copy`); WebM (Opus/Vorbis) or non-AAC tracks are automatically transcoded to AAC (`192 kbps`) for universal MP4 playback.
- **Mobile & Large Video Limits**: In-browser WASM runs inside the browser tab's memory (~2 GB heap limit). Videos are capped at 350 MB, and for large/long clips on Android mobile devices, switching Output Resolution to **`720 × 1280 (Mobile Fast)`** is recommended to avoid out-of-memory errors and speed up encoding.
- **Initial FFmpeg Load**: The first MP4 export downloads `ffmpeg-core.wasm` (~31 MB) from jsDelivr/unpkg CDN and caches it in browser memory for subsequent exports.

## Tech Stack

- React 19 + TypeScript + Vite 6
- HTML5 2D Canvas API
- `@ffmpeg/ffmpeg` (`0.12.x`) + `@ffmpeg/util` (`0.12.x`)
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

## Free Deployment on GitHub Pages

The repository includes `base: './'` + `optimizeDeps.exclude` in [vite.config.ts](vite.config.ts) and an automated GitHub Actions workflow in [.github/workflows/deploy.yml](.github/workflows/deploy.yml).

1. Push to the `main` branch.
2. In your GitHub repository, open **Settings → Pages**.
3. Under **Build and deployment → Source**, choose **GitHub Actions**.
4. Wait ~1 minute for the **Deploy Navvora Tweet Studio to GitHub Pages** workflow to complete.
