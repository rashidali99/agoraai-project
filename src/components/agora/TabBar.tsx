"use client";

import React from "react";
import { X, MessageSquare, FilePen } from "lucide-react";
import { cn } from "@/lib/utils";

interface Tab {
  id: string;
  label: string;
  icon: React.ReactNode;
  closable?: boolean;
}

interface TabBarProps {
  tabs: Tab[];
  activeTab: string;
  onTabChange: (id: string) => void;
  onTabClose?: (id: string) => void;
  rightActions?: React.ReactNode;
}

export function TabBar({
  tabs,
  activeTab,
  onTabChange,
  onTabClose,
  rightActions,
}: TabBarProps) {
  return (
    <div className="flex items-center border-b border-border bg-[#0d0d12] px-2">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          onClick={() => onTabChange(tab.id)}
          className={cn(
            "flex items-center gap-1.5 px-3 py-2 text-xs font-medium border-b-2 transition-colors",
            tab.id === activeTab
              ? "text-foreground border-primary"
              : "text-muted-foreground border-transparent hover:text-foreground hover:border-zinc-600"
          )}
        >
          {tab.icon}
          <span>{tab.label}</span>
          {tab.closable && onTabClose && (
            <span
              onClick={(e) => {
                e.stopPropagation();
                onTabClose(tab.id);
              }}
              className="ml-1 p-0.5 rounded hover:bg-muted transition-colors"
            >
              <X className="h-2.5 w-2.5" />
            </span>
          )}
        </button>
      ))}
      <div className="ml-auto">{rightActions}</div>
    </div>
  );
}
