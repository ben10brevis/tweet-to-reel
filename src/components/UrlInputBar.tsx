import React from 'react';
import { AlertCircle, CheckCircle2, Link2, Loader2, Sparkles, X } from 'lucide-react';

interface UrlInputBarProps {
  url: string;
  onUrlChange: (value: string) => void;
  onExtract: () => void;
  isLoading: boolean;
  errorMessage: string | null;
  warnings: string[];
  successMessage: string | null;
  onUseExample: (exampleUrl: string) => void;
}

const EXAMPLE_URL = 'https://x.com/jack/status/20';

export const UrlInputBar: React.FC<UrlInputBarProps> = ({
  url,
  onUrlChange,
  onExtract,
  isLoading,
  errorMessage,
  warnings,
  successMessage,
  onUseExample,
}) => {
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onExtract();
  };

  return (
    <section className="url-panel" aria-label="Tweet URL extractor">
      <form className="url-form" onSubmit={handleSubmit}>
        <div className="url-input-wrap">
          <span className="url-input-icon" aria-hidden="true">
            <Link2 size={18} />
          </span>
          <input
            type="url"
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
            className="url-input"
            value={url}
            onChange={(e) => onUrlChange(e.target.value)}
            placeholder="Paste an X or Twitter post URL (e.g. https://x.com/username/status/123456789)"
            aria-label="X or Twitter post URL"
            disabled={isLoading}
          />
          {url && !isLoading && (
            <button
              type="button"
              className="url-clear-btn"
              onClick={() => onUrlChange('')}
              aria-label="Clear URL"
              title="Clear URL"
            >
              <X size={16} />
            </button>
          )}
        </div>

        <button type="submit" className="btn btn-primary" disabled={isLoading}>
          {isLoading ? (
            <>
              <Loader2 size={18} className="spin" />
              <span>Extracting…</span>
            </>
          ) : (
            <>
              <Sparkles size={18} />
              <span>Generate Tweet</span>
            </>
          )}
        </button>
      </form>

      <div className="url-helper-row">
        <span>Supports public x.com and twitter.com post links. No login or API key needed.</span>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => onUseExample(EXAMPLE_URL)}
          disabled={isLoading}
        >
          Try sample post URL
        </button>
      </div>

      {errorMessage && (
        <div className="alert alert--error" role="alert">
          <AlertCircle size={18} className="alert-icon" />
          <div>{errorMessage}</div>
        </div>
      )}

      {!errorMessage && successMessage && (
        <div className="alert alert--success" role="status">
          <CheckCircle2 size={18} className="alert-icon" />
          <div>{successMessage}</div>
        </div>
      )}

      {warnings.map((warning, idx) => (
        <div key={`${idx}-${warning}`} className="alert alert--warning" role="status">
          <AlertCircle size={18} className="alert-icon" />
          <div>{warning}</div>
        </div>
      ))}
    </section>
  );
};
