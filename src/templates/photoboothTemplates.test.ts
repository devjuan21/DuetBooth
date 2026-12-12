import { describe, expect, it } from 'vitest';
import {
  getRequiredFrameCount,
  getTemplateById,
  getTemplatesForFrameCount,
  isTemplateCompatible,
  PHOTOBOOTH_TEMPLATES,
  TEMPLATE_CATEGORIES,
} from './photoboothTemplates';
import {
  getHeartLayout,
  getHeartSlotsForRole,
  getSessionEditingCapabilities,
  isHeartGuideAvailable,
  sanitizePhotoStyleForCount,
} from './heartLayout';
import {
  getCompatibleLayouts,
  getPhotoLayoutById,
  LAYOUT_CATEGORIES,
  PHOTO_LAYOUTS,
  resolveNormalizedRect,
  type NormalizedRect,
} from './photoLayouts';
import {
  getAvailablePhotoStyles,
  getPhotoStyleById,
  PHOTO_STYLES,
} from './photoStyles';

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

  it('defines Together We Make a Heart and Free Style without Guided Heart Pose duplicate', () => {
    expect(PHOTO_STYLES).toHaveLength(2);
    const ids = PHOTO_STYLES.map((s) => s.id);
    expect(ids).toEqual(['together-heart', 'free-style']);
    expect(getPhotoStyleById('unknown').id).toBe('free-style');
  });

  it('generates dynamic 4, 6, and 8 frame collaborative heart layouts with unique creator/guest slots', () => {
    for (const photosPerPerson of [2, 3, 4] as const) {
      const layout = getHeartLayout(photosPerPerson);
      expect(layout.totalFrames).toBe(photosPerPerson * 2);
      expect(layout.rows).toBe(photosPerPerson);
      expect(layout.slots).toHaveLength(photosPerPerson * 2);

      const creatorSlots = getHeartSlotsForRole(photosPerPerson, 'creator');
      const guestSlots = getHeartSlotsForRole(photosPerPerson, 'guest');
      expect(creatorSlots).toHaveLength(photosPerPerson);
      expect(guestSlots).toHaveLength(photosPerPerson);
      expect(creatorSlots.map((s) => s.photoIndex)).toEqual(
        Array.from({ length: photosPerPerson }, (_, i) => i)
      );
      expect(guestSlots.map((s) => s.photoIndex)).toEqual(
        Array.from({ length: photosPerPerson }, (_, i) => i)
      );
    }
  });

  it('computes total frame count and filters compatible templates for 4, 6, and 8 frames', () => {
    expect(getRequiredFrameCount(2)).toBe(4);
    expect(getRequiredFrameCount(3)).toBe(6);
    expect(getRequiredFrameCount(4)).toBe(8);

    for (const frameCount of [4, 6, 8] as const) {
      const compatible = getTemplatesForFrameCount(frameCount);
      expect(compatible.length).toBe(PHOTOBOOTH_TEMPLATES.length);
      for (const tpl of compatible) {
        expect(isTemplateCompatible(tpl, frameCount)).toBe(true);
      }
    }
  });

  it('defines Vertical Strips (1:3), Landscape (3:2), and Portrait (2:3) layouts with valid non-overlapping normalized coordinates', () => {
    expect(LAYOUT_CATEGORIES.map((c) => c.id)).toEqual([
      '2x6-strip',
      '4x6-landscape',
      '4x6-portrait',
    ]);
    expect(PHOTO_LAYOUTS.length).toBe(25);

    const rectsOverlap = (a: NormalizedRect, b: NormalizedRect) =>
      a.x < b.x + b.width - 0.0001 &&
      a.x + a.width > b.x + 0.0001 &&
      a.y < b.y + b.height - 0.0001 &&
      a.y + a.height > b.y + 0.0001;

    for (const layout of PHOTO_LAYOUTS) {
      expect(getPhotoLayoutById(layout.id)?.id).toBe(layout.id);
      expect(layout.frames).toHaveLength(layout.frameCount);

      if (layout.category === '4x6-landscape') {
        expect(layout.orientation).toBe('landscape');
        expect(layout.canvasWidth).toBeGreaterThan(layout.canvasHeight);
        expect(layout.canvasWidth / layout.canvasHeight).toBeCloseTo(1.5, 4);
      } else if (layout.category === '4x6-portrait') {
        expect(layout.orientation).toBe('portrait');
        expect(layout.canvasHeight).toBeGreaterThan(layout.canvasWidth);
        expect(layout.canvasWidth / layout.canvasHeight).toBeCloseTo(2 / 3, 4);
      } else {
        expect(layout.orientation).toBe('portrait');
        expect(layout.stripRegions).toHaveLength(2);
        for (const strip of layout.stripRegions!) {
          const px = resolveNormalizedRect(strip, layout.canvasWidth, layout.canvasHeight);
          expect(px.w / px.h).toBeCloseTo(1 / 3, 2);
        }
      }

      const assignedKeys = new Set<string>();
      for (const frame of layout.frames) {
        expect(frame.x).toBeGreaterThanOrEqual(0);
        expect(frame.y).toBeGreaterThanOrEqual(0);
        expect(frame.width).toBeGreaterThan(0);
        expect(frame.height).toBeGreaterThan(0);
        expect(frame.x + frame.width).toBeLessThanOrEqual(1.001);
        expect(frame.y + frame.height).toBeLessThanOrEqual(1.001);

        const key = `${frame.role}:${frame.photoIndex}`;
        expect(assignedKeys.has(key)).toBe(false);
        assignedKeys.add(key);
      }

      const allBoxes: NormalizedRect[] = [
        ...layout.frames,
        ...(layout.headerRegions ?? []),
        ...(layout.footerRegions ?? []),
      ];
      for (let i = 0; i < allBoxes.length; i++) {
        for (let j = i + 1; j < allBoxes.length; j++) {
          expect(rectsOverlap(allBoxes[i], allBoxes[j])).toBe(false);
        }
      }
    }

    // Every session photo count (4, 6, 8) must have compatible Vertical, Landscape, AND Portrait layouts
    for (const total of [4, 6, 8]) {
      const compat = getCompatibleLayouts(total);
      expect(compat.some((l) => l.category === '2x6-strip')).toBe(true);
      expect(compat.some((l) => l.category === '4x6-landscape')).toBe(true);
      expect(compat.some((l) => l.category === '4x6-portrait')).toBe(true);
    }
  });

  it('locks frame layout and reassignment for Heart Guide styles while keeping appearance and photo pan/zoom unlocked', () => {
    for (const style of ['together-heart', 'guided-heart-pose'] as const) {
      const cap = getSessionEditingCapabilities(style);
      expect(cap.isHeartGuide).toBe(true);
      expect(cap.canEditFrameLayout).toBe(false);
      expect(cap.canReassignOrRemovePhotos).toBe(false);
      expect(cap.canCustomizeAppearance).toBe(true);
      expect(cap.canEditPhotoPlacement).toBe(true);
    }

    const freeCap = getSessionEditingCapabilities('free-style');
    expect(freeCap.isHeartGuide).toBe(false);
    expect(freeCap.canEditFrameLayout).toBe(true);
    expect(freeCap.canReassignOrRemovePhotos).toBe(true);
    expect(freeCap.canCustomizeAppearance).toBe(true);
    expect(freeCap.canEditPhotoPlacement).toBe(true);
  });

  it('disables Heart Guide for 4 photos per person while keeping it available for 2 and 3', () => {
    expect(isHeartGuideAvailable(2)).toBe(true);
    expect(isHeartGuideAvailable(3)).toBe(true);
    expect(isHeartGuideAvailable(4)).toBe(false);

    expect(getAvailablePhotoStyles(2).map((s) => s.id)).toContain('together-heart');
    expect(getAvailablePhotoStyles(3).map((s) => s.id)).toContain('together-heart');
    expect(getAvailablePhotoStyles(4).map((s) => s.id)).toEqual(['free-style']);

    expect(sanitizePhotoStyleForCount('together-heart', 2)).toBe('together-heart');
    expect(sanitizePhotoStyleForCount('together-heart', 3)).toBe('together-heart');
    expect(sanitizePhotoStyleForCount('together-heart', 4)).toBe('free-style');
    expect(sanitizePhotoStyleForCount('guided-heart-pose', 4)).toBe('free-style');

    // Even if stale data passed together-heart on a 4-photo session, capabilities treat it as unlocked standard mode
    const staleFourCap = getSessionEditingCapabilities('together-heart', 4);
    expect(staleFourCap.isHeartGuide).toBe(false);
    expect(staleFourCap.canEditFrameLayout).toBe(true);
  });

  it('defines per-template defaultTextPosition across all templates with both top and bottom placements', () => {
    const positions = new Set<string>();
    for (const tpl of PHOTOBOOTH_TEMPLATES) {
      expect(['top', 'bottom']).toContain(tpl.defaultTextPosition);
      positions.add(tpl.defaultTextPosition);
    }
    expect(positions.has('top')).toBe(true);
    expect(positions.has('bottom')).toBe(true);
    expect(getTemplateById('clean-editorial').defaultTextPosition).toBe('top');
    expect(getTemplateById('minimalist-white').defaultTextPosition).toBe('bottom');
  });
});
