import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Camera, FolderHeart, Link2, RefreshCw, Trash2 } from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';
import {
  getSessionHistory,
  removeSessionFromHistory,
  type SavedSessionEntry,
} from '../lib/sessionStorage';
import { fetchSessionByToken } from '../services/photoboothService';
import { getTemplateById } from '../templates/photoboothTemplates';
import type { SessionStatus } from '../types/photobooth';

interface EnrichedSession extends SavedSessionEntry {
  liveStatus?: SessionStatus | 'unavailable';
  partnerName?: string;
}

export function MyPhotoboothsPage() {
  const [items, setItems] = useState<EnrichedSession[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const history = getSessionHistory();
    if (history.length === 0) {
      setItems([]);
      setLoading(false);
      return;
    }

    let cancelled = false;
    void Promise.all(
      history.map(async (entry) => {
        try {
          const res = await fetchSessionByToken(entry.invitationToken);
          if (!res.ok) {
            return { ...entry, liveStatus: 'unavailable' as const };
          }
          const other = res.data.participants.find(
            (p) => p.participant_role !== entry.role
          );
          return {
            ...entry,
            liveStatus: res.data.session.status,
            partnerName: other?.display_name,
          };
        } catch {
          return { ...entry };
        }
      })
    ).then((enriched) => {
      if (!cancelled) {
        setItems(enriched);
        setLoading(false);
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  const handleRemove = (token: string) => {
    removeSessionFromHistory(token);
    setItems((prev) => prev.filter((item) => item.invitationToken !== token));
  };

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--color-linen)] text-[var(--color-ink)]">
      <Navbar variant="full" />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-12 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--color-hairline)] pb-6">
          <div>
            <h1 className="font-serif text-4xl text-[var(--color-ink)]">
              My Photobooths
            </h1>
            <p className="mt-1.5 text-sm text-[var(--color-ink-muted)]">
              Recent sessions you created or joined on this browser.
            </p>
          </div>
          <Link
            to="/create"
            className="inline-flex h-11 items-center gap-2 rounded-full bg-[var(--color-ink)] px-6 text-sm font-medium text-[var(--color-linen)] transition-opacity hover:opacity-90"
          >
            <Camera className="h-4 w-4" />
            <span>Create Photobooth</span>
          </Link>
        </div>

        {loading ? (
          <div className="flex min-h-[260px] items-center justify-center gap-2.5 text-sm text-[var(--color-ink-muted)]">
            <RefreshCw className="h-4 w-4 animate-spin" />
            <span>Checking live session status…</span>
          </div>
        ) : items.length === 0 ? (
          <div className="mt-10 border border-[var(--color-hairline)] bg-[var(--color-surface-subtle)] p-10 text-center">
            <FolderHeart className="mx-auto h-9 w-9 text-[var(--color-ink-muted)]" />
            <h2 className="mt-4 font-serif text-2xl text-[var(--color-ink)]">
              No photobooths yet
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-[var(--color-ink-muted)]">
              Start a new collaborative photobooth or join a friend&apos;s session with
              an invitation link.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <Link
                to="/create"
                className="inline-flex h-11 items-center gap-2 rounded-full bg-[var(--color-ink)] px-6 text-sm font-medium text-[var(--color-linen)]"
              >
                <Camera className="h-4 w-4" />
                <span>Create Photobooth</span>
              </Link>
              <Link
                to="/join"
                className="inline-flex h-11 items-center gap-2 rounded-full border border-[var(--color-ink)] px-6 text-sm font-medium text-[var(--color-ink)]"
              >
                <Link2 className="h-4 w-4" />
                <span>Join a Session</span>
              </Link>
            </div>
          </div>
        ) : (
          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            {items.map((item) => {
              const template = getTemplateById(item.templateId);
              const destination =
                item.role === 'creator'
                  ? `/session/${item.invitationToken}`
                  : `/join/${item.invitationToken}`;

              const statusLabel =
                item.liveStatus === 'completed'
                  ? 'Collage Ready'
                  : item.liveStatus === 'unavailable'
                  ? 'Expired / Cancelled'
                  : item.liveStatus === 'guest_joined' ||
                    item.liveStatus === 'guest_capturing'
                  ? 'Friend Joined'
                  : 'Waiting for Friend';

              return (
                <div
                  key={item.invitationToken}
                  className="flex flex-col justify-between border border-[var(--color-hairline)] bg-[var(--color-surface-subtle)] p-5"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--color-ink-muted)]">
                        {item.role === 'creator' ? 'Hosted' : 'Joined'} · {template.name}
                      </span>
                      <span
                        className={`px-2 py-0.5 font-mono text-[11px] ${
                          item.liveStatus === 'completed'
                            ? 'bg-[var(--color-success-bg)] text-[var(--color-success-text)]'
                            : item.liveStatus === 'unavailable'
                            ? 'bg-[var(--color-stone-warm)] text-[var(--color-ink-muted)]'
                            : 'bg-[var(--color-butter)] text-[var(--color-ink)]'
                        }`}
                      >
                        {statusLabel}
                      </span>
                    </div>

                    <h2 className="mt-2 font-serif text-2xl text-[var(--color-ink)]">
                      {item.partnerName
                        ? `${item.displayName} & ${item.partnerName}`
                        : `${item.displayName}'s Photobooth`}
                    </h2>
                    <p className="mt-1 text-xs text-[var(--color-ink-muted)]">
                      {item.photoCount} frames each ·{' '}
                      {new Date(item.createdAt).toLocaleDateString()}
                    </p>
                  </div>

                  <div className="mt-5 flex items-center justify-between border-t border-[var(--color-hairline)] pt-4">
                    <button
                      type="button"
                      onClick={() => handleRemove(item.invitationToken)}
                      className="inline-flex items-center gap-1 text-xs text-[var(--color-ink-muted)] hover:text-red-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Remove</span>
                    </button>

                    {item.liveStatus !== 'unavailable' && (
                      <Link
                        to={destination}
                        className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--color-ink)] px-4 text-xs font-medium text-[var(--color-linen)] transition-opacity hover:opacity-90"
                      >
                        <span>
                          {item.liveStatus === 'completed'
                            ? 'View Collage'
                            : 'Return to Session'}
                        </span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
