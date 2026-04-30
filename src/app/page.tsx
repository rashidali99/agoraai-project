'use client';

import React, { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import { PanelRightOpen, PanelRightClose, Zap, X, FileText, GitCommitHorizontal, RefreshCw, FileCode2, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tooltip, TooltipContent, TooltipTrigger, TooltipProvider } from '@/components/ui/tooltip';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useToast } from '@/hooks/use-toast';
import {
  mockProjects, mockChangelog, mockProviders, mockMCPServers,
  mockAgents, mockSkills, mockDetectedConfigs, mockFlowReport, mockCommands,
  mockMessages, defaultTodos, mockPlanSteps, mockWorkspaceFiles, defaultTabs,
  supportedProviders, getContextBreakdown, getModelLimit, mockIndexingStatus,
  modelSupportsImages, mockFileContents,
} from '@/lib/mock-data';
import {
  Mode, AppView, Project, Session, ChatMessage, TodoItem, PlanStep, ChangelogEntry,
  TabItem, PlanReference, BuildSummaryReference, ClarificationAnswer,
  Plan, SelectionComment, ReviewPolicy, ThinkingLevel,
  IndexingStatus, AttachedImage, WorkspaceFile,
} from '@/lib/types';
import { IndexingStatusPill } from '@/components/agora/IndexingStatusPill';
import { ShortcutsOverlay } from '@/components/agora/ShortcutsOverlay';
import { TitleBar } from '@/components/agora/TitleBar';
import { Sidebar } from '@/components/agora/Sidebar';
import { ChatTimeline } from '@/components/agora/ChatTimeline';
import { TodosBar } from '@/components/agora/TodosBar';
import { PromptComposer } from '@/components/agora/PromptComposer';
import { RightPanel } from '@/components/agora/RightPanel';
import { CodeEditor } from '@/components/agora/CodeEditor';
import { SettingsOverlay } from '@/components/agora/SettingsOverlay';
import { FlowReportComponent } from '@/components/agora/FlowReport';
import { PlanViewer } from '@/components/agora/PlanViewer';
import { OnboardingFlow } from '@/components/agora/OnboardingFlow';
import { AgentStatusBar } from '@/components/agora/AgentStatusBar';
import { CommandPalette } from '@/components/agora/CommandPalette';
import { GlobalSearch } from '@/components/agora/GlobalSearch';
import { SimulationEngine, SimContext, nowStamp, ApprovalDecision } from '@/lib/simulator';
import { SCENARIOS, SCENARIOS_EXTENDED, chooseScenario } from '@/lib/scenarios';
import { useTheme } from '@/lib/theme';

function flattenFiles(files: WorkspaceFile[]): WorkspaceFile[] {
  const result: WorkspaceFile[] = [];
  function walk(items: WorkspaceFile[]) {
    for (const item of items) {
      if (item.type === 'file') result.push(item);
      if (item.children) walk(item.children);
    }
  }
  walk(files);
  return result;
}

