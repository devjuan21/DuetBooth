import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Crop,
  Move,
  RefreshCw,
  Replace,
  RotateCcw,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { ComposedFrameBox, FramePlacement } from '../types/photobooth';

export interface TrayPhotoItem {
  key: string; // 'creator:0' | 'guest:1'
  role: 'creator' | 'guest';
  index: number;
  label: string;
  url: string;
}

interface InteractiveCollageEditorProps {
  creatorName: string;
  guestName: string;
  trayPhotos: TrayPhotoItem[];
  collageDataUrl: string | null;
  frameBoxes: ComposedFrameBox[];
  framePlacements: Record<number, FramePlacement>;
  isComposing: boolean;
  composeError: string | null;
  interactive: boolean;
  canReassignFrames?: boolean;
  onUpdateSlot: (slotIndex: number, next: FramePlacement) => void;
  onSwapSlots: (fromSlot: number, toSlot: number) => void;
  onResetAllPlacements: () => void;
}

const DEFAULT_TRANSFORM = { offsetX: 0, offsetY: 0, zoom: 1 };

function clamp(val: number, min: number, max: number) {
  return Math.max(min, Math.min(max, val));
}

export function InteractiveCollageEditor({
  creatorName,
  guestName,
  trayPhotos,
  collageDataUrl,
  frameBoxes,
  framePlacements,
  isComposing,
  composeError,
  interactive,
  canReassignFrames = true,
  onUpdateSlot,
  onSwapSlots,
  onResetAllPlacements,
}: InteractiveCollageEditorProps) {
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);
  const [cropModeSlot, setCropModeSlot] = useState<number | null>(null);
  const [showReplacePicker, setShowReplacePicker] = useState(false);
  const [dragOverSlot, setDragOverSlot] = useState<number | null>(null);
  const [draggingPayload, setDraggingPayload] = useState<
    | { type: 'tray'; photoKey: string; url: string }
    | { type: 'slot'; slotIndex: number; photoKey: string; url: string }
    | null
  >(null);
  const [touchGhost, setTouchGhost] = useState<{
    x: number;
    y: number;
    url: string;
  } | null>(null);

  const previewContainerRef = useRef<HTMLDivElement | null>(null);
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const panStartRef = useRef<{
    slotIndex: number;
    startX: number;
    startY: number;
    initOffsetX: number;
    initOffsetY: number;
    frameW: number;
    frameH: number;
    zoom: number;
  } | null>(null);
  const pinchStartRef = useRef<{
    slotIndex: number;
    dist: number;
    initZoom: number;
  } | null>(null);

  // Clear selection if layout changed to fewer frames
  useEffect(() => {
    if (selectedSlot !== null && !frameBoxes.some((b) => b.slotIndex === selectedSlot)) {
      setSelectedSlot(null);
      setCropModeSlot(null);
      setShowReplacePicker(false);
    }
  }, [frameBoxes, selectedSlot]);

  const photoMap = useMemo(() => {
    const map = new Map<string, TrayPhotoItem>();
    for (const p of trayPhotos) map.set(p.key, p);
    return map;
  }, [trayPhotos]);

  const usedPhotoKeys = useMemo(() => {
    const used = new Set<string>();
    for (const box of frameBoxes) {
      if (box.assignedPhotoKey) used.add(box.assignedPhotoKey);
    }
    return used;
  }, [frameBoxes]);

  const creatorTray = useMemo(
    () => trayPhotos.filter((p) => p.role === 'creator'),
    [trayPhotos]
  );
  const guestTray = useMemo(
    () => trayPhotos.filter((p) => p.role === 'guest'),
    [trayPhotos]
  );

  const getSlotPlacement = (slotIndex: number): FramePlacement => {
    const custom = framePlacements[slotIndex];
    if (custom) return custom;
    const box = frameBoxes.find((b) => b.slotIndex === slotIndex);
    return {
      photoKey: box?.assignedPhotoKey ?? box?.defaultPhotoKey ?? null,
      ...DEFAULT_TRANSFORM,
    };
  };

  const assignPhotoToSlot = (slotIndex: number, photoKey: string) => {
    onUpdateSlot(slotIndex, {
      photoKey,
      offsetX: 0,
      offsetY: 0,
      zoom: 1,
    });
    setSelectedSlot(slotIndex);
    setShowReplacePicker(false);
  };

  const handleDropOnSlot = (
    targetSlot: number,
    payload: typeof draggingPayload
  ) => {
    if (!canReassignFrames || !payload) return;
    if (payload.type === 'tray') {
      assignPhotoToSlot(targetSlot, payload.photoKey);
    } else if (payload.type === 'slot' && payload.slotIndex !== targetSlot) {
      onSwapSlots(payload.slotIndex, targetSlot);
      setSelectedSlot(targetSlot);
    }
    setDragOverSlot(null);
    setDraggingPayload(null);
    setTouchGhost(null);
  };

  // Touch drag from photo tray (pointer events for reliable mobile touch drag-and-drop)
  const handleTrayTouchStart = (
    e: React.PointerEvent<HTMLButtonElement>,
    item: TrayPhotoItem
  ) => {
    if (e.pointerType !== 'touch' || !interactive) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDraggingPayload({ type: 'tray', photoKey: item.key, url: item.url });
    setTouchGhost({ x: e.clientX, y: e.clientY, url: item.url });
  };

  const handleTrayTouchMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType !== 'touch' || !draggingPayload) return;
    setTouchGhost({ x: e.clientX, y: e.clientY, url: draggingPayload.url });
    const els = document.elementsFromPoint(e.clientX, e.clientY);
    const slotEl = els.find((el) => el.getAttribute('data-slot-index') !== null);
    if (slotEl) {
      setDragOverSlot(Number(slotEl.getAttribute('data-slot-index')));
    } else {
      setDragOverSlot(null);
    }
  };

  const handleTrayTouchEnd = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType !== 'touch' || !draggingPayload) return;
    const els = document.elementsFromPoint(e.clientX, e.clientY);
    const slotEl = els.find((el) => el.getAttribute('data-slot-index') !== null);
    if (slotEl) {
      handleDropOnSlot(Number(slotEl.getAttribute('data-slot-index')), draggingPayload);
    } else {
      setDragOverSlot(null);
      setDraggingPayload(null);
      setTouchGhost(null);
    }
  };

  // Pan & Pinch-to-Zoom inside a frame when in crop mode
  const handleFramePointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    slotIndex: number
  ) => {
    if (!interactive) return;
    setSelectedSlot(slotIndex);

    if (cropModeSlot !== slotIndex) return;

    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    const placement = getSlotPlacement(slotIndex);
    if (!placement.photoKey) return;

    if (activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      pinchStartRef.current = {
        slotIndex,
        dist: Math.max(10, dist),
        initZoom: placement.zoom,
      };
      panStartRef.current = null;
    } else if (activePointersRef.current.size === 1) {
      const rect = e.currentTarget.getBoundingClientRect();
      panStartRef.current = {
        slotIndex,
        startX: e.clientX,
        startY: e.clientY,
        initOffsetX: placement.offsetX,
        initOffsetY: placement.offsetY,
        frameW: Math.max(40, rect.width),
        frameH: Math.max(40, rect.height),
        zoom: placement.zoom,
      };
    }
  };

  const handleFramePointerMove = (
    e: React.PointerEvent<HTMLDivElement>,
    slotIndex: number
  ) => {
    if (cropModeSlot !== slotIndex) return;
    if (!activePointersRef.current.has(e.pointerId)) return;
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    const placement = getSlotPlacement(slotIndex);
    if (!placement.photoKey) return;

    if (activePointersRef.current.size === 2 && pinchStartRef.current?.slotIndex === slotIndex) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const nextZoom = clamp(
        pinchStartRef.current.initZoom * (dist / pinchStartRef.current.dist),
        1,
        3
      );
      onUpdateSlot(slotIndex, {
        ...placement,
        zoom: Number(nextZoom.toFixed(2)),
      });
      return;
    }

    if (panStartRef.current?.slotIndex === slotIndex) {
      const dx = e.clientX - panStartRef.current.startX;
      const dy = e.clientY - panStartRef.current.startY;
      // Scale sensitivity so dragging feels natural at any zoom level
      const sensitivity = 2.4 / Math.max(1, panStartRef.current.zoom * 0.7);
      const nextX = clamp(
        panStartRef.current.initOffsetX + (dx / panStartRef.current.frameW) * sensitivity,
        -1,
        1
      );
      const nextY = clamp(
        panStartRef.current.initOffsetY + (dy / panStartRef.current.frameH) * sensitivity,
        -1,
        1
      );
      onUpdateSlot(slotIndex, {
        ...placement,
        offsetX: Number(nextX.toFixed(3)),
        offsetY: Number(nextY.toFixed(3)),
      });
    }
  };

  const handleFramePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      pinchStartRef.current = null;
    }
    if (activePointersRef.current.size === 0) {
      panStartRef.current = null;
    }
  };

  const selectedPlacement =
    selectedSlot !== null ? getSlotPlacement(selectedSlot) : null;
  const hasCustomPlacements = Object.keys(framePlacements).length > 0;

  return (
    <div className="flex flex-col gap-4">
      {/* Photo Tray (only shown in interactive customize mode when frame layout is unlocked) */}
      {interactive && !canReassignFrames && (
        <div className="flex items-center justify-between border border-[var(--color-hairline)] bg-[var(--color-surface-subtle)] px-4 py-3 text-xs text-[var(--color-ink-muted)]">
          <span>
            Click or double-click any heart frame to zoom and reposition your photo inside its slot.
          </span>
          {hasCustomPlacements && (
            <button
              type="button"
              onClick={() => {
                onResetAllPlacements();
                setCropModeSlot(null);
              }}
              className="ml-3 inline-flex shrink-0 items-center gap-1 font-mono text-[11px] text-[var(--color-ink)] hover:underline"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Reset Zoom</span>
            </button>
          )}
        </div>
      )}

      {interactive && canReassignFrames && trayPhotos.length > 0 && (
        <div className="border border-[var(--color-hairline)] bg-[var(--color-surface-subtle)] p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--color-ink)]">
                Captured Photo Tray
              </p>
              <p className="text-xs text-[var(--color-ink-muted)]">
                Drag a photo into a frame to get started. Double-click any frame to zoom &amp; reposition.
              </p>
            </div>
            {hasCustomPlacements && (
              <button
                type="button"
                onClick={() => {
                  onResetAllPlacements();
                  setCropModeSlot(null);
                }}
                className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset All Frames</span>
              </button>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {[
              { title: `${creatorName}'s Photos`, items: creatorTray },
              { title: `${guestName}'s Photos`, items: guestTray },
            ].map((group) => (
              <div key={group.title} className="space-y-1.5">
                <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--color-ink-muted)]">
                  {group.title} ({group.items.length})
                </p>
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {group.items.map((item) => {
                    const isUsed = usedPhotoKeys.has(item.key);
                    return (
                      <button
                        key={item.key}
                        type="button"
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.effectAllowed = 'copyMove';
                          e.dataTransfer.setData('text/plain', item.key);
                          setDraggingPayload({
                            type: 'tray',
                            photoKey: item.key,
                            url: item.url,
                          });
                        }}
                        onDragEnd={() => {
                          setDraggingPayload(null);
                          setDragOverSlot(null);
                        }}
                        onPointerDown={(e) => handleTrayTouchStart(e, item)}
                        onPointerMove={handleTrayTouchMove}
                        onPointerUp={handleTrayTouchEnd}
                        onClick={() => {
                          if (selectedSlot !== null) {
                            assignPhotoToSlot(selectedSlot, item.key);
                          }
                        }}
                        title={`Drag ${item.label} into a frame`}
                        className="group relative h-16 w-20 shrink-0 cursor-grab overflow-hidden border border-[var(--color-hairline)] bg-[var(--color-matte)] active:cursor-grabbing touch-none hover:border-[var(--color-ink)]"
                      >
                        <img
                          src={item.url}
                          alt={item.label}
                          draggable={false}
                          className="h-full w-full object-cover"
                        />
                        <span
                          className={`absolute bottom-0.5 right-0.5 rounded px-1 py-0.5 font-mono text-[8px] leading-none ${
                            isUsed
                              ? 'bg-[var(--color-ink)]/85 text-[var(--color-linen)]'
                              : 'bg-amber-500/90 text-black'
                          }`}
                        >
                          {isUsed ? 'Used' : 'Unused'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Interactive Template Preview Canvas */}
      <div className="flex flex-col items-center justify-center border border-[var(--color-hairline)] bg-[var(--color-stone-warm)]/60 p-4 sm:p-8">
        {isComposing && !collageDataUrl ? (
          <div className="flex min-h-[440px] flex-col items-center justify-center gap-3 text-center">
            <RefreshCw className="h-6 w-6 animate-spin text-[var(--color-ink)]" />
            <p className="font-serif text-2xl text-[var(--color-ink)]">
              Combining your photos…
            </p>
          </div>
        ) : composeError ? (
          <div className="py-16 text-center">
            <p className="text-sm text-red-700">{composeError}</p>
          </div>
        ) : collageDataUrl ? (
          <div
            ref={previewContainerRef}
            className="relative inline-block max-w-full select-none"
          >
            <img
              src={collageDataUrl}
              alt={`Collaborative photobooth collage for ${creatorName} and ${guestName}`}
              draggable={false}
              className="block max-h-[72vh] w-auto max-w-full border border-black/10 object-contain"
            />

            {/* Interactive Frame Hitboxes (aligned 1:1 with canvas frameBoxes) */}
            {interactive &&
              frameBoxes.map((box) => {
                const isSelected = selectedSlot === box.slotIndex;
                const isCropMode = cropModeSlot === box.slotIndex;
                const isDragOver = dragOverSlot === box.slotIndex;
                const slotPhoto = box.assignedPhotoKey
                  ? photoMap.get(box.assignedPhotoKey)
                  : null;

                return (
                  <div
                    key={`interactive-slot-${box.slotIndex}`}
                    data-slot-index={box.slotIndex}
                    role="button"
                    tabIndex={0}
                    aria-label={`Frame ${box.slotIndex + 1}${
                      slotPhoto ? `, ${slotPhoto.label}` : ', empty'
                    }`}
                    draggable={canReassignFrames && !isCropMode && Boolean(slotPhoto)}
                    onDragStart={(e) => {
                      if (!canReassignFrames || isCropMode || !slotPhoto) return;
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', `slot:${box.slotIndex}`);
                      setDraggingPayload({
                        type: 'slot',
                        slotIndex: box.slotIndex,
                        photoKey: slotPhoto.key,
                        url: slotPhoto.url,
                      });
                    }}
                    onDragEnd={() => {
                      setDraggingPayload(null);
                      setDragOverSlot(null);
                    }}
                    onDragOver={(e) => {
                      if (!canReassignFrames) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect =
                        draggingPayload?.type === 'slot' ? 'move' : 'copy';
                      if (dragOverSlot !== box.slotIndex) {
                        setDragOverSlot(box.slotIndex);
                      }
                    }}
                    onDragLeave={() => {
                      if (dragOverSlot === box.slotIndex) setDragOverSlot(null);
                    }}
                    onDrop={(e) => {
                      if (!canReassignFrames) return;
                      e.preventDefault();
                      handleDropOnSlot(box.slotIndex, draggingPayload);
                    }}
                    onClick={() => {
                      setSelectedSlot(box.slotIndex);
                      if (cropModeSlot !== null && cropModeSlot !== box.slotIndex) {
                        setCropModeSlot(null);
                      }
                    }}
                    onDoubleClick={() => {
                      setSelectedSlot(box.slotIndex);
                      setCropModeSlot((prev) =>
                        prev === box.slotIndex ? null : box.slotIndex
                      );
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedSlot(box.slotIndex);
                      }
                    }}
                    onPointerDown={(e) => handleFramePointerDown(e, box.slotIndex)}
                    onPointerMove={(e) => handleFramePointerMove(e, box.slotIndex)}
                    onPointerUp={handleFramePointerUp}
                    onPointerCancel={handleFramePointerUp}
                    onWheel={(e) => {
                      if (!isCropMode) return;
                      e.preventDefault();
                      const current = getSlotPlacement(box.slotIndex);
                      if (!current.photoKey) return;
                      const delta = e.deltaY < 0 ? 0.12 : -0.12;
                      onUpdateSlot(box.slotIndex, {
                        ...current,
                        zoom: Number(clamp(current.zoom + delta, 1, 3).toFixed(2)),
                      });
                    }}
                    style={{
                      left: `${box.x * 100}%`,
                      top: `${box.y * 100}%`,
                      width: `${box.width * 100}%`,
                      height: `${box.height * 100}%`,
                    }}
                    className={`absolute transition-all ${
                      isCropMode ? 'cursor-move touch-none' : 'cursor-pointer'
                    } ${
                      isDragOver
                        ? 'z-20 bg-[var(--color-ink)]/25 ring-2 ring-inset ring-white'
                        : isCropMode
                        ? 'z-20 ring-2 ring-inset ring-amber-400'
                        : isSelected
                        ? 'z-10 ring-2 ring-inset ring-[var(--color-ink)]'
                        : 'hover:ring-1 hover:ring-inset hover:ring-white/80'
                    }`}
                  >
                    {isDragOver && (
                      <div className="flex h-full w-full items-center justify-center">
                        <span className="rounded bg-black/75 px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-white">
                          {draggingPayload?.type === 'slot' ? 'Swap Frame' : 'Drop Photo'}
                        </span>
                      </div>
                    )}

                    {!isDragOver && !box.assignedPhotoKey && (
                      <div className="flex h-full w-full items-center justify-center">
                        <span className="rounded bg-black/55 px-2 py-1 font-mono text-[9px] uppercase tracking-wider text-white">
                          Drop Photo
                        </span>
                      </div>
                    )}

                    {!isDragOver && isCropMode && (
                      <span className="pointer-events-none absolute left-1.5 top-1.5 inline-flex items-center gap-1 rounded bg-amber-400 px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase text-black">
                        <Move className="h-2.5 w-2.5" />
                        Drag to Pan
                      </span>
                    )}
                  </div>
                );
              })}
          </div>
        ) : null}

        {/* Selected Frame Controls Toolbar */}
        {interactive && selectedSlot !== null && selectedPlacement && (
          <div className="mt-4 w-full border border-[var(--color-hairline)] bg-[var(--color-surface)] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-hairline)] pb-2.5">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-semibold uppercase tracking-wider text-[var(--color-ink)]">
                  Frame {selectedSlot + 1}
                </span>
                <span className="font-mono text-[11px] text-[var(--color-ink-muted)]">
                  {selectedPlacement.photoKey
                    ? photoMap.get(selectedPlacement.photoKey)?.label ?? 'Assigned'
                    : 'Empty'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={!selectedPlacement.photoKey}
                  onClick={() =>
                    setCropModeSlot((prev) =>
                      prev === selectedSlot ? null : selectedSlot
                    )
                  }
                  className={`inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-[11px] font-medium transition-colors disabled:opacity-40 ${
                    cropModeSlot === selectedSlot
                      ? 'border-[var(--color-ink)] bg-[var(--color-ink)] text-[var(--color-linen)]'
                      : 'border-[var(--color-hairline)] text-[var(--color-ink)] hover:border-[var(--color-ink)]'
                  }`}
                >
                  <Crop className="h-3 w-3" />
                  <span>{cropModeSlot === selectedSlot ? 'Done Cropping' : 'Reposition'}</span>
                </button>

                {canReassignFrames && (
                  <button
                    type="button"
                    onClick={() => setShowReplacePicker((prev) => !prev)}
                    className="inline-flex h-7 items-center gap-1 rounded-full border border-[var(--color-hairline)] px-2.5 text-[11px] font-medium text-[var(--color-ink)] hover:border-[var(--color-ink)]"
                  >
                    <Replace className="h-3 w-3" />
                    <span>Replace</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={!selectedPlacement.photoKey}
                  onClick={() => {
                    onUpdateSlot(selectedSlot, {
                      ...selectedPlacement,
                      offsetX: 0,
                      offsetY: 0,
                      zoom: 1,
                    });
                  }}
                  className="inline-flex h-7 items-center gap-1 rounded-full border border-[var(--color-hairline)] px-2.5 text-[11px] font-medium text-[var(--color-ink)] hover:border-[var(--color-ink)] disabled:opacity-40"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Reset</span>
                </button>

                {canReassignFrames && (
                  <button
                    type="button"
                    disabled={!selectedPlacement.photoKey}
                    onClick={() => {
                      onUpdateSlot(selectedSlot, {
                        photoKey: null,
                        offsetX: 0,
                        offsetY: 0,
                        zoom: 1,
                      });
                      setCropModeSlot(null);
                    }}
                    className="inline-flex h-7 items-center gap-1 rounded-full border border-[var(--color-danger-border)] px-2.5 text-[11px] font-medium text-[var(--color-danger-text)] hover:bg-[var(--color-danger-bg)] disabled:opacity-40"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>Remove</span>
                  </button>
                )}
              </div>
            </div>

            {/* Zoom & Position Sliders */}
            {selectedPlacement.photoKey && (
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                <label className="flex flex-col gap-1">
                  <div className="flex items-center justify-between font-mono text-[10px] text-[var(--color-ink-muted)]">
                    <span className="inline-flex items-center gap-1">
                      <ZoomIn className="h-3 w-3" /> Zoom
                    </span>
                    <span>{selectedPlacement.zoom.toFixed(2)}×</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-label="Zoom out"
                      onClick={() =>
                        onUpdateSlot(selectedSlot, {
                          ...selectedPlacement,
                          zoom: Number(clamp(selectedPlacement.zoom - 0.15, 1, 3).toFixed(2)),
                        })
                      }
                      className="flex h-6 w-6 items-center justify-center border border-[var(--color-hairline)] text-[var(--color-ink)] hover:border-[var(--color-ink)]"
                    >
                      <ZoomOut className="h-3 w-3" />
                    </button>
                    <input
                      type="range"
                      min={1}
                      max={3}
                      step={0.05}
                      value={selectedPlacement.zoom}
                      onChange={(e) =>
                        onUpdateSlot(selectedSlot, {
                          ...selectedPlacement,
                          zoom: Number(e.target.value),
                        })
                      }
                      className="w-full accent-[var(--color-ink)]"
                    />
                    <button
                      type="button"
                      aria-label="Zoom in"
                      onClick={() =>
                        onUpdateSlot(selectedSlot, {
                          ...selectedPlacement,
                          zoom: Number(clamp(selectedPlacement.zoom + 0.15, 1, 3).toFixed(2)),
                        })
                      }
                      className="flex h-6 w-6 items-center justify-center border border-[var(--color-hairline)] text-[var(--color-ink)] hover:border-[var(--color-ink)]"
                    >
                      <ZoomIn className="h-3 w-3" />
                    </button>
                  </div>
                </label>

                <label className="flex flex-col gap-1">
                  <div className="flex items-center justify-between font-mono text-[10px] text-[var(--color-ink-muted)]">
                    <span>Horizontal (X)</span>
                    <span>{Math.round(selectedPlacement.offsetX * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={-1}
                    max={1}
                    step={0.02}
                    value={selectedPlacement.offsetX}
                    onChange={(e) =>
                      onUpdateSlot(selectedSlot, {
                        ...selectedPlacement,
                        offsetX: Number(e.target.value),
                      })
                    }
                    className="w-full accent-[var(--color-ink)]"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <div className="flex items-center justify-between font-mono text-[10px] text-[var(--color-ink-muted)]">
                    <span>Vertical (Y)</span>
                    <span>{Math.round(selectedPlacement.offsetY * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={-1}
                    max={1}
                    step={0.02}
                    value={selectedPlacement.offsetY}
                    onChange={(e) =>
                      onUpdateSlot(selectedSlot, {
                        ...selectedPlacement,
                        offsetY: Number(e.target.value),
                      })
                    }
                    className="w-full accent-[var(--color-ink)]"
                  />
                </label>
              </div>
            )}

            {/* Quick Replace Photo Picker */}
            {canReassignFrames && showReplacePicker && (
              <div className="mt-3 border-t border-[var(--color-hairline)] pt-2.5">
                <p className="mb-1.5 font-mono text-[10px] uppercase tracking-wider text-[var(--color-ink-muted)]">
                  Pick replacement photo for Frame {selectedSlot + 1}
                </p>
                <div className="flex flex-wrap gap-2">
                  {trayPhotos.map((item) => (
                    <button
                      key={`replace-${item.key}`}
                      type="button"
                      onClick={() => assignPhotoToSlot(selectedSlot, item.key)}
                      className={`relative h-12 w-16 overflow-hidden border transition-all ${
                        selectedPlacement.photoKey === item.key
                          ? 'border-[var(--color-ink)] ring-2 ring-[var(--color-ink)]'
                          : 'border-[var(--color-hairline)] hover:border-[var(--color-ink)]'
                      }`}
                    >
                      <img
                        src={item.url}
                        alt={item.label}
                        className="h-full w-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Floating Touch Drag Ghost */}
      {touchGhost && (
        <div
          className="pointer-events-none fixed z-50 h-16 w-20 -translate-x-1/2 -translate-y-1/2 overflow-hidden border-2 border-white shadow-lg"
          style={{ left: touchGhost.x, top: touchGhost.y }}
        >
          <img src={touchGhost.url} alt="" className="h-full w-full object-cover" />
        </div>
      )}
    </div>
  );
}
