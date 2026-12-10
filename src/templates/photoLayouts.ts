import type {
  LayoutCategory,
  LayoutId,
  ParticipantRole,
} from '../types/photobooth';

export type LayoutOrientation = 'portrait' | 'landscape';

/** Normalized 0..1 rectangle relative to the layout's canvasWidth x canvasHeight */
export interface NormalizedRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LayoutFrameSlot extends NormalizedRect {
  slotIndex: number;
  role: ParticipantRole;
  photoIndex: number;
}

export interface LayoutTextRegion extends NormalizedRect {
  align: 'left' | 'center' | 'right';
  variant: 'header' | 'footer' | 'panel' | 'compact-watermark';
}

export interface PhotoLayoutDefinition {
  id: LayoutId;
  code: string;
  name: string;
  subtitle: string;
  sizeLabel: string;
  aspectRatioLabel: '1:3' | '3:2' | '2:3';
  widthInches: number;
  heightInches: number;
  category: LayoutCategory;
  orientation: LayoutOrientation;
  canvasWidth: number;
  canvasHeight: number;
  frameCount: number;
  supportedPhotoCounts: number[];
  /** Optional normalized strip card regions for dual 2x6 strips (each strip is exact 1:3) */
  stripRegions?: NormalizedRect[];
  frames: LayoutFrameSlot[];
  headerRegions?: LayoutTextRegion[];
  footerRegions?: LayoutTextRegion[];
}

export const LAYOUT_CATEGORIES: {
  id: LayoutCategory;
  label: string;
  shortLabel: string;
  description: string;
}[] = [
  {
    id: '2x6-strip',
    label: 'Vertical Strips',
    shortLabel: 'Vertical Strips',
    description: '2×6 vertical photo strips (1:3 ratio per strip) printed side by side.',
  },
  {
    id: '4x6-landscape',
    label: 'Landscape Layouts',
    shortLabel: 'Landscape',
    description: '4×6 horizontal postcard layouts (3:2 ratio) with editorial photo grids.',
  },
  {
    id: '4x6-portrait',
    label: 'Portrait Layouts',
    shortLabel: 'Portrait',
    description: '4×6 vertical portrait layouts (2:3 ratio) with stacked & mixed frames.',
  },
];

// Each strip on a 1200x1800 canvas: w = 0.46*1200 = 552px, h = 0.92*1800 = 1656px -> 552/1656 = 1:3 exact!
const DUAL_STRIP_REGIONS: NormalizedRect[] = [
  { x: 0.025, y: 0.04, width: 0.46, height: 0.92 },
  { x: 0.515, y: 0.04, width: 0.46, height: 0.92 },
];

function makeDualStripFrames(
  photosPerStrip: 2 | 3 | 4,
  topY: number,
  frameH: number,
  gapY: number
): LayoutFrameSlot[] {
  const slots: LayoutFrameSlot[] = [];
  const leftX = 0.052;
  const rightX = 0.542;
  const w = 0.406;

  for (let i = 0; i < photosPerStrip; i++) {
    slots.push({
      slotIndex: i,
      role: 'creator',
      photoIndex: i,
      x: leftX,
      y: Number((topY + i * (frameH + gapY)).toFixed(4)),
      width: w,
      height: frameH,
    });
  }
  for (let i = 0; i < photosPerStrip; i++) {
    slots.push({
      slotIndex: photosPerStrip + i,
      role: 'guest',
      photoIndex: i,
      x: rightX,
      y: Number((topY + i * (frameH + gapY)).toFixed(4)),
      width: w,
      height: frameH,
    });
  }
  return slots;
}

