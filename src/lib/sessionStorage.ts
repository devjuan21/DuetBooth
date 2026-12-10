import type {
  BoothMode,
  ParticipantRole,
  PhotoCount,
  TemplateCustomization,
  TemplateId,
} from '../types/photobooth';

const SECRET_PREFIX = 'duetbooth_secret_';
const CUSTOM_PREFIX = 'duetbooth_custom_';
const HISTORY_KEY = 'duetbooth_session_history';
const BOOTH_MODE_KEY = 'duetbooth_booth_mode';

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
