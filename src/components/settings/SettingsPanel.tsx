import { useEffect, useState } from "react";
import { Eye, EyeOff, KeyRound, Moon, Palette, X } from "lucide-react";
import { useAppStore } from "../../stores/appStore";
import { cx } from "../../lib/utils";

type Theme = "dark" | "midnight" | "dim";

const THEMES: { id: Theme; label: string; swatch: string; accent: string }[] = [
  { id: "dark", label: "Default", swatch: "#0b0d10", accent: "#4a9eff" },
  { id: "midnight", label: "Midnight", swatch: "#000000", accent: "#8b5cf6" },
  { id: "dim", label: "Dim", swatch: "#22272e", accent: "#539bf5" },
];

export function SettingsPanel() {
  const open = useAppStore((s) => s.settingsOpen);
  const close = useAppStore((s) => s.closeSettings);
  const apiKey = useAppStore((s) => s.apiKey);
  const setApiKey = useAppStore((s) => s.setApiKey);
  const theme = useAppStore((s) => s.theme);
  const setTheme = useAppStore((s) => s.setTheme);

  const [keyDraft, setKeyDraft] = useState(apiKey);
  const [showKey, setShowKey] = useState(false);

  useEffect(() => {
    if (open) setKeyDraft(apiKey);
  }, [open, apiKey]);

  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close();
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, close]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="w-[min(640px,92vw)] max-h-[82vh] flex flex-col rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-elev)] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center px-4 h-11 border-b border-[var(--color-border)] shrink-0">
          <span className="text-[13px] font-semibold text-white/90">Settings</span>
          <div className="flex-1" />
          <button
            onClick={close}
            className="h-7 w-7 flex items-center justify-center rounded text-white/55 hover:text-white hover:bg-white/[0.06]"
            aria-label="Close settings"
          >
            <X size={14} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-7">
          {/* API key */}
          <Section
            icon={<KeyRound size={13} className="text-amber-400" />}
            title="OpenAI API key"
            body="Stored locally in this app. Never sent anywhere except directly to OpenAI."
          >
            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <input
                  type={showKey ? "text" : "password"}
                  placeholder="sk-..."
                  value={keyDraft}
                  onChange={(e) => setKeyDraft(e.target.value)}
                  className="w-full bg-[var(--color-bg)] border border-[var(--color-border)] focus:border-[var(--color-accent)] outline-none rounded-md pl-3 pr-9 py-2 text-[12.5px] font-mono text-white"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((v) => !v)}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 h-6 w-6 flex items-center justify-center rounded text-white/45 hover:text-white hover:bg-white/[0.06]"
                  aria-label={showKey ? "Hide key" : "Show key"}
                >
                  {showKey ? <EyeOff size={12} /> : <Eye size={12} />}
                </button>
              </div>
              <button
                onClick={() => {
                  setApiKey(keyDraft);
                }}
                disabled={!keyDraft || keyDraft === apiKey}
                className="shrink-0 px-3 py-2 rounded-md bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] text-white text-[12px] font-medium disabled:opacity-50"
              >
                Save
              </button>
            </div>
          </Section>

          {/* Theme */}
          <Section
            icon={<Palette size={13} className="text-[var(--color-accent)]" />}
            title="Theme"
            body="More dark variants available; light theme is in progress."
          >
            <div className="grid grid-cols-3 gap-2">
              {THEMES.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setTheme(t.id)}
                  className={cx(
                    "group relative rounded-md border p-2.5 text-left transition-colors",
                    theme === t.id
                      ? "border-[var(--color-accent)] bg-[var(--color-accent)]/[0.06]"
                      : "border-[var(--color-border)] hover:border-[var(--color-border-strong)] bg-[var(--color-bg)]"
                  )}
                >
                  <div className="flex items-center gap-2 mb-2">
                    <span
                      className="w-5 h-5 rounded border border-[var(--color-border)]"
                      style={{ background: t.swatch }}
                    />
                    <span className="w-3.5 h-3.5 rounded-full" style={{ background: t.accent }} />
                    <div className="flex-1" />
                    {theme === t.id && (
                      <span className="text-[10px] text-[var(--color-accent)] font-semibold uppercase tracking-wide">
                        Active
                      </span>
                    )}
                  </div>
                  <div className="text-[12px] font-medium text-white/85">{t.label}</div>
                </button>
              ))}
            </div>
          </Section>

          {/* Model */}
          <Section
            icon={<Moon size={13} className="text-white/50" />}
            title="Model"
            body="Agora is currently locked to a single fast OpenAI model. A picker with multiple providers is on the roadmap."
          >
            <div className="flex items-center gap-2">
              <div className="flex-1 min-w-0 rounded-md border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2 text-[12.5px] font-mono text-white/75 truncate">
                gpt-5.4-nano-2026-03-17
              </div>
              <div className="shrink-0 px-2 py-1 rounded bg-white/[0.04] text-[10.5px] text-white/45 uppercase tracking-wider font-semibold">
                OpenAI
              </div>
            </div>
          </Section>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end px-4 h-11 border-t border-[var(--color-border)] shrink-0 text-[11px] text-white/40">
          Press <kbd className="ml-1.5 font-mono text-white/55 border border-[var(--color-border)] rounded px-1.5 py-0.5">Esc</kbd>
          <span className="ml-1.5">to close</span>
        </div>
      </div>
    </div>
  );
}

function Section({
  icon,
  title,
  body,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  body?: string;
  children: React.ReactNode;
}) {
  return (
    <section>
      <div className="flex items-center gap-2 mb-1">
        {icon}
        <h3 className="text-[12.5px] font-semibold text-white/90">{title}</h3>
      </div>
      {body && (
        <p className="text-[11.5px] text-white/45 mb-2.5 leading-relaxed">{body}</p>
      )}
      {children}
    </section>
  );
}
