import type { PhotoCount, PhotoStyleId } from '../types/photobooth';
import { isHeartGuideAvailable, isHeartGuideStyle } from './heartLayout';

export interface PhotoStyleDefinition {
  id: PhotoStyleId;
  name: string;
  subtitle: string;
  badge: string;
}

export const PHOTO_STYLES: PhotoStyleDefinition[] = [
  {
    id: 'together-heart',
    name: 'Together We Make a Heart',
    subtitle:
      'Capture your half of the heart, invite your friend, and let them complete the other half.',
    badge: 'Collaborative',
  },
  {
    id: 'free-style',
    name: 'Free Style',
    subtitle:
      'Capture your photos naturally without guided heart poses. Choose your favorite Polaroid or photo layout together.',
    badge: 'Flexible',
  },
];

export function getAvailablePhotoStyles(
  photosPerPerson: PhotoCount
): PhotoStyleDefinition[] {
  return PHOTO_STYLES.filter(
    (style) => !isHeartGuideStyle(style.id) || isHeartGuideAvailable(photosPerPerson)
  );
}

export function getPhotoStyleById(id?: string | null): PhotoStyleDefinition {
  return (
    PHOTO_STYLES.find((s) => s.id === id) ?? PHOTO_STYLES[PHOTO_STYLES.length - 1]
  );
}
