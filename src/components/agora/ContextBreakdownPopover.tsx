'use client';

import React from 'react';
import { motion } from 'framer-motion';
import { Minimize2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ContextBreakdown } from '@/lib/types';

interface ContextBreakdownPopoverProps {
  breakdown: ContextBreakdown;
  model: string;
  onCompact: () => void;
  children: React.ReactNode;
}

function formatTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
  return String(n);
}

function Row({
  label,
  tokens,
  limit,
  swatch,
}: {
  label: string;
  tokens: number;
  limit: number;
  swatch: string;
}) {
  const pct = Math.round((tokens / limit) * 100);
  return (
    <div className="flex items-center justify-between py-1 text-xs">
      <div className="flex items-center gap-2 min-w-0">
        <span className={`w-1.5 h-1.5 rounded-full ${swatch} shrink-0`} />
        <span className="text-foreground/90 truncate">{label}</span>
      </div>
      <span className="text-muted-foreground tabular-nums shrink-0 ml-3">
        {pct}% <span className="text-muted-foreground/60">({formatTokens(tokens)})</span>
      </span>
    </div>
  );
}

export function ContextBreakdownPopover({
  breakdown, model, onCompact, children,
}: ContextBreakdownPopoverProps) {
  const { used, limit, reservedForResponse, systemInstructions, toolDefinitions, messages, files, toolResults } = breakdown;
  const usedPct = Math.min(100, (used / limit) * 100);
  const reservedPct = Math.min(100 - usedPct, (reservedForResponse / limit) * 100);

  // Proportional segments within the "used" portion.
  const parts = [
    { pct: (systemInstructions / limit) * 100, color: 'bg-sky-400/70' },
    { pct: (toolDefinitions / limit) * 100, color: 'bg-indigo-400/70' },
    { pct: (messages / limit) * 100, color: 'bg-primary/70' },
    { pct: (files / limit) * 100, color: 'bg-amber-400/70' },
    { pct: (toolResults / limit) * 100, color: 'bg-fuchsia-400/70' },
  ];

  return (
    <Popover>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent
        side="top"
        align="end"
        sideOffset={8}
        className="w-[280px] p-0 rounded-2xl border-border bg-popover/95 backdrop-blur-md shadow-2xl"
      >
        <motion.div
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.14 }}
          className="p-3.5"
        >
          <div className="flex items-baseline justify-between mb-2">
            <span className="text-xs font-semibold text-foreground">Context Window</span>
            <span className="text-xs font-mono text-muted-foreground">{model}</span>
          </div>

          <div className="text-xs text-muted-foreground mb-2 tabular-nums">
            <span className="text-foreground font-medium">{formatTokens(used)}</span>
            <span className="text-muted-foreground/60"> / {formatTokens(limit)} tokens</span>
            <span className="ml-2 text-foreground/80 font-medium">{Math.round(usedPct)}%</span>
          </div>

          {/* Segmented bar */}
          <div className="relative w-full h-2.5 rounded-full bg-muted/40 overflow-hidden flex">
            {parts.map((p, i) => (
              <div key={i} className={`${p.color} transition-all duration-300`} style={{ width: `${p.pct}%` }} />
            ))}
            {/* Reserved stripe */}
            <div
              className="h-full bg-[repeating-linear-gradient(45deg,rgba(255,255,255,0.14)_0,rgba(255,255,255,0.14)_3px,transparent_3px,transparent_6px)] border-l border-border/60"
              style={{ width: `${reservedPct}%` }}
              title="Reserved for response"
            />
          </div>
          <div className="text-xs text-muted-foreground/70 mt-1 mb-3">
            Reserved for response: <span className="text-foreground/80 tabular-nums">{formatTokens(reservedForResponse)}</span>
          </div>

          {/* System group */}
          <div className="mt-1">
            <div className="text-xs uppercase tracking-wider text-muted-foreground/70 mb-1">System</div>
            <Row label="System Instructions" tokens={systemInstructions} limit={limit} swatch="bg-sky-400" />
            <Row label="Tool Definitions" tokens={toolDefinitions} limit={limit} swatch="bg-indigo-400" />
          </div>

          {/* User context group */}
          <div className="mt-2.5">
            <div className="text-xs uppercase tracking-wider text-muted-foreground/70 mb-1">User Context</div>
            <Row label="Messages" tokens={messages} limit={limit} swatch="bg-primary" />
            <Row label="Files" tokens={files} limit={limit} swatch="bg-amber-400" />
            <Row label="Tool Results" tokens={toolResults} limit={limit} swatch="bg-fuchsia-400" />
          </div>

          <Button
            size="sm"
            variant="outline"
            className="w-full mt-3 h-7 text-xs rounded-lg gap-1.5"
            onClick={onCompact}
          >
            <Minimize2 className="w-3 h-3" /> Compact Conversation
          </Button>
        </motion.div>
      </PopoverContent>
    </Popover>
  );
}
