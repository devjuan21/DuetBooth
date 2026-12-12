import { useCallback, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, ArrowRight, Check, Video } from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';
import {
  CREATOR_STEPS,
  IN_PERSON_STEPS,
  StepTracker,
} from '../components/StepTracker';
import { ConfirmLeaveDialog } from '../components/ConfirmLeaveDialog';
import { useToast } from '../components/ToastProvider';
import { BoothModeSelector } from '../components/BoothModeSelector';
import { CameraBooth } from '../components/CameraBooth';
import {
  CollageResultView,
  type CollaborativeStudioStage,
} from '../components/CollageResultView';
import { PhotoStyleSelector } from '../components/PhotoStyleSelector';
import {
  getSavedBoothMode,
  getSavedPhotoCount,
  getSavedPhotoStyle,
  saveBoothMode,
  savePhotoCount,
  savePhotoStyle,
  saveSessionCustomization,
} from '../lib/sessionStorage';
import { isSupabaseConfigured } from '../lib/supabase';
import {
  createPhotoboothSession,
  uploadAndSubmitPhotos,
} from '../services/photoboothService';
import {
  isHeartGuideAvailable,
  isHeartGuideStyle,
  sanitizePhotoStyleForCount,
} from '../templates/heartLayout';
import type {
  BoothMode,
  CapturedPhoto,
  PhotoCount,
  PhotoStyleId,
  PhotoboothParticipant,
  PhotoboothPhoto,
  PhotoboothSession,
} from '../types/photobooth';

type CreateStep =
  | 'mode'
  | 'count'
  | 'style'
  | 'capture'
  | 'capture-p1'
  | 'capture-p2'
  | 'template'
  | 'text'
  | 'result';

