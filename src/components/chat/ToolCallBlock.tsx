import { useState } from "react";
import {
  BookOpenText,
  Bot,
  ChevronRight,
  Eye,
  FileEdit,
  FilePlus2,
  FolderSearch,
  Hammer,
  Loader2,
  Terminal,
  Check,
  AlertTriangle,
  Wrench,
} from "lucide-react";
import type { SubagentToolEntry, ToolCall } from "../../types";
import { cx } from "../../lib/utils";

type ToolMeta = {
  label: string;
  Icon: typeof Wrench;
  summary: (args: Record<string, unknown>) => string;
};

const TOOL_META: Record<string, ToolMeta> = {
  read_file: { label: "Read", Icon: BookOpenText, summary: (a) => String(a.path ?? "") },
  list_directory: {
    label: "List",
    Icon: FolderSearch,
    summary: (a) => String(a.path ?? "."),
  },
  write_file: { label: "Write", Icon: FilePlus2, summary: (a) => String(a.path ?? "") },
  edit_file: { label: "Edit", Icon: FileEdit, summary: (a) => String(a.path ?? "") },
  run_command: {
    label: "Run",
    Icon: Terminal,
    summary: (a) => String(a.command ?? ""),
  },
  spawn_subagent: { label: "Subagent", Icon: Bot, summary: (a) => String(a.task ?? "") },
};

/**
 * Top-level tool-call renderer. Subagents get a dedicated expanded block,
 * everything else renders as a compact IDE-style log line.
 */
export function ToolCallBlock({ tc }: { tc: ToolCall }) {
  if (tc.name === "spawn_subagent") return <SubagentBlock tc={tc} />;
  return <ToolLogLine tc={tc} />;
}

/**
 * Single-line tool invocation. Visually looks like a dim terminal log row,
 * not a card. Click to expand output in an indented block underneath.
 */
function ToolLogLine({ tc }: { tc: ToolCall }) {
  const [open, setOpen] = useState(false);
  const meta = TOOL_META[tc.name] ?? {
    label: tc.name,
    Icon: Wrench,
    summary: () => "",
  };
  const summary = meta.summary(tc.arguments);
  const hasOutput = tc.result !== undefined;

  return (
    <div className="group/tool">
      <button
        onClick={() => hasOutput && setOpen((o) => !o)}
        disabled={!hasOutput}
        className={cx(
          "w-full flex items-center gap-2 py-1 pr-1 rounded text-left",
          hasOutput
            ? "hover:bg-white/[0.03] cursor-pointer"
            : "cursor-default"
        )}
      >
        <StatusDot tc={tc} />
        <meta.Icon size={12} className="text-white/50 shrink-0" />
        <span className="text-white/75 font-mono text-[11.5px] shrink-0">
          {meta.label}
        </span>
        <span className="flex-1 min-w-0 text-white/45 font-mono truncate text-left text-[11.5px]">
          {summary}
        </span>
        {hasOutput && (
          <ChevronRight
            size={11}
            className={cx(
              "text-white/25 transition-transform shrink-0",
              open && "rotate-90"
            )}
          />
        )}
      </button>
      {open && hasOutput && (
        <div className="pl-3 ml-1 border-l border-[var(--color-border)] mt-0.5 mb-1">
          <pre className="font-mono text-[11px] text-white/55 whitespace-pre-wrap max-h-[260px] overflow-auto pl-2 py-1">
            {tc.result}
          </pre>
        </div>
      )}
    </div>
  );
}

/**
 * Subagent renders as an expanded, slightly accented block so users can see
 * the nested workflow unfolding.
 */
