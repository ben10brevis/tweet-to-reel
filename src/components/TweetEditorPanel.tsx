import React, { useRef } from 'react';
import { Trash2, Upload } from 'lucide-react';
import type { CanvasLayoutConfig, TweetData, VerificationBadgeType } from '../types/tweet';
import { normalizeUsername } from '../utils/tweetUrl';

interface TweetEditorPanelProps {
  tweet: TweetData;
  layout: CanvasLayoutConfig;
  overflowedBottom: boolean;
  onTweetChange: (patch: Partial<TweetData>) => void;
  onLayoutChange: (patch: Partial<CanvasLayoutConfig>) => void;
  onAvatarUploadError: (message: string) => void;
}

const BADGE_OPTIONS: { id: VerificationBadgeType; label: string; color: string }[] = [
  { id: 'blue', label: 'Blue', color: '#1D9BF0' },
  { id: 'gold', label: 'Gold', color: '#EAB308' },
  { id: 'grey', label: 'Grey', color: '#829AAB' },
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
  overflowedBottom,
  onTweetChange,
  onLayoutChange,
  onAvatarUploadError,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileSelected = (event: React.ChangeEvent<HTMLInputElement>) => {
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

  return (
    <section className="panel-card" aria-label="Tweet editor controls">
      <div className="panel-header">
        <div className="panel-title-group">
          <h2 className="panel-title">Edit Tweet &amp; Layout</h2>
          <p className="panel-caption">Every change updates the 1080 × 1920 preview instantly</p>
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
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={handleFileSelected}
              aria-label="Upload profile picture"
            />
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => fileInputRef.current?.click()}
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
                Tweet text is reaching the bottom edge of the 1080 × 1920 canvas. Consider reducing
                Text Size or Top Position so there is room below for your CapCut video.
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Layout & Typography Controls */}
      <div className="editor-section">
        <span className="section-label">Canvas Positioning &amp; Sizing</span>

        <div className="field">
          <div className="field-label-row">
            <label className="field-label" htmlFor="text-size-range">
              Text Size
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
