'use client';

import React, { useState, useMemo, useCallback } from 'react';
import {
  Folder, FolderOpen, FileCode2, FileJson, FileText,
  ChevronRight, ChevronDown, Search, File, FileType,
  X,
} from 'lucide-react';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Input } from '@/components/ui/input';
import { WorkspaceFile } from '@/lib/types';

interface FileExplorerProps {
  files: WorkspaceFile[];
  onFileSelect: (path: string) => void;
  changedFiles?: { path: string; status: 'added' | 'modified' | 'deleted' }[];
  selectedFilePath?: string;
  projectName?: string;
}

/* ── File icon resolver ── */
function getFileIcon(name: string) {
  const ext = name.includes('.') ? name.split('.').pop()! : '';
  const special: Record<string, React.ReactNode> = {
    // TypeScript / TSX
    ts: <FileCode2 className="w-4 h-4 text-sky-400 shrink-0" />,
    tsx: <FileCode2 className="w-4 h-4 text-sky-400 shrink-0" />,
    // JavaScript / JSX
    js: <FileCode2 className="w-4 h-4 text-yellow-400 shrink-0" />,
    jsx: <FileCode2 className="w-4 h-4 text-yellow-400 shrink-0" />,
    mjs: <FileCode2 className="w-4 h-4 text-yellow-400 shrink-0" />,
    cjs: <FileCode2 className="w-4 h-4 text-yellow-400 shrink-0" />,
    // JSON
    json: <FileJson className="w-4 h-4 text-amber-400 shrink-0" />,
    // CSS / SCSS
    css: <FileType className="w-4 h-4 text-purple-400 shrink-0" />,
    scss: <FileType className="w-4 h-4 text-pink-400 shrink-0" />,
    less: <FileType className="w-4 h-4 text-purple-400 shrink-0" />,
    // HTML
    html: <FileCode2 className="w-4 h-4 text-orange-400 shrink-0" />,
    htm: <FileCode2 className="w-4 h-4 text-orange-400 shrink-0" />,
    // Markdown
    md: <FileText className="w-4 h-4 text-sky-300 shrink-0" />,
    mdx: <FileText className="w-4 h-4 text-sky-300 shrink-0" />,
    // Python
    py: <FileCode2 className="w-4 h-4 text-primary shrink-0" />,
    pyi: <FileCode2 className="w-4 h-4 text-primary shrink-0" />,
    // Config / env
    env: <File className="w-4 h-4 text-slate-400 shrink-0" />,
    yaml: <File className="w-4 h-4 text-slate-400 shrink-0" />,
    yml: <File className="w-4 h-4 text-slate-400 shrink-0" />,
    toml: <File className="w-4 h-4 text-slate-400 shrink-0" />,
    lock: <File className="w-4 h-4 text-slate-400 shrink-0" />,
    // Images
    svg: <File className="w-4 h-4 text-yellow-300 shrink-0" />,
    png: <File className="w-4 h-4 text-yellow-300 shrink-0" />,
    ico: <File className="w-4 h-4 text-yellow-300 shrink-0" />,
    // Prisma
    prisma: <File className="w-4 h-4 text-slate-300 shrink-0" />,
  };

  // Special filenames
  if (name === '.gitignore' || name === '.eslintrc' || name === '.prettierrc')
    return <File className="w-4 h-4 text-slate-400 shrink-0" />;
  if (name === '.env.local' || name === '.env.development' || name === '.env.production')
    return <File className="w-4 h-4 text-yellow-500 shrink-0" />;
  if (name.startsWith('.env'))
    return <File className="w-4 h-4 text-slate-400 shrink-0" />;
  if (name === 'tsconfig.json' || name === 'jsconfig.json')
    return <FileJson className="w-4 h-4 text-sky-400 shrink-0" />;
  if (name === 'package.json')
    return <FileJson className="w-4 h-4 text-primary shrink-0" />;
  if (name === 'next.config.js' || name === 'next.config.mjs' || name === 'next.config.ts')
    return <FileCode2 className="w-4 h-4 text-foreground/60 shrink-0" />;
  if (name === 'tailwind.config.js' || name === 'tailwind.config.ts')
    return <FileCode2 className="w-4 h-4 text-sky-400 shrink-0" />;
  if (name === 'postcss.config.js' || name === 'postcss.config.mjs')
    return <FileCode2 className="w-4 h-4 text-purple-400 shrink-0" />;
  if (name === 'Dockerfile' || name === 'docker-compose.yml')
    return <File className="w-4 h-4 text-sky-400 shrink-0" />;

  return special[ext] ?? <FileText className="w-4 h-4 text-muted-foreground shrink-0" />;
}

