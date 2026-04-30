import { useMemo, useState } from "react";
import { diffLines } from "diff";
import { Columns, Rows3 } from "lucide-react";
import { cx } from "../../lib/utils";

interface DiffViewProps {
  original: string | null;
  updated: string;
  className?: string;
  filePath?: string;
}

interface DiffRow {
  kind: "context" | "added" | "removed";
  text: string;
  oldNo?: number;
  newNo?: number;
}

type ViewMode = "inline" | "split";

function computeRows(original: string, updated: string): DiffRow[] {
  const parts = diffLines(original, updated);
  const rows: DiffRow[] = [];
  let oldNo = 1;
  let newNo = 1;

  for (const part of parts) {
    const lines = part.value.split("\n");
    // `diffLines` preserves trailing newline as an empty final element; drop it.
    if (lines.length && lines[lines.length - 1] === "") lines.pop();

    for (const line of lines) {
      if (part.added) {
        rows.push({ kind: "added", text: line, newNo });
        newNo += 1;
      } else if (part.removed) {
        rows.push({ kind: "removed", text: line, oldNo });
        oldNo += 1;
      } else {
        rows.push({ kind: "context", text: line, oldNo, newNo });
        oldNo += 1;
        newNo += 1;
      }
    }
  }
  return rows;
}

/**
 * Render two parallel columns showing the original file on the left and the
 * updated file on the right, each with its own line numbers. Modified blocks
 * line up across the gutter.
 */
interface SplitRow {
  left?: DiffRow;
  right?: DiffRow;
}

function alignForSplit(rows: DiffRow[]): SplitRow[] {
  const out: SplitRow[] = [];
  let i = 0;
  while (i < rows.length) {
    const r = rows[i];
    if (r.kind === "context") {
      out.push({ left: r, right: r });
      i++;
      continue;
    }
    // Collect a run of consecutive added/removed.
    const removed: DiffRow[] = [];
    const added: DiffRow[] = [];
    while (i < rows.length && rows[i].kind !== "context") {
      if (rows[i].kind === "removed") removed.push(rows[i]);
      else added.push(rows[i]);
      i++;
    }
    const len = Math.max(removed.length, added.length);
    for (let k = 0; k < len; k++) {
      out.push({ left: removed[k], right: added[k] });
    }
  }
  return out;
}

