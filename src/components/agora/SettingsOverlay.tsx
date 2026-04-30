
import React, { useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  Settings, X, Key, Bot, Wrench, ChevronDown, ChevronRight,
  Eye, EyeOff, Server, Shield, Plus, Code, FileCode, Check,
  ExternalLink, Search, Sparkles, Database, Keyboard, Palette,
  Trash2, RotateCw, Terminal, Download, Star, Package,
  Code2, Globe, GitBranch, BarChart2, Zap, ChevronLeft,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Checkbox } from '@/components/ui/checkbox';
import { Separator } from '@/components/ui/separator';
import { Card, CardContent } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import {
  Provider, MCPServer, AgentSkill, SupportedProvider, ReviewPolicy, IndexingStatus,
} from '@/lib/types';
import { supportedProviders as builtInSupportedProviders } from '@/lib/mock-data';
import { SHORTCUT_GROUPS, keyLabel } from '@/lib/shortcuts';
import { useTheme, THEMES } from '@/lib/theme';

// ── Simple Markdown renderer (no external dep) ──
function SimpleMarkdown({ content }: { content: string }) {
  const lines = content.split('\n');
  const elements: React.ReactNode[] = [];
  let listItems: string[] = [];

  const flushList = (key: string) => {
    if (listItems.length === 0) return;
    elements.push(
      <ul key={key} className="list-disc list-inside space-y-0.5 text-xs text-foreground/80 mb-2 pl-1">
        {listItems.map((li, i) => <li key={i}>{renderInline(li)}</li>)}
      </ul>
    );
    listItems = [];
  };

  const renderInline = (text: string): React.ReactNode => {
    // Bold **text**
    const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
    return parts.map((part, i) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return <strong key={i} className="font-semibold text-foreground">{part.slice(2, -2)}</strong>;
      }
      if (part.startsWith('`') && part.endsWith('`')) {
        return <code key={i} className="bg-muted/60 px-1 py-0.5 rounded text-[10px] font-mono text-primary">{part.slice(1, -1)}</code>;
      }
      return part;
    });
  };

  lines.forEach((line, idx) => {
    const key = `md-${idx}`;
    // H1
    if (line.startsWith('# ')) {
      flushList(`list-before-${idx}`);
      elements.push(<h1 key={key} className="text-sm font-bold text-foreground mb-1.5 mt-2 first:mt-0">{line.slice(2)}</h1>);
      return;
    }
    // H2
    if (line.startsWith('## ')) {
      flushList(`list-before-${idx}`);
      elements.push(<h2 key={key} className="text-xs font-semibold text-foreground/90 mb-1 mt-2 uppercase tracking-wide">{line.slice(3)}</h2>);
      return;
    }
    // H3
    if (line.startsWith('### ')) {
      flushList(`list-before-${idx}`);
      elements.push(<h3 key={key} className="text-xs font-semibold text-foreground/80 mb-1 mt-1.5">{line.slice(4)}</h3>);
      return;
    }
    // List item
    if (line.match(/^[-*] /)) {
      listItems.push(line.slice(2));
      return;
    }
    // Numbered list
    if (line.match(/^\d+\. /)) {
      listItems.push(line.replace(/^\d+\. /, ''));
      return;
    }
    // Empty line
    if (line.trim() === '') {
      flushList(`list-${idx}`);
      return;
    }
    // Paragraph
    flushList(`list-before-${idx}`);
    elements.push(<p key={key} className="text-xs text-foreground/80 mb-1.5 leading-relaxed">{renderInline(line)}</p>);
  });
  flushList('list-end');

  return <div className="space-y-0.5">{elements}</div>;
}

// ── Marketplace skill definitions ──
interface MarketplaceSkill {
  id: string;
  name: string;
  description: string;
  author: string;
  stars: number;
  downloads: number;
  category: string;
  tags: string[];
  icon: React.ReactNode;
  installed: boolean;
  featured?: boolean;
  content: string;
}

const MARKETPLACE_CATEGORIES = ['All', 'Dev Tools', 'Cloud & Deploy', 'Security', 'Analytics', 'AI', 'Git'];

const MARKETPLACE_SKILLS: MarketplaceSkill[] = [
  {
    id: 'ms-1', name: 'refactor', description: 'Refactors code for better maintainability, readability, and performance',
    author: 'agora-core', stars: 842, downloads: 14200, category: 'Dev Tools',
    tags: ['refactor', 'clean code'], icon: <Code2 className="w-4 h-4" />, installed: true, featured: true,
    content: `# Refactor Skill\n\nAnalyzes code structure and suggests/implements refactoring improvements.\n\n## Triggers\n- User asks to "refactor" or "clean up" code\n- Code quality metrics below threshold\n\n## Steps\n1. Analyze current code structure\n2. Identify refactoring opportunities\n3. Apply changes with explanations`,
  },
  {
    id: 'ms-2', name: 'deploy', description: 'Deploys to Vercel, Railway, AWS, GCP with zero-config detection',
    author: 'agora-core', stars: 1203, downloads: 22400, category: 'Cloud & Deploy',
    tags: ['deploy', 'vercel', 'aws'], icon: <Globe className="w-4 h-4" />, installed: true, featured: true,
    content: `# Deploy Skill\n\nZero-config deployment to major cloud providers.\n\n## Supported Platforms\n- **Vercel** — Next.js, static sites\n- **Railway** — Node.js, Dockerfiles\n- **AWS** — Amplify, Lambda, EC2\n- **GCP** — Cloud Run, App Engine`,
  },
  {
    id: 'ms-3', name: 'git-workflow', description: 'Manages branches, commits with conventional messages, and PR descriptions',
    author: 'agora-core', stars: 734, downloads: 18900, category: 'Git',
    tags: ['git', 'pr', 'commit'], icon: <GitBranch className="w-4 h-4" />, installed: true,
    content: `# Git Workflow Skill\n\n## Conventional Commits\nAutomatically formats commits as:\n- \`feat:\` new features\n- \`fix:\` bug fixes\n- \`chore:\` maintenance\n\n## PR Descriptions\nGenerates structured PR descriptions with context, changes, and test plan.`,
  },
  {
    id: 'ms-4', name: 'test-writer', description: 'Automatically generates unit and integration tests with high coverage',
    author: 'community', stars: 591, downloads: 9800, category: 'Dev Tools',
    tags: ['tests', 'jest', 'vitest'], icon: <Check className="w-4 h-4" />, installed: false, featured: true,
    content: `# Test Writer Skill\n\nGenerates comprehensive test suites for your code.\n\n## Supported Frameworks\n- **Jest** / **Vitest** for JavaScript/TypeScript\n- **pytest** for Python\n- **Go testing** for Go\n\n## Coverage Target\nAims for >80% line coverage by default.`,
  },
  {
    id: 'ms-5', name: 'security-audit', description: 'Scans for OWASP Top-10 vulnerabilities and dependency risks',
    author: 'community', stars: 412, downloads: 7100, category: 'Security',
    tags: ['security', 'owasp', 'audit'], icon: <Shield className="w-4 h-4" />, installed: false,
    content: `# Security Audit Skill\n\nScans your codebase for security vulnerabilities.\n\n## Checks\n- **SQL injection** patterns\n- **XSS** vulnerabilities\n- **Insecure dependencies** via npm audit\n- **Hardcoded secrets** detection\n- **OWASP Top 10** coverage`,
  },
  {
    id: 'ms-6', name: 'db-migrate', description: 'Generates and applies database migrations for Prisma, Drizzle, or raw SQL',
    author: 'community', stars: 328, downloads: 5300, category: 'Analytics',
    tags: ['database', 'prisma', 'drizzle'], icon: <Database className="w-4 h-4" />, installed: false,
    content: `# DB Migrate Skill\n\nManages database schema changes safely.\n\n## Supported ORMs\n- **Prisma** — generates \`prisma migrate dev\`\n- **Drizzle** — push and generate migrations\n- **Raw SQL** — creates versioned migration files`,
  },
  {
    id: 'ms-7', name: 'docker-compose', description: 'Creates optimized Dockerfiles and docker-compose setups for any stack',
    author: 'community', stars: 267, downloads: 4800, category: 'Cloud & Deploy',
    tags: ['docker', 'devops'], icon: <Package className="w-4 h-4" />, installed: false,
    content: `# Docker Compose Skill\n\nScaffolds production-ready Docker configurations.\n\n## Features\n- Multi-stage builds for smaller images\n- Health check configuration\n- Volume and network definitions\n- \`.env\` integration`,
  },
  {
    id: 'ms-8', name: 'perf-profiler', description: 'Identifies performance bottlenecks and generates optimized rewrites',
    author: 'community', stars: 198, downloads: 3200, category: 'Analytics',
    tags: ['performance', 'profiling'], icon: <BarChart2 className="w-4 h-4" />, installed: false,
    content: `# Performance Profiler Skill\n\nFinds and fixes bottlenecks in your code.\n\n## Analysis Types\n- **Bundle size** analysis\n- **Render performance** (React)\n- **Database query** optimization\n- **Algorithm complexity** review`,
  },
  {
    id: 'ms-9', name: 'prompt-engineer', description: 'Refines LLM prompts for accuracy, conciseness, and output consistency',
    author: 'agora-core', stars: 445, downloads: 8700, category: 'AI',
    tags: ['ai', 'prompts', 'llm'], icon: <Sparkles className="w-4 h-4" />, installed: false,
    content: `# Prompt Engineer Skill\n\nOptimizes prompts for better AI outputs.\n\n## Techniques\n- **Chain-of-thought** structuring\n- **Few-shot** example injection\n- **Output format** specification\n- **Temperature** and parameter tuning`,
  },
];

