"use client";

import React from "react";
import { CommandItem } from "@/lib/types";

interface CommandMenuProps {
  commands: CommandItem[];
  onSelect: (command: CommandItem) => void;
  filter: string;
  visible: boolean;
}

export function CommandMenu({ commands, onSelect, filter, visible }: CommandMenuProps) {
  if (!visible) return null;

  const filtered = commands.filter((c) =>
    c.name.toLowerCase().includes(filter.toLowerCase())
  );

  return (
    <div className="absolute bottom-full mb-2 left-0 right-0 bg-popover border border-border rounded-lg shadow-xl overflow-hidden z-50">
      <div className="py-1">
        {filtered.map((cmd) => (
          <button
            key={cmd.name}
            onClick={() => onSelect(cmd)}
            className="flex items-center gap-3 w-full px-3 py-2 text-xs hover:bg-muted transition-colors"
          >
            <span className="font-mono text-foreground">{cmd.name}</span>
            <span className="text-muted-foreground">{cmd.description}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
