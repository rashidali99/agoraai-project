'use client';

import React, { useRef, useState, useCallback, useEffect } from 'react';
import {
  ChevronRight, FileX, X, ShieldCheck, ShieldX,
  Pencil, RotateCcw, Code2, MessageSquarePlus,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DiffPreview } from './DiffPreview';
import type { FileDiff, AttachedSnippet } from '@/lib/types';
import { useTheme } from '@/lib/theme';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { motion, AnimatePresence } from 'framer-motion';

// ── Lazy-load all prism styles we use ──
// eslint-disable-next-line @typescript-eslint/no-require-imports
const prismThemes: Record<string, object> = {
  default:        require('react-syntax-highlighter/dist/cjs/styles/prism/vsc-dark-plus').default,
  vscDarkPlus:    require('react-syntax-highlighter/dist/cjs/styles/prism/vsc-dark-plus').default,
  dracula:        require('react-syntax-highlighter/dist/cjs/styles/prism/dracula').default,
  nord:           require('react-syntax-highlighter/dist/cjs/styles/prism/nord').default,
  oneDark:        require('react-syntax-highlighter/dist/cjs/styles/prism/one-dark').default,
  atomDark:       require('react-syntax-highlighter/dist/cjs/styles/prism/atom-dark').default,
  okaidia:        require('react-syntax-highlighter/dist/cjs/styles/prism/okaidia').default,
  solarizedLight: require('react-syntax-highlighter/dist/cjs/styles/prism/solarizedlight').default,
  vs:             require('react-syntax-highlighter/dist/cjs/styles/prism/vs').default,
  materialDark:   require('react-syntax-highlighter/dist/cjs/styles/prism/material-dark').default,
  materialLight:  require('react-syntax-highlighter/dist/cjs/styles/prism/material-light').default,
  synthwave84:    require('react-syntax-highlighter/dist/cjs/styles/prism/synthwave84').default,
  cb:             require('react-syntax-highlighter/dist/cjs/styles/prism/cb').default,
};

// Map Agora theme IDs → prism style key
const AGORA_TO_PRISM: Record<string, string> = {
  moonlight:          'vscDarkPlus',
  light:              'vs',
  monokai:            'okaidia',
  nord:               'nord',
  dracula:            'dracula',
  solarized:          'solarizedLight',
  'tokyo-night':      'vscDarkPlus',
  catppuccin:         'vscDarkPlus',
  'one-dark':         'oneDark',
  gruvbox:            'atomDark',
  'github-dark':      'vscDarkPlus',
  'rose-pine':        'vscDarkPlus',
  kanagawa:           'vscDarkPlus',
  'ayu-dark':         'atomDark',
  horizon:            'atomDark',
  'material-darker':  'materialDark',
  'vitesse-dark':     'oneDark',
  poimandres:         'vscDarkPlus',
  'night-owl':        'vscDarkPlus',
  everforest:         'oneDark',
  outrun:             'synthwave84',
  cobalt2:            'vscDarkPlus',
  'synthwave-84':     'synthwave84',
  'city-lights':      'vscDarkPlus',
  panda:              'vscDarkPlus',
  firewatch:          'atomDark',
  'shades-of-purple': 'vscDarkPlus',
  'emerald-dark':     'oneDark',
  arctic:             'materialLight',
};

// Map file extension → Prism language token
function detectLanguage(filePath: string): string {
  const ext = filePath.split('.').pop()?.toLowerCase() || '';
  const map: Record<string, string> = {
    ts: 'typescript', tsx: 'tsx', js: 'javascript', jsx: 'jsx',
    json: 'json', css: 'css', scss: 'scss', html: 'html',
    md: 'markdown', sh: 'bash', bash: 'bash', py: 'python',
    go: 'go', rs: 'rust', rb: 'ruby', java: 'java', kt: 'kotlin',
    yaml: 'yaml', yml: 'yaml', toml: 'toml', sql: 'sql',
    graphql: 'graphql', gql: 'graphql', env: 'bash', example: 'bash',
  };
  return map[ext] || 'text';
}

