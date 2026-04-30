import { AlertOctagon, Files, GitBranch, MessageSquare, Settings } from "lucide-react";
import { useAppStore } from "../../stores/appStore";
import { cx } from "../../lib/utils";

export type SidebarView = "files" | "changes" | "chats" | "problems";

export function ActivityBar({
  view,
  setView,
}: {
  view: SidebarView;
  setView: (v: SidebarView) => void;
}) {
  const changes = useAppStore((s) => s.changes);
  const diagnostics = useAppStore((s) => s.diagnostics);
  const openSettings = useAppStore((s) => s.openSettings);
  const problemsCount = diagnostics?.diagnostics.filter((d) => d.severity === "error" || d.severity === "warning").length ?? 0;

  return (
    <div className="w-12 shrink-0 bg-[var(--color-bg)] border-r border-[var(--color-border)] flex flex-col items-center py-2 gap-1">
      <ActivityButton
        label="Chats"
        active={view === "chats"}
        onClick={() => setView("chats")}
      >
        <MessageSquare size={18} />
      </ActivityButton>

      <ActivityButton
        label="Explorer"
        active={view === "files"}
        onClick={() => setView("files")}
      >
        <Files size={18} />
      </ActivityButton>

      <ActivityButton
        label="Changes"
        active={view === "changes"}
        onClick={() => setView("changes")}
        badge={changes.length || undefined}
      >
        <GitBranch size={18} />
      </ActivityButton>

      <ActivityButton
        label="Problems"
        active={view === "problems"}
        onClick={() => setView("problems")}
        badge={problemsCount || undefined}
      >
        <AlertOctagon size={18} />
      </ActivityButton>

      <div className="flex-1" />

      <ActivityButton label="Settings" onClick={openSettings}>
        <Settings size={18} />
      </ActivityButton>
    </div>
  );
}

function ActivityButton({
  children,
  active,
  onClick,
  label,
  badge,
  disabled,
}: {
  children: React.ReactNode;
  active?: boolean;
  onClick: () => void;
  label: string;
  badge?: number;
  disabled?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      title={label}
      disabled={disabled}
      className={cx(
        "relative w-10 h-10 flex items-center justify-center rounded-md transition-colors",
        active
          ? "text-white bg-white/[0.06]"
          : "text-white/50 hover:text-white hover:bg-white/[0.04]",
        disabled && "opacity-40 cursor-not-allowed"
      )}
    >
      {active && (
        <span className="absolute left-0 top-1/2 -translate-y-1/2 w-[2px] h-5 rounded-r bg-[var(--color-accent)]" />
      )}
      {children}
      {badge !== undefined && badge > 0 && (
        <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[var(--color-accent)] text-[10px] font-semibold text-white flex items-center justify-center">
          {badge > 9 ? "9+" : badge}
        </span>
      )}
    </button>
  );
}
