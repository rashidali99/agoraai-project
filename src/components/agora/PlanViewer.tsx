'use client';

import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeRaw from 'rehype-raw';
import {
  CheckCircle2, Circle, Loader2, MessageSquare, Eye, Play, FilePen,
  FilePlus, Trash2, ChevronRight, ChevronLeft, X, AlertTriangle, Info,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Plan, PlanStep, SelectionComment } from '@/lib/types';
import { MermaidBlock } from './MermaidBlock';
import { SelectionCommentator } from './SelectionCommentator';

interface PlanViewerProps {
  plan: Plan;
  steps: PlanStep[];
  comments: SelectionComment[];
  onAddComment: (comment: SelectionComment) => void;
  onRemoveComment?: (id: string) => void;
  onReviewPlan: () => void;
  onExecutePlan: () => void;
  onClose: () => void;
  isUpdating?: boolean;
}

function StepStatusIcon({ status }: { status: PlanStep['status'] }) {
  switch (status) {
    case 'completed':
      return <CheckCircle2 className="w-4 h-4 text-primary" />;
    case 'in-progress':
      return <Loader2 className="w-4 h-4 text-amber-400 animate-spin" />;
    case 'pending':
      return <Circle className="w-4 h-4 text-muted-foreground/50" />;
  }
}

const statusLabels: Record<PlanStep['status'], { text: string; color: string }> = {
  completed: { text: 'Done', color: 'bg-primary/15 text-primary border-primary/20' },
  'in-progress': { text: 'In Progress', color: 'bg-amber-500/15 text-amber-400 border-amber-500/20' },
  pending: { text: 'Pending', color: 'bg-muted text-muted-foreground border-border' },
};

const actionIcons = {
  create: <FilePlus className="w-2.5 h-2.5" />,
  edit: <FilePen className="w-2.5 h-2.5" />,
  delete: <Trash2 className="w-2.5 h-2.5" />,
};

const actionColors = {
  create: 'bg-primary/15 text-primary border-primary/20',
  edit: 'bg-amber-500/15 text-amber-400 border-amber-500/20',
  delete: 'bg-red-500/15 text-red-400 border-red-500/20',
};

// Custom code block renderer: detect mermaid and render via MermaidBlock.
// In react-markdown v10 the `inline` prop is gone — we distinguish inline vs
// fenced blocks by the presence of a `language-*` class (only fenced blocks
// get a language class).
interface CodeProps {
  className?: string;
  children?: React.ReactNode;
}

function CodeBlock({ className, children, ...props }: CodeProps) {
  const match = /language-(\w+)/.exec(className || '');
  const lang = match?.[1];
  const isBlock = Boolean(lang);
  const content = String(children).replace(/\n$/, '');

  if (isBlock && lang === 'mermaid') {
    return <MermaidBlock code={content} />;
  }

  if (!isBlock) {
    return (
      <code className="bg-white/8 px-1.5 py-0.5 rounded text-[0.85em] font-mono text-primary" {...props}>
        {children}
      </code>
    );
  }

  return (
    <code className={className} {...props}>
      {children}
    </code>
  );
}

// Render our own <pre> wrapper so block code gets a nicer chrome without
// wrapping inline code in a <pre>.
function PreBlock({ children }: { children?: React.ReactNode }) {
  // Try to peek at the code child to find a language label.
  let lang: string | undefined;
  React.Children.forEach(children, (child) => {
    if (React.isValidElement(child)) {
      const props = child.props as { className?: string };
      const m = /language-(\w+)/.exec(props.className || '');
      if (m) lang = m[1];
    }
  });

  // Mermaid block already renders its own container via CodeBlock — bypass the chrome
  // by checking if the only child is a mermaid block (lang === 'mermaid').
  if (lang === 'mermaid') {
    return <>{children}</>;
  }

  return (
    <div className="code-block my-3">
      {lang && (
        <div className="code-block-header">
          <span>{lang}</span>
        </div>
      )}
      <pre>{children}</pre>
    </div>
  );
}