export function DiffView({ original, updated, className, filePath }: DiffViewProps) {
  const [mode, setMode] = useState<ViewMode>("inline");

  const rows = useMemo(() => {
    if (original === null) {
      // New file: show every line as added.
      return updated.split("\n").map((text, i) => ({
        kind: "added" as const,
        text,
        newNo: i + 1,
      }));
    }
    return computeRows(original, updated);
  }, [original, updated]);

  const { added, removed } = useMemo(() => {
    let a = 0;
    let r = 0;
    for (const row of rows) {
      if (row.kind === "added") a++;
      else if (row.kind === "removed") r++;
    }
    return { added: a, removed: r };
  }, [rows]);

  const splitRows = useMemo(() => (mode === "split" ? alignForSplit(rows) : []), [mode, rows]);
  const isNewFile = original === null;

  return (
    <div
      className={cx(
        "rounded-md border border-[var(--color-border)] bg-[#0a0d10] overflow-hidden",
        className
      )}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-[var(--color-border)] bg-[#0e1116]">
        <div className="flex items-center gap-3 text-[11px] min-w-0">
          {filePath && (
            <span className="text-white/55 font-mono truncate" title={filePath}>
              {filePath}
            </span>
          )}
          {isNewFile && (
            <span className="shrink-0 px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px] font-medium">
              NEW FILE
            </span>
          )}
          <span className="shrink-0 text-green-400">+{added}</span>
          <span className="shrink-0 text-red-400">-{removed}</span>
        </div>
        <div className="flex items-center gap-0.5 shrink-0 bg-white/[0.04] rounded p-0.5" role="tablist">
          <ViewModeButton
            active={mode === "inline"}
            onClick={() => setMode("inline")}
            icon={<Rows3 size={11} />}
            label="Inline"
          />
          <ViewModeButton
            active={mode === "split"}
            onClick={() => setMode("split")}
            icon={<Columns size={11} />}
            label="Split"
            disabled={isNewFile}
          />
        </div>
      </div>

      {/* Body */}
      <div className="overflow-auto font-mono text-[12px] leading-[1.55] max-h-[70vh]">
        {mode === "inline" ? (
          <InlineDiff rows={rows} />
        ) : (
          <SplitDiff rows={splitRows} />
        )}
      </div>
    </div>
  );
}

function InlineDiff({ rows }: { rows: DiffRow[] }) {
  return (
    <table className="w-full border-collapse">
      <tbody>
        {rows.map((row, i) => (
          <tr
            key={i}
            className={cx(
              row.kind === "added" && "bg-green-500/[0.08]",
              row.kind === "removed" && "bg-red-500/[0.10]"
            )}
          >
            <td className="select-none text-right pr-2 pl-3 text-white/30 w-10 border-r border-[var(--color-border)]">
              {row.oldNo ?? ""}
            </td>
            <td className="select-none text-right pr-2 pl-2 text-white/30 w-10 border-r border-[var(--color-border)]">
              {row.newNo ?? ""}
            </td>
            <td
              className={cx(
                "pl-3 pr-3 whitespace-pre",
                row.kind === "added" && "text-green-300",
                row.kind === "removed" && "text-red-300",
                row.kind === "context" && "text-white/80"
              )}
            >
              <span className="select-none text-white/30 inline-block w-3">
                {row.kind === "added" ? "+" : row.kind === "removed" ? "-" : " "}
              </span>
              {row.text || " "}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function SplitDiff({ rows }: { rows: SplitRow[] }) {
  return (
    <div className="grid grid-cols-2 min-w-full">
      <table className="w-full border-collapse border-r border-[var(--color-border)]">
        <tbody>
          {rows.map((r, i) => (
            <tr
              key={`l-${i}`}
              className={cx(
                r.left?.kind === "removed" && "bg-red-500/[0.10]",
                !r.left && "bg-white/[0.02]"
              )}
            >
              <td className="select-none text-right pr-2 pl-3 text-white/30 w-10 border-r border-[var(--color-border)]">
                {r.left?.oldNo ?? ""}
              </td>
              <td
                className={cx(
                  "pl-3 pr-3 whitespace-pre",
                  r.left?.kind === "removed" && "text-red-300",
                  r.left?.kind === "context" && "text-white/80"
                )}
              >
                {r.left?.text ?? ""}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <table className="w-full border-collapse">
        <tbody>
          {rows.map((r, i) => (
            <tr
              key={`r-${i}`}
              className={cx(
                r.right?.kind === "added" && "bg-green-500/[0.08]",
                !r.right && "bg-white/[0.02]"
              )}
            >
              <td className="select-none text-right pr-2 pl-3 text-white/30 w-10 border-r border-[var(--color-border)]">
                {r.right?.newNo ?? ""}
              </td>
              <td
                className={cx(
                  "pl-3 pr-3 whitespace-pre",
                  r.right?.kind === "added" && "text-green-300",
                  r.right?.kind === "context" && "text-white/80"
                )}
              >
                {r.right?.text ?? ""}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ViewModeButton({
  active,
  onClick,
  icon,
  label,
  disabled,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      role="tab"
      aria-selected={active}
      className={cx(
        "inline-flex items-center gap-1 h-5 px-2 rounded text-[10.5px] font-medium transition-colors",
        active
          ? "bg-white/[0.08] text-white"
          : "text-white/55 hover:text-white/85 hover:bg-white/[0.04]",
        disabled && "opacity-40 cursor-not-allowed"
      )}
      title={disabled ? "Side-by-side not available for new files" : label}
    >
      {icon}
      {label}
    </button>
  );
}