interface CodeEditorProps {
  filePath: string;
  content: string;
  originalContent?: string; // the original content before AI changes (for diff)
  diff?: FileDiff; // the diff lines for this file
  fileStatus?: 'added' | 'modified' | 'deleted' | null;
  accepted?: boolean | null; // null=pending, true=accepted, false=rejected
  onAccept?: () => void;
  onReject?: () => void;
  onClose: () => void;
  onAddSnippet?: (snippet: AttachedSnippet) => void;
  /** If set, the editor scrolls to this 1-based line number on mount. */
  initialLine?: number;
}

function StatusIndicator({ status }: { status: 'added' | 'modified' | 'deleted' }) {
  const colorClass =
    status === 'added' ? 'bg-primary' :
    status === 'modified' ? 'bg-amber-400' :
    'bg-red-400';

  const label =
    status === 'added' ? 'Added' :
    status === 'modified' ? 'Modified' :
    'Deleted';

  return (
    <span className="flex items-center gap-1 text-xs">
      <span className={`w-2 h-2 rounded-full ${colorClass}`} />
      <span className="text-muted-foreground">{label}</span>
    </span>
  );
}

/**
 * Line-numbers gutter rendered alongside a <textarea>.
 * The two elements share the same font-size, line-height, padding-top,
 * and vertical scroll offset so the line numbers stay in sync with the
 * text content as the user types or scrolls.
 */
function LineNumbers({ count, scrollTop }: { count: number; scrollTop: number }) {
  return (
    <div
      className="flex flex-col items-end pr-3 pl-3 select-none shrink-0 text-muted-foreground/30"
      style={{
        fontSize: '12px',
        lineHeight: '1.65',
        fontFamily: 'ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, monospace',
        paddingTop: '12px',
        transform: `translateY(-${scrollTop}px)`,
      }}
      aria-hidden="true"
    >
      {Array.from({ length: count }, (_, i) => (
        <div key={i}>{i + 1}</div>
      ))}
    </div>
  );
}