function formatNum(n: number) { return n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n); }


interface SettingsOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  providers: Provider[];
  mcpServers: MCPServer[];
  agents: AgentSkill[];
  skills: AgentSkill[];
  detectedConfigs: { path: string; type: string; exists: boolean; priority: number }[];
  reviewPolicy?: ReviewPolicy;
  onChangeReviewPolicy?: (policy: ReviewPolicy) => void;

  // Agents / approval
  autoRunEnabled?: boolean;
  onChangeAutoRunEnabled?: (v: boolean) => void;
  commandAllowlist?: string[];
  onChangeCommandAllowlist?: (list: string[]) => void;

  // Indexing
  indexingStatus?: IndexingStatus;
  onSyncIndex?: () => void;
  onDeleteIndex?: () => void;
  onToggleIndexingEnabled?: (v: boolean) => void;
  onToggleIndexGitignored?: (v: boolean) => void;

  // Deep-linking
  initialSection?: string | null;
}

type SettingsSectionId =
  | 'general'
  | 'models'
  | 'indexing'
  | 'agents'
  | 'skills'
  | 'mcp'
  | 'review'
  | 'keyboard';

interface SettingsSection {
  id: SettingsSectionId;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
  keywords: string[];
}

const SETTINGS_SECTIONS: SettingsSection[] = [
  { id: 'general',  label: 'General',       Icon: Palette,  keywords: ['appearance', 'theme', 'language'] },
  { id: 'models',   label: 'Models',        Icon: Key,      keywords: ['provider', 'api', 'openai', 'anthropic', 'ollama', 'gemini'] },
  { id: 'indexing', label: 'Indexing & Docs', Icon: Database, keywords: ['index', 'search', 'docs', 'codebase', 'sync'] },
  { id: 'agents',   label: 'Agents',        Icon: Bot,      keywords: ['auto-run', 'allowlist', 'commands', 'approval'] },
  { id: 'skills',   label: 'Skills',        Icon: Wrench,   keywords: ['skills', 'instructions'] },
  { id: 'mcp',      label: 'MCP',           Icon: Server,   keywords: ['mcp', 'server', 'tools'] },
  { id: 'review',   label: 'Review Policy', Icon: Shield,   keywords: ['review', 'accept', 'reject'] },
  { id: 'keyboard', label: 'Keyboard Shortcuts', Icon: Keyboard, keywords: ['shortcut', 'hotkey', 'key'] },
];

