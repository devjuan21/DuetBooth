import type {
  FrameCount,
  ParticipantRole,
  PhotoCount,
  PhotoStyleId,
} from '../types/photobooth';

export interface SessionEditingCapabilities {
  isHeartGuide: boolean;
  canEditFrameLayout: boolean;
  canCustomizeAppearance: boolean;
  canEditPhotoPlacement: boolean;
  canReassignOrRemovePhotos: boolean;
}

export function isHeartGuideStyle(photoStyle?: PhotoStyleId | null): boolean {
  return photoStyle === 'together-heart' || photoStyle === 'guided-heart-pose';
}

export function isHeartGuideAvailable(photosPerPerson: PhotoCount): boolean {
  return photosPerPerson === 2 || photosPerPerson === 3;
}

export function sanitizePhotoStyleForCount(
  photoStyle: PhotoStyleId | undefined | null,
  photosPerPerson: PhotoCount
): PhotoStyleId {
  const resolved: PhotoStyleId = photoStyle ?? 'free-style';
  if (isHeartGuideStyle(resolved) && !isHeartGuideAvailable(photosPerPerson)) {
    return 'free-style';
  }
  return resolved;
}

export function getSessionEditingCapabilities(
  photoStyle?: PhotoStyleId | null,
  photosPerPerson?: PhotoCount
): SessionEditingCapabilities {
  const isHeartGuide =
    isHeartGuideStyle(photoStyle) &&
    (photosPerPerson === undefined || isHeartGuideAvailable(photosPerPerson));
  return {
    isHeartGuide,
    canEditFrameLayout: !isHeartGuide,
    canCustomizeAppearance: true,
    canEditPhotoPlacement: true,
    canReassignOrRemovePhotos: !isHeartGuide,
  };
}

export interface HeartSlotDefinition {
  slotIndex: number;
  role: ParticipantRole;
  photoIndex: number;
  row: number;
  col: 0 | 1;
  label: string;
  shortLabel: string;
  instruction: string;
  /** SVG path in 0..100 x 0..100 viewfinder coordinates */
  guidePath: string;
}

export interface HeartLayoutVariant {
  photosPerPerson: PhotoCount;
  totalFrames: FrameCount;
  rows: number;
  cols: 2;
  label: string;
  slots: HeartSlotDefinition[];
}

function buildFourFrameHeart(): HeartLayoutVariant {
  return {
    photosPerPerson: 2,
    totalFrames: 4,
    rows: 2,
    cols: 2,
    label: '4 Frames · 2 Photos Each',
    slots: [
      {
        slotIndex: 0,
        role: 'creator',
        photoIndex: 0,
        row: 0,
        col: 0,
        label: 'Upper-Left Arch (1/2)',
        shortLabel: 'L1',
        instruction:
          'Curve your hands near the right edge to form the upper-left arch of the heart',
        guidePath: 'M 26 98 C 18 46, 54 18, 98 46',
      },
      {
        slotIndex: 1,
        role: 'guest',
        photoIndex: 0,
        row: 0,
        col: 1,
        label: 'Upper-Right Arch (1/2)',
        shortLabel: 'R1',
        instruction:
          'Curve your hands near the left edge to form the upper-right arch of the heart',
        guidePath: 'M 74 98 C 82 46, 46 18, 2 46',
      },
      {
        slotIndex: 2,
        role: 'creator',
        photoIndex: 1,
        row: 1,
        col: 0,
        label: 'Lower-Left Point (2/2)',
        shortLabel: 'L2',
        instruction:
          'Angle your hands diagonally toward the bottom-right corner to meet the heart tip',
        guidePath: 'M 26 2 C 36 46, 66 76, 98 94',
      },
      {
        slotIndex: 3,
        role: 'guest',
        photoIndex: 1,
        row: 1,
        col: 1,
        label: 'Lower-Right Point (2/2)',
        shortLabel: 'R2',
        instruction:
          'Angle your hands diagonally toward the bottom-left corner to meet the heart tip',
        guidePath: 'M 74 2 C 64 46, 34 76, 2 94',
      },
    ],
  };
}

