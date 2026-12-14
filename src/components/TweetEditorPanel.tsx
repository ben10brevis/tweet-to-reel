import React, { useRef } from 'react';
import { Film, Image as ImageIcon, Trash2, Upload } from 'lucide-react';
import type {
  CanvasLayoutConfig,
  MediaAspectPreset,
  MediaFitMode,
  MediaLayoutConfig,
  TweetData,
  UploadedMedia,
  VerificationBadgeType,
} from '../types/tweet';
import { formatBytes, formatTimeSeconds } from '../utils/mediaLoader';
import { normalizeUsername } from '../utils/tweetUrl';

interface TweetEditorPanelProps {
  tweet: TweetData;
  layout: CanvasLayoutConfig;
  uploadedMedia: UploadedMedia | null;
  mediaLayout: MediaLayoutConfig;
  mediaWarning: string | null;
  overflowedBottom: boolean;
  onTweetChange: (patch: Partial<TweetData>) => void;
  onLayoutChange: (patch: Partial<CanvasLayoutConfig>) => void;
  onMediaUploadFile: (file: File, expectedKind?: 'image' | 'video') => void;
  onMediaLayoutChange: (patch: Partial<MediaLayoutConfig>) => void;
  onRemoveMedia: () => void;
  onAvatarUploadError: (message: string) => void;
}

const BADGE_OPTIONS: { id: VerificationBadgeType; label: string; color: string }[] = [
  { id: 'blue', label: 'Blue', color: '#1D9BF0' },
  { id: 'gold', label: 'Gold', color: '#EAB308' },
  { id: 'grey', label: 'Grey', color: '#829AAB' },
];

const FIT_OPTIONS: { id: MediaFitMode; label: string; hint: string }[] = [
  { id: 'contain', label: 'Contain', hint: 'No cropping' },
  { id: 'cover', label: 'Cover', hint: 'Fill frame' },
];

const ASPECT_OPTIONS: { id: MediaAspectPreset; label: string }[] = [
  { id: 'original', label: 'Original' },
  { id: '16:9', label: '16:9' },
  { id: '4:3', label: '4:3' },
  { id: '1:1', label: '1:1' },
  { id: '4:5', label: '4:5' },
];

