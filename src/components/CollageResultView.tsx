import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowLeft,
  ArrowRight,
  Check,
  Download,
  Eraser,
  Plus,
  RefreshCw,
  Share2,
  SlidersHorizontal,
} from 'lucide-react';
import { composeCollaborativeCollage } from '../lib/collageComposer';
import {
  getTemplateById,
  PHOTOBOOTH_TEMPLATES,
  TEMPLATE_CATEGORIES,
} from '../templates/photoboothTemplates';
import { getSessionCustomization, saveSessionCustomization } from '../lib/sessionStorage';
import { uploadAndSaveCollage } from '../services/photoboothService';
import type {
  BorderThickness,
  FontSize,
  FontStyle,
  PhotoArrangement,
  PhotoboothParticipant,
  PhotoboothPhoto,
  PhotoboothResult,
  PhotoboothSession,
  TemplateCategory,
  TemplateCustomization,
  TemplateId,
  TextAlignment,
  TextPosition,
} from '../types/photobooth';

export type CollaborativeStudioStage = 'template' | 'text' | 'result';

interface CollageResultViewProps {
  session: PhotoboothSession;
  participants: PhotoboothParticipant[];
  photos: PhotoboothPhoto[];
  result: PhotoboothResult | null;
  signedUrls: Record<string, string>;
  stage?: CollaborativeStudioStage;
  onStageChange?: (stage: CollaborativeStudioStage) => void;
}

const CUSTOM_BG_SWATCHES = [
  { label: 'Template Default', value: '' },
  { label: 'Pure White', value: '#FFFFFF' },
  { label: 'Warm Ivory', value: '#F7F3EA' },
  { label: 'Blush Pink', value: '#F6E8E5' },
  { label: 'Sage Mint', value: '#DFECE4' },
  { label: 'Butter Yellow', value: '#F7EED0' },
  { label: 'Luxury Black', value: '#141413' },
];

const TEXT_COLOR_SWATCHES = [
  { label: 'Template Default', value: '' },
  { label: 'Charcoal', value: '#1C1B19' },
  { label: 'Espresso', value: '#3B2E20' },
  { label: 'Dusty Rose', value: '#734848' },
  { label: 'Champagne Gold', value: '#B89550' },
  { label: 'Ivory', value: '#F5EFE2' },
];

const CAPTION_SUGGESTIONS = [
  'Our Little Moments',
  'A Day to Remember',
  'Best Memories',
  'Just the Two of Us',
];

