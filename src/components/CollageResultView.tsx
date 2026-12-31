import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowLeft,
  ArrowRight,
  Check,
  Download,
  Eraser,
  Lock,
  Plus,
  Share2,
  SlidersHorizontal,
} from 'lucide-react';
import { composeCollaborativeCollage } from '../lib/collageComposer';
import {
  isIosDevice,
  prepareExportBlob,
  savePhotoMobileSafe,
  sharePhotoMobileSafe,
  type ExportFormat,
} from '../lib/mobileDownload';
import { getSessionEditingCapabilities } from '../templates/heartLayout';
import { getPhotoLayoutById } from '../templates/photoLayouts';
import {
  getRequiredFrameCount,
  getTemplateById,
  getTemplatesForFrameCount,
  isTemplateCompatible,
  TEMPLATE_CATEGORIES,
} from '../templates/photoboothTemplates';
import { getSessionCustomization, saveSessionCustomization } from '../lib/sessionStorage';
import {
  updateSharedCustomization,
  uploadAndSaveCollage,
} from '../services/photoboothService';
import type { CustomizationSyncPatch } from '../hooks/usePhotoboothSession';
import {
  InteractiveCollageEditor,
  type TrayPhotoItem,
} from './InteractiveCollageEditor';
import { LayoutGallery } from './LayoutGallery';
import type {
  BorderThickness,
  ComposedFrameBox,
  CornerRadius,
  FontSize,
  FontStyle,
  FramePlacement,
  PhotoArrangement,
  PhotoboothParticipant,
  PhotoboothPhoto,
  PhotoboothResult,
  PhotoboothSession,
  PhotoSpacing,
  TemplateCategory,
  TemplateCustomization,
  TemplateId,
  TextAlignment,
} from '../types/photobooth';

export type CollaborativeStudioStage = 'template' | 'text' | 'result';

