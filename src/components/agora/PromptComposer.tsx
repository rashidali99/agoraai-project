'use client';

import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Send, CornerDownLeft, Hash, AtSign, File, Folder,
  Sparkles, Paperclip, ChevronDown, Brain, MessageCircle,
  Check, ImagePlus, X, ImageOff, Code2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuTrigger, DropdownMenuSeparator, DropdownMenuLabel,
} from '@/components/ui/dropdown-menu';
import {
  Mode, CommandItem, WorkspaceFile, ClarificationQuestion, ClarificationAnswer,
  ThinkingLevel, ContextBreakdown, AttachedImage, AttachedSnippet,
} from '@/lib/types';
import { ContextBreakdownPopover } from './ContextBreakdownPopover';

// ── Context Ring ──
function ContextRing({ used, limit }: { used: number; limit: number }) {
  const pct = limit > 0 ? Math.min((used / limit) * 100, 100) : 0;
  const radius = 7;
  const circumference = 2 * Math.PI * radius;
  const strokeDash = (pct / 100) * circumference;
  const color = pct > 80 ? '#ef4444' : pct > 50 ? '#f59e0b' : '#10b981';

  return (
    <div className="relative w-5 h-5 flex items-center justify-center shrink-0">
      <svg className="w-5 h-5 -rotate-90" viewBox="0 0 20 20">
        <circle cx="10" cy="10" r={radius} fill="none" stroke="currentColor" strokeWidth="2" className="text-muted/40" />
        <circle
          cx="10" cy="10" r={radius} fill="none"
          stroke={color} strokeWidth="2"
          strokeDasharray={`${strokeDash} ${circumference}`}
          strokeLinecap="round"
          className="transition-all duration-500"
        />
      </svg>
    </div>
  );
}

// ── Command Menu ──
function CommandMenu({ commands, onSelect, selectedIndex, onSetSelectedIndex }: {
  commands: CommandItem[];
  onSelect: (cmd: CommandItem) => void;
  selectedIndex: number;
  onSetSelectedIndex: (i: number) => void;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }}
      transition={{ duration: 0.12 }}
      className="absolute bottom-full left-0 right-0 mb-2 bg-popover border border-border rounded-xl shadow-2xl overflow-hidden z-50"
    >
      <div className="px-3 py-2 border-b border-border flex items-center gap-2">
        <Hash className="w-3 h-3 text-muted-foreground" />
        <span className="text-xs text-muted-foreground">Commands</span>
      </div>
      <div className="max-h-56 overflow-y-auto agora-scroll py-1">
        {commands.map((cmd, i) => (
          <button
            key={cmd.id}
            className={`w-full flex items-center gap-3 px-3 py-2 text-sm transition-colors ${
              i === selectedIndex ? 'bg-accent text-foreground' : 'hover:bg-accent/40 text-muted-foreground'
            }`}
            onClick={() => onSelect(cmd)}
            onMouseEnter={() => onSetSelectedIndex(i)}
          >
            <Hash className="w-3.5 h-3.5 text-primary shrink-0" />
            <span className="font-mono text-xs font-medium">{cmd.name}</span>
            <span className="text-sm text-muted-foreground/70 flex-1 text-left">{cmd.description}</span>
            <kbd className="text-xs text-muted-foreground/60 bg-muted/60 px-1.5 py-0.5 rounded font-mono">{cmd.shortcut}</kbd>
          </button>
        ))}
      </div>
    </motion.div>
  );
}

// ── File Picker (@ mention) ──
function FilePicker({ files, onSelect, selectedIndex, onSetSelectedIndex, query }: {
  files: WorkspaceFile[];
  onSelect: (file: WorkspaceFile) => void;
  selectedIndex: number;
  onSetSelectedIndex: (i: number) => void;
  query: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }}
      transition={{ duration: 0.12 }}
      className="absolute bottom-full left-0 right-0 mb-2 bg-popover border border-border rounded-xl shadow-2xl overflow-hidden z-50"
    >
      <div className="px-3 py-2 border-b border-border flex items-center gap-2">
        <AtSign className="w-3 h-3 text-muted-foreground" />
        <span className="text-xs text-muted-foreground">
          Files {query ? <>matching <span className="font-mono text-foreground/80">{query}</span></> : 'in workspace'}
        </span>
      </div>
      <div className="max-h-64 overflow-y-auto agora-scroll py-1">
        {files.length === 0 ? (
          <div className="px-3 py-4 text-xs text-muted-foreground text-center">No files match</div>
        ) : (
          files.map((file, i) => (
            <button
              key={file.id}
              className={`w-full flex items-center gap-3 px-3 py-1.5 text-sm transition-colors ${
                i === selectedIndex ? 'bg-accent text-foreground' : 'hover:bg-accent/40 text-muted-foreground'
              }`}
              onClick={() => onSelect(file)}
              onMouseEnter={() => onSetSelectedIndex(i)}
            >
              {file.type === 'folder' ? (
                <Folder className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              ) : (
                <File className="w-3.5 h-3.5 text-blue-400 shrink-0" />
              )}
              <span className="font-mono text-sm truncate flex-1 text-left">{file.path}</span>
            </button>
          ))
        )}
      </div>
    </motion.div>
  );
}