function buildSixFrameHeart(): HeartLayoutVariant {
  return {
    photosPerPerson: 3,
    totalFrames: 6,
    rows: 3,
    cols: 2,
    label: '6 Frames · 3 Photos Each',
    slots: [
      {
        slotIndex: 0,
        role: 'creator',
        photoIndex: 0,
        row: 0,
        col: 0,
        label: 'Top-Left Lobe (1/3)',
        shortLabel: 'L1',
        instruction:
          'Lift your hands to form the upper-left lobe curving toward the center seam',
        guidePath: 'M 22 98 C 14 42, 54 16, 98 52',
      },
      {
        slotIndex: 1,
        role: 'guest',
        photoIndex: 0,
        row: 0,
        col: 1,
        label: 'Top-Right Lobe (1/3)',
        shortLabel: 'R1',
        instruction:
          'Lift your hands to form the upper-right lobe curving toward the center seam',
        guidePath: 'M 78 98 C 86 42, 46 16, 2 52',
      },
      {
        slotIndex: 2,
        role: 'creator',
        photoIndex: 1,
        row: 1,
        col: 0,
        label: 'Mid-Left Curve (2/3)',
        shortLabel: 'L2',
        instruction:
          'Frame the left side curve flowing smoothly downward toward the inner seam',
        guidePath: 'M 22 2 C 26 42, 42 74, 58 98',
      },
      {
        slotIndex: 3,
        role: 'guest',
        photoIndex: 1,
        row: 1,
        col: 1,
        label: 'Mid-Right Curve (2/3)',
        shortLabel: 'R2',
        instruction:
          'Frame the right side curve flowing smoothly downward toward the inner seam',
        guidePath: 'M 78 2 C 74 42, 58 74, 42 98',
      },
      {
        slotIndex: 4,
        role: 'creator',
        photoIndex: 2,
        row: 2,
        col: 0,
        label: 'Bottom-Left Tip (3/3)',
        shortLabel: 'L3',
        instruction:
          'Angle your hands toward the bottom-right corner to close the lower heart point',
        guidePath: 'M 58 2 C 72 34, 84 66, 98 92',
      },
      {
        slotIndex: 5,
        role: 'guest',
        photoIndex: 2,
        row: 2,
        col: 1,
        label: 'Bottom-Right Tip (3/3)',
        shortLabel: 'R3',
        instruction:
          'Angle your hands toward the bottom-left corner to close the lower heart point',
        guidePath: 'M 42 2 C 28 34, 16 66, 2 92',
      },
    ],
  };
}

function buildEightFrameHeart(): HeartLayoutVariant {
  return {
    photosPerPerson: 4,
    totalFrames: 8,
    rows: 4,
    cols: 2,
    label: '8 Frames · 4 Photos Each',
    slots: [
      {
        slotIndex: 0,
        role: 'creator',
        photoIndex: 0,
        row: 0,
        col: 0,
        label: 'Top-Left Crown (1/4)',
        shortLabel: 'L1',
        instruction:
          'Form the upper-left heart crown arching down into the center seam',
        guidePath: 'M 20 98 C 14 40, 54 14, 98 54',
      },
      {
        slotIndex: 1,
        role: 'guest',
        photoIndex: 0,
        row: 0,
        col: 1,
        label: 'Top-Right Crown (1/4)',
        shortLabel: 'R1',
        instruction:
          'Form the upper-right heart crown arching down into the center seam',
        guidePath: 'M 80 98 C 86 40, 46 14, 2 54',
      },
      {
        slotIndex: 2,
        role: 'creator',
        photoIndex: 1,
        row: 1,
        col: 0,
        label: 'Upper-Left Side (2/4)',
        shortLabel: 'L2',
        instruction:
          'Hold the outer-left curve sweeping gently inward as you move down',
        guidePath: 'M 20 2 C 20 38, 28 70, 42 98',
      },
      {
        slotIndex: 3,
        role: 'guest',
        photoIndex: 1,
        row: 1,
        col: 1,
        label: 'Upper-Right Side (2/4)',
        shortLabel: 'R2',
        instruction:
          'Hold the outer-right curve sweeping gently inward as you move down',
        guidePath: 'M 80 2 C 80 38, 72 70, 58 98',
      },
      {
        slotIndex: 4,
        role: 'creator',
        photoIndex: 2,
        row: 2,
        col: 0,
        label: 'Lower-Left Taper (3/4)',
        shortLabel: 'L3',
        instruction:
          'Taper your hands diagonally inward from left toward the lower center',
        guidePath: 'M 42 2 C 52 36, 62 68, 74 98',
      },
      {
        slotIndex: 5,
        role: 'guest',
        photoIndex: 2,
        row: 2,
        col: 1,
        label: 'Lower-Right Taper (3/4)',
        shortLabel: 'R3',
        instruction:
          'Taper your hands diagonally inward from right toward the lower center',
        guidePath: 'M 58 2 C 48 36, 38 68, 26 98',
      },
      {
        slotIndex: 6,
        role: 'creator',
        photoIndex: 3,
        row: 3,
        col: 0,
        label: 'Bottom-Left Tip (4/4)',
        shortLabel: 'L4',
        instruction:
          'Meet the bottom-right corner to complete the shared heart point',
        guidePath: 'M 74 2 C 82 34, 90 66, 98 92',
      },
      {
        slotIndex: 7,
        role: 'guest',
        photoIndex: 3,
        row: 3,
        col: 1,
        label: 'Bottom-Right Tip (4/4)',
        shortLabel: 'R4',
        instruction:
          'Meet the bottom-left corner to complete the shared heart point',
        guidePath: 'M 26 2 C 18 34, 10 66, 2 92',
      },
    ],
  };
}

const HEART_LAYOUTS: Record<PhotoCount, HeartLayoutVariant> = {
  2: buildFourFrameHeart(),
  3: buildSixFrameHeart(),
  4: buildEightFrameHeart(),
};

export function getHeartLayout(photosPerPerson: PhotoCount): HeartLayoutVariant {
  return HEART_LAYOUTS[photosPerPerson] ?? HEART_LAYOUTS[3];
}

export function getHeartSlotsForRole(
  photosPerPerson: PhotoCount,
  role: ParticipantRole
): HeartSlotDefinition[] {
  return getHeartLayout(photosPerPerson).slots.filter((slot) => slot.role === role);
}