interface CollageResultViewProps {
  session: PhotoboothSession;
  participants: PhotoboothParticipant[];
  photos: PhotoboothPhoto[];
  result: PhotoboothResult | null;
  signedUrls: Record<string, string>;
  callerId?: string | null;
  broadcastEvent?: (event: string, payload?: Record<string, unknown>) => void;
  remoteCustomizationPatch?: CustomizationSyncPatch | null;
  isLocalSession?: boolean;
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
  callerId,
  broadcastEvent,
  remoteCustomizationPatch,
  isLocalSession = false,
  stage = 'template',
  onStageChange,
}: CollageResultViewProps) {
  const savedCustom = {
    ...(getSessionCustomization(session.invitation_token) ?? {}),
    ...(session.shared_customization ?? {}),
  };
  const lastSharedJsonRef = useRef<string>(
    JSON.stringify(session.shared_customization ?? {})
  );
  const skipNextSyncRef = useRef<boolean>(true);
  const capabilities = getSessionEditingCapabilities(
    session.photo_style,
    session.photo_count
  );
  const totalFrames = getRequiredFrameCount(session.photo_count);
  const compatibleTemplates = getTemplatesForFrameCount(totalFrames);
  const initialCandidate = getTemplateById(
    savedCustom?.templateId ?? session.template_id
  );
  const resolvedInitialId = isTemplateCompatible(initialCandidate, totalFrames)
    ? initialCandidate.id
    : (compatibleTemplates[0]?.id ?? initialCandidate.id);

  const [selectedTemplateId, setSelectedTemplateId] =
    useState<TemplateId>(resolvedInitialId);
  const template = getTemplateById(selectedTemplateId);

  const creator = participants.find((p) => p.participant_role === 'creator');
  const guest = participants.find((p) => p.participant_role === 'guest');

  const [customization, setCustomization] = useState<TemplateCustomization>({
    layoutId: capabilities.canEditFrameLayout ? savedCustom?.layoutId : undefined,
    arrangement: capabilities.canEditFrameLayout
      ? (savedCustom?.arrangement ?? template.defaultArrangement)
      : 'side-by-side',
    spacing: capabilities.canEditFrameLayout
      ? (savedCustom?.spacing ?? template.spacing)
      : template.spacing,
    borderThickness: savedCustom?.borderThickness ?? template.borderThickness,
    borderColor: savedCustom?.borderColor ?? '',
    cornerRadius: savedCustom?.cornerRadius ?? 'none',
    backgroundColor: savedCustom?.backgroundColor ?? '',
    framePlacements: savedCustom?.framePlacements ?? {},
    caption: savedCustom?.caption ?? '',
    message: savedCustom?.message ?? '',
    customNames: savedCustom?.customNames ?? '',
    showDate: savedCustom?.showDate ?? true,
    fontStyle: savedCustom?.fontStyle ?? template.fontStyle,
    fontSize: savedCustom?.fontSize ?? 'medium',
    textAlign: savedCustom?.textAlign ?? 'center',
    textColor: savedCustom?.textColor ?? '',
  });

  const [designCategory, setDesignCategory] = useState<TemplateCategory>(
    template.category
  );

  const [collageDataUrl, setCollageDataUrl] = useState<string | null>(null);
  const [collageBlob, setCollageBlob] = useState<Blob | null>(null);
  const [frameBoxes, setFrameBoxes] = useState<ComposedFrameBox[]>([]);
  const [isComposing, setIsComposing] = useState(true);
  const [composeError, setComposeError] = useState<string | null>(null);
  const [exportFormat, setExportFormat] = useState<ExportFormat>('png');
  const [isExporting, setIsExporting] = useState(false);
  const [downloadFeedback, setDownloadFeedback] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [showIosSaveTip, setShowIosSaveTip] = useState(false);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  const trayPhotos = useMemo<TrayPhotoItem[]>(() => {
    if (!creator || !guest) return [];
    const cUrls = photos
      .filter((p) => p.participant_id === creator.id)
      .sort((a, b) => a.photo_order - b.photo_order)
      .map((p) => signedUrls[p.photo_url])
      .filter(Boolean);
    const gUrls = photos
      .filter((p) => p.participant_id === guest.id)
      .sort((a, b) => a.photo_order - b.photo_order)
      .map((p) => signedUrls[p.photo_url])
      .filter(Boolean);

    return [
      ...cUrls.map((url, idx) => ({
        key: `creator:${idx}`,
        role: 'creator' as const,
        index: idx,
        label: `${creator.display_name} #${idx + 1}`,
        url,
      })),
      ...gUrls.map((url, idx) => ({
        key: `guest:${idx}`,
        role: 'guest' as const,
        index: idx,
        label: `${guest.display_name} #${idx + 1}`,
        url,
      })),
    ];
  }, [creator, guest, photos, signedUrls]);

  // Merge incoming real-time customization/placement updates from partner without overwriting unrelated slots
  useEffect(() => {
    if (!remoteCustomizationPatch?.patch) return;
    const { patch } = remoteCustomizationPatch;
    skipNextSyncRef.current = true;
    if (patch.templateId) {
      setSelectedTemplateId(patch.templateId);
    }
    setCustomization((prev) => {
      const sanitizedPatch: Partial<TemplateCustomization> = { ...patch };
      if (!capabilities.canEditFrameLayout) {
        delete sanitizedPatch.layoutId;
        delete sanitizedPatch.arrangement;
        delete sanitizedPatch.spacing;
      }
      return {
        ...prev,
        ...sanitizedPatch,
        framePlacements: sanitizedPatch.framePlacements
          ? { ...(prev.framePlacements ?? {}), ...sanitizedPatch.framePlacements }
          : prev.framePlacements,
      };
    });
  }, [remoteCustomizationPatch, capabilities.canEditFrameLayout]);

  // Sync durable shared_customization updates arriving via Postgres Realtime
  useEffect(() => {
    if (isLocalSession || !session.shared_customization) return;
    const incomingJson = JSON.stringify(session.shared_customization);
    if (incomingJson === lastSharedJsonRef.current) return;
    lastSharedJsonRef.current = incomingJson;

    const patch = session.shared_customization;
    skipNextSyncRef.current = true;
    if (patch.templateId) {
      setSelectedTemplateId(patch.templateId);
    }
    setCustomization((prev) => {
      const sanitizedPatch: Partial<TemplateCustomization> = { ...patch };
      if (!capabilities.canEditFrameLayout) {
        delete sanitizedPatch.layoutId;
        delete sanitizedPatch.arrangement;
        delete sanitizedPatch.spacing;
      }
      return {
        ...prev,
        ...sanitizedPatch,
        framePlacements: sanitizedPatch.framePlacements
          ? { ...(prev.framePlacements ?? {}), ...sanitizedPatch.framePlacements }
          : prev.framePlacements,
      };
    });
  }, [session.shared_customization, isLocalSession, capabilities.canEditFrameLayout]);

  const emitSyncPatch = (patch: Partial<TemplateCustomization>) => {
    if (broadcastEvent) {
      broadcastEvent('customization_sync', {
        senderId: callerId ?? 'local',
        ts: Date.now(),
        patch,
      });
    }
    if (!isLocalSession) {
      void updateSharedCustomization(session.invitation_token, patch).catch(() => {
        // Non-fatal; Realtime broadcast still delivered live update
      });
    }
  };

  const handleUpdateSlot = (slotIndex: number, next: FramePlacement) => {
    const box = frameBoxes.find((b) => b.slotIndex === slotIndex);
    // Enforce locked photo assignment on Heart Guide while allowing zoom & pan inside each frame
    const sanitizedNext: FramePlacement = capabilities.canReassignOrRemovePhotos
      ? next
      : {
          ...next,
          photoKey: box?.defaultPhotoKey ?? next.photoKey,
        };
    setCustomization((prev) => ({
      ...prev,
      framePlacements: {
        ...(prev.framePlacements ?? {}),
        [slotIndex]: sanitizedNext,
      },
    }));
    emitSyncPatch({ framePlacements: { [slotIndex]: sanitizedNext } });
  };

  const handleSwapSlots = (fromSlot: number, toSlot: number) => {
    if (!capabilities.canReassignOrRemovePhotos) return;
    const fromBox = frameBoxes.find((b) => b.slotIndex === fromSlot);
    const toBox = frameBoxes.find((b) => b.slotIndex === toSlot);
    const currentPlacements = customization.framePlacements ?? {};
    const fromPlacement: FramePlacement = currentPlacements[fromSlot] ?? {
      photoKey: fromBox?.assignedPhotoKey ?? fromBox?.defaultPhotoKey ?? null,
      offsetX: 0,
      offsetY: 0,
      zoom: 1,
    };
    const toPlacement: FramePlacement = currentPlacements[toSlot] ?? {
      photoKey: toBox?.assignedPhotoKey ?? toBox?.defaultPhotoKey ?? null,
      offsetX: 0,
      offsetY: 0,
      zoom: 1,
    };

    const swapped = {
      [fromSlot]: toPlacement,
      [toSlot]: fromPlacement,
    };
    setCustomization((prev) => ({
      ...prev,
      framePlacements: {
        ...(prev.framePlacements ?? {}),
        ...swapped,
      },
    }));
    emitSyncPatch({ framePlacements: swapped });
  };

  const handleResetAllPlacements = () => {
    setCustomization((prev) => ({
      ...prev,
      framePlacements: {},
    }));
    emitSyncPatch({ framePlacements: {} });
  };

  useEffect(() => {
    const snapshot: TemplateCustomization = {
      ...customization,
      layoutId: capabilities.canEditFrameLayout ? customization.layoutId : undefined,
      arrangement: capabilities.canEditFrameLayout
        ? customization.arrangement
        : 'side-by-side',
      templateId: selectedTemplateId,
    };
    saveSessionCustomization(session.invitation_token, snapshot);

    if (isLocalSession) return;
    if (skipNextSyncRef.current) {
      skipNextSyncRef.current = false;
      return;
    }

    const timer = window.setTimeout(() => {
      const nextJson = JSON.stringify(snapshot);
      if (nextJson === lastSharedJsonRef.current) return;
      lastSharedJsonRef.current = nextJson;
      emitSyncPatch(snapshot);
    }, 180);

    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    session.invitation_token,
    customization,
    selectedTemplateId,
    capabilities.canEditFrameLayout,
    isLocalSession,
  ]);

  const handleSelectTemplate = (newId: TemplateId) => {
    const nextTpl = getTemplateById(newId);
    setSelectedTemplateId(newId);
    setCustomization((prev) => ({
      ...prev,
      backgroundColor: '',
      textColor: '',
      fontStyle: nextTpl.fontStyle,
      borderThickness: nextTpl.borderThickness,
      arrangement: capabilities.canEditFrameLayout
        ? nextTpl.defaultArrangement
        : 'side-by-side',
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
        setFrameBoxes(composed.frameBoxes);
        setIsComposing(false);

        if (!result && !isLocalSession) {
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
    session.photo_style,
    session.completed_at,
    session.created_at,
    template,
    selectedTemplateId,
    customization,
    result,
    isLocalSession,
  ]);

  const buildFilename = (format: ExportFormat) => {
    const safeNames = `${creator?.display_name ?? 'duet'}-${guest?.display_name ?? 'booth'}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    const ext = format === 'jpeg' ? 'jpg' : 'png';
    return `duetbooth-${safeNames}-${selectedTemplateId}.${ext}`;
  };

  const handleSavePhoto = async () => {
    if (isComposing || isExporting || (!collageBlob && !collageDataUrl)) return;
    setIsExporting(true);
    setDownloadError(null);
    setDownloadFeedback(null);
    try {
      const exportBlob = await prepareExportBlob(
        collageBlob,
        collageDataUrl,
        exportFormat
      );
      const filename = buildFilename(exportFormat);
      const title = `${creator?.display_name ?? 'DuetBooth'} & ${
        guest?.display_name ?? 'Friend'
      } — DuetBooth`;
      const outcome = await savePhotoMobileSafe(exportBlob, filename, title);

      if (!outcome.ok) {
        setDownloadError(outcome.error);
        return;
      }

      if (outcome.method === 'download') {
        setDownloadFeedback('Download started');
        window.setTimeout(() => setDownloadFeedback(null), 3000);
      } else if (outcome.method === 'ios-fallback') {
        setShowIosSaveTip(true);
      } else if (outcome.method === 'share-sheet') {
        setShowIosSaveTip(true);
      }
    } catch (err) {
      setDownloadError(
        err instanceof Error
          ? err.message
          : 'Unable to save photo. Please try again.'
      );
    } finally {
      setIsExporting(false);
    }
  };

  const handleSharePhoto = async () => {
    if (isComposing || isExporting || (!collageBlob && !collageDataUrl)) return;
    setIsExporting(true);
    setDownloadError(null);
    try {
      const exportBlob = await prepareExportBlob(
        collageBlob,
        collageDataUrl,
        exportFormat
      );
      const filename = buildFilename(exportFormat);
      const title = `${creator?.display_name ?? 'DuetBooth'} & ${
        guest?.display_name ?? 'Friend'
      } — DuetBooth`;
      const outcome = await sharePhotoMobileSafe(
        exportBlob,
        filename,
        title,
        'Our collaborative photobooth strip from DuetBooth.'
      );

      if (!outcome.ok) {
        setDownloadError(outcome.error);
        return;
      }

      if (outcome.method === 'clipboard') {
        setShareFeedback('Link copied');
        window.setTimeout(() => setShareFeedback(null), 2500);
      }
    } catch (err) {
      setDownloadError(
        err instanceof Error
          ? err.message
          : 'Unable to share photo. Please try again.'
      );
    } finally {
      setIsExporting(false);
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
      showDate: true,
    }));
  };

  const activeLayout = getPhotoLayoutById(customization.layoutId);
  const categoryTemplates = compatibleTemplates.filter(
    (t) => t.category === designCategory
  );
  const isHeartStyle =
    session.photo_style === 'together-heart' ||
    session.photo_style === 'guided-heart-pose';
  const previewRows = Array.from({ length: session.photo_count }, (_, i) => i);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="grid gap-8 lg:grid-cols-[1fr_400px] lg:items-start">
        {/* Left: Interactive Photo Tray + Live Rendered Canvas Preview (100% matches downloaded PNG) */}
        <InteractiveCollageEditor
          creatorName={creator?.display_name ?? 'Creator'}
          guestName={guest?.display_name ?? 'Friend'}
          trayPhotos={trayPhotos}
          collageDataUrl={collageDataUrl}
          frameBoxes={frameBoxes}
          framePlacements={customization.framePlacements ?? {}}
          isComposing={isComposing}
          composeError={composeError}
          interactive={stage === 'template'}
          canReassignFrames={capabilities.canReassignOrRemovePhotos}
          onUpdateSlot={handleUpdateSlot}
          onSwapSlots={handleSwapSlots}
          onResetAllPlacements={handleResetAllPlacements}
        />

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
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <p className="text-sm text-[var(--color-ink-muted)]">
                {activeLayout ? `${activeLayout.name} (${activeLayout.sizeLabel}) · ` : ''}
                {template.name} · {totalFrames} Frames · {session.photo_count} Photos Each
              </p>
              {capabilities.isHeartGuide && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[var(--color-hairline)] bg-[var(--color-surface)] px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--color-ink)]">
                  <Lock className="h-2.5 w-2.5" />
                  Locked
                </span>
              )}
            </div>
          </div>

          {/* STEP 4 — CUSTOMIZE TEMPLATES */}
          {stage === 'template' && (
            <div className="space-y-4">
              {/* Heart Guide Layout Lock Notice OR 12+ Print Layout Gallery */}
              {capabilities.isHeartGuide ? (
                <div className="border border-[var(--color-hairline)] bg-[var(--color-surface)] p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-ink)]">
                      <Lock className="h-3.5 w-3.5" />
                      Heart Guide Frame Layout
                    </span>
                    <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--color-ink-muted)]">
                      Locked · {totalFrames} Frames
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-ink-muted)]">
                    Heart Guide layout is locked to preserve the shared heart composition. You can still customize colors, backgrounds, text, and photos.
                  </p>
                </div>
              ) : (
                <LayoutGallery
                  totalPhotos={totalFrames}
                  selectedLayoutId={customization.layoutId}
                  photoStyle={session.photo_style}
                  cornerRadius={customization.cornerRadius}
                  onSelectLayout={(layoutId) =>
                    setCustomization((prev) => ({ ...prev, layoutId }))
                  }
                />
              )}

              <div className="border-t border-[var(--color-hairline)] pt-4">
                <span className="mb-2 block text-xs font-medium text-[var(--color-ink-muted)]">
                  Paper &amp; Aesthetic Theme
                </span>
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
              </div>

              <div className="flex items-center justify-between border border-[var(--color-hairline)] bg-[var(--color-surface)] px-3 py-2 text-xs">
                <span className="font-medium text-[var(--color-ink)]">
                  {isHeartStyle ? 'Heart Layout' : 'Session Layout'}: {totalFrames} Frames
                </span>
                <span className="font-mono text-[11px] text-[var(--color-ink-muted)]">
                  {session.photo_count} Photos Each
                </span>
              </div>

              <div className="grid max-h-72 grid-cols-1 gap-2 overflow-y-auto pr-1">
                {categoryTemplates.map((tpl) => {
                  const active = tpl.id === selectedTemplateId;
                  const isPolaroid = tpl.borderStyle === 'polaroid';
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => handleSelectTemplate(tpl.id)}
                      className={`flex items-center justify-between gap-3 border p-2.5 text-left transition-colors ${
                        active
                          ? 'border-[var(--color-ink)] bg-[var(--color-stone-warm)]/60 ring-1 ring-[var(--color-ink)]'
                          : 'border-[var(--color-hairline)] bg-[var(--color-surface)] hover:border-[var(--color-ink-muted)]'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        {/* Dynamic Mini Frame Preview (4, 6, or 8 slots) */}
                        <div
                          className="shrink-0 p-1.5"
                          style={{
                            backgroundColor: tpl.backgroundColor,
                            border: `1px solid ${tpl.borderColor}`,
                          }}
                          aria-hidden="true"
                        >
                          <div
                            className={`grid grid-cols-2 ${
                              session.photo_style === 'together-heart' ? 'gap-[1px]' : 'gap-[2px]'
                            }`}
                          >
                            {previewRows.map((rowIdx) =>
                              [0, 1].map((colIdx) => (
                                <span
                                  key={`${tpl.id}-slot-${rowIdx}-${colIdx}`}
                                  className="block h-2.5 w-3"
                                  style={{
                                    backgroundColor: isPolaroid ? tpl.frameColor : tpl.surfaceColor,
                                    border: `1px solid ${tpl.borderColor}`,
                                  }}
                                />
                              ))
                            )}
                          </div>
                        </div>

                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-[var(--color-ink)]">
                            {tpl.name}
                          </p>
                          <p className="truncate text-[11px] text-[var(--color-ink-muted)]">
                            {totalFrames} Frames · {session.photo_count} Each ·{' '}
                            {tpl.borderStyle.replace('-', ' ')}
                          </p>
                        </div>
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
                {capabilities.canEditFrameLayout && !activeLayout && (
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
                )}

                <div className={`grid gap-3 ${capabilities.canEditFrameLayout ? 'grid-cols-2' : 'grid-cols-1'}`}>
                  {capabilities.canEditFrameLayout && (
                    <div>
                      <span className="mb-1.5 block text-xs font-medium text-[var(--color-ink-muted)]">
                        Photo Spacing
                      </span>
                      <div className="grid grid-cols-3 gap-1">
                        {(
                          [
                            { id: 'tight', label: 'S' },
                            { id: 'balanced', label: 'M' },
                            { id: 'airy', label: 'L' },
                          ] as { id: PhotoSpacing; label: string }[]
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              setCustomization((prev) => ({ ...prev, spacing: opt.id }))
                            }
                            className={`border py-1.5 text-xs font-medium ${
                              customization.spacing === opt.id
                                ? 'border-[var(--color-ink)] bg-[var(--color-ink)] text-[var(--color-linen)]'
                                : 'border-[var(--color-hairline)] bg-[var(--color-surface)] text-[var(--color-ink)]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div>
                    <span className="mb-1.5 block text-xs font-medium text-[var(--color-ink-muted)]">
                      Corner Radius
                    </span>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          { id: 'none', label: 'Sharp' },
                          { id: 'subtle', label: 'Soft' },
                          { id: 'rounded', label: 'Round' },
                        ] as { id: CornerRadius; label: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            setCustomization((prev) => ({
                              ...prev,
                              cornerRadius: opt.id,
                            }))
                          }
                          className={`border py-1.5 text-[11px] font-medium ${
                            customization.cornerRadius === opt.id
                              ? 'border-[var(--color-ink)] bg-[var(--color-ink)] text-[var(--color-linen)]'
                              : 'border-[var(--color-hairline)] bg-[var(--color-surface)] text-[var(--color-ink)]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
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

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="text-xs font-medium text-[var(--color-ink-muted)]">
                      Border Color
                    </span>
                    <span className="font-mono text-[10px] text-[var(--color-ink-muted)]">
                      {TEXT_COLOR_SWATCHES.find(
                        (s) => s.value === (customization.borderColor ?? '')
                      )?.label ?? 'Template Default'}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2" role="group" aria-label="Border color">
                    {TEXT_COLOR_SWATCHES.map((swatch) => {
                      const active = (customization.borderColor ?? '') === swatch.value;
                      return (
                        <button
                          key={`border-${swatch.label}`}
                          type="button"
                          title={`Border: ${swatch.label}`}
                          aria-label={`Border color ${swatch.label}`}
                          aria-pressed={active}
                          onClick={() =>
                            setCustomization((prev) => ({
                              ...prev,
                              borderColor: swatch.value,
                            }))
                          }
                          className={`h-7 w-7 rounded-full border transition-transform ${
                            active
                              ? 'scale-110 border-[var(--color-ink)] ring-2 ring-[var(--color-ink)] ring-offset-2 ring-offset-[var(--color-surface-subtle)]'
                              : 'border-[var(--color-ink)]/30 hover:scale-105'
                          }`}
                          style={{
                            backgroundColor: swatch.value || template.borderColor,
                          }}
                        />
                      );
                    })}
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

              <div>
                <span className="mb-1.5 block text-xs font-medium text-[var(--color-ink-muted)]">
                  Alignment
                </span>
                <div className="grid grid-cols-3 gap-1.5">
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
            <div className="flex flex-col gap-3">
              {/* Format Toggle: High-Quality PNG or Smaller JPEG */}
              <div>
                <span className="mb-1.5 block font-mono text-[11px] uppercase tracking-wider text-[var(--color-ink-muted)]">
                  Export Format
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'png', label: 'PNG · High Quality' },
                      { id: 'jpeg', label: 'JPEG · Smaller File' },
                    ] as { id: ExportFormat; label: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setExportFormat(opt.id);
                        setDownloadError(null);
                      }}
                      className={`h-9 border text-xs font-medium transition-colors ${
                        exportFormat === opt.id
                          ? 'border-[var(--color-ink)] bg-[var(--color-ink)] text-[var(--color-linen)]'
                          : 'border-[var(--color-hairline)] bg-[var(--color-surface)] text-[var(--color-ink)] hover:border-[var(--color-ink)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Primary Mobile-Friendly Save & Share Actions */}
              <button
                type="button"
                onClick={() => void handleSavePhoto()}
                disabled={(!collageBlob && !collageDataUrl) || isComposing || isExporting}
                className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[var(--color-ink)] px-5 text-sm font-medium text-[var(--color-linen)] transition-opacity hover:opacity-90 disabled:opacity-40"
              >
                {downloadFeedback ? (
                  <>
                    <Check className="h-4 w-4" aria-hidden="true" />
                    <span>{downloadFeedback}</span>
                  </>
                ) : (
                  <>
                    <Download className="h-4 w-4" aria-hidden="true" />
                    <span>{isExporting ? 'Preparing Photo…' : 'Save Photo'}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => void handleSharePhoto()}
                disabled={(!collageBlob && !collageDataUrl) || isComposing || isExporting}
                className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full border border-[var(--color-ink)] bg-[var(--color-surface)] px-5 text-sm font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-stone-warm)] disabled:opacity-40"
              >
                {shareFeedback ? (
                  <>
                    <Check className="h-4 w-4" aria-hidden="true" />
                    <span>{shareFeedback}</span>
                  </>
                ) : (
                  <>
                    <Share2 className="h-4 w-4" aria-hidden="true" />
                    <span>Share Photo</span>
                  </>
                )}
              </button>

              {/* iOS Save-to-Photos Fallback Guidance */}
              {(showIosSaveTip || isIosDevice()) && collageDataUrl && (
                <div className="border border-[var(--color-hairline)] bg-[var(--color-surface)] p-3 text-xs leading-relaxed text-[var(--color-ink-muted)]">
                  <p className="font-medium text-[var(--color-ink)]">
                    Tip for iPhone &amp; iPad:
                  </p>
                  <p className="mt-0.5">
                    Tap <strong>Save Photo</strong> and choose{' '}
                    <strong>Save Image</strong> in the Share Sheet, or press and
                    hold the finished photo preview to save directly to Photos.
                  </p>
                </div>
              )}

              {/* Export Error with Safe Retry */}
              {downloadError && (
                <div
                  role="alert"
                  className="flex items-start justify-between gap-2 border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] px-3.5 py-2.5 text-xs text-[var(--color-danger-text)]"
                >
                  <div className="flex items-start gap-2">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{downloadError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleSavePhoto()}
                    className="shrink-0 font-semibold underline"
                  >
                    Retry
                  </button>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onStageChange?.('template')}
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full border border-[var(--color-hairline)] px-3 text-xs font-medium text-[var(--color-ink)] transition-colors hover:border-[var(--color-ink)]"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Edit Design</span>
                </button>

                <Link
                  to="/create"
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full border border-[var(--color-hairline)] px-3 text-xs font-medium text-[var(--color-ink-muted)] transition-colors hover:border-[var(--color-ink)] hover:text-[var(--color-ink)]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>New Booth</span>
                </Link>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