// ── Flatten workspace files ──
function flattenFiles(files: WorkspaceFile[]): WorkspaceFile[] {
  const result: WorkspaceFile[] = [];
  function walk(items: WorkspaceFile[]) {
    for (const item of items) {
      if (item.type === 'file') result.push(item);
      if (item.children) walk(item.children);
    }
  }
  walk(files);
  return result;
}

// ── Pending Clarification Strip (Cursor-style in-composer questions) ──
function ClarificationStrip({
  messageId, questions, onSubmit, onDismiss,
}: {
  messageId: string;
  questions: ClarificationQuestion[];
  onSubmit: (messageId: string, answers: ClarificationAnswer[]) => void;
  onDismiss: () => void;
}) {
  const [answers, setAnswers] = useState<Record<string, Set<string>>>({});
  const [otherTexts, setOtherTexts] = useState<Record<string, string>>({});
  const [activeIdx, setActiveIdx] = useState(0);
  const [nextPulse, setNextPulse] = useState(false);
  const advanceTimer = useRef<number | null>(null);
  const submitBtnRef = useRef<HTMLButtonElement>(null);

  const currentQ = questions[activeIdx];
  const totalAnswered = questions.filter((q) => {
    const set = answers[q.id];
    const other = otherTexts[q.id];
    return (set && set.size > 0) || (other && other.trim().length > 0);
  }).length;

  const cancelAdvance = () => {
    if (advanceTimer.current !== null) {
      window.clearTimeout(advanceTimer.current);
      advanceTimer.current = null;
    }
  };

  useEffect(() => () => cancelAdvance(), []);

  const toggle = (qId: string, option: string, multi: boolean) => {
    cancelAdvance();
    setAnswers((prev) => {
      const next = { ...prev };
      const current = new Set(next[qId] || []);
      if (multi) {
        if (current.has(option)) current.delete(option);
        else current.add(option);
      } else {
        current.clear();
        current.add(option);
      }
      next[qId] = current;
      return next;
    });

    if (!multi) {
      const isLast = activeIdx === questions.length - 1;
      if (!isLast) {
        advanceTimer.current = window.setTimeout(() => {
          setActiveIdx((i) => Math.min(questions.length - 1, i + 1));
          advanceTimer.current = null;
        }, 180);
      } else {
        window.setTimeout(() => submitBtnRef.current?.focus(), 120);
      }
    } else {
      setNextPulse(true);
      window.setTimeout(() => setNextPulse(false), 1200);
    }
  };

  const canSubmit = totalAnswered === questions.length;

  const submit = () => {
    if (!canSubmit) return;
    const out: ClarificationAnswer[] = questions.map((q) => ({
      questionId: q.id,
      answers: Array.from(answers[q.id] || []),
      otherText: otherTexts[q.id]?.trim() || undefined,
    }));
    onSubmit(messageId, out);
  };

  const onStripKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && canSubmit) {
      e.preventDefault();
      submit();
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 6 }}
      onKeyDown={onStripKeyDown}
      className="mb-2 bg-gradient-to-br from-amber-500/5 to-amber-500/[0.02] border border-amber-500/20 rounded-2xl overflow-hidden"
    >
      <div className="px-4 py-2.5 border-b border-amber-500/15 flex items-center gap-2">
        <Sparkles className="w-3.5 h-3.5 text-amber-400" />
        <span className="text-xs font-medium text-foreground">Before I start, a few quick questions</span>
        <span className="text-xs text-muted-foreground ml-auto font-mono">
          {totalAnswered}/{questions.length}
        </span>
        <button
          onClick={onDismiss}
          className="text-xs text-muted-foreground hover:text-foreground px-1.5 py-0.5 rounded transition-colors"
        >
          Skip
        </button>
      </div>

      <div className="flex items-center gap-1 px-3 pt-2.5 overflow-x-auto agora-scroll">
        {questions.map((q, i) => {
          const done = (answers[q.id]?.size || 0) > 0 || (otherTexts[q.id]?.trim().length || 0) > 0;
          return (
            <button
              key={q.id}
              className={`shrink-0 text-xs px-2.5 py-1 rounded-full border transition-colors font-medium ${
                i === activeIdx
                  ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                  : done
                  ? 'bg-primary/10 text-primary border-primary/20'
                  : 'bg-background/50 text-muted-foreground border-border hover:border-amber-500/20'
              }`}
              onClick={() => { cancelAdvance(); setActiveIdx(i); }}
            >
              <span className="mr-1 opacity-70">{i + 1}.</span>
              {done ? '✓' : '○'}
            </button>
          );
        })}
      </div>

      {currentQ && (
        <div className="px-4 pt-2.5 pb-3">
          <p className="text-sm text-foreground mb-2.5">{currentQ.question}</p>
          <div className="flex flex-wrap gap-1.5">
            {currentQ.options?.map((opt) => {
              const selected = answers[currentQ.id]?.has(opt);
              return (
                <button
                  key={opt}
                  className={`px-3 py-1.5 rounded-lg text-xs transition-all border font-medium ${
                    selected
                      ? 'bg-primary/15 text-primary border-primary/40'
                      : 'bg-background/50 text-foreground/80 border-border hover:border-primary/20 hover:bg-accent/40'
                  }`}
                  onClick={() => toggle(currentQ.id, opt, currentQ.multiSelect || false)}
                >
                  {currentQ.multiSelect && (
                    <span className="mr-1.5 opacity-70">{selected ? '☑' : '☐'}</span>
                  )}
                  {opt}
                </button>
              );
            })}
          </div>
          {currentQ.allowOther && (
            <input
              type="text"
              placeholder="Or type your own answer..."
              value={otherTexts[currentQ.id] || ''}
              onChange={(e) => {
                cancelAdvance();
                setOtherTexts((prev) => ({ ...prev, [currentQ.id]: e.target.value }));
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && canSubmit) {
                  e.preventDefault();
                  submit();
                }
              }}
              className="mt-2 w-full h-7 px-3 rounded-lg text-xs bg-background/50 border border-border focus:outline-none focus:ring-1 focus:ring-ring/30 focus:border-ring/30"
            />
          )}

          <div className="flex items-center gap-2 mt-3">
            <Button size="sm" variant="ghost" className="h-6 text-xs rounded-md text-muted-foreground hover:text-foreground" disabled={activeIdx === 0} onClick={() => { cancelAdvance(); setActiveIdx((i) => Math.max(0, i - 1)); }}>← Prev</Button>
            <Button
              size="sm"
              variant="ghost"
              className={`h-6 text-xs rounded-md text-muted-foreground hover:text-foreground transition-transform ${
                nextPulse && currentQ.multiSelect ? 'ring-1 ring-amber-500/40 text-amber-300 animate-pulse' : ''
              }`}
              disabled={activeIdx === questions.length - 1}
              onClick={() => { cancelAdvance(); setActiveIdx((i) => Math.min(questions.length - 1, i + 1)); }}
            >
              Next →
            </Button>
            <div className="flex-1" />
            <Button
              ref={submitBtnRef}
              size="sm"
              className="h-6 text-xs rounded-md gap-1 bg-primary hover:bg-primary/90 text-primary-foreground disabled:opacity-40 disabled:cursor-not-allowed"
              onClick={submit}
              disabled={!canSubmit}
            >
              Submit answers <CornerDownLeft className="w-2.5 h-2.5" />
            </Button>
          </div>
        </div>
      )}
    </motion.div>
  );
}

