'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowDown } from 'lucide-react';
import { ChatMessage as ChatMessageType, PlanReference, BuildSummaryReference } from '@/lib/types';
import { ChatMessageComponent } from './ChatMessage';
import { fadeUp } from '@/lib/motion';

interface ChatTimelineProps {
  messages: ChatMessageType[];
  /** True while any assistant message is streaming — drives jump-to-latest chip. */
  isStreaming?: boolean;
  /** When true, forces a scroll-to-bottom on the next render. Used when switching back to the chat tab from a file tab. */
  shouldScrollToBottom?: boolean;
  /** Callback after shouldScrollToBottom has been consumed. */
  onScrolledToBottom?: () => void;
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
  onSuggestionClick?: (suggestion: string) => void;
  onRegenerate?: (assistantMessageId: string) => void;
  onForkFromMessage?: (messageId: string) => void;
}

export function ChatTimeline({
  messages,
  isStreaming = false,
  shouldScrollToBottom = false,
  onScrolledToBottom,
  expandedDiffs,
  onToggleDiff,
  onApproveCommand,
  onDenyCommand,
  onOpenPlan,
  onOpenBuildSummary,
  onAnswerQuestion,
  onSubmitClarification,
  onAcceptFile,
  onRejectFile,
  onSuggestionClick,
  onRegenerate,
  onForkFromMessage,
}: ChatTimelineProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const stickToBottomRef = useRef(true);
  const [isAtBottom, setIsAtBottom] = useState(true);
  const [hasNewWhileScrolled, setHasNewWhileScrolled] = useState(false);
  const lastMsgSigRef = useRef<string>('');
  const isUserScrollingRef = useRef(false);

  /** Scroll the container to the very bottom. */
  const scrollDown = useCallback((behavior: ScrollBehavior = 'smooth') => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
  }, []);

  /** Check if we're near the bottom of the scroll container. */
  const checkIsNearBottom = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return true;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    return distance < 80;
  }, []);

  // Track scroll position to detect if user has scrolled up
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    let scrollTimeout: ReturnType<typeof setTimeout>;

    const onScroll = () => {
      // Debounce: mark that user might be scrolling
      isUserScrollingRef.current = true;
      clearTimeout(scrollTimeout);

      scrollTimeout = setTimeout(() => {
        isUserScrollingRef.current = false;
        const nearBottom = checkIsNearBottom();
        stickToBottomRef.current = nearBottom;
        setIsAtBottom(nearBottom);
        if (nearBottom) setHasNewWhileScrolled(false);
      }, 50);
    };

    el.addEventListener('scroll', onScroll, { passive: true });

    // On mount, scroll to bottom if there are messages
    if (messages.length > 0) {
      // Use double rAF to ensure DOM has rendered
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          scrollDown('auto');
          stickToBottomRef.current = true;
          setIsAtBottom(true);
        });
      });
    }

    return () => {
      el.removeEventListener('scroll', onScroll);
      clearTimeout(scrollTimeout);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // When switching back to the chat tab from a file tab, scroll to bottom
  useEffect(() => {
    if (shouldScrollToBottom) {
      // Double rAF ensures the DOM has fully rendered after tab switch
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          stickToBottomRef.current = true;
          setIsAtBottom(true);
          setHasNewWhileScrolled(false);
          scrollDown('smooth');
          onScrolledToBottom?.();
        });
      });
    }
  }, [shouldScrollToBottom, onScrolledToBottom, scrollDown]);

  // New messages while not pinned to bottom → show jump chip
  useEffect(() => {
    const sig = `${messages.length}:${messages[messages.length - 1]?.id ?? ''}:${messages[messages.length - 1]?.content?.length ?? 0}`;
    if (sig === lastMsgSigRef.current) return;
    lastMsgSigRef.current = sig;
    if (stickToBottomRef.current) {
      // Use rAF to ensure new message DOM has rendered before scrolling
      requestAnimationFrame(() => {
        scrollDown('smooth');
      });
    } else {
      setHasNewWhileScrolled(true);
    }
  }, [messages, scrollDown]);

  // Poll for streaming content growth (text appends mutate the same object)
  useEffect(() => {
    if (!messages.some((m) => m.isStreaming)) return;
    const interval = setInterval(() => {
      if (stickToBottomRef.current) scrollDown('auto');
    }, 150);
    return () => clearInterval(interval);
  }, [messages, scrollDown]);

  const scrollToBottom = useCallback(() => {
    stickToBottomRef.current = true;
    setIsAtBottom(true);
    setHasNewWhileScrolled(false);
    scrollDown('smooth');
  }, [scrollDown]);

  const showJumpChip = !isAtBottom && messages.length > 0;

  return (
    <div
      ref={scrollRef}
      className="relative flex-1 min-h-0 overflow-y-auto px-6 agora-scroll"
    >
      <div className="max-w-3xl mx-auto py-6 space-y-6">
        {messages.map((message) => (
          <motion.div
            key={message.id}
            variants={fadeUp}
            initial="hidden"
            animate="visible"
          >
            <ChatMessageComponent
              message={message}
              expandedDiffs={expandedDiffs}
              onToggleDiff={onToggleDiff}
              onApproveCommand={onApproveCommand}
              onDenyCommand={onDenyCommand}
              onOpenPlan={onOpenPlan}
              onOpenBuildSummary={onOpenBuildSummary}
              onAnswerQuestion={onAnswerQuestion}
              onSubmitClarification={onSubmitClarification}
              onAcceptFile={onAcceptFile}
              onRejectFile={onRejectFile}
              onRegenerate={onRegenerate}
              onForkFromMessage={onForkFromMessage}
            />
          </motion.div>
        ))}
        {messages.length === 0 && (
          <motion.div
            variants={fadeUp}
            initial="hidden"
            animate="visible"
            className="flex flex-col items-center justify-center py-28 text-center"
          >
            <div className="w-20 h-20 rounded-3xl bg-gradient-to-br from-primary/20 to-primary/5 border border-primary/20 flex items-center justify-center mb-5">
              <svg width="40" height="40" viewBox="0 0 32 32" fill="none" className="text-primary">
                <path d="M16 4L28 10V22L16 28L4 22V10L16 4Z" stroke="currentColor" strokeWidth="1.5" fill="none" />
                <path d="M16 4V28M4 10L28 22M28 10L4 22" stroke="currentColor" strokeWidth="1" opacity="0.35" />
              </svg>
            </div>
            <h3 className="text-xl font-semibold text-foreground mb-2">Welcome to AgoraAI</h3>
            <p className="text-sm text-muted-foreground max-w-md mb-6">
              Describe what you want to build. I&apos;ll ask a few questions, draft a plan you can review, then execute it with full visibility.
            </p>
            <div className="flex flex-wrap gap-2 justify-center max-w-md mb-4">
              {[
                'Add user authentication with JWT',
                'Set up Stripe checkout',
                'Add dark mode toggle',
                'Build a REST API scaffold',
              ].map((s) => (
                <button
                  key={s}
                  onClick={() => onSuggestionClick?.(s)}
                  className="text-xs px-3 py-1.5 rounded-full bg-muted/40 border border-border text-muted-foreground hover:bg-primary/10 hover:text-primary hover:border-primary/30 transition-colors"
                >
                  {s}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground/60">
              <span className="flex items-center gap-1">
                <kbd className="px-1.5 py-0.5 rounded bg-muted/60 font-mono">@</kbd>
                files
              </span>
              <span className="text-muted-foreground/30">·</span>
              <span className="flex items-center gap-1">
                <kbd className="px-1.5 py-0.5 rounded bg-muted/60 font-mono">/</kbd>
                commands
              </span>
              <span className="text-muted-foreground/30">·</span>
              <span className="flex items-center gap-1">
                <kbd className="px-1.5 py-0.5 rounded bg-muted/60 font-mono">Enter</kbd>
                send
              </span>
            </div>
          </motion.div>
        )}
        <div className="h-4" />
      </div>

      <AnimatePresence>
        {showJumpChip && (
          <motion.button
            type="button"
            initial={{ y: 8, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 8, opacity: 0 }}
            transition={{ duration: 0.15 }}
            onClick={scrollToBottom}
            className="absolute bottom-4 left-1/2 z-10 -translate-x-1/2 flex items-center gap-1.5 px-3 h-7 rounded-full text-xs bg-primary/90 hover:bg-primary text-primary-foreground shadow-lg backdrop-blur-sm"
          >
            <ArrowDown className="w-3 h-3 shrink-0" />
            {hasNewWhileScrolled ? 'New messages' : 'Jump to latest'}
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}
