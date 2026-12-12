import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertCircle, ArrowRight, RefreshCw, Video } from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';
import { COLLABORATIVE_STEPS, StepTracker } from '../components/StepTracker';
import { useToast } from '../components/ToastProvider';
import { CollageResultView } from '../components/CollageResultView';
import { LivePhotoboothStudio } from '../components/LivePhotoboothStudio';
import { usePhotoboothSession } from '../hooks/usePhotoboothSession';
import { joinPhotoboothSession } from '../services/photoboothService';
import { getPhotoStyleById } from '../templates/photoStyles';

export function JoinSessionPage() {
  const { token } = useParams<{ token: string }>();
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
    callerId,
    signedUrls,
    connectionState,
    peerOnline,
    peerDisconnected,
    serverClockOffsetMs,
    refresh,
    broadcastEvent,
    remoteCustomizationPatch,
    liveCaptureBroadcast,
    captureFeedbackEvent,
  } = usePhotoboothSession(token);

  const [guestName, setGuestName] = useState('');
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [studioStage, setStudioStage] = useState<'template' | 'text' | 'result'>(
    'template'
  );

  const creator = participants.find((p) => p.participant_role === 'creator');
  const guest = participants.find((p) => p.participant_role === 'guest');
  const bothSubmitted =
    creator?.status === 'submitted' && guest?.status === 'submitted';
  const bothCamerasReady = Boolean(
    creator?.camera_ready && guest?.camera_ready
  );

  const readyNotifiedRef = useRef(false);

  useEffect(() => {
    if (session && connectionState === 'connected' && callerRole !== 'creator') {
      broadcastEvent('invitation_opened');
    }
  }, [session, connectionState, callerRole, broadcastEvent]);

  useEffect(() => {
    if (bothSubmitted && !readyNotifiedRef.current) {
      readyNotifiedRef.current = true;
      showToast('Both sets are in! Customize your Polaroid template together.', 'success');
    }
  }, [bothSubmitted, showToast]);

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
      const joined = await joinPhotoboothSession(token, trimmed);
      // Immediately notify host over Realtime Broadcast after DB persistence succeeds
      broadcastEvent('participant_joined', {
        participantId: joined.participantId,
        role: 'guest',
        ts: Date.now(),
      });
      showToast('Joined live booth! Connecting cameras…', 'success');
      await refresh();
    } catch (err) {
      setJoinError(
        err instanceof Error ? err.message : 'Unable to join this session.'
      );
    } finally {
      setJoining(false);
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

  // Both participants completed live captures -> Customize Template -> Add Text -> Final Collage
  if (bothSubmitted) {
    return (
      <div className="flex min-h-dvh flex-col bg-[var(--color-linen)]">
        <Navbar variant={studioStage === 'result' ? 'result' : 'waiting'} />
        <StepTracker
          steps={COLLABORATIVE_STEPS}
          currentStepId={studioStage === 'template' ? 'template' : 'text'}
          allCompleted={studioStage === 'result'}
        />
        <div className="flex-1">
          <CollageResultView
            session={session}
            participants={participants}
            photos={photos}
            result={result}
            signedUrls={signedUrls}
            callerId={callerId}
            broadcastEvent={broadcastEvent}
            remoteCustomizationPatch={remoteCustomizationPatch}
            stage={studioStage}
            onStageChange={setStudioStage}
          />
        </div>
        <Footer />
      </div>
    );
  }

  // Guest joined -> Live 2-Camera Collaborative Booth
  if (callerRole === 'guest' && guest && callerId) {
    return (
      <div className="flex min-h-dvh flex-col bg-[var(--color-linen)] text-[var(--color-ink)]">
        <Navbar variant="camera" />
        <StepTracker
          steps={COLLABORATIVE_STEPS}
          currentStepId={bothCamerasReady ? 'capture' : 'join'}
        />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 sm:px-6 lg:px-8">
          <LivePhotoboothStudio
            session={session}
            participants={participants}
            photos={photos}
            signedUrls={signedUrls}
            callerRole="guest"
            callerId={callerId}
            connectionState={connectionState}
            peerOnline={peerOnline}
            peerDisconnected={peerDisconnected}
            serverClockOffsetMs={serverClockOffsetMs}
            refresh={refresh}
            broadcastEvent={broadcastEvent}
            liveCaptureBroadcast={liveCaptureBroadcast}
            captureFeedbackEvent={captureFeedbackEvent}
          />
        </main>
        <Footer />
      </div>
    );
  }

  // Welcome screen for Invited Friend before entering the Live Booth
  return (
    <div className="flex min-h-dvh flex-col bg-[var(--color-linen)] text-[var(--color-ink)]">
      <Navbar variant="setup" />
      <StepTracker steps={COLLABORATIVE_STEPS} currentStepId="join" />

      <main className="mx-auto w-full max-w-xl flex-1 px-4 py-12 sm:px-6 lg:px-8">
        <div className="border border-[var(--color-hairline)] bg-[var(--color-surface-subtle)] p-6 sm:p-8">
          <p className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-wider text-[var(--color-ink-muted)]">
            <Video className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Live Photobooth Invitation</span>
          </p>
          <h1 className="mt-2 font-serif text-4xl text-[var(--color-ink)]">
            {session.creator_name} invited you to take {session.photo_count} photos together.
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[var(--color-ink-muted)]">
            Photo Style:{' '}
            <strong>{getPhotoStyleById(session.photo_style).name}</strong>. Enter your
            name to join the live 2-camera booth, see each other in real time, and
            capture {session.photo_count} synchronized photos together (
            {session.photo_count * 2} frames combined).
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
                className="h-11 w-full border border-[var(--color-hairline)] bg-[var(--color-surface)] px-3.5 text-base text-[var(--color-ink)] focus:border-[var(--color-ink)] focus:outline-none"
              />
            </div>

            {joinError && (
              <div
                role="alert"
                className="flex items-center gap-2 border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] px-3.5 py-2.5 text-sm text-[var(--color-danger-text)]"
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{joinError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={joining || !guestName.trim()}
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[var(--color-ink)] px-6 text-sm font-medium text-[var(--color-linen)] transition-opacity hover:opacity-90 disabled:opacity-40"
            >
              <span>{joining ? 'Joining Live Booth…' : 'Join Live Booth'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        </div>
      </main>

      <Footer />
    </div>
  );
}
