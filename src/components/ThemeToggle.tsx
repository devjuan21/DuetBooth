import { Moon, Sun } from 'lucide-react';
import { useTheme } from './ThemeProvider';

export function ThemeToggle({ inline = false }: { inline?: boolean }) {
  const { resolvedTheme, setPreference } = useTheme();
  const isDark = resolvedTheme === 'dark';
  const nextTheme = isDark ? 'light' : 'dark';
  const Icon = isDark ? Sun : Moon;
  const label = isDark ? 'Switch to light mode' : 'Switch to dark mode';

  if (inline) {
    return (
      <button
        type="button"
        onClick={(e) => setPreference(nextTheme, e.currentTarget)}
        aria-label={label}
        className="flex h-11 w-full items-center justify-between border border-[var(--color-hairline)] bg-[var(--color-surface)] px-3.5 text-sm font-medium text-[var(--color-ink)] transition-colors hover:border-[var(--color-ink)]"
      >
        <span>{isDark ? 'Light Mode' : 'Dark Mode'}</span>
        <Icon className="h-4 w-4" />
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={(e) => setPreference(nextTheme, e.currentTarget)}
      aria-label={label}
      title={label}
      className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--color-hairline)] bg-[var(--color-surface)] text-[var(--color-ink)] transition-colors hover:border-[var(--color-ink)]"
    >
      <Icon className="h-4 w-4 transition-transform duration-200" />
    </button>
  );
}
