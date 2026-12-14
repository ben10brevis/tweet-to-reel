import React from 'react';
import { Download, Loader2, RotateCcw } from 'lucide-react';
import type { CanvasLayoutConfig } from '../types/tweet';

interface CanvasPreviewPanelProps {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  layout: CanvasLayoutConfig;
  sourceLabel: string;
  isExporting: boolean;
  exportSuccessMessage: string | null;
  onReset: () => void;
  onDownload: () => void;
}

export const CanvasPreviewPanel: React.FC<CanvasPreviewPanelProps> = ({
  canvasRef,
  layout,
  sourceLabel,
  isExporting,
  exportSuccessMessage,
  onReset,
  onDownload,
}) => {
  return (
    <section className="panel-card" aria-label="Live 9:16 PNG preview">
      <div className="panel-header">
        <div className="panel-title-group">
          <h2 className="panel-title">Live 9:16 Preview</h2>
          <p className="panel-caption">{sourceLabel}</p>
        </div>
        <span className="badge-pill">
          {layout.width} × {layout.height} PNG
        </span>
      </div>

      <div className="preview-stage">
        <div className="canvas-frame">
          <canvas
            ref={canvasRef}
            width={layout.width}
            height={layout.height}
            className="preview-canvas"
            aria-label="Live preview of generated 9:16 tweet image"
          />
        </div>
      </div>

      {exportSuccessMessage && (
        <div className="alert alert--success" role="status">
          <div>{exportSuccessMessage}</div>
        </div>
      )}

      <div className="preview-actions">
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

        <button
          type="button"
          className="btn btn-export"
          onClick={onDownload}
          disabled={isExporting}
        >
          {isExporting ? (
            <>
              <Loader2 size={18} className="spin" />
              <span>Rendering PNG…</span>
            </>
          ) : (
            <>
              <Download size={18} />
              <span>Download PNG</span>
            </>
          )}
        </button>
      </div>
    </section>
  );
};