/* ── Status dot ── */
function StatusDot({ status }: { status: 'added' | 'modified' | 'deleted' }) {
  const colorClass =
    status === 'added' ? 'bg-primary' :
    status === 'modified' ? 'bg-amber-400' :
    'bg-red-400';

  return <span className={`w-1.5 h-1.5 rounded-full shrink-0 ml-auto ${colorClass}`} />;
}

/* ── Tree node ── */
function FileTreeNode({
  file,
  onFileSelect,
  changedFilesMap,
  expandedFolders,
  toggleFolder,
  depth,
  selectedFilePath,
}: {
  file: WorkspaceFile;
  onFileSelect: (path: string) => void;
  changedFilesMap: Map<string, 'added' | 'modified' | 'deleted'>;
  expandedFolders: Set<string>;
  toggleFolder: (path: string) => void;
  depth: number;
  selectedFilePath?: string;
}) {
  const isFolder = file.type === 'folder';
  const isExpanded = expandedFolders.has(file.path);
  const changeStatus = changedFilesMap.get(file.path) || null;
  const isSelected = !isFolder && file.path === selectedFilePath;

  const handleDragStart = (e: React.DragEvent) => {
    if (isFolder) return;
    e.dataTransfer.setData('agora/file-path', file.path);
    e.dataTransfer.effectAllowed = 'copy';
  };

  return (
    <div>
      <button
        draggable={!isFolder}
        onDragStart={handleDragStart}
        className={`
          w-full flex items-center gap-1 py-[3px] pr-2 transition-colors text-[13px]
          ${isSelected
            ? 'bg-accent/60 text-foreground'
            : 'text-foreground/80 hover:bg-accent/30 hover:text-foreground'
          }
        `}
        style={{ paddingLeft: `${depth * 12 + 8}px` }}
        onClick={() => {
          if (isFolder) {
            toggleFolder(file.path);
          } else {
            onFileSelect(file.path);
          }
        }}
      >
        {isFolder ? (
          <>
            {isExpanded ? (
              <ChevronDown className="w-3.5 h-3.5 text-muted-foreground/60 shrink-0 -ml-0.5" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-muted-foreground/60 shrink-0 -ml-0.5" />
            )}
            {isExpanded ? (
              <FolderOpen className="w-4 h-4 text-amber-400 shrink-0" />
            ) : (
              <Folder className="w-4 h-4 text-amber-400 shrink-0" />
            )}
          </>
        ) : (
          <>
            <span className="w-3 shrink-0" />
            {getFileIcon(file.name)}
          </>
        )}
        <span className={`truncate ${isFolder ? 'font-medium' : ''} leading-tight`}>
          {file.name}
        </span>
        {changeStatus && !isFolder && (
          <StatusDot status={changeStatus} />
        )}
      </button>
      {isFolder && isExpanded && file.children && (
        <div>
          {file.children.map((child) => (
            <FileTreeNode
              key={child.id}
              file={child}
              onFileSelect={onFileSelect}
              changedFilesMap={changedFilesMap}
              expandedFolders={expandedFolders}
              toggleFolder={toggleFolder}
              depth={depth + 1}
              selectedFilePath={selectedFilePath}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/* ── Helpers to collect all folder paths from a file tree ── */
function collectAllFolderPaths(list: WorkspaceFile[]): Set<string> {
  const paths = new Set<string>();
  function walk(items: WorkspaceFile[]) {
    for (const f of items) {
      if (f.type === 'folder') {
        paths.add(f.path);
        if (f.children) walk(f.children);
      }
    }
  }
  walk(list);
  return paths;
}

/* ── Main component ── */
export function FileExplorer({
  files,
  onFileSelect,
  changedFiles = [],
  selectedFilePath,
  projectName = 'project',
}: FileExplorerProps) {
  const [search, setSearch] = useState('');
  const [manualExpanded, setManualExpanded] = useState<Set<string>>(() => {
    // Start with top-level folders expanded
    const initial = new Set<string>();
    files.forEach((f) => {
      if (f.type === 'folder') initial.add(f.path);
    });
    return initial;
  });

  const changedFilesMap = useMemo(() => {
    const map = new Map<string, 'added' | 'modified' | 'deleted'>();
    changedFiles.forEach((cf) => map.set(cf.path, cf.status));
    return map;
  }, [changedFiles]);

  const toggleFolder = useCallback((path: string) => {
    setManualExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }, []);

  // Filter files by search term
  const filteredFiles = useMemo(() => {
    if (!search.trim()) return files;

    const searchLower = search.toLowerCase();

    function matchesSearch(file: WorkspaceFile): boolean {
      if (file.name.toLowerCase().includes(searchLower)) return true;
      if (file.path.toLowerCase().includes(searchLower)) return true;
      if (file.children) return file.children.some(matchesSearch);
      return false;
    }

    function filterFiles(fileList: WorkspaceFile[]): WorkspaceFile[] {
      return fileList
        .filter(matchesSearch)
        .map((f) => {
          if (f.children) {
            return { ...f, children: filterFiles(f.children) };
          }
          return f;
        });
    }

    return filterFiles(files);
  }, [files, search]);

  // When searching, auto-expand all matching folders; otherwise use manual state
  const expandedFolders = useMemo(() => {
    if (search.trim()) {
      return collectAllFolderPaths(filteredFiles);
    }
    return manualExpanded;
  }, [search, filteredFiles, manualExpanded]);

  // Count total visible files
  const fileCount = useMemo(() => {
    function count(list: WorkspaceFile[]): number {
      let n = 0;
      for (const f of list) {
        if (f.type === 'file') n++;
        if (f.children) n += count(f.children);
      }
      return n;
    }
    return count(files);
  }, [files]);

  return (
    <div className="flex flex-col h-full select-none">
      {/* Project Root Header */}
      <div className="px-3 py-2 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <Folder className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span className="text-[11px] font-semibold tracking-wider uppercase text-foreground/70">
            {projectName}
          </span>
        </div>
        <span className="text-[10px] text-muted-foreground/50 font-mono">
          {fileCount}
        </span>
      </div>

      {/* Search / Filter bar */}
      <div className="px-2 pb-1.5 shrink-0">
        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground/50" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search files..."
            className="h-7 text-xs pl-7 pr-7 bg-muted/30 border-border/50 rounded focus:bg-muted/50 placeholder:text-muted-foreground/40"
          />
          {search && (
            <button
              className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 rounded hover:bg-accent/50 text-muted-foreground/50 hover:text-muted-foreground transition-colors"
              onClick={() => setSearch('')}
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* File tree */}
      <ScrollArea className="flex-1 agora-scroll">
        <div className="pb-2">
          {filteredFiles.map((file) => (
            <FileTreeNode
              key={file.id}
              file={file}
              onFileSelect={onFileSelect}
              changedFilesMap={changedFilesMap}
              expandedFolders={expandedFolders}
              toggleFolder={toggleFolder}
              depth={0}
              selectedFilePath={selectedFilePath}
            />
          ))}
          {filteredFiles.length === 0 && (
            <div className="text-center py-8 px-4">
              <Search className="w-6 h-6 text-muted-foreground/20 mx-auto mb-2" />
              <p className="text-xs text-muted-foreground/50">
                {search ? `No files match "${search}"` : 'No files in workspace'}
              </p>
            </div>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