// ── Configure Provider Dialog (for supported providers) ──
function ConfigureProviderDialog({ provider, isOpen, onClose, onSave }: {
  provider: SupportedProvider;
  isOpen: boolean;
  onClose: () => void;
  onSave: (p: Omit<Provider, 'id' | 'isEnabled' | 'isActive'>) => void;
}) {
  const [apiKey, setApiKey] = useState('');
  const [model, setModel] = useState(provider.defaultModel);
  const [showKey, setShowKey] = useState(false);

  const handleSave = () => {
    if (provider.id === 'ollama' || apiKey) {
      onSave({
        name: provider.name,
        baseUrl: provider.baseUrl,
        apiKey,
        model,
        type: provider.id === 'ollama' ? 'custom' as const : provider.id as any,
        supportedProviderId: provider.id,
      });
      setApiKey('');
      onClose();
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md bg-card border-border">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span className="text-lg">{provider.icon}</span>
            Configure {provider.name}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3 py-2">
          <p className="text-xs text-muted-foreground">{provider.description}</p>
          <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-muted/30 border border-border/50">
            <span className="text-xs text-muted-foreground">Base URL:</span>
            <span className="text-xs font-mono text-foreground/80 flex-1 truncate">{provider.baseUrl}</span>
          </div>
          {provider.id !== 'ollama' && (
            <div>
              <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">API Key</label>
              <div className="relative mt-1">
                <Input
                  className="h-8 text-xs bg-background/50 pr-10"
                  type={showKey ? 'text' : 'password'}
                  placeholder="sk-..."
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                />
                <Button variant="ghost" size="icon" className="absolute right-1 top-1/2 -translate-y-1/2 w-6 h-6" onClick={() => setShowKey(!showKey)}>
                  {showKey ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                </Button>
              </div>
            </div>
          )}
          <div>
            <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Model</label>
            <div className="flex flex-wrap gap-1.5 mt-1">
              {provider.models.map((m) => (
                <button
                  key={m}
                  className={`px-2.5 py-1 rounded-lg text-xs font-mono transition-colors border ${
                    model === m
                      ? 'bg-primary/15 text-primary border-primary/30'
                      : 'bg-muted/30 text-muted-foreground border-border hover:border-primary/20 hover:text-foreground'
                  }`}
                  onClick={() => setModel(m)}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
          <a
            href={provider.docsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 text-xs text-primary hover:text-primary/80 transition-colors"
          >
            <ExternalLink className="w-3 h-3" />
            View {provider.name} documentation
          </a>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" size="sm" className="rounded-lg" onClick={onClose}>Cancel</Button>
          <Button
            size="sm"
            className="rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground"
            onClick={handleSave}
            disabled={provider.id !== 'ollama' && !apiKey}
          >
            Save & Activate
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Custom Provider Add Dialog ──
function AddCustomProviderDialog({ isOpen, onClose, onSave }: { isOpen: boolean; onClose: () => void; onSave: (p: Omit<Provider, 'id' | 'isEnabled' | 'isActive'>) => void }) {
  const [name, setName] = useState('');
  const [baseUrl, setBaseUrl] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [model, setModel] = useState('');
  const [showKey, setShowKey] = useState(false);

  const handleSave = () => {
    if (name && baseUrl && model) {
      onSave({ name, baseUrl, apiKey, model, type: 'custom' as const });
      setName(''); setBaseUrl(''); setApiKey(''); setModel('');
      onClose();
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md bg-card border-border">
        <DialogHeader>
          <DialogTitle>Add Custom Provider</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 py-2">
          <p className="text-xs text-muted-foreground">Add an OpenAI-compatible API endpoint (Responses API format).</p>
          <div>
            <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Name</label>
            <Input className="h-8 text-xs bg-background/50 mt-1" placeholder="My Provider" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Base URL</label>
            <Input className="h-8 text-xs bg-background/50 mt-1" placeholder="https://api.openai.com/v1" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} />
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">API Key</label>
            <div className="relative mt-1">
              <Input className="h-8 text-xs bg-background/50 pr-10" type={showKey ? 'text' : 'password'} placeholder="sk-..." value={apiKey} onChange={(e) => setApiKey(e.target.value)} />
              <Button variant="ghost" size="icon" className="absolute right-1 top-1/2 -translate-y-1/2 w-6 h-6" onClick={() => setShowKey(!showKey)}>
                {showKey ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
              </Button>
            </div>
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Model</label>
            <Input className="h-8 text-xs bg-background/50 mt-1" placeholder="gpt-4o" value={model} onChange={(e) => setModel(e.target.value)} />
          </div>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" size="sm" className="rounded-lg" onClick={onClose}>Cancel</Button>
          <Button size="sm" className="rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground" onClick={handleSave} disabled={!name || !baseUrl || !model}>Save Provider</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Provider Card (configured) ──
function ProviderCard({ provider, isActive, onSetActive }: { provider: Provider; isActive: boolean; onSetActive: () => void }) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const supportedInfo = builtInSupportedProviders.find(sp => sp.id === provider.supportedProviderId);

  return (
    <Card className="border-border bg-card">
      <CardContent className="p-3">
        <button className="w-full flex items-center gap-3" onClick={() => setIsExpanded(!isExpanded)}>
          {isExpanded ? <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" /> : <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />}
          <div className="flex items-center gap-2">
            {supportedInfo && <span className="text-sm">{supportedInfo.icon}</span>}
            <div className={`w-2 h-2 rounded-full shrink-0 ${isActive ? 'bg-primary' : provider.isEnabled ? 'bg-amber-400' : 'bg-muted-foreground/30'}`} />
          </div>
          <span className="text-sm font-medium flex-1 text-left">{provider.name}</span>
          <Badge variant="secondary" className="text-xs h-4 px-1.5 font-mono">{provider.model}</Badge>
          {isActive && <Badge className="text-xs h-4 px-1.5 bg-primary/15 text-primary border-primary/20">Active</Badge>}
        </button>
        {isExpanded && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="mt-3 space-y-2">
            <div><label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Base URL</label><Input className="h-8 text-xs bg-background/50 mt-1" defaultValue={provider.baseUrl} /></div>
            <div><label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Model</label><Input className="h-8 text-xs bg-background/50 mt-1" defaultValue={provider.model} /></div>
            <div>
              <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">API Key</label>
              <div className="relative mt-1">
                <Input className="h-8 text-xs bg-background/50 pr-10" type={showKey ? 'text' : 'password'} defaultValue={provider.apiKey} />
                <Button variant="ghost" size="icon" className="absolute right-1 top-1/2 -translate-y-1/2 w-6 h-6" onClick={() => setShowKey(!showKey)}>
                  {showKey ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                </Button>
              </div>
            </div>
            <div className="flex items-center gap-2 pt-1">
              <Button size="sm" className={`h-7 text-xs rounded-lg gap-1 ${isActive ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}`} onClick={onSetActive} disabled={isActive}>
                <Check className="w-3 h-3" />{isActive ? 'Active Provider' : 'Set Active'}
              </Button>
            </div>
          </motion.div>
        )}
      </CardContent>
    </Card>
  );
}

// ── Supported Provider Card (unconfigured) ──
function SupportedProviderCard({ provider, isConfigured, onConfigure }: {
  provider: SupportedProvider;
  isConfigured: boolean;
  onConfigure: () => void;
}) {
  return (
    <Card className={`border bg-card transition-colors ${isConfigured ? 'border-border opacity-50' : 'border-border hover:border-primary/20 cursor-pointer'}`}
      onClick={isConfigured ? undefined : onConfigure}>
      <CardContent className="p-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-muted/50 flex items-center justify-center text-lg shrink-0">
            {provider.icon}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium">{provider.name}</span>
              {isConfigured && <Badge className="text-[8px] h-3 px-1 bg-primary/15 text-primary border-0">Added</Badge>}
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed mt-0.5 truncate">{provider.description}</p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <Badge variant="secondary" className="text-xs h-4 px-1.5 font-mono">{provider.models.length} models</Badge>
            {!isConfigured && (
              <Button variant="ghost" size="sm" className="h-7 text-xs rounded-lg gap-1 text-primary hover:text-primary/80 hover:bg-primary/10">
                <Plus className="w-3 h-3" />Add
              </Button>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// ── Agent/Skill Card ──
function AgentSkillCard({ item, type }: { item: AgentSkill; type: 'agent' | 'skill' }) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [viewMode, setViewMode] = useState<'preview' | 'code'>('preview');
  const [isEditable, setIsEditable] = useState(false);
  const [editContent, setEditContent] = useState(item.code || '');

  return (
    <Card className="border-border bg-card">
      <CardContent className="p-3">
        <button className="w-full flex items-center gap-3" onClick={() => setIsExpanded(!isExpanded)}>
          {isExpanded ? <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" /> : <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />}
          <Switch checked={item.isEnabled} className="scale-75" onClick={(e) => e.stopPropagation()} />
          <span className="text-sm font-medium flex-1 text-left">{item.name}</span>
          <span className="text-xs text-muted-foreground font-mono">{item.source}</span>
        </button>
        {isExpanded && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="mt-3 space-y-2">
            <p className="text-xs text-muted-foreground">{item.description}</p>
            {/* Preview/Code Toggle */}
            <div className="flex items-center gap-1 bg-muted/50 rounded-lg p-0.5">
              <button className={`flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium transition-all ${viewMode === 'preview' ? 'bg-background shadow-sm text-foreground' : 'text-muted-foreground'}`}
                onClick={() => setViewMode('preview')}>
                <Eye className="w-3 h-3" />Preview
              </button>
              <button className={`flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium transition-all ${viewMode === 'code' ? 'bg-background shadow-sm text-foreground' : 'text-muted-foreground'}`}
                onClick={() => setViewMode('code')}>
                <Code className="w-3 h-3" />Code
              </button>
              <div className="flex-1" />
              <button className={`flex items-center gap-1 px-2 py-1 rounded-md text-xs transition-all ${isEditable ? 'text-primary bg-primary/10' : 'text-muted-foreground hover:text-foreground'}`}
                onClick={() => setIsEditable(!isEditable)}>
                {isEditable ? 'Editing' : 'Edit'}
              </button>
            </div>
            {/* Content */}
            <div className="rounded-lg border border-border overflow-hidden">
              {viewMode === 'preview' ? (
                <div className="p-3 max-h-48 overflow-y-auto agora-scroll">
                  <SimpleMarkdown content={item.content || 'No preview available'} />
                </div>
              ) : isEditable ? (
                <Textarea className="min-h-[120px] text-xs font-mono bg-background/50 border-0 rounded-none resize-y" value={editContent} onChange={(e) => setEditContent(e.target.value)} />
              ) : (
                <div className="p-3 text-xs font-mono text-foreground/60 max-h-48 overflow-y-auto whitespace-pre-wrap agora-scroll">{item.code || 'No code available'}</div>
              )}
            </div>
          </motion.div>
        )}
      </CardContent>
    </Card>
  );
}

// ── MCP Server Card ──
function MCPServerCard({ server }: { server: MCPServer }) {
  const [isExpanded, setIsExpanded] = useState(false);
  const statusColor = server.status === 'connected' ? 'bg-primary' : server.status === 'error' ? 'bg-red-400' : 'bg-muted-foreground';

  return (
    <Card className="border-border bg-card">
      <CardContent className="p-3">
        <button className="w-full flex items-center gap-3" onClick={() => setIsExpanded(!isExpanded)}>
          {isExpanded ? <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" /> : <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />}
          <Server className="w-4 h-4 text-muted-foreground shrink-0" />
          <span className="text-sm font-medium flex-1 text-left">{server.name}</span>
          <div className="flex items-center gap-1.5"><div className={`w-2 h-2 rounded-full ${statusColor}`} /><Badge variant="secondary" className="text-xs h-4 px-1.5">{server.transport}</Badge></div>
        </button>
        {isExpanded && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="mt-3 space-y-3">
            <div className="text-xs text-muted-foreground font-mono">{server.configPath}</div>
            <div className="space-y-2">
              <div className="text-xs font-medium text-muted-foreground uppercase tracking-wider flex items-center gap-1.5"><Shield className="w-3 h-3" />Tools & Permissions</div>
              {server.tools.map((tool) => (
                <div key={tool.name} className="bg-muted/30 rounded-lg p-2.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2"><Switch checked={tool.isEnabled} className="scale-75" /><span className="text-xs font-mono font-medium">{tool.name}</span></div>
                  </div>
                  <p className="text-xs text-muted-foreground pl-7">{tool.description}</p>
                  <div className="flex items-center gap-3 pl-7">
                    <div className="flex items-center gap-1.5"><Checkbox checked={tool.permissions.read} className="scale-75" /><span className="text-xs text-muted-foreground">Read</span></div>
                    <div className="flex items-center gap-1.5"><Checkbox checked={tool.permissions.write} className="scale-75" /><span className="text-xs text-muted-foreground">Write</span></div>
                    <div className="flex items-center gap-1.5"><Checkbox checked={tool.permissions.execute} className="scale-75" /><span className="text-xs text-muted-foreground">Execute</span></div>
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </CardContent>
    </Card>
  );
}

// ── Create Skill Dialog (with AI generation option) ──
function CreateSkillDialog({ isOpen, onClose, onSave }: {
  isOpen: boolean;
  onClose: () => void;
  onSave: (skill: Omit<AgentSkill, 'id' | 'isEnabled'>) => void;
}) {
  const [tab, setTab] = useState<'manual' | 'ai'>('ai');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [triggers, setTriggers] = useState('');
  const [code, setCode] = useState('# Enter skill instructions here\n\nYou are a helpful assistant...');
  const [aiPrompt, setAiPrompt] = useState('');
  const [generating, setGenerating] = useState(false);
  const [generated, setGenerated] = useState<string | null>(null);

  const handleGenerate = () => {
    if (!aiPrompt.trim()) return;
    setGenerating(true);
    // Simulate AI generation
    setTimeout(() => {
      const skillName = aiPrompt.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
      setGenerated(
        `# ${aiPrompt}\n\nThis skill helps the agent ${aiPrompt.toLowerCase()}.\n\n## Triggers\n- User asks to "${aiPrompt.toLowerCase()}"\n\n## Steps\n1. Analyze the current context\n2. Execute the task systematically\n3. Report results with clear explanations\n\n## Notes\n- Always confirm before making destructive changes\n- Keep the user informed at each step`
      );
      setName(skillName);
      setDescription(`AI-generated skill for: ${aiPrompt}`);
      setGenerating(false);
    }, 1400);
  };

  const handleSave = () => {
    const content = generated || `# ${name}\n\n${description}${triggers ? `\n\n## Triggers\n${triggers.split(',').map(t => `- ${t.trim()}`).join('\n')}` : ''}`;
    const finalCode = `---\nname: ${name.toLowerCase().replace(/\s+/g, '-')}\ntype: skill\ntriggers: [${triggers ? triggers.split(',').map(t => `"${t.trim()}"`).join(', ') : ''}]\n---\n\n${tab === 'ai' ? (generated || code) : code}`;
    if (name && description) {
      onSave({ name: name.toLowerCase().replace(/\s+/g, '-'), description, type: 'skill', source: '.agora/skills/', content, code: finalCode });
      setName(''); setDescription(''); setTriggers(''); setCode('# Enter skill instructions here\n\nYou are a helpful assistant...'); setAiPrompt(''); setGenerated(null);
      onClose();
    }
  };

  const reset = () => { onClose(); setGenerated(null); setAiPrompt(''); };

  return (
    <Dialog open={isOpen} onOpenChange={reset}>
      <DialogContent className="sm:max-w-lg bg-card border-border">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-primary" />
            Create New Skill
          </DialogTitle>
        </DialogHeader>
        {/* Tab bar */}
        <div className="flex gap-1 bg-muted/50 rounded-lg p-0.5 mb-2">
          <button
            className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-medium transition-all ${tab === 'ai' ? 'bg-background shadow-sm text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
            onClick={() => setTab('ai')}
          >
            <Sparkles className="w-3 h-3" />AI Generate
          </button>
          <button
            className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-medium transition-all ${tab === 'manual' ? 'bg-background shadow-sm text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
            onClick={() => setTab('manual')}
          >
            <Code className="w-3 h-3" />Manual
          </button>
        </div>

        <div className="space-y-3 py-1">
          {tab === 'ai' ? (
            <>
              <p className="text-xs text-muted-foreground">Describe the skill you want to create and the AI agent will generate the instructions for you.</p>
              <div>
                <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Describe the skill</label>
                <div className="flex gap-2 mt-1">
                  <Textarea
                    className="min-h-[72px] text-xs bg-background/50 resize-none flex-1"
                    placeholder="e.g. A skill that automatically writes JSDoc comments for TypeScript functions"
                    value={aiPrompt}
                    onChange={(e) => setAiPrompt(e.target.value)}
                  />
                </div>
              </div>
              <Button
                size="sm"
                className="w-full rounded-lg gap-2 bg-primary hover:bg-primary/90 text-primary-foreground"
                onClick={handleGenerate}
                disabled={!aiPrompt.trim() || generating}
              >
                {generating ? (
                  <><span className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin" />Generating…</>
                ) : (
                  <><Sparkles className="w-3.5 h-3.5" />Generate with AI</>
                )}
              </Button>
              {generated && (
                <div className="rounded-lg border border-primary/20 bg-primary/5 overflow-hidden">
                  <div className="flex items-center gap-2 px-3 py-1.5 border-b border-primary/15">
                    <Check className="w-3 h-3 text-primary" />
                    <span className="text-xs font-medium text-primary">Generated — {name}</span>
                  </div>
                  <div className="p-3 max-h-40 overflow-y-auto agora-scroll">
                    <SimpleMarkdown content={generated} />
                  </div>
                </div>
              )}
            </>
          ) : (
            <>
              <p className="text-xs text-muted-foreground">Skills are saved to <code className="bg-muted/60 px-1 rounded text-[10px] font-mono">.agora/skills/</code>.</p>
              <div>
                <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Skill Name</label>
                <Input className="h-8 text-xs bg-background/50 mt-1" placeholder="e.g. deploy, refactor, test-gen" value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Description</label>
                <Input className="h-8 text-xs bg-background/50 mt-1" placeholder="What does this skill do?" value={description} onChange={(e) => setDescription(e.target.value)} />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Triggers (comma-separated)</label>
                <Input className="h-8 text-xs bg-background/50 mt-1" placeholder="deploy, ship, release" value={triggers} onChange={(e) => setTriggers(e.target.value)} />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Instructions (Markdown)</label>
                <Textarea className="min-h-[120px] text-xs font-mono bg-background/50 mt-1 resize-y" value={code} onChange={(e) => setCode(e.target.value)} />
              </div>
            </>
          )}
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" size="sm" className="rounded-lg" onClick={reset}>Cancel</Button>
          <Button
            size="sm"
            className="rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground"
            onClick={handleSave}
            disabled={tab === 'ai' ? !generated : (!name || !description)}
          >
            Save Skill
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Skills Section (My Skills + Marketplace) ──
function SkillsSection({
  localSkills, sortedConfigs, showCreateSkill, setShowCreateSkill, onCreateSkill,
}: {
  localSkills: AgentSkill[];
  sortedConfigs: { path: string; type: string; exists: boolean; priority: number }[];
  showCreateSkill: boolean;
  setShowCreateSkill: (v: boolean) => void;
  onCreateSkill: (skill: Omit<AgentSkill, 'id' | 'isEnabled'>) => void;
}) {
  const [view, setView] = useState<'mine' | 'marketplace'>('mine');
  const [marketQuery, setMarketQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState('All');
  const [installedIds, setInstalledIds] = useState<Set<string>>(
    () => new Set(MARKETPLACE_SKILLS.filter((s) => s.installed).map((s) => s.id))
  );
  const [installing, setInstalling] = useState<string | null>(null);
  const [selectedSkill, setSelectedSkill] = useState<MarketplaceSkill | null>(null);

  const filtered = useMemo(() => MARKETPLACE_SKILLS.filter((s) => {
    const matchCat = activeCategory === 'All' || s.category === activeCategory;
    const matchQ = !marketQuery.trim() ||
      s.name.toLowerCase().includes(marketQuery.toLowerCase()) ||
      s.description.toLowerCase().includes(marketQuery.toLowerCase());
    return matchCat && matchQ;
  }), [marketQuery, activeCategory]);

  const handleInstall = (skill: MarketplaceSkill) => {
    setInstalling(skill.id);
    setTimeout(() => { setInstalledIds((p) => new Set([...p, skill.id])); setInstalling(null); }, 1200);
  };
  const handleUninstall = (id: string) => setInstalledIds((p) => { const n = new Set(p); n.delete(id); return n; });

  return (
    <div className="flex flex-col h-full">
      {/* Header with toggle */}
      <div className="px-5 py-3 border-b border-border flex items-center gap-3">
        <div className="flex gap-1 bg-muted/50 rounded-lg p-0.5">
          <button
            className={`px-3 py-1 rounded-md text-xs font-medium transition-all ${view === 'mine' ? 'bg-background shadow-sm text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
            onClick={() => { setView('mine'); setSelectedSkill(null); }}
          >My Skills</button>
          <button
            className={`px-3 py-1 rounded-md text-xs font-medium transition-all flex items-center gap-1 ${view === 'marketplace' ? 'bg-background shadow-sm text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
            onClick={() => setView('marketplace')}
          ><Zap className="w-3 h-3" />Marketplace</button>
        </div>
        <div className="flex-1" />
        {view === 'mine' && (
          <Button variant="outline" size="sm" className="h-7 text-xs rounded-lg gap-1.5" onClick={() => setShowCreateSkill(true)}>
            <Plus className="w-3.5 h-3.5" />Create
          </Button>
        )}
        {view === 'marketplace' && (
          <div className="relative">
            <Search className="w-3 h-3 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
            <Input
              className="h-7 pl-7 pr-3 text-xs bg-background/50 w-40"
              placeholder="Search skills…"
              value={marketQuery}
              onChange={(e) => setMarketQuery(e.target.value)}
            />
          </div>
        )}
      </div>

      {/* My Skills view */}
      {view === 'mine' && (
        <div className="flex-1 overflow-y-auto agora-scroll px-5 py-4 space-y-3">
          <div className="grid grid-cols-2 gap-1.5">
            {sortedConfigs.filter(c => c.type === 'skills').map((config) => (
              <div key={config.path} className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-muted/30 text-xs">
                <div className={`w-1.5 h-1.5 rounded-full ${config.exists ? 'bg-primary' : 'bg-muted-foreground/30'}`} />
                <span className="font-mono text-muted-foreground truncate">{config.path}</span>
                {config.priority === 1 && <Badge className="text-[8px] h-3 px-1 bg-primary/15 text-primary border-0 shrink-0">Primary</Badge>}
              </div>
            ))}
          </div>
          <div className="space-y-2">{localSkills.map((s) => <AgentSkillCard key={s.id} item={s} type="skill" />)}</div>
        </div>
      )}

      {/* Marketplace view */}
      {view === 'marketplace' && (
        <div className="flex flex-1 min-h-0">
          {/* List */}
          <div className="flex flex-col w-56 border-r border-border shrink-0 min-h-0">
            {/* Category tabs */}
            <div className="flex flex-col gap-0.5 p-2 border-b border-border">
              {MARKETPLACE_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setActiveCategory(cat)}
                  className={`w-full text-left px-2 py-1 rounded-md text-xs transition-colors ${
                    activeCategory === cat ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:text-foreground hover:bg-accent/40'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
            <div className="flex-1 overflow-y-auto agora-scroll py-1">
              {filtered.map((skill) => (
                <button
                  key={skill.id}
                  onClick={() => setSelectedSkill(skill)}
                  className={`w-full flex items-center gap-2 px-3 py-2 text-left transition-colors ${
                    selectedSkill?.id === skill.id ? 'bg-accent text-foreground' : 'hover:bg-accent/40 text-muted-foreground'
                  }`}
                >
                  <span className="shrink-0 text-muted-foreground">{skill.icon}</span>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-mono font-medium truncate text-foreground/90">{skill.name}</div>
                    <div className="text-[10px] text-muted-foreground/70 flex items-center gap-1.5 mt-0.5">
                      <Star className="w-2.5 h-2.5" />{formatNum(skill.stars)}
                      <Download className="w-2.5 h-2.5 ml-0.5" />{formatNum(skill.downloads)}
                    </div>
                  </div>
                  {installedIds.has(skill.id) && <Check className="w-3 h-3 text-primary shrink-0" />}
                </button>
              ))}
            </div>
          </div>

          {/* Detail */}
          <div className="flex-1 min-w-0 overflow-y-auto agora-scroll p-4">
            {selectedSkill ? (
              <div className="space-y-3">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-muted/40 flex items-center justify-center text-primary shrink-0">
                    {selectedSkill.icon}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-mono font-semibold">{selectedSkill.name}</span>
                      <Badge variant="secondary" className="text-[9px] h-4 px-1.5">{selectedSkill.category}</Badge>
                      {selectedSkill.author === 'agora-core' && (
                        <Badge className="text-[9px] h-4 px-1.5 bg-primary/15 text-primary border-primary/20">Core</Badge>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">{selectedSkill.description}</p>
                    <div className="flex items-center gap-3 mt-1 text-[10px] text-muted-foreground">
                      <span className="flex items-center gap-1"><Star className="w-3 h-3" />{formatNum(selectedSkill.stars)}</span>
                      <span className="flex items-center gap-1"><Download className="w-3 h-3" />{formatNum(selectedSkill.downloads)}</span>
                      <span>by {selectedSkill.author}</span>
                    </div>
                  </div>
                  <div className="shrink-0">
                    {installedIds.has(selectedSkill.id) ? (
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 text-xs rounded-lg gap-1.5 text-muted-foreground"
                        onClick={() => handleUninstall(selectedSkill.id)}
                      >
                        <Check className="w-3 h-3 text-primary" />Installed
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        className="h-7 text-xs rounded-lg gap-1.5 bg-primary hover:bg-primary/90 text-primary-foreground"
                        onClick={() => handleInstall(selectedSkill)}
                        disabled={installing === selectedSkill.id}
                      >
                        {installing === selectedSkill.id ? (
                          <><span className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin" />Installing…</>
                        ) : (
                          <><Download className="w-3 h-3" />Install</>
                        )}
                      </Button>
                    )}
                  </div>
                </div>
                <Separator />
                <div className="rounded-lg border border-border bg-muted/10 p-3">
                  <SimpleMarkdown content={selectedSkill.content} />
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center h-full text-center gap-3 text-muted-foreground py-12">
                <Zap className="w-8 h-8 opacity-20" />
                <div>
                  <p className="text-sm font-medium">Browse the marketplace</p>
                  <p className="text-xs mt-0.5 opacity-60">Select a skill to see details and install</p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <CreateSkillDialog isOpen={showCreateSkill} onClose={() => setShowCreateSkill(false)} onSave={onCreateSkill} />
    </div>
  );
}

// ── Main Settings Overlay ──
export function SettingsOverlay({
  isOpen, onClose, providers, mcpServers, agents, skills, detectedConfigs,
  reviewPolicy = 'manual', onChangeReviewPolicy,
  autoRunEnabled = false, onChangeAutoRunEnabled,
  commandAllowlist = [], onChangeCommandAllowlist,
  indexingStatus, onSyncIndex, onDeleteIndex, onToggleIndexingEnabled, onToggleIndexGitignored,
  initialSection,
}: SettingsOverlayProps) {
  const [showAddCustomProvider, setShowAddCustomProvider] = useState(false);
  const [configureProvider, setConfigureProvider] = useState<SupportedProvider | null>(null);
  const [showCreateSkill, setShowCreateSkill] = useState(false);
  const [providerSearch, setProviderSearch] = useState('');
  const [sectionSearch, setSectionSearch] = useState('');
  const [activeSection, setActiveSection] = useState<SettingsSectionId>(
    (initialSection as SettingsSectionId) || 'general'
  );
  const [newAllowlistEntry, setNewAllowlistEntry] = useState('');

  const { themeId, setTheme } = useTheme();

  React.useEffect(() => {
    if (initialSection) setActiveSection(initialSection as SettingsSectionId);
  }, [initialSection]);

  // Local state for providers and skills so we can add new ones
  const [localProviders, setLocalProviders] = useState<Provider[]>(providers);
  const [localSkills, setLocalSkills] = useState<AgentSkill[]>(skills);

  const filteredSections = useMemo(() => {
    const q = sectionSearch.trim().toLowerCase();
    if (!q) return SETTINGS_SECTIONS;
    return SETTINGS_SECTIONS.filter(
      (s) =>
        s.label.toLowerCase().includes(q) ||
        s.keywords.some((k) => k.includes(q))
    );
  }, [sectionSearch]);

  if (!isOpen) return null;

  const sortedConfigs = [...detectedConfigs].sort((a, b) => a.priority - b.priority);

  const configuredProviderIds = new Set(localProviders.map(p => p.supportedProviderId));
  const filteredSupportedProviders = builtInSupportedProviders.filter(sp =>
    sp.name.toLowerCase().includes(providerSearch.toLowerCase()) ||
    sp.description.toLowerCase().includes(providerSearch.toLowerCase())
  );

  const handleSaveSupportedProvider = (data: Omit<Provider, 'id' | 'isEnabled' | 'isActive'>) => {
    const newProvider: Provider = {
      ...data,
      id: `prov-${Date.now()}`,
      isEnabled: true,
      isActive: true,
    };
    setLocalProviders(prev => [
      ...prev.map(p => ({ ...p, isActive: false })),
      newProvider,
    ]);
    setConfigureProvider(null);
  };

  const handleSaveCustomProvider = (data: Omit<Provider, 'id' | 'isEnabled' | 'isActive'>) => {
    const newProvider: Provider = {
      ...data,
      id: `prov-${Date.now()}`,
      isEnabled: true,
      isActive: true,
    };
    setLocalProviders(prev => [
      ...prev.map(p => ({ ...p, isActive: false })),
      newProvider,
    ]);
    setShowAddCustomProvider(false);
  };

  const handleCreateSkill = (data: Omit<AgentSkill, 'id' | 'isEnabled'>) => {
    const newSkill: AgentSkill = {
      ...data,
      id: `sk-${Date.now()}`,
      isEnabled: true,
    };
    setLocalSkills(prev => [...prev, newSkill]);
    setShowCreateSkill(false);
  };

  const handleAddAllowlist = () => {
    const v = newAllowlistEntry.trim();
    if (!v) return;
    if (commandAllowlist.includes(v)) {
      setNewAllowlistEntry('');
      return;
    }
    onChangeCommandAllowlist?.([...commandAllowlist, v]);
    setNewAllowlistEntry('');
  };

  const handleRemoveAllowlist = (entry: string) => {
    onChangeCommandAllowlist?.(commandAllowlist.filter((e) => e !== entry));
  };

  const currentSectionMeta = SETTINGS_SECTIONS.find((s) => s.id === activeSection);

  return (
    <>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-8">
        <motion.div
          initial={{ opacity: 0, scale: 0.97, y: 8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="w-full max-w-[880px] h-[82vh] bg-card border border-border rounded-2xl overflow-hidden flex flex-col shadow-2xl"
        >
          <div className="px-6 py-4 border-b border-border flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Settings className="w-5 h-5 text-primary" />
              <h2 className="text-lg font-semibold">Settings</h2>
            </div>
            <Button variant="ghost" size="icon" className="w-8 h-8 rounded-lg" onClick={onClose}>
              <X className="w-4 h-4" />
            </Button>
          </div>

          <div className="flex-1 flex min-h-0">
            {/* ── Left nav ── */}
            <div className="w-44 border-r border-border flex flex-col bg-background/40 shrink-0">
              <div className="p-3">
                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                  <Input
                    className="h-8 text-xs bg-background/50 pl-8"
                    placeholder="Search settings..."
                    value={sectionSearch}
                    onChange={(e) => setSectionSearch(e.target.value)}
                  />
                </div>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto px-2 pb-3 space-y-0.5 agora-scroll">
                {filteredSections.map((s) => {
                  const Icon = s.Icon;
                  const active = s.id === activeSection;
                  return (
                    <button
                      key={s.id}
                      onClick={() => setActiveSection(s.id)}
                      className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[12px] transition-colors ${
                        active
                          ? 'bg-primary/10 text-primary border border-primary/15'
                          : 'text-muted-foreground hover:text-foreground hover:bg-accent/40 border border-transparent'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{s.label}</span>
                    </button>
                  );
                })}
                {filteredSections.length === 0 && (
                  <div className="px-3 py-4 text-xs text-muted-foreground">No matching settings.</div>
                )}
              </div>
            </div>

            {/* ── Right content ── */}
            <div className="flex-1 min-w-0 flex flex-col">
              <div className="px-6 py-3 border-b border-border flex items-center gap-2">
                {currentSectionMeta && <currentSectionMeta.Icon className="w-4 h-4 text-muted-foreground" />}
                <h3 className="text-sm font-semibold">{currentSectionMeta?.label || 'Settings'}</h3>
              </div>
              <div className={`flex-1 min-h-0 ${activeSection === 'skills' ? 'flex flex-col overflow-hidden' : 'overflow-y-auto agora-scroll pb-10'}`}>
                {/* ── General ── */}
                {activeSection === 'general' && (
                  <div className="px-6 py-4 space-y-6 pb-8">
                    {/* Theme picker */}
                    <div>
                      <SectionIntro
                        title="Theme"
                        description="Choose the color palette for AgoraAI. Your preference is saved locally."
                      />
                      <div className="grid grid-cols-3 gap-2.5 mt-3">
                        {THEMES.map((theme) => (
                          <button
                            key={theme.id}
                            onClick={() => setTheme(theme.id)}
                            className={`relative flex flex-col items-start gap-2 p-3 rounded-xl border text-left transition-all hover:border-primary/50 ${
                              themeId === theme.id
                                ? 'border-primary bg-primary/8 ring-1 ring-primary/30'
                                : 'border-border bg-muted/20 hover:bg-muted/40'
                            }`}
                          >
                            {/* Swatch row */}
                            <div className="flex gap-1">
                              {theme.swatches.map((color, i) => (
                                <span
                                  key={i}
                                  className="w-5 h-5 rounded-full border border-white/10"
                                  style={{ background: color }}
                                />
                              ))}
                            </div>
                            <span className="text-xs font-medium text-foreground leading-none">
                              {theme.label}
                            </span>
                            {themeId === theme.id && (
                              <span className="absolute top-2 right-2">
                                <Check className="w-3.5 h-3.5 text-primary" />
                              </span>
                            )}
                          </button>
                        ))}
                      </div>
                    </div>

                    <Separator />

                    {/* Density */}
                    <div>
                      <SectionIntro
                        title="Density"
                        description="Controls spacing in chat and sidebars."
                      />
                      <RowToggle
                        label="Compact density"
                        description="Tighter spacing — useful on smaller screens."
                        checked={false}
                        onChange={() => {}}
                      />
                    </div>

                    <Separator />

                    {/* Privacy */}
                    <div>
                      <SectionIntro
                        title="Privacy"
                        description="AgoraAI never sends anything until you configure a provider."
                      />
                      <RowToggle
                        label="Share anonymous usage metrics"
                        description="Help improve the product. Never includes your code."
                        checked={false}
                        onChange={() => {}}
                      />
                    </div>
                  </div>
                )}

                {/* ── Models / Providers ── */}
                {activeSection === 'models' && (
                  <div className="px-6 py-4 pb-8">
                    <SectionIntro
                      title="Active Provider"
                      description="Only one provider is active at a time. All providers use OpenAI-compatible APIs."
                    />
                    {localProviders.length > 0 && (
                      <div className="space-y-2 mb-6">
                        {localProviders.map((p) => (
                          <ProviderCard
                            key={p.id}
                            provider={p}
                            isActive={p.isActive}
                            onSetActive={() => {
                              setLocalProviders(prev => prev.map(pp => ({ ...pp, isActive: pp.id === p.id })));
                            }}
                          />
                        ))}
                      </div>
                    )}
                    <Separator className="my-4" />
                    <SectionIntro
                      title="Supported Providers"
                      description="Click to configure and activate a provider with your API key."
                    />
                    <div className="relative mb-3">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                      <Input
                        className="h-8 text-xs bg-background/50 pl-9"
                        placeholder="Search providers..."
                        value={providerSearch}
                        onChange={(e) => setProviderSearch(e.target.value)}
                      />
                    </div>
                    <div className="grid grid-cols-1 gap-2">
                      {filteredSupportedProviders.map((sp) => (
                        <SupportedProviderCard
                          key={sp.id}
                          provider={sp}
                          isConfigured={configuredProviderIds.has(sp.id)}
                          onConfigure={() => setConfigureProvider(sp)}
                        />
                      ))}
                    </div>
                    <Separator className="my-4" />
                    <div className="flex items-center justify-between mb-3">
                      <div>
                        <h4 className="text-sm font-medium">Custom Provider</h4>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Add any OpenAI-compatible endpoint.
                        </p>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 text-xs rounded-lg gap-1.5"
                        onClick={() => setShowAddCustomProvider(true)}
                      >
                        <Plus className="w-3.5 h-3.5" />Add Custom
                      </Button>
                    </div>
                  </div>
                )}

                {/* ── Indexing & Docs ── */}
                {activeSection === 'indexing' && (
                  <div className="px-6 py-4 space-y-4 pb-8">
                    <SectionIntro
                      title="Codebase Indexing"
                      description="AgoraAI indexes your workspace so the agent can search and reference code without sending entire files."
                    />

                    {indexingStatus && (
                      <Card className="border-border bg-card">
                        <CardContent className="p-4">
                          <div className="flex items-center gap-3">
                            <div
                              className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                                indexingStatus.state === 'ready'
                                  ? 'bg-primary/15 text-primary'
                                  : indexingStatus.state === 'indexing'
                                  ? 'bg-amber-500/15 text-amber-400'
                                  : 'bg-muted/50 text-muted-foreground'
                              }`}
                            >
                              <Database className="w-4 h-4" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="text-sm font-medium">
                                {indexingStatus.state === 'ready'
                                  ? 'Index is ready'
                                  : indexingStatus.state === 'indexing'
                                  ? 'Indexing codebase…'
                                  : indexingStatus.state === 'stale'
                                  ? 'Index out of date'
                                  : indexingStatus.state === 'error'
                                  ? 'Index failed'
                                  : 'Indexing disabled'}
                              </div>
                              <div className="text-xs text-muted-foreground mt-0.5">
                                {indexingStatus.indexedFiles} / {indexingStatus.totalFiles} files
                                {indexingStatus.sizeMb != null && ` · ${indexingStatus.sizeMb.toFixed(1)} MB`}
                                {indexingStatus.lastSync && ` · last sync ${indexingStatus.lastSync}`}
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <Button
                                variant="outline"
                                size="sm"
                                className="h-7 text-xs rounded-lg gap-1.5"
                                onClick={onSyncIndex}
                                disabled={indexingStatus.state === 'indexing'}
                              >
                                <RotateCw className="w-3.5 h-3.5" />
                                {indexingStatus.state === 'indexing' ? 'Syncing…' : 'Sync now'}
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-7 text-xs rounded-lg gap-1.5 text-muted-foreground hover:text-rose-400"
                                onClick={onDeleteIndex}
                                disabled={indexingStatus.state === 'indexing'}
                              >
                                <Trash2 className="w-3.5 h-3.5" />Delete
                              </Button>
                            </div>
                          </div>
                          {indexingStatus.state === 'indexing' && (
                            <div className="mt-3 h-1.5 bg-muted/40 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-amber-400 transition-all duration-500"
                                style={{
                                  width: `${Math.min(
                                    100,
                                    Math.round(
                                      (indexingStatus.indexedFiles / Math.max(1, indexingStatus.totalFiles)) * 100
                                    )
                                  )}%`,
                                }}
                              />
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    )}

                    <div className="space-y-2">
                      <RowToggle
                        label="Enable codebase indexing"
                        description="Turn off to disable all workspace search."
                        checked={indexingStatus?.enabled ?? true}
                        onChange={(v) => onToggleIndexingEnabled?.(v)}
                      />
                      <RowToggle
                        label="Index .gitignored files"
                        description="Include files normally ignored by git. May include secrets — off by default."
                        checked={indexingStatus?.indexGitignored ?? false}
                        onChange={(v) => onToggleIndexGitignored?.(v)}
                      />
                    </div>

                    <Separator />
                    <SectionIntro
                      title="Docs"
                      description="Documentation sources the AI can reference when answering. (Preview — configuration coming soon.)"
                    />
                    <div className="rounded-lg border border-dashed border-border p-4 text-[12px] text-muted-foreground">
                      No docs configured. You will be able to add GitHub repos, URLs, and local folders here.
                    </div>
                  </div>
                )}

                {/* ── Agents (Auto-Run + Allowlist) ── */}
                {activeSection === 'agents' && (
                  <div className="px-6 py-4 space-y-4 pb-8">
                    <SectionIntro
                      title="Auto-Run Mode"
                      description="Let the agent run commands from the workspace allowlist without asking. Commands not on the list will still prompt for approval."
                    />
                    <RowToggle
                      label="Enable Auto-Run"
                      description="Allowlisted commands run automatically. Others require your approval."
                      checked={autoRunEnabled}
                      onChange={(v) => onChangeAutoRunEnabled?.(v)}
                    />

                    <Separator />
                    <SectionIntro
                      title="Command Allowlist"
                      description="Commands that are always allowed to run in this workspace. Supports prefix matches (e.g. npm)."
                    />
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <Terminal className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                        <Input
                          className="h-8 text-xs bg-background/50 pl-8 font-mono"
                          placeholder="e.g. npm test"
                          value={newAllowlistEntry}
                          onChange={(e) => setNewAllowlistEntry(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddAllowlist();
                            }
                          }}
                        />
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-8 text-xs rounded-lg gap-1.5"
                        onClick={handleAddAllowlist}
                        disabled={!newAllowlistEntry.trim()}
                      >
                        <Plus className="w-3.5 h-3.5" />Add
                      </Button>
                    </div>

                    <div className="rounded-lg border border-border bg-background/40 divide-y divide-border">
                      {commandAllowlist.length === 0 && (
                        <div className="px-3 py-3 text-xs text-muted-foreground">
                          No commands allowlisted yet. Approve commands with "Always Allow" to add them here.
                        </div>
                      )}
                      {commandAllowlist.map((entry) => (
                        <div
                          key={entry}
                          className="flex items-center gap-2 px-3 py-1.5"
                        >
                          <Terminal className="w-3 h-3 text-muted-foreground" />
                          <code className="text-xs font-mono flex-1 truncate">{entry}</code>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="w-6 h-6 rounded-md text-muted-foreground hover:text-rose-400"
                            onClick={() => handleRemoveAllowlist(entry)}
                          >
                            <X className="w-3 h-3" />
                          </Button>
                        </div>
                      ))}
                    </div>

                    <Separator />
                    <SectionIntro
                      title="Installed Agents"
                      description="Auto-detected agents. Priority: .agora/ directory first, then fallback sources."
                    />
                    <div className="grid grid-cols-2 gap-1.5">
                      {sortedConfigs.filter(c => c.type === 'agents').map((config) => (
                        <div key={config.path} className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-muted/30 text-xs">
                          <div className={`w-1.5 h-1.5 rounded-full ${config.exists ? 'bg-primary' : 'bg-muted-foreground/30'}`} />
                          <span className="font-mono text-muted-foreground">{config.path}</span>
                          {config.priority === 1 && <Badge className="text-[8px] h-3 px-1 bg-primary/15 text-primary border-0">Primary</Badge>}
                        </div>
                      ))}
                    </div>
                    <div className="space-y-2 mt-2">{agents.map((a) => <AgentSkillCard key={a.id} item={a} type="agent" />)}</div>
                  </div>
                )}

                {/* ── Skills ── */}
                {activeSection === 'skills' && (
                  <SkillsSection
                    localSkills={localSkills}
                    sortedConfigs={sortedConfigs}
                    showCreateSkill={showCreateSkill}
                    setShowCreateSkill={setShowCreateSkill}
                    onCreateSkill={handleCreateSkill}
                  />
                )}

                {/* ── MCP ── */}
                {activeSection === 'mcp' && (
                  <div className="px-6 py-4 pb-8">
                    <SectionIntro
                      title="MCP Configuration"
                      description="Model Context Protocol servers and tool permissions. Filesystem tools are built-in and always available."
                    />
                    <div className="mb-4 flex items-center gap-2 px-3 py-2 rounded-lg bg-muted/30 border border-border/50">
                      <FileCode className="w-4 h-4 text-primary" />
                      <span className="text-xs font-medium">Filesystem Tools</span>
                      <span className="text-xs text-muted-foreground ml-1">— Built-in, always enabled</span>
                      <Badge className="text-[8px] h-3 px-1 ml-auto bg-primary/15 text-primary border-0">Default</Badge>
                    </div>
                    <div className="space-y-2">{mcpServers.map((s) => <MCPServerCard key={s.id} server={s} />)}</div>
                  </div>
                )}

                {/* ── Review Policy ── */}
                {activeSection === 'review' && (
                  <div className="px-6 py-4 pb-8">
                    <SectionIntro
                      title="Review Policy"
                      description="Control how file changes are applied after the agent writes them."
                    />
                    <div className="space-y-2">
                      {([
                        {
                          id: 'manual' as ReviewPolicy,
                          title: 'Manual review',
                          desc: 'Every change lands in the changelog for your approval. Accept or Reject each file explicitly before it is applied to disk.',
                          recommended: true,
                        },
                        {
                          id: 'auto' as ReviewPolicy,
                          title: 'Auto-accept',
                          desc: 'Changes are applied automatically. A 10-second undo toast lets you Reject before the change is committed.',
                          recommended: false,
                        },
                      ]).map((opt) => {
                        const selected = reviewPolicy === opt.id;
                        return (
                          <button
                            key={opt.id}
                            className={`w-full text-left rounded-xl border p-3.5 transition-colors ${
                              selected
                                ? 'bg-primary/5 border-primary/30'
                                : 'bg-card border-border hover:border-primary/20'
                            }`}
                            onClick={() => onChangeReviewPolicy?.(opt.id)}
                          >
                            <div className="flex items-start gap-3">
                              <div
                                className={`w-4 h-4 rounded-full border-2 shrink-0 mt-0.5 flex items-center justify-center ${
                                  selected ? 'border-primary' : 'border-muted-foreground/40'
                                }`}
                              >
                                {selected && <div className="w-2 h-2 rounded-full bg-primary" />}
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="text-sm font-medium">{opt.title}</span>
                                  {opt.recommended && (
                                    <Badge className="text-[9px] h-4 px-1.5 bg-primary/15 text-primary border-primary/20">
                                      Recommended
                                    </Badge>
                                  )}
                                </div>
                                <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{opt.desc}</p>
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* ── Keyboard shortcuts ── */}
                {activeSection === 'keyboard' && (
                  <div className="px-6 py-4 space-y-6 pb-8">
                    <SectionIntro
                      title="Keyboard Shortcuts"
                      description="Every shortcut in AgoraAI. Press Ctrl+/ anywhere to show this list in a floating overlay."
                    />
                    {SHORTCUT_GROUPS.map((group) => (
                      <div key={group.id}>
                        <div className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">
                          {group.label}
                        </div>
                        <div className="rounded-lg border border-border bg-background/40 divide-y divide-border">
                          {group.shortcuts.map((sc) => (
                            <div key={sc.id} className="flex items-center gap-3 px-3 py-2">
                              <div className="flex-1 min-w-0 text-[12px]">{sc.label}</div>
                              <div className="flex items-center gap-1">
                                {sc.keys.map((k, i) => (
                                  <React.Fragment key={`${sc.id}-${i}`}>
                                    <kbd className="px-1.5 py-0.5 rounded-md border border-border bg-muted/60 text-xs font-mono min-w-[1.5rem] text-center">
                                      {keyLabel(k)}
                                    </kbd>
                                    {i < sc.keys.length - 1 && (
                                      <span className="text-xs text-muted-foreground">+</span>
                                    )}
                                  </React.Fragment>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </motion.div>
      </motion.div>

      {/* Dialogs */}
      {configureProvider && (
        <ConfigureProviderDialog
          provider={configureProvider}
          isOpen={!!configureProvider}
          onClose={() => setConfigureProvider(null)}
          onSave={handleSaveSupportedProvider}
        />
      )}
      <AddCustomProviderDialog isOpen={showAddCustomProvider} onClose={() => setShowAddCustomProvider(false)} onSave={handleSaveCustomProvider} />
    </>
  );
}

// ── Small helper components ──

function SectionIntro({ title, description }: { title: string; description: string }) {
  return (
    <div>
      <h4 className="text-sm font-medium">{title}</h4>
      <p className="text-xs text-muted-foreground mt-0.5">{description}</p>
    </div>
  );
}

function RowToggle({
  label, description, checked, onChange,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-start gap-3 rounded-lg border border-border/60 bg-background/40 px-3 py-2.5">
      <div className="flex-1 min-w-0">
        <div className="text-[12px] font-medium text-foreground leading-tight">{label}</div>
        {description && (
          <div className="text-xs text-muted-foreground leading-snug mt-0.5">{description}</div>
        )}
      </div>
      <Switch checked={checked} onCheckedChange={onChange} />
    </div>
  );
}
