'use client';

import React from 'react';
import { FileText, FilePlus, Terminal, Info, ChevronDown, ChevronRight } from 'lucide-react';
import { BuildLog } from '@/lib/types';

interface BuildLogEntryProps {
  log: BuildLog;
  isExpanded: boolean;
  onToggle: () => void;
}

const logTypeConfig: Record<BuildLog['type'], { icon: React.ReactNode; color: string }> = {
  read: {
    icon: <FileText className="w-3.5 h-3.5" />,
    color: 'text-blue-400',
  },
  write: {
    icon: <FilePlus className="w-3.5 h-3.5" />,
    color: 'text-primary',
  },
  command: {
    icon: <Terminal className="w-3.5 h-3.5" />,
    color: 'text-amber-400',
  },
  info: {
    icon: <Info className="w-3.5 h-3.5" />,
    color: 'text-purple-400',
  },
};

export function BuildLogEntry({ log, isExpanded, onToggle }: BuildLogEntryProps) {
  const config = logTypeConfig[log.type];

  return (
    <div className="border border-border rounded-lg overflow-hidden">
      <button
        className="w-full flex items-center gap-2 px-3 py-1.5 bg-muted/20 hover:bg-muted/40 transition-colors text-xs"
        onClick={onToggle}
      >
        {isExpanded ? (
          <ChevronDown className="w-3 h-3 text-muted-foreground shrink-0" />
        ) : (
          <ChevronRight className="w-3 h-3 text-muted-foreground shrink-0" />
        )}
        <span className={config.color}>{config.icon}</span>
        <span className="truncate flex-1 text-left">{log.message}</span>
        <span className="text-[10px] text-muted-foreground/60 font-mono shrink-0">{log.timestamp}</span>
      </button>
      {isExpanded && log.details && (
        <div className="px-3 py-2 bg-muted/10">
          <code className="text-xs font-mono text-muted-foreground">{log.details}</code>
        </div>
      )}
    </div>
  );
}
