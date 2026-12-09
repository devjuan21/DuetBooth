import { AlertTriangle } from 'lucide-react';

interface ConfirmLeaveDialogProps {
  open: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmLeaveDialog({
  open,
  onConfirm,
  onCancel,
}: ConfirmLeaveDialogProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="leave-dialog-title"
    >
      <div className="w-full max-w-md border border-[var(--color-ink)] bg-[var(--color-linen)] p-6">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
          <div>
            <h2
              id="leave-dialog-title"
              className="font-serif text-2xl text-[var(--color-ink)]"
            >
              Leave Camera Studio?
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--color-ink-muted)]">
              You have captured photos that have not been submitted yet. Leaving now will
              discard your unsaved frames.
            </p>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex h-10 items-center rounded-full border border-[var(--color-ink)] px-5 text-sm font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-stone-warm)]"
          >
            Stay in Booth
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="inline-flex h-10 items-center rounded-full bg-[var(--color-ink)] px-5 text-sm font-medium text-[var(--color-linen)] transition-opacity hover:opacity-90"
          >
            Discard &amp; Leave
          </button>
        </div>
      </div>
    </div>
  );
}
