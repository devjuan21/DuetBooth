import { Check } from 'lucide-react';

export interface WorkflowStep {
  id: string;
  label: string;
}

export const CREATOR_STEPS: WorkflowStep[] = [
  { id: 'mode', label: 'Experience' },
  { id: 'count', label: 'Photos' },
  { id: 'style', label: 'Style' },
  { id: 'capture', label: 'Take Photos' },
  { id: 'invite', label: 'Invite' },
  { id: 'template', label: 'Template' },
  { id: 'text', label: 'Text' },
  { id: 'result', label: 'Download' },
];

export const IN_PERSON_STEPS: WorkflowStep[] = [
  { id: 'mode', label: 'Experience' },
  { id: 'count', label: 'Photos' },
  { id: 'style', label: 'Style' },
  { id: 'capture-p1', label: 'Person 1' },
  { id: 'capture-p2', label: 'Person 2' },
  { id: 'template', label: 'Template' },
  { id: 'text', label: 'Text' },
  { id: 'result', label: 'Download' },
];

export const GUEST_STEPS: WorkflowStep[] = [
  { id: 'join', label: 'Join Session' },
  { id: 'capture', label: 'Take Photos' },
  { id: 'template', label: 'Customize Template' },
  { id: 'text', label: 'Add Text' },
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
  const currentStep = steps[currentIndex];
  const progressPercent = ((currentIndex + 1) / steps.length) * 100;

  return (
    <div className="border-b border-[var(--color-hairline)] bg-[var(--color-surface-soft)]">
      <div className="mx-auto max-w-6xl px-4 py-3 sm:px-6 lg:px-8">
        {/* Desktop & Tablet: Single-row horizontally aligned stepper */}
        <div className="hidden items-center justify-between gap-4 md:flex">
          <nav aria-label="Photobooth progress" className="min-w-0">
            <ol className="flex flex-nowrap items-center gap-1.5 lg:gap-2">
              {steps.map((step, idx) => {
                const isDone = idx < currentIndex;
                const isCurrent = idx === currentIndex;

                return (
                  <li
                    key={step.id}
                    aria-current={isCurrent ? 'step' : undefined}
                    className="flex shrink-0 items-center gap-1.5"
                  >
                    <span
                      className={`inline-flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full font-mono text-[11px] tabular-nums transition-colors duration-200 ${
                        isDone
                          ? 'bg-emerald-700 text-white'
                          : isCurrent
                          ? 'bg-[var(--color-ink)] text-[var(--color-linen)]'
                          : 'border border-[var(--color-hairline)] bg-[var(--color-surface)] text-[var(--color-ink-muted)]'
                      }`}
                    >
                      {isDone ? (
                        <Check className="h-3 w-3" aria-hidden="true" />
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
                      {step.label}
                    </span>
                    {idx < steps.length - 1 && (
                      <span
                        className={`h-px w-2.5 shrink-0 transition-colors duration-200 lg:w-3.5 ${
                          isDone ? 'bg-emerald-700/50' : 'bg-[var(--color-hairline)]'
                        }`}
                        aria-hidden="true"
                      />
                    )}
                  </li>
                );
              })}
            </ol>
          </nav>

          <div className="flex shrink-0 items-center gap-2 whitespace-nowrap text-right">
            <span className="font-mono text-[11px] font-medium tabular-nums text-[var(--color-ink)]">
              Step {currentIndex + 1} of {steps.length}
            </span>
            {hint && (
              <>
                <span
                  className="hidden h-3 w-px bg-[var(--color-hairline)] 2xl:inline-block"
                  aria-hidden="true"
                />
                <span className="hidden text-xs text-[var(--color-ink-muted)] 2xl:inline">
                  {hint}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Mobile: Compact active-step indicator + progress bar */}
        <div className="space-y-2 md:hidden" aria-label="Photobooth progress">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span className="inline-flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full bg-[var(--color-ink)] font-mono text-[11px] tabular-nums text-[var(--color-linen)]">
                {currentIndex + 1}
              </span>
              <span className="truncate text-sm font-semibold text-[var(--color-ink)]">
                {currentStep?.label}
              </span>
            </div>
            <span className="shrink-0 font-mono text-[11px] tabular-nums text-[var(--color-ink-muted)]">
              Step {currentIndex + 1} of {steps.length}
            </span>
          </div>

          <div
            className="h-1 w-full overflow-hidden rounded-full bg-[var(--color-hairline)]"
            role="progressbar"
            aria-valuenow={currentIndex + 1}
            aria-valuemin={1}
            aria-valuemax={steps.length}
          >
            <div
              className="h-full bg-[var(--color-ink)] transition-all duration-200"
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          {hint && (
            <p className="text-xs text-[var(--color-ink-muted)]">{hint}</p>
          )}
        </div>
      </div>
    </div>
  );
}
