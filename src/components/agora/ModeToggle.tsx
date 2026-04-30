"use client";

import React from "react";
import { cn } from "@/lib/utils";
import { Mode } from "@/lib/types";

const MODES: { id: Mode; label: string }[] = [
  { id: "build",   label: "Build"   },
  { id: "plan",    label: "Plan"    },
  { id: "explain", label: "Explain" },
  { id: "review",  label: "Review"  },
  { id: "debug",   label: "Debug"   },
];

interface ModeToggleProps {
  mode: Mode;
  onModeChange: (mode: Mode) => void;
}

export function ModeToggle({ mode, onModeChange }: ModeToggleProps) {
  return (
    <div className="flex items-center rounded-lg bg-muted p-0.5 gap-0.5">
      {MODES.map((m) => (
        <button
          key={m.id}
          onClick={() => onModeChange(m.id)}
          className={cn(
            "px-2.5 py-1 text-xs font-medium rounded-md transition-all whitespace-nowrap",
            mode === m.id
              ? "bg-primary/20 text-primary shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          {m.label}
        </button>
      ))}
    </div>
  );
}