export function CodeEditor({
  filePath,
  content,
  originalContent,
  diff,
  fileStatus = null,
  accepted = null,
  onAccept,
  onReject,
  onClose,
  onAddSnippet,
  initialLine,
}: CodeEditorProps) {
  const fileName = filePath.split('/').pop() || filePath;
  const pathParts = filePath.split('/');

  // ---- Theme-aware syntax style ----
  const { themeId, currentTheme } = useTheme();
  const prismKey = AGORA_TO_PRISM[themeId] ?? (currentTheme?.isDark !== false ? 'vscDarkPlus' : 'vs');
  const syntaxStyle = prismThemes[prismKey] ?? prismThemes.default;
  const language = detectLanguage(filePath);

  // ---- Edit mode state ----
  const [isEditingRaw, setIsEditingRaw] = useState(false);
  const [localEdits, setLocalEdits] = useState<string | null>(null);
  const [scrollTop, setScrollTop] = useState(0);

  // ---- Selection state for "Add to Chat" ----
  const [selectionButton, setSelectionButton] = useState<{ x: number; y: number } | null>(null);
  const [selectedText, setSelectedText] = useState<string>('');
  const codeAreaRef = useRef<HTMLDivElement>(null);

  const handleMouseUp = useCallback(() => {
    if (!onAddSnippet) return;
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.toString().trim()) {
      setSelectionButton(null);
      setSelectedText('');
      return;
    }
    const range = sel.getRangeAt(0);
    if (codeAreaRef.current && !codeAreaRef.current.contains(range.commonAncestorContainer)) {
      setSelectionButton(null);
      setSelectedText('');
      return;
    }
    const rect = range.getBoundingClientRect();
    const containerRect = codeAreaRef.current?.getBoundingClientRect();
    if (!containerRect) return;
    setSelectionButton({
      x: rect.left - containerRect.left + rect.width / 2,
      y: rect.top - containerRect.top - 8,
    });
    setSelectedText(sel.toString());
  }, [onAddSnippet]);

  const handleAddToChat = useCallback(() => {
    if (!selectedText || !onAddSnippet) return;
    const sel = window.getSelection();
    let startLine = 1;
    let endLine = 1;
    if (sel && !sel.isCollapsed && codeAreaRef.current) {
      const range = sel.getRangeAt(0);
      const preRange = document.createRange();
      preRange.setStart(codeAreaRef.current, 0);
      preRange.setEnd(range.startContainer, range.startOffset);
      const preText = preRange.toString();
      startLine = (preText.match(/\n/g) || []).length + 1;
      endLine = startLine + (selectedText.match(/\n/g) || []).length;
      const totalLines = (localEdits ?? content).split('\n').length;
      endLine = Math.min(endLine, totalLines);
    }
    onAddSnippet({
      id: `snip-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      filePath,
      content: selectedText,
      startLine,
      endLine,
    });
    sel?.removeAllRanges();
    setSelectionButton(null);
    setSelectedText('');
  }, [selectedText, onAddSnippet, filePath, localEdits, content]);

  useEffect(() => {
    const onMouseDown = (e: MouseEvent) => {
      const btn = document.getElementById('agora-add-to-chat-btn');
      if (btn && btn.contains(e.target as Node)) return;
      setSelectionButton(null);
      setSelectedText('');
    };
    document.addEventListener('mousedown', onMouseDown);
    return () => document.removeEventListener('mousedown', onMouseDown);
  }, []);

  // ---- Scroll to initial line ----
  useEffect(() => {
    if (!initialLine || initialLine <= 1) return;
    // Approximate line height matches the SyntaxHighlighter style: 12px font, 1.65 line-height
    const LINE_HEIGHT = 12 * 1.65;
    const offset = (initialLine - 1) * LINE_HEIGHT;
    const el = codeAreaRef.current;
    if (!el) return;
    // Find the scrollable child (the overflow-auto div wrapping SyntaxHighlighter)
    const scrollable = el.querySelector('.overflow-auto') as HTMLElement | null;
    if (scrollable) {
      scrollable.scrollTop = Math.max(0, offset - scrollable.clientHeight / 3);
    }
  }, [initialLine, filePath]);

  // Track the previous `accepted` value so we can clear local edits when
  // the accept/reject decision changes. This is the React-recommended
  // pattern for "adjusting state when a prop changes" — see
  // https://react.dev/learn/you-might-not-need-an-effect#adjusting-some-state-when-a-prop-changes
  const [prevAccepted, setPrevAccepted] = useState(accepted);
  if (prevAccepted !== accepted) {
    setPrevAccepted(accepted);
    setLocalEdits(null);
  }

  // Also reset local edits when the content prop changes and user hasn't
  // made any local edits yet (localEdits is already null).
  const [prevContent, setPrevContent] = useState(content);
  if (prevContent !== content && localEdits === null) {
    setPrevContent(content);
    // No need to set anything — the derived value will update automatically
  } else if (prevContent !== content) {
    setPrevContent(content);
  }

  // Derive the content shown in the textarea.
  // Priority: localEdits → (rejected ? originalContent : content)
  const baseContent = accepted === false && originalContent !== undefined ? originalContent : content;
  const editContent = localEdits !== null ? localEdits : baseContent;
  const isUserModified = localEdits !== null && localEdits !== baseContent;

  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const handleScroll = (e: React.UIEvent<HTMLTextAreaElement>) => {
    setScrollTop(e.currentTarget.scrollTop);
  };

  // Handle Tab key in textarea to insert spaces instead of changing focus
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const textarea = e.currentTarget;
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const current = localEdits !== null ? localEdits : baseContent;
      const newValue = current.substring(0, start) + '  ' + current.substring(end);
      setLocalEdits(newValue);
      // Restore cursor position after React re-render
      requestAnimationFrame(() => {
        textarea.selectionStart = textarea.selectionEnd = start + 2;
      });
    }
  };

  // ---- Determine display mode ----
  // Show diff mode when:
  //   • diff lines are available, AND
  //   • the file is pending review (accepted === null), AND
  //   • the file status is 'added' or 'modified'
  const showDiffMode =
    diff &&
    diff.lines.length > 0 &&
    accepted === null &&
    (fileStatus === 'added' || fileStatus === 'modified');

  // ---- Empty state (file not found) ----
  if (!content) {
    return (
      <div className="flex flex-col h-full">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-2 border-b border-border bg-card/50">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <FileX className="w-4 h-4" />
            <span className="font-mono">{fileName}</span>
          </div>
          <Button variant="ghost" size="icon" className="w-6 h-6 rounded-md" onClick={onClose}>
            <X className="w-3.5 h-3.5" />
          </Button>
        </div>
        <div className="flex flex-col items-center justify-center flex-1 text-center p-8">
          <FileX className="w-10 h-10 text-muted-foreground/30 mb-3" />
          <p className="text-sm text-muted-foreground">File not found</p>
          <p className="text-xs text-muted-foreground/70 mt-1 font-mono">{filePath}</p>
        </div>
      </div>
    );
  }

  // ---- Diff mode ----
  if (showDiffMode) {
    return (
      <div className="flex flex-col h-full">
        {/* Header bar */}
        <div className="flex items-center justify-between px-4 py-2 border-b border-border bg-card/50">
          <div className="flex items-center gap-2 min-w-0">
            {/* Breadcrumb */}
            <nav className="flex items-center gap-0.5 text-xs text-muted-foreground min-w-0 overflow-hidden">
              {pathParts.map((part, i) => (
                <React.Fragment key={i}>
                  {i > 0 && <ChevronRight className="w-3 h-3 shrink-0" />}
                  <span className={i === pathParts.length - 1 ? 'text-foreground font-medium truncate' : 'truncate'}>
                    {part}
                  </span>
                </React.Fragment>
              ))}
            </nav>
            {/* Status indicator */}
            {fileStatus && <StatusIndicator status={fileStatus} />}
          </div>
          <Button variant="ghost" size="icon" className="w-6 h-6 rounded-md shrink-0" onClick={onClose}>
            <X className="w-3.5 h-3.5" />
          </Button>
        </div>

        {/* Pending review toolbar */}
        <div className="flex items-center gap-2 px-4 py-2 border-b border-border bg-amber-500/5">
          <div className="flex items-center gap-1.5 flex-1 min-w-0">
            <div className="w-2 h-2 rounded-full bg-amber-400 shrink-0 animate-pulse" />
            <span className="text-xs font-medium text-amber-400 truncate">Changes pending review</span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-xs px-2.5 text-red-400 hover:text-red-300 hover:bg-red-500/10 gap-1 rounded-md"
              onClick={onReject}
            >
              <ShieldX className="w-3.5 h-3.5" />
              Reject
            </Button>
            <Button
              size="sm"
              className="h-7 text-xs px-2.5 bg-primary hover:bg-primary/90 text-primary-foreground gap-1 rounded-md"
              onClick={onAccept}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              Accept
            </Button>
          </div>
        </div>

        {/* Diff preview */}
        <div className="flex-1 min-h-0 overflow-auto agora-scroll p-2">
          <DiffPreview lines={diff.lines} maxHeight={Infinity} />
        </div>
      </div>
    );
  }

  // ---- Edit mode ----
  const lineCount = editContent.split('\n').length;

  // Determine the status badge to show in the header
  let headerStatusBadge: React.ReactNode = null;
  if (accepted === true) {
    headerStatusBadge = (
      <span className="flex items-center gap-1 text-xs text-primary">
        <ShieldCheck className="w-3 h-3" />
        Accepted
      </span>
    );
  } else if (accepted === false) {
    headerStatusBadge = (
      <span className="flex items-center gap-1 text-xs text-red-400">
        <ShieldX className="w-3 h-3" />
        Rejected
      </span>
    );
  } else if (isUserModified) {
    headerStatusBadge = (
      <span className="flex items-center gap-1 text-xs text-amber-400">
        <Pencil className="w-3 h-3" />
        Modified
      </span>
    );
  } else if (fileStatus) {
    headerStatusBadge = <StatusIndicator status={fileStatus} />;
  }

  return (
    <div className="flex flex-col h-full">
      {/* Header bar */}
      <div className="flex items-center justify-between px-4 py-2 border-b border-border bg-card/50">
        <div className="flex items-center gap-2 min-w-0">
          {/* Breadcrumb */}
          <nav className="flex items-center gap-0.5 text-xs text-muted-foreground min-w-0 overflow-hidden">
            {pathParts.map((part, i) => (
              <React.Fragment key={i}>
                {i > 0 && <ChevronRight className="w-3 h-3 shrink-0" />}
                <span className={i === pathParts.length - 1 ? 'text-foreground font-medium truncate' : 'truncate'}>
                  {part}
                </span>
              </React.Fragment>
            ))}
          </nav>
          {/* Status indicator */}
          {headerStatusBadge}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {/* Reset button – only when user has modified the content */}
          {isUserModified && (
            <Button
              variant="ghost"
              size="icon"
              className="w-6 h-6 rounded-md text-muted-foreground hover:text-foreground"
              title="Reset to original"
              onClick={() => {
                setLocalEdits(null);
              }}
            >
              <RotateCcw className="w-3 h-3" />
            </Button>
          )}
          {/* Toggle between syntax-highlighted view and raw textarea */}
          <Button
            variant="ghost"
            size="icon"
            className={`w-6 h-6 rounded-md ${isEditingRaw ? 'text-primary' : 'text-muted-foreground hover:text-foreground'}`}
            title={isEditingRaw ? 'Switch to highlighted view' : 'Edit raw code'}
            onClick={() => setIsEditingRaw((v) => !v)}
          >
            <Code2 className="w-3.5 h-3.5" />
          </Button>
          <Button variant="ghost" size="icon" className="w-6 h-6 rounded-md" onClick={onClose}>
            <X className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>

      {/* Code area */}
      <div ref={codeAreaRef} className="relative flex flex-1 min-h-0 bg-muted/20 overflow-hidden" onMouseUp={handleMouseUp}>
        {/* Floating "Add to Chat" button */}
        <AnimatePresence>
          {selectionButton && onAddSnippet && (
            <motion.button
              id="agora-add-to-chat-btn"
              initial={{ opacity: 0, scale: 0.85, y: 4 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.85, y: 4 }}
              transition={{ duration: 0.12 }}
              onClick={handleAddToChat}
              className="absolute z-30 flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-medium shadow-lg -translate-x-1/2 -translate-y-full"
              style={{ left: selectionButton.x, top: selectionButton.y }}
            >
              <MessageSquarePlus className="w-3 h-3" />
              Add to Chat
            </motion.button>
          )}
        </AnimatePresence>
        {isEditingRaw ? (
          <>
            {/* Line numbers gutter (raw edit mode) */}
            <div
              className="overflow-hidden shrink-0 border-r border-border"
              style={{ width: '4.5em' }}
            >
              <LineNumbers count={lineCount} scrollTop={scrollTop} />
            </div>
            {/* Raw textarea */}
            <textarea
              ref={textareaRef}
              value={editContent}
              onChange={(e) => setLocalEdits(e.target.value)}
              onScroll={handleScroll}
              onKeyDown={handleKeyDown}
              spellCheck={false}
              className="flex-1 min-h-0 resize-none bg-transparent text-foreground outline-none agora-scroll"
              style={{
                fontSize: '12px',
                lineHeight: '1.65',
                fontFamily: 'ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, monospace',
                padding: '12px 12px 12px 8px',
                tabSize: 2,
                caretColor: 'var(--primary)',
              }}
              aria-label={`Edit ${filePath}`}
            />
          </>
        ) : (
          /* Syntax-highlighted view */
          <div className="flex-1 min-h-0 overflow-auto agora-scroll">
            <SyntaxHighlighter
              language={language}
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              style={syntaxStyle as any}
              showLineNumbers
              wrapLines
              customStyle={{
                margin: 0,
                padding: '12px 0',
                background: 'transparent',
                fontSize: '12px',
                lineHeight: '1.65',
              }}
              lineNumberStyle={{
                minWidth: '3.5em',
                paddingRight: '1em',
                color: 'var(--muted-foreground)',
                opacity: 0.4,
                userSelect: 'none',
                fontStyle: 'normal',
              }}
              codeTagProps={{
                style: {
                  fontFamily: 'ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, monospace',
                }
              }}
            >
              {editContent}
            </SyntaxHighlighter>
          </div>
        )}
      </div>
    </div>
  );
}
