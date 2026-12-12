import { Check } from 'lucide-react';

export interface WorkflowStep {
  id: string;
  label: string;
  shortLabel?: string;
}

/**
 * Single source of truth for the 6-stage collaborative DuetBooth workflow:
 * 1. Choose Number of Pictures
 * 2. Invite 1 Friend
 * 3. Join the Booth
 * 4. Take Photos Together
 * 5. Customize Templates
 * 6. Add Text (optional)
 */
export const COLLABORATIVE_STEPS: WorkflowStep[] = [
  { id: 'photos', label: 'Choose Photos', shortLabel: 'Photos' },
  { id: 'invite', label: 'Invite 1 Friend', shortLabel: 'Invite' },
  { id: 'join', label: 'Join Booth', shortLabel: 'Join' },
  { id: 'capture', label: 'Take Photos', shortLabel: 'Capture' },
  { id: 'template', label: 'Customize', shortLabel: 'Template' },
  { id: 'text', label: 'Add Text', shortLabel: 'Text' },
];

export const IN_PERSON_STEPS: WorkflowStep[] = [
  { id: 'photos', label: 'Choose Photos', shortLabel: 'Photos' },
  { id: 'capture-p1', label: 'Person 1', shortLabel: 'P1' },
  { id: 'capture-p2', label: 'Person 2', shortLabel: 'P2' },
  { id: 'template', label: 'Customize', shortLabel: 'Template' },
  { id: 'text', label: 'Add Text', shortLabel: 'Text' },
  { id: 'result', label: 'Download', shortLabel: 'Done' },
];

interface StepTrackerProps {
  steps: WorkflowStep[];
  currentStepId: string;
  allCompleted?: boolean;
}

export function StepTracker({
  steps,
  currentStepId,
  allCompleted = false,
}: StepTrackerProps) {
  const foundIndex = steps.findIndex((s) => s.id === currentStepId);
  const currentIndex = foundIndex >= 0 ? foundIndex : 0;
  const currentStep = steps[currentIndex];

  return (
    <div className="border-b border-[var(--color-hairline)] bg-[var(--color-surface-soft)]">
      <div className="mx-auto max-w-6xl px-4 py-3 sm:px-6 lg:px-8">
        {/* Desktop & Tablet: Clean 6-stage horizontal stepper with dedicated non-overlapping counter */}
        <div className="hidden items-center gap-6 md:flex">
          <nav
            aria-label="Photobooth workflow progress"
            className="min-w-0 flex-1"
          >
            <ol className="flex w-full items-center">
              {steps.map((step, idx) => {
                const isDone = allCompleted || idx < currentIndex;
                const isCurrent = !allCompleted && idx === currentIndex;
                const isLast = idx === steps.length - 1;

                return (
                  <li
                    key={step.id}
                    aria-current={isCurrent ? 'step' : undefined}
                    className={`flex min-w-0 items-center ${
                      isLast ? 'shrink-0' : 'flex-1'
                    }`}
                  >
                    <div className="flex shrink-0 items-center gap-2">
                      <span
                        className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-medium tabular-nums transition-colors duration-200 ${
                          isDone
                            ? 'bg-emerald-700 text-white'
                            : isCurrent
                            ? 'bg-[var(--color-ink)] text-[var(--color-linen)]'
                            : 'border border-[var(--color-hairline)] bg-[var(--color-surface)] text-[var(--color-ink-muted)]'
                        }`}
                      >
                        {isDone ? (
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          idx + 1
                        )}
                      </span>

                      <span
                        className={`whitespace-nowrap text-xs transition-colors duration-200 ${
                          isCurrent
                            ? 'font-semibold text-[var(--color-ink)]'
                            : isDone
                            ? 'font-medium text-[var(--color-ink)]'
                            : 'text-[var(--color-ink-muted)]'
                        }`}
                      >
                        <span className="lg:hidden">
                          {step.shortLabel ?? step.label}
                        </span>
                        <span className="hidden lg:inline">{step.label}</span>
                      </span>
                    </div>

                    {!isLast && (
                      <span
                        className={`mx-2.5 h-px min-w-[12px] flex-1 transition-colors duration-200 lg:mx-3 ${
                          isDone
                            ? 'bg-emerald-700/55'
                            : 'bg-[var(--color-hairline)]'
                        }`}
                        aria-hidden="true"
                      />
                    )}
                  </li>
                );
              })}
            </ol>
          </nav>

          <div className="shrink-0 border-l border-[var(--color-hairline)] pl-4">
            <span className="whitespace-nowrap font-mono text-xs font-medium tabular-nums text-[var(--color-ink-muted)]">
              Step {currentIndex + 1} of {steps.length}
            </span>
          </div>
        </div>

        {/* Mobile: Compact active-step header + 6-segment progress bar (no horizontal overflow) */}
        <div
          className="space-y-2.5 md:hidden"
          aria-label="Photobooth workflow progress"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2">
              <span
                className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-medium tabular-nums ${
                  allCompleted
                    ? 'bg-emerald-700 text-white'
                    : 'bg-[var(--color-ink)] text-[var(--color-linen)]'
                }`}
              >
                {allCompleted ? (
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  currentIndex + 1
                )}
              </span>
              <span className="truncate text-sm font-semibold text-[var(--color-ink)]">
                {currentStep?.label}
              </span>
            </div>
            <span className="shrink-0 font-mono text-xs tabular-nums text-[var(--color-ink-muted)]">
              Step {currentIndex + 1} of {steps.length}
            </span>
          </div>

          <div
            className="grid gap-1.5"
            style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}
            role="progressbar"
            aria-valuenow={currentIndex + 1}
            aria-valuemin={1}
            aria-valuemax={steps.length}
          >
            {steps.map((step, idx) => {
              const isDone = allCompleted || idx < currentIndex;
              const isCurrent = !allCompleted && idx === currentIndex;
              return (
                <div
                  key={step.id}
                  className={`h-1 rounded-full transition-colors duration-200 ${
                    isDone
                      ? 'bg-emerald-700'
                      : isCurrent
                      ? 'bg-[var(--color-ink)]'
                      : 'bg-[var(--color-hairline)]'
                  }`}
                />
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
