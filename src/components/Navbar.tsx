import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Camera,
  FolderHeart,
  HelpCircle,
  Home,
  Link2,
  Menu,
  Plus,
  X,
} from 'lucide-react';
import { ThemeToggle } from './ThemeToggle';

export type NavbarVariant = 'full' | 'setup' | 'camera' | 'waiting' | 'result';

interface NavbarProps {
  variant?: NavbarVariant;
  onGuardNavigation?: (targetPath: string) => boolean;
}

export function DuetBoothMark({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="2"
        y="4"
        width="14"
        height="20"
        rx="1.5"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <rect
        x="12"
        y="4"
        width="14"
        height="20"
        rx="1.5"
        fill="var(--color-linen)"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <circle cx="19" cy="12" r="3" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M14.5 20.5H23.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function Navbar({ variant = 'full', onGuardNavigation }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname, location.hash]);

  useEffect(() => {
    if (!mobileOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileOpen]);

  const handleLinkClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    targetPath: string
  ) => {
    if (onGuardNavigation && onGuardNavigation(targetPath)) {
      e.preventDefault();
      setMobileOpen(false);
    }
  };

  const isActive = (path: string) => {
    if (path === '/') return location.pathname === '/' && !location.hash;
    return location.pathname.startsWith(path);
  };

  const navLinkClass = (active: boolean) =>
    `inline-flex items-center gap-1.5 text-sm transition-colors ${
      active
        ? 'font-semibold text-[var(--color-ink)] underline decoration-[var(--color-ink)] decoration-1 underline-offset-8'
        : 'font-medium text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--color-hairline)] bg-[var(--color-linen)]/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
        {/* Brand Logo -> Homepage */}
        <Link
          to="/"
          onClick={(e) => handleLinkClick(e, '/')}
          className="flex items-center gap-2.5 text-[var(--color-ink)] transition-opacity hover:opacity-80"
        >
          <DuetBoothMark className="h-6 w-6 text-[var(--color-ink)]" />
          <span className="font-serif text-2xl tracking-tight">DuetBooth</span>
        </Link>

        {/* Context-Aware Navigation & Single Theme Toggle */}
        {variant === 'full' && (
          <div className="flex items-center gap-2.5 md:gap-6">
            <nav
              className="hidden items-center gap-6 md:flex"
              aria-label="Primary navigation"
            >
              <Link to="/" className={navLinkClass(isActive('/'))}>
                <Home className="h-3.5 w-3.5" />
                <span>Home</span>
              </Link>
              <Link to="/join" className={navLinkClass(isActive('/join'))}>
                <Link2 className="h-3.5 w-3.5" />
                <span>Join a Session</span>
              </Link>
              <Link
                to="/my-photobooths"
                className={navLinkClass(isActive('/my-photobooths'))}
              >
                <FolderHeart className="h-3.5 w-3.5" />
                <span>My Photobooths</span>
              </Link>
              <a
                href="/#how-it-works"
                onClick={(e) => {
                  if (location.pathname === '/') {
                    e.preventDefault();
                    document
                      .getElementById('how-it-works')
                      ?.scrollIntoView({ behavior: 'smooth' });
                  }
                }}
                className={navLinkClass(location.hash === '#how-it-works')}
              >
                <HelpCircle className="h-3.5 w-3.5" />
                <span>How It Works</span>
              </a>
              <Link
                to="/create"
                className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--color-ink)] px-5 text-sm font-medium text-[var(--color-linen)] transition-opacity hover:opacity-90"
              >
                <Camera className="h-3.5 w-3.5" />
                <span>Create Photobooth</span>
              </Link>
            </nav>
            <ThemeToggle />
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--color-hairline)] bg-[var(--color-surface)] text-[var(--color-ink)] transition-colors hover:border-[var(--color-ink)] md:hidden"
              aria-label="Open navigation menu"
              aria-expanded={mobileOpen}
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        )}

        {variant === 'setup' && (
          <div className="flex items-center gap-3">
            <Link
              to="/"
              onClick={(e) => handleLinkClick(e, '/')}
              className="inline-flex h-10 items-center gap-1.5 text-sm font-medium text-[var(--color-ink-muted)] transition-colors hover:text-[var(--color-ink)]"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Back to Home</span>
            </Link>
            <ThemeToggle />
          </div>
        )}

        {variant === 'camera' && (
          <div className="flex items-center gap-2.5">
            <span className="hidden font-mono text-xs uppercase tracking-wider text-[var(--color-ink-muted)] sm:inline">
              Camera Studio
            </span>
            <ThemeToggle />
            <button
              type="button"
              onClick={() => {
                if (!onGuardNavigation || !onGuardNavigation('/')) {
                  navigate('/');
                }
              }}
              className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[var(--color-hairline)] bg-[var(--color-surface)] px-4 text-xs font-medium text-[var(--color-ink)] transition-colors hover:border-[var(--color-ink)]"
            >
              <X className="h-3.5 w-3.5" />
              <span>Exit Booth</span>
            </button>
          </div>
        )}

        {variant === 'waiting' && (
          <div className="flex items-center gap-2.5 md:gap-5">
            <nav
              className="hidden items-center gap-5 md:flex"
              aria-label="Session navigation"
            >
              <Link
                to="/my-photobooths"
                className={navLinkClass(isActive('/my-photobooths'))}
              >
                <FolderHeart className="h-3.5 w-3.5" />
                <span>My Photobooths</span>
              </Link>
              <Link
                to="/create"
                className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[var(--color-ink)] px-4 text-sm font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-stone-warm)]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Create New</span>
              </Link>
            </nav>
            <ThemeToggle />
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--color-hairline)] bg-[var(--color-surface)] text-[var(--color-ink)] transition-colors hover:border-[var(--color-ink)] md:hidden"
              aria-label="Open navigation menu"
              aria-expanded={mobileOpen}
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        )}

        {variant === 'result' && (
          <div className="flex items-center gap-2.5 md:gap-5">
            <nav
              className="hidden items-center gap-5 md:flex"
              aria-label="Result navigation"
            >
              <Link
                to="/my-photobooths"
                className={navLinkClass(isActive('/my-photobooths'))}
              >
                <FolderHeart className="h-3.5 w-3.5" />
                <span>My Photobooths</span>
              </Link>
              <Link
                to="/create"
                className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--color-ink)] px-5 text-sm font-medium text-[var(--color-linen)] transition-opacity hover:opacity-90"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Create Another Photobooth</span>
              </Link>
            </nav>
            <ThemeToggle />
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--color-hairline)] bg-[var(--color-surface)] text-[var(--color-ink)] transition-colors hover:border-[var(--color-ink)] md:hidden"
              aria-label="Open navigation menu"
              aria-expanded={mobileOpen}
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {/* Mobile Slide-Out Navigation Drawer rendered in document.body portal to escape header backdrop-blur containing block */}
      {variant !== 'setup' &&
        variant !== 'camera' &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className={`fixed inset-0 z-[100] md:hidden ${
              mobileOpen ? 'pointer-events-auto' : 'pointer-events-none'
            }`}
            aria-hidden={!mobileOpen}
          >
            {/* Dark Backdrop */}
            <div
              className={`fixed inset-0 bg-black/50 backdrop-blur-[2px] transition-opacity duration-200 ${
                mobileOpen ? 'opacity-100' : 'opacity-0'
              }`}
              onClick={() => setMobileOpen(false)}
              aria-hidden="true"
            />

            {/* Right-Edge Fixed Drawer Panel */}
            <nav
              aria-label="Mobile navigation"
              className={`fixed right-0 top-0 flex h-[100dvh] w-[min(320px,85vw)] flex-col border-l border-[var(--color-hairline)] bg-[var(--color-linen)] shadow-2xl transition-transform duration-200 ease-out ${
                mobileOpen ? 'translate-x-0' : 'translate-x-full'
              }`}
            >
              {/* Drawer Header */}
              <div className="flex h-16 shrink-0 items-center justify-between border-b border-[var(--color-hairline)] px-5">
                <Link
                  to="/"
                  onClick={() => setMobileOpen(false)}
                  tabIndex={mobileOpen ? 0 : -1}
                  className="flex items-center gap-2.5 text-[var(--color-ink)]"
                >
                  <DuetBoothMark className="h-6 w-6 shrink-0" />
                  <span className="font-serif text-xl tracking-tight text-[var(--color-ink)]">
                    DuetBooth
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  tabIndex={mobileOpen ? 0 : -1}
                  aria-label="Close navigation menu"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--color-hairline)] bg-[var(--color-surface)] text-[var(--color-ink)] transition-colors hover:border-[var(--color-ink)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Scrollable Navigation Links */}
              <div className="flex-1 overflow-y-auto px-4 py-4">
                <div className="flex flex-col gap-1">
                  <Link
                    to="/"
                    onClick={() => setMobileOpen(false)}
                    tabIndex={mobileOpen ? 0 : -1}
                    className={`flex h-12 items-center gap-3.5 rounded-lg px-3.5 text-base transition-colors ${
                      isActive('/')
                        ? 'bg-[var(--color-stone-warm)] font-semibold text-[var(--color-ink)]'
                        : 'text-[var(--color-ink-muted)] hover:bg-[var(--color-stone-warm)]/50 hover:text-[var(--color-ink)]'
                    }`}
                  >
                    <Home className="h-5 w-5 shrink-0" aria-hidden="true" />
                    <span>Home</span>
                  </Link>
                  <Link
                    to="/join"
                    onClick={() => setMobileOpen(false)}
                    tabIndex={mobileOpen ? 0 : -1}
                    className={`flex h-12 items-center gap-3.5 rounded-lg px-3.5 text-base transition-colors ${
                      isActive('/join')
                        ? 'bg-[var(--color-stone-warm)] font-semibold text-[var(--color-ink)]'
                        : 'text-[var(--color-ink-muted)] hover:bg-[var(--color-stone-warm)]/50 hover:text-[var(--color-ink)]'
                    }`}
                  >
                    <Link2 className="h-5 w-5 shrink-0" aria-hidden="true" />
                    <span>Join a Session</span>
                  </Link>
                  <Link
                    to="/my-photobooths"
                    onClick={() => setMobileOpen(false)}
                    tabIndex={mobileOpen ? 0 : -1}
                    className={`flex h-12 items-center gap-3.5 rounded-lg px-3.5 text-base transition-colors ${
                      isActive('/my-photobooths')
                        ? 'bg-[var(--color-stone-warm)] font-semibold text-[var(--color-ink)]'
                        : 'text-[var(--color-ink-muted)] hover:bg-[var(--color-stone-warm)]/50 hover:text-[var(--color-ink)]'
                    }`}
                  >
                    <FolderHeart className="h-5 w-5 shrink-0" aria-hidden="true" />
                    <span>My Photobooths</span>
                  </Link>
                  <a
                    href="/#how-it-works"
                    onClick={() => setMobileOpen(false)}
                    tabIndex={mobileOpen ? 0 : -1}
                    className="flex h-12 items-center gap-3.5 rounded-lg px-3.5 text-base text-[var(--color-ink-muted)] transition-colors hover:bg-[var(--color-stone-warm)]/50 hover:text-[var(--color-ink)]"
                  >
                    <HelpCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
                    <span>How It Works</span>
                  </a>
                </div>
              </div>

              {/* Bottom Primary CTA with safe-area padding */}
              <div className="shrink-0 border-t border-[var(--color-hairline)] bg-[var(--color-linen)] px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4">
                <Link
                  to="/create"
                  onClick={() => setMobileOpen(false)}
                  tabIndex={mobileOpen ? 0 : -1}
                  className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[var(--color-ink)] px-5 text-sm font-medium text-[var(--color-linen)] transition-opacity hover:opacity-90"
                >
                  <Camera className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Create Photobooth</span>
                </Link>
              </div>
            </nav>
          </div>,
          document.body
        )}
    </header>
  );
}
