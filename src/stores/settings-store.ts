/**
 * Settings store — manages providers, MCP servers, agents, skills, and
 * configuration.
 */

import { create } from 'zustand';
import type {
  Provider, MCPServer, AgentSkill, ReviewPolicy, ThinkingLevel,
  DetectedConfig, IndexingStatus,
} from '@/types';

// ── State ───────────────────────────────────────────────────────────────────

interface SettingsState {
  providers: Provider[];
  mcpServers: MCPServer[];
  agents: AgentSkill[];
  skills: AgentSkill[];
  reviewPolicy: ReviewPolicy;
  autoRunEnabled: boolean;
  commandAllowlist: string[];
  indexingStatus: IndexingStatus | null;
  activeModel: string;
  thinkingLevel: ThinkingLevel;
  detectedConfigs: DetectedConfig[];
  apiKey: string;
}

// ── Actions ─────────────────────────────────────────────────────────────────

interface SettingsActions {
  loadSettings: () => Promise<void>;
  updateProvider: (id: string, patch: Partial<Provider>) => void;
  addProvider: (provider: Provider) => void;
  removeProvider: (id: string) => void;
  setActiveProvider: (id: string) => void;
  updateMCPServer: (id: string, patch: Partial<MCPServer>) => void;
  addMCPServer: (server: MCPServer) => void;
  removeMCPServer: (id: string) => void;
  updateAgent: (id: string, patch: Partial<AgentSkill>) => void;
  addAgent: (agent: AgentSkill) => void;
  removeAgent: (id: string) => void;
  updateSkill: (id: string, patch: Partial<AgentSkill>) => void;
  addSkill: (skill: AgentSkill) => void;
  removeSkill: (id: string) => void;
  setReviewPolicy: (policy: ReviewPolicy) => void;
  setAutoRunEnabled: (enabled: boolean) => void;
  setCommandAllowlist: (commands: string[]) => void;
  addToAllowlist: (command: string) => void;
  removeFromAllowlist: (command: string) => void;
  setIndexingStatus: (status: IndexingStatus) => void;
  setActiveModel: (model: string) => void;
  setThinkingLevel: (level: ThinkingLevel) => void;
  setDetectedConfigs: (configs: DetectedConfig[]) => void;
  setApiKey: (key: string) => void;
  reset: () => void;
}

type SettingsStore = SettingsState & SettingsActions;

const initialState: SettingsState = {
  providers: [],
  mcpServers: [],
  agents: [],
  skills: [],
  reviewPolicy: 'manual',
  autoRunEnabled: false,
  commandAllowlist: ['npm install', 'npm test', 'npm run build', 'npm run dev', 'git status', 'git add', 'git commit'],
  indexingStatus: null,
  activeModel: 'gpt-4o',
  thinkingLevel: 'medium',
  detectedConfigs: [],
  apiKey: typeof localStorage !== 'undefined' ? localStorage.getItem('openai_api_key') || '' : '',
};

export const useSettingsStore = create<SettingsStore>((set, get) => ({
  ...initialState,

  loadSettings: async () => {
    // Will delegate to store-service for Tauri persistence
  },

  updateProvider: (id, patch) =>
    set((s) => ({
      providers: s.providers.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    })),

  addProvider: (provider) =>
    set((s) => ({ providers: [...s.providers, provider] })),

  removeProvider: (id) =>
    set((s) => ({ providers: s.providers.filter((p) => p.id !== id) })),

  setActiveProvider: (id) =>
    set((s) => ({
      providers: s.providers.map((p) => ({
        ...p,
        isActive: p.id === id,
      })),
    })),

  updateMCPServer: (id, patch) =>
    set((s) => ({
      mcpServers: s.mcpServers.map((srv) => (srv.id === id ? { ...srv, ...patch } : srv)),
    })),

  addMCPServer: (server) =>
    set((s) => ({ mcpServers: [...s.mcpServers, server] })),

  removeMCPServer: (id) =>
    set((s) => ({ mcpServers: s.mcpServers.filter((srv) => srv.id !== id) })),

  updateAgent: (id, patch) =>
    set((s) => ({
      agents: s.agents.map((a) => (a.id === id ? { ...a, ...patch } : a)),
    })),

  addAgent: (agent) =>
    set((s) => ({ agents: [...s.agents, agent] })),

  removeAgent: (id) =>
    set((s) => ({ agents: s.agents.filter((a) => a.id !== id) })),

  updateSkill: (id, patch) =>
    set((s) => ({
      skills: s.skills.map((sk) => (sk.id === id ? { ...sk, ...patch } : sk)),
    })),

  addSkill: (skill) =>
    set((s) => ({ skills: [...s.skills, skill] })),

  removeSkill: (id) =>
    set((s) => ({ skills: s.skills.filter((sk) => sk.id !== id) })),

  setReviewPolicy: (policy) => set({ reviewPolicy: policy }),

  setAutoRunEnabled: (enabled) => set({ autoRunEnabled: enabled }),

  setCommandAllowlist: (commands) => set({ commandAllowlist: commands }),

  addToAllowlist: (command) =>
    set((s) => ({
      commandAllowlist: s.commandAllowlist.includes(command)
        ? s.commandAllowlist
        : [...s.commandAllowlist, command],
    })),

  removeFromAllowlist: (command) =>
    set((s) => ({
      commandAllowlist: s.commandAllowlist.filter((c) => c !== command),
    })),

  setIndexingStatus: (status) => set({ indexingStatus: status }),

  setActiveModel: (model) => set({ activeModel: model }),

  setThinkingLevel: (level) => set({ thinkingLevel: level }),

  setDetectedConfigs: (configs) => set({ detectedConfigs: configs }),

  setApiKey: (key) => {
    localStorage.setItem('openai_api_key', key);
    set({ apiKey: key });
  },

  reset: () => set(initialState),
}));
