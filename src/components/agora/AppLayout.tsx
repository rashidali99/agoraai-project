"use client";

import React from "react";
import { Mode } from "@/lib/types";

interface AppLayoutProps {
  sidebar: React.ReactNode;
  chatArea: React.ReactNode;
  changelogPanel: React.ReactNode;
  showChangelog: boolean;
  mode: Mode;
  onToggleSidebar: () => void;
  sidebarCollapsed: boolean;
}

export function AppLayout({
  sidebar,
  chatArea,
  changelogPanel,
  showChangelog,
}: AppLayoutProps) {
  return (
    <div className="flex h-screen w-screen overflow-hidden bg-background">
      {/* Left Sidebar */}
      {sidebar}

      {/* Main Chat Area */}
      <div className="flex-1 flex flex-col min-w-0 relative">
        {chatArea}
      </div>

      {/* Right Panel */}
      {showChangelog && changelogPanel}
    </div>
  );
}