// Custom blockquote renderer: colorize based on first word
function Blockquote({ children }: { children?: React.ReactNode }) {
  const text = React.Children.toArray(children)
    .map((c) => {
      if (typeof c === 'string') return c;
      if (React.isValidElement(c)) {
        const props = c.props as { children?: React.ReactNode };
        return React.Children.toArray(props.children || '').join('');
      }
      return '';
    })
    .join('')
    .trim()
    .toLowerCase();
  let tone: 'important' | 'note' | 'warn' | 'default' = 'default';
  if (text.startsWith('**important')) tone = 'important';
  else if (text.startsWith('**note')) tone = 'note';
  else if (text.startsWith('**updated')) tone = 'note';
  else if (text.startsWith('**warn') || text.startsWith('**warning')) tone = 'warn';

  const toneStyles = {
    important: 'bg-purple-500/10 border-purple-500/20 text-foreground',
    note: 'bg-blue-500/10 border-blue-500/20 text-foreground',
    warn: 'bg-amber-500/10 border-amber-500/20 text-foreground',
    default: 'bg-muted/40 border-border text-foreground',
  };
  const icons = {
    important: <AlertTriangle className="w-3.5 h-3.5 text-purple-400 shrink-0 mt-0.5" />,
    note: <Info className="w-3.5 h-3.5 text-blue-400 shrink-0 mt-0.5" />,
    warn: <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />,
    default: <Info className="w-3.5 h-3.5 text-muted-foreground shrink-0 mt-0.5" />,
  };

  return (
    <div className={`flex items-start gap-2 border rounded-lg p-3 my-3 ${toneStyles[tone]}`}>
      {icons[tone]}
      <div className="text-sm [&>p]:m-0 [&>p]:leading-relaxed">{children}</div>
    </div>
  );
}