export function CreateSessionPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [boothMode, setBoothMode] = useState<BoothMode | null>(
    () => getSavedBoothMode()
  );
  const [step, setStep] = useState<CreateStep>('mode');
  const [displayName, setDisplayName] = useState('');
  const [partnerName, setPartnerName] = useState('');
  const [photoCount, setPhotoCount] = useState<PhotoCount | null>(() =>
    getSavedPhotoCount()
  );
  const [photoStyle, setPhotoStyle] = useState<PhotoStyleId>(() =>
    sanitizePhotoStyleForCount(getSavedPhotoStyle(), getSavedPhotoCount())
  );
  const [capturedPhotos, setCapturedPhotos] = useState<CapturedPhoto[]>([]);
  const [partnerPhotos, setPartnerPhotos] = useState<CapturedPhoto[]>([]);
  const [localSessionToken] = useState(
    () => `inperson-${Date.now().toString(36)}`
  );

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [liveCaptureCount, setLiveCaptureCount] = useState(0);
  const [pendingLeaveTarget, setPendingLeaveTarget] = useState<string | null>(null);

  const isInPerson = boothMode === 'in-person';
  const activeSteps = isInPerson ? IN_PERSON_STEPS : CREATOR_STEPS;
  const isCaptureStep =
    step === 'capture' || step === 'capture-p1' || step === 'capture-p2';
  const isStudioStep = step === 'template' || step === 'text' || step === 'result';

  const hasUnsavedPhotos =
    (capturedPhotos.length > 0 ||
      partnerPhotos.length > 0 ||
      liveCaptureCount > 0) &&
    !isSubmitting &&
    step !== 'result';

  const handleGuardNavigation = useCallback(
    (targetPath: string) => {
      if (step !== 'mode' && step !== 'count' && hasUnsavedPhotos) {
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

  const handleSelectMode = (mode: BoothMode) => {
    setBoothMode(mode);
    saveBoothMode(mode);
    setError(null);
  };

  const handleSelectPhotoCount = (nextCount: PhotoCount) => {
    setPhotoCount(nextCount);
    savePhotoCount(nextCount);
    if (isHeartGuideStyle(photoStyle) && !isHeartGuideAvailable(nextCount)) {
      setPhotoStyle('free-style');
      savePhotoStyle('free-style');
      showToast(
        'Heart Guide is available only for 2 or 3 photos per person. A standard template has been selected.',
        'info'
      );
    }
    setCapturedPhotos((prev) =>
      prev.length > nextCount ? prev.slice(0, nextCount) : prev
    );
    setPartnerPhotos((prev) =>
      prev.length > nextCount ? prev.slice(0, nextCount) : prev
    );
  };

  const handleStep1Submit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = displayName.trim();
    if (!trimmed) {
      setError('Please enter your display name.');
      return;
    }
    if (isInPerson && !partnerName.trim()) {
      setError("Please enter your friend's display name.");
      return;
    }
    if (!photoCount) {
      setError('Please choose how many pictures to take.');
      return;
    }
    if (!isInPerson && !isSupabaseConfigured) {
      setError(
        'Supabase is not configured. Please set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your .env file.'
      );
      return;
    }

    setError(null);
    const safeStyle = sanitizePhotoStyleForCount(photoStyle, photoCount);
    if (safeStyle !== photoStyle) {
      setPhotoStyle(safeStyle);
    }
    setStep('style');
  };

  // ONLINE MODE (LIVE WEBRTC): create live session immediately and enter dual-camera studio
  const handleLaunchLiveBooth = async () => {
    const trimmed = displayName.trim();
    if (!trimmed || !photoCount || isSubmitting) return;

    const safeStyle = sanitizePhotoStyleForCount(photoStyle, photoCount);
    setError(null);
    setIsSubmitting(true);
    try {
      const created = await createPhotoboothSession(
        trimmed,
        'classic-retro',
        photoCount,
        safeStyle,
        'live'
      );
      saveSessionCustomization(created.session.invitation_token, {
        arrangement: undefined,
      });
      showToast('Live 2-camera booth created! Invite your friend to join.', 'success');
      navigate(`/session/${created.session.invitation_token}`);
    } catch (err) {
      setIsSubmitting(false);
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to launch live photobooth. Please check your connection.'
      );
    }
  };

  // ONLINE MODE (ASYNC): create remote session, upload photos, navigate to Waiting Room
  const handleConfirmOnlinePhotos = async (photos: CapturedPhoto[]) => {
    const trimmed = displayName.trim();
    if (!trimmed || !photoCount || photos.length !== photoCount) return;

    const safeStyle = sanitizePhotoStyleForCount(photoStyle, photoCount);
    setCapturedPhotos(photos);
    setError(null);
    setIsSubmitting(true);
    try {
      const created = await createPhotoboothSession(
        trimmed,
        'classic-retro',
        photoCount,
        safeStyle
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
      setIsSubmitting(false);
      throw err;
    }
  };

  // IN-PERSON MODE: Person 1 finishes -> hand off camera to Person 2
  const handleConfirmPerson1Photos = (photos: CapturedPhoto[]) => {
    if (!photoCount || photos.length !== photoCount) return;
    setCapturedPhotos(photos);
    showToast(
      `${displayName.trim()}'s photos saved! Now it's ${partnerName.trim()}'s turn.`,
      'success'
    );
    setStep('capture-p2');
  };

  // IN-PERSON MODE: Person 2 finishes -> unlock shared CollageResultView directly
  const handleConfirmPerson2Photos = (photos: CapturedPhoto[]) => {
    if (!photoCount || photos.length !== photoCount) return;
    setPartnerPhotos(photos);
    showToast('Both sets captured! Customize your shared template.', 'success');
    setStep('template');
  };

  // Build synthetic local session objects for In-Person mode so CollageResultView is 100% reused
  const localStudioData = useMemo(() => {
    if (!isInPerson || !photoCount) return null;
    const nowIso = new Date().toISOString();
    const safeStyle = sanitizePhotoStyleForCount(photoStyle, photoCount);

    const session: PhotoboothSession = {
      id: localSessionToken,
      invitation_token: localSessionToken,
      creator_name: displayName.trim() || 'Person 1',
      template_id: 'classic-retro',
      photo_count: photoCount,
      photo_style: safeStyle,
      status: 'completed',
      created_at: nowIso,
      expires_at: nowIso,
      completed_at: nowIso,
    };

    const participants: PhotoboothParticipant[] = [
      {
        id: 'local-creator',
        session_id: localSessionToken,
        display_name: displayName.trim() || 'Person 1',
        participant_role: 'creator',
        status: 'submitted',
        joined_at: nowIso,
        submitted_at: nowIso,
      },
      {
        id: 'local-guest',
        session_id: localSessionToken,
        display_name: partnerName.trim() || 'Person 2',
        participant_role: 'guest',
        status: 'submitted',
        joined_at: nowIso,
        submitted_at: nowIso,
      },
    ];

    const photos: PhotoboothPhoto[] = [
      ...capturedPhotos.map((p, idx) => ({
        id: p.id,
        session_id: localSessionToken,
        participant_id: 'local-creator',
        photo_url: `local-c-${idx}`,
        photo_order: idx + 1,
        created_at: nowIso,
      })),
      ...partnerPhotos.map((p, idx) => ({
        id: p.id,
        session_id: localSessionToken,
        participant_id: 'local-guest',
        photo_url: `local-g-${idx}`,
        photo_order: idx + 1,
        created_at: nowIso,
      })),
    ];

    const signedUrls: Record<string, string> = {};
    capturedPhotos.forEach((p, idx) => {
      signedUrls[`local-c-${idx}`] = p.dataUrl;
    });
    partnerPhotos.forEach((p, idx) => {
      signedUrls[`local-g-${idx}`] = p.dataUrl;
    });

    return { session, participants, photos, signedUrls };
  }, [
    isInPerson,
    photoCount,
    photoStyle,
    localSessionToken,
    displayName,
    partnerName,
    capturedPhotos,
    partnerPhotos,
  ]);

  const stepHint =
    step === 'mode'
      ? 'In-person or remote'
      : step === 'count'
      ? 'Choose your photo count'
      : step === 'style'
      ? 'Optional camera layout'
      : step === 'capture-p1'
      ? `${displayName.trim() || 'Person 1'} · ${photoCount} photos`
      : step === 'capture-p2'
      ? `${partnerName.trim() || 'Person 2'} · ${photoCount} photos`
      : step === 'capture'
      ? `Capture ${photoCount} photos`
      : step === 'template'
      ? 'Customize your layout & theme'
      : step === 'text'
      ? 'Add optional text'
      : 'Preview & download';

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--color-linen)] text-[var(--color-ink)]">
      <Navbar
        variant={
          isCaptureStep
            ? 'camera'
            : step === 'result'
            ? 'result'
            : 'setup'
        }
        onGuardNavigation={handleGuardNavigation}
      />
      <StepTracker steps={activeSteps} currentStepId={step} hint={stepHint} />

      {isStudioStep && isInPerson && localStudioData ? (
        <div className="flex-1">
          <CollageResultView
            session={localStudioData.session}
            participants={localStudioData.participants}
            photos={localStudioData.photos}
            result={null}
            signedUrls={localStudioData.signedUrls}
            isLocalSession
            stage={step as CollaborativeStudioStage}
            onStageChange={(nextStage) => setStep(nextStage)}
          />
        </div>
      ) : (
        <main
          className={`mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6 lg:px-8 ${
            isCaptureStep ? 'py-3 sm:py-5' : 'py-10'
          }`}
        >
          {!isInPerson && !isSupabaseConfigured && step !== 'mode' && (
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

          {/* STEP 0 — CHOOSE EXPERIENCE (IN PERSON vs ONLINE) */}
          {step === 'mode' && (
            <BoothModeSelector
              selectedMode={boothMode}
              onSelectMode={handleSelectMode}
              onContinue={() => {
                if (boothMode) setStep('count');
              }}
            />
          )}

          {/* STEP 1 — CHOOSE NUMBER OF PICTURES */}
          {step === 'count' && (
            <form
              onSubmit={handleStep1Submit}
              className="mx-auto max-w-2xl space-y-8 border border-[var(--color-hairline)] bg-[var(--color-surface-subtle)] p-6 sm:p-10"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <p className="font-mono text-xs uppercase tracking-wider text-[var(--color-ink-muted)]">
                    Step 1 · {isInPerson ? 'In Person' : 'Remote Online'}
                  </p>
                  <button
                    type="button"
                    onClick={() => setStep('mode')}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>Change Experience</span>
                  </button>
                </div>
                <h1 className="mt-1 font-serif text-3xl text-[var(--color-ink)] sm:text-4xl">
                  Choose Number of Pictures
                </h1>
                <p className="mt-2 text-sm text-[var(--color-ink-muted)]">
                  Choose how many photos each of you will take. Your photos will be
                  combined into one shared composition.
                </p>
              </div>

              <div className={isInPerson ? 'grid gap-4 sm:grid-cols-2' : ''}>
                <div>
                  <label
                    htmlFor="creator-name"
                    className="mb-2 block text-sm font-medium text-[var(--color-ink)]"
                  >
                    {isInPerson ? 'Person 1 Name' : 'Your Display Name'}
                  </label>
                  <input
                    id="creator-name"
                    type="text"
                    required
                    maxLength={40}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Enter your name (e.g., Juan)"
                    className="h-12 w-full border border-[var(--color-hairline)] bg-[var(--color-surface)] px-4 text-base text-[var(--color-ink)] placeholder:text-[var(--color-ink-muted)]/60 focus:border-[var(--color-ink)] focus:outline-none"
                  />
                </div>

                {isInPerson && (
                  <div>
                    <label
                      htmlFor="partner-name"
                      className="mb-2 block text-sm font-medium text-[var(--color-ink)]"
                    >
                      Person 2 Name
                    </label>
                    <input
                      id="partner-name"
                      type="text"
                      required
                      maxLength={40}
                      value={partnerName}
                      onChange={(e) => setPartnerName(e.target.value)}
                      placeholder="Enter friend's name (e.g., Juan)"
                      className="h-12 w-full border border-[var(--color-hairline)] bg-[var(--color-surface)] px-4 text-base text-[var(--color-ink)] placeholder:text-[var(--color-ink-muted)]/60 focus:border-[var(--color-ink)] focus:outline-none"
                    />
                  </div>
                )}
              </div>

              <div>
                <div className="mb-2.5 flex items-baseline justify-between">
                  <span className="text-sm font-medium text-[var(--color-ink)]">
                    Pictures per participant
                  </span>
                  {photoCount && (
                    <span className="font-mono text-xs text-[var(--color-ink-muted)]">
                      Selected: {photoCount} each ({photoCount * 2} total)
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-3">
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
                        onClick={() => handleSelectPhotoCount(item.count)}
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

              <div className="flex items-center justify-between border-t border-[var(--color-hairline)] pt-5">
                <button
                  type="button"
                  onClick={() => setStep('mode')}
                  className="inline-flex h-11 items-center gap-1.5 rounded-full border border-[var(--color-hairline)] px-5 text-sm font-medium text-[var(--color-ink)] transition-colors hover:border-[var(--color-ink)]"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>Back</span>
                </button>

                <button
                  type="submit"
                  disabled={
                    !displayName.trim() ||
                    (isInPerson && !partnerName.trim()) ||
                    !photoCount
                  }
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
                const safe = sanitizePhotoStyleForCount(nextStyle, photoCount);
                setPhotoStyle(safe);
                savePhotoStyle(safe);
              }}
              onBack={() => setStep('count')}
              onContinue={() => setStep(isInPerson ? 'capture-p1' : 'capture')}
              onSkip={() => {
                setPhotoStyle('free-style');
                savePhotoStyle('free-style');
                setStep(isInPerson ? 'capture-p1' : 'capture');
              }}
            />
          )}

          {/* STEP 3 (ONLINE) — TAKE PHOTOS & INVITE (OR LAUNCH LIVE WEBRTC BOOTH) */}
          {step === 'capture' && photoCount && (
            <div>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setStep('style')}
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] disabled:opacity-40 sm:text-sm"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back to Photo Style
                </button>

                <button
                  type="button"
                  onClick={() => void handleLaunchLiveBooth()}
                  disabled={isSubmitting}
                  className="inline-flex h-10 items-center gap-2 rounded-full bg-[var(--color-ink)] px-5 text-xs font-medium text-[var(--color-linen)] transition-opacity hover:opacity-90 disabled:opacity-40 sm:text-sm"
                >
                  <Video className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {isSubmitting
                      ? 'Launching Live Booth…'
                      : 'Launch Live 2-Camera Booth (WebRTC)'}
                  </span>
                </button>
              </div>

              <CameraBooth
                key="online-creator"
                photoCount={photoCount}
                participantName={displayName.trim()}
                photoStyle={photoStyle}
                participantRole="creator"
                initialPhotos={capturedPhotos}
                confirmLabel={
                  photoStyle === 'together-heart'
                    ? 'Submit My Half & Invite Friend'
                    : 'Save Photos & Invite Friend'
                }
                onProgressChange={handleProgressChange}
                onConfirmPhotos={handleConfirmOnlinePhotos}
                isSubmitting={isSubmitting}
              />
            </div>
          )}

          {/* STEP 3 (IN PERSON) — PARTICIPANT 1 CAMERA */}
          {step === 'capture-p1' && photoCount && (
            <div>
              <div className="mb-2">
                <button
                  type="button"
                  onClick={() => setStep('style')}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] sm:text-sm"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back to Photo Style
                </button>
              </div>

              <CameraBooth
                key="in-person-p1"
                photoCount={photoCount}
                participantName={displayName.trim()}
                photoStyle={photoStyle}
                participantRole="creator"
                initialPhotos={capturedPhotos}
                confirmLabel={`Next: ${partnerName.trim()}'s Turn`}
                onProgressChange={handleProgressChange}
                onConfirmPhotos={handleConfirmPerson1Photos}
              />
            </div>
          )}

          {/* STEP 4 (IN PERSON) — PARTICIPANT 2 CAMERA */}
          {step === 'capture-p2' && photoCount && (
            <div>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setStep('capture-p1')}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] sm:text-sm"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back to {displayName.trim()}&apos;s Photos
                </button>
                <span className="font-mono text-xs text-[var(--color-ink-muted)]">
                  Pass device to {partnerName.trim()}
                </span>
              </div>

              <CameraBooth
                key="in-person-p2"
                photoCount={photoCount}
                participantName={partnerName.trim()}
                photoStyle={photoStyle}
                participantRole="guest"
                initialPhotos={partnerPhotos}
                confirmLabel="Combine & Customize Template"
                onProgressChange={handleProgressChange}
                onConfirmPhotos={handleConfirmPerson2Photos}
              />
            </div>
          )}
        </main>
      )}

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