function SubagentBlock({ tc }: { tc: ToolCall }) {
  const [open, setOpen] = useState(true);
  const sub = tc.subagent;
  const subType = sub?.type ?? (tc.arguments?.type as string);
  const task = String(tc.arguments?.task ?? "");
  const isExplore = subType === "explore";
  const TypeIcon = isExplore ? Eye : Hammer;
  const typeColor = isExplore ? "text-[#4a9eff]" : "text-amber-300";

  return (
    <div className="my-1.5 rounded-md border border-[var(--color-border)] bg-[var(--color-bg-elev)] overflow-hidden">
      <button
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-start gap-2 px-2.5 py-1.5 hover:bg-white/[0.03] text-left"
      >
        <ChevronRight
          size={11}
          className={cx(
            "text-white/35 transition-transform shrink-0 mt-0.5",
            open && "rotate-90"
          )}
        />
        <Bot size={12} className="text-[var(--color-accent)] shrink-0 mt-[2px]" />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="text-white/85 text-[11.5px] font-semibold">Subagent</span>
            <span className="text-white/25">·</span>
            <TypeIcon size={9} className={typeColor} />
            <span className={cx("text-[10px] font-medium uppercase tracking-wider", typeColor)}>
              {subType}
            </span>
            <div className="flex-1" />
            <StatusDot tc={tc} />
          </div>
          <div className="text-white/55 text-[11px] leading-snug line-clamp-2 mt-0.5">
            {task}
          </div>
        </div>
      </button>
      {open && (
        <div className="border-t border-[var(--color-border)]/50 px-3 py-2 space-y-1.5">
          {sub?.tools && sub.tools.length > 0 && (
            <div className="flex flex-col">
              {sub.tools.map((t) => (
                <SubagentToolRow key={t.id} tool={t} />
              ))}
            </div>
          )}

          {tc.isRunning && sub?.text && (
            <div className="rounded bg-black/15 px-2 py-1.5 text-[11.5px] text-white/65 leading-[1.55] whitespace-pre-wrap font-mono">
              {sub.text}
              <span className="inline-block w-1.5 h-3 align-middle ml-0.5 bg-white/40 animate-pulse" />
            </div>
          )}

          {!tc.isRunning && tc.result && (
            <div className="rounded bg-black/15 px-2 py-1.5 text-[11.5px] text-white/75 leading-[1.55] whitespace-pre-wrap">
              {tc.result}
            </div>
          )}

          {tc.isRunning && !sub?.text && (!sub?.tools || sub.tools.length === 0) && (
            <div className="text-[11px] text-white/40 italic">Subagent starting…</div>
          )}
        </div>
      )}
    </div>
  );
}

function SubagentToolRow({ tool }: { tool: SubagentToolEntry }) {
  const [open, setOpen] = useState(false);
  const meta = TOOL_META[tool.name] ?? {
    label: tool.name,
    Icon: Wrench,
    summary: () => "",
  };
  const summary = meta.summary(tool.arguments);
  const hasOutput = tool.result !== undefined;

  return (
    <div>
      <button
        onClick={() => hasOutput && setOpen((o) => !o)}
        disabled={!hasOutput}
        className={cx(
          "w-full flex items-center gap-2 py-0.5 rounded text-left",
          hasOutput ? "hover:bg-white/[0.03] cursor-pointer" : "cursor-default"
        )}
      >
        <StatusDot size={7} tc={{ isRunning: tool.isRunning, isError: tool.isError, result: tool.result } as ToolCall} />
        <meta.Icon size={10} className="text-white/45 shrink-0" />
        <span className="text-white/65 font-mono text-[10.5px] shrink-0">
          {meta.label}
        </span>
        <span className="flex-1 min-w-0 text-white/40 font-mono truncate text-left text-[10.5px]">
          {summary}
        </span>
        {hasOutput && (
          <ChevronRight
            size={9}
            className={cx(
              "text-white/25 transition-transform shrink-0",
              open && "rotate-90"
            )}
          />
        )}
      </button>
      {open && hasOutput && (
        <div className="pl-2.5 ml-1 border-l border-[var(--color-border)]/60 mt-0.5 mb-0.5">
          <pre className="font-mono text-[10.5px] text-white/50 whitespace-pre-wrap max-h-[180px] overflow-auto pl-1.5 py-0.5">
            {tool.result}
          </pre>
        </div>
      )}
    </div>
  );
}

/**
 * Small round status indicator that sits in the leftmost column of every
 * tool log line. Uses color rather than a big icon to keep rows dense.
 */
function StatusDot({ tc, size = 8 }: { tc: ToolCall; size?: number }) {
  const box = { width: size + 6, height: size + 6 };
  if (tc.isRunning) {
    return (
      <span className="shrink-0 flex items-center justify-center" style={box}>
        <Loader2 size={size + 3} className="text-blue-400 animate-spin" />
      </span>
    );
  }
  if (tc.isError) {
    return (
      <span className="shrink-0 flex items-center justify-center" style={box}>
        <AlertTriangle size={size + 2} className="text-red-400" />
      </span>
    );
  }
  if (tc.result !== undefined) {
    return (
      <span className="shrink-0 flex items-center justify-center" style={box}>
        <Check size={size + 2} className="text-emerald-400" strokeWidth={2.5} />
      </span>
    );
  }
  // Queued / pending — small hollow dot.
  return (
    <span className="shrink-0 flex items-center justify-center" style={box}>
      <span className="w-1.5 h-1.5 rounded-full border border-white/25" />
    </span>
  );
}
