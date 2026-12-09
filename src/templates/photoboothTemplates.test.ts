import { describe, expect, it } from 'vitest';
import { getTemplateById, PHOTOBOOTH_TEMPLATES } from './photoboothTemplates';

describe('photoboothTemplates', () => {
  it('defines all 7 required initial templates with unique ids', () => {
    expect(PHOTOBOOTH_TEMPLATES).toHaveLength(7);
    const ids = new Set(PHOTOBOOTH_TEMPLATES.map((t) => t.id));
    expect(ids.size).toBe(7);

    expect(ids.has('classic-retro')).toBe(true);
    expect(ids.has('pastel-aesthetic')).toBe(true);
    expect(ids.has('minimalist-white')).toBe(true);
    expect(ids.has('vintage-film')).toBe(true);
    expect(ids.has('black-and-white')).toBe(true);
    expect(ids.has('cute-scrapbook')).toBe(true);
    expect(ids.has('modern-polaroid')).toBe(true);
  });

  it('falls back to the first template when given an unknown id', () => {
    const fallback = getTemplateById('nonexistent-id');
    expect(fallback.id).toBe('classic-retro');
  });
});