export default function Home() {
  const { toast } = useToast();
  const { themeId, setTheme, themes, currentTheme } = useTheme();

  // ── App State ──
  const [showOnboarding, setShowOnboarding] = useState(true);
  const [view, setView] = useState<AppView>('chat');
  const [mode, setMode] = useState<Mode>('build');
  // Ref so callbacks that close over stale state can read the current mode
  const modeRef = useRef(mode);
  useEffect(() => { modeRef.current = mode; }, [mode]);
  const [projects, setProjects] = useState<Project[]>(mockProjects);
  const [activeSessionId, setActiveSessionId] = useState<string | null>('sess-1');
  const [messages, setMessages] = useState<ChatMessage[]>(mockMessages);
  const [todos, setTodos] = useState<TodoItem[]>(defaultTodos);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [planSteps, setPlanSteps] = useState<PlanStep[]>(mockPlanSteps);
  const [planComments, setPlanComments] = useState<SelectionComment[]>([]);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [rightPanelOpen, setRightPanelOpen] = useState(true);
  const [changelogEntries, setChangelogEntries] = useState<ChangelogEntry[]>(mockChangelog);
  const [expandedDiffs, setExpandedDiffs] = useState<Set<string>>(new Set());
  const [tabs, setTabs] = useState<TabItem[]>(defaultTabs);
  const [activeTabId, setActiveTabId] = useState('tab-chat');
  const [shouldChatScrollToBottom, setShouldChatScrollToBottom] = useState(false);
  const [contextUsed, setContextUsed] = useState(0);
  const [isPlanUpdating, setIsPlanUpdating] = useState(false);
  const [reviewPolicy, setReviewPolicy] = useState<ReviewPolicy>('manual');
  const [thinkingLevel, setThinkingLevel] = useState<ThinkingLevel>('medium');
  const [activeModel, setActiveModel] = useState<string>(
    mockProviders.find((p) => p.isActive)?.model || 'gpt-4o'
  );
  const [attachedSnippets, setAttachedSnippets] = useState<AttachedSnippet[]>([]);
  const [fileScrollLines, setFileScrollLines] = useState<Record<string, number>>({});
  const [indexingStatus, setIndexingStatus] = useState<IndexingStatus>(mockIndexingStatus);
  const [settingsInitialSection, setSettingsInitialSection] = useState<string | null>(null);
  const [autoRunEnabled, setAutoRunEnabled] = useState<boolean>(false);
  const [commandAllowlist, setCommandAllowlist] = useState<string[]>([
    'npm test',
    'npm run build',
    'git status',
  ]);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const [showGlobalSearch, setShowGlobalSearch] = useState(false);
  const [isCompacting, setIsCompacting] = useState(false);

  // Global keyboard shortcut handler
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const isMod = e.ctrlKey || e.metaKey;

      // Close any open overlay with Escape
      if (e.key === 'Escape') {
        if (showCommandPalette) { setShowCommandPalette(false); return; }
        if (showGlobalSearch) { setShowGlobalSearch(false); return; }
        if (showShortcuts) { setShowShortcuts(false); return; }
        return;
      }

      if (!isMod) return;

      // Mod+/ → shortcuts
      if (e.key === '/') {
        e.preventDefault();
        setShowShortcuts((v) => !v);
        return;
      }
      // Mod+K → command palette
      if (e.key === 'k') {
        e.preventDefault();
        setShowCommandPalette((v) => !v);
        setShowGlobalSearch(false);
        return;
      }
      // Mod+P or Mod+F → global search
      if (e.key === 'p' || e.key === 'f') {
        e.preventDefault();
        setShowGlobalSearch((v) => !v);
        setShowCommandPalette(false);
        return;
      }
      // Mod+, → settings
      if (e.key === ',') {
        e.preventDefault();
        setSettingsInitialSection(null);
        setView('settings');
        return;
      }
      // Mod+N → new session
      if (e.key === 'n' && !e.shiftKey) {
        e.preventDefault();
        handleNewSession();
        return;
      }
      // Mod+Shift+C → toggle right panel
      if (e.key === 'c' && e.shiftKey) {
        e.preventDefault();
        setRightPanelOpen((v) => !v);
        return;
      }
      // Mod+L → focus composer
      if (e.key === 'l') {
        e.preventDefault();
        (document.querySelector('[data-composer-textarea]') as HTMLTextAreaElement | null)?.focus();
        return;
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showShortcuts, showCommandPalette, showGlobalSearch]);

  // ── Indexing handlers ──
  const handleStartIndexing = useCallback(() => {
    setIndexingStatus((s) => ({
      ...s,
      state: 'indexing',
      indexedFiles: 0,
      message: 'Indexing codebase…',
    }));

    let step = 0;
    const total = mockIndexingStatus.totalFiles;
    const tick = setInterval(() => {
      step += Math.max(12, Math.floor(total / 18));
      if (step >= total) {
        clearInterval(tick);
        setIndexingStatus((s) => ({
          ...s,
          state: 'ready',
          indexedFiles: total,
          totalFiles: total,
          lastSync: 'just now',
          sizeMb: 12.4,
          message: 'Index is up to date',
        }));
        toast({ title: 'Indexing complete', description: `${total} files indexed.` });
        return;
      }
      setIndexingStatus((s) => ({ ...s, indexedFiles: Math.min(step, total) }));
    }, 180);
  }, [toast]);

  const handleDeleteIndex = useCallback(() => {
    setIndexingStatus((s) => ({
      ...s,
      state: 'idle',
      indexedFiles: 0,
      lastSync: undefined,
      sizeMb: 0,
      message: 'Index deleted — click Sync to rebuild',
    }));
    toast({ title: 'Index deleted', description: 'You can rebuild it any time from this menu.' });
  }, [toast]);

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

  const planRef = useRef<Plan | null>(null);
  useEffect(() => {
    planRef.current = plan;
  }, [plan]);

  // ── Simulator Context ──
  const simContextRef = useRef<SimulationEngine | null>(null);
  const openPlanTabRef = useRef<(planRef: PlanReference) => void>(() => {});
  const openBuildSummaryRef = useRef<(buildRef: BuildSummaryReference) => void>(() => {});
  const pendingApprovalsRef = useRef<Record<string, ApprovalDecision>>({});
  const lastApprovalRef = useRef<Record<string, ApprovalDecision>>({});

  const simCtx = useMemo(
    () => ({
      setMessages,
      setTodos,
      setPlan,
      setPlanSteps,
      setChangelogEntries,
      setContextUsed,
      setMode,
      openPlanTab: (planRef: PlanReference) => openPlanTabRef.current(planRef),
      openBuildSummaryTab: (buildRef: BuildSummaryReference) => openBuildSummaryRef.current(buildRef),
      toast: (t: { title: string; description?: string; variant?: 'default' | 'destructive' }) => toast(t),
      pendingApprovals: pendingApprovalsRef.current,
      lastApproval: lastApprovalRef.current,
    }),
    [toast]
  );

  if (!simContextRef.current) {
    simContextRef.current = new SimulationEngine(simCtx as SimContext);
  }
  simContextRef.current.updateContext(simCtx as SimContext);

  // ── Plan/build summary open handlers ──
  const handleOpenPlan = useCallback(
    (planRef: PlanReference) => {
      openTab({
        id: 'tab-plan',
        type: 'plan',
        title: planRef.title,
        isClosable: true,
      });
    },
    [openTab]
  );

  const handleOpenBuildSummary = useCallback(
    (buildRef: BuildSummaryReference) => {
      openTab({
        id: 'tab-flow-report',
        type: 'flow-report',
        title: buildRef.title,
        isClosable: true,
      });
    },
    [openTab]
  );

  // Keep refs updated so simulator can open tabs
  useEffect(() => {
    openPlanTabRef.current = handleOpenPlan;
    openBuildSummaryRef.current = handleOpenBuildSummary;
  }, [handleOpenPlan, handleOpenBuildSummary]);

  // ── File select (opens file tab) ──
  const handleFileSelect = useCallback((path: string) => {
    const tabId = `tab-file-${path}`;
    openTab({
      id: tabId,
      type: 'file',
      title: path.split('/').pop() || path,
      isClosable: true,
      filePath: path,
    });
  }, [openTab]);

  // ── Open file at a specific line (from pill clicks) ──
  const handleOpenFile = useCallback((path: string, line?: number) => {
    handleFileSelect(path);
    if (line && line > 1) {
      setFileScrollLines((prev) => ({ ...prev, [path]: line }));
    }
  }, [handleFileSelect]);

  // ── Changed files for FileExplorer ──
  const changedFiles = useMemo(() =>
    changelogEntries.map((e) => ({ path: e.filePath, status: e.status })),
    [changelogEntries]
  );

  // ── Toggle Handlers ──
  const toggleSet = useCallback(
    (setter: React.Dispatch<React.SetStateAction<Set<string>>>, id: string) => {
      setter((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
    },
    []
  );

  const handleToggleDiff = useCallback((id: string) => toggleSet(setExpandedDiffs, id), [toggleSet]);

  // ── Plan comments / review ──
  const handleAddPlanComment = useCallback((comment: SelectionComment) => {
    setPlanComments((prev) => [...prev, comment]);
    toast({
      title: 'Comment added',
      description: 'Click "Review" to send your comments to the AI.',
    });
  }, [toast]);

  const handleRemovePlanComment = useCallback((id: string) => {
    setPlanComments((prev) => prev.filter((c) => c.id !== id));
  }, []);

  const handleReviewPlan = useCallback(async () => {
    const pending = planComments.filter((c) => c.status !== 'resolved');
    if (pending.length === 0 || !simContextRef.current) return;
    setIsPlanUpdating(true);
    await simContextRef.current.run(SCENARIOS['plan-review-update'], { commentCount: pending.length });
    setPlanComments((prev) => prev.map((c) => ({ ...c, status: 'resolved' as const })));
    setIsPlanUpdating(false);
  }, [planComments]);

  const handleExecutePlan = useCallback(() => {
    setMode('build');
    if (simContextRef.current) {
      simContextRef.current.run(SCENARIOS['build-execute']);
    }
    setActiveTabId('tab-chat');
  }, []);

  // ── Session / Project ──
  const handleSessionSelect = useCallback((sessionId: string) => {
    setActiveSessionId(sessionId);
  }, []);

  /** Project that owns the currently selected session (for +Session). */
  const activeProjectId = useMemo(() => {
    for (const p of projects) {
      if (p.sessions.some((s) => s.id === activeSessionId)) return p.id;
    }
    return projects[0]?.id ?? 'proj-1';
  }, [projects, activeSessionId]);

  const handleNewSession = useCallback(() => {
    simContextRef.current?.stop();
    Object.keys(pendingApprovalsRef.current).forEach((k) => {
      pendingApprovalsRef.current[k] = 'denied';
    });

    const id = `sess-${Date.now()}`;
    const newSession: Session = {
      id,
      name: 'New chat',
      timestamp: 'Just now',
      isActive: true,
      mode: 'plan',
      messages: [],
      todos: [],
      contextUsed: 0,
      contextLimit,
    };

    setProjects((ps) =>
      ps.map((p) => {
        if (p.id !== activeProjectId) return p;
        return {
          ...p,
          isExpanded: true,
          sessions: [
            newSession,
            ...p.sessions.map((s) => ({ ...s, isActive: false })),
          ],
        };
      })
    );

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
    setActiveTabId('tab-chat');
    setMode('plan');
    toast({ title: 'New session', description: 'Started a fresh chat in this project.' });
  }, [activeProjectId, contextLimit, toast]);

  const handleToggleProject = useCallback((projectId: string) => {
    setProjects((prev) => prev.map((p) => (p.id === projectId ? { ...p, isExpanded: !p.isExpanded } : p)));
  }, []);

  const handleRenameSession = useCallback((projectId: string, sessionId: string, newName: string) => {
    setProjects((prev) =>
      prev.map((p) =>
        p.id === projectId
          ? { ...p, sessions: p.sessions.map((s) => (s.id === sessionId ? { ...s, name: newName } : s)) }
          : p
      )
    );
  }, []);

  const handleDeleteSession = useCallback((projectId: string, sessionId: string) => {
    setProjects((prev) =>
      prev.map((p) =>
        p.id === projectId ? { ...p, sessions: p.sessions.filter((s) => s.id !== sessionId) } : p
      )
    );
  }, []);

  // ── Send Message (routes to a scenario) ──
  const handleSendMessage = useCallback(
    (content: string, attachedFiles?: WorkspaceFile[], attachedImages?: AttachedImage[], attachedSnippetsArg?: AttachedSnippet[]) => {
      const finalSnippets = attachedSnippetsArg || attachedSnippets;
      const newMsg: ChatMessage = {
        id: `msg-${Date.now()}`,
        role: 'user',
        content,
        timestamp: nowStamp(),
        attachedImages: attachedImages && attachedImages.length > 0 ? attachedImages : undefined,
        attachedFiles: attachedFiles && attachedFiles.length > 0 ? attachedFiles : undefined,
        attachedSnippets: finalSnippets.length > 0 ? finalSnippets : undefined,
      };
      setMessages((prev) => [...prev, newMsg]);
      setAttachedSnippets([]);

      const hasPlan = !!plan;
      const hasAnsweredClarification = messages.some(
        (m) => m.clarificationSubmitted && m.clarificationQuestions && m.clarificationQuestions.length > 0
      );

      const scenarioKey = chooseScenario(content, { hasPlan, hasAnsweredClarification, mode });
      const sim = simContextRef.current;
      if (!sim) return;

      const scenario = SCENARIOS_EXTENDED[scenarioKey as keyof typeof SCENARIOS_EXTENDED];
      if (scenario) {
        sim.run(scenario, { userPrompt: content });
      }
      },
      [attachedSnippets, messages, mode, plan]
      );

      const handleAddSnippet = useCallback((snippet: AttachedSnippet) => {
      setAttachedSnippets((prev) => {
        if (prev.some((s) => s.id === snippet.id)) return prev;
        return [...prev, snippet];
      });
      toast({ title: 'Snippet added', description: `${snippet.filePath}:${snippet.startLine}-${snippet.endLine}` });
      }, [toast]);
  // ── Clarification submit (the composer strip hands us a batched answer) ──
  // Cursor-style: answers appear on the AI side, NOT as a separate user bubble.
  // The answers are stored on the AI message and rendered inline in the
  // ClarificationSummary component so the full Q&A stays within the assistant
  // response — matching the agentic loop pattern where user input flows back
  // into the AI's ongoing turn.
  const handleSubmitClarification = useCallback(
    (messageId: string, answers: ClarificationAnswer[]) => {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId
            ? { ...m, clarificationSubmitted: true, clarificationAnswers: answers }
            : m
        )
      );

      // Trigger the plan-generate scenario without creating a user bubble
      if (simContextRef.current) {
        simContextRef.current.run(SCENARIOS['plan-generate']);
      }
    },
    []
  );

  const handleDismissClarification = useCallback(() => {
    setMessages((prev) =>
      prev.map((m) =>
        m.clarificationQuestions && !m.clarificationSubmitted
          ? { ...m, clarificationSubmitted: true }
          : m
      )
    );
  }, []);

  // Compute the pending clarification to show in composer
  const pendingClarification = useMemo(() => {
    const last = [...messages].reverse().find(
      (m) => m.clarificationQuestions && m.clarificationQuestions.length > 0 && !m.clarificationSubmitted
    );
    if (!last || !last.clarificationQuestions) return undefined;
    return { messageId: last.id, questions: last.clarificationQuestions };
  }, [messages]);

  // ── Commands ──
  const handleCommand = useCallback(
    (command: string) => {
      switch (command) {
        case '/init':
          handleSendMessage('Initialize a new project');
          break;
        case '/plan':
          setMode('plan');
          if (plan) {
            openTab({ id: 'tab-plan', type: 'plan', title: plan.title, isClosable: true });
          }
          break;
        case '/build':
          setMode('build');
          break;
        case '/undo':
          toast({ title: 'Undo', description: 'Last action reverted.' });
          break;
        case '/compact':
          setContextUsed((u) => Math.max(0, Math.round(u * 0.25)));
          toast({ title: 'Context compacted', description: 'Older messages summarized.' });
          break;
      }
    },
    [handleSendMessage, openTab, plan, toast]
  );

  const handleUpdateTodo = useCallback((id: string, status: TodoItem['status']) => {
    setTodos((prev) => prev.map((t) => (t.id === id ? { ...t, status } : t)));
  }, []);

  // ── Changelog ──
  const handleFileAccept = useCallback(
    (entryId: string) => {
      setChangelogEntries((prev) => prev.map((e) => (e.id === entryId ? { ...e, accepted: true } : e)));
      toast({ title: 'File accepted', description: 'Changes applied to workspace.' });
    },
    [toast]
  );

  const handleFileReject = useCallback(
    (entryId: string) => {
      setChangelogEntries((prev) => prev.map((e) => (e.id === entryId ? { ...e, accepted: false } : e)));
      toast({ title: 'File rejected', description: 'Changes discarded.' });
    },
    [toast]
  );

  const handleAcceptAll = useCallback(() => {
    setChangelogEntries((prev) => prev.map((e) => ({ ...e, accepted: true })));
    toast({ title: 'All files accepted', description: `${changelogEntries.length} files applied.` });
  }, [changelogEntries.length, toast]);

  const handleRejectAll = useCallback(() => {
    setChangelogEntries((prev) => prev.map((e) => ({ ...e, accepted: false })));
    toast({ title: 'All files rejected' });
  }, [toast]);

  // ── Inline Accept/Reject (chat) ──
  // Updates both the tool call flag (so the inline diff shows an "Accepted /
  // Rejected" pill with Undo) and the changelog entry status.
  const handleInlineAcceptFile = useCallback(
    (toolCallId: string, filePath: string) => {
      setMessages((prev) =>
        prev.map((m) =>
          m.toolCalls?.some((tc) => tc.id === toolCallId)
            ? {
                ...m,
                toolCalls: m.toolCalls!.map((tc) =>
                  tc.id === toolCallId ? { ...tc, accepted: true } : tc
                ),
              }
            : m
        )
      );
      setChangelogEntries((prev) =>
        prev.map((e) => (e.filePath === filePath ? { ...e, accepted: true } : e))
      );
      toast({ title: 'Change accepted', description: filePath });
    },
    [toast]
  );

  const handleInlineRejectFile = useCallback(
    (toolCallId: string, filePath: string) => {
      setMessages((prev) =>
        prev.map((m) =>
          m.toolCalls?.some((tc) => tc.id === toolCallId)
            ? {
                ...m,
                toolCalls: m.toolCalls!.map((tc) =>
                  tc.id === toolCallId ? { ...tc, accepted: false } : tc
                ),
              }
            : m
        )
      );
      setChangelogEntries((prev) =>
        prev.map((e) => (e.filePath === filePath ? { ...e, accepted: false } : e))
      );
      toast({ title: 'Change rejected', description: filePath, variant: 'destructive' });
    },
    [toast]
  );

  const isStreaming = useMemo(() => messages.some((m) => m.isStreaming), [messages]);

  const handleStop = useCallback(() => {
    simContextRef.current?.stop();
    setMessages((prev) =>
      prev.map((m) => ({
        ...m,
        isStreaming: false,
        // Mark any in-flight tool calls as cancelled so the UI stops spinning
        toolCalls: (m.toolCalls || []).map((tc) =>
          tc.status === 'running'
            ? { ...tc, status: 'failed' as const, runningSince: undefined, output: '— cancelled —' }
            : tc
        ),
      }))
    );
    // Clear any pending approvals so scenarios waiting on them exit.
    Object.keys(pendingApprovalsRef.current).forEach((k) => {
      pendingApprovalsRef.current[k] = 'denied';
    });
    toast({ title: 'Stopped', description: 'Agent run canceled.' });
  }, [toast]);

  /** Remove this assistant reply and re-run the scenario for the preceding user turn. */
  const handleRegenerate = useCallback(
    (assistantMessageId: string) => {
      simContextRef.current?.stop();
      Object.keys(pendingApprovalsRef.current).forEach((k) => {
        pendingApprovalsRef.current[k] = 'denied';
      });

      setMessages((prev) => {
        const idx = prev.findIndex((m) => m.id === assistantMessageId);
        if (idx <= 0) return prev;
        const assistant = prev[idx];
        if (assistant.role !== 'assistant') return prev;

        let userIdx = -1;
        for (let i = idx - 1; i >= 0; i--) {
          if (prev[i].role === 'user') {
            userIdx = i;
            break;
          }
        }
        if (userIdx < 0) return prev;
        const userMsg = prev[userIdx];
        const kept = prev.slice(0, idx);
        const hasPlan = !!planRef.current;
        const hasAnsweredClarification = kept.some(
          (m) => m.clarificationSubmitted && m.clarificationQuestions && m.clarificationQuestions.length > 0
        );
        let scenarioKey = chooseScenario(userMsg.content, { hasPlan, hasAnsweredClarification, mode: modeRef.current });
        // After plan exists, chooseScenario no longer returns plan-generate; detect the
        // batched clarification answer (numbered lines) so regenerate re-runs the plan script.
        if (
          scenarioKey === 'generic' &&
          hasAnsweredClarification &&
          /^\d+\./m.test(userMsg.content.trim())
        ) {
          scenarioKey = 'plan-generate';
        }
        const scenario = SCENARIOS_EXTENDED[scenarioKey as keyof typeof SCENARIOS_EXTENDED];

        queueMicrotask(() => {
          if (scenario && simContextRef.current) {
            void simContextRef.current.run(scenario, { userPrompt: userMsg.content });
          }
        });

        return kept;
      });

      toast({ title: 'Regenerating', description: 'Re-running the agent for your last message.' });
    },
    [toast]
  );

  const handleCompact = useCallback(() => {
    if (isCompacting) return;
    setIsCompacting(true);
    // Animate: reduce context usage by 75% after a brief "compacting" delay
    setTimeout(() => {
      setContextUsed((u) => Math.max(0, Math.round(u * 0.25)));
      setMessages((prev) => {
        // Keep last 6 messages as-is, replace earlier ones with a summary sentinel
        if (prev.length <= 6) return prev;
        const summary: ChatMessage = {
          id: `msg-compact-${Date.now()}`,
          role: 'assistant',
          content: `*[Conversation compacted — ${prev.length - 6} earlier messages summarized to save context.]*`,
          timestamp: nowStamp(),
        };
        return [summary, ...prev.slice(-6)];
      });
      setIsCompacting(false);
      toast({ title: 'Context compacted', description: 'Older messages have been summarized.' });
    }, 900);
  }, [isCompacting, toast]);

  /** Fork a new session from the point of an assistant message. */
  const handleForkFromMessage = useCallback(
    (messageId: string) => {
      const idx = messages.findIndex((m) => m.id === messageId);
      if (idx < 0) return;
      const forkedMessages = messages.slice(0, idx + 1);
      const id = `sess-${Date.now()}`;
      const newSession: Session = {
        id,
        name: `Fork — ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
        timestamp: 'Just now',
        isActive: true,
        mode: 'build',
        messages: [],
        todos: [],
        contextUsed: 0,
        contextLimit,
      };
      setProjects((ps) =>
        ps.map((p) => {
          if (p.id !== activeProjectId) return p;
          return {
            ...p,
            isExpanded: true,
            sessions: [newSession, ...p.sessions.map((s) => ({ ...s, isActive: false }))],
          };
        })
      );
      setActiveSessionId(id);
      setMessages(forkedMessages);
      setTodos([]);
      setPlan(null);
      setPlanSteps([]);
      setPlanComments([]);
      setChangelogEntries([]);
      setContextUsed(0);
      setTabs(defaultTabs);
      setActiveTabId('tab-chat');
      toast({ title: 'Session forked', description: 'New session created from this point.' });
    },
    [messages, activeProjectId, contextLimit, toast]
  );

  // ── Command approval handlers ──
  const handleApproveCommand = useCallback(
    (toolCallId: string, whitelist: boolean) => {
      let commandTarget: string | null = null;
      // Flip the tool call from pending-approval to running so the scenario sees progress.
      setMessages((prev) =>
        prev.map((m) => {
          if (!m.toolCalls) return m;
          return {
            ...m,
            toolCalls: m.toolCalls.map((tc) => {
              if (tc.id !== toolCallId) return tc;
              commandTarget = tc.target;
              return {
                ...tc,
                status: 'running' as const,
                requiresApproval: false,
                isWhitelisted: whitelist || tc.isWhitelisted,
              };
            }),
          };
        })
      );
      pendingApprovalsRef.current[toolCallId] = whitelist ? 'approved-whitelist' : 'approved';

      if (whitelist && commandTarget) {
        setCommandAllowlist((prev) => (prev.includes(commandTarget!) ? prev : [...prev, commandTarget!]));
        toast({
          title: 'Command allowlisted',
          description: `"${commandTarget}" will now run without asking.`,
        });
      } else {
        toast({ title: 'Allowed', description: `Running command now.` });
      }
    },
    [toast]
  );

  const handleDenyCommand = useCallback(
    (toolCallId: string) => {
      setMessages((prev) =>
        prev.map((m) => {
          if (!m.toolCalls) return m;
          return {
            ...m,
            toolCalls: m.toolCalls.map((tc) =>
              tc.id === toolCallId
                ? { ...tc, status: 'failed' as const, output: 'Denied by user.' }
                : tc
            ),
          };
        })
      );
      pendingApprovalsRef.current[toolCallId] = 'denied';
      toast({ title: 'Denied', description: 'Command will not run.' });
    },
    [toast]
  );

  const handleAnswerQuestion = useCallback(
    (_questionId: string, answer: string) => {
      handleSendMessage(answer);
    },
    [handleSendMessage]
  );

  // ── Replay demo ──
  const handleReplayDemo = useCallback(() => {
    setMessages([]);
    setTodos([]);
    setPlan(null);
    setPlanSteps([]);
    setPlanComments([]);
    setChangelogEntries([]);
    setContextUsed(0);
    setTabs(defaultTabs);
    setActiveTabId('tab-chat');

    setTimeout(() => {
      const userMsg: ChatMessage = {
        id: `msg-${Date.now()}`,
        role: 'user',
        content: 'Add user authentication with JWT to the Express backend. I need registration, login, and a middleware to protect routes.',
        timestamp: nowStamp(),
      };
      setMessages([userMsg]);
      simContextRef.current?.run(SCENARIOS['intro-clarify'], {
        userPrompt: userMsg.content,
      });
    }, 200);
  }, []);

  // ── Onboarding ──
  if (showOnboarding) {
    return <OnboardingFlow onComplete={() => setShowOnboarding(false)} />;
  }

  // ── Render Tab Content ──
  const renderTabContent = () => {
    const activeTab = tabs.find((t) => t.id === activeTabId);

    // Handle file tabs
    if (activeTab?.type === 'file') {
      const filePath = activeTab.filePath || '';
      const content = filePath ? mockFileContents[filePath] || '' : '';
      const entry = changelogEntries.find((e) => e.filePath === filePath);
      const fileStatus: 'added' | 'modified' | 'deleted' | null = entry?.status || null;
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
      case 'tab-plan':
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
            onClose={() => closeTab('tab-plan')}
            isUpdating={isPlanUpdating}
          />
        );
      case 'tab-flow-report':
        return <FlowReportComponent report={mockFlowReport} onClose={() => closeTab('tab-flow-report')} />;
      case 'tab-chat':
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
                toast({
                  title: "Model doesn't support images",
                  description: `${activeModel} is text-only. Switch to a multimodal model (e.g. GPT-4o, Claude 4, Gemini 2.5) to attach images.`,
                  variant: 'destructive',
                });
              }}
            />
          </div>
        );
    }
  };

  return (
    <div className="h-screen w-screen flex flex-col bg-background overflow-hidden">
      {/* Desktop title bar — platform-adaptive, wires to Tauri's appWindow at runtime */}
      <TitleBar />

      {/* Settings Overlay */}
      <SettingsOverlay
        isOpen={view === 'settings'}
        onClose={() => {
          setView('chat');
          setSettingsInitialSection(null);
        }}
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
        onToggleIndexingEnabled={(enabled) =>
          setIndexingStatus((s) => ({
            ...s,
            enabled,
            state: enabled ? (s.state === 'idle' ? 'ready' : s.state) : 'idle',
            message: enabled ? 'Index is up to date' : 'Codebase indexing is off',
          }))
        }
        onToggleIndexGitignored={(indexGitignored) =>
          setIndexingStatus((s) => ({ ...s, indexGitignored }))
        }
        initialSection={settingsInitialSection}
      />

      {/* Shortcuts overlay — opens with Ctrl/Cmd + / */}
      <ShortcutsOverlay isOpen={showShortcuts} onClose={() => setShowShortcuts(false)} />

      {/* Command palette — Cmd+K */}
      <CommandPalette
        isOpen={showCommandPalette}
        onClose={() => setShowCommandPalette(false)}
        onOpenSettings={(section) => {
          setSettingsInitialSection(section ?? null);
          setView('settings');
        }}
        onNewSession={handleNewSession}
        onToggleChangelog={() => setRightPanelOpen((v) => !v)}
        onChangeMode={(m) => setMode(m)}
        onOpenSearch={() => { setShowGlobalSearch(true); setShowCommandPalette(false); }}
        onShowShortcuts={() => { setShowShortcuts(true); setShowCommandPalette(false); }}
      />

      {/* Global search — Cmd+P */}
      <GlobalSearch
        isOpen={showGlobalSearch}
        onClose={() => setShowGlobalSearch(false)}
        projects={projects}
        messages={messages}
        onSelectSession={handleSessionSelect}
      />

      {/* Main App Layout */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left Sidebar */}
        <Sidebar
          projects={projects}
          activeSessionId={activeSessionId}
          onSessionSelect={handleSessionSelect}
          onToggleProject={handleToggleProject}
          onNewProject={() => {}}
          onNewSession={handleNewSession}
          onOpenSettings={() => setView('settings')}
          isCollapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed(!sidebarCollapsed)}
          onRenameSession={handleRenameSession}
          onDeleteSession={handleDeleteSession}
        />

        {/* Main Content Area */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Tab Bar — drag region on the spacer so the window is draggable
              from the empty area between the tabs and the right-side controls. */}
          <div className="app-chrome px-4 py-1.5 border-b border-border flex items-center gap-1 bg-card/50 backdrop-blur-sm overflow-x-auto">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium transition-colors shrink-0 ${
                  activeTabId === tab.id
                    ? 'bg-accent text-foreground'
                    : 'text-muted-foreground hover:text-foreground hover:bg-accent/30'
                }`}
                onClick={() => {
                  setActiveTabId(tab.id);
                  // When switching back to chat tab, trigger scroll to bottom
                  if (tab.id === 'tab-chat') {
                    setShouldChatScrollToBottom(true);
                  }
                }}
              >
                {tab.type === 'chat' && <Zap className="w-3 h-3" />}
                {tab.type === 'plan' && <FileText className="w-3 h-3" />}
                {tab.type === 'flow-report' && <GitCommitHorizontal className="w-3 h-3" />}
                {tab.type === 'file' && <FileCode2 className="w-3 h-3" />}
                {tab.title}
                {tab.isClosable && (
                  <span
                    className="ml-1 w-4 h-4 rounded-full flex items-center justify-center hover:bg-destructive/20 transition-colors text-muted-foreground hover:text-destructive"
                    onClick={(e) => {
                      e.stopPropagation();
                      closeTab(tab.id);
                    }}
                  >
                    <X className="w-3 h-3" />
                  </span>
                )}
              </button>
            ))}

            <div className="flex-1" data-tauri-drag-region />

            {/* Replay demo */}
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-6 text-[10px] rounded-lg gap-1 text-muted-foreground hover:text-foreground"
                    onClick={handleReplayDemo}
                  >
                    <RefreshCw className="w-3 h-3" />
                    Replay demo
                  </Button>
                </TooltipTrigger>
                <TooltipContent className="text-xs">Resets the session and replays the scripted flow</TooltipContent>
              </Tooltip>
            </TooltipProvider>

            {/* Theme Picker */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-6 gap-1.5 text-[10px] rounded-lg px-2 text-muted-foreground hover:text-foreground"
                  title="Change theme"
                >
                  <span className="flex gap-0.5">
                    {currentTheme.swatches.map((s, i) => (
                      <span
                        key={i}
                        className="w-2.5 h-2.5 rounded-full border border-white/10"
                        style={{ background: s }}
                      />
                    ))}
                  </span>
                  <span>{currentTheme.label}</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52 max-h-72 overflow-y-auto agora-scroll">
                {themes.map((t) => (
                  <DropdownMenuItem
                    key={t.id}
                    onClick={() => setTheme(t.id)}
                    className="flex items-center gap-2 cursor-pointer"
                  >
                    <span className="flex gap-0.5">
                      {t.swatches.map((s, i) => (
                        <span key={i} className="w-3 h-3 rounded-full" style={{ background: s }} />
                      ))}
                    </span>
                    <span className="text-xs flex-1">{t.label}</span>
                    {t.id === themeId && <Check className="w-3 h-3 text-primary ml-auto" />}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Indexing status pill */}
            <IndexingStatusPill
              status={indexingStatus}
              onSync={handleStartIndexing}
              onDelete={handleDeleteIndex}
              onToggleEnabled={(enabled) =>
                setIndexingStatus((s) => ({
                  ...s,
                  enabled,
                  state: enabled ? (s.state === 'idle' ? 'ready' : s.state) : 'idle',
                  message: enabled ? 'Index is up to date' : 'Codebase indexing is off',
                }))
              }
              onToggleGitignored={(indexGitignored) =>
                setIndexingStatus((s) => ({ ...s, indexGitignored }))
              }
              onOpenSettings={() => {
                setSettingsInitialSection('indexing');
                setView('settings');
              }}
            />

            {/* Right Panel Toggle */}
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className={`w-8 h-8 rounded-lg ${
                      rightPanelOpen ? 'bg-accent text-foreground' : 'text-muted-foreground'
                    }`}
                    onClick={() => setRightPanelOpen(!rightPanelOpen)}
                  >
                    {rightPanelOpen ? <PanelRightClose className="w-4 h-4" /> : <PanelRightOpen className="w-4 h-4" />}
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{rightPanelOpen ? 'Hide Panel' : 'Show Panel'}</TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </div>

          {/* Tab Content */}
          <div className="flex-1 flex flex-col min-h-0">{renderTabContent()}</div>
        </div>

        {/* Right Panel: Files + Changelog */}
        <RightPanel
          files={mockWorkspaceFiles}
          onFileSelect={handleFileSelect}
          changedFiles={changedFiles}
          selectedFilePath={tabs.find((t) => t.id === activeTabId)?.type === 'file' ? tabs.find((t) => t.id === activeTabId)?.filePath : undefined}
          projectName="saas-app"
          changelogEntries={changelogEntries}
          onFileAccept={handleFileAccept}
          onFileReject={handleFileReject}
          onAcceptAll={handleAcceptAll}
          onRejectAll={handleRejectAll}
          reviewPolicy={reviewPolicy}
          onChangeReviewPolicy={setReviewPolicy}
          isOpen={rightPanelOpen}
          onToggle={() => setRightPanelOpen(!rightPanelOpen)}
        />
      </div>
    </div>
  );
}
