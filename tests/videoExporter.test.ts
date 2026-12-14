import { describe, expect, it } from 'vitest';
import { buildFfmpegFilterGraph } from '../src/services/videoExporter';

describe('buildFfmpegFilterGraph', () => {
  const mediaRect = { x: 72, y: 480, width: 936, height: 526, cornerRadius: 20 };

  it('builds contain filtergraph preserving aspect ratio with centered white padding', () => {
    const graph = buildFfmpegFilterGraph({
      outputWidth: 1080,
      outputHeight: 1920,
      mediaRect,
      fitMode: 'contain',
    });

    expect(graph).toContain('scale=936:526:force_original_aspect_ratio=decrease');
    expect(graph).toContain('pad=1080:1920:72+(936-iw)/2:480+(526-ih)/2:color=white[bg]');
    expect(graph).toContain('[bg][1:v]overlay=0:0:eof_action=repeat,format=yuv420p[outv]');
    expect(graph).not.toContain('crop=');
  });

  it('builds cover filtergraph scaling to fill and center-cropping to exact media frame', () => {
    const graph = buildFfmpegFilterGraph({
      outputWidth: 1080,
      outputHeight: 1920,
      mediaRect,
      fitMode: 'cover',
    });

    expect(graph).toContain('scale=936:526:force_original_aspect_ratio=increase');
    expect(graph).toContain('crop=936:526');
    expect(graph).toContain('pad=1080:1920:72:480:color=white[bg]');
    expect(graph).toContain('[bg][1:v]overlay=0:0:eof_action=repeat,format=yuv420p[outv]');
  });
});
