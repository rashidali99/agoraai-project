import { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  Sparkles,
  Eye,
  Hammer,
  Minus,
  Square,
  X,
  Copy,
  Database,
  Loader2,
} from "lucide-react";
import { basename, cx } from "../../lib/utils";
import { useAppStore } from "../../stores/appStore";

/**
 * Custom window chrome. The Tauri window uses `decorations: false`, so this
 * component supplies the drag region, app identity, and min/max/close controls.
 *
 * Left section: app logo + workspace breadcrumb (drag region).
 * Right section: mode chip + window controls.
 */
export function TitleBar({ mode }: { mode: "plan" | "build" }) {
  const workspace = useAppStore((s) => s.workspace);
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    const w = getCurrentWindow();
    let unlisten: (() => void) | undefined;
    (async () => {
      setMaximized(await w.isMaximized());
      unlisten = await w.onResized(async () => {
        setMaximized(await w.isMaximized());
      });
    })();
    return () => {
      unlisten?.();
    };
  }, []);

  const onDragMouseDown = (e: React.MouseEvent) => {
    // Ignore drags that originate from interactive elements.
    const target = e.target as HTMLElement;
    if (target.closest("[data-no-drag]")) return;
    if (e.buttons !== 1) return;
    getCurrentWindow().startDragging().catch(() => {});
  };

  const onDoubleClick = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest("[data-no-drag]")) return;
    getCurrentWindow().toggleMaximize().catch(() => {});
  };

  return (
    <header
      data-tauri-drag-region
      onMouseDown={onDragMouseDown}
      onDoubleClick={onDoubleClick}
      className="h-9 shrink-0 flex items-stretch select-none bg-[var(--color-bg)] border-b border-[var(--color-border)]"
    >
      {/* Left cluster: identity */}
      <div className="flex items-center gap-2 px-3 min-w-0 flex-1">
        <div className="w-4.5 h-4.5 shrink-0 rounded bg-gradient-to-br from-[#4a9eff] to-[#1e6fd9] flex items-center justify-center shadow-sm shadow-[#4a9eff]/20" style={{ width: 18, height: 18 }}>
          <Sparkles size={10} className="text-white" />
        </div>
        <span className="text-[12px] font-semibold text-white/90 tracking-tight shrink-0">
          Agora
        </span>
        <span className="text-white/15 select-none shrink-0">·</span>
        <span className="text-[11.5px] text-white/50 truncate min-w-0">
          {workspace ? basename(workspace) : "no folder opened"}
        </span>
      </div>

      {/* Right cluster: index status + mode chip + window controls */}
      <div className="flex items-stretch shrink-0">
        <div className="flex items-center gap-2 pr-3" data-no-drag>
          <IndexStatusPill />
          <ModeChip mode={mode} />
        </div>

        <WindowControls maximized={maximized} />
      </div>
    </header>
  );
}

/**
 * Compact workspace-index health indicator. Three visual states:
 * - spinning  → actively walking/chunking/embedding
 * - fully indexed (semantic) → green dot, "Indexed • N chunks"
 * - keyword only → amber dot, "Keyword • N chunks" with hint to build semantic
 * - none → subtle "Not indexed"
 */
