'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';

interface MermaidBlockProps {
  code: string;
}

let mermaidInstance: typeof import('mermaid').default | null = null;

async function getMermaid() {
  if (mermaidInstance) return mermaidInstance;
  const mod = await import('mermaid');
  mermaidInstance = mod.default;
  mermaidInstance.initialize({
    startOnLoad: false,
    theme: 'dark',
    themeVariables: {
      background: 'transparent',
      primaryColor: '#1a1a1a',
      primaryTextColor: '#eee',
      primaryBorderColor: '#10b981',
      lineColor: '#10b981',
      secondaryColor: '#222',
      tertiaryColor: '#111',
      fontFamily: 'var(--font-geist-sans), ui-sans-serif, system-ui',
    },
    securityLevel: 'loose',
    fontFamily: 'var(--font-geist-sans), ui-sans-serif, system-ui',
  });
  return mermaidInstance;
}

export function MermaidBlock({ code }: MermaidBlockProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const idRef = useRef(`mermaid-${Math.random().toString(36).slice(2, 11)}`);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    (async () => {
      try {
        const mermaid = await getMermaid();
        if (cancelled) return;
        const { svg } = await mermaid.render(idRef.current, code);
        if (cancelled) return;
        if (containerRef.current) {
          containerRef.current.innerHTML = svg;
        }
        setLoading(false);
      } catch (e) {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : 'Failed to render diagram');
        setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [code]);

  return (
    <div className="my-4 rounded-xl border border-border bg-card/50 p-4 overflow-x-auto">
      {loading && (
        <div className="flex items-center gap-2 text-xs text-muted-foreground py-8 justify-center">
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
          Rendering diagram…
        </div>
      )}
      {error && (
        <div className="text-xs text-red-400 py-2">
          <span className="font-medium">Diagram error:</span> {error}
          <pre className="mt-2 text-muted-foreground font-mono whitespace-pre-wrap">{code}</pre>
        </div>
      )}
      <div
        ref={containerRef}
        className={`flex justify-center ${loading || error ? 'hidden' : ''}`}
      />
    </div>
  );
}
