import React, { useState, useCallback, useEffect, useRef, useMemo } from "react";
import { useAppStore } from "./stores/appStore";
import { ThemeProvider, useTheme } from "./lib/theme";
import { useToast } from "./hooks/use-toast";
import {
  mockProjects, mockChangelog, mockProviders, mockMCPServers,
  mockAgents, mockSkills, mockDetectedConfigs, mockFlowReport, mockCommands,
  mockMessages, defaultTodos, mockPlanSteps, mockWorkspaceFiles, defaultTabs,
  supportedProviders, getContextBreakdown, getModelLimit, mockIndexingStatus,
  modelSupportsImages, mockFileContents,
} from "./lib/mock-data";
import {
  Mode, AppView, Project, Session, ChatMessage as AgoraChatMessage, TodoItem, PlanStep, ChangelogEntry,
  TabItem, PlanReference, BuildSummaryReference, ClarificationAnswer,
  Plan, SelectionComment, ReviewPolicy, ThinkingLevel,
  IndexingStatus, AttachedImage, WorkspaceFile, AttachedSnippet,
} from "./lib/types";
import { TitleBar } from "./components/agora/TitleBar";
import { Sidebar } from "./components/agora/Sidebar";
import { ChatTimeline } from "./components/agora/ChatTimeline";
import { TodosBar } from "./components/agora/TodosBar";
import { PromptComposer } from "./components/agora/PromptComposer";
import { RightPanel } from "./components/agora/RightPanel";
import { CodeEditor } from "./components/agora/CodeEditor";
import { SettingsOverlay } from "./components/agora/SettingsOverlay";
import { FlowReportComponent } from "./components/agora/FlowReport";
import { PlanViewer } from "./components/agora/PlanViewer";
import { OnboardingFlow } from "./components/agora/OnboardingFlow";
import { AgentStatusBar } from "./components/agora/AgentStatusBar";
import { CommandPalette } from "./components/agora/CommandPalette";
import { GlobalSearch } from "./components/agora/GlobalSearch";
import { IndexingStatusPill } from "./components/agora/IndexingStatusPill";
import { ShortcutsOverlay } from "./components/agora/ShortcutsOverlay";
import { FileText } from "lucide-react";
import { nowStamp } from "./lib/simulator";

function flattenFiles(files: WorkspaceFile[]): WorkspaceFile[] {
  const result: WorkspaceFile[] = [];
  function walk(items: WorkspaceFile[]) {
    for (const item of items) {
      if (item.type === "file") result.push(item);
      if (item.children) walk(item.children);
    }
  }
  walk(files);
  return result;
}

