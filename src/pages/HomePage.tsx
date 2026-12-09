import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Camera, ChevronDown, Link2, Sparkles } from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';
import { TemplatePreviewCard } from '../components/TemplatePreviewCard';
import { PHOTOBOOTH_TEMPLATES } from '../templates/photoboothTemplates';

const FAQ_ITEMS = [
  {
    question: 'How do two people take photos from different devices?',
    answer:
      'One person creates a photobooth session, takes 2 to 4 photos, and shares the generated invitation link. The second person opens that link on their own phone or computer, takes the matching number of photos, and DuetBooth combines both sets into one strip automatically.',
  },
  {
    question: 'Do we need to sign up or create an account?',
    answer:
      'No account or password is required. Sessions use private, single-use invitation tokens and secure browser storage so you can jump straight into taking pictures.',
  },
  {
    question: 'What happens if I refresh the browser?',
    answer:
      'Once you confirm and upload your pictures, your submitted frames and session progress are saved in the database. Refreshing the Waiting Room or Invitation page restores your session automatically.',
  },
  {
    question: 'Can a third person join our invitation link?',
    answer:
      'No. Every session is strictly limited to two participants (the host and one invited friend). Once your friend joins, anyone else opening the link is blocked.',
  },
  {
    question: 'Why does the website ask for camera permission?',
    answer:
      'DuetBooth captures real photos directly from your device camera in the browser using the MediaDevices API. You can switch between front and rear cameras on supported phones.',
  },
];

