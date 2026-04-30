import { useEffect, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";
import { useAppStore } from "../../stores/appStore";
import { getCommands, type Command } from "../../lib/commands";
import { cx } from "../../lib/utils";

/**
 * Spotlight-style command palette. Opens on Ctrl/Cmd+K or from the menu.
 * Fuzzy-filters the command registry by title. Arrow keys navigate, Enter
 * runs, Escape closes.
 */
export function CommandPalette() {
  const open = useAppStore((s) => s.commandPaletteOpen);
  const close = useAppStore((s) => s.closeCommandPalette);

  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const commands = useMemo(() => (open ? getCommands() : []), [open]);

  // Filter by "when" gate and query.
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const pool = commands.filter((c) => (c.when ? c.when() : true));
    if (!q) return pool;
    return pool
      .map((c) => ({ c, score: scoreCommand(c, q) }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.c);
  }, [commands, query]);

  useEffect(() => {
    if (!open) {
      setQuery("");
      setIndex(0);
      return;
    }
    setTimeout(() => inputRef.current?.focus(), 0);
  }, [open]);

  useEffect(() => {
    setIndex(0);
  }, [query]);

  // Keep selected row in view.
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const row = el.querySelector<HTMLElement>(`[data-row-index="${index}"]`);
    if (row) row.scrollIntoView({ block: "nearest" });
  }, [index, filtered]);

  if (!open) return null;

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      close();
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setIndex((i) => (filtered.length === 0 ? 0 : (i + 1) % filtered.length));
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setIndex((i) =>
        filtered.length === 0 ? 0 : (i - 1 + filtered.length) % filtered.length
      );
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      const cmd = filtered[index];
      if (!cmd) return;
      close();
      void cmd.run();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[18vh] bg-black/40 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        // Close on backdrop click.
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="w-[min(640px,90vw)] rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-elev)] shadow-2xl overflow-hidden">
        <div className="flex items-center gap-2 px-3 h-11 border-b border-[var(--color-border)]">
          <Search size={14} className="text-white/45 shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKey}
            placeholder="Type a command or search…"
            className="flex-1 min-w-0 bg-transparent outline-none text-[14px] text-white placeholder:text-white/35"
          />
          <kbd className="shrink-0 text-[10.5px] font-mono text-white/45 border border-[var(--color-border)] rounded px-1.5 py-0.5">
            Esc
          </kbd>
        </div>

        <div ref={listRef} className="max-h-[50vh] overflow-y-auto py-1">
          {filtered.length === 0 ? (
            <div className="px-4 py-8 text-center text-[12px] text-white/45">
              No matching commands.
            </div>
          ) : (
            groupByGroup(filtered).map((grp) => (
              <div key={grp.group}>
                <div className="px-3 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-white/35">
                  {grp.group}
                </div>
                {grp.items.map((c) => {
                  const flatIdx = filtered.indexOf(c);
                  const active = flatIdx === index;
                  return (
                    <button
                      key={c.id}
                      data-row-index={flatIdx}
                      onMouseEnter={() => setIndex(flatIdx)}
                      onClick={() => {
                        close();
                        void c.run();
                      }}
                      className={cx(
                        "w-full flex items-center gap-2.5 px-3 py-1.5 text-left",
                        active ? "bg-[var(--color-accent)]/15" : "hover:bg-white/[0.03]"
                      )}
                    >
                      <c.icon
                        size={13}
                        className={cx(
                          "shrink-0",
                          active ? "text-[var(--color-accent)]" : "text-white/55"
                        )}
                      />
                      <div className="flex-1 min-w-0">
                        <div
                          className={cx(
                            "text-[13px] truncate",
                            active ? "text-white" : "text-white/85"
                          )}
                        >
                          {c.title}
                        </div>
                        {c.hint && (
                          <div className="text-[11px] text-white/40 truncate">{c.hint}</div>
                        )}
                      </div>
                      {c.shortcut && (
                        <kbd className="shrink-0 text-[10.5px] font-mono text-white/50 border border-[var(--color-border)] rounded px-1.5 py-0.5">
                          {c.shortcut}
                        </kbd>
                      )}
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

function scoreCommand(c: Command, q: string): number {
  const title = c.title.toLowerCase();
  if (title === q) return 1000;
  if (title.startsWith(q)) return 500;
  if (title.includes(q)) return 200;
  // Token match — every token in q appears somewhere in title.
  const toks = q.split(/\s+/).filter(Boolean);
  if (toks.length > 1 && toks.every((t) => title.includes(t))) return 100;
  // Subsequence match (fuzzy).
  let i = 0;
  for (const ch of title) {
    if (ch === q[i]) i++;
    if (i === q.length) return 40;
  }
  return 0;
}

function groupByGroup(cmds: Command[]): { group: string; items: Command[] }[] {
  const map = new Map<string, Command[]>();
  for (const c of cmds) {
    const arr = map.get(c.group) ?? [];
    arr.push(c);
    map.set(c.group, arr);
  }
  return Array.from(map.entries()).map(([group, items]) => ({ group, items }));
}