function AppInner() {
  const { toast } = useToast();
  const { themeId, setTheme, themes, currentTheme } = useTheme();

  // Initialize the Tauri backend store
  const initialize = useAppStore((s) => s.initialize);
  useEffect(() => { initialize(); }, [initialize]);

  // ── App State ──
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [view, setView] = useState<AppView>("chat");
  const [mode, setMode] = useState<Mode>("build");
  const modeRef = useRef(mode);
  useEffect(() => { modeRef.current = mode; }, [mode]);
  const [projects, setProjects] = useState<Project[]>(mockProjects);
  const [activeSessionId, setActiveSessionId] = useState<string | null>("sess-1");
  const [messages, setMessages] = useState<AgoraChatMessage[]>(mockMessages);
  const [todos, setTodos] = useState<TodoItem[]>(defaultTodos);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [planSteps, setPlanSteps] = useState<PlanStep[]>(mockPlanSteps);
  const [planComments, setPlanComments] = useState<SelectionComment[]>([]);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [rightPanelOpen, setRightPanelOpen] = useState(true);
  const [changelogEntries, setChangelogEntries] = useState<ChangelogEntry[]>(mockChangelog);
  const [expandedDiffs, setExpandedDiffs] = useState<Set<string>>(new Set());
  const [tabs, setTabs] = useState<TabItem[]>(defaultTabs);
  const [activeTabId, setActiveTabId] = useState("tab-chat");
  const [shouldChatScrollToBottom, setShouldChatScrollToBottom] = useState(false);
  const [contextUsed, setContextUsed] = useState(0);
  const [isPlanUpdating, setIsPlanUpdating] = useState(false);
  const [reviewPolicy, setReviewPolicy] = useState<ReviewPolicy>("manual");
  const [thinkingLevel, setThinkingLevel] = useState<ThinkingLevel>("medium");
  const [activeModel, setActiveModel] = useState<string>(
    mockProviders.find((p) => p.isActive)?.model || "gpt-4o"
  );
  const [attachedSnippets, setAttachedSnippets] = useState<AttachedSnippet[]>([]);
  const [fileScrollLines, setFileScrollLines] = useState<Record<string, number>>({});
  const [indexingStatus, setIndexingStatus] = useState<IndexingStatus>(mockIndexingStatus);
  const [settingsInitialSection, setSettingsInitialSection] = useState<string | null>(null);
  const [autoRunEnabled, setAutoRunEnabled] = useState<boolean>(false);
  const [commandAllowlist, setCommandAllowlist] = useState<string[]>([
    "npm test",
    "npm run build",
    "git status",
  ]);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const [showGlobalSearch, setShowGlobalSearch] = useState(false);
  const [isCompacting, setIsCompacting] = useState(false);

  // ── Context ──
  const availableModels = useMemo(() => {
    const configured = mockProviders.map((p) => p.model);
    const supported = supportedProviders.flatMap((sp) => sp.models);
    return Array.from(new Set([...configured, ...supported]));
  }, []);

  const contextLimit = getModelLimit(activeModel);
  const contextBreakdown = useMemo(
    () => getContextBreakdown(activeModel, contextUsed),
    [activeModel, contextUsed]
  );

  // ── Global keyboard shortcut handler ──
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const isMod = e.ctrlKey || e.metaKey;
      if (e.key === "Escape") {
        if (showCommandPalette) { setShowCommandPalette(false); return; }
        if (showGlobalSearch) { setShowGlobalSearch(false); return; }
        if (showShortcuts) { setShowShortcuts(false); return; }
        return;
      }
      if (!isMod) return;
      if (e.key === "/") { e.preventDefault(); setShowShortcuts((v) => !v); return; }
      if (e.key === "k") { e.preventDefault(); setShowCommandPalette((v) => !v); setShowGlobalSearch(false); return; }
      if (e.key === "p" || e.key === "f") { e.preventDefault(); setShowGlobalSearch((v) => !v); setShowCommandPalette(false); return; }
      if (e.key === ",") { e.preventDefault(); setSettingsInitialSection(null); setView("settings"); return; }
      if (e.key === "n" && !e.shiftKey) { e.preventDefault(); handleNewSession(); return; }
      if (e.key === "c" && e.shiftKey) { e.preventDefault(); setRightPanelOpen((v) => !v); return; }
      if (e.key === "l") {
        e.preventDefault();
        (document.querySelector("[data-composer-textarea]") as HTMLTextAreaElement | null)?.focus();
        return;
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showShortcuts, showCommandPalette, showGlobalSearch]);

  // ── Indexing handlers ──
  const handleStartIndexing = useCallback(() => {
    setIndexingStatus((s) => ({ ...s, state: "indexing", indexedFiles: 0, message: "Indexing codebase…" }));
    let step = 0;
    const total = mockIndexingStatus.totalFiles;
    const tick = setInterval(() => {
      step += Math.max(12, Math.floor(total / 18));
      if (step >= total) {
        clearInterval(tick);
        setIndexingStatus((s) => ({ ...s, state: "ready", indexedFiles: total, totalFiles: total, lastSync: "just now", sizeMb: 12.4, message: "Index is up to date" }));
        toast({ title: "Indexing complete", description: `${total} files indexed.` });
        return;
      }
      setIndexingStatus((s) => ({ ...s, indexedFiles: Math.min(step, total) }));
    }, 180);
  }, [toast]);

  const handleDeleteIndex = useCallback(() => {
    setIndexingStatus((s) => ({ ...s, state: "idle", indexedFiles: 0, lastSync: undefined, sizeMb: 0, message: "Index deleted — click Sync to rebuild" }));
    toast({ title: "Index deleted", description: "You can rebuild it any time from this menu." });
  }, [toast]);

  // ── Tab Management ──
  const openTab = useCallback((tab: TabItem) => {
    setTabs((prev) => {
      if (prev.some((t) => t.id === tab.id)) return prev;
      return [...prev, tab];
    });
    setActiveTabId(tab.id);
  }, []);

  const closeTab = useCallback(
    (tabId: string) => {
      setTabs((prev) => {
        const next = prev.filter((t) => t.id !== tabId);
        if (activeTabId === tabId && next.length > 0) {
          setActiveTabId(next[next.length - 1].id);
        }
        return next;
      });
    },
    [activeTabId]
  );

  // ── Plan/build summary open handlers ──
  const handleOpenPlan = useCallback(
    (planRef: PlanReference) => {
      openTab({ id: "tab-plan", type: "plan", title: planRef.title, isClosable: true });
    },
    [openTab]
  );

  const handleOpenBuildSummary = useCallback(
    (buildRef: BuildSummaryReference) => {
      openTab({ id: "tab-flow-report", type: "flow-report", title: buildRef.title, isClosable: true });
    },
    [openTab]
  );

  const handleFileSelect = useCallback((path: string) => {
    const tabId = `tab-file-${path}`;
    openTab({ id: tabId, type: "file", title: path.split("/").pop() || path, isClosable: true, filePath: path });
  }, [openTab]);

  const handleOpenFile = useCallback((path: string, line?: number) => {
    handleFileSelect(path);
    if (line && line > 1) {
      setFileScrollLines((prev) => ({ ...prev, [path]: line }));
    }
  }, [handleFileSelect]);

  const changedFiles = useMemo(() => changelogEntries.map((e) => ({ path: e.filePath, status: e.status })), [changelogEntries]);

  const toggleSet = useCallback(
    (setter: React.Dispatch<React.SetStateAction<Set<string>>>, id: string) => {
      setter((prev) => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; });
    },
    []
  );
  const handleToggleDiff = useCallback((id: string) => toggleSet(setExpandedDiffs, id), [toggleSet]);

  // ── Plan comments / review ──
  const handleAddPlanComment = useCallback((comment: SelectionComment) => {
    setPlanComments((prev) => [...prev, comment]);
    toast({ title: "Comment added", description: 'Click "Review" to send your comments to the AI.' });
  }, [toast]);

  const handleRemovePlanComment = useCallback((id: string) => {
    setPlanComments((prev) => prev.filter((c) => c.id !== id));
  }, []);

  const handleReviewPlan = useCallback(() => {
    toast({ title: "Plan review", description: "Plan review submitted." });
    setPlanComments((prev) => prev.map((c) => ({ ...c, status: "resolved" as const })));
  }, [toast]);

  const handleExecutePlan = useCallback(() => {
    setMode("build");
    setActiveTabId("tab-chat");
  }, []);

  // ── Session / Project ──
  const handleSessionSelect = useCallback((sessionId: string) => { setActiveSessionId(sessionId); }, []);

  const activeProjectId = useMemo(() => {
    for (const p of projects) {
      if (p.sessions.some((s) => s.id === activeSessionId)) return p.id;
    }
    return projects[0]?.id ?? "proj-1";
  }, [projects, activeSessionId]);

  const handleNewSession = useCallback(() => {
    const id = `sess-${Date.now()}`;
    const newSession: Session = { id, name: "New chat", timestamp: "Just now", isActive: true, mode: "plan", messages: [], todos: [], contextUsed: 0, contextLimit };
    setProjects((ps) => ps.map((p) => {
      if (p.id !== activeProjectId) return p;
      return { ...p, isExpanded: true, sessions: [newSession, ...p.sessions.map((s) => ({ ...s, isActive: false }))] };
    }));
    setActiveSessionId(id);
    setMessages([]);
    setTodos([]);
    setPlan(null);
    setPlanSteps([]);
    setPlanComments([]);
    setChangelogEntries([]);
    setContextUsed(0);
    setExpandedDiffs(new Set());
    setTabs(defaultTabs);
    setActiveTabId("tab-chat");
    setMode("plan");
    toast({ title: "New session", description: "Started a fresh chat in this project." });
  }, [activeProjectId, contextLimit, toast]);

  const handleToggleProject = useCallback((projectId: string) => {
    setProjects((prev) => prev.map((p) => (p.id === projectId ? { ...p, isExpanded: !p.isExpanded } : p)));
  }, []);

  const handleRenameSession = useCallback((projectId: string, sessionId: string, newName: string) => {
    setProjects((prev) => prev.map((p) => p.id === projectId ? { ...p, sessions: p.sessions.map((s) => (s.id === sessionId ? { ...s, name: newName } : s)) } : p));
  }, []);

  const handleDeleteSession = useCallback((projectId: string, sessionId: string) => {
    setProjects((prev) => prev.map((p) => p.id === projectId ? { ...p, sessions: p.sessions.filter((s) => s.id !== sessionId) } : p));
  }, []);

  // ── Send Message ──
  const handleSendMessage = useCallback(
    (content: string, attachedFiles?: WorkspaceFile[], attachedImages?: AttachedImage[], attachedSnippetsArg?: AttachedSnippet[]) => {
      const finalSnippets = attachedSnippetsArg || attachedSnippets;
      const newMsg: AgoraChatMessage = {
        id: `msg-${Date.now()}`,
        role: "user",
        content,
        timestamp: nowStamp(),
        attachedImages: attachedImages && attachedImages.length > 0 ? attachedImages : undefined,
        attachedFiles: attachedFiles && attachedFiles.length > 0 ? attachedFiles : undefined,
        attachedSnippets: finalSnippets.length > 0 ? finalSnippets : undefined,
      };
      setMessages((prev) => [...prev, newMsg]);
      setAttachedSnippets([]);
    },
    [attachedSnippets]
  );

  const handleAddSnippet = useCallback((snippet: AttachedSnippet) => {
    setAttachedSnippets((prev) => { if (prev.some((s) => s.id === snippet.id)) return prev; return [...prev, snippet]; });
    toast({ title: "Snippet added", description: `${snippet.filePath}:${snippet.startLine}-${snippet.endLine}` });
  }, [toast]);

  const handleSubmitClarification = useCallback(
    (messageId: string, answers: ClarificationAnswer[]) => {
      setMessages((prev) => prev.map((m) => m.id === messageId ? { ...m, clarificationSubmitted: true, clarificationAnswers: answers } : m));
    },
    []
  );

  const handleDismissClarification = useCallback(() => {
    setMessages((prev) => prev.map((m) => m.clarificationQuestions && !m.clarificationSubmitted ? { ...m, clarificationSubmitted: true } : m));
  }, []);

  const pendingClarification = useMemo(() => {
    const last = [...messages].reverse().find((m) => m.clarificationQuestions && m.clarificationQuestions.length > 0 && !m.clarificationSubmitted);
    if (!last || !last.clarificationQuestions) return undefined;
    return { messageId: last.id, questions: last.clarificationQuestions };
  }, [messages]);

  // ── Commands ──
  const handleCommand = useCallback(
    (command: string) => {
      switch (command) {
        case "/init": handleSendMessage("Initialize a new project"); break;
        case "/plan": setMode("plan"); if (plan) { openTab({ id: "tab-plan", type: "plan", title: plan.title, isClosable: true }); } break;
        case "/build": setMode("build"); break;
        case "/undo": toast({ title: "Undo", description: "Last action reverted." }); break;
        case "/compact": setContextUsed((u) => Math.max(0, Math.round(u * 0.25))); toast({ title: "Context compacted", description: "Older messages summarized." }); break;
      }
    },
    [handleSendMessage, openTab, plan, toast]
  );

  const handleUpdateTodo = useCallback((id: string, status: TodoItem["status"]) => {
    setTodos((prev) => prev.map((t) => (t.id === id ? { ...t, status } : t)));
  }, []);

  // ── Changelog ──
  const handleFileAccept = useCallback((entryId: string) => {
    setChangelogEntries((prev) => prev.map((e) => (e.id === entryId ? { ...e, accepted: true } : e)));
    toast({ title: "File accepted", description: "Changes applied to workspace." });
  }, [toast]);

  const handleFileReject = useCallback((entryId: string) => {
    setChangelogEntries((prev) => prev.map((e) => (e.id === entryId ? { ...e, accepted: false } : e)));
    toast({ title: "File rejected", description: "Changes discarded." });
  }, [toast]);

  const handleAcceptAll = useCallback(() => {
    setChangelogEntries((prev) => prev.map((e) => ({ ...e, accepted: true })));
    toast({ title: "All files accepted", description: `${changelogEntries.length} files applied.` });
  }, [changelogEntries.length, toast]);

  const handleRejectAll = useCallback(() => {
    setChangelogEntries((prev) => prev.map((e) => ({ ...e, accepted: false })));
    toast({ title: "All files rejected" });
  }, [toast]);

  const handleInlineAcceptFile = useCallback(
    (toolCallId: string, filePath: string) => {
      setMessages((prev) => prev.map((m) => m.toolCalls?.some((tc) => tc.id === toolCallId) ? { ...m, toolCalls: m.toolCalls!.map((tc) => tc.id === toolCallId ? { ...tc, accepted: true } : tc) } : m));
      setChangelogEntries((prev) => prev.map((e) => (e.filePath === filePath ? { ...e, accepted: true } : e)));
      toast({ title: "Change accepted", description: filePath });
    },
    [toast]
  );

  const handleInlineRejectFile = useCallback(
    (toolCallId: string, filePath: string) => {
      setMessages((prev) => prev.map((m) => m.toolCalls?.some((tc) => tc.id === toolCallId) ? { ...m, toolCalls: m.toolCalls!.map((tc) => tc.id === toolCallId ? { ...tc, accepted: false } : tc) } : m));
      setChangelogEntries((prev) => prev.map((e) => (e.filePath === filePath ? { ...e, accepted: false } : e)));
      toast({ title: "Change rejected", description: filePath, variant: "destructive" });
    },
    [toast]
  );

  const isStreaming = useMemo(() => messages.some((m) => m.isStreaming), [messages]);

  const handleStop = useCallback(() => {
    setMessages((prev) => prev.map((m) => ({
      ...m,
      isStreaming: false,
      toolCalls: (m.toolCalls || []).map((tc) => tc.status === "running" ? { ...tc, status: "failed" as const, runningSince: undefined, output: "— cancelled —" } : tc),
    })));
    toast({ title: "Stopped", description: "Agent run canceled." });
  }, [toast]);

  const handleCompact = useCallback(() => {
    if (isCompacting) return;
    setIsCompacting(true);
    setTimeout(() => {
      setContextUsed((u) => Math.max(0, Math.round(u * 0.25)));
      setMessages((prev) => {
        if (prev.length <= 6) return prev;
        const summary: AgoraChatMessage = { id: `msg-compact-${Date.now()}`, role: "assistant", content: `*[Conversation compacted — ${prev.length - 6} earlier messages summarized to save context.]*`, timestamp: nowStamp() };
        return [summary, ...prev.slice(-6)];
      });
      setIsCompacting(false);
      toast({ title: "Context compacted", description: "Older messages have been summarized." });
    }, 900);
  }, [isCompacting, toast]);

  const handleForkFromMessage = useCallback(
    (messageId: string) => {
      const idx = messages.findIndex((m) => m.id === messageId);
      if (idx < 0) return;
      const forkedMessages = messages.slice(0, idx + 1);
      const id = `sess-${Date.now()}`;
      const newSession: Session = { id, name: `Fork — ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`, timestamp: "Just now", isActive: true, mode: "build", messages: [], todos: [], contextUsed: 0, contextLimit };
      setProjects((ps) => ps.map((p) => {
        if (p.id !== activeProjectId) return p;
        return { ...p, isExpanded: true, sessions: [newSession, ...p.sessions.map((s) => ({ ...s, isActive: false }))] };
      }));
      setActiveSessionId(id);
      setMessages(forkedMessages);
      setTodos([]);
      setPlan(null);
      setPlanSteps([]);
      setPlanComments([]);
      setChangelogEntries([]);
      setContextUsed(0);
      setTabs(defaultTabs);
      setActiveTabId("tab-chat");
      toast({ title: "Session forked", description: "New session created from this point." });
    },
    [messages, activeProjectId, contextLimit, toast]
  );

  const handleApproveCommand = useCallback(
    (toolCallId: string, _whitelist: boolean) => {
      setMessages((prev) => prev.map((m) => {
        if (!m.toolCalls) return m;
        return { ...m, toolCalls: m.toolCalls.map((tc) => tc.id === toolCallId ? { ...tc, status: "running" as const, requiresApproval: false } : tc) };
      }));
      toast({ title: "Allowed", description: "Running command now." });
    },
    [toast]
  );

  const handleDenyCommand = useCallback(
    (toolCallId: string) => {
      setMessages((prev) => prev.map((m) => {
        if (!m.toolCalls) return m;
        return { ...m, toolCalls: m.toolCalls.map((tc) => tc.id === toolCallId ? { ...tc, status: "failed" as const, output: "Denied by user." } : tc) };
      }));
      toast({ title: "Denied", description: "Command will not run." });
    },
    [toast]
  );

  const handleAnswerQuestion = useCallback((_questionId: string, answer: string) => { handleSendMessage(answer); }, [handleSendMessage]);

  // ── Onboarding ──
  if (showOnboarding) {
    return <OnboardingFlow onComplete={() => setShowOnboarding(false)} />;
  }

  // ── Render Tab Content ──
  const renderTabContent = () => {
    const activeTab = tabs.find((t) => t.id === activeTabId);
    if (activeTab?.type === "file") {
      const filePath = activeTab.filePath || "";
      const content = filePath ? mockFileContents[filePath] || "" : "";
      const entry = changelogEntries.find((e) => e.filePath === filePath);
      const fileStatus: "added" | "modified" | "deleted" | null = entry?.status || null;
      const entryAccepted = entry?.accepted ?? null;
      const diff = entry?.diff;
      return (
        <CodeEditor
          filePath={filePath}
          content={content}
          diff={diff}
          fileStatus={fileStatus}
          accepted={entryAccepted}
          onAccept={entry ? () => handleFileAccept(entry.id) : undefined}
          onReject={entry ? () => handleFileReject(entry.id) : undefined}
          onClose={() => closeTab(activeTabId)}
          onAddSnippet={handleAddSnippet}
          initialLine={fileScrollLines[filePath]}
        />
      );
    }

    switch (activeTabId) {
      case "tab-plan":
        if (!plan) {
          return (
            <div className="flex flex-col items-center justify-center h-full text-center p-8">
              <FileText className="w-10 h-10 text-muted-foreground/30 mb-3" />
              <p className="text-sm text-muted-foreground">No plan yet. Ask the agent to plan something first.</p>
            </div>
          );
        }
        return (
          <PlanViewer
            plan={plan}
            steps={planSteps}
            comments={planComments}
            onAddComment={handleAddPlanComment}
            onRemoveComment={handleRemovePlanComment}
            onReviewPlan={handleReviewPlan}
            onExecutePlan={handleExecutePlan}
            onClose={() => closeTab("tab-plan")}
            isUpdating={isPlanUpdating}
          />
        );
      case "tab-flow-report":
        return <FlowReportComponent report={mockFlowReport} onClose={() => closeTab("tab-flow-report")} />;
      case "tab-chat":
      default:
        return (
          <div className="flex flex-1 flex-col min-h-0">
            <ChatTimeline
              messages={messages}
              isStreaming={isStreaming}
              shouldScrollToBottom={shouldChatScrollToBottom}
              onScrolledToBottom={() => setShouldChatScrollToBottom(false)}
              expandedDiffs={expandedDiffs}
              onToggleDiff={handleToggleDiff}
              onApproveCommand={handleApproveCommand}
              onDenyCommand={handleDenyCommand}
              onOpenPlan={handleOpenPlan}
              onOpenBuildSummary={handleOpenBuildSummary}
              onAnswerQuestion={handleAnswerQuestion}
              onSubmitClarification={handleSubmitClarification}
              onAcceptFile={handleInlineAcceptFile}
              onRejectFile={handleInlineRejectFile}
              onSuggestionClick={handleSendMessage}
              onForkFromMessage={handleForkFromMessage}
            />
            <TodosBar todos={todos} onUpdateTodo={handleUpdateTodo} />
            <AgentStatusBar todos={todos} isStreaming={isStreaming} onStop={handleStop} />
            <PromptComposer
              mode={mode}
              onSend={handleSendMessage}
              onCommand={handleCommand}
              commands={mockCommands}
              workspaceFiles={mockWorkspaceFiles}
              attachedSnippets={attachedSnippets}
              onRemoveSnippet={(id) => setAttachedSnippets((prev) => prev.filter((s) => s.id !== id))}
              onFileDrop={handleFileSelect}
              onOpenFile={handleOpenFile}
              contextUsed={contextUsed}
              contextLimit={contextLimit}
              onCompact={handleCompact}
              activeModel={activeModel}
              availableModels={availableModels}
              onChangeModel={setActiveModel}
              thinkingLevel={thinkingLevel}
              onChangeThinking={setThinkingLevel}
              onChangeMode={setMode}
              contextBreakdown={contextBreakdown}
              pendingClarification={pendingClarification}
              onSubmitClarification={handleSubmitClarification}
              onDismissClarification={handleDismissClarification}
              isStreaming={isStreaming}
              onStop={handleStop}
              supportsImages={modelSupportsImages(activeModel)}
              onUnsupportedImage={() => {
                toast({ title: "Model doesn't support images", description: `${activeModel} is text-only.`, variant: "destructive" });
              }}
            />
          </div>
        );
    }
  };

  return (
    <div className="h-screen w-screen flex flex-col bg-background overflow-hidden">
      <TitleBar />

      <SettingsOverlay
        isOpen={view === "settings"}
        onClose={() => { setView("chat"); setSettingsInitialSection(null); }}
        providers={mockProviders}
        mcpServers={mockMCPServers}
        agents={mockAgents}
        skills={mockSkills}
        detectedConfigs={mockDetectedConfigs}
        reviewPolicy={reviewPolicy}
        onChangeReviewPolicy={setReviewPolicy}
        autoRunEnabled={autoRunEnabled}
        onChangeAutoRunEnabled={setAutoRunEnabled}
        commandAllowlist={commandAllowlist}
        onChangeCommandAllowlist={setCommandAllowlist}
        indexingStatus={indexingStatus}
        onSyncIndex={handleStartIndexing}
        onDeleteIndex={handleDeleteIndex}
        onToggleIndexingEnabled={(enabled) => setIndexingStatus((s) => ({ ...s, enabled, state: enabled ? (s.state === "idle" ? "ready" : s.state) : "idle", message: enabled ? "Index is up to date" : "Codebase indexing is off" }))}
        onToggleIndexGitignored={(indexGitignored) => setIndexingStatus((s) => ({ ...s, indexGitignored }))}
        initialSection={settingsInitialSection}
      />

      <ShortcutsOverlay isOpen={showShortcuts} onClose={() => setShowShortcuts(false)} />

      <CommandPalette
        isOpen={showCommandPalette}
        onClose={() => setShowCommandPalette(false)}
        onOpenSettings={(section) => { setSettingsInitialSection(section ?? null); setView("settings"); }}
        onNewSession={handleNewSession}
        onToggleChangelog={() => setRightPanelOpen((v) => !v)}
        onChangeMode={(m) => setMode(m)}
        onOpenSearch={() => { setShowGlobalSearch(true); setShowCommandPalette(false); }}
        onShowShortcuts={() => { setShowShortcuts(true); setShowCommandPalette(false); }}
      />

      <GlobalSearch
        isOpen={showGlobalSearch}
        onClose={() => setShowGlobalSearch(false)}
        projects={projects}
        messages={messages}
        onSelectSession={handleSessionSelect}
      />

      <div className="flex flex-1 overflow-hidden">
        <Sidebar
          projects={projects}
          activeSessionId={activeSessionId}
          onSessionSelect={handleSessionSelect}
          onToggleProject={handleToggleProject}
          onNewProject={() => {}}
          onNewSession={handleNewSession}
          onOpenSettings={() => setView("settings")}
          isCollapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed(!sidebarCollapsed)}
          onRenameSession={handleRenameSession}
          onDeleteSession={handleDeleteSession}
        />

        <div className="flex-1 flex flex-col min-w-0">
          {/* Tab Bar */}
          <div className="app-chrome px-4 py-1.5 border-b border-border flex items-center gap-1 bg-card/50 backdrop-blur-sm overflow-x-auto">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTabId(tab.id)}
                className={`px-3 py-1 text-xs rounded-md transition-colors ${
                  activeTabId === tab.id
                    ? "bg-primary/15 text-primary font-medium"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
                }`}
              >
                {tab.title}
                {tab.isClosable && (
                  <span
                    onClick={(e) => { e.stopPropagation(); closeTab(tab.id); }}
                    className="ml-1.5 opacity-50 hover:opacity-100"
                  >
                    ×
                  </span>
                )}
              </button>
            ))}
            <div className="flex-1 app-chrome" data-tauri-drag-region />
            <IndexingStatusPill
              status={indexingStatus}
              onSync={handleStartIndexing}
              onDelete={handleDeleteIndex}
              onToggleEnabled={(e) => setIndexingStatus((s) => ({ ...s, enabled: e }))}
              onToggleGitignored={(g) => setIndexingStatus((s) => ({ ...s, indexGitignored: g }))}
              onOpenSettings={() => setView("settings")}
            />
          </div>

          {/* Main content */}
          {renderTabContent()}
        </div>

        {rightPanelOpen && (
          <RightPanel
            files={mockWorkspaceFiles}
            onFileSelect={handleFileSelect}
            changedFiles={changedFiles}
            changelogEntries={changelogEntries}
            onFileAccept={handleFileAccept}
            onFileReject={handleFileReject}
            onAcceptAll={handleAcceptAll}
            onRejectAll={handleRejectAll}
            reviewPolicy={reviewPolicy}
            onChangeReviewPolicy={setReviewPolicy}
            isOpen={rightPanelOpen}
            onToggle={() => setRightPanelOpen(false)}
          />
        )}
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AppInner />
    </ThemeProvider>
  );
}
