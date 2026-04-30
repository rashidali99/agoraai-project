'use client';

import React, {
  createContext, useContext, useEffect, useState, useCallback,
} from 'react';

// ── Theme definitions ────────────────────────────────────────────────────────

export type ThemeId =
  | 'moonlight'   // default deep blue-dark
  | 'light'       // clean off-white
  | 'monokai'     // warm dark (classic editor)
  | 'nord'        // arctic blue
  | 'dracula'     // purple-accented dark
  | 'solarized'   // solarized dark
  | 'tokyo-night' // deep blue-dark with blue/purple accents
  | 'catppuccin'  // warm pastel dark
  | 'one-dark'    // Atom One Dark inspired
  | 'gruvbox'     // warm retro dark
  | 'github-dark' // GitHub's dark mode
  | 'rose-pine'   // muted rose/purple dark
  | 'kanagawa'    // Japanese ink inspired dark
  | 'ayu-dark'    // warm orange accent dark
  | 'horizon'     // warm sunset dark
  | 'material-darker' // material design dark
  | 'vitesse-dark'    // green/warm tones dark
  | 'poimandres'      // teal/purple dark
  | 'night-owl'       // blue/medium contrast dark
  | 'everforest'      // nature-inspired green dark
  | 'outrun'          // retro neon/synthwave dark
  | 'cobalt2'         // deep blue with warm accents
  | 'synthwave-84'    // neon purple/pink
  | 'city-lights'     // muted blue-gray
  | 'panda'           // light touches on dark
  | 'firewatch'       // warm orange/red dark
  | 'shades-of-purple' // purple/violet
  | 'emerald-dark'    // green-tinted dark
  | 'arctic';         // icy blue-white

export interface ThemeDef {
  id: ThemeId;
  label: string;
  isDark: boolean;
  /** Palette preview swatches: [background, foreground, accent] */
  swatches: [string, string, string];
}

