import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUp,
  AtSign,
  KeyRound,
  Sparkles,
  X,
  Hammer,
  Eye,
  Loader2,
  ArrowRight,
} from "lucide-react";
import { useAppStore } from "../../stores/appStore";
import { cx, basename } from "../../lib/utils";
import { MessageBubble } from "./MessageBubble";
import { MentionMenu, useMentionSearch } from "./MentionMenu";

export function ChatPanel() {
  const messages = useAppStore((s) => s.messages);
  const input = useAppStore((s) => s.input);
  const setInput = useAppStore((s) => s.setInput);
  const isLoading = useAppStore((s) => s.isLoading);
  const mode = useAppStore((s) => s.mode);
  const setMode = useAppStore((s) => s.setMode);
  const toggleMode = useAppStore((s) => s.toggleMode);
  const apiKey = useAppStore((s) => s.apiKey);
  const setApiKey = useAppStore((s) => s.setApiKey);
  const attachedFiles = useAppStore((s) => s.attachedFiles);
  const attachFile = useAppStore((s) => s.attachFile);
  const removeAttachedFile = useAppStore((s) => s.removeAttachedFile);
  const sendMessage = useAppStore((s) => s.sendMessage);
  const focusInputRequest = useAppStore((s) => s.focusInputRequest);

  const [apiKeyDraft, setApiKeyDraft] = useState(apiKey);
  const [mentionActive, setMentionActive] = useState(false);
  const [mentionQuery, setMentionQuery] = useState("");
  const [mentionIndex, setMentionIndex] = useState(0);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const mentionResults = useMentionSearch(mentionQuery, mentionActive);

  // Auto-scroll to bottom on new content.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [messages]);

  // Auto-resize textarea
  useEffect(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = Math.min(ta.scrollHeight, 220) + "px";
  }, [input]);

  // External focus request (Ctrl+/ or command palette).
  useEffect(() => {
    if (focusInputRequest === 0) return;
    textareaRef.current?.focus();
  }, [focusInputRequest]);

  const hasApiKey = !!apiKey;

  const canSend = useMemo(
    () => hasApiKey && input.trim().length > 0 && !isLoading,
    [hasApiKey, input, isLoading]
  );

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value;
    const cursor = e.target.selectionStart;
    setInput(value);
    updateMentionState(value, cursor);
  };

  const updateMentionState = (value: string, cursor: number) => {
    const before = value.slice(0, cursor);
    const at = before.lastIndexOf("@");
    if (at === -1) {
      setMentionActive(false);
      return;
    }
    const charBefore = at === 0 ? " " : before[at - 1];
    const afterAt = before.slice(at + 1);
    if (!/^[\w\-./]*$/.test(afterAt) || (charBefore !== " " && charBefore !== "\n" && at !== 0)) {
      setMentionActive(false);
      return;
    }
    setMentionQuery(afterAt.toLowerCase());
    setMentionIndex(0);
    setMentionActive(true);
  };

  const handleMentionSelect = async (item: { name: string; path: string; is_directory: boolean }) => {
    const ta = textareaRef.current;
    if (!ta) return;
    const cursor = ta.selectionStart;
    const before = input.slice(0, cursor);
    const at = before.lastIndexOf("@");
    if (at === -1) return;

    // Strip the "@partial" token from the text — the file becomes a pill
    // above the textarea, so we don't want duplicate text in the prompt.
    // Collapse any whitespace that would become a double-space after removal.
    const leftRaw = input.slice(0, at);
    const right = input.slice(cursor);
    let left = leftRaw;
    let merged = left + right;
    // If removing leaves two adjacent spaces at the boundary, trim one.
    if (left.endsWith(" ") && right.startsWith(" ")) {
      merged = left + right.slice(1);
    }
    // If the mention was the only content, end up with empty string.
    setInput(merged);
    setMentionActive(false);

    if (!item.is_directory) {
      await attachFile(item.path);
    }

    setTimeout(() => {
      ta.focus();
      const newPos = left.length;
      ta.setSelectionRange(newPos, newPos);
    }, 0);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (mentionActive && mentionResults.length > 0) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setMentionIndex((i) => (i + 1) % mentionResults.length);
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setMentionIndex(
          (i) => (i - 1 + mentionResults.length) % mentionResults.length
        );
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        handleMentionSelect(mentionResults[mentionIndex]);
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        setMentionActive(false);
        return;
      }
    }

    if (e.key === "Tab" && !e.shiftKey) {
      e.preventDefault();
      toggleMode();
      return;
    }

    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (canSend) sendMessage();
    }
  };

  return (
    // Root of the chat column.
    // Critical: flex-col + min-h-0 so the internal scroll container can size.
    <div className="flex-1 min-w-0 min-h-0 flex flex-col bg-[var(--color-bg)]">
      {/* Scrollable message list. min-h-0 allows flex child to shrink. */}
      <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto">
        {messages.length === 0 ? (
          <EmptyState hasApiKey={hasApiKey} mode={mode} />
        ) : (
          <div>
            {messages.map((m) => (
              <MessageBubble key={m.id} message={m} />
            ))}
            <ProceedToBuild />
            <div className="h-6" />
          </div>
        )}
      </div>

      {/* API key gate — placed ABOVE composer. Shares the composer's max-width. */}
      {!hasApiKey && (
        <div className="shrink-0 border-t border-[var(--color-border)] bg-[var(--color-bg-panel)]">
          <div className="max-w-3xl w-full mx-auto px-6 py-4">
            <div className="flex items-center gap-2 mb-2 text-[13px] text-white/80">
              <KeyRound size={14} className="text-amber-400 shrink-0" />
              <span className="font-medium">Add your OpenAI API key</span>
            </div>
            <div className="flex items-center gap-2 w-full">
              <input
                type="password"
                placeholder="sk-..."
                value={apiKeyDraft}
                onChange={(e) => setApiKeyDraft(e.target.value)}
                className="flex-1 min-w-0 bg-[var(--color-bg-elev)] border border-[var(--color-border)] focus:border-[var(--color-accent)] outline-none rounded-md px-3 py-2 text-[13px] font-mono text-white"
              />
              <button
                onClick={() => setApiKey(apiKeyDraft)}
                disabled={!apiKeyDraft}
                className="shrink-0 whitespace-nowrap px-4 py-2 rounded-md bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] text-white text-[12px] font-medium disabled:opacity-50"
              >
                Save
              </button>
            </div>
            <div className="text-[11px] text-white/40 mt-2">
              Stored locally in this app. Never sent anywhere except directly to OpenAI.
            </div>
          </div>
        </div>
      )}

      {/* Composer — unified Cursor-style card */}
      <div className="shrink-0 bg-[var(--color-bg)]">
        <div className="max-w-3xl w-full mx-auto px-6 pt-3 pb-4">
          <div
            className={cx(
              "relative rounded-xl border bg-[var(--color-bg-elev)] transition-colors",
              "border-[var(--color-border)] focus-within:border-[var(--color-border-strong)]",
              !hasApiKey && "opacity-60"
            )}
          >
            {/* Attached file pills header (only when files attached) */}
            {attachedFiles.length > 0 && (
              <div className="flex flex-wrap gap-1.5 px-3 pt-3">
                {attachedFiles.map((f) => (
                  <span
                    key={f.path}
                    className="inline-flex items-center gap-1 text-[11px] pl-2 pr-1 py-0.5 rounded-md bg-[#4a9eff]/10 text-[#4a9eff] border border-[#4a9eff]/25 whitespace-nowrap"
                    title={f.path}
                  >
                    <AtSign size={10} className="shrink-0" />
                    <span className="truncate max-w-[160px]">{basename(f.path)}</span>
                    <button
                      className="p-0.5 rounded hover:bg-[#4a9eff]/20 shrink-0"
                      onClick={() => removeAttachedFile(f.path)}
                      aria-label="Remove"
                    >
                      <X size={11} />
                    </button>
                  </span>
                ))}
              </div>
            )}

            {/* Textarea body. No own border/bg — the card provides them. */}
            {mentionActive && (
              <MentionMenu
                items={mentionResults}
                activeIndex={mentionIndex}
                onSelect={handleMentionSelect}
                onHover={setMentionIndex}
              />
            )}
            <textarea
              ref={textareaRef}
              rows={1}
              value={input}
              onChange={handleChange}
              onKeyDown={handleKeyDown}
              placeholder={
                hasApiKey
                  ? mode === "build"
                    ? "Ask Agora to build, edit, or run commands… (@ to reference files)"
                    : "Ask Agora to plan or explore… (@ to reference files)"
                  : "Add an API key to start…"
              }
              disabled={!hasApiKey || isLoading}
              className="block w-full resize-none outline-none bg-transparent px-4 pt-3 pb-2 text-[14px] leading-[1.55] text-white placeholder:text-white/30 disabled:cursor-not-allowed"
              style={{ minHeight: 44, maxHeight: 240 }}
            />

            {/* Toolbar row — INSIDE the card */}
            <div className="flex items-center justify-between gap-2 px-2 pb-2 pt-0.5">
              <div className="flex items-center gap-1 min-w-0">
                <ModeSwitcher mode={mode} setMode={setMode} />
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <IconButton
                  label="Reference a file"
                  onClick={() => {
                    const ta = textareaRef.current;
                    if (!ta) return;
                    const pos = ta.selectionStart ?? input.length;
                    // Ensure there's a space (or start of input/line) before
                    // the `@` so our mention detector recognizes it.
                    const charBefore = pos > 0 ? input[pos - 1] : "";
                    const needsSpace =
                      pos > 0 && charBefore !== " " && charBefore !== "\n";
                    const insert = needsSpace ? " @" : "@";
                    const next = input.slice(0, pos) + insert + input.slice(pos);
                    setInput(next);
                    const newPos = pos + insert.length;
                    // Open the mention menu immediately, with an empty query
                    // so the user just sees all files.
                    setMentionQuery("");
                    setMentionIndex(0);
                    setMentionActive(true);
                    setTimeout(() => {
                      ta.focus();
                      ta.setSelectionRange(newPos, newPos);
                    }, 0);
                  }}
                  disabled={!hasApiKey}
                >
                  <AtSign size={14} />
                </IconButton>

                <button
                  onClick={() => sendMessage()}
                  disabled={!canSend}
                  aria-label="Send message"
                  className={cx(
                    "ml-0.5 shrink-0 h-7 w-7 flex items-center justify-center rounded-md transition-colors",
                    canSend
                      ? "bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] text-white"
                      : "bg-white/[0.06] text-white/30 cursor-not-allowed"
                  )}
                >
                  {isLoading ? (
                    <Loader2 size={13} className="animate-spin" />
                  ) : (
                    <ArrowUp size={13} strokeWidth={2.5} />
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Tiny hint row under the card, Cursor-style. */}
          <div className="mt-2 text-center text-[11px] text-white/30 select-none">
            <kbd className="font-mono text-white/45">Tab</kbd> switch mode
            <span className="mx-2 text-white/15">·</span>
            <kbd className="font-mono text-white/45">@</kbd> reference file
            <span className="mx-2 text-white/15">·</span>
            <kbd className="font-mono text-white/45">Enter</kbd> send
            <span className="mx-2 text-white/15">·</span>
            <kbd className="font-mono text-white/45">Shift</kbd>+
            <kbd className="font-mono text-white/45">Enter</kbd> new line
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Shown at the end of the conversation when the agent is in Plan mode and the
 * last message is a finished assistant reply with substantive content.
 *
 * Clicking switches to Build mode and seeds a follow-up message telling the
 * agent to execute the plan it just produced.
 */
function ProceedToBuild() {
  const mode = useAppStore((s) => s.mode);
  const messages = useAppStore((s) => s.messages);
  const isLoading = useAppStore((s) => s.isLoading);
  const setMode = useAppStore((s) => s.setMode);
  const setInput = useAppStore((s) => s.setInput);
  const sendMessage = useAppStore((s) => s.sendMessage);

  if (mode !== "plan") return null;
  if (isLoading) return null;

  const last = messages[messages.length - 1];
  if (!last || last.role !== "assistant") return null;
  if (last.isStreaming) return null;
  if (last.error) return null;
  // Require a real plan: at least some prose.
  if (!last.content || last.content.trim().length < 40) return null;

  const onProceed = async () => {
    setMode("build");
    const seed =
      "Proceed with the plan above. Apply the changes step by step, using the available tools, and tell me about each edit as you make it.";
    setInput(seed);
    // Fire-and-forget; sendMessage reads from store state.
    queueMicrotask(() => {
      sendMessage().catch(() => {});
    });
  };

  return (
    <div className="border-b border-[var(--color-border)]/40">
      <div className="max-w-3xl w-full mx-auto px-6 py-4 flex items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="text-[11.5px] text-white/55 leading-snug">
            Happy with the plan? Switch to <span className="text-amber-200 font-medium">Build</span>{" "}
            and Agora will execute it, step by step.
          </div>
        </div>
        <button
          onClick={onProceed}
          className="shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 h-8 px-3 rounded-md bg-amber-500 hover:bg-amber-400 text-[#1a1505] text-[12px] font-semibold shadow-sm"
        >
          <Hammer size={12} />
          Proceed to Build
          <ArrowRight size={12} />
        </button>
      </div>
    </div>
  );
}

function IconButton({
  children,
  onClick,
  label,
  disabled,
}: {
  children: React.ReactNode;
  onClick: () => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className="shrink-0 h-7 w-7 flex items-center justify-center rounded-md text-white/55 hover:text-white hover:bg-white/[0.06] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
    >
      {children}
    </button>
  );
}

function ModeSwitcher({
  mode,
  setMode,
}: {
  mode: "plan" | "build";
  setMode: (m: "plan" | "build") => void;
}) {
  return (
    <div
      role="tablist"
      aria-label="Mode"
      className="shrink-0 flex items-center gap-0.5 h-7 p-0.5 rounded-md bg-white/[0.04] border border-[var(--color-border)] whitespace-nowrap"
    >
      <ModeButton
        active={mode === "plan"}
        onClick={() => setMode("plan")}
        icon={<Eye size={11} />}
        label="Plan"
      />
      <ModeButton
        active={mode === "build"}
        onClick={() => setMode("build")}
        icon={<Hammer size={11} />}
        label="Build"
      />
    </div>
  );
}

function ModeButton({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={cx(
        "shrink-0 whitespace-nowrap inline-flex items-center gap-1 h-6 px-2 rounded text-[11.5px] font-medium transition-colors",
        active
          ? "bg-[var(--color-bg-elev)] text-white shadow-sm"
          : "text-white/55 hover:text-white hover:bg-white/[0.04]"
      )}
    >
      <span className="shrink-0">{icon}</span>
      <span>{label}</span>
    </button>
  );
}

function EmptyState({ hasApiKey, mode }: { hasApiKey: boolean; mode: "plan" | "build" }) {
  return (
    <div className="h-full w-full flex items-center justify-center p-8">
      <div className="flex flex-col items-center text-center max-w-xl w-full">
        {/* Hero icon — forced block, forced center via flex */}
        <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#4a9eff] to-[#1e6fd9] flex items-center justify-center shadow-lg shadow-[#4a9eff]/25 mb-6">
          <Sparkles size={26} className="text-white" />
        </div>

        <h1 className="text-[24px] font-semibold text-white mb-3 tracking-tight leading-tight">
          Welcome to Agora
        </h1>

        <p className="text-[14px] text-white/65 mb-8 max-w-md leading-[1.6]">
          Your open-source agentic coding partner. Ask questions, plan changes, or hand it a
          task — then accept or reject every edit.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left mb-6 w-full">
          <HintCard
            icon={<Eye size={15} className="text-[#4a9eff]" />}
            title="Plan mode"
            body="Read-only exploration. Great for understanding a codebase."
            active={mode === "plan"}
          />
          <HintCard
            icon={<Hammer size={15} className="text-amber-300" />}
            title="Build mode"
            body="Read, write and edit files. Every change is reviewable."
            active={mode === "build"}
          />
        </div>

        <div className="text-[12px] text-white/45 leading-relaxed">
          Press <kbd className="font-mono text-white/60">Tab</kbd> to switch modes · Type{" "}
          <kbd className="font-mono text-white/60">@</kbd> to reference files
          {!hasApiKey && " · Start by entering your API key below"}
        </div>
      </div>
    </div>
  );
}

function HintCard({
  icon,
  title,
  body,
  active,
}: {
  icon: React.ReactNode;
  title: string;
  body: string;
  active?: boolean;
}) {
  return (
    <div
      className={cx(
        "rounded-lg border px-4 py-3 transition-colors",
        active
          ? "border-[var(--color-accent)]/40 bg-[var(--color-accent)]/[0.06]"
          : "border-[var(--color-border)] bg-[var(--color-bg-elev)]"
      )}
    >
      <div className="flex items-center gap-2 mb-1.5">
        {icon}
        <span className="text-[12.5px] font-semibold text-white/90">{title}</span>
      </div>
      <div className="text-[11.5px] text-white/55 leading-[1.55]">{body}</div>
    </div>
  );
}
