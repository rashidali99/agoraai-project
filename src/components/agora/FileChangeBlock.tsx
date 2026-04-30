'use client';

import React from 'react';
import { FilePlus, FileEdit, FileX, ChevronDown, ChevronRight } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { FileChange, FileDiff } from '@/lib/types';
import { DiffPreview } from './DiffPreview';

interface FileChangeBlockProps {
  fileChange: FileChange;
  diff?: FileDiff;
  isExpanded: boolean;
  onToggle: () => void;
}

function StatusIcon({ status }: { status: FileChange['status'] }) {
  switch (status) {
    case 'added':
      return <FilePlus className="w-3.5 h-3.5 text-primary" />;
    case 'modified':
      return <FileEdit className="w-3.5 h-3.5 text-amber-400" />;
    case 'deleted':
      return <FileX className="w-3.5 h-3.5 text-red-400" />;
  }
}

export function FileChangeBlock({ fileChange, diff, isExpanded, onToggle }: FileChangeBlockProps) {
  return (
    <div className="border border-border rounded-lg overflow-hidden">
      <button
        className="w-full flex items-center gap-2 px-3 py-2 bg-muted/30 hover:bg-muted/50 transition-colors text-xs"
        onClick={onToggle}
      >
        {isExpanded ? (
          <ChevronDown className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
        ) : (
          <ChevronRight className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
        )}
        <StatusIcon status={fileChange.status} />
        <span className="font-mono text-foreground/80 truncate flex-1 text-left">{fileChange.path}</span>
        <div className="flex items-center gap-1 shrink-0">
          {fileChange.added > 0 && (
            <Badge className="text-[10px] h-4 px-1.5 bg-primary/15 text-primary border-0 font-mono">
              +{fileChange.added}
            </Badge>
          )}
          {fileChange.removed > 0 && (
            <Badge className="text-[10px] h-4 px-1.5 bg-red-500/15 text-red-400 border-0 font-mono">
              -{fileChange.removed}
            </Badge>
          )}
        </div>
      </button>
      {isExpanded && diff && (
        <div className="bg-muted/10">
          <DiffPreview lines={diff.lines} />
        </div>
      )}
    </div>
  );
}
