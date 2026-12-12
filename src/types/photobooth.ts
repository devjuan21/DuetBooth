export type PhotoCount = 2 | 3 | 4;

export type BoothMode = 'in-person' | 'online';

export type CaptureMode = 'async' | 'live';

export type WebRtcSignalType =
  | 'ready'
  | 'offer'
  | 'answer'
  | 'ice-candidate'
  | 'bye'
  | 'renegotiate';

export interface SyncedCaptureState {
  capture_id?: string;
  photo_order?: number;
  target?: 'both' | 'creator' | 'guest';
  is_retake?: boolean;
  initiated_by?: string;
  initiated_role?: ParticipantRole;
  scheduled_at?: string;
  capture_at?: string;
  delay_ms?: number;
  status?: 'idle' | 'counting' | 'partial' | 'synced' | 'captured';
  creator_uploaded?: boolean;
  guest_uploaded?: boolean;
}

export interface WebRtcSignalRecord {
  id: string;
  session_id: string;
  sender_id: string;
  signal_type: WebRtcSignalType;
  payload: Record<string, unknown>;
  created_at: string;
}

export type FrameCount = 4 | 6 | 8;

export type LayoutId =
  // 2x6 Vertical Strips (1:3 per strip)
  | 'strip-2-footer'
  | 'layout-a'
  | 'layout-b'
  | 'layout-c'
  | 'layout-d'
  // 4x6 Landscape (3:2 horizontal)
  | 'layout-e'
  | 'layout-f'
  | 'landscape-left-hero-4'
  | 'landscape-grid-6'
  | 'landscape-editorial-6'
  | 'landscape-grid-8'
  | 'landscape-editorial-8'
  | 'layout-g'
  | 'layout-h'
  | 'layout-i'
  | 'layout-j'
  | 'layout-l'
  // 4x6 Portrait (2:3 vertical)
  | 'layout-k'
  | 'portrait-stack-3'
  | 'portrait-stack-4'
  | 'portrait-editorial-4'
  | 'portrait-grid-6'
  | 'portrait-editorial-6'
  | 'portrait-grid-8'
  | 'portrait-editorial-8';

export type LayoutCategory = '2x6-strip' | '4x6-landscape' | '4x6-portrait';

export type CornerRadius = 'none' | 'subtle' | 'rounded';

export type PhotoStyleId = 'free-style' | 'together-heart' | 'guided-heart-pose';

export type SessionStatus =
  | 'created'
  | 'awaiting_guest'
  | 'guest_joined'
  | 'guest_capturing'
  | 'processing'
  | 'completed'
  | 'cancelled'
  | 'expired';

export type ParticipantRole = 'creator' | 'guest';

export type ParticipantStatus =
  | 'joined'
  | 'camera_ready'
  | 'capturing'
  | 'submitted'
  | 'left';

export interface PhotoboothSession {
  id: string;
  invitation_token: string;
  creator_name: string;
  template_id: TemplateId;
  photo_count: PhotoCount;
  photo_style?: PhotoStyleId;
  capture_mode?: CaptureMode;
  capture_state?: SyncedCaptureState;
  shared_customization?: TemplateCustomization;
  status: SessionStatus;
  created_at: string;
  expires_at: string;
  completed_at: string | null;
}

export interface PhotoboothParticipant {
  id: string;
  session_id: string;
  display_name: string;
  participant_role: ParticipantRole;
  status: ParticipantStatus;
  is_connected?: boolean;
  camera_ready?: boolean;
  webrtc_connected?: boolean;
  remote_video_ready?: boolean;
  last_seen_at?: string;
  joined_at: string;
  submitted_at: string | null;
}

export interface PhotoboothPhoto {
  id: string;
  session_id: string;
  participant_id: string;
  photo_url: string;
  photo_order: number;
  capture_id?: string | null;
  created_at: string;
}

export interface PhotoboothResult {
  id: string;
  session_id: string;
  final_image_url: string;
  template_id: TemplateId;
  created_at: string;
}

export interface SessionStatePayload {
  session: PhotoboothSession;
  participants: PhotoboothParticipant[];
  photos: PhotoboothPhoto[];
  result: PhotoboothResult | null;
  caller_role: ParticipantRole | null;
  caller_id: string | null;
  server_now?: string;
}

export type TemplateCategory =
  | 'minimalist'
  | 'vintage'
  | 'romantic'
  | 'premium'
  | 'cute';

