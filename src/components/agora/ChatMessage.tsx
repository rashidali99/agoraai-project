'use client';

import React, { useEffect, useState, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Bot, User, FileText, FilePlus, FilePen, Terminal, Search, Trash2,
  Loader2, CheckCircle2, XCircle, ChevronDown, ChevronRight,
  Shield, MessageSquare, ExternalLink, FileCheck, Check, X, Circle,
  ListChecks, Clock, Undo2, Paperclip, GitBranch, Brain, Sparkles,
  Code2, Globe, FolderSearch, ShieldCheck, Cpu,
} from 'lucide-react';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { ToolCall, ToolCallType, ChatMessage as ChatMessageType, ClarificationQuestion, ClarificationAnswer, PlanReference, BuildSummaryReference, TodoItem, MessageSegment, SubAgent, AgentType } from '@/lib/types';
import { DiffPreview } from './DiffPreview';

// ── Live Running Timer ──
// Ticks every 200ms while a tool call is in `running` state with a
// `runningSince` timestamp, so long commands feel alive instead of frozen.
function RunningTimer({ since }: { since: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(id);
  }, []);
  const elapsed = Math.max(0, now - since);
  const seconds = elapsed / 1000;
  const label =
    seconds < 10
      ? `${seconds.toFixed(1)}s`
      : seconds < 60
      ? `${Math.floor(seconds)}s`
      : `${Math.floor(seconds / 60)}m ${Math.floor(seconds % 60)}s`;
  const slow = seconds >= 4;
  return (
    <span
      className={`inline-flex items-center gap-1 text-xs font-mono tabular-nums shrink-0 ${
        slow ? 'text-amber-300' : 'text-muted-foreground/70'
      }`}
      title={slow ? 'This is taking a while…' : 'Running'}
    >
      <Clock className="w-2.5 h-2.5" />
      {label}
    </span>
  );
}

// ── Tool Call Status Labels ──
const toolLabels: Record<ToolCallType, { running: string; completed: string; failed: string; 'pending-approval': string }> = {
  read_file:    { running: 'Reading File',    completed: 'File Read',        failed: 'Failed to Read',   'pending-approval': 'Awaiting Approval' },
  write_file:   { running: 'Writing File',    completed: 'File Written',     failed: 'Failed to Write',  'pending-approval': 'Awaiting Approval' },
  create_file:  { running: 'Creating File',   completed: 'File Created',     failed: 'Failed to Create', 'pending-approval': 'Awaiting Approval' },
  edit_file:    { running: 'Editing File',    completed: 'File Edited',      failed: 'Failed to Edit',   'pending-approval': 'Awaiting Approval' },
  run_command:  { running: 'Running Command', completed: 'Command Executed', failed: 'Command Failed',   'pending-approval': 'Awaiting approval to run' },
  search_files: { running: 'Searching Files', completed: 'Files Searched',   failed: 'Search Failed',    'pending-approval': 'Awaiting Approval' },
  delete_file:  { running: 'Deleting File',   completed: 'File Deleted',     failed: 'Failed to Delete', 'pending-approval': 'Awaiting Approval' },
  web_search:   { running: 'Searching Web',   completed: 'Web Search Done',  failed: 'Search Failed',    'pending-approval': 'Awaiting Approval' },
  list_files:   { running: 'Listing Files',   completed: 'Files Listed',     failed: 'List Failed',      'pending-approval': 'Awaiting Approval' },
  spawn_agent:  { running: 'Spawning Agent',  completed: 'Agent Spawned',    failed: 'Spawn Failed',     'pending-approval': 'Awaiting Approval' },
};

const toolIcons: Record<ToolCallType, React.ReactNode> = {
  read_file:    <FileText className="w-4 h-4" />,
  write_file:   <FilePen className="w-4 h-4" />,
  create_file:  <FilePlus className="w-4 h-4" />,
  edit_file:    <FilePen className="w-4 h-4" />,
  run_command:  <Terminal className="w-4 h-4" />,
  search_files: <Search className="w-4 h-4" />,
  delete_file:  <Trash2 className="w-4 h-4" />,
  web_search:   <Globe className="w-4 h-4" />,
  list_files:   <FolderSearch className="w-4 h-4" />,
  spawn_agent:  <Cpu className="w-4 h-4" />,
};

const toolColors: Record<ToolCallType, string> = {
  read_file:    'text-blue-400',
  write_file:   'text-primary',
  create_file:  'text-primary',
  edit_file:    'text-amber-400',
  run_command:  'text-purple-400',
  search_files: 'text-cyan-400',
  delete_file:  'text-red-400',
  web_search:   'text-sky-400',
  list_files:   'text-blue-300',
  spawn_agent:  'text-primary',
};

function StatusIndicator({ status }: { status: ToolCall['status'] }) {
  switch (status) {
    case 'running':
      return <Loader2 className="w-4 h-4 text-amber-400 animate-spin shrink-0" />;
    case 'completed':
      return <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />;
    case 'failed':
      return <XCircle className="w-4 h-4 text-red-400 shrink-0" />;
    case 'pending-approval':
      return (
        <span className="w-4 h-4 rounded-full border-2 border-amber-400/70 shrink-0 flex items-center justify-center">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
        </span>
      );
  }
}

