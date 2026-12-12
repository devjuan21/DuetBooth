import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';
import { CREATOR_STEPS, StepTracker } from '../components/StepTracker';
import { useToast } from '../components/ToastProvider';
import {
  CollageResultView,
  type CollaborativeStudioStage,
} from '../components/CollageResultView';
import { LivePhotoboothStudio } from '../components/LivePhotoboothStudio';
import { usePhotoboothSession } from '../hooks/usePhotoboothSession';
import { cancelPhotoboothSession } from '../services/photoboothService';

export function SessionWaitingPage() {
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

  const [studioStage, setStudioStage] =
    useState<CollaborativeStudioStage>('template');

  const creator = participants.find((p) => p.participant_role === 'creator');
  const guest = participants.find((p) => p.participant_role === 'guest');
  const bothSubmitted =
    creator?.status === 'submitted' && guest?.status === 'submitted';

  const guestJoinedNotifiedRef = useRef(false);
  const readyNotifiedRef = useRef(false);

  useEffect(() => {
    if (guest && !guestJoinedNotifiedRef.current && !bothSubmitted) {
      guestJoinedNotifiedRef.current = true;
      showToast(`${guest.display_name} joined the live booth!`, 'success');
    }
  }, [guest, bothSubmitted, showToast]);

  useEffect(() => {
    if (bothSubmitted && !readyNotifiedRef.current) {
      readyNotifiedRef.current = true;
      showToast('Both sets are in! Customize your Polaroid template together.', 'success');
    }
  }, [bothSubmitted, showToast]);

  const handleCancel = async () => {
    if (!token) return;
    await cancelPhotoboothSession(token);
    showToast('Invitation cancelled.', 'info');
    await refresh();
  };

  if (loading) {
    return (
      <div className="min-h-dvh bg-[var(--color-linen)]">
        <Navbar variant="waiting" />
        <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3">
          <RefreshCw className="h-6 w-6 animate-spin text-[var(--color-ink)]" />
          <p className="text-sm text-[var(--color-ink-muted)]">
            Loading photobooth session…
          </p>
        </div>
      </div>
    );
  }

  if (errorCode || !session || !callerRole || !callerId) {
    return (
      <div className="min-h-dvh bg-[var(--color-linen)]">
        <Navbar variant="full" />
        <div className="mx-auto max-w-lg px-4 py-20 text-center">
          <AlertCircle className="mx-auto h-10 w-10 text-[var(--color-ink)]" />
          <h1 className="mt-4 font-serif text-3xl text-[var(--color-ink)]">
            Session Unavailable
          </h1>
          <p className="mt-2 text-base text-[var(--color-ink-muted)]">
            {errorMessage || 'We could not find this photobooth session.'}
          </p>
          <Link
            to="/create"
            className="mt-6 inline-flex h-11 items-center rounded-full bg-[var(--color-ink)] px-6 text-sm font-medium text-[var(--color-linen)]"
          >
            Create a New Photobooth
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
          steps={CREATOR_STEPS}
          currentStepId={studioStage}
          hint={
            studioStage === 'template'
              ? 'Customize your shared Polaroid template'
              : studioStage === 'text'
              ? 'Add optional text'
              : 'Download or share your strip'
          }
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

  // Active Remote Session: Invite 1 Friend -> Live 2-Camera Synchronized Capture
  return (
    <div className="flex min-h-dvh flex-col bg-[var(--color-linen)] text-[var(--color-ink)]">
      <Navbar variant="camera" />
      <StepTracker
        steps={CREATOR_STEPS}
        currentStepId={guest ? 'capture' : 'invite'}
        hint={
          guest
            ? 'Live 2-camera synchronized capture'
            : 'Share your invite link so 1 friend joins before capture'
        }
      />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 sm:px-6 lg:px-8">
        <LivePhotoboothStudio
          session={session}
          participants={participants}
          photos={photos}
          signedUrls={signedUrls}
          callerRole={callerRole}
          callerId={callerId}
          connectionState={connectionState}
          peerOnline={peerOnline}
          peerDisconnected={peerDisconnected}
          serverClockOffsetMs={serverClockOffsetMs}
          refresh={refresh}
          broadcastEvent={broadcastEvent}
          liveCaptureBroadcast={liveCaptureBroadcast}
          captureFeedbackEvent={captureFeedbackEvent}
          onCancelInvitation={callerRole === 'creator' ? handleCancel : undefined}
        />
      </main>
      <Footer />
    </div>
  );
}
