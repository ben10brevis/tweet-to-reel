import { useCallback, useEffect, useRef, useState } from 'react';
import { CanvasPreviewPanel } from './components/CanvasPreviewPanel';
import { Header } from './components/Header';
import { TweetEditorPanel } from './components/TweetEditorPanel';
import { UrlInputBar } from './components/UrlInputBar';
import { DEFAULT_LAYOUT_CONFIG } from './rendering/templates/classicWhiteReel';
import {
  exportTweetAsPngBlob,
  renderTweetToCanvas,
  triggerPngDownload,
} from './rendering/tweetCanvasRenderer';
import { loadSafeAvatarImage } from './services/avatarLoader';
import { extractTweetFromUrl } from './services/tweetExtractor';
import type { CanvasLayoutConfig, TweetData } from './types/tweet';

const STARTER_TWEET: TweetData = {
  displayName: 'Navvora Studio',
  username: 'navvorastudio',
  verified: true,
  badgeType: 'blue',
  text:
    'Paste any public X or Twitter post URL above and click Generate Tweet ✨\n\nCustomize the text, profile photo, or vertical spacing, then download a crisp 1080 × 1920 PNG ready for #CapCut & #Reels.',
  avatarUrl: null,
  originalUrl: '',
  isCustomAvatar: false,
};

export function App() {
  const [urlInput, setUrlInput] = useState('');
  const [tweet, setTweet] = useState<TweetData>(STARTER_TWEET);
  const [lastExtractedTweet, setLastExtractedTweet] = useState<TweetData | null>(null);
  const [layout, setLayout] = useState<CanvasLayoutConfig>(DEFAULT_LAYOUT_CONFIG);

  const [isExtracting, setIsExtracting] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [extractionWarnings, setExtractionWarnings] = useState<string[]>([]);
  const [avatarWarning, setAvatarWarning] = useState<string | null>(null);
  const [exportSuccessMessage, setExportSuccessMessage] = useState<string | null>(null);
  const [overflowedBottom, setOverflowedBottom] = useState(false);
  const [sourceLabel, setSourceLabel] = useState('Starter template • Ready to edit or extract');
  const [fontsReadyTick, setFontsReadyTick] = useState(0);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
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

  // Live Canvas preview rendering whenever tweet or layout changes
  useEffect(() => {
    let cancelled = false;

    const renderPreview = async () => {
      const canvas = previewCanvasRef.current;
      if (!canvas) return;

      let avatarImage: HTMLImageElement | null = null;
      if (tweet.avatarUrl) {
        if (avatarCacheRef.current.url === tweet.avatarUrl) {
          avatarImage = avatarCacheRef.current.image;
        } else {
          const loaded = await loadSafeAvatarImage(tweet.avatarUrl);
          if (cancelled) return;
          avatarImage = loaded.image;
          avatarCacheRef.current = { url: tweet.avatarUrl, image: loaded.image };
          setAvatarWarning(loaded.warning);
        }
      } else {
        avatarCacheRef.current = { url: null, image: null };
        setAvatarWarning(null);
      }

      if (cancelled) return;
      const result = await renderTweetToCanvas(canvas, tweet, layout, avatarImage);
      if (cancelled) return;
      setOverflowedBottom(result.metrics.overflowedBottom);
    };

    void renderPreview();

    return () => {
      cancelled = true;
    };
  }, [tweet, layout, fontsReadyTick]);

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
      `Extracted @${outcome.tweet.username}'s post via ${providerLabels[outcome.provider]}. Edit any field below or download your PNG.`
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

  const handleReset = useCallback(() => {
    setErrorMessage(null);
    setSuccessMessage(null);
    setExportSuccessMessage(null);
    setExtractionWarnings([]);
    setAvatarWarning(null);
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

  const handleDownloadPng = useCallback(async () => {
    setExportSuccessMessage(null);
    setErrorMessage(null);
    setIsExporting(true);

    try {
      const { blob, avatarWarning: exportAvatarWarning } = await exportTweetAsPngBlob(tweet, layout);
      if (exportAvatarWarning) {
        setAvatarWarning(exportAvatarWarning);
      }
      triggerPngDownload(blob, 'Navvora-Tweet-Studio.png');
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
  }, [layout, tweet]);

  const allWarnings = avatarWarning
    ? [...extractionWarnings, avatarWarning]
    : extractionWarnings;

  return (
    <div className="studio-shell">
      <Header />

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
              isExporting={isExporting}
              exportSuccessMessage={exportSuccessMessage}
              onReset={handleReset}
              onDownload={() => void handleDownloadPng()}
            />
          </div>

          <div className="editor-column">
            <TweetEditorPanel
              tweet={tweet}
              layout={layout}
              overflowedBottom={overflowedBottom}
              onTweetChange={handleTweetChange}
              onLayoutChange={handleLayoutChange}
              onAvatarUploadError={(msg) => setErrorMessage(msg)}
            />
          </div>
        </div>
      </main>

      <footer className="studio-footer">
        Navvora Tweet Studio v1.0 • Pure 1080 × 1920 PNG export with clean lower video space for CapCut &amp; Reels
      </footer>
    </div>
  );
}

export default App;
