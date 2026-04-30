import { useEffect, useState } from "react";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import {
  Sparkles,
  Key,
  FolderOpen,
  Palette,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  Eye,
  EyeOff,
} from "lucide-react";
import { useAppStore } from "../../stores/appStore";
import { cx, basename } from "../../lib/utils";

/**
 * First-run onboarding. Four tiny steps that prime the user for a productive
 * first session:
 *   1. Welcome + pitch
 *   2. OpenAI API key (required for streaming + embeddings)
 *   3. Theme pick
 *   4. Pick a workspace folder
 *
 * Dismissible at any time; progress is preserved in the store so a half-filled
 * API key isn't lost if the user clicks away.
 */
export function OnboardingWizard() {
  const isOpen = useAppStore((s) => s.onboardingOpen);
  const close = useAppStore((s) => s.closeOnboarding);
  if (!isOpen) return null;
  return <Wizard onDone={close} />;
}

function Wizard({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState(0);
  const steps = ["Welcome", "API key", "Theme", "Workspace"];
  const total = steps.length;

  const next = () => setStep((s) => Math.min(total - 1, s + 1));
  const back = () => setStep((s) => Math.max(0, s - 1));

  // Dismiss on Escape so users are never trapped behind the overlay.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onDone();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onDone]);

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center px-6">
      <button
        aria-label="Skip onboarding"
        onClick={onDone}
        className="absolute inset-0 bg-black/70 backdrop-blur-md"
      />
      <div className="relative w-full max-w-[520px] rounded-2xl bg-[var(--color-panel)] border border-[var(--color-border)] shadow-2xl overflow-hidden">
        {/* Header / step dots */}
        <div className="px-6 pt-6 pb-2 flex items-center gap-2">
          {steps.map((_, i) => (
            <div
              key={i}
              className={cx(
                "h-1 flex-1 rounded-full transition-colors",
                i <= step ? "bg-[var(--color-accent)]" : "bg-white/[0.08]"
              )}
            />
          ))}
        </div>

        <div className="px-8 pt-4 pb-6 min-h-[380px] flex flex-col">
          {step === 0 && <WelcomeStep />}
          {step === 1 && <ApiKeyStep />}
          {step === 2 && <ThemeStep />}
          {step === 3 && <WorkspaceStep />}
        </div>

        {/* Footer */}
        <div className="px-6 pb-5 pt-2 flex items-center justify-between border-t border-[var(--color-border)] bg-white/[0.01]">
          <button
            onClick={onDone}
            className="text-[12px] text-white/45 hover:text-white/75"
          >
            Skip
          </button>
          <div className="flex items-center gap-2">
            {step > 0 && (
              <button
                onClick={back}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md text-[12.5px] text-white/75 hover:bg-white/[0.06]"
              >
                <ArrowLeft size={13} />
                Back
              </button>
            )}
            {step < total - 1 && (
              <button
                onClick={next}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] text-white text-[12.5px] font-medium"
              >
                Next
                <ArrowRight size={13} />
              </button>
            )}
            {step === total - 1 && (
              <button
                onClick={onDone}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] text-white text-[12.5px] font-medium"
              >
                <CheckCircle2 size={13} />
                Get started
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function StepHeader({
  icon,
  title,
  hint,
}: {
  icon: React.ReactNode;
  title: string;
  hint: string;
}) {
  return (
    <div className="flex items-start gap-3 mb-5">
      <div className="w-9 h-9 rounded-lg bg-[var(--color-accent)]/15 text-[var(--color-accent)] flex items-center justify-center">
        {icon}
      </div>
      <div>
        <h2 className="text-[15px] font-semibold text-white mb-0.5">{title}</h2>
        <p className="text-[12px] text-white/55 leading-relaxed">{hint}</p>
      </div>
    </div>
  );
}

function WelcomeStep() {
  return (
    <>
      <StepHeader
        icon={<Sparkles size={16} />}
        title="Welcome to Agora"
        hint="A desktop AI pair-programmer — built on Tauri, powered by your own OpenAI key."
      />
      <div className="space-y-3 text-[12.5px] text-white/80 leading-relaxed">
        <Bullet text="Plan mode drafts changes before touching your files. Build mode actually edits + runs commands." />
        <Bullet text="Every response shows each file read, search, edit, and terminal call — fully transparent." />
        <Bullet text="Your workspace gets indexed locally so the agent can find code by meaning, not just filenames." />
        <Bullet text="Chats, changes, and the index all live on your machine. Nothing leaves your laptop except the LLM calls." />
      </div>
    </>
  );
}

function Bullet({ text }: { text: string }) {
  return (
    <div className="flex items-start gap-2">
      <div className="w-1.5 h-1.5 mt-[7px] rounded-full bg-[var(--color-accent)] shrink-0" />
      <p>{text}</p>
    </div>
  );
}

function ApiKeyStep() {
  const apiKey = useAppStore((s) => s.apiKey);
  const setApiKey = useAppStore((s) => s.setApiKey);
  const [show, setShow] = useState(false);
  return (
    <>
      <StepHeader
        icon={<Key size={16} />}
        title="Connect your OpenAI key"
        hint="Used for chat completions and workspace embeddings. Stored locally in your browser's localStorage."
      />
      <label className="block text-[11.5px] text-white/50 mb-1.5 uppercase tracking-wider">
        API Key
      </label>
      <div className="relative">
        <input
          type={show ? "text" : "password"}
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value)}
          placeholder="sk-…"
          className="w-full h-10 rounded-md bg-white/[0.03] border border-white/10 px-3 pr-10 text-[13px] text-white placeholder-white/30 outline-none focus:border-[var(--color-accent)]/60"
        />
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          className="absolute right-2 top-1/2 -translate-y-1/2 text-white/40 hover:text-white/80 p-1"
        >
          {show ? <EyeOff size={13} /> : <Eye size={13} />}
        </button>
      </div>
      <p className="text-[11px] text-white/35 mt-2.5 leading-relaxed">
        Get one at{" "}
        <span className="text-[var(--color-accent)]">platform.openai.com/api-keys</span>.
        You can change or remove this later in Settings.
      </p>
      <div className="flex-1" />
      <div className="rounded-md bg-white/[0.02] border border-white/[0.06] p-3 text-[11.5px] text-white/55 leading-relaxed mt-3">
        <strong className="text-white/75">Why do we need this?</strong> Agora talks
        directly to OpenAI from your machine. There is no Agora server. Skipping
        this step works, but chat and search won't be functional until a key is set.
      </div>
    </>
  );
}