export function CollageResultView({
  session,
  participants,
  photos,
  result,
  signedUrls,
  stage = 'template',
  onStageChange,
}: CollageResultViewProps) {
  const savedCustom = getSessionCustomization(session.invitation_token);
  const [selectedTemplateId, setSelectedTemplateId] = useState<TemplateId>(
    savedCustom?.templateId ?? session.template_id
  );
  const template = getTemplateById(selectedTemplateId);

  const creator = participants.find((p) => p.participant_role === 'creator');
  const guest = participants.find((p) => p.participant_role === 'guest');

  const [customization, setCustomization] = useState<TemplateCustomization>({
    arrangement: savedCustom?.arrangement ?? template.defaultArrangement,
    borderThickness: savedCustom?.borderThickness ?? template.borderThickness,
    backgroundColor: savedCustom?.backgroundColor ?? '',
    caption: savedCustom?.caption ?? '',
    message: savedCustom?.message ?? '',
    customNames: savedCustom?.customNames ?? '',
    showDate: savedCustom?.showDate ?? true,
    fontStyle: savedCustom?.fontStyle ?? template.fontStyle,
    fontSize: savedCustom?.fontSize ?? 'medium',
    textAlign: savedCustom?.textAlign ?? 'center',
    textPosition: savedCustom?.textPosition ?? 'bottom',
    textColor: savedCustom?.textColor ?? '',
  });

  const [designCategory, setDesignCategory] = useState<TemplateCategory>(
    template.category
  );

  const [collageDataUrl, setCollageDataUrl] = useState<string | null>(null);
  const [collageBlob, setCollageBlob] = useState<Blob | null>(null);
  const [isComposing, setIsComposing] = useState(true);
  const [composeError, setComposeError] = useState<string | null>(null);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  useEffect(() => {
    saveSessionCustomization(session.invitation_token, {
      ...customization,
      templateId: selectedTemplateId,
    });
  }, [session.invitation_token, customization, selectedTemplateId]);

  const handleSelectTemplate = (newId: TemplateId) => {
    const nextTpl = getTemplateById(newId);
    setSelectedTemplateId(newId);
    setCustomization((prev) => ({
      ...prev,
      backgroundColor: '',
      textColor: '',
      fontStyle: nextTpl.fontStyle,
      borderThickness: nextTpl.borderThickness,
      arrangement: nextTpl.defaultArrangement,
    }));
  };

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
      photoStyle: session.photo_style ?? 'free-style',
      sessionDate: session.completed_at || session.created_at,
      customization,
    })
      .then(async (composed) => {
        if (cancelled) return;
        setCollageDataUrl(composed.dataUrl);
        setCollageBlob(composed.blob);
        setIsComposing(false);

        if (!result) {
          try {
            await uploadAndSaveCollage(
              session.id,
              session.invitation_token,
              selectedTemplateId,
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
    session.completed_at,
    session.created_at,
    template,
    selectedTemplateId,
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
    link.download = `duetbooth-${safeNames}-${selectedTemplateId}.png`;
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

    try {
      await navigator.clipboard.writeText(window.location.href);
      setShareFeedback('Link copied');
      window.setTimeout(() => setShareFeedback(null), 2500);
    } catch {
      handleDownload();
    }
  };

  const handleClearText = () => {
    setCustomization((prev) => ({
      ...prev,
      caption: '',
      message: '',
      customNames: '',
      textColor: '',
      fontSize: 'medium',
      textAlign: 'center',
      textPosition: 'bottom',
      showDate: true,
    }));
  };

  const categoryTemplates = PHOTOBOOTH_TEMPLATES.filter(
    (t) => t.category === designCategory
  );

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="grid gap-8 lg:grid-cols-[1fr_400px] lg:items-start">
        {/* Left: Live Rendered Canvas Preview (100% matches downloaded PNG) */}
        <div className="flex flex-col items-center justify-center border border-[var(--color-hairline)] bg-[var(--color-stone-warm)]/60 p-5 sm:p-10">
          {isComposing && !collageDataUrl ? (
            <div className="flex min-h-[440px] flex-col items-center justify-center gap-3 text-center">
              <RefreshCw className="h-6 w-6 animate-spin text-[var(--color-ink)]" />
              <p className="font-serif text-2xl text-[var(--color-ink)]">
                Combining your photos…
              </p>
              <p className="text-sm text-[var(--color-ink-muted)]">
                Rendering {template.name} for {creator?.display_name} &amp;{' '}
                {guest?.display_name}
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
              className="max-h-[78vh] w-auto max-w-full border border-black/10 object-contain"
            />
          ) : null}
        </div>

        {/* Right: Step 4 (Templates) -> Step 5 (Add Text) -> Step 6 (Final Result) */}
        <aside className="flex flex-col gap-5 border border-[var(--color-hairline)] bg-[var(--color-surface-subtle)] p-6">
          <div>
            <p className="font-mono text-xs uppercase tracking-wider text-[var(--color-ink-muted)]">
              {stage === 'template'
                ? 'Step 4 · Customize Template'
                : stage === 'text'
                ? 'Step 5 · Add Text (Optional)'
                : 'Step 6 · Final Collage'}
            </p>
            <h1 className="mt-1 font-serif text-3xl text-[var(--color-ink)]">
              {creator?.display_name} &amp; {guest?.display_name}
            </h1>
            <p className="mt-1 text-sm text-[var(--color-ink-muted)]">
              {template.name} · {session.photo_count * 2} frames combined
            </p>
          </div>

          {/* STEP 4 — CUSTOMIZE TEMPLATES */}
          {stage === 'template' && (
            <div className="space-y-4">
              <div
                className="flex flex-wrap gap-1.5"
                role="tablist"
                aria-label="Template categories"
              >
                {TEMPLATE_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    role="tab"
                    aria-selected={designCategory === cat.id}
                    onClick={() => setDesignCategory(cat.id)}
                    className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                      designCategory === cat.id
                        ? 'border-[var(--color-ink)] bg-[var(--color-ink)] text-[var(--color-linen)]'
                        : 'border-[var(--color-hairline)] bg-[var(--color-surface)] text-[var(--color-ink)] hover:border-[var(--color-ink)]'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              <div className="grid max-h-60 grid-cols-1 gap-2 overflow-y-auto pr-1">
                {categoryTemplates.map((tpl) => {
                  const active = tpl.id === selectedTemplateId;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => handleSelectTemplate(tpl.id)}
                      className={`flex items-center justify-between border p-2.5 text-left transition-colors ${
                        active
                          ? 'border-[var(--color-ink)] bg-[var(--color-stone-warm)]/60 ring-1 ring-[var(--color-ink)]'
                          : 'border-[var(--color-hairline)] bg-[var(--color-surface)] hover:border-[var(--color-ink-muted)]'
                      }`}
                    >
                      <div className="min-w-0 pr-2">
                        <p className="truncate text-sm font-medium text-[var(--color-ink)]">
                          {tpl.name}
                        </p>
                        <p className="truncate text-[11px] text-[var(--color-ink-muted)]">
                          {tpl.borderStyle.replace('-', ' ')} ·{' '}
                          {tpl.backgroundTexture.replace('-', ' ')}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        {tpl.swatchColors.map((hex, i) => (
                          <span
                            key={`${tpl.id}-${i}`}
                            className="h-3.5 w-3.5 rounded-full border border-black/15"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Arrangement & Frame options */}
              <div className="space-y-3 border-t border-[var(--color-hairline)] pt-4">
                <div>
                  <span className="mb-1.5 block text-xs font-medium text-[var(--color-ink-muted)]">
                    Photo Arrangement
                  </span>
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
                            : 'border-[var(--color-hairline)] bg-[var(--color-surface)] text-[var(--color-ink)] hover:border-[var(--color-ink)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <span className="mb-1.5 block text-xs font-medium text-[var(--color-ink-muted)]">
                      Border Thickness
                    </span>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          { id: 'thin', label: 'S' },
                          { id: 'standard', label: 'M' },
                          { id: 'thick', label: 'L' },
                        ] as { id: BorderThickness; label: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            setCustomization((prev) => ({
                              ...prev,
                              borderThickness: opt.id,
                            }))
                          }
                          className={`border py-1.5 text-xs font-medium ${
                            customization.borderThickness === opt.id
                              ? 'border-[var(--color-ink)] bg-[var(--color-ink)] text-[var(--color-linen)]'
                              : 'border-[var(--color-hairline)] bg-[var(--color-surface)] text-[var(--color-ink)]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <span className="mb-1.5 block text-xs font-medium text-[var(--color-ink-muted)]">
                      Background
                    </span>
                    <div className="flex flex-wrap gap-1.5">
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
                            className={`h-6 w-6 rounded-full border transition-transform ${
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
                </div>
              </div>

              <div className="flex flex-col gap-2 border-t border-[var(--color-hairline)] pt-4">
                <button
                  type="button"
                  onClick={() => onStageChange?.('text')}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[var(--color-ink)] px-5 text-sm font-medium text-[var(--color-linen)] transition-opacity hover:opacity-90"
                >
                  <span>Continue to Add Text</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onStageChange?.('result')}
                  className="inline-flex h-9 w-full items-center justify-center text-xs font-medium text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
                >
                  Skip text &amp; finalize collage
                </button>
              </div>
            </div>
          )}

          {/* STEP 5 — ADD TEXT (OPTIONAL) */}
          {stage === 'text' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs text-[var(--color-ink-muted)]">
                  Leave blank or personalize below
                </span>
                <button
                  type="button"
                  onClick={handleClearText}
                  className="inline-flex items-center gap-1 text-xs text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
                >
                  <Eraser className="h-3.5 w-3.5" />
                  <span>Reset</span>
                </button>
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
                  maxLength={42}
                  placeholder="Write your own caption…"
                  value={customization.caption ?? ''}
                  onChange={(e) =>
                    setCustomization((prev) => ({ ...prev, caption: e.target.value }))
                  }
                  className="h-10 w-full border border-[var(--color-hairline)] bg-[var(--color-surface)] px-3 text-sm text-[var(--color-ink)] focus:border-[var(--color-ink)] focus:outline-none"
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {CAPTION_SUGGESTIONS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() =>
                        setCustomization((prev) => ({ ...prev, caption: s }))
                      }
                      className="border border-[var(--color-hairline)] bg-[var(--color-linen)] px-2.5 py-1 text-[11px] text-[var(--color-ink-muted)] transition-colors hover:border-[var(--color-ink)] hover:text-[var(--color-ink)]"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor="collage-message"
                  className="mb-1.5 block text-xs font-medium text-[var(--color-ink-muted)]"
                >
                  Short Message (optional)
                </label>
                <input
                  id="collage-message"
                  type="text"
                  maxLength={52}
                  placeholder="Optional note beneath names…"
                  value={customization.message ?? ''}
                  onChange={(e) =>
                    setCustomization((prev) => ({ ...prev, message: e.target.value }))
                  }
                  className="h-10 w-full border border-[var(--color-hairline)] bg-[var(--color-surface)] px-3 text-sm text-[var(--color-ink)] focus:border-[var(--color-ink)] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="collage-names"
                    className="mb-1.5 block text-xs font-medium text-[var(--color-ink-muted)]"
                  >
                    Names Label
                  </label>
                  <input
                    id="collage-names"
                    type="text"
                    maxLength={40}
                    placeholder={`${creator?.display_name ?? ''} & ${guest?.display_name ?? ''}`}
                    value={customization.customNames ?? ''}
                    onChange={(e) =>
                      setCustomization((prev) => ({
                        ...prev,
                        customNames: e.target.value,
                      }))
                    }
                    className="h-10 w-full border border-[var(--color-hairline)] bg-[var(--color-surface)] px-3 text-sm text-[var(--color-ink)] focus:border-[var(--color-ink)] focus:outline-none"
                  />
                </div>

                <div className="flex items-end pb-2">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[var(--color-ink)]">
                    <input
                      type="checkbox"
                      checked={customization.showDate !== false}
                      onChange={(e) =>
                        setCustomization((prev) => ({
                          ...prev,
                          showDate: e.target.checked,
                        }))
                      }
                      className="h-4 w-4 accent-[var(--color-ink)]"
                    />
                    <span>Show date</span>
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="mb-1.5 block text-xs font-medium text-[var(--color-ink-muted)]">
                    Typography
                  </span>
                  <div className="grid grid-cols-2 gap-1">
                    {(
                      [
                        { id: 'serif', label: 'Serif' },
                        { id: 'sans', label: 'Sans' },
                        { id: 'mono', label: 'Mono' },
                        { id: 'handwritten', label: 'Script' },
                      ] as { id: FontStyle; label: string }[]
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() =>
                          setCustomization((prev) => ({ ...prev, fontStyle: f.id }))
                        }
                        className={`border py-1.5 text-xs font-medium ${
                          customization.fontStyle === f.id
                            ? 'border-[var(--color-ink)] bg-[var(--color-ink)] text-[var(--color-linen)]'
                            : 'border-[var(--color-hairline)] bg-[var(--color-surface)] text-[var(--color-ink)]'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="mb-1.5 block text-xs font-medium text-[var(--color-ink-muted)]">
                    Size
                  </span>
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        { id: 'small', label: 'S' },
                        { id: 'medium', label: 'M' },
                        { id: 'large', label: 'L' },
                      ] as { id: FontSize; label: string }[]
                    ).map((sz) => (
                      <button
                        key={sz.id}
                        type="button"
                        onClick={() =>
                          setCustomization((prev) => ({ ...prev, fontSize: sz.id }))
                        }
                        className={`border py-1.5 text-xs font-medium ${
                          (customization.fontSize ?? 'medium') === sz.id
                            ? 'border-[var(--color-ink)] bg-[var(--color-ink)] text-[var(--color-linen)]'
                            : 'border-[var(--color-hairline)] bg-[var(--color-surface)] text-[var(--color-ink)]'
                        }`}
                      >
                        {sz.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="mb-1.5 block text-xs font-medium text-[var(--color-ink-muted)]">
                    Alignment
                  </span>
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        { id: 'left', Icon: AlignLeft },
                        { id: 'center', Icon: AlignCenter },
                        { id: 'right', Icon: AlignRight },
                      ] as { id: TextAlignment; Icon: typeof AlignLeft }[]
                    ).map(({ id, Icon }) => (
                      <button
                        key={id}
                        type="button"
                        aria-label={`Align ${id}`}
                        onClick={() =>
                          setCustomization((prev) => ({ ...prev, textAlign: id }))
                        }
                        className={`flex h-8 items-center justify-center border ${
                          (customization.textAlign ?? 'center') === id
                            ? 'border-[var(--color-ink)] bg-[var(--color-ink)] text-[var(--color-linen)]'
                            : 'border-[var(--color-hairline)] bg-[var(--color-surface)] text-[var(--color-ink)]'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="mb-1.5 block text-xs font-medium text-[var(--color-ink-muted)]">
                    Position
                  </span>
                  <div className="grid grid-cols-2 gap-1">
                    {(
                      [
                        { id: 'bottom', label: 'Bottom' },
                        { id: 'top', label: 'Top' },
                      ] as { id: TextPosition; label: string }[]
                    ).map((pos) => (
                      <button
                        key={pos.id}
                        type="button"
                        onClick={() =>
                          setCustomization((prev) => ({ ...prev, textPosition: pos.id }))
                        }
                        className={`h-8 border text-xs font-medium ${
                          (customization.textPosition ?? 'bottom') === pos.id
                            ? 'border-[var(--color-ink)] bg-[var(--color-ink)] text-[var(--color-linen)]'
                            : 'border-[var(--color-hairline)] bg-[var(--color-surface)] text-[var(--color-ink)]'
                        }`}
                      >
                        {pos.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <span className="mb-1.5 block text-xs font-medium text-[var(--color-ink-muted)]">
                  Text Color
                </span>
                <div className="flex flex-wrap gap-2">
                  {TEXT_COLOR_SWATCHES.map((sw) => {
                    const active = customization.textColor === sw.value;
                    return (
                      <button
                        key={sw.label}
                        type="button"
                        title={sw.label}
                        aria-label={sw.label}
                        onClick={() =>
                          setCustomization((prev) => ({ ...prev, textColor: sw.value }))
                        }
                        className={`h-6 w-6 rounded-full border ${
                          active
                            ? 'scale-110 border-[var(--color-ink)] ring-2 ring-[var(--color-ink)] ring-offset-1'
                            : 'border-black/20'
                        }`}
                        style={{ backgroundColor: sw.value || template.textColor }}
                      />
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-[var(--color-hairline)] pt-4">
                <button
                  type="button"
                  onClick={() => onStageChange?.('template')}
                  className="inline-flex h-11 items-center gap-1.5 rounded-full border border-[var(--color-hairline)] px-4 text-xs font-medium text-[var(--color-ink)] hover:border-[var(--color-ink)]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Back</span>
                </button>
                <button
                  type="button"
                  onClick={() => onStageChange?.('result')}
                  className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-[var(--color-ink)] px-5 text-sm font-medium text-[var(--color-linen)] transition-opacity hover:opacity-90"
                >
                  <span>Finalize Collage</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 6 — FINAL COLLAGE */}
          {stage === 'result' && (
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={handleDownload}
                disabled={!collageBlob || isComposing}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[var(--color-ink)] px-5 text-sm font-medium text-[var(--color-linen)] transition-opacity hover:opacity-90 disabled:opacity-40"
              >
                <Download className="h-4 w-4" />
                Download PNG
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => void handleShare()}
                  disabled={!collageBlob || isComposing}
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full border border-[var(--color-ink)] px-3 text-xs font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-stone-warm)] disabled:opacity-40"
                >
                  {shareFeedback ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>{shareFeedback}</span>
                    </>
                  ) : (
                    <>
                      <Share2 className="h-3.5 w-3.5" />
                      <span>Share</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => onStageChange?.('template')}
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full border border-[var(--color-hairline)] px-3 text-xs font-medium text-[var(--color-ink)] transition-colors hover:border-[var(--color-ink)]"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span>Edit Design</span>
                </button>
              </div>

              <Link
                to="/create"
                className="mt-1 inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-full border border-[var(--color-hairline)] px-3 text-xs font-medium text-[var(--color-ink-muted)] transition-colors hover:border-[var(--color-ink)] hover:text-[var(--color-ink)]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Create Another Photobooth</span>
              </Link>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
