'use client';

import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X, Search, Zap, Download, Check, Star, Package,
  Code2, Globe, Database, Terminal, GitBranch, Eye,
  Sparkles, Shield, BarChart2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { AgentSkill } from '@/lib/types';

// ── Extended marketplace skill definition ──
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
}

const CATEGORIES = ['All', 'Dev Tools', 'Cloud & Deploy', 'Security', 'Analytics', 'AI', 'Git'];

const MARKETPLACE_SKILLS: MarketplaceSkill[] = [
  {
    id: 'ms-1', name: 'refactor', description: 'Refactors code for better maintainability, readability, and performance',
    author: 'agora-core', stars: 842, downloads: 14_200, category: 'Dev Tools',
    tags: ['refactor', 'clean code', 'maintainability'], icon: <Code2 className="w-5 h-5" />,
    installed: true, featured: true,
  },
  {
    id: 'ms-2', name: 'deploy', description: 'Deploys to Vercel, Railway, AWS, GCP with zero-config detection',
    author: 'agora-core', stars: 1_203, downloads: 22_400, category: 'Cloud & Deploy',
    tags: ['deploy', 'vercel', 'aws', 'shipping'], icon: <Globe className="w-5 h-5" />,
    installed: true, featured: true,
  },
  {
    id: 'ms-3', name: 'git-workflow', description: 'Manages branches, commits with conventional messages, and PR descriptions',
    author: 'agora-core', stars: 734, downloads: 18_900, category: 'Git',
    tags: ['git', 'pr', 'commit', 'branch'], icon: <GitBranch className="w-5 h-5" />,
    installed: true,
  },
  {
    id: 'ms-4', name: 'test-writer', description: 'Automatically generates unit and integration tests with high coverage',
    author: 'community', stars: 591, downloads: 9_800, category: 'Dev Tools',
    tags: ['tests', 'jest', 'vitest', 'coverage'], icon: <Check className="w-5 h-5" />,
    installed: false, featured: true,
  },
  {
    id: 'ms-5', name: 'security-audit', description: 'Scans for OWASP Top-10 vulnerabilities and dependency risks',
    author: 'community', stars: 412, downloads: 7_100, category: 'Security',
    tags: ['security', 'owasp', 'audit', 'vulnerabilities'], icon: <Shield className="w-5 h-5" />,
    installed: false,
  },
  {
    id: 'ms-6', name: 'db-migrate', description: 'Generates and applies database migrations for Prisma, Drizzle, or raw SQL',
    author: 'community', stars: 328, downloads: 5_300, category: 'Analytics',
    tags: ['database', 'prisma', 'drizzle', 'migrations'], icon: <Database className="w-5 h-5" />,
    installed: false,
  },
  {
    id: 'ms-7', name: 'docker-compose', description: 'Creates optimized Dockerfiles and docker-compose setups for any stack',
    author: 'community', stars: 267, downloads: 4_800, category: 'Cloud & Deploy',
    tags: ['docker', 'containerize', 'devops'], icon: <Package className="w-5 h-5" />,
    installed: false,
  },
  {
    id: 'ms-8', name: 'perf-profiler', description: 'Identifies performance bottlenecks and generates optimized rewrites',
    author: 'community', stars: 198, downloads: 3_200, category: 'Analytics',
    tags: ['performance', 'optimization', 'profiling'], icon: <BarChart2 className="w-5 h-5" />,
    installed: false,
  },
  {
    id: 'ms-9', name: 'prompt-engineer', description: 'Refines LLM prompts for accuracy, conciseness, and output consistency',
    author: 'agora-core', stars: 445, downloads: 8_700, category: 'AI',
    tags: ['ai', 'prompts', 'llm', 'optimization'], icon: <Sparkles className="w-5 h-5" />,
    installed: false,
  },
  {
    id: 'ms-10', name: 'cli-builder', description: 'Scaffolds fully-typed CLIs with argument parsing, help text, and tests',
    author: 'community', stars: 154, downloads: 2_900, category: 'Dev Tools',
    tags: ['cli', 'tooling', 'commander', 'yargs'], icon: <Terminal className="w-5 h-5" />,
    installed: false,
  },
  {
    id: 'ms-11', name: 'code-review', description: 'Reviews PRs for correctness, style, and architecture — adds inline comments',
    author: 'agora-core', stars: 621, downloads: 11_400, category: 'Dev Tools',
    tags: ['review', 'pr', 'quality'], icon: <Eye className="w-5 h-5" />,
    installed: false, featured: true,
  },
];

