import { useCallback, useEffect, useRef, useState } from 'react';
import { CanvasPreviewPanel } from './components/CanvasPreviewPanel';
import { Header } from './components/Header';
import { TweetEditorPanel } from './components/TweetEditorPanel';
import { UrlInputBar } from './components/UrlInputBar';
import {
  DEFAULT_LAYOUT_CONFIG,
  DEFAULT_MEDIA_LAYOUT,
  type MediaDrawable,
} from './rendering/templates/classicWhiteReel';
import {
  exportTweetAsPngBlob,
  renderTweetToCanvas,
  triggerFileDownload,
} from './rendering/tweetCanvasRenderer';
import { loadSafeAvatarImage } from './services/avatarLoader';
import { extractTweetFromUrl } from './services/tweetExtractor';
import { cancelVideoExport, exportTweetVideoAsMp4 } from './services/videoExporter';
import type {
  CanvasLayoutConfig,
  MediaLayoutConfig,
  OutputFormat,
  OutputResolutionPreset,
  TweetData,
  UploadedMedia,
  VideoExportProgress,
} from './types/tweet';
import { loadUploadedMediaFile } from './utils/mediaLoader';

const STARTER_TWEET: TweetData = {
  displayName: 'Navvora Studio',
  username: 'navvorastudio',
  verified: true,
  badgeType: 'blue',
  text:
    'Paste any public X or Twitter post URL above and click Generate Tweet ✨\n\nOptionally upload an image or video below, then download a crisp 9:16 PNG or MP4 ready for #Reels & #Shorts.',
  avatarUrl: null,
  originalUrl: '',
  isCustomAvatar: false,
};

function getDimensionsForPreset(preset: OutputResolutionPreset): { width: number; height: number } {
  return preset === '720x1280' ? { width: 720, height: 1280 } : { width: 1080, height: 1920 };
}

