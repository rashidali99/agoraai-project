import { useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ChevronRight,
  Info,
  Loader2,
  RefreshCw,
  Lightbulb,
  FileText,
  CheckCircle2,
} from "lucide-react";
import { useAppStore } from "../../stores/appStore";
import { getFileIcon } from "../../lib/fileIcons";
import { basename, cx } from "../../lib/utils";
import type { Diagnostic, DiagnosticSeverity } from "../../types";

const SEVERITY_ORDER: Record<DiagnosticSeverity, number> = {
  error: 0,
  warning: 1,
  info: 2,
  hint: 3,
};

export function ProblemsPanel() {
  const report = useAppStore((s) => s.diagnostics);
  const running = useAppStore((s) => s.isRunningDiagnostics);
  const workspace = useAppStore((s) => s.workspace);
  const runDiagnostics = useAppStore((s) => s.runDiagnostics);
  const openFile = useAppStore((s) => s.openFile);

  const grouped = useMemo(() => groupByFile(report?.diagnostics ?? []), [report]);
  const errorCount = report?.diagnostics.filter((d) => d.severity === "error").length ?? 0;
  const warnCount = report?.diagnostics.filter((d) => d.severity === "warning").length ?? 0;

  return (
    <div className="h-full min-h-0 flex flex-col bg-[var(--color-bg-panel)]">
      {/* Header */}
      <div className="shrink-0 border-b border-[var(--color-border)]">
        <div className="h-10 flex items-center pl-3 pr-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-white/60">
            Problems
          </span>
          <div className="flex-1" />
          {report && (
            <div className="flex items-center gap-2 text-[11px] text-white/55 mr-2">
              <span className="inline-flex items-center gap-1">
                <AlertCircle size={11} className="text-red-400" />
                {errorCount}
              </span>
              <span className="inline-flex items-center gap-1">
                <AlertTriangle size={11} className="text-amber-300" />
                {warnCount}
              </span>
            </div>
          )}
          <button
            onClick={() => runDiagnostics()}
            disabled={!workspace || running}
            title="Run diagnostics"
            className="shrink-0 h-6 w-6 flex items-center justify-center rounded text-white/60 hover:text-white hover:bg-white/[0.06] disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {running ? (
              <Loader2 size={13} className="animate-spin" />
            ) : (
              <RefreshCw size={13} />
            )}
          </button>
        </div>
        {workspace && (
          <div className="h-6 pl-3 pr-2 flex items-center text-[10.5px] text-white/35 font-mono truncate border-t border-[var(--color-border)]/50">
            Scope: {workspace.split(/[\\/]/).pop()}
          </div>
        )}
      </div>

      {/* Body */}
      <div className="flex-1 min-h-0 overflow-y-auto">
        {!workspace ? (
          <EmptyState
            icon={<FileText size={28} className="text-white/30" />}
            title="No workspace"
            body="Open a folder to see problems detected by language tooling."
          />
        ) : !report && !running ? (
          <div className="px-4 py-8 text-center">
            <FileText size={28} className="text-white/30 mx-auto mb-3" />
            <p className="text-[13px] text-white/70 font-medium mb-1">
              Check your workspace
            </p>
            <p className="text-[11.5px] text-white/45 mb-2 max-w-xs mx-auto leading-relaxed">
              Detects errors and warnings in{" "}
              <span className="font-mono text-white/70 break-all">
                {workspace.split(/[\\/]/).pop() || "this project"}
              </span>{" "}
              using the project's own toolchain.
            </p>
            <p className="text-[11px] text-white/35 mb-4 max-w-xs mx-auto leading-relaxed">
              Runs <span className="font-mono text-white/55">cargo check</span> for Rust
              projects and <span className="font-mono text-white/55">tsc --noEmit</span>{" "}
              for TypeScript. Always scoped to the folder you currently have open.
            </p>
            <button
              onClick={() => runDiagnostics()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] text-white text-[12px] font-medium"
            >
              <RefreshCw size={12} /> Run now
            </button>
          </div>
        ) : running && !report ? (
          <div className="px-4 py-10 text-center">
            <Loader2 size={24} className="text-[var(--color-accent)] animate-spin mx-auto mb-3" />
            <p className="text-[12px] text-white/60">Running diagnostics…</p>
          </div>
        ) : report && report.diagnostics.length === 0 ? (
          <EmptyState
            icon={<CheckCircle2 size={30} className="text-emerald-400" />}
            title="No problems detected"
            body={
              report.tools_run.length > 0
                ? `Ran ${report.tools_run.map((t) => t.tool).join(", ")}.`
                : "Nothing applicable to this workspace."
            }
          />
        ) : (
          <div className="py-1">
            {grouped.map((g) => (
              <FileGroup
                key={g.path}
                path={g.path}
                diagnostics={g.diagnostics}
                onOpen={(d) => {
                  void openFile(d.path);
                }}
              />
            ))}
          </div>
        )}

        {/* Tool status footer */}
        {report && report.tools_run.some((t) => !t.ok) && (
          <div className="mt-2 mx-3 mb-3 rounded border border-amber-500/20 bg-amber-500/[0.04] px-3 py-2 text-[11px] text-amber-200/80">
            {report.tools_run
              .filter((t) => !t.ok)
              .map((t) => (
                <div key={t.tool}>
                  <span className="font-mono text-amber-200">{t.tool}</span>: {t.note}
                </div>
              ))}
          </div>
        )}
      </div>
    </div>
  );
}

