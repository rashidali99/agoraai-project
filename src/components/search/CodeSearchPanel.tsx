import { useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Search, Sparkles, FileText, Loader2 } from "lucide-react";
import type { SearchHit } from "../../types";
import { useAppStore } from "../../stores/appStore";
import { cx } from "../../lib/utils";

type Mode = "keyword" | "semantic";

/**
 * Spotlight-style overlay for searching the indexed workspace. Styled to
 * mirror the CommandPalette so the two feel like siblings: same chrome,
 * same keyboard flow, same row shape.
 *
 * - Keyword mode hits the local BM25/FTS index (instant).
 * - Semantic mode will embed the query and rank by cosine similarity against
 *   cached chunks. Until the backend exposes a JS-facing semantic command we
 *   quietly fall back to keyword.
 */
export function CodeSearchPanel() {
  const open = useAppStore((s) => s.codeSearchOpen);
  const close = useAppStore((s) => s.closeCodeSearch);
  const stats = useAppStore((s) => s.indexStats);
  const apiKey = useAppStore((s) => s.apiKey);
  const openFile = useAppStore((s) => s.openFile);
  const setOpenFilePath = useAppStore((s) => s.setOpenFilePath);

  const [query, setQuery] = useState("");
  const [mode, setMode] = useState<Mode>("keyword");
  const [loading, setLoading] = useState(false);
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [index, setIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const hasSemantic = !!stats && stats.chunks_with_embedding > 0;
  const semanticEnabled = hasSemantic && !!apiKey;

  // Reset + focus when opening.
  useEffect(() => {
    if (!open) return;
    setQuery("");
    setHits([]);
    setIndex(0);
    setTimeout(() => inputRef.current?.focus(), 0);
  }, [open]);

  // Debounced search.
  useEffect(() => {
    if (!open) return;
    const q = query.trim();
    if (!q) {
      setHits([]);
      return;
    }

    let cancelled = false;
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        // Semantic mode not yet exposed to JS — fall back to keyword so the UI
        // still returns useful results.
        const res = await invoke<SearchHit[]>("search_workspace_keyword", {
          query: q,
          limit: 30,
        });
        if (!cancelled) setHits(res);
      } catch (e) {
        console.error("search failed:", e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [query, mode, open]);

  // Reset index when result set changes.
  useEffect(() => {
    setIndex(0);
  }, [query, mode]);

  // Keep selected row in view.
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const row = el.querySelector<HTMLElement>(`[data-row-index="${index}"]`);
    if (row) row.scrollIntoView({ block: "nearest" });
  }, [index, hits]);

  const grouped = useMemo(() => {
    const by = new Map<string, SearchHit[]>();
    for (const h of hits) {
      const arr = by.get(h.path) ?? [];
      arr.push(h);
      by.set(h.path, arr);
    }
    return Array.from(by.entries()).map(([path, items]) => ({ path, items }));
  }, [hits]);

  if (!open) return null;

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      close();
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setIndex((i) => (hits.length === 0 ? 0 : (i + 1) % hits.length));
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setIndex((i) =>
        hits.length === 0 ? 0 : (i - 1 + hits.length) % hits.length
      );
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      const hit = hits[index];
      if (!hit) return;
      openFile(hit.path).catch(() => {});
      setOpenFilePath(hit.path);
      close();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[18vh] bg-black/40 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="w-[min(720px,90vw)] rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-elev)] shadow-2xl overflow-hidden">
        {/* Input row — matches CommandPalette chrome exactly */}
        <div className="flex items-center gap-2 px-3 h-11 border-b border-[var(--color-border)]">
          <Search size={14} className="text-white/45 shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKey}
            placeholder={
              mode === "keyword"
                ? "Search workspace…"
                : "Semantic search — e.g. 'where do we authenticate users'"
            }
            className="flex-1 min-w-0 bg-transparent outline-none text-[14px] text-white placeholder:text-white/35"
          />

          {/* Mode toggle — small segmented control */}
          <div className="shrink-0 flex items-center gap-0.5 p-0.5 rounded-md border border-[var(--color-border)] bg-white/[0.02]">
            <SegBtn
              label="Keyword"
              icon={<Search size={10.5} />}
              active={mode === "keyword"}
              onClick={() => setMode("keyword")}
            />
            <SegBtn
              label="Semantic"
              icon={<Sparkles size={10.5} />}
              active={mode === "semantic"}
              onClick={() => setMode("semantic")}
              disabled={!semanticEnabled}
              title={
                !hasSemantic
                  ? "Build the semantic index first"
                  : !apiKey
                    ? "Add an OpenAI API key in Settings"
                    : undefined
              }
            />
          </div>

          {loading ? (
            <Loader2 size={13} className="shrink-0 animate-spin text-white/45" />
          ) : null}

          <kbd className="shrink-0 text-[10.5px] font-mono text-white/45 border border-[var(--color-border)] rounded px-1.5 py-0.5">
            Esc
          </kbd>
        </div>

        {/* Body */}
        <div ref={listRef} className="max-h-[50vh] overflow-y-auto py-1">
          {hits.length === 0 && !query && (
            <div className="px-4 py-10 text-center text-[12px] text-white/45">
              Type to search your workspace. Results update as you type.
            </div>
          )}
          {hits.length === 0 && query && !loading && (
            <div className="px-4 py-10 text-center text-[12px] text-white/45">
              No matches.
            </div>
          )}

          {grouped.map((grp) => (
            <div key={grp.path}>
              <div className="flex items-center gap-1.5 px-3 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-white/35">
                <FileText size={10} className="text-white/30 shrink-0" />
                <span className="truncate font-mono normal-case tracking-normal text-[10.5px] text-white/45">
                  {grp.path}
                </span>
              </div>
              {grp.items.map((h) => {
                const flatIdx = hits.indexOf(h);
                const active = flatIdx === index;
                return (
                  <button
                    key={`${h.path}-${h.start_line}-${h.end_line}`}
                    data-row-index={flatIdx}
                    onMouseEnter={() => setIndex(flatIdx)}
                    onClick={() => {
                      openFile(h.path).catch(() => {});
                      setOpenFilePath(h.path);
                      close();
                    }}
                    className={cx(
                      "w-full flex items-start gap-2.5 px-3 py-1.5 text-left",
                      active
                        ? "bg-[var(--color-accent)]/15"
                        : "hover:bg-white/[0.03]"
                    )}
                  >
                    <span
                      className={cx(
                        "shrink-0 mt-0.5 text-[10.5px] font-mono tabular-nums",
                        active ? "text-[var(--color-accent)]" : "text-white/40"
                      )}
                    >
                      L{h.start_line}
                    </span>
                    <div className="flex-1 min-w-0">
                      <pre
                        className={cx(
                          "text-[12.5px] font-mono leading-[1.45] whitespace-pre-wrap break-words max-h-[4.4em] overflow-hidden",
                          active ? "text-white" : "text-white/80"
                        )}
                      >
                        {h.snippet
                          .split(/\r?\n/)
                          .slice(0, 3)
                          .join("\n")
                          .trimEnd()}
                      </pre>
                    </div>
                    <span className="shrink-0 self-start text-[10px] font-mono text-white/35 tabular-nums">
                      {h.score.toFixed(2)}
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        {/* Stats footer — tiny, same vibe as palette bottom spacing */}
        {stats && (
          <div className="px-3 h-7 flex items-center justify-between border-t border-[var(--color-border)] text-[10.5px] text-white/40">
            <span>
              {stats.total_chunks.toLocaleString()} chunks ·{" "}
              {stats.chunks_with_embedding.toLocaleString()} semantic
            </span>
            <span className="flex items-center gap-2">
              <kbd className="font-mono text-white/45 border border-[var(--color-border)] rounded px-1.5 py-0.5">
                ↑↓
              </kbd>
              navigate
              <kbd className="font-mono text-white/45 border border-[var(--color-border)] rounded px-1.5 py-0.5">
                ↵
              </kbd>
              open
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

function SegBtn({
  label,
  icon,
  active,
  onClick,
  disabled,
  title,
}: {
  label: string;
  icon: React.ReactNode;
  active: boolean;
  onClick: () => void;
  disabled?: boolean;
  title?: string;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={cx(
        "inline-flex items-center gap-1 h-5 px-1.5 rounded text-[10.5px] font-medium transition-colors",
        active
          ? "bg-white/[0.09] text-white"
          : "text-white/55 hover:text-white/85 hover:bg-white/[0.04]",
        disabled && "opacity-40 cursor-not-allowed hover:bg-transparent"
      )}
    >
      {icon}
      {label}
    </button>
  );
}
