'use client';

import React from 'react';
import {
  Database, Check, Loader2, AlertTriangle, RotateCw, Trash2,
  Pause, Play, Settings2,
} from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Separator } from '@/components/ui/separator';
import { IndexingStatus } from '@/lib/types';

interface IndexingStatusPillProps {
  status: IndexingStatus;
  onSync: () => void;
  onDelete: () => void;
  onToggleEnabled: (enabled: boolean) => void;
  onToggleGitignored: (enabled: boolean) => void;
  onOpenSettings: () => void;
}

const stateTone: Record<IndexingStatus['state'], {
  label: string;
  tone: string;
  Icon: React.ComponentType<{ className?: string }>;
  spin?: boolean;
}> = {
  idle:     { label: 'Index off',   tone: 'text-muted-foreground', Icon: Database },
  indexing: { label: 'Indexing…',   tone: 'text-amber-400',        Icon: Loader2, spin: true },
  ready:    { label: 'Indexed',     tone: 'text-primary',           Icon: Check },
  stale:    { label: 'Stale index', tone: 'text-amber-400',        Icon: AlertTriangle },
  error:    { label: 'Index error', tone: 'text-rose-400',         Icon: AlertTriangle },
};

export function IndexingStatusPill({
  status, onSync, onDelete, onToggleEnabled, onToggleGitignored, onOpenSettings,
}: IndexingStatusPillProps) {
  const s = stateTone[status.state];
  const Icon = s.Icon;
  const pct = status.totalFiles > 0
    ? Math.min(100, Math.round((status.indexedFiles / status.totalFiles) * 100))
    : 0;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          className={`flex items-center gap-1.5 h-5 px-2 rounded-full text-xs font-medium border border-border bg-card/60 hover:bg-accent/60 transition-colors ${s.tone}`}
          title={status.message || s.label}
        >
          <Icon className={`w-3 h-3 ${s.spin ? 'animate-spin' : ''}`} />
          <span className="leading-none">{s.label}</span>
          {status.state === 'indexing' && (
            <span className="text-xs text-muted-foreground">{pct}%</span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={6}
        className="w-[320px] p-0 rounded-xl border-border bg-popover text-popover-foreground"
      >
        <div className="p-3 flex items-center gap-2">
          <div className={`w-7 h-7 rounded-lg flex items-center justify-center bg-muted/50 ${s.tone}`}>
            <Icon className={`w-3.5 h-3.5 ${s.spin ? 'animate-spin' : ''}`} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-xs font-semibold leading-tight">{s.label}</div>
            <div className="text-xs text-muted-foreground leading-tight truncate">
              {status.message || `${status.indexedFiles}/${status.totalFiles} files indexed`}
            </div>
          </div>
        </div>

        <Separator />
        <div className="p-3 space-y-1.5 text-xs">
          <Row label="Files indexed" value={`${status.indexedFiles} / ${status.totalFiles}`} />
          <Row label="Index size" value={status.sizeMb != null ? `${status.sizeMb.toFixed(1)} MB` : '—'} />
          <Row label="Last sync" value={status.lastSync || 'Never'} />
          {status.state === 'indexing' && (
            <div className="mt-1">
              <div className="h-1.5 bg-muted/40 rounded-full overflow-hidden">
                <div
                  className="h-full bg-amber-400 transition-all duration-500"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <div className="text-xs text-muted-foreground mt-1">
                {pct}% complete
              </div>
            </div>
          )}
        </div>

        <Separator />
        <div className="p-3 space-y-2">
          <ToggleRow
            label="Enable codebase indexing"
            description="Allow AI to search and reference code."
            checked={status.enabled}
            onChange={onToggleEnabled}
            Icon={status.enabled ? Play : Pause}
          />
          <ToggleRow
            label="Index .gitignored files"
            description="Include files normally ignored by git."
            checked={status.indexGitignored}
            onChange={onToggleGitignored}
          />
        </div>

        <Separator />
        <div className="p-2 flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            className="h-7 text-xs gap-1.5 flex-1 rounded-md"
            onClick={onSync}
            disabled={status.state === 'indexing'}
          >
            <RotateCw className="w-3.5 h-3.5" />
            {status.state === 'indexing' ? 'Syncing…' : 'Sync now'}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 text-xs gap-1.5 rounded-md text-muted-foreground hover:text-rose-400"
            onClick={onDelete}
            disabled={status.state === 'indexing'}
          >
            <Trash2 className="w-3.5 h-3.5" />
            Delete index
          </Button>
        </div>
        <Separator />
        <button
          className="w-full flex items-center gap-2 px-3 py-2 text-xs text-muted-foreground hover:text-foreground hover:bg-accent/40 transition-colors rounded-b-xl"
          onClick={onOpenSettings}
        >
          <Settings2 className="w-3.5 h-3.5" />
          Open Indexing & Docs settings
        </button>
      </PopoverContent>
    </Popover>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-foreground tabular-nums">{value}</span>
    </div>
  );
}

function ToggleRow({
  label, description, checked, onChange, Icon,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  Icon?: React.ComponentType<{ className?: string }>;
}) {
  return (
    <div className="flex items-start gap-2">
      {Icon && <Icon className="w-3.5 h-3.5 text-muted-foreground mt-0.5 shrink-0" />}
      <div className="flex-1 min-w-0">
        <div className="text-xs font-medium text-foreground leading-tight">{label}</div>
        <div className="text-xs text-muted-foreground leading-tight">{description}</div>
      </div>
      <Switch checked={checked} onCheckedChange={onChange} />
    </div>
  );
}
