import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { flushSync } from 'react-dom';

export type ThemePreference = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

const STORAGE_KEY = 'duetbooth_theme';

interface ThemeContextValue {
  preference: ThemePreference;
  resolvedTheme: ResolvedTheme;
  setPreference: (pref: ThemePreference, originEl?: HTMLElement | null) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function getSystemTheme(): ResolvedTheme {
  if (typeof window === 'undefined') return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function getInitialPreference(): ThemePreference {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'light' || saved === 'dark' || saved === 'system') {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  return 'system';
}

function applyThemeToDom(resolved: ResolvedTheme) {
  document.documentElement.dataset.theme = resolved;
  document.documentElement.style.colorScheme = resolved;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preference, setPreferenceState] =
    useState<ThemePreference>(getInitialPreference);
  const [systemTheme, setSystemTheme] = useState<ResolvedTheme>(getSystemTheme);
  const isTransitioningRef = useRef(false);

  const resolvedTheme: ResolvedTheme =
    preference === 'system' ? systemTheme : preference;

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = () => setSystemTheme(mq.matches ? 'dark' : 'light');
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  useEffect(() => {
    applyThemeToDom(resolvedTheme);
  }, [resolvedTheme]);

  const setPreference = useCallback(
    (next: ThemePreference, originEl?: HTMLElement | null) => {
      if (isTransitioningRef.current) return;

      const nextResolved: ResolvedTheme =
        next === 'system' ? getSystemTheme() : next;

      try {
        localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // ignore storage errors
      }

      const prefersReducedMotion = window.matchMedia(
        '(prefers-reduced-motion: reduce)'
      ).matches;

      const startViewTransition = (
        document as Document & {
          startViewTransition?: (cb: () => void) => {
            ready: Promise<void>;
            finished: Promise<void>;
          };
        }
      ).startViewTransition?.bind(document);

      if (
        !startViewTransition ||
        prefersReducedMotion ||
        nextResolved === resolvedTheme
      ) {
        setPreferenceState(next);
        applyThemeToDom(nextResolved);
        return;
      }

      isTransitioningRef.current = true;
      const root = document.documentElement;
      const isToDark = nextResolved === 'dark';
      const directionClass = isToDark ? 'vt-to-dark' : 'vt-to-light';
      root.classList.add('vt-active', directionClass);

      const rect = originEl?.getBoundingClientRect();
      const x = rect ? rect.left + rect.width / 2 : window.innerWidth - 36;
      const y = rect ? rect.top + rect.height / 2 : 28;
      const maxRadius = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y)
      );

      // Inject synchronous @keyframes so frame 0 starts clipped with zero initial fade
      let styleEl = document.getElementById('duetbooth-vt-style') as HTMLStyleElement | null;
      if (!styleEl) {
        styleEl = document.createElement('style');
        styleEl.id = 'duetbooth-vt-style';
        document.head.appendChild(styleEl);
      }

      styleEl.textContent = isToDark
        ? `
          @keyframes duetbooth-dark-reveal {
            from { clip-path: circle(0px at ${x}px ${y}px); }
            to { clip-path: circle(${maxRadius}px at ${x}px ${y}px); }
          }
          html.vt-to-dark::view-transition-old(root) {
            animation: none !important;
            opacity: 1 !important;
            z-index: 1 !important;
          }
          html.vt-to-dark::view-transition-new(root) {
            animation: duetbooth-dark-reveal 700ms cubic-bezier(0.22, 1, 0.36, 1) both !important;
            opacity: 1 !important;
            z-index: 9999 !important;
          }
        `
        : `
          @keyframes duetbooth-light-reveal {
            from { clip-path: circle(${maxRadius}px at ${x}px ${y}px); }
            to { clip-path: circle(0px at ${x}px ${y}px); }
          }
          html.vt-to-light::view-transition-new(root) {
            animation: none !important;
            opacity: 1 !important;
            z-index: 1 !important;
          }
          html.vt-to-light::view-transition-old(root) {
            animation: duetbooth-light-reveal 700ms cubic-bezier(0.22, 1, 0.36, 1) both !important;
            opacity: 1 !important;
            z-index: 9999 !important;
          }
        `;

      const transition = startViewTransition(() => {
        flushSync(() => {
          setPreferenceState(next);
        });
        applyThemeToDom(nextResolved);
      });

      const cleanup = () => {
        root.classList.remove('vt-active', 'vt-to-dark', 'vt-to-light');
        if (styleEl) styleEl.textContent = '';
        isTransitioningRef.current = false;
      };

      const safetyTimer = window.setTimeout(cleanup, 950);

      void transition.finished.finally(() => {
        window.clearTimeout(safetyTimer);
        cleanup();
      });
    },
    [resolvedTheme]
  );

  return (
    <ThemeContext.Provider value={{ preference, resolvedTheme, setPreference }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    return {
      preference: 'system' as ThemePreference,
      resolvedTheme: 'light' as ResolvedTheme,
      setPreference: () => {},
    };
  }
  return ctx;
}