export function App() {
  const [urlInput, setUrlInput] = useState('');
  const [tweet, setTweet] = useState<TweetData>(STARTER_TWEET);
  const [lastExtractedTweet, setLastExtractedTweet] = useState<TweetData | null>(null);
  const [layout, setLayout] = useState<CanvasLayoutConfig>(DEFAULT_LAYOUT_CONFIG);

  // V2 Media & Output State
  const [uploadedMedia, setUploadedMedia] = useState<UploadedMedia | null>(null);
  const [mediaLayout, setMediaLayout] = useState<MediaLayoutConfig>(DEFAULT_MEDIA_LAYOUT);
  const [mediaWarning, setMediaWarning] = useState<string | null>(null);
  const [outputFormat, setOutputFormat] = useState<OutputFormat>('png');
  const [resolutionPreset, setResolutionPreset] = useState<OutputResolutionPreset>('1080x1920');

  // Video Preview Playback State
  const [isVideoPlaying, setIsVideoPlaying] = useState(false);
  const [isVideoMuted, setIsVideoMuted] = useState(false);
  const [videoCurrentTime, setVideoCurrentTime] = useState(0);
  const [videoDuration, setVideoDuration] = useState(0);

  // Status & Export State
  const [isExtracting, setIsExtracting] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState<VideoExportProgress | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [extractionWarnings, setExtractionWarnings] = useState<string[]>([]);
  const [avatarWarning, setAvatarWarning] = useState<string | null>(null);
  const [exportSuccessMessage, setExportSuccessMessage] = useState<string | null>(null);
  const [overflowedBottom, setOverflowedBottom] = useState(false);
  const [sourceLabel, setSourceLabel] = useState('Starter template • Ready to edit or extract');
  const [fontsReadyTick, setFontsReadyTick] = useState(0);
  const [mediaDrawableTick, setMediaDrawableTick] = useState(0);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const mediaImageRef = useRef<HTMLImageElement | null>(null);
  const mediaVideoRef = useRef<HTMLVideoElement | null>(null);
  const exportAbortRef = useRef<AbortController | null>(null);
  const avatarCacheRef = useRef<{ url: string | null; image: HTMLImageElement | null }>({
    url: null,
    image: null,
  });

  // Re-render once web fonts finish loading without blocking the initial paint
  useEffect(() => {
    let active = true;
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (active) setFontsReadyTick((n) => n + 1);
      });
    }
    return () => {
      active = false;
    };
  }, []);

  // Revoke previous uploaded media object URL on change/unmount
  useEffect(() => {
    return () => {
      if (uploadedMedia?.objectUrl) {
        URL.revokeObjectURL(uploadedMedia.objectUrl);
      }
    };
  }, [uploadedMedia]);

  // Prepare hidden HTMLImageElement / HTMLVideoElement drawable when media changes
  useEffect(() => {
    mediaImageRef.current = null;
    setIsVideoPlaying(false);
    setVideoCurrentTime(0);
    setVideoDuration(uploadedMedia?.durationSeconds ?? 0);

    if (!uploadedMedia) {
      setMediaDrawableTick((n) => n + 1);
      return;
    }

    if (uploadedMedia.kind === 'image') {
      const img = new Image();
      img.onload = () => {
        mediaImageRef.current = img;
        setMediaDrawableTick((n) => n + 1);
      };
      img.src = uploadedMedia.objectUrl;
      return;
    }

    const videoEl = mediaVideoRef.current;
    if (!videoEl) return;

    const handleLoadedData = () => {
      if (Number.isFinite(videoEl.duration) && videoEl.duration > 0) {
        setVideoDuration(videoEl.duration);
      }
      // Seek slightly past 0 if needed so first frame paints reliably on mobile browsers
      if (videoEl.readyState >= 2) {
        setMediaDrawableTick((n) => n + 1);
      }
    };

    const handleSeeked = () => {
      setVideoCurrentTime(videoEl.currentTime);
      setMediaDrawableTick((n) => n + 1);
    };

    const handleTimeUpdate = () => {
      setVideoCurrentTime(videoEl.currentTime);
    };

    const handleEnded = () => {
      setIsVideoPlaying(false);
      setMediaDrawableTick((n) => n + 1);
    };

    videoEl.addEventListener('loadeddata', handleLoadedData);
    videoEl.addEventListener('seeked', handleSeeked);
    videoEl.addEventListener('timeupdate', handleTimeUpdate);
    videoEl.addEventListener('ended', handleEnded);

    videoEl.src = uploadedMedia.objectUrl;
    videoEl.load();

    return () => {
      videoEl.removeEventListener('loadeddata', handleLoadedData);
      videoEl.removeEventListener('seeked', handleSeeked);
      videoEl.removeEventListener('timeupdate', handleTimeUpdate);
      videoEl.removeEventListener('ended', handleEnded);
      videoEl.pause();
      videoEl.removeAttribute('src');
      videoEl.load();
    };
  }, [uploadedMedia]);

  const drawCurrentPreviewFrame = useCallback(
    async (cancelledFlag?: { cancelled: boolean }) => {
      const canvas = previewCanvasRef.current;
      if (!canvas) return;

      let avatarImage: HTMLImageElement | null = null;
      if (tweet.avatarUrl) {
        if (avatarCacheRef.current.url === tweet.avatarUrl) {
          avatarImage = avatarCacheRef.current.image;
        } else {
          const loaded = await loadSafeAvatarImage(tweet.avatarUrl);
          if (cancelledFlag?.cancelled) return;
          avatarImage = loaded.image;
          avatarCacheRef.current = { url: tweet.avatarUrl, image: loaded.image };
          setAvatarWarning(loaded.warning);
        }
      } else {
        avatarCacheRef.current = { url: null, image: null };
        setAvatarWarning(null);
      }

      if (cancelledFlag?.cancelled) return;

      let drawable: MediaDrawable | null = null;
      if (uploadedMedia?.kind === 'image') {
        drawable = mediaImageRef.current;
      } else if (
        uploadedMedia?.kind === 'video' &&
        mediaVideoRef.current &&
        mediaVideoRef.current.readyState >= 2
      ) {
        drawable = mediaVideoRef.current;
      }

      const mediaInput = uploadedMedia
        ? {
            drawable,
            naturalWidth: uploadedMedia.naturalWidth,
            naturalHeight: uploadedMedia.naturalHeight,
            layout: mediaLayout,
          }
        : null;

      const result = await renderTweetToCanvas(canvas, tweet, layout, avatarImage, mediaInput);
      if (cancelledFlag?.cancelled) return;
      setOverflowedBottom(result.metrics.overflowedBottom);
    },
    [tweet, layout, uploadedMedia, mediaLayout]
  );

  // Live Canvas preview rendering whenever tweet, layout, media, or frame changes
  useEffect(() => {
    const token = { cancelled: false };
    void drawCurrentPreviewFrame(token);
    return () => {
      token.cancelled = true;
    };
  }, [drawCurrentPreviewFrame, fontsReadyTick, mediaDrawableTick]);

  // Smooth requestAnimationFrame loop while video preview is playing
  useEffect(() => {
    if (!isVideoPlaying || uploadedMedia?.kind !== 'video') {
      return;
    }

    let rafId = 0;
    const token = { cancelled: false };

    const tick = () => {
      if (token.cancelled) return;
      void drawCurrentPreviewFrame(token);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      token.cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [isVideoPlaying, uploadedMedia, drawCurrentPreviewFrame]);

  const runExtraction = useCallback(async (targetUrl: string) => {
    setErrorMessage(null);
    setSuccessMessage(null);
    setExportSuccessMessage(null);
    setExtractionWarnings([]);
    setAvatarWarning(null);
    setIsExtracting(true);

    const outcome = await extractTweetFromUrl(targetUrl);
    setIsExtracting(false);

    if (!outcome.ok) {
      setErrorMessage(outcome.message);
      return;
    }

    const providerLabels: Record<typeof outcome.provider, string> = {
      fxtwitter: 'FxEmbed',
      vxtwitter: 'VxTwitter',
      'react-tweet': 'X Syndication',
      syndication: 'X Syndication',
      oembed: 'X oEmbed',
    };

    setTweet(outcome.tweet);
    setLastExtractedTweet(outcome.tweet);
    setExtractionWarnings(outcome.warnings);
    setSuccessMessage(
      `Extracted @${outcome.tweet.username}'s post via ${providerLabels[outcome.provider]}. Edit any field below or download your composition.`
    );
    setSourceLabel(`Extracted from @${outcome.tweet.username} • Live editable`);
  }, []);

  const handleExtract = useCallback(() => {
    void runExtraction(urlInput);
  }, [runExtraction, urlInput]);

  const handleUseExample = useCallback(
    (exampleUrl: string) => {
      setUrlInput(exampleUrl);
      void runExtraction(exampleUrl);
    },
    [runExtraction]
  );

  const handleTweetChange = useCallback((patch: Partial<TweetData>) => {
    setExportSuccessMessage(null);
    setTweet((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleLayoutChange = useCallback((patch: Partial<CanvasLayoutConfig>) => {
    setExportSuccessMessage(null);
    setLayout((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleMediaUploadFile = useCallback(
    async (file: File, expectedKind?: 'image' | 'video') => {
      setErrorMessage(null);
      setExportSuccessMessage(null);
      setMediaWarning(null);

      const result = await loadUploadedMediaFile(file, expectedKind);
      if (!result.ok) {
        setErrorMessage(result.message);
        return;
      }

      setUploadedMedia(result.media);
      setMediaWarning(result.warning);

      // Default to MP4 output when a video is uploaded unless user prefers PNG later
      if (result.media.kind === 'video') {
        setOutputFormat('mp4');
      } else if (outputFormat === 'mp4') {
        setOutputFormat('png');
      }
    },
    [outputFormat]
  );

  const handleMediaLayoutChange = useCallback((patch: Partial<MediaLayoutConfig>) => {
    setExportSuccessMessage(null);
    setMediaLayout((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleRemoveMedia = useCallback(() => {
    setExportSuccessMessage(null);
    setMediaWarning(null);
    setUploadedMedia(null);
    setMediaLayout(DEFAULT_MEDIA_LAYOUT);
    if (outputFormat === 'mp4') {
      setOutputFormat('png');
    }
  }, [outputFormat]);

  const handleResolutionChange = useCallback((preset: OutputResolutionPreset) => {
    setResolutionPreset(preset);
    const dims = getDimensionsForPreset(preset);
    setLayout((prev) => ({ ...prev, width: dims.width, height: dims.height }));
  }, []);

  const handleTogglePlay = useCallback(() => {
    const videoEl = mediaVideoRef.current;
    if (!videoEl || uploadedMedia?.kind !== 'video') return;

    if (videoEl.paused) {
      if (videoEl.ended) {
        videoEl.currentTime = 0;
      }
      videoEl.muted = isVideoMuted;
      void videoEl
        .play()
        .then(() => setIsVideoPlaying(true))
        .catch(() => setIsVideoPlaying(false));
    } else {
      videoEl.pause();
      setIsVideoPlaying(false);
      setMediaDrawableTick((n) => n + 1);
    }
  }, [isVideoMuted, uploadedMedia]);

  const handleToggleMute = useCallback(() => {
    const nextMuted = !isVideoMuted;
    setIsVideoMuted(nextMuted);
    if (mediaVideoRef.current) {
      mediaVideoRef.current.muted = nextMuted;
    }
  }, [isVideoMuted]);

  const handleSeekVideo = useCallback((timeSeconds: number) => {
    const videoEl = mediaVideoRef.current;
    if (!videoEl) return;
    videoEl.pause();
    setIsVideoPlaying(false);
    videoEl.currentTime = timeSeconds;
    setVideoCurrentTime(timeSeconds);
  }, []);

  const handleReset = useCallback(() => {
    setErrorMessage(null);
    setSuccessMessage(null);
    setExportSuccessMessage(null);
    setExtractionWarnings([]);
    setAvatarWarning(null);
    setMediaWarning(null);
    setUploadedMedia(null);
    setMediaLayout(DEFAULT_MEDIA_LAYOUT);
    setOutputFormat('png');
    setResolutionPreset('1080x1920');
    setLayout(DEFAULT_LAYOUT_CONFIG);

    if (lastExtractedTweet) {
      setTweet(lastExtractedTweet);
      setSourceLabel(`Reset to extracted post (@${lastExtractedTweet.username})`);
    } else {
      setTweet(STARTER_TWEET);
      setUrlInput('');
      setSourceLabel('Starter template • Ready to edit or extract');
    }
  }, [lastExtractedTweet]);

  const handleCancelExport = useCallback(() => {
    exportAbortRef.current?.abort();
    cancelVideoExport();
    setIsExporting(false);
    setExportProgress(null);
    setErrorMessage('MP4 video export was cancelled.');
  }, []);

  const handleDownload = useCallback(async () => {
    setExportSuccessMessage(null);
    setErrorMessage(null);

    if (outputFormat === 'png') {
      setIsExporting(true);
      try {
        let mediaDrawable: MediaDrawable | null = null;
        if (uploadedMedia?.kind === 'image') {
          mediaDrawable = mediaImageRef.current;
        } else if (
          uploadedMedia?.kind === 'video' &&
          mediaVideoRef.current &&
          mediaVideoRef.current.readyState >= 2
        ) {
          mediaVideoRef.current.pause();
          setIsVideoPlaying(false);
          mediaDrawable = mediaVideoRef.current;
        }

        const mediaInput = uploadedMedia
          ? {
              drawable: mediaDrawable,
              naturalWidth: uploadedMedia.naturalWidth,
              naturalHeight: uploadedMedia.naturalHeight,
              layout: mediaLayout,
            }
          : null;

        const { blob, avatarWarning: exportAvatarWarning } = await exportTweetAsPngBlob(
          tweet,
          layout,
          mediaInput
        );
        if (exportAvatarWarning) {
          setAvatarWarning(exportAvatarWarning);
        }
        triggerFileDownload(blob, 'Navvora-Tweet-Studio.png');
        setExportSuccessMessage(
          `Downloaded Navvora-Tweet-Studio.png (${layout.width} × ${layout.height} px).`
        );
      } catch {
        setErrorMessage(
          'Could not export the PNG image. Try removing or re-uploading the profile image and exporting again.'
        );
      } finally {
        setIsExporting(false);
      }
      return;
    }

    // MP4 Export
    if (uploadedMedia?.kind !== 'video') {
      setErrorMessage('Please upload a video first before exporting an MP4.');
      return;
    }

    const abortController = new AbortController();
    exportAbortRef.current = abortController;
    setIsExporting(true);
    setExportProgress({
      stage: 'loading-engine',
      percent: 2,
      message: 'Initializing browser MP4 exporter…',
    });

    try {
      if (mediaVideoRef.current && !mediaVideoRef.current.paused) {
        mediaVideoRef.current.pause();
        setIsVideoPlaying(false);
      }

      const { blob, audioMode, avatarWarning: exportAvatarWarning } = await exportTweetVideoAsMp4({
        tweet,
        layout,
        media: uploadedMedia,
        mediaLayout,
        onProgress: setExportProgress,
        abortSignal: abortController.signal,
      });

      if (exportAvatarWarning) {
        setAvatarWarning(exportAvatarWarning);
      }

      triggerFileDownload(blob, 'Navvora-Tweet-Studio.mp4');
      setExportSuccessMessage(
        `Downloaded Navvora-Tweet-Studio.mp4 (${layout.width} × ${layout.height} px${
          audioMode === 'copied' ? ', original audio preserved' : ', AAC audio converted'
        }).`
      );
    } catch (err) {
      if (!abortController.signal.aborted) {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'MP4 export failed. Try switching to 720 × 1280 or exporting a PNG frame.'
        );
      }
    } finally {
      exportAbortRef.current = null;
      setIsExporting(false);
      setExportProgress(null);
    }
  }, [layout, mediaLayout, outputFormat, tweet, uploadedMedia]);

  const allWarnings = avatarWarning ? [...extractionWarnings, avatarWarning] : extractionWarnings;

  return (
    <div className="studio-shell">
      <Header outputFormat={outputFormat} resolutionPreset={resolutionPreset} />

      {/* Hidden video element driving canvas frame capture & audio playback */}
      <video
        ref={mediaVideoRef}
        playsInline
        preload="auto"
        className="sr-only"
        aria-hidden="true"
      />

      <main className="studio-main">
        <UrlInputBar
          url={urlInput}
          onUrlChange={setUrlInput}
          onExtract={handleExtract}
          isLoading={isExtracting}
          errorMessage={errorMessage}
          warnings={allWarnings}
          successMessage={successMessage}
          onUseExample={handleUseExample}
        />

        <div className="workspace-grid">
          <div className="preview-column">
            <CanvasPreviewPanel
              canvasRef={previewCanvasRef}
              layout={layout}
              sourceLabel={sourceLabel}
              uploadedMedia={uploadedMedia}
              outputFormat={outputFormat}
              resolutionPreset={resolutionPreset}
              isExporting={isExporting}
              exportProgress={exportProgress}
              exportSuccessMessage={exportSuccessMessage}
              isVideoPlaying={isVideoPlaying}
              isVideoMuted={isVideoMuted}
              videoCurrentTime={videoCurrentTime}
              videoDuration={videoDuration}
              onOutputFormatChange={setOutputFormat}
              onResolutionChange={handleResolutionChange}
              onTogglePlay={handleTogglePlay}
              onToggleMute={handleToggleMute}
              onSeekVideo={handleSeekVideo}
              onReset={handleReset}
              onDownload={() => void handleDownload()}
              onCancelExport={handleCancelExport}
            />
          </div>

          <div className="editor-column">
            <TweetEditorPanel
              tweet={tweet}
              layout={layout}
              uploadedMedia={uploadedMedia}
              mediaLayout={mediaLayout}
              mediaWarning={mediaWarning}
              overflowedBottom={overflowedBottom}
              onTweetChange={handleTweetChange}
              onLayoutChange={handleLayoutChange}
              onMediaUploadFile={(file, kind) => void handleMediaUploadFile(file, kind)}
              onMediaLayoutChange={handleMediaLayoutChange}
              onRemoveMedia={handleRemoveMedia}
              onAvatarUploadError={(msg) => setErrorMessage(msg)}
            />
          </div>
        </div>
      </main>

      <footer className="studio-footer">
        Navvora Tweet Studio v2.0 • Browser-side 9:16 PNG &amp; MP4 Reel generator • Zero server
        uploads
      </footer>
    </div>
  );
}

export default App;
