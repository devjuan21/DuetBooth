import type { PhotoStyleId } from '../types/photobooth';

export interface PhotoStyleDefinition {
  id: PhotoStyleId;
  name: string;
  subtitle: string;
  badge: string;
  requiredPhotos?: 4;
}

export const PHOTO_STYLES: PhotoStyleDefinition[] = [
  {
    id: 'guided-heart-pose',
    name: 'Guided Heart Pose (4 Photos)',
    subtitle:
      'Step-by-step ghosted hand guides across 4 rectangular frames that connect in a 2×2 grid to form one continuous heart.',
    badge: '4 Photos · Guided',
    requiredPhotos: 4,
  },
  {
    id: 'free-style',
    name: 'Free Style (Normal Capture)',
    subtitle:
      'Standard full-frame camera capture with no pose overlay, using your chosen number of pictures.',
    badge: 'Default',
  },
];

export function getPhotoStyleById(id?: string | null): PhotoStyleDefinition {
  return PHOTO_STYLES.find((s) => s.id === id) ?? PHOTO_STYLES[1];
}
