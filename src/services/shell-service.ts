/**
 * Shell service — backend abstraction for shell command operations.
 */

// ── Types ───────────────────────────────────────────────────────────────────

export interface RunningProcess {
  id: string;
  command: string;
  startTime: string;
  status: 'running' | 'completed' | 'failed';
  exitCode?: number;
  stdout?: string;
  stderr?: string;
}

export interface RunCommandOptions {
  cwd?: string;
  timeout?: number;
  env?: Record<string, string>;
}

// ── Service interface ───────────────────────────────────────────────────────

export interface ShellService {
  runCommand: (cmd: string, options?: RunCommandOptions) => Promise<string>;
  getRunningProcesses: () => Promise<RunningProcess[]>;
  approveCommand: (id: string) => Promise<void>;
  denyCommand: (id: string) => Promise<void>;
  getCommandAllowlist: () => Promise<string[]>;
  updateCommandAllowlist: (list: string[]) => Promise<void>;
}

// ── Tauri implementation ────────────────────────────────────────────────────

class TauriShellService implements ShellService {
  private async invoke<T>(command: string, args?: Record<string, unknown>): Promise<T> {
    const { invoke } = await import('@tauri-apps/api/core');
    return invoke<T>(command, args);
  }

  async runCommand(cmd: string, options?: RunCommandOptions): Promise<string> {
    return this.invoke<string>('run_command', { command: cmd, ...options });
  }

  async getRunningProcesses(): Promise<RunningProcess[]> {
    return this.invoke<RunningProcess[]>('get_running_processes');
  }

  async approveCommand(id: string): Promise<void> {
    return this.invoke('approve_command', { commandId: id });
  }

  async denyCommand(id: string): Promise<void> {
    return this.invoke('deny_command', { commandId: id });
  }

  async getCommandAllowlist(): Promise<string[]> {
    return this.invoke<string[]>('get_command_allowlist');
  }

  async updateCommandAllowlist(list: string[]): Promise<void> {
    return this.invoke('update_command_allowlist', { allowlist: list });
  }
}

// ── Mock implementation ─────────────────────────────────────────────────────

class MockShellService implements ShellService {
  private allowlist = ['npm install', 'npm test', 'npm run build', 'git status'];

  async runCommand(cmd: string, _options?: RunCommandOptions): Promise<string> {
    // Simulate command output
    if (cmd.includes('npm install')) return 'added 12 packages in 3.2s';
    if (cmd.includes('npm test')) return 'Tests: 4 passed, 1 failed';
    if (cmd.includes('npm run build')) return 'Build completed successfully';
    if (cmd.includes('git')) return 'On branch main\nnothing to commit';
    return `Command executed: ${cmd}`;
  }

  async getRunningProcesses(): Promise<RunningProcess[]> {
    return [];
  }

  async approveCommand(_id: string): Promise<void> {}

  async denyCommand(_id: string): Promise<void> {}

  async getCommandAllowlist(): Promise<string[]> {
    return [...this.allowlist];
  }

  async updateCommandAllowlist(list: string[]): Promise<void> {
    this.allowlist = [...list];
  }
}

// ── Singleton ───────────────────────────────────────────────────────────────

let _instance: ShellService | null = null;

export function getShellService(): ShellService {
  if (!_instance) {
    const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
    _instance = isTauri ? new TauriShellService() : new MockShellService();
  }
  return _instance;
}

export function setShellService(service: ShellService): void {
  _instance = service;
}
