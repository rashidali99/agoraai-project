'use client';

import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ChevronDown, ChevronRight, FolderOpen, Folder, Plus, MessageSquare,
  Settings, Zap, PanelRightOpen, PanelRightClose, Pencil, Trash2, Check, X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Tooltip, TooltipContent, TooltipTrigger, TooltipProvider } from '@/components/ui/tooltip';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel,
  AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Project } from '@/lib/types';

interface SidebarProps {
  projects: Project[];
  activeSessionId: string | null;
  onSessionSelect: (sessionId: string) => void;
  onToggleProject: (projectId: string) => void;
  onNewProject: () => void;
  onNewSession: () => void;
  onOpenSettings: () => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  onRenameSession?: (projectId: string, sessionId: string, newName: string) => void;
  onDeleteSession?: (projectId: string, sessionId: string) => void;
}

// ── Inline-editable session row ──
function SessionRow({
  session, projectId, isActive,
  onSelect, onRename, onDelete,
}: {
  session: { id: string; name: string; isActive?: boolean; timestamp: string };
  projectId: string;
  isActive: boolean;
  onSelect: () => void;
  onRename?: (newName: string) => void;
  onDelete?: () => void;
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [draftName, setDraftName] = useState(session.name);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditing]);

  const commitRename = () => {
    const trimmed = draftName.trim();
    if (trimmed && trimmed !== session.name) onRename?.(trimmed);
    else setDraftName(session.name);
    setIsEditing(false);
  };

  const cancelRename = () => {
    setDraftName(session.name);
    setIsEditing(false);
  };

  return (
    <>
      <div
        className={`group relative w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-sm transition-all ${
          isActive
            ? 'bg-primary/10 text-primary active-glow'
            : 'text-muted-foreground hover:bg-accent hover:text-foreground'
        }`}
      >
        <MessageSquare className="w-3 h-3 shrink-0" />

        {isEditing ? (
          <input
            ref={inputRef}
            value={draftName}
            onChange={(e) => setDraftName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitRename();
              if (e.key === 'Escape') cancelRename();
            }}
            onBlur={commitRename}
            className="flex-1 min-w-0 bg-transparent border-b border-primary/50 outline-none text-sm text-foreground py-0 leading-none"
          />
        ) : (
          <button
            className="flex-1 min-w-0 text-left truncate text-sm"
            onClick={onSelect}
          >
            {session.name}
          </button>
        )}

        {/* Active dot */}
        {session.isActive && !isEditing && (
          <div className="w-1.5 h-1.5 rounded-full bg-primary shrink-0" />
        )}

        {/* Timestamp — hidden on hover to make room for action buttons */}
        {!isEditing && (
          <span className="text-xs text-muted-foreground/60 shrink-0 group-hover:hidden">
            {session.timestamp}
          </span>
        )}

        {/* Hover action buttons */}
        {!isEditing && (
          <div className="hidden group-hover:flex items-center gap-0.5 shrink-0">
            <button
              title="Rename session"
              onClick={(e) => { e.stopPropagation(); setIsEditing(true); }}
              className="w-6 h-6 flex items-center justify-center rounded hover:bg-white/10 text-muted-foreground hover:text-foreground transition-colors"
            >
              <Pencil className="w-3 h-3" />
            </button>
            <button
              title="Delete session"
              onClick={(e) => { e.stopPropagation(); setConfirmDelete(true); }}
              className="w-6 h-6 flex items-center justify-center rounded hover:bg-red-500/15 text-muted-foreground hover:text-red-400 transition-colors"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        )}

        {/* Inline confirm/cancel while editing */}
        {isEditing && (
          <div className="flex items-center gap-0.5 shrink-0">
            <button
              title="Confirm rename"
              onMouseDown={(e) => { e.preventDefault(); commitRename(); }}
              className="w-6 h-6 flex items-center justify-center rounded hover:bg-primary/15 text-primary transition-colors"
            >
              <Check className="w-3 h-3" />
            </button>
            <button
              title="Cancel"
              onMouseDown={(e) => { e.preventDefault(); cancelRename(); }}
              className="w-6 h-6 flex items-center justify-center rounded hover:bg-white/10 text-muted-foreground transition-colors"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        )}
      </div>

      {/* Delete confirmation dialog */}
      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent className="bg-card border-border">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete session?</AlertDialogTitle>
            <AlertDialogDescription>
              <span className="font-medium text-foreground">&ldquo;{session.name}&rdquo;</span>
              {' '}and all its messages will be permanently removed. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-lg">Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="rounded-lg bg-red-600 hover:bg-red-500 text-white"
              onClick={() => { onDelete?.(); setConfirmDelete(false); }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

export function Sidebar({
  projects, activeSessionId, onSessionSelect, onToggleProject,
  onNewProject, onNewSession, onOpenSettings, isCollapsed, onToggleCollapse,
  onRenameSession, onDeleteSession,
}: SidebarProps) {
  if (isCollapsed) {
    return (
      <TooltipProvider delayDuration={200}>
        <div className="w-14 bg-background border-r border-border flex flex-col items-center py-3 gap-2 shrink-0">
          <div className="w-8 h-8 rounded-lg bg-primary/20 flex items-center justify-center mb-2">
            <Zap className="w-4 h-4 text-primary" />
          </div>
          <Separator className="w-8 bg-border" />
          <Tooltip><TooltipTrigger asChild><Button variant="ghost" size="icon" className="w-9 h-9 rounded-lg" onClick={onNewProject}><Plus className="w-4 h-4" /></Button></TooltipTrigger><TooltipContent side="right">New Project</TooltipContent></Tooltip>
          <Tooltip><TooltipTrigger asChild><Button variant="ghost" size="icon" className="w-9 h-9 rounded-lg" onClick={onNewSession}><MessageSquare className="w-4 h-4" /></Button></TooltipTrigger><TooltipContent side="right">New Session</TooltipContent></Tooltip>
          <div className="flex-1" />
          <Separator className="w-8 bg-border" />
          <Tooltip><TooltipTrigger asChild><Button variant="ghost" size="icon" className="w-9 h-9 rounded-lg" onClick={onOpenSettings}><Settings className="w-4 h-4" /></Button></TooltipTrigger><TooltipContent side="right">Settings</TooltipContent></Tooltip>
          <Tooltip><TooltipTrigger asChild><Button variant="ghost" size="icon" className="w-9 h-9 rounded-lg" onClick={onToggleCollapse}><PanelRightOpen className="w-4 h-4" /></Button></TooltipTrigger><TooltipContent side="right">Expand</TooltipContent></Tooltip>
        </div>
      </TooltipProvider>
    );
  }

  return (
    <div className="w-72 bg-background border-r border-border flex flex-col shrink-0">
      <div className="px-4 py-3 flex items-center justify-between border-b border-border">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-primary/20 flex items-center justify-center"><Zap className="w-4 h-4 text-primary" /></div>
          <span className="font-semibold text-sm tracking-tight">AgoraAI</span>
        </div>
        <Button variant="ghost" size="icon" className="w-7 h-7 rounded-md" onClick={onToggleCollapse}><PanelRightClose className="w-4 h-4 text-muted-foreground" /></Button>
      </div>
      <div className="px-3 py-2 flex gap-1.5">
        <Button variant="outline" size="sm" className="flex-1 h-8 text-xs rounded-lg border-dashed" onClick={onNewProject}><Plus className="w-3.5 h-3.5 mr-1" />Project</Button>
        <Button variant="outline" size="sm" className="flex-1 h-8 text-xs rounded-lg border-dashed" onClick={onNewSession}><MessageSquare className="w-3.5 h-3.5 mr-1" />Session</Button>
      </div>
      <Separator className="my-1" />
      <ScrollArea className="flex-1 px-2">
        <div className="space-y-0.5 py-1">
          {projects.map((project) => (
            <div key={project.id}>
              <button className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-sm hover:bg-accent transition-colors group" onClick={() => onToggleProject(project.id)}>
                {project.isExpanded ? <ChevronDown className="w-3.5 h-3.5 text-muted-foreground shrink-0" /> : <ChevronRight className="w-3.5 h-3.5 text-muted-foreground shrink-0" />}
                {project.isExpanded ? <FolderOpen className="w-3.5 h-3.5 text-primary shrink-0" /> : <Folder className="w-3.5 h-3.5 text-muted-foreground shrink-0" />}
                <span className="truncate font-medium text-sm">{project.name}</span>
                <Badge variant="secondary" className="ml-auto text-xs h-4 px-1.5 font-normal shrink-0">{project.sessions.length}</Badge>
              </button>
              <AnimatePresence>
                {project.isExpanded && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.15 }} className="overflow-hidden">
                    <div className="ml-5 space-y-0.5 py-0.5">
                      {project.sessions.map((session) => (
                        <SessionRow
                          key={session.id}
                          session={session}
                          projectId={project.id}
                          isActive={session.id === activeSessionId}
                          onSelect={() => onSessionSelect(session.id)}
                          onRename={(newName) => onRenameSession?.(project.id, session.id, newName)}
                          onDelete={() => onDeleteSession?.(project.id, session.id)}
                        />
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          ))}
        </div>
      </ScrollArea>
      <Separator />
      <div className="px-3 py-2">
        <Button variant="ghost" size="sm" className="w-full justify-start gap-2 h-8 text-xs text-muted-foreground hover:text-foreground rounded-lg" onClick={onOpenSettings}>
          <Settings className="w-3.5 h-3.5" />Settings
        </Button>
      </div>
    </div>
  );
}
