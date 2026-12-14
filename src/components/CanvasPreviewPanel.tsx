import React from 'react';
import {
  Download,
  Film,
  Image as ImageIcon,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import type {
  CanvasLayoutConfig,
  OutputFormat,
  OutputResolutionPreset,
  UploadedMedia,
  VideoExportProgress,
} from '../types/tweet';
import { formatTimeSeconds } from '../utils/mediaLoader';

interface CanvasPreviewPanelProps {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  layout: CanvasLayoutConfig;
  sourceLabel: string;
  uploadedMedia: UploadedMedia | null;
  outputFormat: OutputFormat;
  resolutionPreset: OutputResolutionPreset;
  isExporting: boolean;
  exportProgress: VideoExportProgress | null;
  exportSuccessMessage: string | null;
  isVideoPlaying: boolean;
  isVideoMuted: boolean;
  videoCurrentTime: number;
  videoDuration: number;
  onOutputFormatChange: (format: OutputFormat) => void;
  onResolutionChange: (preset: OutputResolutionPreset) => void;
  onTogglePlay: () => void;
  onToggleMute: () => void;
  onSeekVideo: (timeSeconds: number) => void;
  onReset: () => void;
  onDownload: () => void;
  onCancelExport: () => void;
}

export const CanvasPreviewPanel: React.FC<CanvasPreviewPanelProps> = ({
  canvasRef,
  layout,
  sourceLabel,
  uploadedMedia,
  outputFormat,
  resolutionPreset,
  isExporting,
  exportProgress,
  exportSuccessMessage,
  isVideoPlaying,
  isVideoMuted,
  videoCurrentTime,
  videoDuration,
  onOutputFormatChange,
  onResolutionChange,
  onTogglePlay,
  onToggleMute,
  onSeekVideo,
  onReset,
  onDownload,
  onCancelExport,
}) => {
  const isMp4Blocked = outputFormat === 'mp4' && uploadedMedia?.kind !== 'video';

  return (
    <section className="panel-card" aria-label="Live 9:16 preview and export">
      <div className="panel-header">
        <div className="panel-title-group">
          <h2 className="panel-title">Live 9:16 Preview</h2>
          <p className="panel-caption">{sourceLabel}</p>
        </div>
        <span className="badge-pill">
          {layout.width} × {layout.height} {outputFormat.toUpperCase()}
        </span>
      </div>

      {/* Output Format Selector */}
      <div className="output-controls-grid">
        <div className="output-selector" role="group" aria-label="Output format selector">
          <button
            type="button"
            className={`output-tab ${outputFormat === 'png' ? 'is-active' : ''}`}
            onClick={() => onOutputFormatChange('png')}
            disabled={isExporting}
          >
            <ImageIcon size={16} />
            <span>PNG IMAGE</span>
          </button>
          <button
            type="button"
            className={`output-tab ${outputFormat === 'mp4' ? 'is-active' : ''}`}
            onClick={() => onOutputFormatChange('mp4')}
            disabled={isExporting}
          >
            <Film size={16} />
            <span>MP4 VIDEO</span>
          </button>
        </div>

        <div className="resolution-selector" role="group" aria-label="Output resolution">
          <button
            type="button"
            className={`aspect-pill ${resolutionPreset === '1080x1920' ? 'is-active' : ''}`}
            onClick={() => onResolutionChange('1080x1920')}
            disabled={isExporting}
          >
            1080 × 1920 (Full HD)
          </button>
          <button
            type="button"
            className={`aspect-pill ${resolutionPreset === '720x1280' ? 'is-active' : ''}`}
            onClick={() => onResolutionChange('720x1280')}
            disabled={isExporting}
          >
            720 × 1280 (Mobile Fast)
          </button>
        </div>
      </div>

      <div className="preview-stage">
        <div className="canvas-frame">
          <canvas
            ref={canvasRef}
            width={layout.width}
            height={layout.height}
            className="preview-canvas"
            aria-label="Live preview of generated 9:16 tweet composition"
          />
        </div>

        {uploadedMedia?.kind === 'video' && (
          <div className="video-scrubber-bar" aria-label="Video preview and frame controls">
            <button
              type="button"
              className="video-icon-btn"
              onClick={onTogglePlay}
              aria-label={isVideoPlaying ? 'Pause video preview' : 'Play video preview'}
              title={isVideoPlaying ? 'Pause' : 'Play'}
            >
              {isVideoPlaying ? <Pause size={16} /> : <Play size={16} />}
            </button>

            <input
              type="range"
              className="range-input video-seek-range"
              min={0}
              max={videoDuration > 0 ? videoDuration : 1}
              step={0.05}
              value={Math.min(videoCurrentTime, videoDuration || 1)}
              onChange={(e) => onSeekVideo(Number(e.target.value))}
              aria-label="Select video frame or playback position"
            />

            <span className="video-time-readout">
              {formatTimeSeconds(videoCurrentTime)} / {formatTimeSeconds(videoDuration)}
            </span>

            <button
              type="button"
              className="video-icon-btn"
              onClick={onToggleMute}
              aria-label={isVideoMuted ? 'Unmute video preview' : 'Mute video preview'}
              title={isVideoMuted ? 'Unmute' : 'Mute'}
            >
              {isVideoMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
            </button>
          </div>
        )}

        {uploadedMedia?.kind === 'video' && outputFormat === 'png' && (
          <p className="video-frame-tip">
            PNG mode uses the paused/scrubbed video frame shown above.
          </p>
        )}
      </div>

      {isMp4Blocked && (
        <div className="alert alert--warning" role="status">
          <div>
            Upload a video in the <strong>Media Below Tweet</strong> section to export an MP4
            video, or switch to <strong>PNG IMAGE</strong>.
          </div>
        </div>
      )}

      {isExporting && exportProgress && (
        <div className="export-progress-card" role="status" aria-live="polite">
          <div className="export-progress-header">
            <span className="export-progress-text">{exportProgress.message}</span>
            <span className="export-progress-pct">{exportProgress.percent}%</span>
          </div>
          <div className="export-progress-track">
            <div
              className="export-progress-fill"
              style={{ width: `${exportProgress.percent}%` }}
            />
          </div>
        </div>
      )}

      {exportSuccessMessage && (
        <div className="alert alert--success" role="status">
          <div>{exportSuccessMessage}</div>
        </div>
      )}

      <div className="preview-actions">
        {isExporting && outputFormat === 'mp4' ? (
          <button type="button" className="btn btn-ghost-danger" onClick={onCancelExport}>
            <XCircle size={17} />
            <span>Cancel</span>
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onReset}
            disabled={isExporting}
            title="Reset edits and layout"
          >
            <RotateCcw size={17} />
            <span>Reset</span>
          </button>
        )}

        <button
          type="button"
          className="btn btn-export"
          onClick={onDownload}
          disabled={isExporting || isMp4Blocked}
        >
          {isExporting ? (
            <>
              <Loader2 size={18} className="spin" />
              <span>
                {outputFormat === 'mp4' ? 'Exporting MP4…' : 'Rendering PNG…'}
              </span>
            </>
          ) : (
            <>
              <Download size={18} />
              <span>{outputFormat === 'mp4' ? 'Download MP4' : 'Download PNG'}</span>
            </>
          )}
        </button>
      </div>
    </section>
  );
};
