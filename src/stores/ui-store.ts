/**
 * UI store — manages sidebar, panels, overlays, tabs, and theme state.
 */

import { create } from 'zustand';
import type { TabItem, AppView } from '@/types';
import { defaultTabs } from '@/lib/mock-data';

// ── State ───────────────────────────────────────────────────────────────────

interface UIState {
  sidebarCollapsed: boolean;
  rightPanelOpen: boolean;
  showChangelog: boolean;
  showSettings: boolean;
  showShortcuts: boolean;
  showCommandPalette: boolean;
  showGlobalSearch: boolean;
  showOnboarding: boolean;
  view: AppView;
  tabs: TabItem[];
  activeTabId: string;
  theme: string;
}

// ── Actions ─────────────────────────────────────────────────────────────────

interface UIActions {
  toggleSidebar: () => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  toggleRightPanel: () => void;
  toggleChangelog: () => void;
  openSettings: () => void;
  closeSettings: () => void;
  toggleShortcuts: () => void;
  openCommandPalette: () => void;
  closeCommandPalette: () => void;
  toggleGlobalSearch: () => void;
  openOnboarding: () => void;
  closeOnboarding: () => void;
  setView: (view: AppView) => void;
  addTab: (tab: TabItem) => void;
  removeTab: (tabId: string) => void;
  setActiveTab: (tabId: string) => void;
  setTheme: (theme: string) => void;
  reset: () => void;
}

type UIStore = UIState & UIActions;

const getInitialOnboarding = () => {
  if (typeof localStorage === 'undefined') return false;
  return !localStorage.getItem('agora_onboarded') && !localStorage.getItem('openai_api_key');
};

const getInitialTheme = () => {
  if (typeof localStorage === 'undefined') return 'moonlight';
  return localStorage.getItem('agora-theme') || 'moonlight';
};

const initialState: UIState = {
  sidebarCollapsed: false,
  rightPanelOpen: false,
  showChangelog: false,
  showSettings: false,
  showShortcuts: false,
  showCommandPalette: false,
  showGlobalSearch: false,
  showOnboarding: getInitialOnboarding(),
  view: 'chat',
  tabs: [...defaultTabs],
  activeTabId: 'tab-chat',
  theme: getInitialTheme(),
};

export const useUIStore = create<UIStore>((set) => ({
  ...initialState,

  toggleSidebar: () =>
    set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),

  setSidebarCollapsed: (collapsed) =>
    set({ sidebarCollapsed: collapsed }),

  toggleRightPanel: () =>
    set((s) => ({ rightPanelOpen: !s.rightPanelOpen })),

  toggleChangelog: () =>
    set((s) => ({ showChangelog: !s.showChangelog })),

  openSettings: () => set({ showSettings: true }),

  closeSettings: () => set({ showSettings: false }),

  toggleShortcuts: () =>
    set((s) => ({ showShortcuts: !s.showShortcuts })),

  openCommandPalette: () => set({ showCommandPalette: true }),

  closeCommandPalette: () => set({ showCommandPalette: false }),

  toggleGlobalSearch: () =>
    set((s) => ({ showGlobalSearch: !s.showGlobalSearch })),

  openOnboarding: () => set({ showOnboarding: true }),

  closeOnboarding: () => {
    localStorage.setItem('agora_onboarded', '1');
    set({ showOnboarding: false });
  },

  setView: (view) => set({ view }),

  addTab: (tab) =>
    set((s) => ({
      tabs: [...s.tabs, tab],
      activeTabId: tab.id,
    })),

  removeTab: (tabId) =>
    set((s) => {
      const tabs = s.tabs.filter((t) => t.id !== tabId);
      const activeTabId =
        s.activeTabId === tabId
          ? tabs.length > 0
            ? tabs[tabs.length - 1].id
            : 'tab-chat'
          : s.activeTabId;
      return { tabs, activeTabId };
    }),

  setActiveTab: (tabId) => set({ activeTabId: tabId }),

  setTheme: (theme) => {
    localStorage.setItem('agora-theme', theme);
    set({ theme });
  },

  reset: () => set(initialState),
}));
