/**
 * Plan store — manages plan state, steps, and comments.
 */

import { create } from 'zustand';
import type { Plan, PlanStep, PlanComment } from '@/types';

// ── State ───────────────────────────────────────────────────────────────────

interface PlanState {
  plan: Plan | null;
  planSteps: PlanStep[];
  planComments: PlanComment[];
  isPlanUpdating: boolean;
}

// ── Actions ─────────────────────────────────────────────────────────────────

interface PlanActions {
  openPlan: (plan: Plan) => void;
  updatePlanMarkdown: (markdown: string) => void;
  patchPlanStep: (stepId: string, patch: Partial<PlanStep>) => void;
  setPlanSteps: (steps: PlanStep[]) => void;
  addComment: (comment: PlanComment) => void;
  removeComment: (commentId: string) => void;
  resolveComment: (commentId: string) => void;
  reviewPlan: () => void;
  executePlan: () => void;
  closePlan: () => void;
  reset: () => void;
}

type PlanStore = PlanState & PlanActions;

const initialState: PlanState = {
  plan: null,
  planSteps: [],
  planComments: [],
  isPlanUpdating: false,
};

export const usePlanStore = create<PlanStore>((set, get) => ({
  ...initialState,

  openPlan: (plan) =>
    set({ plan, planSteps: plan.steps }),

  updatePlanMarkdown: (markdown) =>
    set((s) => ({
      plan: s.plan ? { ...s.plan, markdown } : s.plan,
    })),

  patchPlanStep: (stepId, patch) =>
    set((s) => ({
      planSteps: s.planSteps.map((step) =>
        step.id === stepId ? { ...step, ...patch } : step
      ),
      plan: s.plan
        ? {
            ...s.plan,
            steps: s.plan.steps.map((step) =>
              step.id === stepId ? { ...step, ...patch } : step
            ),
          }
        : s.plan,
    })),

  setPlanSteps: (steps) =>
    set((s) => ({
      planSteps: steps,
      plan: s.plan ? { ...s.plan, steps } : s.plan,
    })),

  addComment: (comment) =>
    set((s) => ({
      planComments: [...s.planComments, comment],
    })),

  removeComment: (commentId) =>
    set((s) => ({
      planComments: s.planComments.filter((c) => c.id !== commentId),
    })),

  resolveComment: (commentId) =>
    set((s) => ({
      planComments: s.planComments.map((c) =>
        c.id === commentId
          ? { ...c, status: 'resolved' as const, resolvedAt: new Date().toISOString() }
          : c
      ),
    })),

  reviewPlan: () =>
    set({ isPlanUpdating: true }),

  executePlan: () => {
    const { planSteps } = get();
    // Mark first pending step as in-progress
    const first = planSteps.find((s) => s.status === 'pending');
    if (first) {
      get().patchPlanStep(first.id, { status: 'in-progress' });
    }
  },

  closePlan: () => set(initialState),

  reset: () => set(initialState),
}));
