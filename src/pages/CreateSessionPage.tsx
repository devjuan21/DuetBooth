import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';
import { CREATOR_STEPS, StepTracker } from '../components/StepTracker';
import { ConfirmLeaveDialog } from '../components/ConfirmLeaveDialog';
import { useToast } from '../components/ToastProvider';
import { CameraBooth } from '../components/CameraBooth';
import { PhotoStyleSelector } from '../components/PhotoStyleSelector';
import { saveSessionCustomization } from '../lib/sessionStorage';
import { isSupabaseConfigured } from '../lib/supabase';
import {
  createPhotoboothSession,
  uploadAndSubmitPhotos,
} from '../services/photoboothService';
import type { CapturedPhoto, PhotoCount, PhotoStyleId } from '../types/photobooth';

type CreateStep = 'count' | 'style' | 'capture';

export function CreateSessionPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [step, setStep] = useState<CreateStep>('count');
  const [displayName, setDisplayName] = useState('');
  const [photoCount, setPhotoCount] = useState<PhotoCount | null>(3);
  const [photoStyle, setPhotoStyle] = useState<PhotoStyleId>('free-style');
  const [capturedPhotos, setCapturedPhotos] = useState<CapturedPhoto[]>([]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [liveCaptureCount, setLiveCaptureCount] = useState(0);
  const [pendingLeaveTarget, setPendingLeaveTarget] = useState<string | null>(null);

  const hasUnsavedPhotos =
    (capturedPhotos.length > 0 || liveCaptureCount > 0) && !isSubmitting;

  const handleGuardNavigation = useCallback(
    (targetPath: string) => {
      if (step !== 'count' && hasUnsavedPhotos) {
        setPendingLeaveTarget(targetPath);
        return true;
      }
      return false;
    },
    [step, hasUnsavedPhotos]
  );

  const handleProgressChange = useCallback((count: number) => {
    setLiveCaptureCount(count);
  }, []);

  const handleStep1Submit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = displayName.trim();
    if (!trimmed) {
      setError('Please enter your display name.');
      return;
    }
    if (!photoCount) {
      setError('Please choose how many pictures to take.');
      return;
    }
    if (!isSupabaseConfigured) {
      setError(
        'Supabase is not configured. Please set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your .env file.'
      );
      return;
    }

    setError(null);
    if (capturedPhotos.length !== photoCount) {
      setCapturedPhotos([]);
    }
    setStep('style');
  };

  const handleConfirmPhotos = async (photos: CapturedPhoto[]) => {
    const trimmed = displayName.trim();
    if (!trimmed || !photoCount || photos.length !== photoCount) return;

    setCapturedPhotos(photos);
    setError(null);
    setIsSubmitting(true);
    try {
      const created = await createPhotoboothSession(
        trimmed,
        'classic-retro',
        photoCount,
        photoStyle
      );
      saveSessionCustomization(created.session.invitation_token, {
        arrangement: undefined,
      });
      await uploadAndSubmitPhotos(
        created.session.id,
        created.session.invitation_token,
        'creator',
        photos.map((c) => c.blob)
      );

      showToast('Photobooth created & photos uploaded!', 'success');
      navigate(`/session/${created.session.invitation_token}`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to create photobooth session.'
      );
      setIsSubmitting(false);
      throw err;
    }
  };

  const stepHint =
    step === 'count'
      ? 'Choose your photo count'
      : step === 'style'
      ? 'Optional camera layout'
      : `Capture ${photoCount} photos`;

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--color-linen)] text-[var(--color-ink)]">
      <Navbar
        variant={step === 'capture' ? 'camera' : 'setup'}
        onGuardNavigation={handleGuardNavigation}
      />
      <StepTracker steps={CREATOR_STEPS} currentStepId={step} hint={stepHint} />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6 lg:px-8">
        {!isSupabaseConfigured && (
          <div
            role="alert"
            className="mb-8 flex items-start gap-3 border border-[var(--color-warn-border)] bg-[var(--color-warn-bg)] p-4 text-sm text-[var(--color-warn-text)]"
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

        {/* STEP 1 — CHOOSE NUMBER OF PICTURES */}
        {step === 'count' && (
          <form
            onSubmit={handleStep1Submit}
            className="mx-auto max-w-2xl space-y-8 border border-[var(--color-hairline)] bg-[var(--color-surface-subtle)] p-6 sm:p-10"
          >
            <div>
              <p className="font-mono text-xs uppercase tracking-wider text-[var(--color-ink-muted)]">
                Step 1 · Setup
              </p>
              <h1 className="mt-1.5 font-serif text-4xl text-[var(--color-ink)] sm:text-5xl">
                Choose Number of Pictures
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-[var(--color-ink-muted)]">
                Enter your display name and choose how many frames each of you will take.
                You will invite your friend next, then customize your shared Polaroid
                template together.
              </p>
            </div>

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
                onChange={(e) => {
                  setDisplayName(e.target.value);
                  setError(null);
                }}
                className="h-11 w-full border border-[var(--color-hairline)] bg-[var(--color-surface)] px-3.5 text-base text-[var(--color-ink)] placeholder:text-[var(--color-ink-muted)]/60 focus:border-[var(--color-ink)] focus:outline-none"
              />
            </div>

            <div>
              <span className="mb-2.5 block text-sm font-medium text-[var(--color-ink)]">
                Pictures Per Person
              </span>
              <div className="grid gap-3 sm:grid-cols-3">
                {(
                  [
                    { count: 2, desc: '4 frames combined' },
                    { count: 3, desc: '6 frames combined' },
                    { count: 4, desc: '8 frames combined' },
                  ] as { count: PhotoCount; desc: string }[]
                ).map((item) => {
                  const selected = photoCount === item.count;
                  return (
                    <button
                      key={item.count}
                      type="button"
                      onClick={() => setPhotoCount(item.count)}
                      aria-pressed={selected}
                      className={`relative flex flex-col items-start border p-4 text-left transition-colors ${
                        selected
                          ? 'border-[var(--color-ink)] bg-[var(--color-ink)] text-[var(--color-linen)]'
                          : 'border-[var(--color-hairline)] bg-[var(--color-surface)] text-[var(--color-ink)] hover:border-[var(--color-ink)]'
                      }`}
                    >
                      <div className="flex w-full items-center justify-between">
                        <span className="font-serif text-2xl">{item.count} Photos</span>
                        {selected && <Check className="h-4 w-4" />}
                      </div>
                      <span
                        className={`mt-1 text-xs ${
                          selected
                            ? 'text-[var(--color-linen)]/80'
                            : 'text-[var(--color-ink-muted)]'
                        }`}
                      >
                        {item.desc}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-center gap-2 border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] px-4 py-3 text-sm text-[var(--color-danger-text)]"
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex items-center justify-end border-t border-[var(--color-hairline)] pt-5">
              <button
                type="submit"
                disabled={!displayName.trim() || !photoCount}
                className="inline-flex h-12 items-center gap-2 rounded-full bg-[var(--color-ink)] px-8 text-sm font-medium text-[var(--color-linen)] transition-opacity hover:opacity-90 disabled:opacity-40"
              >
                <span>Continue</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </form>
        )}

        {/* STEP 2 — CHOOSE PHOTO STYLE (OPTIONAL) */}
        {step === 'style' && photoCount && (
          <PhotoStyleSelector
            selectedStyle={photoStyle}
            photoCount={photoCount}
            onSelectStyle={(nextStyle) => {
              setPhotoStyle(nextStyle);
              if (nextStyle === 'guided-heart-pose' && photoCount !== 4) {
                setPhotoCount(4);
                setCapturedPhotos([]);
              }
            }}
            onBack={() => setStep('count')}
            onContinue={() => setStep('capture')}
            onSkip={() => {
              setPhotoStyle('free-style');
              setStep('capture');
            }}
          />
        )}

        {/* STEP 3 — TAKE PHOTOS */}
        {step === 'capture' && photoCount && (
          <div>
            <button
              type="button"
              onClick={() => setStep('style')}
              disabled={isSubmitting}
              className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] disabled:opacity-40"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Photo Style
            </button>

            {error && (
              <div
                role="alert"
                className="mb-6 flex items-center gap-2 border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] px-4 py-3 text-sm text-[var(--color-danger-text)]"
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <CameraBooth
              photoCount={photoCount}
              participantName={displayName.trim()}
              photoStyle={photoStyle}
              initialPhotos={capturedPhotos}
              confirmLabel="Save Photos & Invite Friend"
              onProgressChange={handleProgressChange}
              onConfirmPhotos={handleConfirmPhotos}
              isSubmitting={isSubmitting}
            />
          </div>
        )}
      </main>

      <ConfirmLeaveDialog
        open={pendingLeaveTarget !== null}
        onCancel={() => setPendingLeaveTarget(null)}
        onConfirm={() => {
          const target = pendingLeaveTarget;
          setPendingLeaveTarget(null);
          if (target) navigate(target);
        }}
      />

      <Footer />
    </div>
  );
}
