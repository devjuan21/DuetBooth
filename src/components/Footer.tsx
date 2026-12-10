import { Link } from 'react-router-dom';

export function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="mt-auto shrink-0 border-t border-[var(--color-hairline)] bg-[var(--color-stone-warm)]/50 pb-10 pt-8">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4 text-sm text-[var(--color-ink-muted)]">
          <div className="flex items-center gap-3">
            <span className="font-serif text-lg text-[var(--color-ink)]">DuetBooth</span>
            <span>·</span>
            <span>Collaborative online photobooth for two.</span>
          </div>

          <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-5">
            <Link to="/" className="transition-colors hover:text-[var(--color-ink)]">
              Home
            </Link>
            <Link to="/create" className="transition-colors hover:text-[var(--color-ink)]">
              Create Photobooth
            </Link>
            <Link to="/join" className="transition-colors hover:text-[var(--color-ink)]">
              Join a Session
            </Link>
            <Link
              to="/my-photobooths"
              className="transition-colors hover:text-[var(--color-ink)]"
            >
              My Photobooths
            </Link>
          </nav>
        </div>

        <div className="mt-6 border-t border-[var(--color-hairline)] pt-5 text-center text-xs text-[var(--color-ink-muted)]">
          <p>© {year} DuetBooth. All rights reserved.</p>
          <p className="mt-1">
            Designed &amp; Developed by{' '}
            <strong className="font-semibold text-[var(--color-ink)]">Juan.prz</strong>
          </p>
        </div>
      </div>
    </footer>
  );
}
