import { Check } from 'lucide-react';

export interface WorkflowStep {
  id: string;
  label: string;
}

export const CREATOR_STEPS: WorkflowStep[] = [
  { id: 'setup', label: 'Setup' },
  { id: 'capture', label: 'Take Photos' },
  { id: 'review', label: 'Review' },
  { id: 'invite', label: 'Invite Friend' },
  { id: 'result', label: 'Final Collage' },
];

export const GUEST_STEPS: WorkflowStep[] = [
  { id: 'join', label: 'Join Session' },
  { id: 'capture', label: 'Take Photos' },
  { id: 'review', label: 'Review' },
  { id: 'result', label: 'Final Collage' },
];

interface StepTrackerProps {
  steps: WorkflowStep[];
  currentStepId: string;
  hint?: string;
}

export function StepTracker({ steps, currentStepId, hint }: StepTrackerProps) {
  const currentIndex = Math.max(
    0,
    steps.findIndex((s) => s.id === currentStepId)
  );

  return (
    <div className="border-b border-[var(--color-hairline)] bg-white/50">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <nav aria-label="Photobooth progress">
          <ol className="flex flex-wrap items-center gap-x-2 gap-y-1.5 sm:gap-x-3">
            {steps.map((step, idx) => {
              const isDone = idx < currentIndex;
              const isCurrent = idx === currentIndex;

              return (
                <li key={step.id} className="flex items-center gap-2">
                  <span
                    className={`inline-flex h-5 w-5 items-center justify-center rounded-full font-mono text-[11px] transition-colors ${
                      isDone
                        ? 'bg-emerald-700 text-white'
                        : isCurrent
                        ? 'bg-[var(--color-ink)] text-[var(--color-linen)]'
                        : 'border border-[var(--color-hairline)] bg-white text-[var(--color-ink-muted)]'
                    }`}
                  >
                    {isDone ? <Check className="h-3 w-3" /> : idx + 1}
                  </span>
                  <span
                    className={`text-xs sm:text-sm ${
                      isCurrent
                        ? 'font-semibold text-[var(--color-ink)]'
                        : isDone
                        ? 'font-medium text-[var(--color-ink)]'
                        : 'text-[var(--color-ink-muted)]'
                    }`}
                  >
                    {step.label}
                  </span>
                  {idx < steps.length - 1 && (
                    <span
                      className="mx-0.5 hidden h-px w-4 bg-[var(--color-hairline)] sm:inline-block"
                      aria-hidden="true"
                    />
                  )}
                </li>
              );
            })}
          </ol>
        </nav>

        {hint && (
          <p className="text-xs text-[var(--color-ink-muted)] sm:text-right">{hint}</p>
        )}
      </div>
    </div>
  );
}
