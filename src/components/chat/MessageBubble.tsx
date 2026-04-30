import { AtSign } from "lucide-react";
import type { Message } from "../../types";
import { cx, basename } from "../../lib/utils";
import { ToolCallBlock } from "./ToolCallBlock";
import { MarkdownMessage } from "./MarkdownMessage";

/**
 * A single turn in the conversation. No avatars — uses a small role label
 * in a left gutter, then content flows full-width in the column. Matches the
 * IDE-ish look of Cursor/opencode rather than a chat-app bubble.
 */
export function MessageBubble({ message }: { message: Message }) {
  const isUser = message.role === "user";
  return (
    <div className="group border-b border-[var(--color-border)]/40 animate-fade-in last:border-b-0">
      <div className="max-w-3xl w-full mx-auto px-6 py-3.5">
        {/* Role label + streaming dots */}
        <div className="flex items-center gap-1.5 mb-1.5">
          <span
            className={cx(
              "text-[10.5px] font-semibold uppercase tracking-[0.12em]",
              isUser ? "text-white/45" : "text-[#4a9eff]"
            )}
          >
            {isUser ? "User" : "Agora"}
          </span>
          {message.isStreaming && (
            <span className="flex items-center gap-0.5 ml-1" title="Thinking">
              <span className="typing-dot" />
              <span className="typing-dot" />
              <span className="typing-dot" />
            </span>
          )}
        </div>

        {message.attachedFiles && message.attachedFiles.length > 0 && (
          <div className="flex flex-wrap gap-1 mb-2">
            {message.attachedFiles.map((path) => (
              <span
                key={path}
                className="inline-flex items-center gap-1 text-[11px] px-1.5 py-0.5 rounded bg-[#4a9eff]/10 text-[#4a9eff] border border-[#4a9eff]/20 font-mono"
                title={path}
              >
                <AtSign size={9} />
                {basename(path)}
              </span>
            ))}
          </div>
        )}

        {message.content && <MarkdownMessage content={message.content} />}

        {message.toolCalls && message.toolCalls.length > 0 && (
          <div className={cx("flex flex-col", message.content && "mt-2.5")}>
            {message.toolCalls.map((tc) => (
              <ToolCallBlock key={tc.id} tc={tc} />
            ))}
          </div>
        )}

        {!message.content &&
          (!message.toolCalls || message.toolCalls.length === 0) &&
          !message.isStreaming &&
          !isUser &&
          !message.error && (
            <div className="text-[12px] text-white/35 italic">No reply.</div>
          )}

        {message.error && (
          <div className="mt-2 rounded border border-red-500/25 bg-red-500/[0.06] px-2.5 py-1.5 text-[11.5px] text-red-300 font-mono whitespace-pre-wrap">
            {message.error}
          </div>
        )}
      </div>
    </div>
  );
}