export const THEMES: ThemeDef[] = [
  {
    id: 'moonlight',
    label: 'Moonlight',
    isDark: true,
    swatches: ['#1a1b27', '#e8e8f0', '#10b981'],
  },
  {
    id: 'light',
    label: 'Light',
    isDark: false,
    swatches: ['#f8f8f8', '#1a1b27', '#16a34a'],
  },
  {
    id: 'monokai',
    label: 'Monokai',
    isDark: true,
    swatches: ['#272822', '#f8f8f2', '#a6e22e'],
  },
  {
    id: 'nord',
    label: 'Nord',
    isDark: true,
    swatches: ['#2e3440', '#e5e9f0', '#88c0d0'],
  },
  {
    id: 'dracula',
    label: 'Dracula',
    isDark: true,
    swatches: ['#282a36', '#f8f8f2', '#50fa7b'],
  },
  {
    id: 'solarized',
    label: 'Solarized Dark',
    isDark: true,
    swatches: ['#002b36', '#839496', '#268bd2'],
  },
  {
    id: 'tokyo-night',
    label: 'Tokyo Night',
    isDark: true,
    swatches: ['#1a1b2e', '#a9b1d6', '#7aa2f7'],
  },
  {
    id: 'catppuccin',
    label: 'Catppuccin Mocha',
    isDark: true,
    swatches: ['#1e1e2e', '#cdd6f4', '#cba6f7'],
  },
  {
    id: 'one-dark',
    label: 'One Dark',
    isDark: true,
    swatches: ['#282c34', '#abb2bf', '#61afef'],
  },
  {
    id: 'gruvbox',
    label: 'Gruvbox Dark',
    isDark: true,
    swatches: ['#282828', '#ebdbb2', '#fe8019'],
  },
  {
    id: 'github-dark',
    label: 'GitHub Dark',
    isDark: true,
    swatches: ['#0d1117', '#c9d1d9', '#58a6ff'],
  },
  {
    id: 'rose-pine',
    label: 'Rosé Pine',
    isDark: true,
    swatches: ['#191724', '#e0def4', '#c4a7e7'],
  },
  {
    id: 'kanagawa',
    label: 'Kanagawa',
    isDark: true,
    swatches: ['#1f1f28', '#dcd7ba', '#7e9cd8'],
  },
  {
    id: 'ayu-dark',
    label: 'Ayu Dark',
    isDark: true,
    swatches: ['#0a0e14', '#b3b1ad', '#e6b450'],
  },
  {
    id: 'horizon',
    label: 'Horizon',
    isDark: true,
    swatches: ['#1c1e26', '#e0def4', '#e59467'],
  },
  {
    id: 'material-darker',
    label: 'Material Darker',
    isDark: true,
    swatches: ['#212121', '#eeffff', '#82aaff'],
  },
  {
    id: 'vitesse-dark',
    label: 'Vitesse Dark',
    isDark: true,
    swatches: ['#121212', '#dbd7ca', '#4d9375'],
  },
  {
    id: 'poimandres',
    label: 'Poimandres',
    isDark: true,
    swatches: ['#1a1b27', '#e4f0fb', '#5de4c7'],
  },
  {
    id: 'night-owl',
    label: 'Night Owl',
    isDark: true,
    swatches: ['#011627', '#d6deeb', '#82aaff'],
  },
  {
    id: 'everforest',
    label: 'Everforest',
    isDark: true,
    swatches: ['#2b3339', '#d3c6aa', '#a7c080'],
  },
  {
    id: 'outrun',
    label: 'Outrun',
    isDark: true,
    swatches: ['#141429', '#e0e0e8', '#ff4242'],
  },
  {
    id: 'cobalt2',
    label: 'Cobalt2',
    isDark: true,
    swatches: ['#193549', '#e0e0e0', '#ffc600'],
  },
  {
    id: 'synthwave-84',
    label: "Synthwave '84",
    isDark: true,
    swatches: ['#1a1c2e', '#e0def4', '#f92fad'],
  },
  {
    id: 'city-lights',
    label: 'City Lights',
    isDark: true,
    swatches: ['#1d252c', '#b7c5d3', '#6897e5'],
  },
  {
    id: 'panda',
    label: 'Panda Syntax',
    isDark: true,
    swatches: ['#292a2b', '#e6e6e6', '#ff2b68'],
  },
  {
    id: 'firewatch',
    label: 'Firewatch',
    isDark: true,
    swatches: ['#1b2027', '#d5c8b8', '#e85533'],
  },
  {
    id: 'shades-of-purple',
    label: 'Shades of Purple',
    isDark: true,
    swatches: ['#2d2b55', '#e0def4', '#a580e5'],
  },
  {
    id: 'emerald-dark',
    label: 'Emerald Dark',
    isDark: true,
    swatches: ['#0d1b14', '#a8d5ba', '#34d399'],
  },
  {
    id: 'arctic',
    label: 'Arctic',
    isDark: true,
    swatches: ['#1a2030', '#e8f0ff', '#6ec6ff'],
  },
];

// ── Context ──────────────────────────────────────────────────────────────────

interface ThemeContextValue {
  themeId: ThemeId;
  setTheme: (id: ThemeId) => void;
  themes: ThemeDef[];
  currentTheme: ThemeDef;
}

const ThemeContext = createContext<ThemeContextValue>({
  themeId: 'moonlight',
  setTheme: () => {},
  themes: THEMES,
  currentTheme: THEMES[0],
});

const STORAGE_KEY = 'agora-theme';

function applyTheme(id: ThemeId) {
  const html = document.documentElement;
  // Remove all theme classes
  THEMES.forEach((t) => html.classList.remove(`theme-${t.id}`));
  // Remove dark/light then re-apply based on chosen theme
  html.classList.remove('dark', 'light');

  const def = THEMES.find((t) => t.id === id) ?? THEMES[0];
  html.classList.add(`theme-${id}`);
  if (def.isDark) html.classList.add('dark');
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [themeId, setThemeId] = useState<ThemeId>('moonlight');

  // Hydrate from localStorage on mount
  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY) as ThemeId | null;
    const initial: ThemeId =
      saved && THEMES.some((t) => t.id === saved) ? saved : 'moonlight';
    setThemeId(initial);
    applyTheme(initial);
  }, []);

  const setTheme = useCallback((id: ThemeId) => {
    setThemeId(id);
    localStorage.setItem(STORAGE_KEY, id);
    applyTheme(id);
  }, []);

  const currentTheme = THEMES.find((t) => t.id === themeId) ?? THEMES[0];

  return (
    <ThemeContext.Provider value={{ themeId, setTheme, themes: THEMES, currentTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