export const PHOTO_LAYOUTS: PhotoLayoutDefinition[] = [
  // =========================================================================
  // A. 2x6 VERTICAL PHOTO STRIPS (1:3 aspect ratio per strip)
  // =========================================================================
  {
    id: 'strip-2-footer',
    code: 'S4',
    name: 'Classic 2-Pose Strip',
    subtitle: 'Two 2×6 vertical strips with 2 large frames per strip and individual footers.',
    sizeLabel: '2×6 Strip (1:3)',
    aspectRatioLabel: '1:3',
    widthInches: 2,
    heightInches: 6,
    category: '2x6-strip',
    orientation: 'portrait',
    canvasWidth: 1200,
    canvasHeight: 1800,
    frameCount: 4,
    supportedPhotoCounts: [4],
    stripRegions: DUAL_STRIP_REGIONS,
    frames: makeDualStripFrames(2, 0.068, 0.31, 0.022),
    footerRegions: [
      { x: 0.052, y: 0.725, width: 0.406, height: 0.215, align: 'center', variant: 'footer' },
      { x: 0.542, y: 0.725, width: 0.406, height: 0.215, align: 'center', variant: 'footer' },
    ],
  },
  {
    id: 'layout-a',
    code: 'A',
    name: 'Layout A · Dual 3-Strip',
    subtitle: 'Two separate 2×6 strips with 3 frames per strip and individual footers.',
    sizeLabel: '2×6 Strip (1:3)',
    aspectRatioLabel: '1:3',
    widthInches: 2,
    heightInches: 6,
    category: '2x6-strip',
    orientation: 'portrait',
    canvasWidth: 1200,
    canvasHeight: 1800,
    frameCount: 6,
    supportedPhotoCounts: [6],
    stripRegions: DUAL_STRIP_REGIONS,
    frames: makeDualStripFrames(3, 0.062, 0.212, 0.015),
    footerRegions: [
      { x: 0.052, y: 0.742, width: 0.406, height: 0.198, align: 'center', variant: 'footer' },
      { x: 0.542, y: 0.742, width: 0.406, height: 0.198, align: 'center', variant: 'footer' },
    ],
  },
  {
    id: 'layout-b',
    code: 'B',
    name: 'Layout B · Framed 3-Strip',
    subtitle: 'Dual 2×6 strips (3 frames each) with larger header and footer margins.',
    sizeLabel: '2×6 Strip (1:3)',
    aspectRatioLabel: '1:3',
    widthInches: 2,
    heightInches: 6,
    category: '2x6-strip',
    orientation: 'portrait',
    canvasWidth: 1200,
    canvasHeight: 1800,
    frameCount: 6,
    supportedPhotoCounts: [6],
    stripRegions: DUAL_STRIP_REGIONS,
    headerRegions: [
      { x: 0.052, y: 0.055, width: 0.406, height: 0.075, align: 'center', variant: 'header' },
      { x: 0.542, y: 0.055, width: 0.406, height: 0.075, align: 'center', variant: 'header' },
    ],
    frames: makeDualStripFrames(3, 0.142, 0.196, 0.014),
    footerRegions: [
      { x: 0.052, y: 0.772, width: 0.406, height: 0.168, align: 'center', variant: 'footer' },
      { x: 0.542, y: 0.772, width: 0.406, height: 0.168, align: 'center', variant: 'footer' },
    ],
  },
  {
    id: 'layout-c',
    code: 'C',
    name: 'Layout C · Dual 4-Strip',
    subtitle: 'Two 2×6 strips side by side with 4 frames per strip and bottom footers.',
    sizeLabel: '2×6 Strip (1:3)',
    aspectRatioLabel: '1:3',
    widthInches: 2,
    heightInches: 6,
    category: '2x6-strip',
    orientation: 'portrait',
    canvasWidth: 1200,
    canvasHeight: 1800,
    frameCount: 8,
    supportedPhotoCounts: [8],
    stripRegions: DUAL_STRIP_REGIONS,
    frames: makeDualStripFrames(4, 0.06, 0.172, 0.012),
    footerRegions: [
      { x: 0.052, y: 0.796, width: 0.406, height: 0.144, align: 'center', variant: 'footer' },
      { x: 0.542, y: 0.796, width: 0.406, height: 0.144, align: 'center', variant: 'footer' },
    ],
  },
  {
    id: 'layout-d',
    code: 'D',
    name: 'Layout D · Top-Header 4-Strip',
    subtitle: 'Dual 4-frame strips with editorial top headers and compact bottom edge.',
    sizeLabel: '2×6 Strip (1:3)',
    aspectRatioLabel: '1:3',
    widthInches: 2,
    heightInches: 6,
    category: '2x6-strip',
    orientation: 'portrait',
    canvasWidth: 1200,
    canvasHeight: 1800,
    frameCount: 8,
    supportedPhotoCounts: [8],
    stripRegions: DUAL_STRIP_REGIONS,
    headerRegions: [
      { x: 0.052, y: 0.055, width: 0.406, height: 0.125, align: 'center', variant: 'header' },
      { x: 0.542, y: 0.055, width: 0.406, height: 0.125, align: 'center', variant: 'header' },
    ],
    frames: makeDualStripFrames(4, 0.192, 0.165, 0.011),
    footerRegions: [
      { x: 0.052, y: 0.896, width: 0.406, height: 0.048, align: 'center', variant: 'compact-watermark' },
      { x: 0.542, y: 0.896, width: 0.406, height: 0.048, align: 'center', variant: 'compact-watermark' },
    ],
  },

  // =========================================================================
  // B. 4x6 LANDSCAPE LAYOUTS (6" x 4", exact 3:2 horizontal aspect ratio)
  // =========================================================================
  {
    id: 'layout-f',
    code: 'F',
    name: 'Landscape 2×2 Grid',
    subtitle: 'Four equal horizontal frames in a 2×2 grid with a full-width footer.',
    sizeLabel: '4×6 Landscape (3:2)',
    aspectRatioLabel: '3:2',
    widthInches: 6,
    heightInches: 4,
    category: '4x6-landscape',
    orientation: 'landscape',
    canvasWidth: 1800,
    canvasHeight: 1200,
    frameCount: 4,
    supportedPhotoCounts: [4],
    frames: [
      { slotIndex: 0, role: 'creator', photoIndex: 0, x: 0.03, y: 0.04, width: 0.46, height: 0.39 },
      { slotIndex: 1, role: 'guest', photoIndex: 0, x: 0.51, y: 0.04, width: 0.46, height: 0.39 },
      { slotIndex: 2, role: 'creator', photoIndex: 1, x: 0.03, y: 0.455, width: 0.46, height: 0.39 },
      { slotIndex: 3, role: 'guest', photoIndex: 1, x: 0.51, y: 0.455, width: 0.46, height: 0.39 },
    ],
    footerRegions: [
      { x: 0.03, y: 0.86, width: 0.94, height: 0.11, align: 'center', variant: 'footer' },
    ],
  },
  {
    id: 'layout-e',
    code: 'E',
    name: 'Landscape Hero + 3 Bottom',
    subtitle: 'One large hero photo upper-left, branding panel upper-right, 3 below.',
    sizeLabel: '4×6 Landscape (3:2)',
    aspectRatioLabel: '3:2',
    widthInches: 6,
    heightInches: 4,
    category: '4x6-landscape',
    orientation: 'landscape',
    canvasWidth: 1800,
    canvasHeight: 1200,
    frameCount: 4,
    supportedPhotoCounts: [4],
    frames: [
      { slotIndex: 0, role: 'creator', photoIndex: 0, x: 0.03, y: 0.04, width: 0.54, height: 0.54 },
      { slotIndex: 1, role: 'guest', photoIndex: 0, x: 0.03, y: 0.61, width: 0.3, height: 0.35 },
      { slotIndex: 2, role: 'creator', photoIndex: 1, x: 0.35, y: 0.61, width: 0.3, height: 0.35 },
      { slotIndex: 3, role: 'guest', photoIndex: 1, x: 0.67, y: 0.61, width: 0.3, height: 0.35 },
    ],
    footerRegions: [
      { x: 0.59, y: 0.04, width: 0.38, height: 0.54, align: 'center', variant: 'panel' },
    ],
  },
  {
    id: 'landscape-left-hero-4',
    code: 'E2',
    name: 'Landscape Left Hero + 3 Right',
    subtitle: 'One large feature photo on the left with three stacked frames on the right.',
    sizeLabel: '4×6 Landscape (3:2)',
    aspectRatioLabel: '3:2',
    widthInches: 6,
    heightInches: 4,
    category: '4x6-landscape',
    orientation: 'landscape',
    canvasWidth: 1800,
    canvasHeight: 1200,
    frameCount: 4,
    supportedPhotoCounts: [4],
    frames: [
      { slotIndex: 0, role: 'creator', photoIndex: 0, x: 0.03, y: 0.04, width: 0.58, height: 0.8 },
      { slotIndex: 1, role: 'guest', photoIndex: 0, x: 0.63, y: 0.04, width: 0.34, height: 0.25 },
      { slotIndex: 2, role: 'creator', photoIndex: 1, x: 0.63, y: 0.315, width: 0.34, height: 0.25 },
      { slotIndex: 3, role: 'guest', photoIndex: 1, x: 0.63, y: 0.59, width: 0.34, height: 0.25 },
    ],
    footerRegions: [
      { x: 0.03, y: 0.86, width: 0.94, height: 0.11, align: 'center', variant: 'footer' },
    ],
  },
  {
    id: 'landscape-grid-6',
    code: 'L6',
    name: 'Landscape 3×2 Grid (6 Frames)',
    subtitle: 'Six equal frames in a 3×2 horizontal layout—3 top, 3 bottom, with footer.',
    sizeLabel: '4×6 Landscape (3:2)',
    aspectRatioLabel: '3:2',
    widthInches: 6,
    heightInches: 4,
    category: '4x6-landscape',
    orientation: 'landscape',
    canvasWidth: 1800,
    canvasHeight: 1200,
    frameCount: 6,
    supportedPhotoCounts: [6],
    frames: [
      { slotIndex: 0, role: 'creator', photoIndex: 0, x: 0.03, y: 0.04, width: 0.3, height: 0.39 },
      { slotIndex: 1, role: 'creator', photoIndex: 1, x: 0.35, y: 0.04, width: 0.3, height: 0.39 },
      { slotIndex: 2, role: 'creator', photoIndex: 2, x: 0.67, y: 0.04, width: 0.3, height: 0.39 },
      { slotIndex: 3, role: 'guest', photoIndex: 0, x: 0.03, y: 0.455, width: 0.3, height: 0.39 },
      { slotIndex: 4, role: 'guest', photoIndex: 1, x: 0.35, y: 0.455, width: 0.3, height: 0.39 },
      { slotIndex: 5, role: 'guest', photoIndex: 2, x: 0.67, y: 0.455, width: 0.3, height: 0.39 },
    ],
    footerRegions: [
      { x: 0.03, y: 0.86, width: 0.94, height: 0.11, align: 'center', variant: 'footer' },
    ],
  },
  {
    id: 'landscape-editorial-6',
    code: 'L6B',
    name: 'Landscape Editorial (6 Frames)',
    subtitle: 'Two large feature frames on the left paired with a 2×2 grid on the right.',
    sizeLabel: '4×6 Landscape (3:2)',
    aspectRatioLabel: '3:2',
    widthInches: 6,
    heightInches: 4,
    category: '4x6-landscape',
    orientation: 'landscape',
    canvasWidth: 1800,
    canvasHeight: 1200,
    frameCount: 6,
    supportedPhotoCounts: [6],
    frames: [
      { slotIndex: 0, role: 'creator', photoIndex: 0, x: 0.03, y: 0.04, width: 0.44, height: 0.39 },
      { slotIndex: 1, role: 'guest', photoIndex: 0, x: 0.03, y: 0.455, width: 0.44, height: 0.39 },
      { slotIndex: 2, role: 'creator', photoIndex: 1, x: 0.49, y: 0.04, width: 0.23, height: 0.39 },
      { slotIndex: 3, role: 'guest', photoIndex: 1, x: 0.74, y: 0.04, width: 0.23, height: 0.39 },
      { slotIndex: 4, role: 'creator', photoIndex: 2, x: 0.49, y: 0.455, width: 0.23, height: 0.39 },
      { slotIndex: 5, role: 'guest', photoIndex: 2, x: 0.74, y: 0.455, width: 0.23, height: 0.39 },
    ],
    footerRegions: [
      { x: 0.03, y: 0.86, width: 0.94, height: 0.11, align: 'center', variant: 'footer' },
    ],
  },
  {
    id: 'landscape-grid-8',
    code: 'L8',
    name: 'Landscape 4×2 Grid (8 Frames)',
    subtitle: 'Eight equal frames in a 4×2 horizontal contact sheet with bottom footer.',
    sizeLabel: '4×6 Landscape (3:2)',
    aspectRatioLabel: '3:2',
    widthInches: 6,
    heightInches: 4,
    category: '4x6-landscape',
    orientation: 'landscape',
    canvasWidth: 1800,
    canvasHeight: 1200,
    frameCount: 8,
    supportedPhotoCounts: [8],
    frames: [
      { slotIndex: 0, role: 'creator', photoIndex: 0, x: 0.03, y: 0.04, width: 0.222, height: 0.39 },
      { slotIndex: 1, role: 'creator', photoIndex: 1, x: 0.269, y: 0.04, width: 0.222, height: 0.39 },
      { slotIndex: 2, role: 'creator', photoIndex: 2, x: 0.508, y: 0.04, width: 0.222, height: 0.39 },
      { slotIndex: 3, role: 'creator', photoIndex: 3, x: 0.748, y: 0.04, width: 0.222, height: 0.39 },
      { slotIndex: 4, role: 'guest', photoIndex: 0, x: 0.03, y: 0.455, width: 0.222, height: 0.39 },
      { slotIndex: 5, role: 'guest', photoIndex: 1, x: 0.269, y: 0.455, width: 0.222, height: 0.39 },
      { slotIndex: 6, role: 'guest', photoIndex: 2, x: 0.508, y: 0.455, width: 0.222, height: 0.39 },
      { slotIndex: 7, role: 'guest', photoIndex: 3, x: 0.748, y: 0.455, width: 0.222, height: 0.39 },
    ],
    footerRegions: [
      { x: 0.03, y: 0.86, width: 0.94, height: 0.11, align: 'center', variant: 'footer' },
    ],
  },
  {
    id: 'landscape-editorial-8',
    code: 'L8B',
    name: 'Landscape Showcase (8 Frames)',
    subtitle: 'Two large feature frames on top above six film-strip frames along the bottom.',
    sizeLabel: '4×6 Landscape (3:2)',
    aspectRatioLabel: '3:2',
    widthInches: 6,
    heightInches: 4,
    category: '4x6-landscape',
    orientation: 'landscape',
    canvasWidth: 1800,
    canvasHeight: 1200,
    frameCount: 8,
    supportedPhotoCounts: [8],
    frames: [
      { slotIndex: 0, role: 'creator', photoIndex: 0, x: 0.03, y: 0.04, width: 0.46, height: 0.48 },
      { slotIndex: 1, role: 'guest', photoIndex: 0, x: 0.51, y: 0.04, width: 0.46, height: 0.48 },
      { slotIndex: 2, role: 'creator', photoIndex: 1, x: 0.03, y: 0.545, width: 0.145, height: 0.295 },
      { slotIndex: 3, role: 'guest', photoIndex: 1, x: 0.189, y: 0.545, width: 0.145, height: 0.295 },
      { slotIndex: 4, role: 'creator', photoIndex: 2, x: 0.348, y: 0.545, width: 0.145, height: 0.295 },
      { slotIndex: 5, role: 'guest', photoIndex: 2, x: 0.507, y: 0.545, width: 0.145, height: 0.295 },
      { slotIndex: 6, role: 'creator', photoIndex: 3, x: 0.666, y: 0.545, width: 0.145, height: 0.295 },
      { slotIndex: 7, role: 'guest', photoIndex: 3, x: 0.825, y: 0.545, width: 0.145, height: 0.295 },
    ],
    footerRegions: [
      { x: 0.03, y: 0.86, width: 0.94, height: 0.11, align: 'center', variant: 'footer' },
    ],
  },
  {
    id: 'layout-g',
    code: 'G',
    name: 'Layout G · 3 Photos + Lower Panel',
    subtitle: 'Two photos on top, one lower-left, and a branding panel lower-right.',
    sizeLabel: '4×6 Landscape (3:2)',
    aspectRatioLabel: '3:2',
    widthInches: 6,
    heightInches: 4,
    category: '4x6-landscape',
    orientation: 'landscape',
    canvasWidth: 1800,
    canvasHeight: 1200,
    frameCount: 3,
    supportedPhotoCounts: [3],
    frames: [
      { slotIndex: 0, role: 'creator', photoIndex: 0, x: 0.03, y: 0.04, width: 0.46, height: 0.445 },
      { slotIndex: 1, role: 'guest', photoIndex: 0, x: 0.51, y: 0.04, width: 0.46, height: 0.445 },
      { slotIndex: 2, role: 'creator', photoIndex: 1, x: 0.03, y: 0.515, width: 0.46, height: 0.445 },
    ],
    footerRegions: [
      { x: 0.51, y: 0.515, width: 0.46, height: 0.445, align: 'center', variant: 'panel' },
    ],
  },
  {
    id: 'layout-h',
    code: 'H',
    name: 'Layout H · 3 Photos + Upper Panel',
    subtitle: 'Upper-left portrait, upper-right branding panel, and two frames below.',
    sizeLabel: '4×6 Landscape (3:2)',
    aspectRatioLabel: '3:2',
    widthInches: 6,
    heightInches: 4,
    category: '4x6-landscape',
    orientation: 'landscape',
    canvasWidth: 1800,
    canvasHeight: 1200,
    frameCount: 3,
    supportedPhotoCounts: [3],
    frames: [
      { slotIndex: 0, role: 'creator', photoIndex: 0, x: 0.03, y: 0.04, width: 0.46, height: 0.445 },
      { slotIndex: 1, role: 'guest', photoIndex: 0, x: 0.03, y: 0.515, width: 0.46, height: 0.445 },
      { slotIndex: 2, role: 'creator', photoIndex: 1, x: 0.51, y: 0.515, width: 0.46, height: 0.445 },
    ],
    footerRegions: [
      { x: 0.51, y: 0.04, width: 0.46, height: 0.445, align: 'center', variant: 'panel' },
    ],
  },
  {
    id: 'layout-i',
    code: 'I',
    name: 'Layout I · 2 Stacked + Side Panel',
    subtitle: 'Two vertically stacked photos on the left with a full-height branding panel.',
    sizeLabel: '4×6 Landscape (3:2)',
    aspectRatioLabel: '3:2',
    widthInches: 6,
    heightInches: 4,
    category: '4x6-landscape',
    orientation: 'landscape',
    canvasWidth: 1800,
    canvasHeight: 1200,
    frameCount: 2,
    supportedPhotoCounts: [2],
    frames: [
      { slotIndex: 0, role: 'creator', photoIndex: 0, x: 0.03, y: 0.04, width: 0.46, height: 0.445 },
      { slotIndex: 1, role: 'guest', photoIndex: 0, x: 0.03, y: 0.515, width: 0.46, height: 0.445 },
    ],
    footerRegions: [
      { x: 0.51, y: 0.04, width: 0.46, height: 0.92, align: 'center', variant: 'panel' },
    ],
  },
  {
    id: 'layout-j',
    code: 'J',
    name: 'Layout J · 2 Side-by-Side',
    subtitle: 'Two horizontal photos side by side with branding header and footer.',
    sizeLabel: '4×6 Landscape (3:2)',
    aspectRatioLabel: '3:2',
    widthInches: 6,
    heightInches: 4,
    category: '4x6-landscape',
    orientation: 'landscape',
    canvasWidth: 1800,
    canvasHeight: 1200,
    frameCount: 2,
    supportedPhotoCounts: [2],
    headerRegions: [
      { x: 0.03, y: 0.04, width: 0.94, height: 0.15, align: 'center', variant: 'header' },
    ],
    frames: [
      { slotIndex: 0, role: 'creator', photoIndex: 0, x: 0.03, y: 0.21, width: 0.46, height: 0.54 },
      { slotIndex: 1, role: 'guest', photoIndex: 0, x: 0.51, y: 0.21, width: 0.46, height: 0.54 },
    ],
    footerRegions: [
      { x: 0.03, y: 0.77, width: 0.94, height: 0.19, align: 'center', variant: 'footer' },
    ],
  },
  {
    id: 'layout-l',
    code: 'L',
    name: 'Layout L · Single Landscape Feature',
    subtitle: 'One large 3:2 landscape photo with a clean branding footer along the bottom.',
    sizeLabel: '4×6 Landscape (3:2)',
    aspectRatioLabel: '3:2',
    widthInches: 6,
    heightInches: 4,
    category: '4x6-landscape',
    orientation: 'landscape',
    canvasWidth: 1800,
    canvasHeight: 1200,
    frameCount: 1,
    supportedPhotoCounts: [1],
    frames: [
      { slotIndex: 0, role: 'creator', photoIndex: 0, x: 0.03, y: 0.04, width: 0.94, height: 0.78 },
    ],
    footerRegions: [
      { x: 0.03, y: 0.84, width: 0.94, height: 0.125, align: 'center', variant: 'footer' },
    ],
  },

  // =========================================================================
  // C. 4x6 PORTRAIT LAYOUTS (4" x 6", exact 2:3 vertical aspect ratio)
  // =========================================================================
  {
    id: 'portrait-stack-4',
    code: 'P4',
    name: 'Portrait 4-Stack',
    subtitle: 'Four vertically stacked horizontal frames with a clean branding footer.',
    sizeLabel: '4×6 Portrait (2:3)',
    aspectRatioLabel: '2:3',
    widthInches: 4,
    heightInches: 6,
    category: '4x6-portrait',
    orientation: 'portrait',
    canvasWidth: 1200,
    canvasHeight: 1800,
    frameCount: 4,
    supportedPhotoCounts: [4],
    frames: [
      { slotIndex: 0, role: 'creator', photoIndex: 0, x: 0.045, y: 0.03, width: 0.91, height: 0.192 },
      { slotIndex: 1, role: 'guest', photoIndex: 0, x: 0.045, y: 0.236, width: 0.91, height: 0.192 },
      { slotIndex: 2, role: 'creator', photoIndex: 1, x: 0.045, y: 0.442, width: 0.91, height: 0.192 },
      { slotIndex: 3, role: 'guest', photoIndex: 1, x: 0.045, y: 0.648, width: 0.91, height: 0.192 },
    ],
    footerRegions: [
      { x: 0.045, y: 0.855, width: 0.91, height: 0.12, align: 'center', variant: 'footer' },
    ],
  },
  {
    id: 'portrait-editorial-4',
    code: 'P4E',
    name: 'Portrait Editorial (4 Frames)',
    subtitle: 'Mixed-size vertical story: one hero top, two side-by-side middle, one wide below.',
    sizeLabel: '4×6 Portrait (2:3)',
    aspectRatioLabel: '2:3',
    widthInches: 4,
    heightInches: 6,
    category: '4x6-portrait',
    orientation: 'portrait',
    canvasWidth: 1200,
    canvasHeight: 1800,
    frameCount: 4,
    supportedPhotoCounts: [4],
    frames: [
      { slotIndex: 0, role: 'creator', photoIndex: 0, x: 0.045, y: 0.03, width: 0.91, height: 0.29 },
      { slotIndex: 1, role: 'guest', photoIndex: 0, x: 0.045, y: 0.338, width: 0.442, height: 0.24 },
      { slotIndex: 2, role: 'creator', photoIndex: 1, x: 0.513, y: 0.338, width: 0.442, height: 0.24 },
      { slotIndex: 3, role: 'guest', photoIndex: 1, x: 0.045, y: 0.596, width: 0.91, height: 0.244 },
    ],
    footerRegions: [
      { x: 0.045, y: 0.855, width: 0.91, height: 0.12, align: 'center', variant: 'footer' },
    ],
  },
  {
    id: 'portrait-grid-6',
    code: 'P6',
    name: 'Portrait 2×3 Grid (6 Frames)',
    subtitle: 'Balanced 2×3 vertical portrait gallery with branding footer.',
    sizeLabel: '4×6 Portrait (2:3)',
    aspectRatioLabel: '2:3',
    widthInches: 4,
    heightInches: 6,
    category: '4x6-portrait',
    orientation: 'portrait',
    canvasWidth: 1200,
    canvasHeight: 1800,
    frameCount: 6,
    supportedPhotoCounts: [6],
    frames: [
      { slotIndex: 0, role: 'creator', photoIndex: 0, x: 0.045, y: 0.03, width: 0.442, height: 0.26 },
      { slotIndex: 1, role: 'guest', photoIndex: 0, x: 0.513, y: 0.03, width: 0.442, height: 0.26 },
      { slotIndex: 2, role: 'creator', photoIndex: 1, x: 0.045, y: 0.305, width: 0.442, height: 0.26 },
      { slotIndex: 3, role: 'guest', photoIndex: 1, x: 0.513, y: 0.305, width: 0.442, height: 0.26 },
      { slotIndex: 4, role: 'creator', photoIndex: 2, x: 0.045, y: 0.58, width: 0.442, height: 0.26 },
      { slotIndex: 5, role: 'guest', photoIndex: 2, x: 0.513, y: 0.58, width: 0.442, height: 0.26 },
    ],
    footerRegions: [
      { x: 0.045, y: 0.855, width: 0.91, height: 0.12, align: 'center', variant: 'footer' },
    ],
  },
  {
    id: 'portrait-editorial-6',
    code: 'P6E',
    name: 'Portrait Editorial (6 Frames)',
    subtitle: 'Mixed-size 6-frame vertical layout: wide top, 2×2 middle, wide bottom.',
    sizeLabel: '4×6 Portrait (2:3)',
    aspectRatioLabel: '2:3',
    widthInches: 4,
    heightInches: 6,
    category: '4x6-portrait',
    orientation: 'portrait',
    canvasWidth: 1200,
    canvasHeight: 1800,
    frameCount: 6,
    supportedPhotoCounts: [6],
    frames: [
      { slotIndex: 0, role: 'creator', photoIndex: 0, x: 0.045, y: 0.03, width: 0.91, height: 0.23 },
      { slotIndex: 1, role: 'guest', photoIndex: 0, x: 0.045, y: 0.275, width: 0.442, height: 0.165 },
      { slotIndex: 2, role: 'creator', photoIndex: 1, x: 0.513, y: 0.275, width: 0.442, height: 0.165 },
      { slotIndex: 3, role: 'guest', photoIndex: 1, x: 0.045, y: 0.455, width: 0.442, height: 0.165 },
      { slotIndex: 4, role: 'creator', photoIndex: 2, x: 0.513, y: 0.455, width: 0.442, height: 0.165 },
      { slotIndex: 5, role: 'guest', photoIndex: 2, x: 0.045, y: 0.635, width: 0.91, height: 0.205 },
    ],
    footerRegions: [
      { x: 0.045, y: 0.855, width: 0.91, height: 0.12, align: 'center', variant: 'footer' },
    ],
  },
  {
    id: 'portrait-grid-8',
    code: 'P8',
    name: 'Portrait 2×4 Grid (8 Frames)',
    subtitle: 'Eight crisp frames in a 2×4 vertical portrait grid with footer.',
    sizeLabel: '4×6 Portrait (2:3)',
    aspectRatioLabel: '2:3',
    widthInches: 4,
    heightInches: 6,
    category: '4x6-portrait',
    orientation: 'portrait',
    canvasWidth: 1200,
    canvasHeight: 1800,
    frameCount: 8,
    supportedPhotoCounts: [8],
    frames: [
      { slotIndex: 0, role: 'creator', photoIndex: 0, x: 0.045, y: 0.03, width: 0.442, height: 0.195 },
      { slotIndex: 1, role: 'guest', photoIndex: 0, x: 0.513, y: 0.03, width: 0.442, height: 0.195 },
      { slotIndex: 2, role: 'creator', photoIndex: 1, x: 0.045, y: 0.238, width: 0.442, height: 0.195 },
      { slotIndex: 3, role: 'guest', photoIndex: 1, x: 0.513, y: 0.238, width: 0.442, height: 0.195 },
      { slotIndex: 4, role: 'creator', photoIndex: 2, x: 0.045, y: 0.446, width: 0.442, height: 0.195 },
      { slotIndex: 5, role: 'guest', photoIndex: 2, x: 0.513, y: 0.446, width: 0.442, height: 0.195 },
      { slotIndex: 6, role: 'creator', photoIndex: 3, x: 0.045, y: 0.654, width: 0.442, height: 0.195 },
      { slotIndex: 7, role: 'guest', photoIndex: 3, x: 0.513, y: 0.654, width: 0.442, height: 0.195 },
    ],
    footerRegions: [
      { x: 0.045, y: 0.862, width: 0.91, height: 0.115, align: 'center', variant: 'footer' },
    ],
  },
  {
    id: 'portrait-editorial-8',
    code: 'P8E',
    name: 'Portrait Editorial (8 Frames)',
    subtitle: 'Two large feature photos above a 3×2 contact grid and footer.',
    sizeLabel: '4×6 Portrait (2:3)',
    aspectRatioLabel: '2:3',
    widthInches: 4,
    heightInches: 6,
    category: '4x6-portrait',
    orientation: 'portrait',
    canvasWidth: 1200,
    canvasHeight: 1800,
    frameCount: 8,
    supportedPhotoCounts: [8],
    frames: [
      { slotIndex: 0, role: 'creator', photoIndex: 0, x: 0.045, y: 0.03, width: 0.442, height: 0.34 },
      { slotIndex: 1, role: 'guest', photoIndex: 0, x: 0.513, y: 0.03, width: 0.442, height: 0.34 },
      { slotIndex: 2, role: 'creator', photoIndex: 1, x: 0.045, y: 0.39, width: 0.29, height: 0.215 },
      { slotIndex: 3, role: 'guest', photoIndex: 1, x: 0.355, y: 0.39, width: 0.29, height: 0.215 },
      { slotIndex: 4, role: 'creator', photoIndex: 2, x: 0.665, y: 0.39, width: 0.29, height: 0.215 },
      { slotIndex: 5, role: 'guest', photoIndex: 2, x: 0.045, y: 0.625, width: 0.29, height: 0.215 },
      { slotIndex: 6, role: 'creator', photoIndex: 3, x: 0.355, y: 0.625, width: 0.29, height: 0.215 },
      { slotIndex: 7, role: 'guest', photoIndex: 3, x: 0.665, y: 0.625, width: 0.29, height: 0.215 },
    ],
    footerRegions: [
      { x: 0.045, y: 0.858, width: 0.91, height: 0.118, align: 'center', variant: 'footer' },
    ],
  },
  {
    id: 'layout-k',
    code: 'K',
    name: 'Layout K · Portrait 2-Stack',
    subtitle: 'Two vertically stacked horizontal frames in a 4×6 portrait layout.',
    sizeLabel: '4×6 Portrait (2:3)',
    aspectRatioLabel: '2:3',
    widthInches: 4,
    heightInches: 6,
    category: '4x6-portrait',
    orientation: 'portrait',
    canvasWidth: 1200,
    canvasHeight: 1800,
    frameCount: 2,
    supportedPhotoCounts: [2],
    frames: [
      { slotIndex: 0, role: 'creator', photoIndex: 0, x: 0.045, y: 0.03, width: 0.91, height: 0.39 },
      { slotIndex: 1, role: 'guest', photoIndex: 0, x: 0.045, y: 0.438, width: 0.91, height: 0.39 },
    ],
    footerRegions: [
      { x: 0.045, y: 0.848, width: 0.91, height: 0.125, align: 'center', variant: 'footer' },
    ],
  },
  {
    id: 'portrait-stack-3',
    code: 'P3',
    name: 'Portrait 3-Stack',
    subtitle: 'Three vertically stacked horizontal frames with a bottom branding footer.',
    sizeLabel: '4×6 Portrait (2:3)',
    aspectRatioLabel: '2:3',
    widthInches: 4,
    heightInches: 6,
    category: '4x6-portrait',
    orientation: 'portrait',
    canvasWidth: 1200,
    canvasHeight: 1800,
    frameCount: 3,
    supportedPhotoCounts: [3],
    frames: [
      { slotIndex: 0, role: 'creator', photoIndex: 0, x: 0.045, y: 0.03, width: 0.91, height: 0.258 },
      { slotIndex: 1, role: 'guest', photoIndex: 0, x: 0.045, y: 0.303, width: 0.91, height: 0.258 },
      { slotIndex: 2, role: 'creator', photoIndex: 1, x: 0.045, y: 0.576, width: 0.91, height: 0.258 },
    ],
    footerRegions: [
      { x: 0.045, y: 0.85, width: 0.91, height: 0.125, align: 'center', variant: 'footer' },
    ],
  },
];

