import { useEffect } from "react";
import { Check, X, GitBranch, FilePlus, FilePen } from "lucide-react";
import { useAppStore } from "../../stores/appStore";
import { getFileIcon } from "../../lib/fileIcons";
import { basename, cx, dirname, formatTimeAgo } from "../../lib/utils";
import { DiffView } from "./DiffView";

export function ChangesPanel({ onClose }: { onClose: () => void }) {
  const changes = useAppStore((s) => s.changes);
  const activeChange = useAppStore((s) => s.activeChange);
  const refreshChanges = useAppStore((s) => s.refreshChanges);
  const loadChangeDetail = useAppStore((s) => s.loadChangeDetail);
  const setActiveChange = useAppStore((s) => s.setActiveChange);
  const acceptChange = useAppStore((s) => s.acceptChange);
  const rejectChange = useAppStore((s) => s.rejectChange);
  const acceptAll = useAppStore((s) => s.acceptAll);
  const rejectAll = useAppStore((s) => s.rejectAll);

  useEffect(() => {
    refreshChanges();
  }, [refreshChanges]);

  // Keep activeChange in sync if its underlying id is gone.
  useEffect(() => {
    if (activeChange && !changes.some((c) => c.id === activeChange.id)) {
      setActiveChange(null);
    }
  }, [changes, activeChange, setActiveChange]);

  return (
    <aside className="w-[520px] shrink-0 border-l border-[var(--color-border)] bg-[var(--color-bg-panel)] flex flex-col min-h-0">
      <header className="h-11 shrink-0 px-4 flex items-center justify-between border-b border-[var(--color-border)]">
        <div className="flex items-center gap-2">
          <GitBranch size={14} className="text-white/60" />
          <h2 className="text-[13px] font-semibold">Changes</h2>
          {changes.length > 0 && (
            <span className="text-[11px] px-1.5 py-0.5 rounded bg-white/10 text-white/70">
              {changes.length}
            </span>
          )}
        </div>
        <button
          onClick={onClose}
          className="p-1 rounded text-white/50 hover:text-white hover:bg-white/10"
          title="Close"
        >
          <X size={14} />
        </button>
      </header>

      {changes.length === 0 ? (
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <GitBranch size={24} className="mx-auto text-white/20 mb-2" />
            <div className="text-[13px] text-white/50">No pending changes</div>
            <div className="text-[11px] text-white/30 mt-1">
              Changes made by the AI will appear here.
            </div>
          </div>
        </div>
      ) : (
        <div className="flex-1 flex flex-col min-h-0">
          {/* File list */}
          <div className="shrink-0 max-h-[35%] overflow-y-auto border-b border-[var(--color-border)]">
            {changes.map((c) => {
              const isActive = activeChange?.id === c.id;
              const status: "created" | "modified" = c.has_original ? "modified" : "created";
              const { Icon, color } = getFileIcon(basename(c.path), false);
              return (
                <button
                  key={c.id}
                  onClick={() => loadChangeDetail(c.id)}
                  className={cx(
                    "w-full flex items-center gap-2 px-3 py-2 text-left hover:bg-white/[0.04] border-b border-[var(--color-border)]/50",
                    isActive && "bg-[#094771]/40"
                  )}
                >
                  <Icon size={14} className="shrink-0" style={{ color }} />
                  <div className="flex-1 min-w-0">
                    <div className="text-[13px] text-white/90 truncate">{basename(c.path)}</div>
                    <div className="text-[11px] text-white/40 truncate">
                      {dirname(c.path) || "."} · {formatTimeAgo(c.timestamp)}
                    </div>
                  </div>
                  <StatusBadge status={status} />
                  <span className="flex items-center gap-0.5">
                    <IconBtn
                      title="Accept"
                      onClick={(e) => {
                        e.stopPropagation();
                        acceptChange(c.id);
                      }}
                      variant="success"
                    >
                      <Check size={13} />
                    </IconBtn>
                    <IconBtn
                      title="Reject"
                      onClick={(e) => {
                        e.stopPropagation();
                        rejectChange(c.id);
                      }}
                      variant="danger"
                    >
                      <X size={13} />
                    </IconBtn>
                  </span>
                </button>
              );
            })}
          </div>

          {/* Diff view */}
          <div className="flex-1 min-h-0 overflow-y-auto p-3">
            {activeChange ? (
              <>
                <div className="flex items-center justify-between mb-2">
                  <div className="text-[12px] text-white/70 font-mono truncate" title={activeChange.path}>
                    {activeChange.path}
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => acceptChange(activeChange.id)}
                      className="px-2.5 py-1 text-[11px] rounded bg-green-500/15 text-green-300 hover:bg-green-500/25 border border-green-500/20"
                    >
                      Accept
                    </button>
                    <button
                      onClick={() => rejectChange(activeChange.id)}
                      className="px-2.5 py-1 text-[11px] rounded bg-red-500/15 text-red-300 hover:bg-red-500/25 border border-red-500/20"
                    >
                      Reject
                    </button>
                  </div>
                </div>
                <DiffView
                  filePath={activeChange.path}
                  original={activeChange.original_content}
                  updated={activeChange.new_content}
                />
              </>
            ) : (
              <div className="h-full flex items-center justify-center text-[12px] text-white/40">
                Select a change to view the diff
              </div>
            )}
          </div>

          <footer className="shrink-0 border-t border-[var(--color-border)] p-3 flex gap-2">
            <button
              onClick={acceptAll}
              className="flex-1 px-3 py-2 text-[12px] rounded bg-green-500/15 text-green-300 hover:bg-green-500/25 border border-green-500/20 font-medium"
            >
              Accept all ({changes.length})
            </button>
            <button
              onClick={rejectAll}
              className="flex-1 px-3 py-2 text-[12px] rounded bg-red-500/15 text-red-300 hover:bg-red-500/25 border border-red-500/20 font-medium"
            >
              Reject all
            </button>
          </footer>
        </div>
      )}
    </aside>
  );
}

function StatusBadge({ status }: { status: "created" | "modified" }) {
  if (status === "created") {
    return (
      <span
        className="flex items-center gap-1 text-[10px] font-medium text-green-300 bg-green-500/10 border border-green-500/20 px-1.5 py-0.5 rounded"
        title="New file"
      >
        <FilePlus size={10} />A
      </span>
    );
  }
  return (
    <span
      className="flex items-center gap-1 text-[10px] font-medium text-amber-300 bg-amber-500/10 border border-amber-500/20 px-1.5 py-0.5 rounded"
      title="Modified file"
    >
      <FilePen size={10} />M
    </span>
  );
}

function IconBtn({
  children,
  onClick,
  title,
  variant,
}: {
  children: React.ReactNode;
  onClick: (e: React.MouseEvent) => void;
  title: string;
  variant: "success" | "danger" | "default";
}) {
  const cls =
    variant === "success"
      ? "text-green-400 hover:bg-green-500/15"
      : variant === "danger"
      ? "text-red-400 hover:bg-red-500/15"
      : "text-white/60 hover:bg-white/10";
  return (
    <span
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") onClick(e as unknown as React.MouseEvent);
      }}
      title={title}
      className={cx("p-1 rounded transition-colors cursor-pointer", cls)}
    >
      {children}
    </span>
  );
}

