
import React, { useState } from "react";
import { ChevronDown, ChevronRight, Eye, EyeOff } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Provider, ProviderType } from "@/lib/types";
import { cn } from "@/lib/utils";

interface ProviderCardProps {
  provider: Provider;
  onUpdate: (id: string, updates: Partial<Provider>) => void;
}

const providerModels: Record<ProviderType, string[]> = {
  openai: ["gpt-4o", "gpt-4o-mini", "o1", "o1-mini", "o3-mini"],
  claude: [
    "claude-sonnet-4-20250514",
    "claude-3.5-haiku-20241022",
    "claude-3-opus-20240229",
  ],
  gemini: ["gemini-2.5-pro", "gemini-2.0-flash", "gemini-1.5-pro"],
  custom: [],
};

const providerColors: Record<ProviderType, string> = {
  openai: "text-primary",
  claude: "text-orange-400",
  gemini: "text-blue-400",
  custom: "text-purple-400",
};

export function ProviderCard({ provider, onUpdate }: ProviderCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [showKey, setShowKey] = useState(false);

  return (
    <div
      className={cn(
        "rounded-lg border border-border overflow-hidden transition-colors",
        provider.isEnabled ? "bg-card" : "bg-muted/20 opacity-60"
      )}
    >
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex items-center gap-3 w-full px-4 py-3 hover:bg-muted/30 transition-colors"
      >
        {expanded ? (
          <ChevronDown className="h-4 w-4 text-zinc-500" />
        ) : (
          <ChevronRight className="h-4 w-4 text-zinc-500" />
        )}
        <span className={cn("font-semibold text-sm", providerColors[provider.type || 'custom'])}>
          {provider.name}
        </span>
        <Badge
          variant="secondary"
          className="text-[10px] px-1.5 py-0 h-4 bg-muted text-muted-foreground"
        >
          {provider.model}
        </Badge>
        <div className="ml-auto">
          <Switch
            checked={provider.isEnabled}
            onCheckedChange={(checked) =>
              onUpdate(provider.id, { isEnabled: checked })
            }
            onClick={(e) => e.stopPropagation()}
            className="data-[state=checked]:bg-primary"
          />
        </div>
      </button>

      {expanded && (
        <div className="border-t border-border px-4 py-3 space-y-3">
          {provider.type !== "custom" ? (
            <>
              {/* API Key */}
              <div>
                <label className="text-xs text-muted-foreground block mb-1.5">
                  API Key
                </label>
                <div className="flex gap-2">
                  <Input
                    type={showKey ? "text" : "password"}
                    value={provider.apiKey || ""}
                    onChange={(e) =>
                      onUpdate(provider.id, { apiKey: e.target.value })
                    }
                    placeholder="sk-..."
                    className="h-8 text-xs bg-[#0d0d14] border-border font-mono"
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 shrink-0"
                    onClick={() => setShowKey(!showKey)}
                  >
                    {showKey ? (
                      <EyeOff className="h-3.5 w-3.5" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" />
                    )}
                  </Button>
                </div>
              </div>

              {/* Model Selector */}
              <div>
                <label className="text-xs text-muted-foreground block mb-1.5">
                  Model
                </label>
                <select
                  value={provider.model}
                  onChange={(e) =>
                    onUpdate(provider.id, { model: e.target.value })
                  }
                  className="w-full h-8 text-xs bg-[#0d0d14] border border-border rounded-md px-2 text-foreground"
                >
                  {providerModels[(provider.type || 'custom') as ProviderType].map((model) => (
                    <option key={model} value={model}>
                      {model}
                    </option>
                  ))}
                </select>
              </div>
            </>
          ) : (
            <>
              {/* Custom endpoint */}
              <div>
                <label className="text-xs text-muted-foreground block mb-1.5">
                  Endpoint URL
                </label>
                <Input
                  type="text"
                  value={provider.endpoint || provider.baseUrl || ""}
                  onChange={(e) =>
                    onUpdate(provider.id, { baseUrl: e.target.value })
                  }
                  placeholder="https://api.example.com/v1"
                  className="h-8 text-xs bg-[#0d0d14] border-border font-mono"
                />
              </div>
              <div>
                <label className="text-xs text-muted-foreground block mb-1.5">
                  API Key
                </label>
                <Input
                  type="password"
                  value={provider.apiKey || ""}
                  onChange={(e) =>
                    onUpdate(provider.id, { apiKey: e.target.value })
                  }
                  placeholder="Your API key"
                  className="h-8 text-xs bg-[#0d0d14] border-border font-mono"
                />
              </div>
              <div>
                <label className="text-xs text-muted-foreground block mb-1.5">
                  Model Name
                </label>
                <Input
                  type="text"
                  value={provider.model}
                  onChange={(e) =>
                    onUpdate(provider.id, { model: e.target.value })
                  }
                  placeholder="model-name"
                  className="h-8 text-xs bg-[#0d0d14] border-border font-mono"
                />
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