function getFallbackInitials(displayName: string, username: string): string {
  const source = (displayName || username || 'X').trim();
  const words = source.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${Array.from(words[0])[0] ?? ''}${Array.from(words[1])[0] ?? ''}`.toUpperCase();
  }
  return Array.from(source).slice(0, 2).join('').toUpperCase() || 'X';
}

export const TweetEditorPanel: React.FC<TweetEditorPanelProps> = ({
  tweet,
  layout,
  uploadedMedia,
  mediaLayout,
  mediaWarning,
  overflowedBottom,
  onTweetChange,
  onLayoutChange,
  onMediaUploadFile,
  onMediaLayoutChange,
  onRemoveMedia,
  onAvatarUploadError,
}) => {
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const imageMediaInputRef = useRef<HTMLInputElement | null>(null);
  const videoMediaInputRef = useRef<HTMLInputElement | null>(null);

  const handleAvatarSelected = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      onAvatarUploadError('Please select a valid image file (PNG, JPG, WebP, or GIF).');
      return;
    }

    if (file.size > 15 * 1024 * 1024) {
      onAvatarUploadError('Image is larger than 15 MB. Please choose a smaller profile picture.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onTweetChange({
          avatarUrl: reader.result,
          isCustomAvatar: true,
        });
      }
    };
    reader.onerror = () => {
      onAvatarUploadError('Could not read the selected image file.');
    };
    reader.readAsDataURL(file);
  };

  const handleMediaInput = (
    event: React.ChangeEvent<HTMLInputElement>,
    expectedKind: 'image' | 'video'
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    onMediaUploadFile(file, expectedKind);
  };

  return (
    <section className="panel-card" aria-label="Tweet and media editor controls">
      <div className="panel-header">
        <div className="panel-title-group">
          <h2 className="panel-title">Edit Tweet &amp; Media</h2>
          <p className="panel-caption">
            Every change updates the live 9:16 preview immediately
          </p>
        </div>
      </div>

      {/* Profile Identity */}
      <div className="editor-section">
        <span className="section-label">Profile Details</span>

        <div className="avatar-editor-row">
          <div className="avatar-thumb" aria-label="Current profile picture">
            {tweet.avatarUrl ? (
              <img src={tweet.avatarUrl} alt={tweet.displayName || 'Profile'} />
            ) : (
              <span>{getFallbackInitials(tweet.displayName, tweet.username)}</span>
            )}
          </div>

          <div className="avatar-buttons">
            <input
              ref={avatarInputRef}
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={handleAvatarSelected}
              aria-label="Upload profile picture"
            />
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => avatarInputRef.current?.click()}
            >
              <Upload size={15} />
              <span>Upload Photo</span>
            </button>

            {tweet.avatarUrl && (
              <button
                type="button"
                className="btn btn-ghost-danger btn-sm"
                onClick={() => onTweetChange({ avatarUrl: null, isCustomAvatar: false })}
              >
                <Trash2 size={15} />
                <span>Remove</span>
              </button>
            )}
          </div>
        </div>

        <div className="field-grid field-grid--two">
          <div className="field">
            <label className="field-label" htmlFor="display-name-input">
              Display Name
            </label>
            <input
              id="display-name-input"
              type="text"
              className="text-input"
              value={tweet.displayName}
              onChange={(e) => onTweetChange({ displayName: e.target.value })}
              placeholder="e.g. Navvora"
              maxLength={80}
            />
          </div>

          <div className="field">
            <label className="field-label" htmlFor="username-input">
              Username
            </label>
            <div className="handle-input-wrap">
              <span className="handle-prefix" aria-hidden="true">
                @
              </span>
              <input
                id="username-input"
                type="text"
                className="handle-input"
                value={tweet.username}
                onChange={(e) => onTweetChange({ username: normalizeUsername(e.target.value) })}
                placeholder="username"
                maxLength={40}
              />
            </div>
          </div>
        </div>

        <div className="toggle-row">
          <div className="toggle-meta">
            <span className="toggle-title">Verification Badge</span>
            <span className="toggle-desc">Show verified checkmark next to display name</span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={tweet.verified}
            aria-label="Toggle verification badge"
            className="switch-btn"
            onClick={() => onTweetChange({ verified: !tweet.verified })}
          >
            <span className="switch-thumb" />
          </button>
        </div>

        {tweet.verified && (
          <div className="field">
            <span className="field-label">Badge Color</span>
            <div className="badge-selector" role="group" aria-label="Verification badge style">
              {BADGE_OPTIONS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  className={`badge-option ${tweet.badgeType === option.id ? 'is-active' : ''}`}
                  onClick={() => onTweetChange({ badgeType: option.id })}
                >
                  <span
                    className="badge-dot"
                    style={{ backgroundColor: option.color }}
                    aria-hidden="true"
                  />
                  <span>{option.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Tweet Content */}
      <div className="editor-section">
        <div className="field">
          <div className="field-label-row">
            <label className="field-label" htmlFor="tweet-text-input">
              Tweet Text
            </label>
            <span className="field-value-chip">{tweet.text.length} chars</span>
          </div>
          <textarea
            id="tweet-text-input"
            className="textarea-input"
            value={tweet.text}
            onChange={(e) => onTweetChange({ text: e.target.value })}
            placeholder="Write or edit the tweet text here. Line breaks, emojis, #hashtags, @mentions, and links are preserved."
          />
          {overflowedBottom && (
            <div className="alert alert--warning" role="status">
              <div>
                Content is very close to the bottom edge. Reduce Text Size, Top Position, or Media
                Frame Size so white margin remains preserved.
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Media Upload & Frame Controls (V2) */}
      <div className="editor-section">
        <div className="field-label-row">
          <span className="section-label">Media Below Tweet (Optional)</span>
          {uploadedMedia && (
            <button
              type="button"
              className="btn btn-ghost-danger btn-sm"
              onClick={onRemoveMedia}
            >
              <Trash2 size={14} />
              <span>Remove Media</span>
            </button>
          )}
        </div>

        <input
          ref={imageMediaInputRef}
          type="file"
          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
          className="sr-only"
          onChange={(e) => handleMediaInput(e, 'image')}
          aria-label="Upload image below tweet"
        />
        <input
          ref={videoMediaInputRef}
          type="file"
          accept=".mp4,.webm,.mov,.m4v,video/mp4,video/webm,video/quicktime"
          className="sr-only"
          onChange={(e) => handleMediaInput(e, 'video')}
          aria-label="Upload video below tweet"
        />

        <div className="media-upload-grid">
          <button
            type="button"
            className={`media-upload-btn ${uploadedMedia?.kind === 'image' ? 'is-active' : ''}`}
            onClick={() => imageMediaInputRef.current?.click()}
          >
            <ImageIcon size={18} />
            <div>
              <div className="media-upload-title">
                {uploadedMedia?.kind === 'image' ? 'Replace Image' : 'Upload Image'}
              </div>
              <div className="media-upload-sub">JPG, PNG, WebP</div>
            </div>
          </button>

          <button
            type="button"
            className={`media-upload-btn ${uploadedMedia?.kind === 'video' ? 'is-active' : ''}`}
            onClick={() => videoMediaInputRef.current?.click()}
          >
            <Film size={18} />
            <div>
              <div className="media-upload-title">
                {uploadedMedia?.kind === 'video' ? 'Replace Video' : 'Upload Video'}
              </div>
              <div className="media-upload-sub">MP4, WebM, MOV</div>
            </div>
          </button>
        </div>

        {uploadedMedia && (
          <div className="media-meta-bar">
            <span className="media-meta-name" title={uploadedMedia.name}>
              {uploadedMedia.name}
            </span>
            <span className="media-meta-specs">
              {uploadedMedia.naturalWidth} × {uploadedMedia.naturalHeight}
              {uploadedMedia.kind === 'video' && uploadedMedia.durationSeconds > 0
                ? ` • ${formatTimeSeconds(uploadedMedia.durationSeconds)}`
                : ''}
              {` • ${formatBytes(uploadedMedia.sizeBytes)}`}
            </span>
          </div>
        )}

        {mediaWarning && (
          <div className="alert alert--warning" role="status">
            <div>{mediaWarning}</div>
          </div>
        )}

        {uploadedMedia && (
          <div className="media-controls-stack">
            <div className="field">
              <span className="field-label">Fit Mode</span>
              <div className="segmented-two" role="group" aria-label="Media fit mode">
                {FIT_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`segment-btn ${mediaLayout.fitMode === opt.id ? 'is-active' : ''}`}
                    onClick={() => onMediaLayoutChange({ fitMode: opt.id })}
                  >
                    <span>{opt.label}</span>
                    <span className="segment-hint">{opt.hint}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <span className="field-label">Frame Aspect Ratio</span>
              <div className="aspect-pills" role="group" aria-label="Media frame aspect ratio">
                {ASPECT_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`aspect-pill ${mediaLayout.aspectPreset === opt.id ? 'is-active' : ''}`}
                    onClick={() => onMediaLayoutChange({ aspectPreset: opt.id })}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="field-grid field-grid--two">
              <div className="field">
                <div className="field-label-row">
                  <label className="field-label" htmlFor="media-scale-range">
                    Media Frame Size
                  </label>
                  <span className="field-value-chip">{mediaLayout.scalePercent}%</span>
                </div>
                <input
                  id="media-scale-range"
                  type="range"
                  className="range-input"
                  min={50}
                  max={100}
                  step={2}
                  value={mediaLayout.scalePercent}
                  onChange={(e) => onMediaLayoutChange({ scalePercent: Number(e.target.value) })}
                />
              </div>

              <div className="field">
                <div className="field-label-row">
                  <label className="field-label" htmlFor="media-radius-range">
                    Corner Radius
                  </label>
                  <span className="field-value-chip">{mediaLayout.cornerRadius} px</span>
                </div>
                <input
                  id="media-radius-range"
                  type="range"
                  className="range-input"
                  min={0}
                  max={48}
                  step={2}
                  value={mediaLayout.cornerRadius}
                  onChange={(e) => onMediaLayoutChange({ cornerRadius: Number(e.target.value) })}
                />
              </div>
            </div>

            <div className="field-grid field-grid--two">
              <div className="field">
                <div className="field-label-row">
                  <label className="field-label" htmlFor="media-gap-range">
                    Space Below Tweet
                  </label>
                  <span className="field-value-chip">{mediaLayout.gapBelowText} px</span>
                </div>
                <input
                  id="media-gap-range"
                  type="range"
                  className="range-input"
                  min={8}
                  max={220}
                  step={4}
                  value={mediaLayout.gapBelowText}
                  onChange={(e) => onMediaLayoutChange({ gapBelowText: Number(e.target.value) })}
                />
              </div>

              <div className="field">
                <div className="field-label-row">
                  <label className="field-label" htmlFor="media-x-range">
                    Horizontal Offset
                  </label>
                  <span className="field-value-chip">{mediaLayout.offsetX} px</span>
                </div>
                <input
                  id="media-x-range"
                  type="range"
                  className="range-input"
                  min={-120}
                  max={120}
                  step={4}
                  value={mediaLayout.offsetX}
                  onChange={(e) => onMediaLayoutChange({ offsetX: Number(e.target.value) })}
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Layout & Typography Controls */}
      <div className="editor-section">
        <span className="section-label">Tweet Typography &amp; Positioning</span>

        <div className="field">
          <div className="field-label-row">
            <label className="field-label" htmlFor="text-size-range">
              Font Size
            </label>
            <span className="field-value-chip">{layout.textSize} px</span>
          </div>
          <input
            id="text-size-range"
            type="range"
            className="range-input"
            min={24}
            max={52}
            step={1}
            value={layout.textSize}
            onChange={(e) => onLayoutChange({ textSize: Number(e.target.value) })}
          />
        </div>

        <div className="field">
          <div className="field-label-row">
            <label className="field-label" htmlFor="avatar-size-range">
              Profile Image Size
            </label>
            <span className="field-value-chip">{layout.avatarSize} px</span>
          </div>
          <input
            id="avatar-size-range"
            type="range"
            className="range-input"
            min={70}
            max={140}
            step={2}
            value={layout.avatarSize}
            onChange={(e) => onLayoutChange({ avatarSize: Number(e.target.value) })}
          />
        </div>

        <div className="field">
          <div className="field-label-row">
            <label className="field-label" htmlFor="top-offset-range">
              Tweet Vertical Position (Top Margin)
            </label>
            <span className="field-value-chip">{layout.topOffset} px</span>
          </div>
          <input
            id="top-offset-range"
            type="range"
            className="range-input"
            min={60}
            max={560}
            step={4}
            value={layout.topOffset}
            onChange={(e) => onLayoutChange({ topOffset: Number(e.target.value) })}
          />
        </div>

        <div className="toggle-row">
          <div className="toggle-meta">
            <span className="toggle-title">X.com Header Branding</span>
            <span className="toggle-desc">Top-right stylized X.com mark</span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={layout.showXBranding}
            aria-label="Toggle X.com branding"
            className="switch-btn"
            onClick={() => onLayoutChange({ showXBranding: !layout.showXBranding })}
          >
            <span className="switch-thumb" />
          </button>
        </div>
      </div>
    </section>
  );
};
