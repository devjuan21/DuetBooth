import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, ArrowRight } from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';
import { CREATOR_STEPS, StepTracker } from '../components/StepTracker';
import { ConfirmLeaveDialog } from '../components/ConfirmLeaveDialog';
import { useToast } from '../components/ToastProvider';
import { TemplatePreviewCard } from '../components/TemplatePreviewCard';
import { CameraBooth } from '../components/CameraBooth';
import { isSupabaseConfigured } from '../lib/supabase';
import {
  createPhotoboothSession,
  updateParticipantStatus,
  uploadAndSubmitPhotos,
} from '../services/photoboothService';
import { PHOTOBOOTH_TEMPLATES } from '../templates/photoboothTemplates';
import type {
  CapturedPhoto,
  PhotoCount,
  PhotoboothSession,
  TemplateId,
} from '../types/photobooth';

export function CreateSessionPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [step, setStep] = useState<'setup' | 'capture'>('setup');
  const [displayName, setDisplayName] = useState('');
  const [templateId, setTemplateId] = useState<TemplateId>('classic-retro');
  const [photoCount, setPhotoCount] = useState<PhotoCount>(3);

  const [isCreating, setIsCreating] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [session, setSession] = useState<PhotoboothSession | null>(null);

  const [capturedCount, setCapturedCount] = useState(0);
  const [isReviewing, setIsReviewing] = useState(false);
  const [pendingLeaveTarget, setPendingLeaveTarget] = useState<string | null>(null);

  const hasUnsavedPhotos = step === 'capture' && capturedCount > 0 && !isSubmitting;

  const handleGuardNavigation = useCallback(
    (targetPath: string) => {
      if (hasUnsavedPhotos) {
        setPendingLeaveTarget(targetPath);
        return true;
      }
      return false;
    },
    [hasUnsavedPhotos]
  );

  const handleProgressChange = useCallback((count: number, reviewing: boolean) => {
    setCapturedCount(count);
    setIsReviewing(reviewing);
  }, []);

  const handleStartSession = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = displayName.trim();
    if (!trimmed) {
      setError('Please enter your display name.');
      return;
    }

    if (!isSupabaseConfigured) {
      setError(
        'Supabase is not configured. Please set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your .env file.'
      );
      return;
    }

    setError(null);
    setIsCreating(true);
    try {
      const created = await createPhotoboothSession(trimmed, templateId, photoCount);
      setSession(created.session);
      setStep('capture');
      showToast('Photobooth created successfully.', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create session.');
    } finally {
      setIsCreating(false);
    }
  };

  const handleConfirmPhotos = async (captured: CapturedPhoto[]) => {
    if (!session) return;
    setIsSubmitting(true);
    try {
      await uploadAndSubmitPhotos(
        session.id,
        session.invitation_token,
        'creator',
        captured.map((c) => c.blob)
      );
      showToast('Photos uploaded successfully.', 'success');
      navigate(`/session/${session.invitation_token}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const currentStepId =
    step === 'setup' ? 'setup' : isReviewing ? 'review' : 'capture';

  const stepHint =
    step === 'setup'
      ? 'Next: Take your photos in the camera booth'
      : isReviewing
      ? 'Next: Submit photos to get your invitation link'
      : `Capture ${photoCount} frames — then review & submit`;

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--color-linen)] text-[var(--color-ink)]">
      <Navbar
        variant={step === 'setup' ? 'setup' : 'camera'}
        onGuardNavigation={handleGuardNavigation}
      />
      <StepTracker steps={CREATOR_STEPS} currentStepId={currentStepId} hint={stepHint} />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6 lg:px-8">
        {!isSupabaseConfigured && (
          <div
            role="alert"
            className="mb-8 flex items-start gap-3 border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-semibold">Supabase environment variables required</p>
              <p className="mt-1">
                Copy <code>.env.example</code> to <code>.env</code>, add your Supabase
                project URL and anon key, and run{' '}
                <code>supabase/migrations/001_photobooth_schema.sql</code> in your
                Supabase SQL editor.
              </p>
            </div>
          </div>
        )}

        {step === 'setup' ? (
          <form onSubmit={(e) => void handleStartSession(e)} className="space-y-10">
            <div className="max-w-2xl">
              <h1 className="font-serif text-4xl text-[var(--color-ink)] sm:text-5xl">
                Create a Photobooth
              </h1>
              <p className="mt-2 text-base text-[var(--color-ink-muted)]">
                Set your display name, choose a strip template, and pick how many frames
                each of you will take.
              </p>
            </div>

            {/* Name & Photo Count */}
            <div className="grid gap-6 border border-[var(--color-hairline)] bg-white/70 p-6 md:grid-cols-2">
              <div>
                <label
                  htmlFor="creator-name"
                  className="mb-2 block text-sm font-medium text-[var(--color-ink)]"
                >
                  Your Display Name
                </label>
                <input
                  id="creator-name"
                  type="text"
                  required
                  maxLength={40}
                  placeholder="Enter your name (e.g., Juan)"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="h-11 w-full border border-[var(--color-hairline)] bg-white px-3.5 text-base text-[var(--color-ink)] placeholder:text-[var(--color-ink-muted)]/60 focus:border-[var(--color-ink)] focus:outline-none"
                />
              </div>

              <div>
                <span className="mb-2 block text-sm font-medium text-[var(--color-ink)]">
                  Number of Pictures (per person)
                </span>
                <div className="grid grid-cols-3 gap-2.5">
                  {([2, 3, 4] as PhotoCount[]).map((count) => (
                    <button
                      key={count}
                      type="button"
                      onClick={() => setPhotoCount(count)}
                      className={`h-11 border text-sm font-medium transition-colors ${
                        photoCount === count
                          ? 'border-[var(--color-ink)] bg-[var(--color-ink)] text-[var(--color-linen)]'
                          : 'border-[var(--color-hairline)] bg-white text-[var(--color-ink)] hover:border-[var(--color-ink)]'
                      }`}
                    >
                      {count} Photos
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Template Picker */}
            <div>
              <h2 className="font-serif text-2xl text-[var(--color-ink)]">
                Choose a Template
              </h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {PHOTOBOOTH_TEMPLATES.map((tpl) => (
                  <TemplatePreviewCard
                    key={tpl.id}
                    template={tpl}
                    selected={templateId === tpl.id}
                    onSelect={() => setTemplateId(tpl.id)}
                  />
                ))}
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-center gap-2 border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900"
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex items-center justify-end border-t border-[var(--color-hairline)] pt-6">
              <button
                type="submit"
                disabled={isCreating}
                className="inline-flex h-12 items-center gap-2 rounded-full bg-[var(--color-ink)] px-8 text-sm font-medium text-[var(--color-linen)] transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                <span>{isCreating ? 'Creating Session…' : 'Continue to Camera'}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </form>
        ) : session ? (
          <div>
            <button
              type="button"
              onClick={() => {
                if (!handleGuardNavigation('__setup__')) {
                  setStep('setup');
                }
              }}
              className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Setup
            </button>

            <CameraBooth
              photoCount={session.photo_count}
              participantName={session.creator_name}
              onCameraReady={() => {
                void updateParticipantStatus(session.invitation_token, 'camera_ready');
              }}
              onProgressChange={handleProgressChange}
              onConfirmPhotos={handleConfirmPhotos}
              isSubmitting={isSubmitting}
            />
          </div>
        ) : null}
      </main>

      <ConfirmLeaveDialog
        open={pendingLeaveTarget !== null}
        onCancel={() => setPendingLeaveTarget(null)}
        onConfirm={() => {
          const target = pendingLeaveTarget;
          setPendingLeaveTarget(null);
          if (target === '__setup__') {
            setCapturedCount(0);
            setIsReviewing(false);
            setStep('setup');
          } else if (target) {
            navigate(target);
          }
        }}
      />

      <Footer />
    </div>
  );
}
