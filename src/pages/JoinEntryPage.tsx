import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';

export function JoinEntryPage() {
  const navigate = useNavigate();
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = input.trim();
    if (!raw) {
      setError('Paste an invitation link or session token.');
      return;
    }

    // Extract token if user pasted a full URL
    let token = raw;
    try {
      if (raw.includes('/join/')) {
        const parts = raw.split('/join/');
        token = parts[parts.length - 1].split(/[?#]/)[0];
      }
    } catch {
      // keep raw
    }

    if (!token) {
      setError('Could not read a valid invitation token from that link.');
      return;
    }

    navigate(`/join/${token}`);
  };

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--color-linen)] text-[var(--color-ink)]">
      <Navbar />

      <main className="mx-auto w-full max-w-lg flex-1 px-4 py-16 sm:px-6">
        <div className="border border-[var(--color-hairline)] bg-[var(--color-surface-subtle)] p-6 sm:p-8">
          <h1 className="font-serif text-4xl text-[var(--color-ink)]">
            Join a Session
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[var(--color-ink-muted)]">
            Paste the invitation link or session code your friend sent you.
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="invite-input"
                className="mb-1.5 block text-sm font-medium text-[var(--color-ink)]"
              >
                Invitation Link or Token
              </label>
              <input
                id="invite-input"
                type="text"
                placeholder="https://…/join/…"
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  setError(null);
                }}
                className="h-11 w-full border border-[var(--color-hairline)] bg-[var(--color-surface)] px-3.5 text-sm text-[var(--color-ink)] focus:border-[var(--color-ink)] focus:outline-none"
              />
              {error && <p className="mt-1.5 text-xs text-red-700">{error}</p>}
            </div>

            <button
              type="submit"
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[var(--color-ink)] px-6 text-sm font-medium text-[var(--color-linen)] transition-opacity hover:opacity-90"
            >
              <span>Continue to Photobooth</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        </div>
      </main>

      <Footer />
    </div>
  );
}
