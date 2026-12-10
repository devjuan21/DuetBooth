import type {
  BoothMode,
  ParticipantRole,
  PhotoCount,
  PhotoStyleId,
  TemplateCustomization,
  TemplateId,
} from '../types/photobooth';

const SECRET_PREFIX = 'duetbooth_secret_';
const CUSTOM_PREFIX = 'duetbooth_custom_';
const HISTORY_KEY = 'duetbooth_session_history';
const BOOTH_MODE_KEY = 'duetbooth_booth_mode';
const PHOTO_STYLE_KEY = 'duetbooth_photo_style';
const PHOTO_COUNT_KEY = 'duetbooth_photo_count';

export function saveBoothMode(mode: BoothMode): void {
  try {
    sessionStorage.setItem(BOOTH_MODE_KEY, mode);
  } catch {
    // Ignore storage errors
  }
}

export function getSavedBoothMode(): BoothMode | null {
  try {
    const val = sessionStorage.getItem(BOOTH_MODE_KEY);
    return val === 'in-person' || val === 'online' ? val : null;
  } catch {
    return null;
  }
}

export function savePhotoStyle(style: PhotoStyleId): void {
  try {
    sessionStorage.setItem(PHOTO_STYLE_KEY, style);
  } catch {
    // Ignore storage errors
  }
}

export function getSavedPhotoStyle(): PhotoStyleId {
  try {
    const val = sessionStorage.getItem(PHOTO_STYLE_KEY);
    return val === 'together-heart' || val === 'free-style' ? val : 'free-style';
  } catch {
    return 'free-style';
  }
}

export function savePhotoCount(count: PhotoCount): void {
  try {
    sessionStorage.setItem(PHOTO_COUNT_KEY, String(count));
  } catch {
    // Ignore storage errors
  }
}

export function getSavedPhotoCount(): PhotoCount {
  try {
    const val = Number(sessionStorage.getItem(PHOTO_COUNT_KEY));
    return val === 2 || val === 3 || val === 4 ? val : 3;
  } catch {
    return 3;
  }
}

export interface SavedSessionEntry {
  invitationToken: string;
  role: ParticipantRole;
  displayName: string;
  templateId: TemplateId;
  photoCount: PhotoCount;
  createdAt: string;
}

export function saveParticipantSecret(invitationToken: string, secret: string): void {
  try {
    localStorage.setItem(`${SECRET_PREFIX}${invitationToken}`, secret);
  } catch {
    // Ignore storage quota errors
  }
}

export function getParticipantSecret(invitationToken: string): string | null {
  try {
    return localStorage.getItem(`${SECRET_PREFIX}${invitationToken}`);
  } catch {
    return null;
  }
}

export function clearParticipantSecret(invitationToken: string): void {
  try {
    localStorage.removeItem(`${SECRET_PREFIX}${invitationToken}`);
  } catch {
    // Ignore storage errors
  }
}

export function saveSessionToHistory(entry: SavedSessionEntry): void {
  try {
    const existing = getSessionHistory().filter(
      (item) => item.invitationToken !== entry.invitationToken
    );
    const updated = [entry, ...existing].slice(0, 12);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage errors
  }
}

export function getSessionHistory(): SavedSessionEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedSessionEntry[]) : [];
  } catch {
    return [];
  }
}

export function removeSessionFromHistory(invitationToken: string): void {
  try {
    const updated = getSessionHistory().filter(
      (item) => item.invitationToken !== invitationToken
    );
    localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage errors
  }
}

export function saveSessionCustomization(
  invitationToken: string,
  customization: TemplateCustomization
): void {
  try {
    localStorage.setItem(
      `${CUSTOM_PREFIX}${invitationToken}`,
      JSON.stringify(customization)
    );
  } catch {
    // Ignore storage errors
  }
}

export function getSessionCustomization(
  invitationToken: string
): TemplateCustomization | null {
  try {
    const raw = localStorage.getItem(`${CUSTOM_PREFIX}${invitationToken}`);
    return raw ? (JSON.parse(raw) as TemplateCustomization) : null;
  } catch {
    return null;
  }
}
