import { invoke } from "@tauri-apps/api/core";
import { useEffect, useState } from "react";
import { useAppStore } from "../../stores/appStore";
import { getFileIcon } from "../../lib/fileIcons";
import { basename, cx } from "../../lib/utils";

interface MentionItem {
  name: string;
  path: string;
  is_directory: boolean;
}

interface MentionSearchResult {
  path: string;
  name: string;
  is_directory: boolean;
}

export function useMentionSearch(query: string, enabled: boolean) {
  const workspace = useAppStore((s) => s.workspace);
  const rootFiles = useAppStore((s) => s.rootFiles);
  const [results, setResults] = useState<MentionItem[]>([]);

  useEffect(() => {
    if (!enabled || !workspace) {
      setResults([]);
      return;
    }

    let cancelled = false;

    (async () => {
      const hits: MentionSearchResult[] = [];
      const visited = new Set<string>();

      // BFS up to ~2 directory levels so mention search covers more than just root.
      const queue: Array<{ path?: string; depth: number }> = [{ depth: 0 }];

      while (queue.length && hits.length < 60) {
        const { path, depth } = queue.shift()!;

        let entries: MentionItem[] = [];
        if (path === undefined) {
          entries = rootFiles.map((f) => ({
            name: f.name,
            path: f.path,
            is_directory: f.is_directory,
          }));
        } else {
          if (visited.has(path)) continue;
          visited.add(path);
          try {
            entries = await invoke<MentionItem[]>("list_directory", { path });
          } catch {
            entries = [];
          }
        }

        if (cancelled) return;

        for (const e of entries) {
          if (!e.is_directory) hits.push(e);
          if (e.is_directory && depth < 2) queue.push({ path: e.path, depth: depth + 1 });
        }
      }

      if (cancelled) return;

      const q = query.toLowerCase();
      const filtered = (q
        ? hits.filter(
            (h) =>
              h.name.toLowerCase().includes(q) || h.path.toLowerCase().includes(q)
          )
        : hits
      )
        .sort((a, b) => {
          const aName = a.name.toLowerCase();
          const bName = b.name.toLowerCase();
          // Prefer filename prefix matches.
          const aPrefix = aName.startsWith(q) ? 0 : 1;
          const bPrefix = bName.startsWith(q) ? 0 : 1;
          if (aPrefix !== bPrefix) return aPrefix - bPrefix;
          return aName.localeCompare(bName);
        })
        .slice(0, 10);

      setResults(filtered);
    })();

    return () => {
      cancelled = true;
    };
  }, [query, enabled, workspace, rootFiles]);

  return results;
}

export function MentionMenu({
  items,
  activeIndex,
  onSelect,
  onHover,
}: {
  items: MentionItem[];
  activeIndex: number;
  onSelect: (item: MentionItem) => void;
  onHover: (index: number) => void;
}) {
  if (items.length === 0) {
    return (
      <div className="absolute bottom-full left-0 right-0 mb-2 rounded-md border border-[var(--color-border)] bg-[var(--color-bg-panel)] shadow-xl p-3 text-[12px] text-white/50">
        No files match.
      </div>
    );
  }

  return (
    <div className="absolute bottom-full left-0 right-0 mb-2 rounded-md border border-[var(--color-border)] bg-[var(--color-bg-panel)] shadow-xl overflow-hidden max-h-[260px] overflow-y-auto">
      {items.map((item, i) => {
        const { Icon, color } = getFileIcon(item.name, item.is_directory);
        const isActive = i === activeIndex;
        return (
          <button
            key={item.path}
            onMouseEnter={() => onHover(i)}
            onClick={() => onSelect(item)}
            className={cx(
              "w-full flex items-center gap-2 px-3 py-1.5 text-left text-[12px]",
              isActive ? "bg-[#094771] text-white" : "text-white/80 hover:bg-white/5"
            )}
          >
            <Icon size={13} style={{ color }} className="shrink-0" />
            <span className="truncate">{basename(item.path)}</span>
            <span className="ml-auto truncate text-[11px] text-white/40">
              {item.path}
            </span>
          </button>
        );
      })}
    </div>
  );
}