// ── Todo List Card (inline snapshot in assistant message) ──
function TodoListCard({ title, todos }: { title?: string; todos: TodoItem[] }) {
  const done = todos.filter((t) => t.status === 'completed').length;
  const total = todos.length;
  const pct = total > 0 ? (done / total) * 100 : 0;
  const radius = 7;
  const circumference = 2 * Math.PI * radius;
  const dash = (pct / 100) * circumference;
  const allDone = done === total && total > 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      className="mt-2 rounded-xl border border-border bg-card/50 overflow-hidden"
    >
      {/* Header */}
      <div className="flex items-center gap-2.5 px-4 py-2.5 border-b border-border/60 bg-muted/10">
        <div className="relative w-6 h-6 shrink-0">
          <svg className="w-6 h-6 -rotate-90" viewBox="0 0 20 20">
            <circle cx="10" cy="10" r={radius} fill="none" stroke="currentColor" strokeWidth="2" className="text-muted/40" />
            <circle
              cx="10" cy="10" r={radius} fill="none"
              stroke="currentColor" strokeWidth="2"
              strokeDasharray={`${dash} ${circumference}`}
              strokeLinecap="round"
              className={allDone ? 'text-primary' : 'text-amber-400'}
            />
          </svg>
        </div>
        <ListChecks className={`w-4 h-4 ${allDone ? 'text-primary' : 'text-amber-400'}`} />
        <span className="text-sm font-semibold text-foreground">{title || 'Todos created'}</span>
        <span className="ml-auto text-sm font-mono text-muted-foreground tabular-nums">
          {done}/{total}
        </span>
      </div>
      {/* Todo Items */}
      <ul className="py-2">
        {todos.map((t) => (
          <li
            key={t.id}
            className="flex items-center gap-3 px-4 py-1.5"
          >
            {t.status === 'completed' ? (
              <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
            ) : t.status === 'current' ? (
              <div className="w-4 h-4 rounded-full border-2 border-amber-400 shrink-0 flex items-center justify-center">
                <div className="w-1.5 h-1.5 rounded-full bg-amber-400" />
              </div>
            ) : (
              <Circle className="w-4 h-4 text-muted-foreground/30 shrink-0" />
            )}
            <span
              className={
                t.status === 'completed'
                  ? 'text-sm line-through text-muted-foreground/60'
                  : t.status === 'current'
                  ? 'text-sm text-foreground font-semibold'
                  : 'text-sm text-muted-foreground'
              }
            >
              {t.text}
            </span>
          </li>
        ))}
      </ul>
    </motion.div>
  );
}

