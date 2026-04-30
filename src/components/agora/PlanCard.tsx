'use client';

import React from 'react';
import { CheckCircle2, Circle, Loader2, MessageSquare } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { PlanStep } from '@/lib/types';

interface PlanCardProps {
  step: PlanStep;
  isExpanded: boolean;
  onToggle: () => void;
  onComment: (stepId: string, comment: string) => void;
}

function StepStatusIcon({ status }: { status: PlanStep['status'] }) {
  switch (status) {
    case 'completed':
      return <CheckCircle2 className="w-4 h-4 text-primary" />;
    case 'in-progress':
      return <Loader2 className="w-4 h-4 text-amber-400 animate-spin" />;
    case 'pending':
      return <Circle className="w-4 h-4 text-muted-foreground/50" />;
  }
}

const statusLabels: Record<PlanStep['status'], { text: string; color: string }> = {
  'completed': { text: 'Done', color: 'bg-primary/15 text-primary border-primary/20' },
  'in-progress': { text: 'In Progress', color: 'bg-amber-500/15 text-amber-400 border-amber-500/20' },
  'pending': { text: 'Pending', color: 'bg-muted text-muted-foreground border-border' },
};

export function PlanCard({ step, isExpanded, onToggle, onComment }: PlanCardProps) {
  const statusInfo = statusLabels[step.status];
  const [commentText, setCommentText] = React.useState(step.comment || '');

  return (
    <Card
      className={`border transition-all cursor-pointer ${
        step.status === 'in-progress'
          ? 'border-primary/30 bg-primary/5'
          : 'border-border bg-card hover:border-primary/20'
      }`}
      onClick={onToggle}
    >
      <CardContent className="p-3">
        <div className="flex items-start gap-3">
          {/* Step Number + Status */}
          <div className="flex flex-col items-center gap-1 shrink-0 pt-0.5">
            <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
              step.status === 'completed'
                ? 'bg-primary/20 text-primary'
                : step.status === 'in-progress'
                ? 'bg-amber-500/20 text-amber-400'
                : 'bg-muted text-muted-foreground'
            }`}>
              {step.number}
            </div>
            {step.status === 'in-progress' && (
              <div className="w-0.5 h-4 bg-amber-400/30 rounded-full" />
            )}
          </div>

          {/* Content */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <StepStatusIcon status={step.status} />
              <span className="font-medium text-sm text-foreground">{step.title}</span>
              <Badge className={`text-[10px] h-4 px-1.5 border ${statusInfo.color}`}>
                {statusInfo.text}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">{step.description}</p>

            {/* Expanded: Comment Input */}
            {isExpanded && (
              <div className="mt-3" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center gap-2 mb-1.5">
                  <MessageSquare className="w-3 h-3 text-muted-foreground" />
                  <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">
                    Add Comment
                  </span>
                </div>
                <Input
                  placeholder="Type a comment for this step..."
                  className="h-7 text-xs bg-background/50"
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && commentText.trim()) {
                      onComment(step.id, commentText);
                    }
                  }}
                />
              </div>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
