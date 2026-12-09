import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { MotionConfig } from 'motion/react';
import { Moon, Sparkles, Zap } from 'lucide-react';

export type SiteThemeId = 'classic' | 'gold-glassy';

const STORAGE_KEY = 'atx_site_theme';

interface ThemeContextValue {
  theme: SiteThemeId;
  isGoldGlassy: boolean;
  setTheme: (next: SiteThemeId) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'classic',
  isGoldGlassy: false,
  setTheme: () => {},
  toggleTheme: () => {},
});

function readStoredTheme(): SiteThemeId {
  if (typeof window === 'undefined') return 'classic';
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === 'gold-glassy') return 'gold-glassy';
  } catch {
    // Ignore storage access errors in restricted environments
  }
  return 'classic';
}

function applyThemeToDocument(theme: SiteThemeId): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.theme = theme;

  const isGold = theme === 'gold-glassy';
  document.body.style.backgroundColor = isGold ? '#110D06' : '#090B10';
  document.body.style.color = isGold ? '#FEF8EC' : '#f4f1ea';

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', isGold ? '#110D06' : '#090B10');
  }
}

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<SiteThemeId>(() => readStoredTheme());

  useEffect(() => {
    applyThemeToDocument(theme);
    try {
      window.localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // Ignore storage write errors
    }
  }, [theme]);

  const setTheme = useCallback((next: SiteThemeId) => {
    setThemeState(next);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => (prev === 'gold-glassy' ? 'classic' : 'gold-glassy'));
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      isGoldGlassy: theme === 'gold-glassy',
      setTheme,
      toggleTheme,
    }),
    [theme, setTheme, toggleTheme]
  );

  return (
    <ThemeContext.Provider value={value}>
      <MotionConfig reducedMotion={theme === 'gold-glassy' ? 'always' : 'user'}>
        {children}
      </MotionConfig>
    </ThemeContext.Provider>
  );
};

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}

interface ThemeSwitcherProps {
  variant?: 'compact' | 'drawer';
  className?: string;
}

export const ThemeSwitcher: React.FC<ThemeSwitcherProps> = ({
  variant = 'compact',
  className = '',
}) => {
  const { theme, isGoldGlassy, setTheme, toggleTheme } = useTheme();

  if (variant === 'drawer') {
    return (
      <div
        className={`rounded-xl border p-2.5 space-y-2 ${
          isGoldGlassy
            ? 'bg-amber-950/35 border-amber-400/30'
            : 'bg-slate-900/75 border-slate-800'
        } ${className}`}
      >
        <div className="flex items-center justify-between gap-2 px-1">
          <span className="text-[11px] font-medium text-amber-200/90">
            Site Theme
          </span>
          <span className="text-[10px] font-mono text-amber-300/80">
            {isGoldGlassy ? 'Gold Glassy · Lite' : 'Classic Dark'}
          </span>
        </div>
        <div
          role="group"
          aria-label="Choose site color theme"
          className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-black/35 border border-white/10"
        >
          <button
            type="button"
            onClick={() => setTheme('classic')}
            aria-pressed={theme === 'classic'}
            className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-md text-xs font-semibold whitespace-nowrap transition-colors ${
              theme === 'classic'
                ? 'bg-slate-800 text-white border border-slate-600/80 shadow-xs'
                : 'text-slate-300 hover:text-white hover:bg-white/5 border border-transparent'
            }`}
          >
            <Moon className="w-3.5 h-3.5 text-sky-300 shrink-0" />
            <span>Classic</span>
          </button>
          <button
            type="button"
            onClick={() => setTheme('gold-glassy')}
            aria-pressed={theme === 'gold-glassy'}
            className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-md text-xs font-semibold whitespace-nowrap transition-colors ${
              theme === 'gold-glassy'
                ? 'bg-gradient-to-r from-amber-500/90 to-yellow-500/85 text-stone-950 border border-amber-200/70 shadow-xs'
                : 'text-amber-200/90 hover:text-amber-100 hover:bg-amber-500/10 border border-transparent'
            }`}
          >
            <Zap className="w-3.5 h-3.5 shrink-0" />
            <span>Gold Lite</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      title={
        isGoldGlassy
          ? 'Switch to Classic Theme'
          : 'Switch to Gold Glassy Lite (Fast Mode)'
      }
      aria-label={
        isGoldGlassy
          ? 'Active theme: Gold Glassy Lite. Click to switch to Classic theme.'
          : 'Active theme: Classic. Click to switch to Gold Glassy Lite fast theme.'
      }
      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
        isGoldGlassy
          ? 'bg-gradient-to-r from-amber-400/25 via-yellow-300/20 to-amber-500/25 border-amber-300/60 text-amber-100 hover:bg-amber-400/30 shadow-[inset_0_1px_0_rgba(254,243,199,0.3)]'
          : 'bg-slate-900/80 border-amber-500/35 text-amber-200 hover:border-amber-400/70 hover:bg-slate-800/90 hover:text-white'
      } ${className}`}
    >
      {isGoldGlassy ? (
        <>
          <Zap className="w-3.5 h-3.5 text-amber-300 shrink-0" />
          <span className="hidden sm:inline">Gold Lite</span>
        </>
      ) : (
        <>
          <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span className="hidden sm:inline">Gold Glass</span>
        </>
      )}
    </button>
  );
};
