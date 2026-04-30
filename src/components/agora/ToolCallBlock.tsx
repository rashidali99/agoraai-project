
import React from 'react';
import { CheckCircle2, XCircle, Loader2, ChevronDown, ChevronRight } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { ToolCall, ToolCallStatus } from '@/lib/types';

interface ToolCallBlockProps {
  toolCall: ToolCall;
  isExpanded: boolean;
  onToggle: () => void;
}

function StatusIcon({ status }: { status: ToolCallStatus }) {
  switch (status) {
    case 'running':
      return <Loader2 className="w-3.5 h-3.5 text-amber-400 animate-spin" />;
    case 'completed':
      return <CheckCircle2 className="w-3.5 h-3.5 text-primary" />;
    case 'failed':
      return <XCircle className="w-3.5 h-3.5 text-red-400" />;
  }
}

const toolNameColors: Record<string, string> = {
  ReadFile: 'text-blue-400',
  WriteFile: 'text-primary',
  RunCommand: 'text-amber-400',
  SearchFiles: 'text-purple-400',
  EditFile: 'text-orange-400',
  CreateFile: 'text-primary',
  DeleteFile: 'text-red-400',
};

export function ToolCallBlock({ toolCall, isExpanded, onToggle }: ToolCallBlockProps) {
  const colorClass = toolNameColors[toolCall.name || toolCall.type] || 'text-foreground';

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
        <StatusIcon status={toolCall.status} />
        <span className={`font-mono font-medium ${colorClass}`}>{toolCall.name || toolCall.type}</span>
        <span className="text-muted-foreground truncate flex-1 text-left">{toolCall.input || toolCall.target}</span>
        {toolCall.duration && (
          <Badge variant="secondary" className="text-[10px] h-4 px-1.5 font-mono shrink-0">
            {toolCall.duration}ms
          </Badge>
        )}
      </button>
      {isExpanded && (
        <div className="px-3 py-2 space-y-2 bg-muted/10">
          <div>
            <div className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider mb-1">Input</div>
            <code className="text-xs font-mono text-foreground/80 break-all">{toolCall.input || toolCall.target}</code>
          </div>
          {toolCall.output && (
            <div>
              <div className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider mb-1">Output</div>
              <code className="text-xs font-mono text-primary/80 break-all">{toolCall.output}</code>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