interface SkillMarketplaceProps {
  isOpen: boolean;
  onClose: () => void;
  installedSkills: AgentSkill[];
}

function formatNumber(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
}

export function SkillMarketplace({ isOpen, onClose, installedSkills }: SkillMarketplaceProps) {
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState('All');
  const [installedIds, setInstalledIds] = useState<Set<string>>(
    () => new Set(MARKETPLACE_SKILLS.filter((s) => s.installed).map((s) => s.id))
  );
  const [installing, setInstalling] = useState<string | null>(null);
  const [selectedSkill, setSelectedSkill] = useState<MarketplaceSkill | null>(null);

  const filtered = useMemo(() => {
    return MARKETPLACE_SKILLS.filter((s) => {
      const matchesCategory = activeCategory === 'All' || s.category === activeCategory;
      const matchesQuery =
        !query.trim() ||
        s.name.toLowerCase().includes(query.toLowerCase()) ||
        s.description.toLowerCase().includes(query.toLowerCase()) ||
        s.tags.some((t) => t.toLowerCase().includes(query.toLowerCase()));
      return matchesCategory && matchesQuery;
    });
  }, [query, activeCategory]);

  const featured = useMemo(() => MARKETPLACE_SKILLS.filter((s) => s.featured && !installedIds.has(s.id)), [installedIds]);

  const handleInstall = (skill: MarketplaceSkill) => {
    setInstalling(skill.id);
    setTimeout(() => {
      setInstalledIds((prev) => new Set([...prev, skill.id]));
      setInstalling(null);
    }, 1200);
  };

  const handleUninstall = (skillId: string) => {
    setInstalledIds((prev) => {
      const next = new Set(prev);
      next.delete(skillId);
      return next;
    });
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[80]"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 12 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="fixed inset-4 md:inset-8 z-[81] flex flex-col bg-background border border-border rounded-2xl shadow-2xl overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center gap-3 px-6 py-4 border-b border-border bg-card/50">
              <Zap className="w-5 h-5 text-primary" />
              <div>
                <h2 className="text-sm font-semibold text-foreground">Skill Marketplace</h2>
                <p className="text-xs text-muted-foreground">Browse and install community skills for AgoraAI</p>
              </div>
              <div className="flex-1" />
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search skills…"
                  className="h-8 pl-8 pr-3 text-xs bg-muted/40 border border-border rounded-lg focus:outline-none focus:ring-1 focus:ring-primary/30 w-52"
                />
              </div>
              <button
                onClick={onClose}
                className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-accent text-muted-foreground hover:text-foreground transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-1 min-h-0">
              {/* Left: list */}
              <div className="flex flex-col w-[340px] border-r border-border shrink-0 min-h-0">
                {/* Category tabs */}
                <div className="flex gap-1 px-3 py-2.5 border-b border-border overflow-x-auto">
                  {CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      onClick={() => setActiveCategory(cat)}
                      className={`shrink-0 text-xs px-2.5 py-1 rounded-full transition-colors ${
                        cat === activeCategory
                          ? 'bg-primary text-primary-foreground font-medium'
                          : 'text-muted-foreground hover:bg-accent/40 hover:text-foreground'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                {/* Skill list */}
                <div className="flex-1 overflow-y-auto agora-scroll py-1">
                  {filtered.length === 0 ? (
                    <div className="px-4 py-8 text-center text-sm text-muted-foreground">No skills match</div>
                  ) : (
                    filtered.map((skill) => {
                      const isInstalled = installedIds.has(skill.id);
                      const isInstalling = installing === skill.id;
                      const isSelected = selectedSkill?.id === skill.id;
                      return (
                        <button
                          key={skill.id}
                          onClick={() => setSelectedSkill(skill)}
                          className={`w-full flex items-start gap-3 px-4 py-3 text-left transition-colors border-b border-border/40 ${
                            isSelected ? 'bg-accent' : 'hover:bg-accent/40'
                          }`}
                        >
                          <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                            isInstalled ? 'bg-primary/15 text-primary' : 'bg-muted/40 text-muted-foreground'
                          }`}>
                            {skill.icon}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-sm font-medium text-foreground font-mono">{skill.name}</span>
                              {isInstalled && (
                                <Badge variant="outline" className="text-[9px] h-3.5 px-1 text-primary border-primary/30">
                                  installed
                                </Badge>
                              )}
                              {skill.featured && !isInstalled && (
                                <Star className="w-2.5 h-2.5 text-amber-400 fill-amber-400" />
                              )}
                            </div>
                            <p className="text-xs text-muted-foreground truncate mt-0.5">{skill.description}</p>
                            <div className="flex items-center gap-2 mt-1 text-[10px] text-muted-foreground/60">
                              <span className="flex items-center gap-0.5">
                                <Star className="w-2.5 h-2.5" /> {formatNumber(skill.stars)}
                              </span>
                              <span className="flex items-center gap-0.5">
                                <Download className="w-2.5 h-2.5" /> {formatNumber(skill.downloads)}
                              </span>
                            </div>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Right: detail / featured */}
              <div className="flex-1 overflow-y-auto agora-scroll">
                {selectedSkill ? (
                  <div className="p-6">
                    {/* Skill detail header */}
                    <div className="flex items-start gap-4 mb-6">
                      <div className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 ${
                        installedIds.has(selectedSkill.id) ? 'bg-primary/15 text-primary' : 'bg-muted/40 text-muted-foreground'
                      }`}>
                        <span className="scale-125">{selectedSkill.icon}</span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <h3 className="text-base font-semibold font-mono text-foreground">{selectedSkill.name}</h3>
                          {selectedSkill.featured && <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />}
                        </div>
                        <p className="text-sm text-muted-foreground mb-2">{selectedSkill.description}</p>
                        <div className="flex items-center gap-3 text-xs text-muted-foreground/70">
                          <span>by <span className="text-foreground/80 font-medium">{selectedSkill.author}</span></span>
                          <span>·</span>
                          <span className="flex items-center gap-0.5"><Star className="w-3 h-3" /> {formatNumber(selectedSkill.stars)}</span>
                          <span className="flex items-center gap-0.5"><Download className="w-3 h-3" /> {formatNumber(selectedSkill.downloads)}</span>
                        </div>
                      </div>
                      <div>
                        {installedIds.has(selectedSkill.id) ? (
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-xs gap-1.5 text-destructive border-destructive/30 hover:bg-destructive/10"
                            onClick={() => handleUninstall(selectedSkill.id)}
                          >
                            <X className="w-3 h-3" /> Uninstall
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            className="text-xs gap-1.5 bg-primary hover:bg-primary/90 text-primary-foreground"
                            onClick={() => handleInstall(selectedSkill)}
                            disabled={installing === selectedSkill.id}
                          >
                            {installing === selectedSkill.id ? (
                              <>Installing…</>
                            ) : (
                              <><Download className="w-3 h-3" /> Install</>
                            )}
                          </Button>
                        )}
                      </div>
                    </div>

                    {/* Tags */}
                    <div className="flex flex-wrap gap-1.5 mb-6">
                      {selectedSkill.tags.map((tag) => (
                        <Badge key={tag} variant="secondary" className="text-xs font-mono">
                          {tag}
                        </Badge>
                      ))}
                      <Badge variant="outline" className="text-xs">{selectedSkill.category}</Badge>
                    </div>

                    {/* Usage example */}
                    <div className="mb-4">
                      <h4 className="text-xs font-semibold text-foreground uppercase tracking-wider mb-2">How to use</h4>
                      <div className="bg-muted/40 rounded-xl p-4 text-sm text-muted-foreground space-y-1.5">
                        <p>Once installed, trigger this skill in chat by:</p>
                        <ul className="list-disc list-inside space-y-1 text-xs mt-2">
                          {selectedSkill.tags.slice(0, 3).map((tag) => (
                            <li key={tag}>Mentioning <code className="bg-background/80 px-1 rounded font-mono">{tag}</code> in your prompt</li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    {/* Stats */}
                    <div className="grid grid-cols-3 gap-3">
                      {[
                        { label: 'Stars', value: formatNumber(selectedSkill.stars), icon: <Star className="w-3.5 h-3.5 text-amber-400" /> },
                        { label: 'Downloads', value: formatNumber(selectedSkill.downloads), icon: <Download className="w-3.5 h-3.5 text-blue-400" /> },
                        { label: 'Category', value: selectedSkill.category, icon: <Package className="w-3.5 h-3.5 text-purple-400" /> },
                      ].map((stat) => (
                        <div key={stat.label} className="bg-muted/30 rounded-xl p-3 text-center">
                          <div className="flex items-center justify-center gap-1 mb-1">{stat.icon}</div>
                          <div className="text-sm font-semibold text-foreground">{stat.value}</div>
                          <div className="text-[10px] text-muted-foreground">{stat.label}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="p-6">
                    {/* Featured section */}
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground/70 mb-3">
                      Featured Skills
                    </h3>
                    <div className="space-y-3">
                      {featured.slice(0, 4).map((skill) => (
                        <button
                          key={skill.id}
                          onClick={() => setSelectedSkill(skill)}
                          className="w-full flex items-center gap-3 p-3 rounded-xl border border-border hover:border-primary/30 hover:bg-primary/5 transition-all text-left group"
                        >
                          <div className="w-10 h-10 rounded-xl bg-muted/40 text-muted-foreground flex items-center justify-center shrink-0 group-hover:bg-primary/10 group-hover:text-primary transition-colors">
                            {skill.icon}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-sm font-medium font-mono text-foreground">{skill.name}</span>
                              <Star className="w-2.5 h-2.5 text-amber-400 fill-amber-400" />
                            </div>
                            <p className="text-xs text-muted-foreground truncate">{skill.description}</p>
                          </div>
                          <Button
                            size="sm"
                            className="shrink-0 h-6 text-xs gap-1 bg-primary hover:bg-primary/90 text-primary-foreground"
                            onClick={(e) => { e.stopPropagation(); handleInstall(skill); }}
                            disabled={installing === skill.id}
                          >
                            {installing === skill.id ? '…' : <><Download className="w-3 h-3" /> Install</>}
                          </Button>
                        </button>
                      ))}
                    </div>

                    <div className="mt-6 p-4 rounded-xl bg-primary/5 border border-primary/20 text-center">
                      <Sparkles className="w-6 h-6 text-primary mx-auto mb-2" />
                      <p className="text-sm font-medium text-foreground">Build your own skill</p>
                      <p className="text-xs text-muted-foreground mt-1">
                        Create a <code className="font-mono bg-background/60 px-1 rounded">.agora/skills/</code> folder and add a markdown file
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Status bar */}
            <div className="px-6 py-2 border-t border-border bg-card/30 flex items-center gap-2 text-xs text-muted-foreground">
              <div className="w-1.5 h-1.5 rounded-full bg-primary" />
              <span>{installedIds.size} skill{installedIds.size !== 1 ? 's' : ''} installed</span>
              <span className="mx-1">·</span>
              <span>{MARKETPLACE_SKILLS.length} available in marketplace</span>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
