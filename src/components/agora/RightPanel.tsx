'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Folder, ShieldAlert, PanelRightClose, PanelRightOpen,
  FilePlus, FileEdit, FileX, Check, X, ChevronDown, ChevronRight,
  ShieldCheck, ShieldX, Sparkles, Clock, Undo2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from '@/components/ui/dialog';
import { ChangelogEntry, ReviewPolicy, WorkspaceFile } from '@/lib/types';
import { DiffPreview } from './DiffPreview';
import { FileExplorer } from './FileExplorer';

interface RightPanelProps {
  // FileExplorer
  files: WorkspaceFile[];
  onFileSelect: (path: string) => void;
  changedFiles?: { path: string; status: 'added' | 'modified' | 'deleted' }[];
  selectedFilePath?: string;
  projectName?: string;

  // ChangelogPanel
  changelogEntries: ChangelogEntry[];
  onFileAccept: (entryId: string) => void;
  onFileReject: (entryId: string) => void;
  onAcceptAll: () => void;
  onRejectAll: () => void;
  reviewPolicy: ReviewPolicy;
  onChangeReviewPolicy: (policy: ReviewPolicy) => void;

  // Panel
  isOpen: boolean;
  onToggle: () => void;
}

function StatusIcon({ status }: { status: ChangelogEntry['status'] }) {
  switch (status) {
    case 'added':
      return <FilePlus className="w-3.5 h-3.5 text-primary" />;
    case 'modified':
      return <FileEdit className="w-3.5 h-3.5 text-amber-400" />;
    case 'deleted':
      return <FileX className="w-3.5 h-3.5 text-red-400" />;
  }
}

