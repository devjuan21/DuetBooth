export type PhotoCount = 2 | 3 | 4;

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
  joined_at: string;
  submitted_at: string | null;
}

export interface PhotoboothPhoto {
  id: string;
  session_id: string;
  participant_id: string;
  photo_url: string;
  photo_order: number;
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
}

export type TemplateId =
  | 'classic-retro'
  | 'pastel-aesthetic'
  | 'minimalist-white'
  | 'vintage-film'
  | 'black-and-white'
  | 'cute-scrapbook'
  | 'modern-polaroid';

export type BorderStyle =
  | 'sharp'
  | 'soft'
  | 'film-sprocket'
  | 'polaroid'
  | 'corner-mount';

export type PhotoSpacing = 'tight' | 'balanced' | 'airy';

export type PhotoArrangement = 'side-by-side' | 'interleaved' | 'stacked';

export interface PhotoboothTemplate {
  id: TemplateId;
  name: string;
  subtitle: string;
  backgroundColor: string;
  surfaceColor: string;
  textColor: string;
  mutedTextColor: string;
  accentColor: string;
  borderColor: string;
  borderStyle: BorderStyle;
  spacing: PhotoSpacing;
  defaultArrangement: PhotoArrangement;
  photoFilter: 'none' | 'grayscale' | 'warm-film' | 'soft-pastel';
  decorativeElements: 'none' | 'sprockets' | 'corner-mounts' | 'hairline-frame' | 'washi-tape';
  fontStyle: 'serif' | 'sans' | 'mono';
  swatchColors: [string, string, string];
}

export interface TemplateCustomization {
  backgroundColor?: string;
  arrangement?: PhotoArrangement;
  spacing?: PhotoSpacing;
  caption?: string;
}

export interface CapturedPhoto {
  id: string;
  dataUrl: string;
  blob: Blob;
  order: number;
}
