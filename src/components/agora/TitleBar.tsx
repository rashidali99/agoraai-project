'use client';

import React, { useEffect, useState } from 'react';
import { Minus, Square, X } from 'lucide-react';

type Platform = 'macos' | 'windows' | 'linux';

/** Resolve the host OS once. Falls back to 'windows' so the file-explorer
 *  style fits Tauri's most common target on Win/Linux. */
function detectPlatform(): Platform {
  if (typeof navigator === 'undefined') return 'windows';
  // Modern UA-CH API, only in Chromium-based browsers/Tauri WebView2.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const uaData = (navigator as any).userAgentData;
  const raw: string =
    (uaData?.platform as string | undefined) ??
    navigator.platform ??
    navigator.userAgent ??
    '';
  const lower = raw.toLowerCase();
  if (lower.includes('mac')) return 'macos';
  if (lower.includes('linux')) return 'linux';
  return 'windows';
}

/** Tauri-compatible window controls. Works as a no-op outside Tauri so the
 *  same component is safe in the Next dev server and the real desktop build. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type TauriWin = any;
function getAppWindow(): TauriWin | null {
  if (typeof window === 'undefined') return null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const w = window as any;
  return w.__TAURI__?.window?.appWindow ?? w.__TAURI__?.window?.getCurrent?.() ?? null;
}

async function closeWindow() {
  const app = getAppWindow();
  await app?.close?.();
}
async function minimizeWindow() {
  const app = getAppWindow();
  await app?.minimize?.();
}
async function toggleMaximize() {
  const app = getAppWindow();
  await app?.toggleMaximize?.();
}

interface TitleBarProps {
  title?: string;
}

export function TitleBar({ title = 'AgoraAI' }: TitleBarProps) {
  const [platform, setPlatform] = useState<Platform>('windows');
  const [hoverLights, setHoverLights] = useState(false);

  useEffect(() => {
    setPlatform(detectPlatform());
  }, []);

  if (platform === 'macos') {
    return (
      <div
        data-tauri-drag-region
        className="app-chrome h-7 shrink-0 flex items-center px-3 border-b border-border bg-background/95 backdrop-blur-sm relative"
      >
        {/* Traffic lights */}
        <div
          className="flex items-center gap-2"
          onMouseEnter={() => setHoverLights(true)}
          onMouseLeave={() => setHoverLights(false)}
          data-tauri-drag-region="false"
        >
          <button
            aria-label="Close window"
            onClick={closeWindow}
            className="w-3 h-3 rounded-full bg-[#ff5f57] hover:brightness-110 transition-all flex items-center justify-center"
          >
            {hoverLights && <X className="w-2 h-2 text-black/70" strokeWidth={3} />}
          </button>
          <button
            aria-label="Minimize window"
            onClick={minimizeWindow}
            className="w-3 h-3 rounded-full bg-[#febc2e] hover:brightness-110 transition-all flex items-center justify-center"
          >
            {hoverLights && <Minus className="w-2 h-2 text-black/70" strokeWidth={3} />}
          </button>
          <button
            aria-label="Maximize window"
            onClick={toggleMaximize}
            className="w-3 h-3 rounded-full bg-[#28c840] hover:brightness-110 transition-all flex items-center justify-center"
          >
            {hoverLights && <Square className="w-1.5 h-1.5 text-black/70" strokeWidth={3} />}
          </button>
        </div>

        {/* Centered title, absolutely positioned so the drag region stays continuous */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <span className="text-xs font-semibold text-foreground/70 tracking-tight">
            {title}
          </span>
        </div>
      </div>
    );
  }

  // Windows / Linux variant
  return (
    <div
      data-tauri-drag-region
      className="app-chrome h-8 shrink-0 flex items-stretch border-b border-border bg-background/95 backdrop-blur-sm"
    >
      {/* Left: app identity */}
      <div className="flex items-center gap-2 px-3" data-tauri-drag-region>
        <div className="w-4 h-4 rounded-sm bg-primary flex items-center justify-center shrink-0">
          <span className="text-[9px] font-black text-primary-foreground">A</span>
        </div>
        <span className="text-xs font-medium text-foreground/80 tracking-tight">
          {title}
        </span>
      </div>

      {/* Center drag region fills remaining space */}
      <div className="flex-1" data-tauri-drag-region />

      {/* Right: window controls */}
      <div className="flex items-stretch" data-tauri-drag-region="false">
        <button
          aria-label="Minimize"
          onClick={minimizeWindow}
          className="w-11 flex items-center justify-center hover:bg-accent/50 transition-colors"
        >
          <Minus className="w-3.5 h-3.5 text-foreground/70" />
        </button>
        <button
          aria-label="Maximize"
          onClick={toggleMaximize}
          className="w-11 flex items-center justify-center hover:bg-accent/50 transition-colors"
        >
          <svg width="10" height="10" viewBox="0 0 10 10" fill="none" className="text-foreground/70" aria-hidden>
            <rect x="0.5" y="0.5" width="9" height="9" stroke="currentColor" />
          </svg>
        </button>
        <button
          aria-label="Close"
          onClick={closeWindow}
          className="w-11 flex items-center justify-center hover:bg-red-600 hover:text-white transition-colors"
        >
          <X className="w-3.5 h-3.5 text-foreground/70" />
        </button>
      </div>
    </div>
  );
}
