# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

React + Vite + TypeScript + Tailwind CSS + Supabase (PostgreSQL, Realtime, Storage). SQL migrations and `.env.example` scaffolded for Supabase connection.

## Users

Two remote friends, partners, or collaborators on separate devices (mobile phones, tablets, laptops, or desktops) who want to take photobooth-style pictures together despite being apart.

## Product Purpose

DuetBooth is a collaborative online photobooth where two people take pictures separately using their own device cameras and automatically combine both sets of photos into one shared, downloadable photo strip or collage.

## Positioning

Unlike single-user web photobooths or manual collage editors, DuetBooth synchronizes a two-person session in real time via a secure, single-use invitation link—combining two live camera sessions into one cohesive, template-styled keepsake image.

## Operating Context

1. User 1 creates a session (display name, template selection, 2/3/4 photo count), grants camera permission, takes photos with a 3-2-1 countdown (supporting front/rear camera switching, retakes, and deletions), confirms photos, and receives a unique `/join/:token` invitation link.
2. User 2 opens the invitation link, sees User 1's display name and submitted photo preview, enters their display name, grants camera permission, takes the matching number of photos, and submits.
3. Both participants receive real-time session updates without refreshing and automatically get the same final HTML Canvas-generated collage image (with participant names and session date) ready to preview, download, and share.

## Capabilities and Constraints

- Real browser camera capture via MediaDevices API + HTML Canvas (no fabricated previews or static placeholders).
- Front/rear camera switching, permission denial handling, unavailable camera handling, and proper media track cleanup.
- Real-time session synchronization via Supabase Realtime (session created, invitation opened, friend joined, camera ready, photos submitted, waiting, collage generated, completed), resilient to browser refresh and disconnection.
- Secure two-person invitation system (`/join/UNIQUE_SESSION_TOKEN`) with unpredictable tokens, 2-person limit enforcement, expiration, and creator cancellation.
- Seven customizable photobooth templates: Classic Retro Photo Strip, Pastel Aesthetic, Minimalist White, Vintage Film, Black and White, Cute Scrapbook, and Modern Polaroid.
- Strict no-hardcoded-operational-data rule: all sessions, participants, photos, and results come from Supabase.

## Brand Commitments

- Name: DuetBooth
- Hero heading: "A Little Photo Booth, Made for Two."
- Aesthetic direction: Clean, modern editorial aesthetic; soft pastel accents with neutral backgrounds; large camera preview during capture; no emoji-based interface icons.

## Evidence on Hand

No pre-existing codebase or media assets. Sample photobooth layout previews on the homepage are illustrative template previews, distinct from user-submitted session data.

## Product Principles

- **Two-person intimacy over social feed:** Every session is private, ephemeral, and built for two specific people.
- **Camera-first capture:** During photo capture, the live viewfinder is the hero; controls stay calm, tactile, and accessible on mobile.
- **Real artifacts, not mockups:** Captures are real camera frames, collages are real downloadable PNGs, and sync state is real database state.
- **Resilience across refresh and network:** Submitted photos and session progress survive page reloads and reconnect cleanly.

## Accessibility & Inclusion

- Responsive across desktop, laptop, tablet, and mobile viewports, prioritizing mobile camera usability.
- Keyboard-accessible controls, visible focus states, sufficient contrast, and clear error recovery for camera permissions and expired links.
