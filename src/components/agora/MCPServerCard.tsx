"use client";

import React, { useState } from "react";
import { ChevronDown, ChevronRight, Wifi, WifiOff } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { MCPServer } from "@/lib/types";
import { cn } from "@/lib/utils";

interface MCPServerCardProps {
  server: MCPServer;
  onUpdate: (id: string, updates: Partial<MCPServer>) => void;
}

export function MCPServerCard({ server, onUpdate }: MCPServerCardProps) {
  const [expanded, setExpanded] = useState(false);

  const statusConfig = {
    connected: { icon: <Wifi className="h-3 w-3" />, text: "text-primary", label: "Connected" },
    disconnected: { icon: <WifiOff className="h-3 w-3" />, text: "text-zinc-500", label: "Disconnected" },
    error: { icon: <WifiOff className="h-3 w-3" />, text: "text-red-400", label: "Error" },
  };

  const status = statusConfig[server.status];

  return (
    <div className="rounded-lg border border-border overflow-hidden bg-card">
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex items-center gap-3 w-full px-4 py-3 hover:bg-muted/30 transition-colors"
      >
        {expanded ? (
          <ChevronDown className="h-4 w-4 text-zinc-500" />
        ) : (
          <ChevronRight className="h-4 w-4 text-zinc-500" />
        )}
        <span className={cn(status.text)}>{status.icon}</span>
        <span className="text-sm font-medium text-foreground">{server.name}</span>
        <Badge
          variant="secondary"
          className="text-[10px] px-1.5 py-0 h-4 bg-muted text-muted-foreground ml-1"
        >
          {server.transportType}
        </Badge>
        <Badge
          variant="secondary"
          className={cn(
            "text-[10px] px-1.5 py-0 h-4",
            status.text,
            "bg-current/10"
          )}
        >
          {status.label}
        </Badge>
        <span className="ml-auto text-[10px] text-zinc-500">
          {server.tools.length} tools
        </span>
      </button>

      {expanded && (
        <div className="border-t border-border px-4 py-3 space-y-3">
          {server.tools.map((tool) => (
            <div
              key={tool.name}
              className="rounded-md border border-border/50 bg-muted/10 p-3 space-y-2"
            >
              <div className="flex items-center gap-2">
                <Switch
                  checked={tool.enabled}
                  onCheckedChange={(checked) => {
                    const updatedTools = server.tools.map((t) =>
                      t.name === tool.name ? { ...t, enabled: checked } : t
                    );
                    onUpdate(server.id, { tools: updatedTools });
                  }}
                  className="data-[state=checked]:bg-primary"
                />
                <span className="text-xs font-mono font-medium text-foreground">
                  {tool.name}
                </span>
              </div>
              <p className="text-[11px] text-muted-foreground pl-8">
                {tool.description}
              </p>
              <div className="flex items-center gap-3 pl-8">
                <div className="flex items-center gap-1.5">
                  <Checkbox
                    id={`${tool.name}-read`}
                    checked={tool.permissions.read}
                    onCheckedChange={(checked) => {
                      const updatedTools = server.tools.map((t) =>
                        t.name === tool.name
                          ? {
                              ...t,
                              permissions: { ...t.permissions, read: checked === true },
                            }
                          : t
                      );
                      onUpdate(server.id, { tools: updatedTools });
                    }}
                  />
                  <label
                    htmlFor={`${tool.name}-read`}
                    className="text-[10px] text-zinc-500 cursor-pointer"
                  >
                    Read
                  </label>
                </div>
                <div className="flex items-center gap-1.5">
                  <Checkbox
                    id={`${tool.name}-write`}
                    checked={tool.permissions.write}
                    onCheckedChange={(checked) => {
                      const updatedTools = server.tools.map((t) =>
                        t.name === tool.name
                          ? {
                              ...t,
                              permissions: { ...t.permissions, write: checked === true },
                            }
                          : t
                      );
                      onUpdate(server.id, { tools: updatedTools });
                    }}
                  />
                  <label
                    htmlFor={`${tool.name}-write`}
                    className="text-[10px] text-zinc-500 cursor-pointer"
                  >
                    Write
                  </label>
                </div>
                <div className="flex items-center gap-1.5">
                  <Checkbox
                    id={`${tool.name}-exec`}
                    checked={tool.permissions.execute}
                    onCheckedChange={(checked) => {
                      const updatedTools = server.tools.map((t) =>
                        t.name === tool.name
                          ? {
                              ...t,
                              permissions: { ...t.permissions, execute: checked === true },
                            }
                          : t
                      );
                      onUpdate(server.id, { tools: updatedTools });
                    }}
                  />
                  <label
                    htmlFor={`${tool.name}-exec`}
                    className="text-[10px] text-zinc-500 cursor-pointer"
                  >
                    Execute
                  </label>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