function ThemeStep() {
  const theme = useAppStore((s) => s.theme);
  const setTheme = useAppStore((s) => s.setTheme);
  const themes: Array<{
    id: "dark" | "midnight" | "dim";
    label: string;
    hint: string;
    bg: string;
    accent: string;
  }> = [
    {
      id: "dark",
      label: "Default",
      hint: "Neutral dark — balanced contrast",
      bg: "#0e0f11",
      accent: "#4a9eff",
    },
    {
      id: "midnight",
      label: "Midnight",
      hint: "Deeper blacks — high contrast",
      bg: "#050608",
      accent: "#7aa5ff",
    },
    {
      id: "dim",
      label: "Dim",
      hint: "Softer grays — easier on the eyes",
      bg: "#1a1b1e",
      accent: "#6bc9ff",
    },
  ];
  return (
    <>
      <StepHeader
        icon={<Palette size={16} />}
        title="Pick a theme"
        hint="All three are dark variants for now. You can switch anytime from the command palette."
      />
      <div className="grid grid-cols-3 gap-2.5">
        {themes.map((t) => {
          const active = theme === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTheme(t.id)}
              className={cx(
                "text-left rounded-lg border p-3 transition-all",
                active
                  ? "border-[var(--color-accent)]/70 ring-1 ring-[var(--color-accent)]/40"
                  : "border-white/10 hover:border-white/25"
              )}
            >
              <div
                className="h-14 rounded mb-2 flex items-end p-1.5"
                style={{ backgroundColor: t.bg }}
              >
                <div
                  className="h-2 w-8 rounded-full"
                  style={{ backgroundColor: t.accent }}
                />
              </div>
              <div className="text-[12px] font-semibold text-white">
                {t.label}
              </div>
              <div className="text-[10.5px] text-white/45 leading-tight mt-0.5">
                {t.hint}
              </div>
            </button>
          );
        })}
      </div>
      <div className="flex-1" />
    </>
  );
}

function WorkspaceStep() {
  const workspace = useAppStore((s) => s.workspace);
  const selectWorkspace = useAppStore((s) => s.selectWorkspace);

  const pick = async () => {
    try {
      const folder = (await openDialog({
        directory: true,
        multiple: false,
        title: "Open workspace folder",
      })) as string | null;
      if (folder) await selectWorkspace(folder);
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <>
      <StepHeader
        icon={<FolderOpen size={16} />}
        title="Open a workspace"
        hint="Agora works best with a real folder. We'll start indexing it in the background as soon as you pick one."
      />
      {workspace ? (
        <div className="rounded-md bg-emerald-500/5 border border-emerald-500/20 p-3 text-[12px] text-emerald-300 flex items-start gap-2">
          <CheckCircle2 size={14} className="mt-0.5 shrink-0" />
          <div>
            <div className="font-semibold">
              Opened {basename(workspace)}
            </div>
            <div className="text-[11px] font-mono text-emerald-300/70 break-all">
              {workspace}
            </div>
            <div className="text-[11px] text-emerald-300/70 mt-1">
              Indexing has started. You'll see progress in the title bar.
            </div>
          </div>
        </div>
      ) : (
        <button
          onClick={pick}
          className="w-full rounded-md border border-dashed border-white/15 hover:border-[var(--color-accent)]/60 hover:bg-white/[0.02] transition-colors px-4 py-6 flex flex-col items-center gap-2 text-white/65"
        >
          <FolderOpen size={22} />
          <span className="text-[13px] font-medium text-white/85">
            Choose a folder…
          </span>
          <span className="text-[11px] text-white/45">
            You can change this later from the sidebar.
          </span>
        </button>
      )}
      <div className="flex-1" />
      <div className="rounded-md bg-white/[0.02] border border-white/[0.06] p-3 text-[11.5px] text-white/55 leading-relaxed mt-3">
        <strong className="text-white/75">Tip:</strong> drop an{" "}
        <code className="font-mono text-white/75">AGENTS.md</code> file in the
        root and the agent will read it as project-specific instructions on every
        turn.
      </div>
    </>
  );
}
