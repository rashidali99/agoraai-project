import { useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { oneDark } from "react-syntax-highlighter/dist/esm/styles/prism";
import {
  Save,
  X as XIcon,
  Edit3,
  FileText,
  Loader2,
  Check,
} from "lucide-react";
import { useAppStore } from "../../stores/appStore";
import { cx, basename } from "../../lib/utils";

/**
 * Read-first inline editor. Loads the file from disk, shows syntax-highlighted
 * read-only view by default. Flip to "Edit" to reveal a monospace textarea
 * synced with the file on save. Keeps the UI lightweight — no CodeMirror /
 * Monaco dep — which is fine for occasional quick edits.
 */
export function FileViewer({ path, onClose }: { path: string; onClose: () => void }) {
  const [original, setOriginal] = useState<string | null>(null);
  const [content, setContent] = useState<string>("");
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setOriginal(null);
    setContent("");
    setEditing(false);
    setError(null);
    (async () => {
      try {
        const text = await invoke<string>("read_file", { path });
        if (cancelled) return;
        setOriginal(text);
        setContent(text);
      } catch (e) {
        if (!cancelled) setError(String(e));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [path]);

  const dirty = editing && original !== null && content !== original;
  const language = useMemo(() => detectLanguage(path), [path]);

  const save = async () => {
    if (!dirty || saving) return;
    setSaving(true);
    setError(null);
    try {
      await invoke("write_file", { path, content });
      setOriginal(content);
      setSavedAt(Date.now());
    } catch (e) {
      setError(String(e));
    } finally {
      setSaving(false);
    }
  };

  const revert = () => {
    if (original !== null) setContent(original);
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[var(--color-bg)]">
      {/* Editor header */}
      <div className="h-11 shrink-0 flex items-center gap-2 pl-4 pr-2 border-b border-[var(--color-border)]">
        <FileText size={13} className="text-white/45 shrink-0" />
        <span className="text-[12.5px] font-medium text-white/90 truncate">
          {basename(path)}
        </span>
        <span className="text-[11px] text-white/35 font-mono truncate">{path}</span>
        {dirty && (
          <span className="inline-flex items-center gap-1 text-[10.5px] text-amber-300 bg-amber-500/10 px-1.5 py-0.5 rounded">
            unsaved
          </span>
        )}
        {savedAt && !dirty && Date.now() - savedAt < 2000 && (
          <span className="inline-flex items-center gap-1 text-[10.5px] text-emerald-300">
            <Check size={10} /> saved
          </span>
        )}

        <div className="flex-1" />

        {editing ? (
          <>
            <button
              onClick={revert}
              disabled={!dirty || saving}
              className="h-7 px-2.5 rounded text-[11.5px] text-white/70 hover:text-white hover:bg-white/[0.06] disabled:opacity-40 disabled:cursor-not-allowed"
              title="Revert unsaved changes"
            >
              Revert
            </button>
            <button
              onClick={save}
              disabled={!dirty || saving}
              className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] text-white text-[11.5px] font-medium disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {saving ? <Loader2 size={11} className="animate-spin" /> : <Save size={11} />}
              Save
            </button>
            <button
              onClick={() => {
                setEditing(false);
                revert();
              }}
              className="h-7 px-2 text-white/60 hover:text-white hover:bg-white/[0.06] rounded text-[11.5px]"
              title="Stop editing"
            >
              Done
            </button>
          </>
        ) : (
          <button
            onClick={() => setEditing(true)}
            className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded text-[11.5px] text-white/75 hover:bg-white/[0.06]"
            title="Edit this file"
          >
            <Edit3 size={11} />
            Edit
          </button>
        )}

        <button
          onClick={onClose}
          aria-label="Close file"
          className="h-7 w-7 flex items-center justify-center rounded text-white/55 hover:text-white hover:bg-white/[0.06]"
          title="Close (returns to chat)"
        >
          <XIcon size={13} />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 min-h-0 overflow-auto">
        {error && (
          <div className="m-4 p-3 rounded bg-red-500/10 border border-red-500/25 text-[12px] text-red-300">
            {error}
          </div>
        )}
        {original === null && !error && (
          <div className="p-6 text-[12px] text-white/45 flex items-center gap-2">
            <Loader2 size={12} className="animate-spin" /> Loading…
          </div>
        )}

        {original !== null && !editing && (
          <SyntaxHighlighter
            language={language}
            style={oneDark as Record<string, React.CSSProperties>}
            showLineNumbers
            lineNumberStyle={{ color: "rgba(255,255,255,0.2)", fontSize: "10.5px" }}
            customStyle={{
              margin: 0,
              padding: "14px 16px",
              fontSize: "12.5px",
              lineHeight: 1.55,
              background: "transparent",
            }}
            codeTagProps={{ style: { fontFamily: "inherit" } }}
          >
            {content}
          </SyntaxHighlighter>
        )}

        {original !== null && editing && (
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            spellCheck={false}
            wrap="off"
            className={cx(
              "w-full h-full min-h-[80vh] px-4 py-3 bg-transparent outline-none resize-none",
              "font-mono text-[12.5px] leading-[1.55] text-white/85",
              "border-0 whitespace-pre"
            )}
            onKeyDown={(e) => {
              // Tab inserts two spaces instead of blurring.
              if (e.key === "Tab") {
                e.preventDefault();
                const el = e.currentTarget;
                const { selectionStart, selectionEnd, value } = el;
                const next =
                  value.slice(0, selectionStart) +
                  "  " +
                  value.slice(selectionEnd);
                setContent(next);
                requestAnimationFrame(() => {
                  el.selectionStart = el.selectionEnd = selectionStart + 2;
                });
              } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
                e.preventDefault();
                save();
              }
            }}
          />
        )}
      </div>
    </div>
  );
}

/** Map common extensions to Prism language ids. */
function detectLanguage(path: string): string {
  const ext = path.split(".").pop()?.toLowerCase() ?? "";
  switch (ext) {
    case "ts":
    case "tsx":
    case "mts":
    case "cts":
      return "typescript";
    case "js":
    case "jsx":
    case "mjs":
    case "cjs":
      return "javascript";
    case "rs":
      return "rust";
    case "py":
      return "python";
    case "go":
      return "go";
    case "java":
      return "java";
    case "kt":
      return "kotlin";
    case "c":
    case "h":
      return "c";
    case "cpp":
    case "cc":
    case "hpp":
      return "cpp";
    case "cs":
      return "csharp";
    case "rb":
      return "ruby";
    case "php":
      return "php";
    case "swift":
      return "swift";
    case "scala":
      return "scala";
    case "sh":
    case "bash":
    case "zsh":
      return "bash";
    case "html":
    case "htm":
      return "markup";
    case "css":
    case "scss":
    case "less":
      return "css";
    case "md":
    case "mdx":
      return "markdown";
    case "toml":
      return "toml";
    case "yml":
    case "yaml":
      return "yaml";
    case "json":
      return "json";
    case "svelte":
      return "svelte";
    case "vue":
      return "markup";
    default:
      return "text";
  }
}
