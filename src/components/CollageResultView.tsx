import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Download,
  Share2,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Check,
} from 'lucide-react';
import { composeCollaborativeCollage } from '../lib/collageComposer';
import { getTemplateById } from '../templates/photoboothTemplates';
import { uploadAndSaveCollage } from '../services/photoboothService';
import type {
  PhotoArrangement,
  PhotoboothParticipant,
  PhotoboothPhoto,
  PhotoboothResult,
  PhotoboothSession,
  TemplateCustomization,
} from '../types/photobooth';

interface CollageResultViewProps {
  session: PhotoboothSession;
  participants: PhotoboothParticipant[];
  photos: PhotoboothPhoto[];
  result: PhotoboothResult | null;
  signedUrls: Record<string, string>;
}

const CUSTOM_BG_SWATCHES = [
  { label: 'Template Default', value: '' },
  { label: 'Warm Linen', value: '#F5EFE6' },
  { label: 'Soft Blush', value: '#F6EAE7' },
  { label: 'Sage Mist', value: '#DCE3DC' },
  { label: 'Buttercream', value: '#F3E6C3' },
  { label: 'Charcoal', value: '#1B1A18' },
];

export function CollageResultView({
  session,
  participants,
  photos,
  result,
  signedUrls,
}: CollageResultViewProps) {
  const template = getTemplateById(session.template_id);
  const creator = participants.find((p) => p.participant_role === 'creator');
  const guest = participants.find((p) => p.participant_role === 'guest');

  const [customization, setCustomization] = useState<TemplateCustomization>({
    arrangement: template.defaultArrangement,
    backgroundColor: '',
    caption: '',
  });
  const [showCustomize, setShowCustomize] = useState(false);

  const [collageDataUrl, setCollageDataUrl] = useState<string | null>(null);
  const [collageBlob, setCollageBlob] = useState<Blob | null>(null);
  const [isComposing, setIsComposing] = useState(true);
  const [composeError, setComposeError] = useState<string | null>(null);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!creator || !guest) return;

    const creatorPhotos = photos
      .filter((p) => p.participant_id === creator.id)
      .sort((a, b) => a.photo_order - b.photo_order)
      .map((p) => signedUrls[p.photo_url])
      .filter(Boolean);

    const guestPhotos = photos
      .filter((p) => p.participant_id === guest.id)
      .sort((a, b) => a.photo_order - b.photo_order)
      .map((p) => signedUrls[p.photo_url])
      .filter(Boolean);

    if (
      creatorPhotos.length < session.photo_count ||
      guestPhotos.length < session.photo_count
    ) {
      return;
    }

    let cancelled = false;
    setIsComposing(true);
    setComposeError(null);

    void composeCollaborativeCollage({
      creatorName: creator.display_name,
      guestName: guest.display_name,
      creatorPhotos,
      guestPhotos,
      template,
      sessionDate: session.completed_at || session.created_at,
      customization,
    })
      .then(async (composed) => {
        if (cancelled) return;
        setCollageDataUrl(composed.dataUrl);
        setCollageBlob(composed.blob);
        setIsComposing(false);

        // Save initial result to Supabase if not yet persisted
        if (!result) {
          try {
            await uploadAndSaveCollage(
              session.id,
              session.invitation_token,
              session.template_id,
              composed.blob
            );
          } catch {
            // Non-fatal if peer already saved it concurrently
          }
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setComposeError(
          err instanceof Error ? err.message : 'Unable to compose collage image.'
        );
        setIsComposing(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    creator,
    guest,
    photos,
    signedUrls,
    session.id,
    session.invitation_token,
    session.photo_count,
    session.template_id,
    session.completed_at,
    session.created_at,
    template,
    customization,
    result,
  ]);

  const handleDownload = () => {
    if (!collageBlob) return;
    const url = URL.createObjectURL(collageBlob);
    const link = document.createElement('a');
    const safeNames = `${creator?.display_name ?? 'duet'}-${guest?.display_name ?? 'booth'}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    link.href = url;
    link.download = `duetbooth-${safeNames}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleShare = async () => {
    if (!collageBlob) return;
    const file = new File([collageBlob], 'duetbooth-strip.png', {
      type: 'image/png',
    });

    if (navigator.share && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({
          title: `${creator?.display_name} & ${guest?.display_name} — DuetBooth`,
          text: 'Our collaborative photobooth strip from DuetBooth.',
          files: [file],
        });
        return;
      } catch (err) {
        if ((err as DOMException)?.name === 'AbortError') return;
      }
    }

    // Fallback: copy session URL
    try {
      await navigator.clipboard.writeText(window.location.href);
      setShareFeedback('Link copied to clipboard');
      window.setTimeout(() => setShareFeedback(null), 2500);
    } catch {
      handleDownload();
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="grid gap-10 lg:grid-cols-[1fr_360px] lg:items-start">
        {/* Left: Final Collage Preview */}
        <div className="flex flex-col items-center justify-center border border-[var(--color-hairline)] bg-[var(--color-stone-warm)]/60 p-6 sm:p-10">
          {isComposing ? (
            <div className="flex min-h-[420px] flex-col items-center justify-center gap-3 text-center">
              <RefreshCw className="h-6 w-6 animate-spin text-[var(--color-ink)]" />
              <p className="font-serif text-2xl text-[var(--color-ink)]">
                Developing your shared photo strip…
              </p>
              <p className="text-sm text-[var(--color-ink-muted)]">
                Combining {creator?.display_name} &amp; {guest?.display_name}&apos;s frames
              </p>
            </div>
          ) : composeError ? (
            <div className="py-16 text-center">
              <p className="text-sm text-red-700">{composeError}</p>
            </div>
          ) : collageDataUrl ? (
            <img
              src={collageDataUrl}
              alt={`Collaborative photobooth collage for ${creator?.display_name} and ${guest?.display_name}`}
              className="max-h-[76vh] w-auto max-w-full border border-black/10 object-contain"
            />
          ) : null}
        </div>

        {/* Right: Actions & Customization */}
        <aside className="flex flex-col gap-6 border border-[var(--color-hairline)] bg-white/75 p-6">
          <div>
            <p className="font-mono text-xs uppercase tracking-wider text-[var(--color-ink-muted)]">
              Session Complete
            </p>
            <h1 className="mt-1 font-serif text-3xl text-[var(--color-ink)]">
              {creator?.display_name} &amp; {guest?.display_name}
            </h1>
            <p className="mt-1 text-sm text-[var(--color-ink-muted)]">
              {template.name} · {session.photo_count * 2} frames
            </p>
          </div>

          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={handleDownload}
              disabled={!collageBlob || isComposing}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[var(--color-ink)] px-5 text-sm font-medium text-[var(--color-linen)] transition-opacity hover:opacity-90 disabled:opacity-40"
            >
              <Download className="h-4 w-4" />
              Download Image
            </button>

            <button
              type="button"
              onClick={() => void handleShare()}
              disabled={!collageBlob || isComposing}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full border border-[var(--color-ink)] px-5 text-sm font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-stone-warm)] disabled:opacity-40"
            >
              {shareFeedback ? (
                <>
                  <Check className="h-4 w-4" />
                  {shareFeedback}
                </>
              ) : (
                <>
                  <Share2 className="h-4 w-4" />
                  Share Image
                </>
              )}
            </button>

            <Link
              to="/create"
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full border border-[var(--color-hairline)] px-5 text-sm font-medium text-[var(--color-ink-muted)] transition-colors hover:border-[var(--color-ink)] hover:text-[var(--color-ink)]"
            >
              <Plus className="h-4 w-4" />
              Create Another Photobooth
            </Link>
          </div>

          {/* Template Customization Drawer */}
          <div className="border-t border-[var(--color-hairline)] pt-5">
            <button
              type="button"
              onClick={() => setShowCustomize((v) => !v)}
              className="flex w-full items-center justify-between text-sm font-medium text-[var(--color-ink)]"
            >
              <span className="inline-flex items-center gap-2">
                <SlidersHorizontal className="h-4 w-4" />
                Customize Layout &amp; Caption
              </span>
              <span className="font-mono text-xs text-[var(--color-ink-muted)]">
                {showCustomize ? 'Hide' : 'Edit'}
              </span>
            </button>

            {showCustomize && (
              <div className="mt-4 flex flex-col gap-4">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[var(--color-ink-muted)]">
                    Photo Arrangement
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'side-by-side', label: 'Side by Side' },
                        { id: 'interleaved', label: 'Alternating' },
                        { id: 'stacked', label: 'Stacked' },
                      ] as { id: PhotoArrangement; label: string }[]
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          setCustomization((prev) => ({ ...prev, arrangement: opt.id }))
                        }
                        className={`border px-2 py-2 text-xs font-medium transition-colors ${
                          customization.arrangement === opt.id
                            ? 'border-[var(--color-ink)] bg-[var(--color-ink)] text-[var(--color-linen)]'
                            : 'border-[var(--color-hairline)] bg-white text-[var(--color-ink)] hover:border-[var(--color-ink)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[var(--color-ink-muted)]">
                    Paper Background
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {CUSTOM_BG_SWATCHES.map((swatch) => {
                      const active = customization.backgroundColor === swatch.value;
                      return (
                        <button
                          key={swatch.label}
                          type="button"
                          title={swatch.label}
                          aria-label={swatch.label}
                          onClick={() =>
                            setCustomization((prev) => ({
                              ...prev,
                              backgroundColor: swatch.value,
                            }))
                          }
                          className={`h-7 w-7 rounded-full border transition-transform ${
                            active
                              ? 'scale-110 border-[var(--color-ink)] ring-2 ring-[var(--color-ink)] ring-offset-1'
                              : 'border-black/20'
                          }`}
                          style={{
                            backgroundColor: swatch.value || template.backgroundColor,
                          }}
                        />
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="collage-caption"
                    className="mb-1.5 block text-xs font-medium text-[var(--color-ink-muted)]"
                  >
                    Custom Caption (optional)
                  </label>
                  <input
                    id="collage-caption"
                    type="text"
                    maxLength={40}
                    placeholder="e.g. Late Night Catch-up"
                    value={customization.caption ?? ''}
                    onChange={(e) =>
                      setCustomization((prev) => ({ ...prev, caption: e.target.value }))
                    }
                    className="h-10 w-full border border-[var(--color-hairline)] bg-white px-3 text-sm text-[var(--color-ink)] placeholder:text-[var(--color-ink-muted)]/60 focus:border-[var(--color-ink)] focus:outline-none"
                  />
                </div>
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