export function PlanViewer({
  plan, steps, comments, onAddComment, onRemoveComment,
  onReviewPlan, onExecutePlan, onClose, isUpdating,
}: PlanViewerProps) {
  const [commentsOpen, setCommentsOpen] = useState(true);

  const completedCount = steps.filter((s) => s.status === 'completed').length;
  const progress = steps.length > 0 ? (completedCount / steps.length) * 100 : 0;
  const pendingComments = comments.filter((c) => c.status !== 'resolved');

  const markdownComponents = useMemo(
    () => ({
      code: CodeBlock as unknown as React.FC,
      pre: PreBlock as unknown as React.FC,
      blockquote: Blockquote as unknown as React.FC,
      h1: ({ children }: { children?: React.ReactNode }) => (
        <h1 className="text-2xl font-bold text-foreground mt-6 mb-3 pb-2 border-b border-border">{children}</h1>
      ),
      h2: ({ children }: { children?: React.ReactNode }) => (
        <h2 className="text-xl font-semibold text-foreground mt-6 mb-2">{children}</h2>
      ),
      h3: ({ children }: { children?: React.ReactNode }) => (
        <h3 className="text-lg font-semibold text-foreground mt-4 mb-2">{children}</h3>
      ),
      p: ({ children }: { children?: React.ReactNode }) => (
        <p className="text-sm text-foreground/90 leading-relaxed my-2">{children}</p>
      ),
      ul: ({ children }: { children?: React.ReactNode }) => (
        <ul className="text-sm text-foreground/90 my-2 space-y-1 pl-5 list-disc marker:text-primary/60">
          {children}
        </ul>
      ),
      ol: ({ children }: { children?: React.ReactNode }) => (
        <ol className="text-sm text-foreground/90 my-2 space-y-1 pl-5 list-decimal marker:text-primary/60">
          {children}
        </ol>
      ),
      li: ({ children }: { children?: React.ReactNode }) => (
        <li className="leading-relaxed">{children}</li>
      ),
      strong: ({ children }: { children?: React.ReactNode }) => (
        <strong className="font-semibold text-foreground">{children}</strong>
      ),
      a: ({ children, href }: { children?: React.ReactNode; href?: string }) => (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="text-primary hover:text-primary/80 underline underline-offset-2"
        >
          {children}
        </a>
      ),
    }),
    []
  );

  return (
    <div className="flex flex-col h-full bg-background relative">
      {/* Plan Header Bar */}
      <div className="border-b border-border bg-card/50 backdrop-blur-sm shrink-0">
        <div className="max-w-5xl mx-auto px-6 py-3 flex items-center gap-3">
          <FilePen className="w-4 h-4 text-primary" />
          <span className="text-sm font-semibold truncate">{plan.title}</span>
          <span className="text-xs text-muted-foreground shrink-0">
            {completedCount}/{steps.length} steps
          </span>
          <div className="flex-1" />
          <Button
            variant="outline"
            size="sm"
            className="h-7 text-xs rounded-lg gap-1.5"
            onClick={() => setCommentsOpen((o) => !o)}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            Comments
            {comments.length > 0 && (
              <Badge className="text-[9px] h-4 px-1 ml-0.5 bg-amber-500/15 text-amber-400 border-amber-500/20">
                {comments.length}
              </Badge>
            )}
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-7 text-xs rounded-lg gap-1.5 disabled:opacity-40"
            onClick={onReviewPlan}
            disabled={pendingComments.length === 0 || isUpdating}
          >
            <Eye className="w-3.5 h-3.5" /> Review
          </Button>
          <Button
            size="sm"
            className="h-7 text-xs rounded-lg gap-1.5 bg-primary hover:bg-primary/90 text-primary-foreground"
            onClick={onExecutePlan}
            disabled={isUpdating}
          >
            <Play className="w-3.5 h-3.5" /> Execute Plan
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="w-7 h-7 rounded-lg shrink-0"
            onClick={onClose}
          >
            <X className="w-3.5 h-3.5" />
          </Button>
        </div>
        <div className="w-full h-0.5 bg-muted/40">
          <div
            className="h-full bg-gradient-to-r from-primary to-primary/70 transition-all duration-500"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      {/* Body: markdown document + right comments rail */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Document */}
        <div className="flex-1 min-h-0 overflow-y-auto agora-scroll">
          <div className={`max-w-3xl mx-auto px-8 py-6 transition-opacity ${isUpdating ? 'opacity-50' : ''}`}>
            {isUpdating && (
              <div className="sticky top-0 z-10 -mx-4 px-4 mb-4">
                <div className="flex items-center gap-2 bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2">
                  <Loader2 className="w-3.5 h-3.5 text-amber-400 animate-spin" />
                  <span className="text-xs text-foreground">Updating plan based on your comments…</span>
                </div>
              </div>
            )}

            <SelectionCommentator
              comments={comments}
              onAddComment={onAddComment}
              onRemoveComment={onRemoveComment}
            >
              <article className="plan-markdown">
                <ReactMarkdown
                  remarkPlugins={[remarkGfm]}
                  rehypePlugins={[rehypeRaw]}
                  components={markdownComponents}
                >
                  {plan.markdown}
                </ReactMarkdown>
              </article>
            </SelectionCommentator>

            {/* Step status cards at the bottom */}
            <div className="mt-8 pt-6 border-t border-border">
              <h3 className="text-sm font-semibold text-foreground mb-3 flex items-center gap-2">
                <ChevronRight className="w-4 h-4 text-primary" />
                Execution progress
              </h3>
              <div className="space-y-2">
                {steps.map((step) => {
                  const statusInfo = statusLabels[step.status];
                  return (
                    <motion.div
                      key={step.id}
                      layout
                      className={`border rounded-lg px-3 py-2 flex items-center gap-3 transition-all ${
                        step.status === 'in-progress'
                          ? 'border-amber-500/30 bg-amber-500/5'
                          : step.status === 'completed'
                          ? 'border-primary/20 bg-primary/5'
                          : 'border-border bg-card/50'
                      }`}
                    >
                      <div
                        className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                          step.status === 'completed'
                            ? 'bg-primary/20 text-primary'
                            : step.status === 'in-progress'
                            ? 'bg-amber-500/20 text-amber-400'
                            : 'bg-muted text-muted-foreground'
                        }`}
                      >
                        {step.number}
                      </div>
                      <StepStatusIcon status={step.status} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm text-foreground truncate">{step.title}</span>
                          {step.files?.map((f) => (
                            <Badge
                              key={f.path}
                              variant="outline"
                              className={`text-[9px] h-4 px-1 gap-0.5 font-mono ${actionColors[f.action]}`}
                            >
                              {actionIcons[f.action]}
                              {f.path}
                            </Badge>
                          ))}
                        </div>
                      </div>
                      <Badge className={`text-xs h-4 px-1.5 border shrink-0 ${statusInfo.color}`}>
                        {statusInfo.text}
                      </Badge>
                    </motion.div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Comments rail */}
        <AnimatePresence initial={false}>
          {commentsOpen && (
            <motion.aside
              initial={{ x: 320, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: 320, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="w-80 shrink-0 border-l border-border bg-card/30 flex flex-col min-h-0"
            >
              <div className="px-4 py-2.5 border-b border-border flex items-center gap-2">
                <MessageSquare className="w-3.5 h-3.5 text-primary" />
                <span className="text-xs font-semibold">Comments</span>
                <span className="text-xs text-muted-foreground">({comments.length})</span>
                <div className="flex-1" />
                <button
                  className="w-5 h-5 rounded flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-accent"
                  onClick={() => setCommentsOpen(false)}
                >
                  <ChevronRight className="w-3 h-3" />
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto agora-scroll p-3 space-y-2">
                {comments.length === 0 ? (
                  <div className="text-center py-10 px-4">
                    <MessageSquare className="w-8 h-8 text-muted-foreground/30 mx-auto mb-3" />
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      Select any text in the plan to add an inline comment. The AI will update the plan based on your
                      feedback.
                    </p>
                  </div>
                ) : (
                  comments.map((c) => (
                    <motion.div
                      key={c.id}
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      className={`rounded-lg border p-2.5 ${
                        c.status === 'resolved'
                          ? 'bg-primary/5 border-primary/15'
                          : 'bg-amber-500/5 border-amber-500/15'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 mb-1.5">
                        <div
                          className={`w-1.5 h-1.5 rounded-full ${
                            c.status === 'resolved' ? 'bg-primary' : 'bg-amber-400'
                          }`}
                        />
                        <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                          {c.status === 'resolved' ? 'Resolved' : 'Pending'}
                        </span>
                        <div className="flex-1" />
                        {c.id && onRemoveComment && (
                          <button
                            className="w-4 h-4 rounded flex items-center justify-center text-muted-foreground hover:text-destructive"
                            onClick={() => onRemoveComment(c.id!)}
                          >
                            <X className="w-2.5 h-2.5" />
                          </button>
                        )}
                      </div>
                      {c.selectedText && (
                        <div className="text-xs text-primary/80 font-mono italic border-l-2 border-primary/30 pl-2 mb-1.5 line-clamp-2">
                          &quot;{c.selectedText}&quot;
                        </div>
                      )}
                      <p className="text-xs text-foreground/90 leading-relaxed">{c.text}</p>
                    </motion.div>
                  ))
                )}
              </div>
              {pendingComments.length > 0 && (
                <div className="px-3 py-2.5 border-t border-border">
                  <Button
                    size="sm"
                    className="w-full h-8 text-xs rounded-lg gap-1.5 bg-amber-600 hover:bg-amber-500 text-white"
                    onClick={onReviewPlan}
                    disabled={isUpdating}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Review plan with {pendingComments.length} comment{pendingComments.length === 1 ? '' : 's'}
                  </Button>
                </div>
              )}
            </motion.aside>
          )}
        </AnimatePresence>

        {/* Collapsed rail toggle */}
        {!commentsOpen && (
          <button
            className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-16 rounded-l-lg border border-r-0 border-border bg-card/80 backdrop-blur-sm flex items-center justify-center hover:bg-accent transition-colors"
            onClick={() => setCommentsOpen(true)}
          >
            <ChevronLeft className="w-3.5 h-3.5 text-muted-foreground" />
          </button>
        )}
      </div>
    </div>
  );
}