// ── Single Tool Call Inline ──
function InlineToolCall({
  toolCall, isDiffExpanded, onToggleDiff, onApproveCommand, onDenyCommand,
  onAcceptFile, onRejectFile, isContextual,
}: {
  toolCall: ToolCall;
  isDiffExpanded: boolean;
  onToggleDiff: () => void;
  onApproveCommand?: (id: string, whitelist: boolean) => void;
  onDenyCommand?: (id: string) => void;
  onAcceptFile?: (toolCallId: string, filePath: string) => void;
  onRejectFile?: (toolCallId: string, filePath: string) => void;
  /** When true, this tool call occurred during the agent's thinking phase —
   *  rendered with a subtle dashed border and brain-icon prefix. */
  isContextual?: boolean;
}) {
  const labels = toolLabels[toolCall.type];
  const label = labels[toolCall.status];
  const icon = toolIcons[toolCall.type];
  const color = toolColors[toolCall.type];
  const hasDiff = toolCall.diff && toolCall.diff.lines.length > 0;
  const hasStdout = toolCall.type === 'run_command' && !!toolCall.stdout && toolCall.status === 'completed';
  const [stdoutExpanded, setStdoutExpanded] = useState(false);
  const isCommandNeedingApproval =
    toolCall.type === 'run_command' &&
    (toolCall.status === 'pending-approval' ||
      (toolCall.status === 'running' && toolCall.requiresApproval !== false && !toolCall.isWhitelisted));
  const isFileChange = toolCall.type === 'create_file' || toolCall.type === 'edit_file';
  const isDecided = isFileChange && (toolCall.accepted === true || toolCall.accepted === false);
  const isClickable =
    (hasDiff && toolCall.status === 'completed') ||
    hasStdout;

  const handleRowClick = () => {
    if (hasDiff && toolCall.status === 'completed') onToggleDiff();
    else if (hasStdout) setStdoutExpanded((s) => !s);
  };

  // Card tint based on status / thinking-context
  const cardCls =
    toolCall.status === 'failed'
      ? 'border-red-500/30 bg-red-500/5'
      : toolCall.status === 'pending-approval'
      ? 'border-amber-500/30 bg-amber-500/5'
      : isContextual
      ? 'border-dashed border-muted-foreground/20 bg-muted/10'
      : 'border-border/60 bg-muted/20';

  return (
    <div className={`rounded-xl border overflow-hidden transition-colors ${cardCls}`}>
      {/* ── Header row (always visible, clickable when expandable) ── */}
      <div
        className={`flex items-center gap-3 py-2.5 px-3.5 transition-colors ${
          isClickable ? 'hover:bg-white/[0.03] cursor-pointer' : ''
        }`}
        onClick={handleRowClick}
      >
        {isContextual && (
          <Brain className="w-3 h-3 text-primary/40 shrink-0" />
        )}
        <StatusIndicator status={toolCall.status} />
        <span className={`${color} shrink-0 ${isContextual ? 'opacity-70' : ''}`}>{icon}</span>
        <span className={`text-sm text-muted-foreground min-w-0 flex-1 ${isContextual ? 'opacity-75' : ''}`}>
          <span className="font-semibold text-foreground/80">{label}:</span>{' '}
          <span className="font-mono text-foreground/90 text-[13px] break-all">{toolCall.target}</span>
        </span>
        {/* Right-side: timer / duration / chevron */}
        <div className="flex items-center gap-2 shrink-0 text-muted-foreground/70">
        {toolCall.status === 'running' && toolCall.runningSince && (
          <RunningTimer since={toolCall.runningSince} />
        )}
        {toolCall.duration && toolCall.status === 'completed' && (
          <span className="text-xs font-mono tabular-nums text-muted-foreground/60">{toolCall.duration}ms</span>
        )}
        {((toolCall.status === 'running' && toolCall.runningSince) ||
          (toolCall.duration && toolCall.status === 'completed')) &&
          ((hasDiff && toolCall.status === 'completed') || (hasStdout && !hasDiff)) && (
            <span className="w-px h-3.5 bg-muted-foreground/25" aria-hidden />
          )}
        {hasDiff && toolCall.status === 'completed' && (
          <span className="text-muted-foreground/50">
            {isDiffExpanded ? (
              <ChevronDown className="w-3.5 h-3.5" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5" />
            )}
          </span>
        )}
        {hasStdout && !hasDiff && (
          <span className="text-muted-foreground/50" title={stdoutExpanded ? 'Collapse output' : 'Show output'}>
            {stdoutExpanded ? (
              <ChevronDown className="w-3.5 h-3.5" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5" />
            )}
          </span>
        )}
        </div>
      </div>

      {/* ── Command Approval (inside card) ── */}
      {isCommandNeedingApproval && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          className="overflow-hidden border-t border-amber-500/20"
        >
          <div className="px-4 py-3 bg-amber-500/5">
            <div className="text-sm text-amber-200 mb-2.5 leading-snug font-medium">
              This command isn&apos;t on your allowlist. Run it this time?
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                size="sm"
                className="h-6 text-xs rounded-md bg-primary hover:bg-primary/90 text-primary-foreground gap-1"
                onClick={() => onApproveCommand?.(toolCall.id, false)}
              >
                <Check className="w-2.5 h-2.5" /> Allow
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="h-6 text-xs rounded-md gap-1"
                onClick={() => onApproveCommand?.(toolCall.id, true)}
              >
                <Shield className="w-2.5 h-2.5" /> Always Allow
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="h-6 text-xs rounded-md text-red-400 hover:text-red-300 hover:bg-red-500/10"
                onClick={() => onDenyCommand?.(toolCall.id)}
              >
                Deny
              </Button>
            </div>
          </div>
        </motion.div>
      )}

      {/* ── Terminal stdout (inside card, expands below header) ── */}
      <AnimatePresence initial={false}>
        {hasStdout && stdoutExpanded && (
          <motion.div
            key="stdout"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="border-t border-border/60 bg-black/40">
              <div className="flex items-center gap-2 px-3.5 py-2 border-b border-border/40">
                <Terminal className="w-3 h-3 text-purple-400 shrink-0" />
                <span className="text-xs font-mono text-muted-foreground/70 uppercase tracking-widest">
                  Terminal output
                </span>
              </div>
              <pre className="text-sm leading-relaxed font-mono text-zinc-200 px-4 py-3 overflow-auto max-h-72 agora-scroll whitespace-pre-wrap break-all">
                {toolCall.stdout}
              </pre>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Diff preview (inside card, expands below header) ── */}
      <AnimatePresence initial={false}>
        {hasDiff && isDiffExpanded && toolCall.status === 'completed' && (
          <motion.div
            key="diff"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="border-t border-border/60">
              <DiffPreview lines={toolCall.diff!.lines} maxHeight={360} />
              {isFileChange && (onAcceptFile || onRejectFile) && (
                isDecided ? (
                  <motion.div
                    initial={{ opacity: 0, y: -2 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`flex items-center gap-2 px-3.5 py-2.5 text-sm border-t border-border/40 ${
                      toolCall.accepted
                        ? 'bg-primary/10 text-primary'
                        : 'bg-red-500/8 text-red-300'
                    }`}
                  >
                    {toolCall.accepted ? (
                      <><CheckCircle2 className="w-3.5 h-3.5" /><span className="font-medium">Change accepted</span></>
                    ) : (
                      <><XCircle className="w-3.5 h-3.5" /><span className="font-medium">Change rejected</span></>
                    )}
                    <div className="flex-1" />
                    <button
                      className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (toolCall.accepted) {
                          onRejectFile?.(toolCall.id, toolCall.target);
                        } else {
                          onAcceptFile?.(toolCall.id, toolCall.target);
                        }
                      }}
                      title="Flip decision"
                    >
                      <Undo2 className="w-3 h-3" /> Undo
                    </button>
                  </motion.div>
                ) : (
                  <div className="flex items-center gap-2 px-3.5 py-2.5 border-t border-border/40 bg-muted/10">
                    <span className="text-sm text-muted-foreground">Apply this change?</span>
                    <div className="flex-1" />
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 text-sm px-3 rounded-lg text-red-400 hover:text-red-300 hover:bg-red-500/10 gap-1"
                      onClick={(e) => { e.stopPropagation(); onRejectFile?.(toolCall.id, toolCall.target); }}
                    >
                      <X className="w-3.5 h-3.5" /> Reject
                    </Button>
                    <Button
                      size="sm"
                      className="h-7 text-sm px-3 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground gap-1"
                      onClick={(e) => { e.stopPropagation(); onAcceptFile?.(toolCall.id, toolCall.target); }}
                    >
                      <Check className="w-3.5 h-3.5" /> Accept
                    </Button>
                  </div>
                )
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Expandable AI Thinking Block ──
// Renders the AI's chain-of-thought reasoning as a collapsible section
// above the main message content. While streaming, it auto-expands and
// shows a pulsing indicator. Once done, it collapses and shows a subtle
// "Thought for Xs" label that users can click to re-expand.
function ThinkingBlock({
  content,
  isStreaming = false,
  durationMs,
}: {
  content: string;
  isStreaming?: boolean;
  durationMs?: number;
}) {
  const [isExpanded, setIsExpanded] = useState(isStreaming);
  const contentRef = useRef<HTMLDivElement>(null);
  const prevIsStreaming = useRef(isStreaming);

  // Auto-expand while streaming, auto-collapse when streaming finishes
  useEffect(() => {
    if (isStreaming && !prevIsStreaming.current) {
      setIsExpanded(true);
    }
    if (!isStreaming && prevIsStreaming.current) {
      // Small delay so user sees the content before it collapses
      const timer = setTimeout(() => setIsExpanded(false), 800);
      return () => clearTimeout(timer);
    }
    prevIsStreaming.current = isStreaming;
  }, [isStreaming]);

  // Auto-scroll the thinking content while streaming
  useEffect(() => {
    if (!isStreaming || !isExpanded || !contentRef.current) return;
    const el = contentRef.current;
    el.scrollTop = el.scrollHeight;
  }, [content, isStreaming, isExpanded]);

  const durationLabel = durationMs
    ? durationMs < 1000
      ? `${durationMs}ms`
      : durationMs < 60000
      ? `${(durationMs / 1000).toFixed(1)}s`
      : `${Math.floor(durationMs / 60000)}m ${Math.floor((durationMs % 60000) / 1000)}s`
    : '';

  return (
    <div className="my-2 rounded-xl border border-border/50 overflow-hidden bg-muted/20">
      {/* Header - always visible, clickable to toggle */}
      <button
        className="w-full flex items-center gap-2 px-3 py-2 text-xs hover:bg-accent/30 transition-colors"
        onClick={() => setIsExpanded(!isExpanded)}
      >
        {isStreaming ? (
          <span className="flex items-center gap-1.5 text-purple-400">
            <Brain className="w-3.5 h-3.5 animate-pulse" />
            <span className="font-medium">Thinking</span>
            <Loader2 className="w-3 h-3 animate-spin" />
          </span>
        ) : (
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <Brain className="w-3.5 h-3.5" />
            <span className="font-medium">Thought</span>
            {durationLabel && (
              <span className="text-muted-foreground/60 font-mono">for {durationLabel}</span>
            )}
          </span>
        )}
        <div className="flex-1" />
        <span className="text-muted-foreground/40">
          {isExpanded ? (
            <ChevronDown className="w-3.5 h-3.5" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5" />
          )}
        </span>
      </button>

      {/* Expandable content */}
      <AnimatePresence initial={false}>
        {isExpanded && content && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div
              ref={contentRef}
              className="px-4 py-3 border-t border-border/30 max-h-72 overflow-y-auto agora-scroll"
            >
              <div className="text-sm text-muted-foreground/80 leading-relaxed whitespace-pre-wrap font-mono text-[13px]">
                {content}
                {isStreaming && (
                  <span className="inline-block w-1.5 h-4 bg-purple-400/70 animate-pulse ml-0.5 align-middle rounded-sm" />
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Clarification Pointer (when questions are pending in composer) ──
function ClarificationPointer({ count }: { count: number }) {
  return (
    <div className="mt-3 bg-amber-500/5 border border-amber-500/15 rounded-xl p-3 flex items-center gap-3">
      <MessageSquare className="w-4 h-4 text-amber-400 shrink-0" />
      <div className="flex-1 min-w-0">
        <span className="text-sm font-medium text-foreground block">
          {count} question{count === 1 ? '' : 's'} waiting below
        </span>
        <span className="text-sm text-muted-foreground">Answer them in the composer to continue.</span>
      </div>
    </div>
  );
}

// ── Resolved Clarification Summary (after user submits) ──
// Cursor-style: shows the question + answer pairs inline on the AI side,
// NOT as a separate user bubble. This keeps the agentic loop visually
// continuous — the user sees their answers as part of the AI's turn.
function ClarificationSummary({
  questions,
  answers,
}: {
  questions: ClarificationQuestion[];
  answers?: ClarificationAnswer[];
}) {
  return (
    <div className="mt-3 bg-primary/5 border border-primary/15 rounded-xl overflow-hidden">
      <div className="flex items-center gap-2 px-3.5 py-2.5 border-b border-primary/10">
        <CheckCircle2 className="w-3.5 h-3.5 text-primary" />
        <span className="text-sm font-medium text-foreground">Questions answered</span>
        <span className="ml-auto text-xs text-muted-foreground font-mono">{questions.length} {questions.length === 1 ? 'question' : 'questions'}</span>
      </div>
      <div className="py-2">
        {questions.map((q, i) => {
          const answer = answers?.find((a) => a.questionId === q.id);
          const answerParts: string[] = [...(answer?.answers || [])];
          if (answer?.otherText) answerParts.push(answer.otherText);
          const answerText = answerParts.length > 0 ? answerParts.join(', ') : '—';

          return (
            <div key={q.id} className="px-3.5 py-2 border-b border-border/20 last:border-b-0">
              <div className="flex items-start gap-2">
                <span className="text-xs font-mono text-muted-foreground/50 shrink-0 mt-0.5">{i + 1}.</span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-muted-foreground leading-snug">{q.question}</p>
                  <div className="flex items-center gap-1.5 mt-1">
                    <CheckCircle2 className="w-3 h-3 text-primary shrink-0" />
                    <span className="text-sm text-foreground font-medium">{answerText}</span>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Plan Reference Card ──
function PlanReferenceCard({ planRef, onOpenPlan }: {
  planRef: PlanReference;
  onOpenPlan: () => void;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      className="mt-3 bg-gradient-to-br from-primary/10 to-primary/[0.02] border border-primary/20 rounded-xl p-3 hover:border-primary/40 transition-colors cursor-pointer"
      onClick={onOpenPlan}
    >
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-lg bg-primary/15 flex items-center justify-center shrink-0">
          <FileText className="w-4 h-4 text-primary" />
        </div>
        <div className="flex-1 min-w-0">
          <span className="text-sm font-medium text-foreground block truncate">{planRef.title}</span>
          <span className="text-sm text-muted-foreground">Implementation plan · ready for review</span>
        </div>
        <Button
          size="sm"
          className="h-7 text-xs rounded-lg gap-1.5 bg-primary hover:bg-primary/90 text-primary-foreground shrink-0"
          onClick={(e) => {
            e.stopPropagation();
            onOpenPlan();
          }}
        >
          <ExternalLink className="w-3 h-3" /> Open Plan
        </Button>
      </div>
    </motion.div>
  );
}

// ── Build Summary Reference Card ──
function BuildSummaryCard({ buildRef, onOpenSummary }: {
  buildRef: BuildSummaryReference;
  onOpenSummary: () => void;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      className="mt-3 bg-gradient-to-br from-blue-500/10 to-blue-500/[0.02] border border-blue-500/20 rounded-xl p-3 hover:border-blue-500/40 transition-colors cursor-pointer"
      onClick={onOpenSummary}
    >
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-lg bg-blue-500/15 flex items-center justify-center shrink-0">
          <FileCheck className="w-4 h-4 text-blue-400" />
        </div>
        <div className="flex-1 min-w-0">
          <span className="text-sm font-medium text-foreground block truncate">{buildRef.title}</span>
          <span className="text-sm text-muted-foreground">Build complete · walkthrough available</span>
        </div>
        <Button
          size="sm"
          className="h-7 text-xs rounded-lg gap-1.5 bg-blue-600 hover:bg-blue-500 text-white shrink-0"
          onClick={(e) => {
            e.stopPropagation();
            onOpenSummary();
          }}
        >
          <ExternalLink className="w-3 h-3" /> View Summary
        </Button>
      </div>
    </motion.div>
  );
}

// ── Simple Markdown (used for chat messages only — plan uses react-markdown) ──
function SimpleMarkdown({ content }: { content: string }) {
  const lines = content.split('\n');
  const elements: React.ReactNode[] = [];
  let inCodeBlock = false;
  let codeContent = '';
  let codeLang = '';

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.startsWith('```') && !inCodeBlock) {
      inCodeBlock = true;
      codeLang = line.slice(3).trim();
      codeContent = '';
      continue;
    }
    if (line.startsWith('```') && inCodeBlock) {
      inCodeBlock = false;
      elements.push(
        <div key={`code-${i}`} className="code-block my-2">
          {codeLang && (
            <div className="code-block-header">
              <span>{codeLang}</span>
            </div>
          )}
          <pre>
            <code>{codeContent.trim()}</code>
          </pre>
        </div>
      );
      continue;
    }
    if (inCodeBlock) {
      codeContent += (codeContent ? '\n' : '') + line;
      continue;
    }
    if (line.startsWith('### ')) {
      elements.push(
        <h3 key={`h3-${i}`} className="text-base font-semibold text-foreground mt-3 mb-1">
          {line.slice(4)}
        </h3>
      );
      continue;
    }
    if (line.startsWith('## ')) {
      elements.push(
        <h2 key={`h2-${i}`} className="text-lg font-semibold text-foreground mt-3 mb-1">
          {line.slice(3)}
        </h2>
      );
      continue;
    }
    if (line.startsWith('- ')) {
      elements.push(
        <div key={`li-${i}`} className="flex gap-2 ml-2 my-0.5">
          <span className="text-muted-foreground shrink-0">•</span>
          <span
            className="text-base leading-relaxed"
            dangerouslySetInnerHTML={{
              __html: line
                .slice(2)
                .replace(/\*\*(.*?)\*\*/g, '<strong class="text-foreground font-semibold">$1</strong>')
                .replace(/`([^`]+)`/g, '<code class="bg-white/8 px-1.5 py-0.5 rounded text-xs font-mono">$1</code>'),
            }}
          />
        </div>
      );
      continue;
    }
    if (line.trim() === '') {
      elements.push(<div key={`br-${i}`} className="h-1" />);
      continue;
    }
    elements.push(
      <p
        key={`p-${i}`}
        className="text-base leading-relaxed my-0.5"
        dangerouslySetInnerHTML={{
          __html: line
            .replace(/\*\*(.*?)\*\*/g, '<strong class="text-foreground font-semibold">$1</strong>')
            .replace(/`([^`]+)`/g, '<code class="bg-white/8 px-1.5 py-0.5 rounded text-xs font-mono">$1</code>'),
        }}
      />
    );
  }
  return <div className="chat-markdown">{elements}</div>;
}

// ── Assistant Segment Stream ──
// ── AgentCard ──
// Renders a spawned sub-agent block inside the main message bubble.
// Shows the agent's type, task, live tool calls, and final output.
const AGENT_META: Record<AgentType, { label: string; Icon: React.FC<{ className?: string }> }> = {
  architect:  { label: 'Architect',  Icon: Brain },
  coder:      { label: 'Coder',      Icon: Code2 },
  reviewer:   { label: 'Reviewer',   Icon: ShieldCheck },
  researcher: { label: 'Researcher', Icon: Globe },
  compaction: { label: 'Compaction', Icon: Cpu },
};

function AgentCard({ agentId, subAgents }: { agentId: string; subAgents?: SubAgent[] }) {
  const agent = subAgents?.find((a) => a.id === agentId);
  if (!agent) return null;
  const meta = AGENT_META[agent.type] ?? { label: agent.type, Icon: Bot };
  const isRunning = agent.status === 'running';
  return (
    <div className="my-2 rounded-xl border border-border/60 bg-card/60 overflow-hidden text-xs">
      {/* Header */}
      <div className="flex items-center gap-2 px-3 py-2 border-b border-border/40 bg-muted/30">
        <meta.Icon className="w-3.5 h-3.5 text-primary" />
        <span className="font-semibold text-foreground">{agent.name}</span>
        <span className="text-muted-foreground/60 text-[10px] uppercase tracking-wide font-medium">{meta.label}</span>
        <div className="ml-auto flex items-center gap-1.5">
          {isRunning ? (
            <>
              <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
              <span className="text-muted-foreground">Working…</span>
            </>
          ) : agent.status === 'completed' ? (
            <>
              <CheckCircle2 className="w-3.5 h-3.5 text-primary" />
              <span className="text-muted-foreground">Done</span>
            </>
          ) : (
            <>
              <XCircle className="w-3.5 h-3.5 text-destructive" />
              <span className="text-muted-foreground">Failed</span>
            </>
          )}
        </div>
      </div>
      {/* Task */}
      <div className="px-3 py-1.5 text-muted-foreground italic border-b border-border/30">
        &ldquo;{agent.task}&rdquo;
      </div>
      {/* Tool calls */}
      {(agent.toolCalls ?? []).length > 0 && (
        <div className="px-3 py-1.5 space-y-0.5">
          {(agent.toolCalls ?? []).map((tc) => {
            const iconNode = toolIcons[tc.type] ?? <FileText className="w-3 h-3" />;
            return (
              <div key={tc.id} className="flex items-center gap-2 text-[11px] text-muted-foreground">
                <span className="shrink-0 opacity-60">{React.isValidElement(iconNode) ? React.cloneElement(iconNode as React.ReactElement<{ className?: string }>, { className: 'w-3 h-3' }) : iconNode}</span>
                <span className="font-mono truncate flex-1">{tc.target}</span>
                {tc.status === 'running' ? (
                  <Loader2 className="w-2.5 h-2.5 animate-spin opacity-60" />
                ) : tc.status === 'completed' ? (
                  <Check className="w-2.5 h-2.5 text-primary/70" />
                ) : (
                  <X className="w-2.5 h-2.5 text-destructive/70" />
                )}
              </div>
            );
          })}
        </div>
      )}
      {/* Output */}
      {agent.output && (
        <div className="px-3 py-2 border-t border-border/30 text-muted-foreground">
          <span className="text-foreground/70 font-medium">Output: </span>
          {agent.output}
        </div>
      )}
    </div>
  );
}

// Renders a single assistant bubble's segments in the exact order the agent
// produced them: narration, tool call, more narration, more tool calls…
// Consecutive tool calls are visually grouped into a single block so the
// spacing doesn't look jittery, while each text segment gets its own
// markdown region.
function AssistantSegmentStream({
  segments, toolCalls, subAgents, isStreaming, expandedDiffs, onToggleDiff,
  onApproveCommand, onDenyCommand, onAcceptFile, onRejectFile,
}: {
  segments: MessageSegment[];
  toolCalls: ToolCall[];
  subAgents?: SubAgent[];
  isStreaming: boolean;
  expandedDiffs: Set<string>;
  onToggleDiff: (id: string) => void;
  onApproveCommand?: (id: string, whitelist: boolean) => void;
  onDenyCommand?: (id: string) => void;
  onAcceptFile?: (toolCallId: string, filePath: string) => void;
  onRejectFile?: (toolCallId: string, filePath: string) => void;
}) {
  const tcMap = useMemo(() => {
    const m = new Map<string, ToolCall>();
    for (const tc of toolCalls) m.set(tc.id, tc);
    return m;
  }, [toolCalls]);

  // Collapse runs of tool segments into groups so they share one block
  // of vertical rhythm (mirrors how Cursor bundles consecutive tool calls).
  type Group =
    | { kind: 'text'; text: string; key: string }
    | { kind: 'tools'; ids: string[]; key: string; isContextual?: boolean }
    | { kind: 'todo-snapshot'; todos: import('@/lib/types').TodoItem[]; title: string; key: string }
    | { kind: 'thinking'; text: string; isStreaming?: boolean; key: string }
    | { kind: 'agent'; agentId: string; key: string };
  const groups = useMemo<Group[]>(() => {
    const out: Group[] = [];
    segments.forEach((seg, i) => {
      if (seg.kind === 'text') {
        out.push({ kind: 'text', text: seg.text, key: `t-${i}` });
      } else if (seg.kind === 'todo-snapshot') {
        out.push({ kind: 'todo-snapshot', todos: seg.todos, title: seg.title, key: `ts-${i}` });
      } else if (seg.kind === 'thinking') {
        out.push({ kind: 'thinking', text: seg.text, isStreaming: seg.isStreaming, key: `th-${i}` });
      } else if (seg.kind === 'agent') {
        out.push({ kind: 'agent', agentId: seg.agentId, key: `ag-${i}` });
      } else {
        // A tool call is "contextual" when it follows a thinking segment —
        // it happened as part of the agent's internal reasoning pass.
        // We propagate contextual through the whole run: if the last group
        // is already a contextual tool group, any subsequent tool is also contextual.
        const prevGroup = out.length > 0 ? out[out.length - 1] : null;
        const isContextual =
          prevGroup?.kind === 'thinking' ||
          (prevGroup?.kind === 'tools' && !!prevGroup.isContextual);
        const last = out[out.length - 1];
        if (last && last.kind === 'tools' && !!last.isContextual === isContextual) {
          last.ids.push(seg.toolCallId);
        } else {
          out.push({ kind: 'tools', ids: [seg.toolCallId], key: `g-${i}`, isContextual });
        }
      }
    });
    return out;
  }, [segments]);

  const lastIndex = groups.length - 1;

  return (
    <div>
      {groups.map((g, i) => {
        const isLast = i === lastIndex;
        if (g.kind === 'text') {
          return (
            <div key={g.key}>
              <SimpleMarkdown content={g.text} />
              {/* Only the trailing text segment gets the blinking cursor while streaming. */}
              {isLast && isStreaming && <span className="streaming-cursor" />}
            </div>
          );
        }
        if (g.kind === 'todo-snapshot') {
          return (
            <div key={g.key} className="my-2">
              <TodoListCard title={g.title} todos={g.todos} />
            </div>
          );
        }
        if (g.kind === 'thinking') {
          return (
            <div key={g.key} className="my-2">
              <ThinkingBlock content={g.text} isStreaming={g.isStreaming} />
            </div>
          );
        }
        if (g.kind === 'agent') {
          return (
            <AgentCard key={g.key} agentId={g.agentId} subAgents={subAgents} />
          );
        }
        return (
          <div key={g.key} className={`my-2 space-y-1.5 ${g.isContextual ? 'ml-1' : ''}`}>
            {g.isContextual && (
              <div className="flex items-center gap-1.5 mb-1 px-1">
                <Brain className="w-3 h-3 text-primary/40" />
                <span className="text-[11px] text-muted-foreground/50 font-medium tracking-wide uppercase">Inspected during reasoning</span>
              </div>
            )}
            {g.ids.map((id) => {
              const tc = tcMap.get(id);
              if (!tc) return null;
              return (
                <InlineToolCall
                  key={tc.id}
                  toolCall={tc}
                  isDiffExpanded={expandedDiffs.has(tc.id)}
                  onToggleDiff={() => onToggleDiff(tc.id)}
                  onApproveCommand={onApproveCommand}
                  onDenyCommand={onDenyCommand}
                  onAcceptFile={onAcceptFile}
                  onRejectFile={onRejectFile}
                  isContextual={g.isContextual}
                />
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

// ── Chat Message Component ──
interface ChatMessageProps {
  message: ChatMessageType;
  expandedDiffs: Set<string>;
  onToggleDiff: (id: string) => void;
  onApproveCommand?: (id: string, whitelist: boolean) => void;
  onDenyCommand?: (id: string) => void;
  onOpenPlan?: (planRef: PlanReference) => void;
  onOpenBuildSummary?: (buildRef: BuildSummaryReference) => void;
  onAnswerQuestion?: (questionId: string, answer: string) => void;
  onSubmitClarification?: (messageId: string, answers: Array<{ questionId: string; answers: string[]; otherText?: string }>) => void;
  onAcceptFile?: (toolCallId: string, filePath: string) => void;
  onRejectFile?: (toolCallId: string, filePath: string) => void;
  onForkFromMessage?: (messageId: string) => void;
  onRegenerate?: (messageId: string) => void;
}

export function ChatMessageComponent({
  message, expandedDiffs, onToggleDiff, onApproveCommand, onDenyCommand, onOpenPlan, onOpenBuildSummary,
  onAcceptFile, onRejectFile, onForkFromMessage,
}: ChatMessageProps) {
  const { toast } = useToast();
  const isUser = message.role === 'user';

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className={`flex gap-3 ${isUser ? 'flex-row-reverse' : ''}`}
    >
      <Avatar className={`w-8 h-8 shrink-0 mt-0.5 ${isUser ? '' : 'ring-1 ring-primary/30'}`}>
        <AvatarFallback
          className={`text-xs ${isUser ? 'bg-zinc-700 text-zinc-300' : 'bg-primary/20 text-primary'}`}
        >
          {isUser ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
        </AvatarFallback>
      </Avatar>
      <div className={`flex-1 min-w-0 ${isUser ? 'text-right' : ''}`}>
        <div className={`flex items-center gap-2 mb-1.5 ${isUser ? 'flex-row-reverse' : ''}`}>
          <span className="text-sm font-semibold text-foreground">{isUser ? 'You' : 'AgoraAI'}</span>
          <span className="text-xs text-muted-foreground/50">{message.timestamp}</span>
        </div>

        {isUser ? (
          <div className="inline-block text-left max-w-full">
            {message.attachedFiles && message.attachedFiles.length > 0 && (
              <div className="flex flex-wrap gap-1 mb-1.5 justify-end">
                {message.attachedFiles.map((f) => (
                  <Badge
                    key={f.id}
                    variant="secondary"
                    className="text-xs h-5 px-1.5 gap-1 font-mono bg-primary/10 text-primary border border-primary/20"
                  >
                    <Paperclip className="w-2.5 h-2.5 shrink-0" />
                    {f.name}
                  </Badge>
                ))}
              </div>
            )}
            {message.attachedImages && message.attachedImages.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mb-1.5 justify-end">
                {message.attachedImages.map((img) => (
                  <a
                    key={img.id}
                    href={img.dataUrl}
                    target="_blank"
                    rel="noreferrer"
                    title={img.name}
                    className="block w-16 h-16 rounded-lg overflow-hidden border border-border hover:border-primary/40 transition-colors bg-muted/40"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={img.dataUrl}
                      alt={img.name}
                      className="w-full h-full object-cover"
                    />
                  </a>
                ))}
              </div>
            )}
            {message.content && (
              <div className="bg-muted/50 rounded-2xl rounded-tr-sm px-4 py-2.5 max-w-full">
                <p className="text-base leading-relaxed whitespace-pre-wrap">{message.content}</p>
              </div>
            )}
          </div>
        ) : (
          <div className="group relative">
            {/* Fork from here button — appears on hover for non-streaming messages */}
            {!message.isStreaming && onForkFromMessage && (
              <button
                onClick={() => onForkFromMessage(message.id)}
                className="absolute -left-8 top-0 opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded-md text-muted-foreground/50 hover:text-foreground hover:bg-accent"
                title="Fork session from this point"
              >
                <GitBranch className="w-3.5 h-3.5" />
              </button>
            )}
            {/* AI message body — interleaved text + tool-calls when segments exist,
                legacy "content then tool calls" when they don't. */}
            {message.segments && message.segments.length > 0 ? (
              <AssistantSegmentStream
                segments={message.segments}
                toolCalls={message.toolCalls || []}
                subAgents={message.subAgents}
                isStreaming={!!message.isStreaming}
                expandedDiffs={expandedDiffs}
                onToggleDiff={onToggleDiff}
                onApproveCommand={onApproveCommand}
                onDenyCommand={onDenyCommand}
                onAcceptFile={onAcceptFile}
                onRejectFile={onRejectFile}
              />
            ) : (
              <>
                {/* AI Thinking block - shown above message content */}
                {message.thinkingContent && (
                  <ThinkingBlock
                    content={message.thinkingContent}
                    isStreaming={message.isThinkingStreaming}
                  />
                )}
                {message.content && <SimpleMarkdown content={message.content} />}
                {message.isStreaming && <span className="streaming-cursor" />}
                {message.toolCalls && message.toolCalls.length > 0 && (
                  <div className="mt-2 space-y-1.5">
                    {message.toolCalls.map((tc) => (
                      <InlineToolCall
                        key={tc.id}
                        toolCall={tc}
                        isDiffExpanded={expandedDiffs.has(tc.id)}
                        onToggleDiff={() => onToggleDiff(tc.id)}
                        onApproveCommand={onApproveCommand}
                        onDenyCommand={onDenyCommand}
                        onAcceptFile={onAcceptFile}
                        onRejectFile={onRejectFile}
                      />
                    ))}
                  </div>
                )}
              </>
            )}

            {/* Clarification Questions - shown as pointer (questions render in composer) */}
            {message.clarificationQuestions &&
              message.clarificationQuestions.length > 0 &&
              !message.clarificationSubmitted && (
                <ClarificationPointer count={message.clarificationQuestions.length} />
              )}
            {message.clarificationQuestions &&
              message.clarificationQuestions.length > 0 &&
              message.clarificationSubmitted && (
                <ClarificationSummary
                  questions={message.clarificationQuestions}
                  answers={message.clarificationAnswers}
                />
              )}

            {/* Todo snapshot card (assistant posted an update of the todo list) */}
            {message.todoSnapshot && message.todoSnapshot.length > 0 && (
              <TodoListCard
                title={message.todoSnapshotTitle}
                todos={message.todoSnapshot}
              />
            )}

            {/* Plan Reference */}
            {message.planRef && (
              <PlanReferenceCard
                planRef={message.planRef}
                onOpenPlan={() => onOpenPlan?.(message.planRef!)}
              />
            )}

            {/* Build Summary Reference */}
            {message.buildSummaryRef && (
              <BuildSummaryCard
                buildRef={message.buildSummaryRef}
                onOpenSummary={() => onOpenBuildSummary?.(message.buildSummaryRef!)}
              />
            )}

          </div>
        )}
      </div>
    </motion.div>
  );
}