const THINKING_LABELS: Record<ThinkingLevel, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
};

// ── Main Prompt Composer ──
interface PromptComposerProps {
  mode: Mode;
  onSend: (message: string, attachedFiles?: WorkspaceFile[], attachedImages?: AttachedImage[], attachedSnippets?: AttachedSnippet[]) => void;
  onCommand: (command: string) => void;
  commands: CommandItem[];
  workspaceFiles: WorkspaceFile[];
  contextUsed: number;
  contextLimit: number;
  onCompact: () => void;
  activeModel: string;
  availableModels?: string[];
  onChangeModel?: (model: string) => void;
  thinkingLevel?: ThinkingLevel;
  onChangeThinking?: (level: ThinkingLevel) => void;
  onChangeMode?: (m: Mode) => void;
  contextBreakdown?: ContextBreakdown;
  pendingClarification?: { messageId: string; questions: ClarificationQuestion[] };
  onSubmitClarification?: (messageId: string, answers: ClarificationAnswer[]) => void;
  onDismissClarification?: () => void;
  isStreaming?: boolean;
  onStop?: () => void;
  /** Does the active model accept image inputs? When false the image UI is
   * disabled and pasting/selecting images will show a warning toast. */
  supportsImages?: boolean;
  onUnsupportedImage?: () => void;
  /** Code snippets attached from editor selections — managed externally. */
  attachedSnippets?: AttachedSnippet[];
  onRemoveSnippet?: (id: string) => void;
  /** Called when the user drops a file (by path) from the FileExplorer. */
  onFileDrop?: (path: string) => void;
  /** Open a file in the editor, optionally jumping to a line. */
  onOpenFile?: (path: string, line?: number) => void;
}

