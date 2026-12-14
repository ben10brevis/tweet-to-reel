export interface StyledSpan {
  text: string;
  isHighlight: boolean;
}

export interface WrappedLine {
  spans: StyledSpan[];
  isEmptyLine: boolean;
}

const TOKEN_PATTERN =
  /(https?:\/\/[^\s]+|(?<![A-Za-z0-9_])[#@][A-Za-z0-9_\u00C0-\u024F\u0900-\u0D7F]+|\$[A-Za-z]{1,6}(?![A-Za-z0-9_]))/g;

const TRAILING_PUNCT_REGEX = /^(.+?)([.,!?;:)'"\]]+)$/;

/**
 * Splits a single line of text into styled spans (normal black vs X-blue hashtags/mentions/links).
 */
export function tokenizeLine(line: string): StyledSpan[] {
  if (!line) return [];

  const spans: StyledSpan[] = [];
  let lastIndex = 0;

  for (const match of line.matchAll(TOKEN_PATTERN)) {
    const index = match.index ?? 0;
    const rawToken = match[0];

    if (index > lastIndex) {
      spans.push({ text: line.slice(lastIndex, index), isHighlight: false });
    }

    if (rawToken.startsWith('http://') || rawToken.startsWith('https://')) {
      const punctMatch = rawToken.match(TRAILING_PUNCT_REGEX);
      if (punctMatch) {
        spans.push({ text: punctMatch[1], isHighlight: true });
        spans.push({ text: punctMatch[2], isHighlight: false });
      } else {
        spans.push({ text: rawToken, isHighlight: true });
      }
    } else {
      spans.push({ text: rawToken, isHighlight: true });
    }

    lastIndex = index + rawToken.length;
  }

  if (lastIndex < line.length) {
    spans.push({ text: line.slice(lastIndex), isHighlight: false });
  }

  return spans;
}

function splitGraphemes(input: string): string[] {
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
    return Array.from(segmenter.segment(input), (s) => s.segment);
  }
  return Array.from(input);
}

interface WordUnit {
  spans: StyledSpan[];
  isSpace: boolean;
}

/**
 * Splits tokenized spans into atomic whitespace vs non-whitespace units while preserving highlight styling
 * (so e.g. "#Prabhas's" stays one unbreakable word unit with "#Prabhas" blue and "'s" black).
 */
function buildWordUnits(spans: StyledSpan[]): WordUnit[] {
  const units: WordUnit[] = [];
  let currentSpans: StyledSpan[] = [];

  const flushWord = () => {
    if (currentSpans.length > 0) {
      units.push({ spans: currentSpans, isSpace: false });
      currentSpans = [];
    }
  };

  for (const span of spans) {
    const parts = span.text.split(/(\s+)/);
    for (const part of parts) {
      if (!part) continue;
      if (/^\s+$/.test(part)) {
        flushWord();
        units.push({
          spans: [{ text: part, isHighlight: false }],
          isSpace: true,
        });
      } else {
        currentSpans.push({ text: part, isHighlight: span.isHighlight });
      }
    }
  }

  flushWord();
  return units;
}

function mergeAdjacentSpans(spans: StyledSpan[]): StyledSpan[] {
  const merged: StyledSpan[] = [];
  for (const span of spans) {
    if (!span.text) continue;
    const prev = merged[merged.length - 1];
    if (prev && prev.isHighlight === span.isHighlight) {
      prev.text += span.text;
    } else {
      merged.push({ ...span });
    }
  }
  return merged;
}

/**
 * Wraps tweet text into visual lines fitting within `maxWidth` using a supplied text measurement function.
 * Preserves blank lines/paragraphs and safely breaks oversized words/URLs by grapheme.
 */
export function wrapTweetText(
  text: string,
  maxWidth: number,
  measureText: (str: string) => number
): WrappedLine[] {
  const rawParagraphs = text.replace(/\r\n/g, '\n').split('\n');
  const wrappedLines: WrappedLine[] = [];

  for (const paragraph of rawParagraphs) {
    if (paragraph.trim() === '') {
      wrappedLines.push({ spans: [], isEmptyLine: true });
      continue;
    }

    const spans = tokenizeLine(paragraph);
    const units = buildWordUnits(spans);

    let currentLineSpans: StyledSpan[] = [];
    let currentWidth = 0;

    const pushCurrentLine = () => {
      wrappedLines.push({
        spans: mergeAdjacentSpans(currentLineSpans),
        isEmptyLine: false,
      });
      currentLineSpans = [];
      currentWidth = 0;
    };

    for (const unit of units) {
      const unitText = unit.spans.map((s) => s.text).join('');
      const unitWidth = measureText(unitText);

      // Avoid leading whitespace on wrapped lines
      if (unit.isSpace && currentLineSpans.length === 0) {
        continue;
      }

      if (currentWidth + unitWidth <= maxWidth || currentLineSpans.length === 0) {
        // If a single word/URL is wider than maxWidth on an empty line, break by grapheme
        if (!unit.isSpace && unitWidth > maxWidth) {
          for (const span of unit.spans) {
            const graphemes = splitGraphemes(span.text);
            for (const grapheme of graphemes) {
              const gWidth = measureText(grapheme);
              if (currentWidth + gWidth > maxWidth && currentLineSpans.length > 0) {
                pushCurrentLine();
              }
              currentLineSpans.push({ text: grapheme, isHighlight: span.isHighlight });
              currentWidth += gWidth;
            }
          }
        } else {
          currentLineSpans.push(...unit.spans);
          currentWidth += unitWidth;
        }
      } else {
        if (unit.isSpace) {
          // Drop trailing space at wrap boundary
          pushCurrentLine();
        } else {
          pushCurrentLine();
          // Re-process oversized word on new line
          if (unitWidth > maxWidth) {
            for (const span of unit.spans) {
              const graphemes = splitGraphemes(span.text);
              for (const grapheme of graphemes) {
                const gWidth = measureText(grapheme);
                if (currentWidth + gWidth > maxWidth && currentLineSpans.length > 0) {
                  pushCurrentLine();
                }
                currentLineSpans.push({ text: grapheme, isHighlight: span.isHighlight });
                currentWidth += gWidth;
              }
            }
          } else {
            currentLineSpans.push(...unit.spans);
            currentWidth = unitWidth;
          }
        }
      }
    }

    if (currentLineSpans.length > 0) {
      pushCurrentLine();
    }
  }

  return wrappedLines;
}
