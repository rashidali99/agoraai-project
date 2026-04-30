/**
 * Store service — backend abstraction for settings/persistence.
 *
 * Wraps Tauri IPC commands for persisting application settings,
 * providers, MCP servers, and agent skills.
 */

import type { Provider, MCPServer, AgentSkill, AppSettings } from '@/types';

// ── Service interface ───────────────────────────────────────────────────────

export interface StoreService {
  getSettings: () => Promise<AppSettings | null>;
  updateSettings: (settings: Partial<AppSettings>) => Promise<void>;
  getProviders: () => Promise<Provider[]>;
  updateProviders: (providers: Provider[]) => Promise<void>;
  getMCPServers: () => Promise<MCPServer[]>;
  updateMCPServers: (servers: MCPServer[]) => Promise<void>;
  getAgentSkills: () => Promise<AgentSkill[]>;
  updateAgentSkills: (skills: AgentSkill[]) => Promise<void>;
}

// ── Tauri implementation ────────────────────────────────────────────────────

class TauriStoreService implements StoreService {
  private async invoke<T>(command: string, args?: Record<string, unknown>): Promise<T> {
    const { invoke } = await import('@tauri-apps/api/core');
    return invoke<T>(command, args);
  }

  async getSettings(): Promise<AppSettings | null> {
    return this.invoke<AppSettings | null>('get_settings');
  }

  async updateSettings(settings: Partial<AppSettings>): Promise<void> {
    return this.invoke('update_settings', { settings });
  }

  async getProviders(): Promise<Provider[]> {
    return this.invoke<Provider[]>('get_providers');
  }

  async updateProviders(providers: Provider[]): Promise<void> {
    return this.invoke('update_providers', { providers });
  }

  async getMCPServers(): Promise<MCPServer[]> {
    return this.invoke<MCPServer[]>('get_mcp_servers');
  }

  async updateMCPServers(servers: MCPServer[]): Promise<void> {
    return this.invoke('update_mcp_servers', { servers });
  }

  async getAgentSkills(): Promise<AgentSkill[]> {
    return this.invoke<AgentSkill[]>('get_agent_skills');
  }

  async updateAgentSkills(skills: AgentSkill[]): Promise<void> {
    return this.invoke('update_agent_skills', { skills });
  }
}

// ── LocalStorage implementation (fallback) ──────────────────────────────────

class LocalStoreService implements StoreService {
  private get<T>(key: string, fallback: T): T {
    try {
      const raw = localStorage.getItem(`agora_${key}`);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  private set<T>(key: string, value: T): void {
    localStorage.setItem(`agora_${key}`, JSON.stringify(value));
  }

  async getSettings(): Promise<AppSettings | null> {
    return this.get('settings', null);
  }

  async updateSettings(settings: Partial<AppSettings>): Promise<void> {
    const current = await this.getSettings();
    this.set('settings', { ...current, ...settings });
  }

  async getProviders(): Promise<Provider[]> {
    return this.get('providers', []);
  }

  async updateProviders(providers: Provider[]): Promise<void> {
    this.set('providers', providers);
  }

  async getMCPServers(): Promise<MCPServer[]> {
    return this.get('mcp_servers', []);
  }

  async updateMCPServers(servers: MCPServer[]): Promise<void> {
    this.set('mcp_servers', servers);
  }

  async getAgentSkills(): Promise<AgentSkill[]> {
    return this.get('agent_skills', []);
  }

  async updateAgentSkills(skills: AgentSkill[]): Promise<void> {
    this.set('agent_skills', skills);
  }
}

// ── Singleton ───────────────────────────────────────────────────────────────

let _instance: StoreService | null = null;

export function getStoreService(): StoreService {
  if (!_instance) {
    const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
    _instance = isTauri ? new TauriStoreService() : new LocalStoreService();
  }
  return _instance;
}

export function setStoreService(service: StoreService): void {
  _instance = service;
}