const MAX_IMAGES = 6;
const MAX_IMAGE_MB = 8;

function readFileAsAttachedImage(file: File): Promise<AttachedImage> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => {
      const dataUrl = reader.result as string;
      resolve({
        id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        name: file.name || 'pasted-image.png',
        mimeType: file.type || 'image/png',
        sizeBytes: file.size,
        dataUrl,
      });
    };
    reader.readAsDataURL(file);
  });
}

export function PromptComposer({
  mode, onSend, onCommand, commands, workspaceFiles,
  contextUsed, contextLimit, onCompact, activeModel,
  availableModels = [],
  onChangeModel,
  thinkingLevel = 'medium', onChangeThinking,
  onChangeMode,
  contextBreakdown,
  pendingClarification, onSubmitClarification, onDismissClarification,
  isStreaming, onStop,
  supportsImages = true, onUnsupportedImage,
  attachedSnippets = [], onRemoveSnippet, onFileDrop, onOpenFile,
}: PromptComposerProps) {
  const [value, setValue] = useState('');
  const [selectedCmdIndex, setSelectedCmdIndex] = useState(0);
  const [selectedFileIndex, setSelectedFileIndex] = useState(0);
  const [attachedFiles, setAttachedFiles] = useState<WorkspaceFile[]>([]);
  const [attachedImages, setAttachedImages] = useState<AttachedImage[]>([]);
  const [isFocused, setIsFocused] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // If model capability flips off, clear any images that were already staged —
  // they won't be sent and the UX should not imply otherwise.
  useEffect(() => {
    if (!supportsImages && attachedImages.length > 0) {
      setAttachedImages([]);
    }
  }, [supportsImages, attachedImages.length]);

  const addImageFiles = async (files: File[]) => {
    if (!supportsImages) {
      onUnsupportedImage?.();
      return;
    }
    const valid = files.filter((f) => f.type.startsWith('image/'));
    if (valid.length === 0) return;

    const room = Math.max(0, MAX_IMAGES - attachedImages.length);
    const slice = valid.slice(0, room);
    const oversized = slice.filter((f) => f.size > MAX_IMAGE_MB * 1024 * 1024);
    const allowed = slice.filter((f) => f.size <= MAX_IMAGE_MB * 1024 * 1024);

    const loaded = await Promise.all(allowed.map(readFileAsAttachedImage));
    if (loaded.length > 0) {
      setAttachedImages((prev) => [...prev, ...loaded]);
    }
    if (oversized.length > 0) {
      onUnsupportedImage?.();
    }
  };

  const handlePaste = async (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = Array.from(e.clipboardData?.items || []);
    const imageFiles: File[] = [];
    for (const it of items) {
      if (it.kind === 'file' && it.type.startsWith('image/')) {
        const f = it.getAsFile();
        if (f) imageFiles.push(f);
      }
    }
    if (imageFiles.length > 0) {
      e.preventDefault();
      await addImageFiles(imageFiles);
    }
  };

  const flatFiles = flattenFiles(workspaceFiles);

  const commandQuery = value.startsWith('/') && !value.includes(' ') ? value.slice(1).toLowerCase() : null;
  const showCommands = commandQuery !== null;

  const atMatch = value.match(/@([\w./\-_]*)$/);
  const showFilePicker = !!atMatch;
  const fileQuery = atMatch?.[1] || '';

  const filteredCommands = showCommands
    ? commands.filter((c) => c.name.slice(1).toLowerCase().includes(commandQuery!))
    : commands;

  const filteredFiles = showFilePicker
    ? flatFiles.filter((f) => f.path.toLowerCase().includes(fileQuery.toLowerCase()))
    : flatFiles;

  useEffect(() => { setSelectedCmdIndex(0); }, [commandQuery]);
  useEffect(() => { setSelectedFileIndex(0); }, [fileQuery]);

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = Math.min(textareaRef.current.scrollHeight, 180) + 'px';
    }
  }, [value]);

  const [isDragOver, setIsDragOver] = useState(false);

  const handleDragOver = (e: React.DragEvent) => {
    if (e.dataTransfer.types.includes('agora/file-path')) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      setIsDragOver(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
      setIsDragOver(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const filePath = e.dataTransfer.getData('agora/file-path');
    if (!filePath) return;
    // Try to find the file in workspace files and attach it
    const flat = flattenFiles(workspaceFiles);
    const file = flat.find((f) => f.path === filePath);
    if (file) {
      setAttachedFiles((prev) => (prev.some((af) => af.id === file.id) ? prev : [...prev, file]));
    } else {
      onFileDrop?.(filePath);
    }
  };

  const handleSubmit = () => {
    if (!value.trim() && attachedImages.length === 0 && attachedSnippets.length === 0) return;
    onSend(value.trim(), attachedFiles, attachedImages, attachedSnippets);
    setValue('');
    setAttachedFiles([]);
    setAttachedImages([]);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (showCommands) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedCmdIndex((i) => Math.min(i + 1, filteredCommands.length - 1));
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedCmdIndex((i) => Math.max(i - 1, 0));
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        const cmd = filteredCommands[selectedCmdIndex];
        if (cmd) {
          onCommand(cmd.name);
          setValue('');
        }
        return;
      }
      if (e.key === 'Escape') { setValue(''); return; }
    }
    if (showFilePicker) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedFileIndex((i) => Math.min(i + 1, filteredFiles.length - 1));
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedFileIndex((i) => Math.max(i - 1, 0));
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        const file = filteredFiles[selectedFileIndex];
        if (file) {
          setAttachedFiles((prev) => (prev.some((f) => f.id === file.id) ? prev : [...prev, file]));
          const idx = value.lastIndexOf('@');
          setValue(value.slice(0, idx));
        }
        return;
      }
      if (e.key === 'Escape') {
        const idx = value.lastIndexOf('@');
        setValue(value.slice(0, idx));
        return;
      }
    }
    if (e.key === 'Tab' && !showCommands && !showFilePicker && !e.shiftKey && !value.trim()) {
      e.preventDefault();
      onChangeMode?.(mode === 'plan' ? 'build' : 'plan');
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const pct = contextLimit > 0 ? Math.round((contextUsed / contextLimit) * 100) : 0;

  return (
    <div className="relative px-4 pb-3 pt-2 bg-background">
      <div className="max-w-3xl mx-auto">
        {/* Clarification Strip */}
        <AnimatePresence>
          {pendingClarification && onSubmitClarification && (
            <ClarificationStrip
              messageId={pendingClarification.messageId}
              questions={pendingClarification.questions}
              onSubmit={onSubmitClarification}
              onDismiss={onDismissClarification || (() => {})}
            />
          )}
        </AnimatePresence>

        <div className="relative">
          {/* Command Menu */}
          <AnimatePresence>
            {showCommands && filteredCommands.length > 0 && (
              <CommandMenu
                commands={filteredCommands}
                onSelect={(cmd) => { onCommand(cmd.name); setValue(''); }}
                selectedIndex={selectedCmdIndex}
                onSetSelectedIndex={setSelectedCmdIndex}
              />
            )}
          </AnimatePresence>

          {/* File Picker */}
          <AnimatePresence>
            {showFilePicker && (
              <FilePicker
                files={filteredFiles}
                onSelect={(file) => {
                  setAttachedFiles((prev) => (prev.some((f) => f.id === file.id) ? prev : [...prev, file]));
                  const idx = value.lastIndexOf('@');
                  setValue(value.slice(0, idx));
                }}
                selectedIndex={selectedFileIndex}
                onSetSelectedIndex={setSelectedFileIndex}
                query={fileQuery}
              />
            )}
          </AnimatePresence>

          {/* Composer Pill */}
          <div
            className={`relative rounded-3xl border bg-muted/25 backdrop-blur-sm transition-all ${
              isDragOver
                ? 'border-primary/60 ring-2 ring-primary/20'
                : isFocused
                ? 'border-primary/40 ring-2 ring-primary/10'
                : 'border-border/80'
            }`}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
          >
            {/* Drop overlay — scoped to pill only */}
            <AnimatePresence>
              {isDragOver && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.1 }}
                  className="absolute inset-0 z-20 rounded-3xl border-2 border-dashed border-primary/50 bg-primary/5 flex items-center justify-center pointer-events-none"
                >
                  <div className="flex items-center gap-2 text-primary text-sm font-medium">
                    <Paperclip className="w-4 h-4" />
                    Drop to attach file
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
            {/* Attached files */}
            {(attachedFiles.length > 0 || attachedSnippets.length > 0) && (
              <div className="flex flex-wrap gap-1 px-4 pt-3">
                {attachedFiles.map((f) => (
                  <Badge
                    key={f.id}
                    variant="secondary"
                    className="text-xs h-5 px-1.5 gap-1 font-mono bg-primary/10 text-primary border border-primary/20 cursor-pointer hover:bg-primary/20 transition-colors"
                    onClick={() => onOpenFile?.(f.path)}
                    title={`Open ${f.path}`}
                  >
                    <Paperclip className="w-2.5 h-2.5" />
                    {f.name}
                    <button
                      className="ml-0.5 hover:text-destructive"
                      onClick={(e) => { e.stopPropagation(); setAttachedFiles((prev) => prev.filter((af) => af.id !== f.id)); }}
                    >
                      ×
                    </button>
                  </Badge>
                ))}
                {attachedSnippets.map((s) => {
                  const label = `${s.filePath.split('/').pop()}:${s.startLine}-${s.endLine}`;
                  return (
                    <div key={s.id} className="relative group">
                      <Badge
                        variant="secondary"
                        className="text-xs h-5 px-1.5 gap-1 font-mono bg-primary/10 text-primary border border-primary/20 cursor-pointer hover:bg-primary/20 transition-colors"
                        onClick={() => onOpenFile?.(s.filePath, s.startLine)}
                        title={s.content}
                      >
                        <Code2 className="w-2.5 h-2.5" />
                        {label}
                        <button
                          className="ml-0.5 hover:text-destructive"
                          onClick={(e) => { e.stopPropagation(); onRemoveSnippet?.(s.id); }}
                          aria-label={`Remove snippet ${label}`}
                        >
                          ×
                        </button>
                      </Badge>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Attached images */}
            {attachedImages.length > 0 && (
              <div className="flex flex-wrap gap-1.5 px-4 pt-3">
                {attachedImages.map((img) => (
                  <div
                    key={img.id}
                    className="relative group h-12 w-12 rounded-lg overflow-hidden border border-border bg-background/50 shrink-0"
                    title={`${img.name} · ${(img.sizeBytes / 1024).toFixed(0)} KB`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={img.dataUrl}
                      alt={img.name}
                      className="w-full h-full object-cover"
                    />
                    <button
                      className="absolute top-0 right-0 w-4 h-4 rounded-bl-md bg-background/80 text-foreground/80 hover:bg-destructive hover:text-white flex items-center justify-center transition-colors"
                      onClick={() => setAttachedImages((prev) => prev.filter((i) => i.id !== img.id))}
                      aria-label="Remove image"
                    >
                      <X className="w-2.5 h-2.5" />
                    </button>
                  </div>
                ))}
                {!supportsImages && (
                  <span className="self-center text-xs text-rose-300/80 inline-flex items-center gap-1">
                    <ImageOff className="w-3 h-3" />
                    Active model doesn&apos;t support images
                  </span>
                )}
              </div>
            )}

            {/* Hidden file input for image picker */}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={(e) => {
                const files = Array.from(e.target.files || []);
                if (files.length > 0) void addImageFiles(files);
                if (fileInputRef.current) fileInputRef.current.value = '';
              }}
            />

            {/* Textarea */}
            <textarea
              ref={textareaRef}
              data-composer-textarea
              value={value}
              onChange={(e) => setValue(e.target.value)}
              onKeyDown={handleKeyDown}
              onPaste={handlePaste}
              onFocus={() => setIsFocused(true)}
              onBlur={() => setIsFocused(false)}
              placeholder={supportsImages
                ? 'Ask anything… use @ for files, / for commands'
                : 'Ask anything… use @ for files, / for commands'}
              className="w-full resize-none bg-transparent border-0 px-5 pt-4 pb-1 text-base leading-relaxed
                         placeholder:text-muted-foreground/50 focus:outline-none"
              rows={1}
              style={{ minHeight: '48px' }}
            />

            {/* Bottom controls row — Mode first, then Model, Thinking, Access */}
            <div className="flex items-center gap-1 px-2.5 pb-2 pt-0.5">
              {/* Mode */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    className={`flex items-center gap-1 px-2.5 h-7 rounded-full text-xs transition-colors shrink-0 ${
                      mode === 'plan' ? 'text-amber-400 hover:bg-amber-500/10'
                      : mode === 'explain' ? 'text-sky-400 hover:bg-sky-500/10'
                      : mode === 'review' ? 'text-purple-400 hover:bg-purple-500/10'
                      : mode === 'debug' ? 'text-red-400 hover:bg-red-500/10'
                      : 'text-primary hover:bg-primary/10'
                    }`}
                  >
                    <MessageCircle className="w-3 h-3" />
                    <span className="font-medium capitalize">{mode}</span>
                    <ChevronDown className="w-3 h-3 opacity-70" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-60">
                  <DropdownMenuLabel className="text-xs uppercase tracking-wider text-muted-foreground">Mode</DropdownMenuLabel>
                  {([
                    { id: 'build', color: 'bg-primary', label: 'Build', desc: 'Write code directly' },
                    { id: 'plan', color: 'bg-amber-400', label: 'Plan', desc: 'Plan before coding' },
                    { id: 'explain', color: 'bg-sky-400', label: 'Explain', desc: 'Narrate what code does' },
                    { id: 'review', color: 'bg-purple-400', label: 'Review', desc: 'Code review & suggestions' },
                    { id: 'debug', color: 'bg-red-400', label: 'Debug', desc: 'Trace errors & run tests' },
                  ] as const).map((m) => (
                    <DropdownMenuItem
                      key={m.id}
                      onClick={() => onChangeMode?.(m.id)}
                      className="text-xs flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2 flex-1 min-w-0">
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${m.color}`} />
                        <span className="font-medium">{m.label}</span>
                        <span className="text-muted-foreground truncate">{m.desc}</span>
                      </div>
                      {mode === m.id && <Check className="w-3 h-3 text-primary shrink-0" />}
                    </DropdownMenuItem>
                  ))}
                  <DropdownMenuSeparator />
                  <div className="px-2 py-1.5 text-xs text-muted-foreground flex items-center gap-1.5">
                    <kbd className="bg-muted/80 border border-border rounded px-1 py-0.5 font-mono text-[9px]">Tab</kbd>
                    toggle Plan ↔ Build when empty
                  </div>
                </DropdownMenuContent>
              </DropdownMenu>

              <span className="text-border/80 mx-0.5">|</span>

              {/* Model */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button className="flex items-center gap-1.5 px-2.5 h-7 rounded-full text-xs text-foreground/90 hover:bg-accent/40 transition-colors shrink-0">
                    <span className="w-3.5 h-3.5 rounded-full bg-primary flex items-center justify-center text-[8px] font-bold text-primary-foreground shrink-0">
                      ⬢
                    </span>
                    <span className="font-medium font-mono">{activeModel}</span>
                    <ChevronDown className="w-3 h-3 text-muted-foreground" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-56">
                  <DropdownMenuLabel className="text-xs uppercase tracking-wider text-muted-foreground">Model</DropdownMenuLabel>
                  {availableModels.length === 0 ? (
                    <DropdownMenuItem disabled className="text-xs">
                      <span className="font-mono">{activeModel}</span>
                    </DropdownMenuItem>
                  ) : (
                    availableModels.map((m) => (
                      <DropdownMenuItem
                        key={m}
                        onClick={() => onChangeModel?.(m)}
                        className="text-xs flex items-center justify-between"
                      >
                        <span className="font-mono">{m}</span>
                        {m === activeModel && <Check className="w-3 h-3 text-primary" />}
                      </DropdownMenuItem>
                    ))
                  )}
                </DropdownMenuContent>
              </DropdownMenu>

              <span className="text-border/80 mx-0.5">|</span>

              {/* Thinking Level */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button className="flex items-center gap-1 px-2.5 h-7 rounded-full text-xs text-foreground/90 hover:bg-accent/40 transition-colors shrink-0">
                    <Brain className="w-3 h-3 text-muted-foreground" />
                    <span>{THINKING_LABELS[thinkingLevel]}</span>
                    <ChevronDown className="w-3 h-3 text-muted-foreground" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-44">
                  <DropdownMenuLabel className="text-xs uppercase tracking-wider text-muted-foreground">Thinking effort</DropdownMenuLabel>
                  {(['low', 'medium', 'high'] as ThinkingLevel[]).map((l) => (
                    <DropdownMenuItem
                      key={l}
                      onClick={() => onChangeThinking?.(l)}
                      className="text-xs flex items-center justify-between"
                    >
                      <span>{THINKING_LABELS[l]}</span>
                      {l === thinkingLevel && <Check className="w-3 h-3 text-primary" />}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>

              <span className="text-border/80 mx-0.5">|</span>

              {/* Image upload */}
              <button
                onClick={() => {
                  if (!supportsImages) { onUnsupportedImage?.(); return; }
                  fileInputRef.current?.click();
                }}
                disabled={supportsImages && attachedImages.length >= MAX_IMAGES}
                className={`flex items-center gap-1 px-2 h-7 rounded-full text-xs transition-colors shrink-0 ${
                  supportsImages
                    ? 'text-foreground/90 hover:bg-accent/40 disabled:opacity-40 disabled:cursor-not-allowed'
                    : 'text-muted-foreground/60 hover:bg-destructive/10 hover:text-rose-300'
                }`}
                title={
                  supportsImages
                    ? `Attach image (max ${MAX_IMAGES}, ${MAX_IMAGE_MB}MB each)`
                    : 'Active model does not support images'
                }
                aria-label="Attach image"
              >
                {supportsImages ? (
                  <ImagePlus className="w-3.5 h-3.5" />
                ) : (
                  <ImageOff className="w-3.5 h-3.5" />
                )}
                {attachedImages.length > 0 && supportsImages && (
                  <span className="tabular-nums">{attachedImages.length}</span>
                )}
              </button>

              <div className="flex-1" />

              {/* Context ring / breakdown */}
              {contextBreakdown ? (
                <ContextBreakdownPopover
                  breakdown={contextBreakdown}
                  model={activeModel}
                  onCompact={onCompact}
                >
                  <button className="flex items-center gap-1.5 px-2 h-7 rounded-full hover:bg-accent/40 transition-colors shrink-0">
                    <ContextRing used={contextUsed} limit={contextLimit} />
                    <span className="text-xs tabular-nums text-muted-foreground">{pct}%</span>
                  </button>
                </ContextBreakdownPopover>
              ) : (
                <button
                  onClick={onCompact}
                  className="flex items-center gap-1.5 px-2 h-7 rounded-full hover:bg-accent/40 transition-colors shrink-0"
                >
                  <ContextRing used={contextUsed} limit={contextLimit} />
                  <span className="text-xs tabular-nums text-muted-foreground">{pct}%</span>
                </button>
              )}

              {/* Send / Stop */}
              {isStreaming ? (
                <Button
                  size="icon"
                  className="shrink-0 h-8 w-8 rounded-full bg-red-500 hover:bg-red-400 text-white transition-colors"
                  onClick={onStop}
                >
                  <span className="w-2.5 h-2.5 rounded-sm bg-white" />
                </Button>
              ) : (
                <Button
                  size="icon"
                  className="shrink-0 h-8 w-8 rounded-full bg-primary hover:bg-primary/90 text-primary-foreground transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                  onClick={handleSubmit}
                  disabled={!value.trim() && attachedImages.length === 0 && attachedSnippets.length === 0}
                >
                  <Send className="w-3.5 h-3.5" />
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
