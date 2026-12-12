import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Share2,
  XCircle,
  RefreshCw,
  AlertCircle,
  UserCheck,
  Clock,
  FolderHeart,
} from 'lucide-react';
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
    invitationOpened,
    peerDisconnected,
    serverClockOffsetMs,
    refresh,
    broadcastEvent,
    remoteCustomizationPatch,
  } = usePhotoboothSession(token);

  const [copied, setCopied] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [studioStage, setStudioStage] =
    useState<CollaborativeStudioStage>('template');

  const creator = participants.find((p) => p.participant_role === 'creator');
  const guest = participants.find((p) => p.participant_role === 'guest');
  const bothSubmitted =
    creator?.status === 'submitted' && guest?.status === 'submitted';

  const guestJoinedNotifiedRef = useRef(false);
  const readyNotifiedRef = useRef(false);

  const invitationUrl = token ? `${window.location.origin}/join/${token}` : '';

  useEffect(() => {
    if (!invitationUrl) return;
    let cancelled = false;
    void QRCode.toDataURL(invitationUrl, {
      width: 180,
      margin: 2,
      color: {
        dark: '#1C1B19',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        // Ignore QR generation error
      });
    return () => {
      cancelled = true;
    };
  }, [invitationUrl]);

  useEffect(() => {
    if (guest && !guestJoinedNotifiedRef.current && !bothSubmitted) {
      guestJoinedNotifiedRef.current = true;
      showToast(`${guest.display_name} has joined!`, 'success');
    }
  }, [guest, bothSubmitted, showToast]);

  useEffect(() => {
    if (bothSubmitted && !readyNotifiedRef.current) {
      readyNotifiedRef.current = true;
      showToast('Both sets are in! Choose your Polaroid template.', 'success');
    }
  }, [bothSubmitted, showToast]);

  const handleCopy = async () => {
    if (!invitationUrl) return;
    await navigator.clipboard.writeText(invitationUrl);
    setCopied(true);
    showToast('Invitation link copied!', 'success');
    window.setTimeout(() => setCopied(false), 2500);
  };

  const handleShare = async () => {
    if (!invitationUrl || !session) return;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${session.creator_name} invited you to DuetBooth`,
          text: `Take ${session.photo_count} photobooth pictures with me on DuetBooth.`,
          url: invitationUrl,
        });
        return;
      } catch {
        // Fallback to copy
      }
    }
    await handleCopy();
  };

  const handleCancel = async () => {
    if (!token) return;
    setCancelling(true);
    try {
      await cancelPhotoboothSession(token);
      showToast('Invitation cancelled.', 'info');
      await refresh();
    } finally {
      setCancelling(false);
    }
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

  if (errorCode || !session) {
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

  // STEP 4 (Customize Template) -> STEP 5 (Add Text) -> STEP 6 (Final Collage)
  if (bothSubmitted) {
    return (
      <div className="flex min-h-dvh flex-col bg-[var(--color-linen)]">
        <Navbar variant={studioStage === 'result' ? 'result' : 'waiting'} />
        <StepTracker
          steps={CREATOR_STEPS}
          currentStepId={studioStage}
          hint={
            studioStage === 'template'
              ? 'Pick a Polaroid design'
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

  // LIVE WEBRTC COLLABORATIVE STUDIO (when capture_mode === 'live' and both haven't finalized yet)
  if (session.capture_mode === 'live' && callerRole && callerId) {
    return (
      <div className="flex min-h-dvh flex-col bg-[var(--color-linen)] text-[var(--color-ink)]">
        <Navbar variant="camera" />
        <StepTracker
          steps={CREATOR_STEPS}
          currentStepId={guest ? 'capture' : 'invite'}
          hint={
            guest
              ? 'Live 2-camera synced capture'
              : 'Share your invite link so your friend can join live'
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
            onCancelInvitation={callerRole === 'creator' ? handleCancel : undefined}
          />
        </main>
        <Footer />
      </div>
    );
  }

  const creatorPhotos = photos.filter((p) => p.participant_id === creator?.id);
  const guestPhotos = photos.filter((p) => p.participant_id === guest?.id);
  const totalSubmitted = creatorPhotos.length + guestPhotos.length;
  const totalRequired = session.photo_count * 2;
  const isTogetherHeart = session.photo_style === 'together-heart';

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--color-linen)] text-[var(--color-ink)]">
      <Navbar variant="waiting" />
      <StepTracker
        steps={CREATOR_STEPS}
        currentStepId="invite"
        hint={
          isTogetherHeart
            ? `${totalSubmitted}/${totalRequired} total photos submitted`
            : guest
            ? `Waiting for ${guest.display_name} to finish`
            : 'Share the link or QR code with 1 friend'
        }
      />

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-10 sm:px-6 lg:px-8">
        {/* Live Sync Indicator */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-hairline)] pb-4">
          <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-[var(--color-ink-muted)]">
            <span
              className={`h-2 w-2 rounded-full ${
                connectionState === 'connected' ? 'bg-emerald-600' : 'bg-amber-500'
              }`}
            />
            <span>
              {connectionState === 'connected'
                ? 'Live Sync Active'
                : 'Reconnecting…'}
            </span>
          </div>
          <span className="font-mono text-xs text-[var(--color-ink-muted)]">
            {isTogetherHeart
              ? `Together We Make a Heart · ${session.photo_count} + ${session.photo_count} (${totalRequired} Total)`
              : `${session.photo_count} Frames Each · ${totalRequired} Total`}
          </span>
        </div>

        <div className="grid gap-8 lg:grid-cols-[1.15fr_0.85fr]">
          {/* Invitation, QR Code & Waiting Room Card */}
          <div className="border border-[var(--color-hairline)] bg-[var(--color-surface-subtle)] p-6 sm:p-8">
            <h1 className="font-serif text-3xl text-[var(--color-ink)] sm:text-4xl">
              {isTogetherHeart
                ? 'Your Half Is Ready!'
                : guest
                ? 'Waiting Room'
                : 'Invite 1 Friend'}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[var(--color-ink-muted)]">
              {isTogetherHeart
                ? `Your ${session.photo_count} Left Half Heart photos are ready! Waiting for your friend to capture their ${session.photo_count} Right Half Heart photos.`
                : guest
                ? `${guest.display_name} is taking their ${session.photo_count} photos. Once they finish, you can choose your Polaroid template together.`
                : `Your ${session.photo_count} frames are saved. Send this private link or scan the QR code to invite one friend.`}
            </p>

            {/* Invitation Link + QR Code */}
            <div className="mt-6 flex flex-col gap-5 sm:flex-row sm:items-start">
              {qrDataUrl && (
                <div className="shrink-0 self-center border border-[var(--color-hairline)] bg-white p-2 sm:self-start">
                  <img
                    src={qrDataUrl}
                    alt="QR code for photobooth invitation link"
                    width={132}
                    height={132}
                    className="block h-[132px] w-[132px]"
                  />
                </div>
              )}

              <div className="min-w-0 flex-1">
                <label
                  htmlFor="invite-url"
                  className="mb-1.5 block font-mono text-xs uppercase tracking-wider text-[var(--color-ink-muted)]"
                >
                  Private Invitation Link
                </label>
                <div className="flex flex-col gap-2">
                  <input
                    id="invite-url"
                    type="text"
                    readOnly
                    value={invitationUrl}
                    onClick={(e) => e.currentTarget.select()}
                    className="h-11 w-full border border-[var(--color-hairline)] bg-[var(--color-linen)] px-3 font-mono text-xs text-[var(--color-ink)] focus:border-[var(--color-ink)] focus:outline-none"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopy()}
                      className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-[var(--color-ink)] px-4 text-xs font-medium text-[var(--color-linen)] transition-opacity hover:opacity-90"
                    >
                      {copied ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      <span>{copied ? 'Copied' : 'Copy Invite Link'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleShare()}
                      className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[var(--color-ink)] px-4 text-xs font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-stone-warm)]"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                      <span>Share Invitation</span>
                    </button>
                  </div>
                </div>

                {callerRole === 'creator' && (
                  <button
                    type="button"
                    onClick={() => void handleCancel()}
                    disabled={cancelling}
                    className="mt-3 inline-flex items-center gap-1.5 text-xs text-[var(--color-ink-muted)] hover:text-red-700 disabled:opacity-50"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    <span>{cancelling ? 'Cancelling…' : 'Cancel Invitation'}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Participants Status Comparison */}
            <div className="mt-8 border-t border-[var(--color-hairline)] pt-6">
              <h2 className="font-mono text-xs uppercase tracking-wider text-[var(--color-ink-muted)]">
                Participants &amp; Progress
              </h2>

              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <div className="border border-[var(--color-hairline)] bg-[var(--color-linen)]/60 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-[var(--color-ink)]">
                      {creator?.display_name ?? session.creator_name}
                    </span>
                    <span className="font-mono text-xs text-emerald-700">
                      {creatorPhotos.length}/{session.photo_count} photos
                    </span>
                  </div>
                  {isTogetherHeart && (
                    <p className="mt-0.5 font-mono text-[11px] text-[var(--color-ink-muted)]">
                      Left Half Heart
                    </p>
                  )}
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-[var(--color-ink-muted)]">
                    <UserCheck className="h-3.5 w-3.5 text-emerald-700" />
                    <span>Submitted</span>
                  </p>
                </div>

                <div className="border border-[var(--color-hairline)] bg-[var(--color-linen)]/60 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-[var(--color-ink)]">
                      {guest ? guest.display_name : 'Invited Friend'}
                    </span>
                    <span className="font-mono text-xs text-[var(--color-ink-muted)]">
                      {guestPhotos.length}/{session.photo_count} photos
                    </span>
                  </div>
                  {isTogetherHeart && (
                    <p className="mt-0.5 font-mono text-[11px] text-[var(--color-ink-muted)]">
                      Right Half Heart
                    </p>
                  )}
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-[var(--color-ink-muted)]">
                    <Clock className="h-3.5 w-3.5" />
                    <span>
                      {!guest
                        ? invitationOpened
                          ? 'Link opened — joining…'
                          : isTogetherHeart
                          ? 'Waiting for their half'
                          : 'Waiting to join'
                        : peerOnline
                        ? guest.status === 'camera_ready' || guest.status === 'capturing'
                          ? 'Taking pictures now'
                          : 'Online in booth'
                        : peerDisconnected
                        ? 'Disconnected — waiting'
                        : 'Joined — preparing camera'}
                    </span>
                  </p>
                </div>
              </div>

              <p className="mt-3 font-mono text-xs text-[var(--color-ink)]">
                Total session: {totalSubmitted}/{totalRequired} photos submitted
              </p>

              <div className="mt-5 flex items-center justify-between border-t border-[var(--color-hairline)] pt-4 text-xs text-[var(--color-ink-muted)]">
                <span>Template customization unlocks once both finish.</span>
                <Link
                  to="/my-photobooths"
                  className="inline-flex items-center gap-1 font-medium text-[var(--color-ink)] hover:underline"
                >
                  <FolderHeart className="h-3.5 w-3.5" />
                  <span>My Photobooths</span>
                </Link>
              </div>
            </div>
          </div>

          {/* Creator's Submitted Frames Preview */}
          <div className="border border-[var(--color-hairline)] bg-[var(--color-surface-soft)] p-6">
            <h2 className="font-serif text-2xl text-[var(--color-ink)]">
              Your Submitted Frames
            </h2>
            <p className="mt-1 text-xs text-[var(--color-ink-muted)]">
              Safely stored — refreshing will not lose these photos.
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              {creatorPhotos.map((photo) => {
                const url = signedUrls[photo.photo_url];
                return (
                  <div
                    key={photo.id}
                    className="aspect-[4/3] overflow-hidden border border-[var(--color-hairline)] bg-[var(--color-stone-warm)]"
                  >
                    {url && (
                      <img
                        src={url}
                        alt={`Your frame ${photo.photo_order}`}
                        className="h-full w-full object-cover"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