export const PHOTO_LAYOUT_MAP: Record<LayoutId, PhotoLayoutDefinition> =
  PHOTO_LAYOUTS.reduce((acc, layout) => {
    acc[layout.id] = layout;
    return acc;
  }, {} as Record<LayoutId, PhotoLayoutDefinition>);

export function getPhotoLayoutById(id?: string | null): PhotoLayoutDefinition | null {
  if (!id) return null;
  return PHOTO_LAYOUT_MAP[id as LayoutId] ?? null;
}

export function isLayoutCompatibleWithTotalPhotos(
  layout: PhotoLayoutDefinition,
  totalPhotos: number
): boolean {
  return layout.supportedPhotoCounts.includes(totalPhotos);
}

export function getCompatibleLayouts(totalPhotos: number): PhotoLayoutDefinition[] {
  return PHOTO_LAYOUTS.filter((layout) =>
    isLayoutCompatibleWithTotalPhotos(layout, totalPhotos)
  );
}

export function resolveNormalizedRect(
  rect: NormalizedRect,
  canvasWidth: number,
  canvasHeight: number
): { x: number; y: number; w: number; h: number } {
  return {
    x: Math.round(rect.x * canvasWidth),
    y: Math.round(rect.y * canvasHeight),
    w: Math.round(rect.width * canvasWidth),
    h: Math.round(rect.height * canvasHeight),
  };
}
