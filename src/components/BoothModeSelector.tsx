import { ArrowRight, Camera, Check, Globe, Users, Video } from 'lucide-react';
import type { BoothMode } from '../types/photobooth';

interface BoothModeSelectorProps {
  selectedMode: BoothMode | null;
  onSelectMode: (mode: BoothMode) => void;
  onContinue: () => void;
}

const MODE_OPTIONS: {
  id: BoothMode;
  badge: string;
  title: string;
  description: string;
  highlights: string[];
}[] = [
  {
    id: 'in-person',
    badge: 'IN PERSON',
    title: "We're Together",
    description:
      "You're in the same place! Take turns using one device and capture your photos together.",
    highlights: [
      'One device & one camera',
      'Person 1 shoots first, then Person 2',
      'No invite link required',
    ],
  },
  {
    id: 'online',
    badge: 'REMOTE · LIVE',
    title: "We're Apart",
    description:
      'Invite your friend into a private live 2-camera booth. See each other in real time and capture photos together on one synchronized countdown.',
    highlights: [
      'Invite 1 friend before capture begins',
      'Live two-way WebRTC camera preview',
      'Synchronized countdown & shared templates',
    ],
  },
];

export function BoothModeSelector({
  selectedMode,
  onSelectMode,
  onContinue,
}: BoothModeSelectorProps) {
  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <div className="text-center">
        <p className="font-mono text-xs uppercase tracking-wider text-[var(--color-ink-muted)]">
          Step 0 · Choose Experience
        </p>
        <h1 className="mt-2 font-serif text-3xl text-[var(--color-ink)] sm:text-5xl">
          How do you want to create your memories?
        </h1>
        <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-[var(--color-ink-muted)] sm:text-base">
          Choose how you and your friend will take your photos together.
        </p>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        {MODE_OPTIONS.map((opt) => {
          const isSelected = selectedMode === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onSelectMode(opt.id)}
              aria-pressed={isSelected}
              className={`group relative flex h-full flex-col justify-between border p-6 text-left transition-all duration-200 hover:-translate-y-0.5 sm:p-8 ${
                isSelected
                  ? 'border-[var(--color-ink)] bg-[var(--color-surface-subtle)] ring-1 ring-[var(--color-ink)]'
                  : 'border-[var(--color-hairline)] bg-[var(--color-surface-subtle)] hover:border-[var(--color-ink-muted)]'
              }`}
            >
              {isSelected && (
                <span
                  className="absolute right-4 top-4 flex h-6 w-6 items-center justify-center rounded-full bg-[var(--color-ink)] text-[var(--color-linen)]"
                  aria-label="Selected experience"
                >
                  <Check className="h-3.5 w-3.5" />
                </span>
              )}

              <div>
                {/* Icon Pair & Mode Label */}
                <div className="flex items-center gap-3">
                  <div
                    className={`flex h-12 w-12 items-center justify-center border transition-colors ${
                      isSelected
                        ? 'border-[var(--color-ink)] bg-[var(--color-ink)] text-[var(--color-linen)]'
                        : 'border-[var(--color-hairline)] bg-[var(--color-surface)] text-[var(--color-ink)]'
                    }`}
                  >
                    {opt.id === 'in-person' ? (
                      <Users className="h-5 w-5" />
                    ) : (
                      <Globe className="h-5 w-5" />
                    )}
                  </div>
                  <div className="flex flex-col">
                    <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-widest text-[var(--color-ink-muted)]">
                      {opt.id === 'in-person' ? (
                        <Camera className="h-3 w-3" />
                      ) : (
                        <Video className="h-3 w-3" />
                      )}
                      {opt.badge}
                    </span>
                    <h2 className="mt-0.5 font-serif text-2xl text-[var(--color-ink)] sm:text-3xl">
                      {opt.title}
                    </h2>
                  </div>
                </div>

                <p className="mt-4 text-sm leading-relaxed text-[var(--color-ink-muted)]">
                  {opt.description}
                </p>
              </div>

              <ul className="mt-6 space-y-1.5 border-t border-[var(--color-hairline)] pt-4 font-mono text-[11px] text-[var(--color-ink-muted)]">
                {opt.highlights.map((item) => (
                  <li key={item} className="flex items-center gap-2">
                    <span className="h-1 w-1 rounded-full bg-[var(--color-ink-muted)]" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-end border-t border-[var(--color-hairline)] pt-5">
        <button
          type="button"
          onClick={onContinue}
          disabled={!selectedMode}
          className="inline-flex h-12 items-center gap-2 rounded-full bg-[var(--color-ink)] px-8 text-sm font-medium text-[var(--color-linen)] transition-opacity hover:opacity-90 disabled:opacity-40"
        >
          <span>Continue</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
