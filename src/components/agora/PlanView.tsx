'use client';

import React from 'react';
import { Button } from '@/components/ui/button';
import { PlanStep } from '@/lib/types';
import { PlanCard } from './PlanCard';
import { Play, Eye } from 'lucide-react';

interface PlanViewProps {
  steps: PlanStep[];
  expandedSteps: Set<string>;
  onToggleStep: (stepId: string) => void;
  onCommentStep: (stepId: string, comment: string) => void;
  onReviewPlan: () => void;
  onExecutePlan: () => void;
}

export function PlanView({
  steps,
  expandedSteps,
  onToggleStep,
  onCommentStep,
  onReviewPlan,
  onExecutePlan,
}: PlanViewProps) {
  return (
    <div className="space-y-4">
      {/* Plan Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-primary" />
          <span className="text-sm font-medium text-foreground">Execution Plan</span>
          <span className="text-xs text-muted-foreground">({steps.filter(s => s.status === 'completed').length}/{steps.length} complete)</span>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            className="h-7 text-xs rounded-lg gap-1.5"
            onClick={onReviewPlan}
          >
            <Eye className="w-3.5 h-3.5" />
            Review Plan
          </Button>
          <Button
            size="sm"
            className="h-7 text-xs rounded-lg gap-1.5 bg-primary hover:bg-primary/90 text-primary-foreground"
            onClick={onExecutePlan}
          >
            <Play className="w-3.5 h-3.5" />
            Execute Plan
          </Button>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="w-full h-1.5 bg-muted rounded-full overflow-hidden">
        <div
          className="h-full bg-primary rounded-full transition-all duration-500"
          style={{ width: `${(steps.filter(s => s.status === 'completed').length / steps.length) * 100}%` }}
        />
      </div>

      {/* Plan Steps */}
      <div className="space-y-2">
        {steps.map((step) => (
          <PlanCard
            key={step.id}
            step={step}
            isExpanded={expandedSteps.has(step.id)}
            onToggle={() => onToggleStep(step.id)}
            onComment={onCommentStep}
          />
        ))}
      </div>
    </div>
  );
}
