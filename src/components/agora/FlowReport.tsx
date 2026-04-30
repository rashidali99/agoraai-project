'use client';

import React from 'react';
import { motion } from 'framer-motion';
import { Clock, FileCode, Wrench, TrendingUp, TrendingDown, GitCommitHorizontal, CheckCircle2, ArrowRight, ListChecks } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { FlowReport as FlowReportType } from '@/lib/types';

interface FlowReportProps {
  report: FlowReportType;
  onClose?: () => void;
}

const stepTypeIcons: Record<string, React.ReactNode> = {
  tool: <Wrench className="w-3.5 h-3.5" />,
  file: <FileCode className="w-3.5 h-3.5" />,
  command: <GitCommitHorizontal className="w-3.5 h-3.5" />,
  info: <Clock className="w-3.5 h-3.5" />,
};
const stepTypeColors: Record<string, string> = {
  tool: 'text-blue-400 bg-blue-500/15',
  file: 'text-primary bg-primary/15',
  command: 'text-amber-400 bg-amber-500/15',
  info: 'text-purple-400 bg-purple-500/15',
};

export function FlowReportComponent({ report }: FlowReportProps) {

  return (
    <div className="flex flex-col h-full min-h-0 bg-background">
      {/* Header */}
      <div className="border-b border-border bg-card/50 backdrop-blur-sm shrink-0">
        <div className="max-w-3xl mx-auto px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-primary" />
            <span className="text-sm font-semibold">Build Summary</span>
            <Badge variant="secondary" className="text-xs h-4 px-1.5">{report.summary.duration}</Badge>
          </div>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto agora-scroll">
        <div className="px-6 py-6 max-w-3xl mx-auto space-y-6">

          {/* ── Project Status (like Google Antigrativity sidebar) ── */}
          <div className="bg-card border border-border rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-border flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-primary" />
              <span className="text-sm font-semibold">Build Complete</span>
            </div>
            <div className="p-4 space-y-4">
              {/* Stats Grid */}
              <div className="grid grid-cols-5 gap-3">
                {[
                  { icon: <Clock className="w-4 h-4 text-amber-400 mx-auto mb-1" />, val: report.summary.duration, label: 'Duration' },
                  { icon: <FileCode className="w-4 h-4 text-primary mx-auto mb-1" />, val: report.summary.filesModified, label: 'Files' },
                  { icon: <Wrench className="w-4 h-4 text-blue-400 mx-auto mb-1" />, val: report.summary.toolsUsed, label: 'Tools' },
                  { icon: <TrendingUp className="w-4 h-4 text-primary mx-auto mb-1" />, val: `+${report.summary.linesAdded}`, label: 'Added', valColor: 'text-primary' },
                  { icon: <TrendingDown className="w-4 h-4 text-red-400 mx-auto mb-1" />, val: `-${report.summary.linesRemoved}`, label: 'Removed', valColor: 'text-red-400' },
                ].map((card, i) => (
                  <Card key={i} className="border-border bg-muted/30"><CardContent className="p-3 text-center">
                    {card.icon}
                    <div className={`text-lg font-bold ${card.valColor || 'text-foreground'}`}>{card.val}</div>
                    <div className="text-xs text-muted-foreground">{card.label}</div>
                  </CardContent></Card>
                ))}
              </div>

              {/* Step Completion Checklist (like Antigrativity) */}
              <div className="space-y-1">
                <div className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2 flex items-center gap-1.5">
                  <ListChecks className="w-3 h-3" /> Execution Steps
                </div>
                {report.steps.map((step, i) => (
                  <div key={step.id} className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-background/50 text-xs">
                    <CheckCircle2 className="w-3.5 h-3.5 text-primary shrink-0" />
                    <span className="flex-1 truncate">{step.title}</span>
                    <span className="text-xs text-muted-foreground font-mono shrink-0">{step.timestamp}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* ── What Was Done (walkthrough) ── */}
          <div className="bg-card border border-border rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-border flex items-center gap-2">
              <ArrowRight className="w-4 h-4 text-blue-400" />
              <span className="text-sm font-semibold">Walkthrough</span>
            </div>
            <div className="p-4">
              <div className="relative">
                <div className="absolute left-4 top-0 bottom-0 w-px bg-border" />
                <div className="space-y-3">
                  {report.steps.map((step, i) => (
                    <motion.div key={step.id} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.05 }} className="flex gap-3 relative">
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 z-10 ${stepTypeColors[step.type]}`}>{stepTypeIcons[step.type]}</div>
                      <div className="flex-1 bg-background/50 border border-border rounded-lg p-3">
                        <div className="flex items-center gap-2 mb-0.5">
                          <span className="text-xs font-medium">{step.title}</span>
                          <span className="text-xs text-muted-foreground font-mono ml-auto">{step.timestamp}</span>
                        </div>
                        <p className="text-xs text-muted-foreground">{step.description}</p>
                      </div>
                    </motion.div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* ── Files Changed ── */}
          <div className="bg-card border border-border rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-border flex items-center gap-2">
              <FileCode className="w-4 h-4 text-primary" />
              <span className="text-sm font-semibold">Files Changed</span>
              <Badge variant="secondary" className="text-xs h-4 px-1.5">{report.filesChanged.length}</Badge>
            </div>
            <div className="p-4 space-y-1.5">
              {report.filesChanged.map((fc) => (
                <div key={fc.path} className="flex items-center gap-2 px-3 py-2 rounded-lg bg-background/50 border border-border text-xs">
                  <FileCode className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                  <span className="font-mono flex-1 truncate">{fc.path}</span>
                  {fc.status === 'added' && <Badge className="text-[8px] h-3 px-1 bg-primary/15 text-primary border-0 shrink-0">New</Badge>}
                  {fc.status === 'modified' && <Badge className="text-[8px] h-3 px-1 bg-amber-500/15 text-amber-400 border-0 shrink-0">Edit</Badge>}
                  {fc.status === 'deleted' && <Badge className="text-[8px] h-3 px-1 bg-red-500/15 text-red-400 border-0 shrink-0">Del</Badge>}
                  <span className="text-primary font-mono shrink-0">+{fc.added}</span>
                  <span className="text-red-400 font-mono shrink-0">-{fc.removed}</span>
                </div>
              ))}
            </div>
          </div>

          {/* ── Next Steps (like Google Antigrativity) ── */}
          <div className="bg-card border border-border rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-border flex items-center gap-2">
              <ArrowRight className="w-4 h-4 text-amber-400" />
              <span className="text-sm font-semibold">What Comes Next</span>
            </div>
            <div className="p-4 space-y-1.5">
              {[
                'Add refresh token rotation logic',
                'Implement password reset flow',
                'Write integration tests for auth endpoints',
                'Set up rate limiting on login endpoint',
              ].map((step, i) => (
                <div key={i} className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs text-muted-foreground">
                  <span className="w-5 h-5 rounded-full bg-muted flex items-center justify-center text-xs font-bold shrink-0">{i + 1}</span>
                  <span>{step}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