function IndexStatusPill() {
  const workspace = useAppStore((s) => s.workspace);
  const stats = useAppStore((s) => s.indexStats);
  const progress = useAppStore((s) => s.indexProgress);
  const isIndexing = useAppStore((s) => s.isIndexing);
  const isEmbedding = useAppStore((s) => s.isEmbedding);
  const reindex = useAppStore((s) => s.reindexWorkspace);
  const buildSemantic = useAppStore((s) => s.buildSemanticIndex);
  const apiKey = useAppStore((s) => s.apiKey);

  if (!workspace) return null;

  const busy = isIndexing || isEmbedding;
  let label = "Not indexed";
  let dot: "amber" | "green" | "gray" | "busy" = "gray";
  let title = "Workspace isn't indexed yet. Click to build.";

  if (busy) {
    dot = "busy";
    if (isEmbedding) {
      const done = stats?.chunks_with_embedding ?? 0;
      const total = stats?.total_chunks ?? 0;
      label = `Embedding ${done}/${total}`;
      title = "Building semantic index";
    } else {
      label = progress
        ? `${progress.phase === "walking" ? "Scanning" : "Indexing"} ${progress.files_indexed}/${progress.files_seen}`
        : "Indexing…";
      title = "Walking workspace and chunking files";
    }
  } else if (stats && stats.total_chunks > 0) {
    const fullySemantic =
      stats.chunks_with_embedding > 0 &&
      stats.chunks_with_embedding >= stats.total_chunks;
    const partSemantic =
      stats.chunks_with_embedding > 0 &&
      stats.chunks_with_embedding < stats.total_chunks;
    if (fullySemantic) {
      dot = "green";
      label = `Indexed • ${stats.total_chunks}`;
      title = `Keyword + semantic index ready (${stats.total_chunks} chunks)`;
    } else if (partSemantic) {
      dot = "amber";
      label = `Partial • ${stats.chunks_with_embedding}/${stats.total_chunks}`;
      title = "Embeddings in progress. Click to resume.";
    } else {
      dot = "amber";
      label = `Keyword • ${stats.total_chunks}`;
      title = "Keyword index ready. Click to add semantic (uses OpenAI embeddings).";
    }
  }

  const onClick = () => {
    if (busy) return;
    if (!stats || stats.total_chunks === 0) {
      reindex();
    } else if (stats.chunks_with_embedding < stats.total_chunks) {
      if (apiKey) {
        buildSemantic();
      } else {
        reindex();
      }
    } else {
      reindex();
    }
  };

  return (
    <button
      onClick={onClick}
      disabled={busy}
      title={title}
      className={cx(
        "inline-flex items-center gap-1.5 px-2 h-5 rounded border text-[10.5px] font-medium tracking-wide transition-colors whitespace-nowrap",
        "border-white/10 bg-white/[0.02] text-white/75 hover:bg-white/[0.05]",
        busy && "cursor-progress"
      )}
    >
      {busy ? (
        <Loader2 size={9} className="animate-spin text-[#4a9eff]" />
      ) : (
        <Database size={9} className="text-white/55" />
      )}
      <span className="flex items-center gap-1">
        {!busy && (
          <span
            className={cx(
              "w-1.5 h-1.5 rounded-full",
              dot === "green" && "bg-emerald-400",
              dot === "amber" && "bg-amber-400",
              dot === "gray" && "bg-white/30"
            )}
          />
        )}
        {label}
      </span>
    </button>
  );
}

function ModeChip({ mode }: { mode: "plan" | "build" }) {
  return (
    <div
      className={cx(
        "shrink-0 whitespace-nowrap inline-flex items-center gap-1 px-2 h-5 rounded text-[10.5px] border font-medium tracking-wide",
        mode === "build"
          ? "bg-amber-500/10 border-amber-500/25 text-amber-200"
          : "bg-[#4a9eff]/10 border-[#4a9eff]/25 text-[#4a9eff]"
      )}
    >
      {mode === "build" ? <Hammer size={9} /> : <Eye size={9} />}
      <span>{mode === "build" ? "BUILD" : "PLAN"}</span>
    </div>
  );
}

function WindowControls({ maximized }: { maximized: boolean }) {
  return (
    <div className="flex items-stretch" data-no-drag>
      <WinButton
        aria="Minimize"
        onClick={() => getCurrentWindow().minimize().catch(() => {})}
      >
        <Minus size={13} strokeWidth={2} />
      </WinButton>
      <WinButton
        aria={maximized ? "Restore" : "Maximize"}
        onClick={() => getCurrentWindow().toggleMaximize().catch(() => {})}
      >
        {maximized ? (
          <Copy size={11} strokeWidth={2} className="rotate-90" />
        ) : (
          <Square size={11} strokeWidth={2} />
        )}
      </WinButton>
      <WinButton
        aria="Close"
        danger
        onClick={() => getCurrentWindow().close().catch(() => {})}
      >
        <X size={14} strokeWidth={2} />
      </WinButton>
    </div>
  );
}

function WinButton({
  children,
  onClick,
  aria,
  danger,
}: {
  children: React.ReactNode;
  onClick: () => void;
  aria: string;
  danger?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      aria-label={aria}
      title={aria}
      className={cx(
        "w-11 h-full flex items-center justify-center transition-colors",
        danger
          ? "text-white/65 hover:bg-red-500 hover:text-white"
          : "text-white/55 hover:text-white hover:bg-white/[0.06]"
      )}
    >
      {children}
    </button>
  );
}