function FileGroup({
  path,
  diagnostics,
  onOpen,
}: {
  path: string;
  diagnostics: Diagnostic[];
  onOpen: (d: Diagnostic) => void;
}) {
  const [open, setOpen] = useState(true);
  const { Icon, color } = getFileIcon(basename(path), false);

  return (
    <div className="border-b border-[var(--color-border)]/60 last:border-b-0">
      <button
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center gap-1.5 pl-2 pr-3 py-1.5 hover:bg-white/[0.03] text-left"
      >
        <ChevronRight
          size={12}
          className={cx("text-white/40 transition-transform shrink-0", open && "rotate-90")}
        />
        <Icon size={13} style={{ color }} className="shrink-0" />
        <span className="text-[12.5px] text-white/85 truncate">{basename(path)}</span>
        <span className="text-[11px] text-white/35 truncate">{path}</span>
        <div className="flex-1" />
        <span className="text-[10.5px] text-white/45 font-mono shrink-0">
          {diagnostics.length}
        </span>
      </button>
      {open && (
        <div>
          {diagnostics.map((d, i) => (
            <DiagnosticRow key={`${d.path}-${d.line}-${d.column}-${i}`} d={d} onClick={() => onOpen(d)} />
          ))}
        </div>
      )}
    </div>
  );
}

function DiagnosticRow({ d, onClick }: { d: Diagnostic; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="w-full flex items-start gap-2 pl-8 pr-3 py-1 hover:bg-white/[0.03] text-left"
    >
      <SeverityIcon severity={d.severity} />
      <div className="flex-1 min-w-0">
        <div className="text-[12px] text-white/80 leading-snug">
          {d.message}
        </div>
        <div className="flex items-center gap-1.5 mt-0.5 text-[10.5px] text-white/40">
          <span className="font-mono text-white/55">{d.source}</span>
          <span>·</span>
          <span className="font-mono">{d.code}</span>
          <span>·</span>
          <span>
            {d.line}:{d.column}
          </span>
        </div>
      </div>
    </button>
  );
}

function SeverityIcon({ severity }: { severity: DiagnosticSeverity }) {
  const common = "shrink-0 mt-[2px]";
  switch (severity) {
    case "error":
      return <AlertCircle size={12} className={cx(common, "text-red-400")} />;
    case "warning":
      return <AlertTriangle size={12} className={cx(common, "text-amber-300")} />;
    case "info":
      return <Info size={12} className={cx(common, "text-blue-300")} />;
    case "hint":
      return <Lightbulb size={12} className={cx(common, "text-white/40")} />;
  }
}

function EmptyState({
  icon,
  title,
  body,
}: {
  icon: React.ReactNode;
  title: string;
  body: string;
}) {
  return (
    <div className="px-4 py-10 text-center">
      <div className="mb-3 flex justify-center">{icon}</div>
      <p className="text-[13px] text-white/75 font-medium mb-1">{title}</p>
      <p className="text-[11.5px] text-white/45 max-w-xs mx-auto leading-relaxed">
        {body}
      </p>
    </div>
  );
}

function groupByFile(diags: Diagnostic[]): { path: string; diagnostics: Diagnostic[] }[] {
  const map = new Map<string, Diagnostic[]>();
  for (const d of diags) {
    const arr = map.get(d.path) ?? [];
    arr.push(d);
    map.set(d.path, arr);
  }
  // Sort files by worst severity first, then by path.
  return Array.from(map.entries())
    .map(([path, ds]) => ({
      path,
      diagnostics: [...ds].sort((a, b) => {
        const sev = SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity];
        if (sev !== 0) return sev;
        return a.line - b.line || a.column - b.column;
      }),
    }))
    .sort((a, b) => {
      const aSev = Math.min(...a.diagnostics.map((d) => SEVERITY_ORDER[d.severity]));
      const bSev = Math.min(...b.diagnostics.map((d) => SEVERITY_ORDER[d.severity]));
      if (aSev !== bSev) return aSev - bSev;
      return a.path.localeCompare(b.path);
    });
}
