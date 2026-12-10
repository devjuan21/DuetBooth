import { useEffect, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowLeft,
  ArrowRight,
  Check,
  Eraser,
  RefreshCw,
} from 'lucide-react';
import { composeCollaborativeCollage } from '../lib/collageComposer';
import {
  getTemplateById,
  PHOTOBOOTH_TEMPLATES,
  TEMPLATE_CATEGORIES,
} from '../templates/photoboothTemplates';
import type {
  CapturedPhoto,
  FontSize,
  FontStyle,
  TemplateCategory,
  TemplateCustomization,
  TemplateId,
  TextAlignment,
  TextPosition,
} from '../types/photobooth';

interface TemplateAndTextStudioProps {
  mode: 'template' | 'text';
  participantName: string;
  partnerName?: string;
  capturedPhotos: CapturedPhoto[];
  selectedTemplateId: TemplateId;
  onSelectTemplate: (id: TemplateId) => void;
  customization: TemplateCustomization;
  onChangeCustomization: (next: TemplateCustomization) => void;
  onBack: () => void;
  onNext: () => void;
  nextLabel: string;
  isSubmitting?: boolean;
}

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

export function TemplateAndTextStudio({
  mode,
  participantName,
  partnerName = '',
  capturedPhotos,
  selectedTemplateId,
  onSelectTemplate,
  customization,
  onChangeCustomization,
  onBack,
  onNext,
  nextLabel,
  isSubmitting = false,
}: TemplateAndTextStudioProps) {
  const template = getTemplateById(selectedTemplateId);
  const [activeCategory, setActiveCategory] = useState<TemplateCategory>(
    template.category
  );
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isRendering, setIsRendering] = useState(true);

  useEffect(() => {
    if (capturedPhotos.length === 0) return;
    let cancelled = false;
    setIsRendering(true);

    void composeCollaborativeCollage({
      creatorName: participantName,
      guestName: partnerName,
      creatorPhotos: capturedPhotos.map((p) => p.dataUrl),
      guestPhotos: [],
      template,
      sessionDate: new Date().toISOString(),
      customization,
    })
      .then((res) => {
        if (!cancelled) {
          setPreviewUrl(res.dataUrl);
          setIsRendering(false);
        }
      })
      .catch(() => {
        if (!cancelled) setIsRendering(false);
      });

    return () => {
      cancelled = true;
    };
  }, [capturedPhotos, participantName, partnerName, template, customization]);

  const categoryTemplates = PHOTOBOOTH_TEMPLATES.filter(
    (t) => t.category === activeCategory
  );

  const handleClearText = () => {
    onChangeCustomization({
      ...customization,
      caption: '',
      message: '',
      customNames: '',
      textColor: '',
      fontSize: 'medium',
      textAlign: 'center',
      textPosition: 'bottom',
      showDate: true,
    });
  };

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl text-[var(--color-ink)] sm:text-4xl">
            {mode === 'template' ? 'Customize Template' : 'Add Text (Optional)'}
          </h1>
          <p className="mt-1 text-sm text-[var(--color-ink-muted)]">
            {mode === 'template'
              ? 'Preview your actual captured photos in any Polaroid or strip design.'
              : 'Personalize your strip with an optional caption, message, font, or leave it blank.'}
          </p>
        </div>

        <button
          type="button"
          onClick={onBack}
          disabled={isSubmitting}
          className="inline-flex h-10 items-center gap-1.5 text-sm font-medium text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] disabled:opacity-40"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{mode === 'template' ? 'Back to Camera' : 'Back to Templates'}</span>
        </button>
      </div>

      <div className="grid gap-8 lg:grid-cols-[0.95fr_1.05fr] lg:items-start">
        {/* Live Preview of User's Actual Captured Photos */}
        <div className="flex flex-col items-center justify-center border border-[var(--color-hairline)] bg-[var(--color-stone-warm)]/60 p-5 sm:p-8">
          <div className="mb-3 flex w-full items-center justify-between font-mono text-[11px] uppercase tracking-wider text-[var(--color-ink-muted)]">
            <span>Live Photo Preview</span>
            <span>{template.name}</span>
          </div>

          {isRendering && !previewUrl ? (
            <div className="flex min-h-[380px] items-center justify-center gap-2 text-sm text-[var(--color-ink-muted)]">
              <RefreshCw className="h-4 w-4 animate-spin" />
              <span>Rendering preview…</span>
            </div>
          ) : previewUrl ? (
            <img
              src={previewUrl}
              alt="Live preview of your captured photos in the selected template"
              className="max-h-[68vh] w-auto max-w-full border border-black/10 object-contain"
            />
          ) : null}
        </div>

        {/* Right Controls: Step 3 (Templates) or Step 4 (Text) */}
        <div className="border border-[var(--color-hairline)] bg-[var(--color-surface-subtle)] p-5 sm:p-6">
          {mode === 'template' ? (
            <div>
              {/* Category Filter Tabs */}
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
                    aria-selected={activeCategory === cat.id}
                    onClick={() => setActiveCategory(cat.id)}
                    className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                      activeCategory === cat.id
                        ? 'border-[var(--color-ink)] bg-[var(--color-ink)] text-[var(--color-linen)]'
                        : 'border-[var(--color-hairline)] bg-[var(--color-surface)] text-[var(--color-ink)] hover:border-[var(--color-ink)]'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              <div className="mt-4 grid max-h-[420px] gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2">
                {categoryTemplates.map((tpl) => {
                  const selected = tpl.id === selectedTemplateId;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => {
                        onSelectTemplate(tpl.id);
                        onChangeCustomization({
                          ...customization,
                          fontStyle: tpl.fontStyle,
                          borderThickness: tpl.borderThickness,
                          arrangement: tpl.defaultArrangement,
                        });
                      }}
                      aria-pressed={selected}
                      className={`flex flex-col justify-between border p-3.5 text-left transition-colors ${
                        selected
                          ? 'border-[var(--color-ink)] bg-[var(--color-stone-warm)]/60 ring-1 ring-[var(--color-ink)]'
                          : 'border-[var(--color-hairline)] bg-[var(--color-surface)] hover:border-[var(--color-ink-muted)]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h2 className="font-serif text-lg leading-snug text-[var(--color-ink)]">
                          {tpl.name}
                        </h2>
                        {selected && (
                          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--color-ink)] text-[var(--color-linen)]">
                            <Check className="h-3 w-3" />
                          </span>
                        )}
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs text-[var(--color-ink-muted)]">
                        {tpl.subtitle}
                      </p>
                      <div className="mt-3 flex items-center justify-between">
                        <div className="flex items-center gap-1">
                          {tpl.swatchColors.map((hex, i) => (
                            <span
                              key={`${tpl.id}-${i}`}
                              className="h-3.5 w-3.5 rounded-full border border-black/15"
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </div>
                        <span className="font-mono text-[10px] uppercase text-[var(--color-ink-muted)]">
                          {tpl.borderStyle.replace('-', ' ')}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-serif text-2xl text-[var(--color-ink)]">
                  Text &amp; Typography
                </h2>
                <button
                  type="button"
                  onClick={handleClearText}
                  className="inline-flex items-center gap-1 text-xs text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
                >
                  <Eraser className="h-3.5 w-3.5" />
                  <span>Reset Text</span>
                </button>
              </div>

              <div>
                <label
                  htmlFor="step4-caption"
                  className="mb-1.5 block text-xs font-medium text-[var(--color-ink-muted)]"
                >
                  Caption or Phrase (optional)
                </label>
                <input
                  id="step4-caption"
                  type="text"
                  maxLength={42}
                  placeholder="Write your own caption…"
                  value={customization.caption ?? ''}
                  onChange={(e) =>
                    onChangeCustomization({ ...customization, caption: e.target.value })
                  }
                  className="h-10 w-full border border-[var(--color-hairline)] bg-[var(--color-surface)] px-3 text-sm text-[var(--color-ink)] focus:border-[var(--color-ink)] focus:outline-none"
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {CAPTION_SUGGESTIONS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() =>
                        onChangeCustomization({ ...customization, caption: s })
                      }
                      className="border border-[var(--color-hairline)] bg-[var(--color-linen)] px-2.5 py-1 text-[11px] text-[var(--color-ink-muted)] hover:border-[var(--color-ink)] hover:text-[var(--color-ink)]"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor="step4-message"
                  className="mb-1.5 block text-xs font-medium text-[var(--color-ink-muted)]"
                >
                  Short Message (optional)
                </label>
                <input
                  id="step4-message"
                  type="text"
                  maxLength={52}
                  placeholder="Optional note beneath names…"
                  value={customization.message ?? ''}
                  onChange={(e) =>
                    onChangeCustomization({ ...customization, message: e.target.value })
                  }
                  className="h-10 w-full border border-[var(--color-hairline)] bg-[var(--color-surface)] px-3 text-sm text-[var(--color-ink)] focus:border-[var(--color-ink)] focus:outline-none"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="step4-names"
                    className="mb-1.5 block text-xs font-medium text-[var(--color-ink-muted)]"
                  >
                    Display Names Label (optional)
                  </label>
                  <input
                    id="step4-names"
                    type="text"
                    maxLength={40}
                    placeholder={participantName}
                    value={customization.customNames ?? ''}
                    onChange={(e) =>
                      onChangeCustomization({
                        ...customization,
                        customNames: e.target.value,
                      })
                    }
                    className="h-10 w-full border border-[var(--color-hairline)] bg-[var(--color-surface)] px-3 text-sm text-[var(--color-ink)] focus:border-[var(--color-ink)] focus:outline-none"
                  />
                </div>

                <div className="flex items-end pb-2">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-[var(--color-ink)]">
                    <input
                      type="checkbox"
                      checked={customization.showDate !== false}
                      onChange={(e) =>
                        onChangeCustomization({
                          ...customization,
                          showDate: e.target.checked,
                        })
                      }
                      className="h-4 w-4 accent-[var(--color-ink)]"
                    />
                    <span>Include session date</span>
                  </label>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <span className="mb-1.5 block text-xs font-medium text-[var(--color-ink-muted)]">
                    Font Style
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
                          onChangeCustomization({ ...customization, fontStyle: f.id })
                        }
                        className={`border py-1.5 text-xs font-medium ${
                          (customization.fontStyle ?? template.fontStyle) === f.id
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
                    Font Size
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
                          onChangeCustomization({ ...customization, fontSize: sz.id })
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

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <span className="mb-1.5 block text-xs font-medium text-[var(--color-ink-muted)]">
                    Text Alignment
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
                          onChangeCustomization({ ...customization, textAlign: id })
                        }
                        className={`flex h-9 items-center justify-center border ${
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
                    Text Position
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
                          onChangeCustomization({ ...customization, textPosition: pos.id })
                        }
                        className={`h-9 border text-xs font-medium ${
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
                    const active = (customization.textColor ?? '') === sw.value;
                    return (
                      <button
                        key={sw.label}
                        type="button"
                        title={sw.label}
                        aria-label={sw.label}
                        onClick={() =>
                          onChangeCustomization({ ...customization, textColor: sw.value })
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
            </div>
          )}

          {/* Action Footer */}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-hairline)] pt-5">
            <button
              type="button"
              onClick={onBack}
              disabled={isSubmitting}
              className="inline-flex h-11 items-center gap-1.5 rounded-full border border-[var(--color-hairline)] px-5 text-sm font-medium text-[var(--color-ink)] hover:border-[var(--color-ink)] disabled:opacity-40"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Back</span>
            </button>

            <button
              type="button"
              onClick={onNext}
              disabled={isSubmitting}
              className="inline-flex h-11 items-center gap-2 rounded-full bg-[var(--color-ink)] px-7 text-sm font-medium text-[var(--color-linen)] transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              <span>{isSubmitting ? 'Uploading Photos…' : nextLabel}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