// Undo Toast (for auto-accept policy)
function UndoToast({
  entry, onUndo, onExpire,
}: {
  entry: ChangelogEntry;
  onUndo: () => void;
  onExpire: () => void;
}) {
  const [remaining, setRemaining] = useState(10);

  useEffect(() => {
    const id = setInterval(() => {
      setRemaining((r) => {
        if (r <= 1) {
          clearInterval(id);
          onExpire();
          return 0;
        }
        return r - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [onExpire]);

  return (
    <div className="mx-3 mb-2 rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 flex items-center gap-2">
      <Clock className="w-3.5 h-3.5 text-primary shrink-0" />
      <span className="text-sm text-foreground flex-1 truncate">
        <span className="font-medium">{entry.filePath.split('/').pop()}</span> auto-accepted
      </span>
      <span className="text-xs text-muted-foreground font-mono shrink-0">{remaining}s</span>
      <Button
        size="sm"
        variant="ghost"
        className="h-6 text-xs px-2 text-primary hover:text-primary/80 hover:bg-primary/10 gap-1"
        onClick={onUndo}
      >
        <Undo2 className="w-3 h-3" />
        Undo
      </Button>
    </div>
  );
}

export function RightPanel({
  files, onFileSelect, changedFiles = [], selectedFilePath, projectName,
  changelogEntries, onFileAccept, onFileReject, onAcceptAll, onRejectAll,
  reviewPolicy, onChangeReviewPolicy,
  isOpen, onToggle,
}: RightPanelProps) {
  const [activeTab, setActiveTab] = useState<'files' | 'changes'>('files');
  const [expandedFiles, setExpandedFiles] = useState<Set<string>>(new Set());
  const [acceptAllModal, setAcceptAllModal] = useState(false);
  const [rejectAllModal, setRejectAllModal] = useState(false);
  const [confirmEntry, setConfirmEntry] = useState<ChangelogEntry | null>(null);
  const [dontAskAgain, setDontAskAgain] = useState(false);
  const [skipConfirm, setSkipConfirm] = useState(false);
  const [undoEntries, setUndoEntries] = useState<ChangelogEntry[]>([]);
  const seenIds = useRef<Set<string>>(new Set());

  // Auto-accept logic
  useEffect(() => {
    if (reviewPolicy !== 'auto') return;
    const newPending = changelogEntries.filter(
      (e) => e.accepted === null && !seenIds.current.has(e.id)
    );
    if (newPending.length === 0) return;
    for (const entry of newPending) {
      seenIds.current.add(entry.id);
      setUndoEntries((prev) => [...prev, entry]);
    }
  }, [changelogEntries, reviewPolicy]);

  useEffect(() => {
    if (reviewPolicy === 'manual') {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setUndoEntries([]);
    }
  }, [reviewPolicy]);

  const toggleFile = (path: string) => {
    setExpandedFiles((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const totalAdded = changelogEntries.reduce((sum, e) => sum + e.added, 0);
  const totalRemoved = changelogEntries.reduce((sum, e) => sum + e.removed, 0);
  const pendingCount = changelogEntries.filter((e) => e.accepted === null).length;

  const handleAccept = (entry: ChangelogEntry) => {
    if (reviewPolicy === 'manual' && !skipConfirm) {
      setConfirmEntry(entry);
    } else {
      onFileAccept(entry.id);
    }
  };

  const handleReject = (entry: ChangelogEntry) => {
    if (reviewPolicy === 'manual' && !skipConfirm) {
      setConfirmEntry(entry);
    } else {
      onFileReject(entry.id);
    }
  };

  const handleExpireUndo = (entryId: string) => {
    setUndoEntries((prev) => prev.filter((e) => e.id !== entryId));
    onFileAccept(entryId);
  };

  const handleUndo = (entryId: string) => {
    setUndoEntries((prev) => prev.filter((e) => e.id !== entryId));
    onFileReject(entryId);
  };

  // When collapsed, show just icon buttons
  if (!isOpen) {
    return (
      <div className="flex flex-col items-center py-2 gap-1 border-l border-border bg-card shrink-0">
        <Button
          variant="ghost"
          size="icon"
          className="w-8 h-8 rounded-lg text-muted-foreground hover:text-foreground"
          onClick={() => { onToggle(); setActiveTab('files'); }}
          title="Show Files"
        >
          <Folder className="w-4 h-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="w-8 h-8 rounded-lg text-muted-foreground hover:text-foreground relative"
          onClick={() => { onToggle(); setActiveTab('changes'); }}
          title="Show Changes"
        >
          <ShieldAlert className="w-4 h-4" />
          {changelogEntries.length > 0 && (
            <span className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-primary text-[8px] text-primary-foreground flex items-center justify-center font-bold">
              {changelogEntries.length}
            </span>
          )}
        </Button>
      </div>
    );
  }

  return (
    <>
      <div className="w-80 border-l border-border bg-card flex flex-col shrink-0 overflow-hidden">
        {/* Tab header */}
        <div className="px-2 py-2 border-b border-border flex items-center gap-1">
          <button
            className={`flex-1 flex items-center justify-center gap-1.5 text-xs font-medium py-1.5 px-2 rounded-md transition-all ${
              activeTab === 'files'
                ? 'bg-accent text-foreground'
                : 'text-muted-foreground hover:text-foreground hover:bg-accent/30'
            }`}
            onClick={() => setActiveTab('files')}
          >
            <Folder className="w-3.5 h-3.5" />
            Files
          </button>
          <button
            className={`flex-1 flex items-center justify-center gap-1.5 text-xs font-medium py-1.5 px-2 rounded-md transition-all ${
              activeTab === 'changes'
                ? 'bg-accent text-foreground'
                : 'text-muted-foreground hover:text-foreground hover:bg-accent/30'
            }`}
            onClick={() => setActiveTab('changes')}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            Changes
            {changelogEntries.length > 0 && (
              <Badge variant="secondary" className="text-[10px] h-4 px-1 ml-0.5">{changelogEntries.length}</Badge>
            )}
          </button>
          <Button
            variant="ghost"
            size="icon"
            className="w-7 h-7 rounded-md shrink-0 text-muted-foreground hover:text-foreground"
            onClick={onToggle}
          >
            <PanelRightClose className="w-4 h-4" />
          </Button>
        </div>

        {/* Tab content */}
        <div className="flex-1 min-h-0 flex flex-col">
          {activeTab === 'files' && (
            <FileExplorer
              files={files}
              onFileSelect={onFileSelect}
              changedFiles={changedFiles}
              selectedFilePath={selectedFilePath}
              projectName={projectName}
            />
          )}

          {activeTab === 'changes' && (
            <div className="flex flex-col h-full">
              {/* Review Policy Toggle */}
              <div className="px-3 py-2.5 border-b border-border bg-muted/10">
                <div className="flex items-center gap-1 bg-background/50 border border-border rounded-full p-0.5">
                  <button
                    className={`flex-1 flex items-center justify-center gap-1 text-xs font-medium py-1 px-2 rounded-full transition-all ${
                      reviewPolicy === 'manual'
                        ? 'bg-primary/20 text-primary shadow-sm'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                    onClick={() => onChangeReviewPolicy('manual')}
                  >
                    <Sparkles className="w-2.5 h-2.5" />
                    Manual
                  </button>
                  <button
                    className={`flex-1 flex items-center justify-center gap-1 text-xs font-medium py-1 px-2 rounded-full transition-all ${
                      reviewPolicy === 'auto'
                        ? 'bg-amber-500/20 text-amber-300 shadow-sm'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                    onClick={() => onChangeReviewPolicy('auto')}
                  >
                    <Clock className="w-2.5 h-2.5" />
                    Auto
                  </button>
                </div>
              </div>

              {/* Summary */}
              <div className="px-4 py-2 border-b border-border bg-muted/20">
                <div className="flex items-center gap-3 text-xs">
                  <span className="text-muted-foreground">{changelogEntries.length} files</span>
                  <span className="text-primary font-mono">+{totalAdded}</span>
                  <span className="text-red-400 font-mono">-{totalRemoved}</span>
                  {pendingCount > 0 && <span className="text-amber-400 ml-auto">{pendingCount} pending</span>}
                </div>
              </div>

              {/* Undo stack */}
              {undoEntries.length > 0 && (
                <div className="border-b border-border pt-2">
                  {undoEntries.map((entry) => (
                    <UndoToast
                      key={entry.id}
                      entry={entry}
                      onUndo={() => handleUndo(entry.id)}
                      onExpire={() => handleExpireUndo(entry.id)}
                    />
                  ))}
                </div>
              )}

              {/* File list */}
              <div className="flex-1 min-h-0 overflow-y-auto agora-scroll">
                <div className="p-2 space-y-1">
                  {changelogEntries.length === 0 && (
                    <div className="flex flex-col items-center justify-center text-center py-12 px-4">
                      <ShieldCheck className="w-8 h-8 text-muted-foreground/20 mb-2" />
                      <p className="text-sm text-muted-foreground">No changes yet.</p>
                      <p className="text-sm text-muted-foreground/70 mt-1">
                        Files modified by the agent will appear here for review.
                      </p>
                    </div>
                  )}
                  {changelogEntries.map((entry) => (
                    <div key={entry.id} className="rounded-lg border border-border overflow-hidden">
                      <button
                        className="w-full flex items-center gap-2 px-3 py-2 hover:bg-accent/30 transition-colors text-sm"
                        onClick={() => toggleFile(entry.filePath)}
                      >
                        {expandedFiles.has(entry.filePath) ? (
                          <ChevronDown className="w-3 h-3 text-muted-foreground shrink-0" />
                        ) : (
                          <ChevronRight className="w-3 h-3 text-muted-foreground shrink-0" />
                        )}
                        <StatusIcon status={entry.status} />
                        <span className="font-mono truncate flex-1 text-left text-xs">{entry.filePath}</span>
                        <div className="flex items-center gap-1 shrink-0">
                          <span className="text-primary text-xs font-mono">+{entry.added}</span>
                          <span className="text-red-400 text-xs font-mono">-{entry.removed}</span>
                        </div>
                      </button>

                      {entry.accepted === null && (
                        <div className="px-3 py-1.5 border-t border-border/50 flex items-center gap-2 bg-muted/10">
                          <span className="text-xs text-amber-400 flex-1">
                            {reviewPolicy === 'manual' ? 'Awaiting review' : 'Auto-accepting\u2026'}
                          </span>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-6 text-xs px-1.5 text-red-400 hover:text-red-300 hover:bg-red-500/10 gap-0.5"
                            onClick={() => handleReject(entry)}
                          >
                            <X className="w-3 h-3" />
                            Reject
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-6 text-xs px-1.5 text-primary hover:text-primary/80 hover:bg-primary/10 gap-0.5"
                            onClick={() => handleAccept(entry)}
                          >
                            <Check className="w-3 h-3" />
                            Accept
                          </Button>
                        </div>
                      )}

                      {entry.accepted !== null && (
                        <div
                          className={`px-3 py-1.5 border-t border-border/50 flex items-center gap-1.5 ${
                            entry.accepted ? 'bg-primary/5' : 'bg-red-500/5'
                          }`}
                        >
                          {entry.accepted ? (
                            <ShieldCheck className="w-3 h-3 text-primary" />
                          ) : (
                            <ShieldX className="w-3 h-3 text-red-400" />
                          )}
                          <span className={`text-xs ${entry.accepted ? 'text-primary' : 'text-red-400'}`}>
                            {entry.accepted ? 'Accepted' : 'Rejected'}
                          </span>
                        </div>
                      )}

                      {expandedFiles.has(entry.filePath) && (
                        <DiffPreview lines={entry.diff.lines} maxLines={30} />
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Actions */}
              <Separator />
              <div className="px-4 py-3 flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="flex-1 h-8 text-xs rounded-lg gap-1.5 text-red-400 border-red-500/20 hover:bg-red-500/10 hover:text-red-300"
                  onClick={() => setRejectAllModal(true)}
                  disabled={pendingCount === 0}
                >
                  <X className="w-3.5 h-3.5" />
                  Reject All
                </Button>
                <Button
                  size="sm"
                  className="flex-1 h-8 text-xs rounded-lg gap-1.5 bg-primary hover:bg-primary/90 text-primary-foreground"
                  onClick={() => setAcceptAllModal(true)}
                  disabled={pendingCount === 0}
                >
                  <Check className="w-3.5 h-3.5" />
                  Accept All
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Per-file confirmation (manual policy) */}
      <Dialog open={!!confirmEntry} onOpenChange={(o) => !o && setConfirmEntry(null)}>
        <DialogContent className="sm:max-w-xl bg-card border-border">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <StatusIcon status={confirmEntry?.status || 'modified'} />
              Review change
            </DialogTitle>
            <DialogDescription>
              <span className="font-mono text-xs text-foreground/80">{confirmEntry?.filePath}</span>
              <span className="ml-2 text-primary">+{confirmEntry?.added || 0}</span>
              <span className="ml-1 text-red-400">-{confirmEntry?.removed || 0}</span>
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[360px] overflow-y-auto agora-scroll rounded-lg border border-border">
            {confirmEntry && <DiffPreview lines={confirmEntry.diff.lines} maxLines={100} />}
          </div>
          <div className="flex items-center gap-2 pt-2">
            <Checkbox
              id="skip-confirm-rp"
              checked={skipConfirm}
              onCheckedChange={(c) => setSkipConfirm(c === true)}
            />
            <label htmlFor="skip-confirm-rp" className="text-sm text-muted-foreground cursor-pointer">
              Don&apos;t ask again for this session
            </label>
          </div>
          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              size="sm"
              className="rounded-lg text-red-400 border-red-500/20 hover:bg-red-500/10 hover:text-red-300"
              onClick={() => {
                if (confirmEntry) onFileReject(confirmEntry.id);
                setConfirmEntry(null);
              }}
            >
              Reject
            </Button>
            <Button
              size="sm"
              className="rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground"
              onClick={() => {
                if (confirmEntry) onFileAccept(confirmEntry.id);
                setConfirmEntry(null);
              }}
            >
              Accept
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Accept All Modal */}
      <Dialog open={acceptAllModal} onOpenChange={setAcceptAllModal}>
        <DialogContent className="sm:max-w-md bg-card border-border">
          <DialogHeader>
            <DialogTitle>Accept All Changes</DialogTitle>
            <DialogDescription>
              Accept all {pendingCount} pending file changes? This applies every modification to your project.
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-center gap-2 py-2">
            <Checkbox
              id="dont-ask-rp"
              checked={dontAskAgain}
              onCheckedChange={(c) => setDontAskAgain(c === true)}
            />
            <label htmlFor="dont-ask-rp" className="text-sm text-muted-foreground cursor-pointer">
              Don&apos;t ask again for this session
            </label>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" size="sm" className="rounded-lg" onClick={() => setAcceptAllModal(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              className="rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground"
              onClick={() => {
                onAcceptAll();
                setAcceptAllModal(false);
              }}
            >
              Accept All
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reject All Modal */}
      <Dialog open={rejectAllModal} onOpenChange={setRejectAllModal}>
        <DialogContent className="sm:max-w-md bg-card border-border">
          <DialogHeader>
            <DialogTitle>Reject All Changes</DialogTitle>
            <DialogDescription>
              Reject all pending changes? This discards every unapproved modification.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="outline" size="sm" className="rounded-lg" onClick={() => setRejectAllModal(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              className="rounded-lg bg-red-600 hover:bg-red-500 text-white"
              onClick={() => {
                onRejectAll();
                setRejectAllModal(false);
              }}
            >
              Reject All
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
