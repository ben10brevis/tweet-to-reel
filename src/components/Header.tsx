import React from 'react';
import type { OutputFormat, OutputResolutionPreset } from '../types/tweet';

interface HeaderProps {
  outputFormat: OutputFormat;
  resolutionPreset: OutputResolutionPreset;
}

export const Header: React.FC<HeaderProps> = ({ outputFormat, resolutionPreset }) => {
  const dimsLabel = resolutionPreset === '720x1280' ? '720 × 1280' : '1080 × 1920';

  return (
    <header className="studio-header">
      <div className="studio-header-inner">
        <div className="brand-group">
          <div className="brand-mark" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
              <rect x="4" y="2.5" width="16" height="19" rx="3.5" fill="#FFFFFF" />
              <circle cx="8.5" cy="7.5" r="2" fill="#1D9BF0" />
              <rect x="11.5" y="6.2" width="6" height="1.5" rx="0.75" fill="#09090B" />
              <rect x="11.5" y="8.6" width="4" height="1.3" rx="0.65" fill="#71717A" />
              <rect x="6.5" y="12" width="11" height="1.4" rx="0.7" fill="#18181B" />
              <rect x="6.5" y="14.5" width="8" height="1.4" rx="0.7" fill="#18181B" />
            </svg>
          </div>
          <div className="brand-titles">
            <div className="brand-name-row">
              <span className="brand-name">NAVVORA</span>
              <span className="brand-subtitle">Tweet Studio</span>
            </div>
            <span className="brand-subtitle">Tweet + Image/Video to 9:16 Reel PNG &amp; MP4</span>
          </div>
        </div>

        <div className="header-badges">
          <span className="badge-pill">
            {dimsLabel} {outputFormat.toUpperCase()}
          </span>
          <span className="badge-pill badge-pill--accent">Version 2.0</span>
        </div>
      </div>
    </header>
  );
};