export function HomePage() {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  return (
    <div className="min-h-dvh bg-[var(--color-linen)] text-[var(--color-ink)]">
      <Navbar />

      <main>
        {/* Hero Section */}
        <section className="border-b border-[var(--color-hairline)]">
          <div className="mx-auto grid max-w-6xl gap-12 px-4 py-14 sm:px-6 md:py-20 lg:grid-cols-[1.08fr_0.92fr] lg:items-center lg:gap-14 lg:px-8">
            <div className="max-w-xl">
              <h1 className="font-serif text-5xl leading-[1.04] tracking-[-0.02em] text-[var(--color-ink)] sm:text-6xl lg:text-[4.25rem]">
                A Little Photo Booth, Made for Two.
              </h1>
              <p className="mt-6 max-w-lg text-lg leading-relaxed text-[var(--color-ink-muted)]">
                Take pictures separately from different devices and automatically combine
                them into one shared photo strip—synchronized in real time, ready to
                download and keep.
              </p>

              <div className="mt-9 flex flex-wrap items-center gap-3.5">
                <Link
                  to="/create"
                  className="inline-flex h-12 items-center gap-2 rounded-full bg-[var(--color-ink)] px-7 text-sm font-medium text-[var(--color-linen)] transition-opacity hover:opacity-90"
                >
                  <span>Create a Photobooth</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  to="/join"
                  className="inline-flex h-12 items-center rounded-full border border-[var(--color-ink)] px-7 text-sm font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-stone-warm)]"
                >
                  Join a Session
                </Link>
              </div>

              <div className="mt-10 flex flex-wrap items-center gap-x-8 gap-y-3 border-t border-[var(--color-hairline)] pt-6 text-sm text-[var(--color-ink-muted)]">
                <span>Live browser camera</span>
                <span>2, 3, or 4 frames each</span>
                <span>7 curated strip templates</span>
              </div>
            </div>

            {/* Tactile Illustrative Dual-Strip Tabletop Composition */}
            <div
              className="relative border border-[var(--color-hairline)] bg-[var(--color-stone-warm)] p-6 sm:p-8"
              aria-label="Illustrative preview of a collaborative two-person photo strip"
            >
              <div className="mb-4 flex items-center justify-between font-mono text-[11px] uppercase tracking-wider text-[var(--color-ink-muted)]">
                <span>Illustrative Layout Preview</span>
                <span>2 Devices → 1 Strip</span>
              </div>

              <div className="mx-auto max-w-sm border border-[var(--color-ink)] bg-[#FFFDF9] p-4 sm:p-5">
                <div className="grid grid-cols-2 gap-2.5">
                  {[
                    { leftBg: '#E8C5C0', rightBg: '#DCE3DC', label: '01' },
                    { leftBg: '#E3D5CC', rightBg: '#D4DCD3', label: '02' },
                    { leftBg: '#DFC7C2', rightBg: '#CFD9CE', label: '03' },
                  ].map((pair) => (
                    <div key={pair.label} className="contents">
                      <div
                        className="relative aspect-[4/3] border border-[var(--color-ink)]/80"
                        style={{ backgroundColor: pair.leftBg }}
                      >
                        <span className="absolute bottom-1.5 left-2 font-mono text-[10px] text-[var(--color-ink)]/70">
                          CAM A · {pair.label}
                        </span>
                      </div>
                      <div
                        className="relative aspect-[4/3] border border-[var(--color-ink)]/80"
                        style={{ backgroundColor: pair.rightBg }}
                      >
                        <span className="absolute bottom-1.5 left-2 font-mono text-[10px] text-[var(--color-ink)]/70">
                          CAM B · {pair.label}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-4 border-t border-[var(--color-hairline)] pt-3 text-center">
                  <p className="font-serif text-xl text-[var(--color-ink)]">
                    Maya &amp; Leo
                  </p>
                  <p className="mt-0.5 font-mono text-[10px] uppercase tracking-widest text-[var(--color-ink-muted)]">
                    DUETBOOTH · COLLABORATIVE STRIP
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section
          id="how-it-works"
          className="scroll-mt-20 border-b border-[var(--color-hairline)] bg-white/40 py-16 md:py-20"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-xl">
              <h2 className="font-serif text-3xl text-[var(--color-ink)] sm:text-4xl">
                How It Works
              </h2>
              <p className="mt-2.5 text-base text-[var(--color-ink-muted)]">
                Two separate cameras, synchronized in real time into one finished keepsake.
              </p>
            </div>

            <div className="mt-10 grid gap-6 md:grid-cols-3">
              <div className="border border-[var(--color-hairline)] bg-[var(--color-linen)] p-6">
                <Camera className="h-5 w-5 text-[var(--color-ink)]" />
                <h3 className="mt-4 font-serif text-2xl text-[var(--color-ink)]">
                  Create &amp; Capture
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[var(--color-ink-muted)]">
                  Enter your name, pick a template and frame count (2, 3, or 4), and take
                  your pictures right in the browser with a 3-2-1 countdown.
                </p>
              </div>

              <div className="border border-[var(--color-hairline)] bg-[var(--color-linen)] p-6">
                <Link2 className="h-5 w-5 text-[var(--color-ink)]" />
                <h3 className="mt-4 font-serif text-2xl text-[var(--color-ink)]">
                  Share the Invitation
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[var(--color-ink-muted)]">
                  Send your private one-time invitation link. Your friend sees your name
                  and frames, then captures their matching set on their own device.
                </p>
              </div>

              <div className="border border-[var(--color-hairline)] bg-[var(--color-linen)] p-6">
                <Sparkles className="h-5 w-5 text-[var(--color-ink)]" />
                <h3 className="mt-4 font-serif text-2xl text-[var(--color-ink)]">
                  Combined Automatically
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[var(--color-ink-muted)]">
                  As soon as both sets are submitted, DuetBooth renders your shared
                  photobooth strip as a downloadable high-resolution PNG.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Templates Showcase */}
        <section id="templates" className="scroll-mt-20 border-b border-[var(--color-hairline)] py-16 md:py-24">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="font-serif text-3xl text-[var(--color-ink)] sm:text-4xl">
                  Photobooth Templates
                </h2>
                <p className="mt-2 max-w-xl text-base text-[var(--color-ink-muted)]">
                  Choose a layout when creating your session. Both participants receive the
                  exact same finished strip.
                </p>
              </div>
              <Link
                to="/create"
                className="inline-flex h-11 items-center gap-2 rounded-full bg-[var(--color-ink)] px-6 text-sm font-medium text-[var(--color-linen)] transition-opacity hover:opacity-90"
              >
                Start With a Template
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {PHOTOBOOTH_TEMPLATES.map((template) => (
                <TemplatePreviewCard key={template.id} template={template} />
              ))}
            </div>
          </div>
        </section>

        {/* Frequently Asked Questions */}
        <section id="faq" className="scroll-mt-20 bg-white/40 py-16 md:py-20">
          <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
            <h2 className="font-serif text-3xl text-[var(--color-ink)] sm:text-4xl">
              Frequently Asked Questions
            </h2>
            <p className="mt-2 text-base text-[var(--color-ink-muted)]">
              Everything you need to know before starting a session.
            </p>

            <div className="mt-8 divide-y divide-[var(--color-hairline)] border-y border-[var(--color-hairline)]">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={item.question}>
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      className="flex w-full items-center justify-between gap-4 py-4 text-left text-base font-medium text-[var(--color-ink)]"
                    >
                      <span>{item.question}</span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-[var(--color-ink-muted)] transition-transform duration-200 ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <p className="pb-4 text-sm leading-relaxed text-[var(--color-ink-muted)]">
                        {item.answer}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
