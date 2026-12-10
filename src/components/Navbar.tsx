import { useEffect, useState } from 'react';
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

        {/* Context-Aware Desktop Navigation */}
        {variant === 'full' && (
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
            <ThemeToggle />
          </nav>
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
            <ThemeToggle />
          </nav>
        )}

        {variant === 'result' && (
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
            <ThemeToggle />
          </nav>
        )}

        {/* Mobile Menu Toggle (for full, waiting, result) */}
        {variant !== 'setup' && variant !== 'camera' && (
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-[var(--color-hairline)] text-[var(--color-ink)] md:hidden"
            aria-label="Open navigation menu"
            aria-expanded={mobileOpen}
          >
            <Menu className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Mobile Slide-Out Navigation Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div
            className="fixed inset-0 bg-black/35 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <nav
            aria-label="Mobile navigation"
            className="fixed bottom-0 right-0 top-0 flex w-72 max-w-[82vw] flex-col justify-between border-l border-[var(--color-hairline)] bg-[var(--color-linen)] p-5 shadow-xl"
          >
            <div>
              <div className="flex items-center justify-between border-b border-[var(--color-hairline)] pb-4">
                <span className="font-serif text-xl text-[var(--color-ink)]">
                  DuetBooth
                </span>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Close navigation menu"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--color-hairline)] text-[var(--color-ink)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-5 flex flex-col gap-1.5">
                <Link
                  to="/"
                  onClick={() => setMobileOpen(false)}
                  className={`flex h-11 items-center gap-3 px-3 text-base ${
                    isActive('/')
                      ? 'bg-[var(--color-stone-warm)] font-semibold text-[var(--color-ink)]'
                      : 'text-[var(--color-ink-muted)]'
                  }`}
                >
                  <Home className="h-4 w-4" />
                  <span>Home</span>
                </Link>
                <Link
                  to="/join"
                  onClick={() => setMobileOpen(false)}
                  className={`flex h-11 items-center gap-3 px-3 text-base ${
                    isActive('/join')
                      ? 'bg-[var(--color-stone-warm)] font-semibold text-[var(--color-ink)]'
                      : 'text-[var(--color-ink-muted)]'
                  }`}
                >
                  <Link2 className="h-4 w-4" />
                  <span>Join a Session</span>
                </Link>
                <Link
                  to="/my-photobooths"
                  onClick={() => setMobileOpen(false)}
                  className={`flex h-11 items-center gap-3 px-3 text-base ${
                    isActive('/my-photobooths')
                      ? 'bg-[var(--color-stone-warm)] font-semibold text-[var(--color-ink)]'
                      : 'text-[var(--color-ink-muted)]'
                  }`}
                >
                  <FolderHeart className="h-4 w-4" />
                  <span>My Photobooths</span>
                </Link>
                <a
                  href="/#how-it-works"
                  onClick={() => setMobileOpen(false)}
                  className="flex h-11 items-center gap-3 px-3 text-base text-[var(--color-ink-muted)]"
                >
                  <HelpCircle className="h-4 w-4" />
                  <span>How It Works</span>
                </a>
              </div>
            </div>

            <div className="space-y-3 border-t border-[var(--color-hairline)] pt-4">
              <ThemeToggle inline />
              <Link
                to="/create"
                onClick={() => setMobileOpen(false)}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[var(--color-ink)] px-5 text-sm font-medium text-[var(--color-linen)]"
              >
                <Camera className="h-4 w-4" />
                <span>Create Photobooth</span>
              </Link>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
