import { useEffect, useState } from "react";
import {
  Eye,
  Hammer,
  MessageSquare,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { useAppStore } from "../../stores/appStore";
import { cx, formatTimeAgo } from "../../lib/utils";
import type { Session } from "../../types";

export function SessionsSidebar() {
  const sessions = useAppStore((s) => s.sessions);
  const currentSessionId = useAppStore((s) => s.currentSessionId);
  const refreshSessions = useAppStore((s) => s.refreshSessions);
  const newSession = useAppStore((s) => s.newSession);
  const switchSession = useAppStore((s) => s.switchSession);
  const deleteSession = useAppStore((s) => s.deleteSession);
  const renameSession = useAppStore((s) => s.renameSession);
  const workspace = useAppStore((s) => s.workspace);
  const mode = useAppStore((s) => s.mode);

  useEffect(() => {
    if (workspace) refreshSessions();
  }, [workspace, refreshSessions]);

  return (
    <div className="h-full flex flex-col min-h-0">
      <div className="h-10 pl-3 pr-2 flex items-center justify-between border-b border-[var(--color-border)] shrink-0">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-white/55">
          Chats
        </span>
        <button
          onClick={() => newSession({ mode })}
          disabled={!workspace}
          className={cx(
            "shrink-0 flex items-center gap-1 text-[11px] px-2 py-1 rounded",
            "text-white/60 hover:text-white hover:bg-white/10 transition-colors disabled:opacity-40"
          )}
          title="New chat"
        >
          <Plus size={12} />
          New
        </button>
      </div>

      {!workspace ? (
        <div className="flex-1 flex items-center justify-center px-4">
          <div className="text-center text-[12px] text-white/40">
            Open a folder to start chatting.
          </div>
        </div>
      ) : sessions.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center px-4 gap-2">
          <MessageSquare size={22} className="text-white/25" />
          <div className="text-[12px] text-white/50">No chats yet</div>
          <button
            onClick={() => newSession({ mode })}
            className="mt-1 px-2.5 py-1 rounded-md bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] text-white text-[11px]"
          >
            Start a chat
          </button>
        </div>
      ) : (
        <div className="flex-1 min-h-0 overflow-y-auto py-2">
          {sessions.map((s) => (
            <SessionRow
              key={s.id}
              session={s}
              active={s.id === currentSessionId}
              onOpen={() => switchSession(s.id)}
              onDelete={() => {
                if (confirm(`Delete "${s.title}"?`)) deleteSession(s.id);
              }}
              onRename={async () => {
                const next = prompt("Rename chat", s.title);
                if (next && next.trim() && next !== s.title) {
                  await renameSession(s.id, next.trim());
                }
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function SessionRow({
  session,
  active,
  onOpen,
  onDelete,
  onRename,
}: {
  session: Session;
  active: boolean;
  onOpen: () => void;
  onDelete: () => void;
  onRename: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div
      className={cx(
        "group relative flex items-start gap-2.5 px-3 py-2.5 cursor-pointer border-l-2",
        active
          ? "bg-white/[0.06] border-[var(--color-accent)]"
          : "border-transparent hover:bg-white/[0.03]"
      )}
      onClick={onOpen}
    >
      <div
        className={cx(
          "mt-0.5 shrink-0 w-6 h-6 rounded-md flex items-center justify-center",
          session.mode === "build"
            ? "bg-amber-500/10 text-amber-300 border border-amber-500/20"
            : "bg-[#4a9eff]/10 text-[#4a9eff] border border-[#4a9eff]/20"
        )}
      >
        {session.mode === "build" ? <Hammer size={12} /> : <Eye size={12} />}
      </div>

      <div className="flex-1 min-w-0">
        <div className="text-[12.5px] text-white/90 truncate leading-[1.35] font-medium">
          {session.title}
        </div>
        <div className="text-[11px] text-white/40 mt-1 flex items-center gap-1.5">
          <span className="capitalize">{session.mode}</span>
          <span className="text-white/20">·</span>
          <span>{formatTimeAgo(session.updated_at)}</span>
          {session.message_count > 0 && (
            <>
              <span className="text-white/20">·</span>
              <span>{session.message_count} msg</span>
            </>
          )}
        </div>
      </div>

      <button
        onClick={(e) => {
          e.stopPropagation();
          setMenuOpen((o) => !o);
        }}
        className="opacity-0 group-hover:opacity-100 p-1 rounded text-white/50 hover:text-white hover:bg-white/10"
        title="More"
      >
        <MoreHorizontal size={13} />
      </button>

      {menuOpen && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={(e) => {
              e.stopPropagation();
              setMenuOpen(false);
            }}
          />
          <div
            className="absolute right-2 top-8 z-50 w-36 rounded-md border border-[var(--color-border)] bg-[var(--color-bg-elev)] shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => {
                setMenuOpen(false);
                onRename();
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 text-[12px] text-white/80 hover:bg-white/5"
            >
              <Pencil size={12} />
              Rename
            </button>
            <button
              onClick={() => {
                setMenuOpen(false);
                onDelete();
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 text-[12px] text-red-300 hover:bg-red-500/10"
            >
              <Trash2 size={12} />
              Delete
            </button>
          </div>
        </>
      )}
    </div>
  );
}