export type TemplateId =
  // Minimalist
  | 'minimalist-white'
  | 'warm-ivory'
  | 'cream-aesthetic'
  | 'soft-beige'
  | 'black-and-white'
  | 'clean-editorial'
  // Vintage
  | 'vintage-film'
  | 'classic-retro'
  | 'old-photograph'
  | 'warm-brown'
  | 'faded-vintage'
  | 'modern-polaroid'
  // Romantic
  | 'pastel-aesthetic'
  | 'dusty-rose'
  | 'soft-lavender'
  | 'romantic-floral'
  | 'pastel-hearts'
  | 'love-letter'
  // Premium
  | 'champagne-gold'
  | 'luxury-black'
  | 'elegant-marble'
  | 'pearl-white'
  // Cute Aesthetic
  | 'pastel-blue'
  | 'butter-yellow'
  | 'soft-mint'
  | 'pink-gingham'
  | 'tiny-stars'
  | 'cute-scrapbook';

export type BorderStyle =
  | 'sharp'
  | 'soft'
  | 'film-sprocket'
  | 'polaroid'
  | 'corner-mount'
  | 'double-rule';

export type BackgroundTexture =
  | 'smooth'
  | 'paper-grain'
  | 'film-grain'
  | 'linen'
  | 'marble'
  | 'gingham'
  | 'stationery'
  | 'pearl-sheen';

export type DecorativeElement =
  | 'none'
  | 'sprockets'
  | 'corner-mounts'
  | 'hairline-frame'
  | 'gold-foil'
  | 'botanical'
  | 'hearts'
  | 'stars'
  | 'washi-tape';

export type PhotoSpacing = 'tight' | 'balanced' | 'airy';

export type PhotoArrangement = 'side-by-side' | 'interleaved' | 'stacked';

export type FontStyle = 'serif' | 'sans' | 'mono' | 'handwritten';

export type FontSize = 'small' | 'medium' | 'large';

export type TextAlignment = 'left' | 'center' | 'right';

export type TextPosition = 'bottom' | 'top';

export type BorderThickness = 'thin' | 'standard' | 'thick';

export interface PhotoboothTemplate {
  id: TemplateId;
  category: TemplateCategory;
  name: string;
  subtitle: string;
  supportedFrameCounts: FrameCount[];
  backgroundColor: string;
  surfaceColor: string;
  frameColor: string;
  textColor: string;
  mutedTextColor: string;
  accentColor: string;
  borderColor: string;
  borderStyle: BorderStyle;
  borderThickness: BorderThickness;
  backgroundTexture: BackgroundTexture;
  spacing: PhotoSpacing;
  defaultArrangement: PhotoArrangement;
  photoFilter: 'none' | 'grayscale' | 'warm-film' | 'soft-pastel' | 'faded-vintage';
  decorativeElements: DecorativeElement;
  fontStyle: FontStyle;
  defaultTextPosition: TextPosition;
  swatchColors: [string, string, string];
}

export interface FramePlacement {
  /** Assigned photo key ('creator:0', 'guest:1', etc.), or null when explicitly removed */
  photoKey: string | null;
  /** Normalized horizontal pan offset in [-1, 1] (0 = centered) */
  offsetX: number;
  /** Normalized vertical pan offset in [-1, 1] (0 = centered) */
  offsetY: number;
  /** Zoom multiplier in [1, 3] (1 = cover-fit) */
  zoom: number;
}

export interface ComposedFrameBox {
  slotIndex: number;
  /** Normalized 0..1 box relative to exported canvasWidth x canvasHeight */
  x: number;
  y: number;
  width: number;
  height: number;
  defaultPhotoKey: string | null;
  assignedPhotoKey: string | null;
}

export interface TemplateCustomization {
  templateId?: TemplateId;
  layoutId?: LayoutId;
  backgroundColor?: string;
  borderColor?: string;
  cornerRadius?: CornerRadius;
  arrangement?: PhotoArrangement;
  spacing?: PhotoSpacing;
  borderThickness?: BorderThickness;
  framePlacements?: Record<number, FramePlacement>;
  caption?: string;
  message?: string;
  customNames?: string;
  showDate?: boolean;
  fontStyle?: FontStyle;
  fontSize?: FontSize;
  textAlign?: TextAlignment;
  textColor?: string;
}

export interface CapturedPhoto {
  id: string;
  dataUrl: string;
  blob: Blob;
  order: number;
}
