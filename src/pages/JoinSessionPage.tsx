import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AlertCircle, ArrowRight, Clock, RefreshCw } from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';
import { GUEST_STEPS, StepTracker } from '../components/StepTracker';
import { ConfirmLeaveDialog } from '../components/ConfirmLeaveDialog';
import { useToast } from '../components/ToastProvider';
import { CameraBooth } from '../components/CameraBooth';
import { CollageResultView } from '../components/CollageResultView';
import { usePhotoboothSession } from '../hooks/usePhotoboothSession';
import {
  joinPhotoboothSession,
  updateParticipantStatus,
  uploadAndSubmitPhotos,
} from '../services/photoboothService';
import { getTemplateById } from '../templates/photoboothTemplates';
import type { CapturedPhoto } from '../types/photobooth';

export function JoinSessionPage() {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const {
    loading,
    errorCode,
    errorMessage,
    session,
    participants,
    photos,
    result,
    callerRole,
    signedUrls,
    connectionState,
    refresh,
    broadcastEvent,
  } = usePhotoboothSession(token);

  const [guestName, setGuestName] = useState('');
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [capturedCount, setCapturedCount] = useState(0);
  const [isReviewing, setIsReviewing] = useState(false);
  const [pendingLeaveTarget, setPendingLeaveTarget] = useState<string | null>(null);

  const creator = participants.find((p) => p.participant_role === 'creator');
  const guest = participants.find((p) => p.participant_role === 'guest');
  const bothSubmitted =
    creator?.status === 'submitted' && guest?.status === 'submitted';

  const readyNotifiedRef = useRef(false);

  useEffect(() => {
    if (session && connectionState === 'connected' && callerRole !== 'creator') {
      broadcastEvent('invitation_opened');
    }
  }, [session, connectionState, callerRole, broadcastEvent]);

  useEffect(() => {
    if (bothSubmitted && !readyNotifiedRef.current) {
      readyNotifiedRef.current = true;
      showToast('Your collaborative photobooth is ready!', 'success');
    }
  }, [bothSubmitted, showToast]);

  const hasUnsavedPhotos =
    callerRole === 'guest' &&
    guest?.status !== 'submitted' &&
    capturedCount > 0 &&
    !isSubmitting;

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

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    const trimmed = guestName.trim();
    if (!trimmed) {
      setJoinError('Please enter your display name.');
      return;
    }

    setJoinError(null);
    setJoining(true);
    try {
      await joinPhotoboothSession(token, trimmed);
      showToast('Joined session! Opening camera booth…', 'success');
      await refresh();
    } catch (err) {
      setJoinError(
        err instanceof Error ? err.message : 'Unable to join this session.'
      );
    } finally {
      setJoining(false);
    }
  };

  const handleConfirmPhotos = async (captured: CapturedPhoto[]) => {
    if (!session) return;
    setIsSubmitting(true);
    try {
      await uploadAndSubmitPhotos(
        session.id,
        session.invitation_token,
        'guest',
        captured.map((c) => c.blob)
      );
      showToast('Photos uploaded successfully.', 'success');
      if (creator?.status !== 'submitted') {
        showToast('Waiting for your friend to finish...', 'info');
      }
      await refresh();
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-dvh bg-[var(--color-linen)]">
        <Navbar variant="setup" />
        <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3">
          <RefreshCw className="h-6 w-6 animate-spin text-[var(--color-ink)]" />
          <p className="text-sm text-[var(--color-ink-muted)]">
            Validating invitation…
          </p>
        </div>
      </div>
    );
  }

  if (errorCode || !session) {
    return (
      <div className="min-h-dvh bg-[var(--color-linen)]">
        <Navbar variant="full" />
        <div className="mx-auto max-w-lg px-4 py-20 text-center">
          <AlertCircle className="mx-auto h-10 w-10 text-[var(--color-ink)]" />
          <h1 className="mt-4 font-serif text-3xl text-[var(--color-ink)]">
            {errorCode === 'SESSION_FULL'
              ? 'Session Already Full'
              : errorCode === 'EXPIRED'
              ? 'Invitation Expired'
              : errorCode === 'CANCELLED'
              ? 'Invitation Cancelled'
              : 'Invalid Invitation'}
          </h1>
          <p className="mt-2 text-base text-[var(--color-ink-muted)]">
            {errorMessage || 'This photobooth invitation is no longer available.'}
          </p>
          <Link
            to="/create"
            className="mt-6 inline-flex h-11 items-center rounded-full bg-[var(--color-ink)] px-6 text-sm font-medium text-[var(--color-linen)]"
          >
            Create Your Own Photobooth
          </Link>
        </div>
      </div>
    );
  }

  // Both participants finished -> show final shared collage
  if (bothSubmitted) {
    return (
      <div className="flex min-h-dvh flex-col bg-[var(--color-linen)]">
        <Navbar variant="result" />
        <StepTracker
          steps={GUEST_STEPS}
          currentStepId="result"
          hint="Download or share your collaborative strip"
        />
        <div className="flex-1">
          <CollageResultView
            session={session}
            participants={participants}
            photos={photos}
            result={result}
            signedUrls={signedUrls}
          />
        </div>
        <Footer />
      </div>
    );
  }

  // Guest already submitted, waiting on creator
  if (callerRole === 'guest' && guest?.status === 'submitted') {
    return (
      <div className="min-h-dvh bg-[var(--color-linen)] text-[var(--color-ink)]">
        <Navbar variant="waiting" />
        <StepTracker
          steps={GUEST_STEPS}
          currentStepId="review"
          hint={`Waiting for ${session.creator_name} to finish`}
        />
        <main className="mx-auto max-w-lg px-4 py-20 text-center">
          <Clock className="mx-auto h-9 w-9 animate-pulse text-[var(--color-ink)]" />
          <h1 className="mt-4 font-serif text-3xl text-[var(--color-ink)]">
            Waiting for {session.creator_name}…
          </h1>
          <p className="mt-2 text-sm text-[var(--color-ink-muted)]">
            Your {session.photo_count} photos are uploaded. Your shared collage will
            appear here automatically as soon as {session.creator_name} submits theirs.
          </p>
        </main>
      </div>
    );
  }

  // Guest already joined & authorized -> show CameraBooth
  if (callerRole === 'guest' && guest) {
    const stepId = isReviewing ? 'review' : 'capture';
    return (
      <div className="min-h-dvh bg-[var(--color-linen)]">
        <Navbar variant="camera" onGuardNavigation={handleGuardNavigation} />
        <StepTracker
          steps={GUEST_STEPS}
          currentStepId={stepId}
          hint={
            isReviewing
              ? 'Next: Submit your photos to generate the shared collage'
              : `Take ${session.photo_count} frames to match ${session.creator_name}`
          }
        />
        <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
          <CameraBooth
            photoCount={session.photo_count}
            participantName={guest.display_name}
            onCameraReady={() => {
              void updateParticipantStatus(
                session.invitation_token,
                'camera_ready',
                'guest_capturing'
              );
            }}
            onProgressChange={handleProgressChange}
            onConfirmPhotos={handleConfirmPhotos}
            isSubmitting={isSubmitting}
          />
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
      </div>
    );
  }

  // Welcome screen for User 2 before joining
  const template = getTemplateById(session.template_id);
  const creatorPhotos = photos.filter((p) => p.participant_id === creator?.id);

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--color-linen)] text-[var(--color-ink)]">
      <Navbar variant="setup" />
      <StepTracker
        steps={GUEST_STEPS}
        currentStepId="join"
        hint="Next: Enter your name and take your photos"
      />

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-8 lg:grid-cols-[1.05fr_0.95fr] lg:items-start">
          {/* Welcome & Name Form */}
          <div className="border border-[var(--color-hairline)] bg-white/80 p-6 sm:p-8">
            <p className="font-mono text-xs uppercase tracking-wider text-[var(--color-ink-muted)]">
              Photobooth Invitation
            </p>
            <h1 className="mt-2 font-serif text-4xl text-[var(--color-ink)]">
              {session.creator_name} invited you to take {session.photo_count} photos.
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[var(--color-ink-muted)]">
              Template: <strong>{template.name}</strong>. Once you take your{' '}
              {session.photo_count} pictures, both sets will automatically combine into one
              shared strip.
            </p>

            <form onSubmit={(e) => void handleJoin(e)} className="mt-7 space-y-4">
              <div>
                <label
                  htmlFor="guest-name"
                  className="mb-1.5 block text-sm font-medium text-[var(--color-ink)]"
                >
                  Your Display Name
                </label>
                <input
                  id="guest-name"
                  type="text"
                  required
                  maxLength={40}
                  placeholder="Enter your name (e.g., Juan)"
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  className="h-11 w-full border border-[var(--color-hairline)] bg-white px-3.5 text-base text-[var(--color-ink)] focus:border-[var(--color-ink)] focus:outline-none"
                />
              </div>

              {joinError && (
                <div
                  role="alert"
                  className="flex items-center gap-2 border border-red-300 bg-red-50 px-3.5 py-2.5 text-sm text-red-900"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{joinError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={joining}
                className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[var(--color-ink)] px-6 text-sm font-medium text-[var(--color-linen)] transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                <span>{joining ? 'Joining Session…' : 'Join & Open Camera'}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          </div>

          {/* Preview of User 1's submitted frames */}
          <div className="border border-[var(--color-hairline)] bg-white/60 p-6">
            <h2 className="font-serif text-2xl text-[var(--color-ink)]">
              {session.creator_name}&apos;s Frames
            </h2>
            <p className="mt-1 text-xs text-[var(--color-ink-muted)]">
              {creatorPhotos.length > 0
                ? 'Already captured and waiting for yours.'
                : `${session.creator_name} is still finishing their frames.`}
            </p>

            {creatorPhotos.length > 0 && (
              <div className="mt-4 grid grid-cols-2 gap-2.5">
                {creatorPhotos.map((photo) => {
                  const url = signedUrls[photo.photo_url];
                  return (
                    <div
                      key={photo.id}
                      className="aspect-[4/3] overflow-hidden border border-[var(--color-hairline)] bg-[var(--color-stone-warm)]"
                    >
                      {url ? (
                        <img
                          src={url}
                          alt={`${session.creator_name}'s frame ${photo.photo_order}`}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center font-mono text-xs text-[var(--color-ink-muted)]">
                          Frame {photo.photo_order}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
