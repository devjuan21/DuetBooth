import { describe, expect, it } from 'vitest';
import {
  getTemplateById,
  PHOTOBOOTH_TEMPLATES,
  TEMPLATE_CATEGORIES,
} from './photoboothTemplates';
import { getPhotoStyleById, PHOTO_STYLES } from './photoStyles';

describe('photoboothTemplates', () => {
  it('defines all 5 Polaroid design categories and unique template ids', () => {
    expect(TEMPLATE_CATEGORIES).toHaveLength(5);
    expect(PHOTOBOOTH_TEMPLATES.length).toBe(28);

    const ids = new Set(PHOTOBOOTH_TEMPLATES.map((t) => t.id));
    expect(ids.size).toBe(PHOTOBOOTH_TEMPLATES.length);

    for (const cat of TEMPLATE_CATEGORIES) {
      const inCat = PHOTOBOOTH_TEMPLATES.filter((t) => t.category === cat.id);
      expect(inCat.length).toBeGreaterThanOrEqual(4);
    }
  });

  it('preserves all original template ids for backward compatibility', () => {
    const legacyIds = [
      'classic-retro',
      'pastel-aesthetic',
      'minimalist-white',
      'vintage-film',
      'black-and-white',
      'cute-scrapbook',
      'modern-polaroid',
    ];
    for (const id of legacyIds) {
      expect(getTemplateById(id).id).toBe(id);
    }
  });

  it('falls back to classic-retro when given an unknown id', () => {
    const fallback = getTemplateById('nonexistent-id');
    expect(fallback.id).toBe('classic-retro');
  });

  it('defines Guided Heart Pose (4 Photos) and Free Style with fallback', () => {
    expect(PHOTO_STYLES).toHaveLength(2);
    const ids = PHOTO_STYLES.map((s) => s.id);
    expect(ids).toContain('guided-heart-pose');
    expect(ids).toContain('free-style');
    expect(getPhotoStyleById('guided-heart-pose').requiredPhotos).toBe(4);
    expect(getPhotoStyleById('unknown').id).toBe('free-style');
  });
});
