import { useState } from "react";
import ReactMarkdown from "react-markdown";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { oneDark } from "react-syntax-highlighter/dist/esm/styles/prism";
import { Check, Copy } from "lucide-react";

/**
 * Renders assistant message markdown with Prism-based syntax highlighting for
 * fenced code blocks. Inline code is kept small and monospace to match the
 * existing chrome.
 *
 * `oneDark` ships preconfigured as a JS object styled for a dark background,
 * which harmonizes with all three of our dark themes.
 */
export function MarkdownMessage({ content }: { content: string }) {
  return (
    <div className="markdown text-[var(--color-text)]/88 text-[13.5px] leading-[1.65]">
      <ReactMarkdown
        components={{
          code(props) {
            const { className, children } = props;
            const inline = !className;
            const match = /language-(\w+)/.exec(className || "");
            const text = String(children).replace(/\n$/, "");

            if (inline) {
              return (
                <code className="font-mono text-[0.9em] px-1 py-0.5 rounded bg-white/[0.08]">
                  {children}
                </code>
              );
            }
            const lang = match?.[1] ?? "text";
            return <CodeBlock lang={lang} code={text} />;
          },
          pre({ children }) {
            return <>{children}</>;
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}

function CodeBlock({ lang, code }: { lang: string; code: string }) {
  const [copied, setCopied] = useState(false);

  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="relative group/code my-2.5 rounded-md border border-[var(--color-border)] bg-black/40 overflow-hidden">
      <div className="flex items-center justify-between px-3 h-7 border-b border-[var(--color-border)] bg-white/[0.02]">
        <span className="text-[10.5px] font-mono text-white/45 uppercase tracking-wider">
          {lang}
        </span>
        <button
          onClick={onCopy}
          title={copied ? "Copied" : "Copy"}
          className="h-6 px-1.5 inline-flex items-center gap-1 rounded text-[10.5px] text-white/55 hover:text-white hover:bg-white/[0.06] opacity-0 group-hover/code:opacity-100 transition-opacity"
        >
          {copied ? <Check size={11} /> : <Copy size={11} />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <SyntaxHighlighter
        language={lang}
        style={oneDark}
        wrapLongLines={false}
        customStyle={{
          margin: 0,
          padding: "12px 14px",
          background: "transparent",
          fontSize: 12,
          lineHeight: 1.55,
        }}
        codeTagProps={{
          style: {
            fontFamily: "var(--font-mono)",
          },
        }}
      >
        {code}
      </SyntaxHighlighter>
    </div>
  );
}
