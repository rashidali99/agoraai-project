/**
 * File system service — backend abstraction for file operations.
 *
 * Wraps Tauri IPC commands for reading, writing, editing files and
 * managing workspace changes.
 */

import type { FileChange, FileDiff } from '@/types';

// ── Service interface ───────────────────────────────────────────────────────

export interface FsService {
  readFile: (path: string) => Promise<string>;
  listDirectory: (path?: string) => Promise<FileSystemEntry[]>;
  listDirectoryTree: () => Promise<FileSystemEntry[]>;
  setWorkspace: (path: string) => Promise<void>;
  getWorkspace: () => Promise<string | null>;
  writeFile: (path: string, content: string) => Promise<void>;
  editFile: (path: string, oldStr: string, newStr: string) => Promise<void>;
  getChanges: () => Promise<FileChange[]>;
  getChangeDetail: (id: string) => Promise<ChangeDetail | null>;
  applyChange: (id: string) => Promise<void>;
  revertChange: (id: string) => Promise<void>;
  clearAllChanges: () => Promise<void>;
}

export interface FileSystemEntry {
  name: string;
  path: string;
  is_directory: boolean;
}

export interface ChangeDetail {
  id: string;
  path: string;
  original_content: string | null;
  new_content: string;
  timestamp: string;
}

// ── Tauri implementation ────────────────────────────────────────────────────

class TauriFsService implements FsService {
  private async invoke<T>(command: string, args?: Record<string, unknown>): Promise<T> {
    const { invoke } = await import('@tauri-apps/api/core');
    return invoke<T>(command, args);
  }

  async readFile(path: string): Promise<string> {
    return this.invoke<string>('read_file', { path });
  }

  async listDirectory(path?: string): Promise<FileSystemEntry[]> {
    return this.invoke<FileSystemEntry[]>('list_directory', { path: path ?? '' });
  }

  async listDirectoryTree(): Promise<FileSystemEntry[]> {
    return this.invoke<FileSystemEntry[]>('list_directory_tree');
  }

  async setWorkspace(path: string): Promise<void> {
    return this.invoke('set_workspace', { path });
  }

  async getWorkspace(): Promise<string | null> {
    return this.invoke<string | null>('get_workspace');
  }

  async writeFile(path: string, content: string): Promise<void> {
    return this.invoke('write_file', { path, content });
  }

  async editFile(path: string, oldStr: string, newStr: string): Promise<void> {
    return this.invoke('edit_file', { path, oldStr, newStr });
  }

  async getChanges(): Promise<FileChange[]> {
    return this.invoke<FileChange[]>('get_changes');
  }

  async getChangeDetail(id: string): Promise<ChangeDetail | null> {
    return this.invoke<ChangeDetail | null>('get_change_detail', { changeId: id });
  }

  async applyChange(id: string): Promise<void> {
    return this.invoke('apply_change', { changeId: id });
  }

  async revertChange(id: string): Promise<void> {
    return this.invoke('revert_change', { changeId: id });
  }

  async clearAllChanges(): Promise<void> {
    return this.invoke('clear_all_changes');
  }
}

// ── Mock implementation (for browser dev) ───────────────────────────────────

class MockFsService implements FsService {
  private workspace: string | null = null;
  private files = new Map<string, string>();

  async readFile(path: string): Promise<string> {
    return this.files.get(path) ?? `// File content for ${path}`;
  }

  async listDirectory(_path?: string): Promise<FileSystemEntry[]> {
    return [];
  }

  async listDirectoryTree(): Promise<FileSystemEntry[]> {
    return [];
  }

  async setWorkspace(path: string): Promise<void> {
    this.workspace = path;
  }

  async getWorkspace(): Promise<string | null> {
    return this.workspace;
  }

  async writeFile(path: string, content: string): Promise<void> {
    this.files.set(path, content);
  }

  async editFile(path: string, oldStr: string, newStr: string): Promise<void> {
    const current = this.files.get(path) ?? '';
    this.files.set(path, current.replace(oldStr, newStr));
  }

  async getChanges(): Promise<FileChange[]> {
    return [];
  }

  async getChangeDetail(_id: string): Promise<ChangeDetail | null> {
    return null;
  }

  async applyChange(_id: string): Promise<void> {}

  async revertChange(_id: string): Promise<void> {}

  async clearAllChanges(): Promise<void> {}
}

// ── Singleton ───────────────────────────────────────────────────────────────

let _instance: FsService | null = null;

export function getFsService(): FsService {
  if (!_instance) {
    // In browser (non-Tauri) mode, use mock service
    const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
    _instance = isTauri ? new TauriFsService() : new MockFsService();
  }
  return _instance;
}

export function setFsService(service: FsService): void {
  _instance = service;
}
