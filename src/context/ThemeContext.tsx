import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { MotionConfig } from 'motion/react';
import { Moon, Sun, Zap } from 'lucide-react';

export type SiteThemeId = 'white-glass' | 'obsidian-lite' | 'gold-glassy';

const STORAGE_KEY = 'atx_site_theme_v2';

interface ThemeContextValue {
  theme: SiteThemeId;
  isWhiteGlass: boolean;
  isObsidianLite: boolean;
  isGoldGlassy: boolean;
  isLite: boolean;
  setTheme: (next: SiteThemeId) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'white-glass',
  isWhiteGlass: true,
  isObsidianLite: false,
  isGoldGlassy: false,
  isLite: false,
  setTheme: () => {},
  toggleTheme: () => {},
});

function readStoredTheme(): SiteThemeId {
  if (typeof window === 'undefined') return 'white-glass';
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === 'obsidian-lite' || saved === 'gold-glassy' || saved === 'white-glass') {
      return saved;
    }
  } catch {
    // Ignore storage access errors in restricted environments
  }
  return 'white-glass';
}

function applyThemeToDocument(theme: SiteThemeId): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.theme = theme;

  const isWhite = theme === 'white-glass';
  const isGold = theme === 'gold-glassy';

  document.body.style.backgroundColor = isWhite ? '#EEF2F7' : isGold ? '#110D06' : '#090B10';
  document.body.style.color = isWhite ? '#0F172A' : isGold ? '#FEF8EC' : '#f4f1ea';

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', isWhite ? '#EEF2F7' : isGold ? '#110D06' : '#090B10');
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
    setThemeState((prev) => (prev === 'white-glass' ? 'obsidian-lite' : 'white-glass'));
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      isWhiteGlass: theme === 'white-glass',
      isObsidianLite: theme === 'obsidian-lite',
      isGoldGlassy: theme === 'gold-glassy',
      isLite: theme === 'obsidian-lite' || theme === 'gold-glassy',
      setTheme,
      toggleTheme,
    }),
    [theme, setTheme, toggleTheme]
  );

  return (
    <ThemeContext.Provider value={value}>
      <MotionConfig reducedMotion={value.isLite ? 'always' : 'user'}>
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
  const { theme, isWhiteGlass, isObsidianLite, setTheme, toggleTheme } = useTheme();

  if (variant === 'drawer') {
    return (
      <div
        className={`rounded-xl border p-2.5 space-y-2 ${
          isWhiteGlass
            ? 'bg-white/80 border-slate-200/90 shadow-[inset_0_1px_0_#ffffff,0_8px_20px_rgba(100,116,139,0.12)]'
            : theme === 'gold-glassy'
              ? 'bg-amber-950/35 border-amber-400/30'
              : 'bg-slate-900/75 border-slate-800'
        } ${className}`}
      >
        <div className="flex items-center justify-between gap-2 px-1">
          <span
            className={`text-[11px] font-semibold ${
              isWhiteGlass ? 'text-slate-700' : 'text-amber-200/90'
            }`}
          >
            Main Page Theme
          </span>
          <span
            className={`text-[10px] font-mono font-semibold ${
              isWhiteGlass ? 'text-amber-700' : 'text-amber-300/90'
            }`}
          >
            {isWhiteGlass ? 'White 3D Glass' : isObsidianLite ? 'Obsidian · Lite' : 'Gold · Lite'}
          </span>
        </div>
        <div
          role="group"
          aria-label="Choose main page theme"
          className={`grid grid-cols-2 gap-1.5 p-1 rounded-lg border ${
            isWhiteGlass
              ? 'bg-slate-200/70 border-slate-300/70 shadow-[inset_2px_2px_5px_rgba(148,163,184,0.28),inset_-2px_-2px_5px_rgba(255,255,255,0.9)]'
              : 'bg-black/35 border-white/10'
          }`}
        >
          <button
            type="button"
            onClick={() => setTheme('white-glass')}
            aria-pressed={isWhiteGlass}
            className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-md text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
              isWhiteGlass
                ? 'bg-white text-slate-900 border border-white shadow-[0_3px_10px_rgba(100,116,139,0.22),inset_0_1px_0_#ffffff]'
                : 'text-slate-300 hover:text-white hover:bg-white/5 border border-transparent'
            }`}
          >
            <Sun
              className={`w-3.5 h-3.5 shrink-0 ${
                isWhiteGlass ? 'text-amber-600' : 'text-amber-300'
              }`}
            />
            <span>White 3D</span>
          </button>
          <button
            type="button"
            onClick={() => setTheme('obsidian-lite')}
            aria-pressed={isObsidianLite}
            className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-md text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
              isObsidianLite
                ? 'bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 border border-amber-200/80 shadow-xs'
                : isWhiteGlass
                  ? 'text-slate-700 hover:text-slate-950 hover:bg-white/60 border border-transparent'
                  : 'text-amber-200/90 hover:text-amber-100 hover:bg-amber-500/10 border border-transparent'
            }`}
          >
            <Zap
              className={`w-3.5 h-3.5 shrink-0 ${
                isObsidianLite ? 'text-slate-950' : isWhiteGlass ? 'text-slate-600' : 'text-amber-300'
              }`}
            />
            <span>Obsidian Lite</span>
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
        isWhiteGlass
          ? 'Switch to Obsidian Lite (First Dark · Fast Mode)'
          : 'Switch to White 3D Glassy Theme (Default)'
      }
      aria-label={
        isWhiteGlass
          ? 'Active theme: White 3D Glassy. Click to switch to Obsidian Lite fast dark mode.'
          : 'Active theme: Obsidian Lite. Click to switch to White 3D Glassy theme.'
      }
      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
        isWhiteGlass
          ? 'bg-white/85 border-slate-200/90 text-slate-800 hover:text-slate-950 hover:border-amber-400/70 shadow-[-2px_-2px_6px_rgba(255,255,255,0.95),3px_3px_8px_rgba(148,163,184,0.28)]'
          : 'bg-slate-900/85 border-amber-400/40 text-amber-200 hover:border-amber-300/70 hover:text-white'
      } ${className}`}
    >
      {isWhiteGlass ? (
        <>
          <Moon className="w-3.5 h-3.5 text-slate-700 shrink-0" />
          <span>Obsidian Lite</span>
        </>
      ) : (
        <>
          <Sun className="w-3.5 h-3.5 text-amber-300 shrink-0" />
          <span>White 3D</span>
        </>
      )}
    </button>
  );
};
