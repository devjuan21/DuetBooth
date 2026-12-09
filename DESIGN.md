# Design System — DuetBooth

## Aesthetic Direction

Modern editorial analog photo studio: warm alabaster-linen paper ground, deep charcoal ink, crisp hairline dividers, and soft pastel accents (`blush`, `sage`, `buttercream`). No emojis as interface icons, no heavy drop-shadows, and no glossy gradients.

## Color Tokens

- `--color-linen`: `#F7F4EF` (Primary page ground)
- `--color-stone-warm`: `#EDE8DF` (Secondary surface / matte backdrop)
- `--color-ink`: `#1C1B19` (Primary text and primary CTA fill)
- `--color-ink-muted`: `#5A5751` (Secondary copy and metadata)
- `--color-hairline`: `#DCD5C9` (1px borders and dividers)
- `--color-blush`: `#E8C5C0` (Pastel accent / text selection)
- `--color-sage`: `#DCE3DC` (Pastel accent)
- `--color-butter`: `#F3E6C3` (Pastel accent)
- `--color-lavender`: `#E5DCE7` (Pastel accent)

## Typography

- **Display Serif:** `Instrument Serif` (Headings, hero title, participant strip names)
- **UI Sans:** `Albert Sans` (Body copy, form controls, navigation, buttons)
- **Monospace:** `JetBrains Mono` (Frame counters, dates, invitation URLs, status indicators)

## Components & Layout

- **Navigation (`Navbar.tsx`):** Sticky hairline-bordered bar with custom SVG `DuetBoothMark`, responsive mobile drawer, and clear `Create a Photobooth` / `Join a Session` actions.
- **Template System (`photoboothTemplates.ts` & `TemplatePreviewCard.tsx`):** 7 distinct templates (`Classic Retro Photo Strip`, `Pastel Aesthetic`, `Minimalist White`, `Vintage Film`, `Black and White`, `Cute Scrapbook`, `Modern Polaroid`) with live preview cards and Canvas rendering.
- **Camera Booth (`CameraBooth.tsx`):** Dark `#141312` viewfinder with 4:3 framing guides, front/rear camera toggle, 3-2-1 countdown, shutter flash, and retake/delete gallery.
