'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Zap, ArrowRight, Key, FolderOpen, Check, Plus, ArrowLeft, ExternalLink,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { supportedProviders } from '@/lib/mock-data';
import { SupportedProvider } from '@/lib/types';

interface OnboardingFlowProps {
  onComplete: () => void;
}

type ProviderStep = 'choose' | 'configure';

export function OnboardingFlow({ onComplete }: OnboardingFlowProps) {
  const [step, setStep] = useState(0);
  const [providerStep, setProviderStep] = useState<ProviderStep>('choose');
  const [selected, setSelected] = useState<SupportedProvider | null>(null);
  const [providerName, setProviderName] = useState('');
  const [providerUrl, setProviderUrl] = useState('');
  const [providerKey, setProviderKey] = useState('');
  const [providerModel, setProviderModel] = useState('');
  const [isCustom, setIsCustom] = useState(false);

  const pickProvider = (p: SupportedProvider) => {
    setSelected(p);
    setIsCustom(false);
    setProviderName(p.name);
    setProviderUrl(p.baseUrl);
    setProviderModel(p.defaultModel);
    setProviderKey('');
    setProviderStep('configure');
  };

  const pickCustom = () => {
    setSelected(null);
    setIsCustom(true);
    setProviderName('');
    setProviderUrl('');
    setProviderModel('');
    setProviderKey('');
    setProviderStep('configure');
  };

  const canSubmit = providerName.trim() && providerUrl.trim() && providerModel.trim();

  // ── Step 0: Welcome ──
  const WelcomeStep = (
    <motion.div
      key="welcome"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      className="text-center space-y-6"
    >
      <div className="w-20 h-20 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto">
        <Zap className="w-10 h-10 text-primary" />
      </div>
      <div>
        <h1 className="text-3xl font-bold text-foreground mb-2">Welcome to AgoraAI</h1>
        <p className="text-muted-foreground max-w-md mx-auto leading-relaxed">
          Your AI-powered coding agent. Plan, build, and review code changes with intelligent assistance.
        </p>
      </div>
      <div className="flex flex-col gap-3 max-w-xs mx-auto">
        <Button
          className="bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl h-11 gap-2"
          onClick={() => setStep(1)}
        >
          Get Started <ArrowRight className="w-4 h-4" />
        </Button>
        <Button variant="ghost" className="text-muted-foreground" onClick={onComplete}>
          Skip setup
        </Button>
      </div>
    </motion.div>
  );

  // ── Step 1a: Provider choice gallery ──
  const ProviderChooseStep = (
    <motion.div
      key="provider-choose"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      className="space-y-5"
    >
      <div className="text-center space-y-3">
        <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto">
          <Key className="w-6 h-6 text-primary" />
        </div>
        <div>
          <h2 className="text-2xl font-bold text-foreground mb-1">Add Your Provider</h2>
          <p className="text-sm text-muted-foreground max-w-md mx-auto">
            Choose a supported model provider or add a custom OpenAI-compatible endpoint.
          </p>
        </div>
      </div>

      {/* Provider cards */}
      <div className="grid grid-cols-1 gap-2">
        {supportedProviders.map((p) => (
          <button
            key={p.id}
            onClick={() => pickProvider(p)}
            className="group flex items-center gap-3 p-3 rounded-xl border border-border bg-card/40 hover:bg-card hover:border-primary/40 transition-colors text-left"
          >
            <div className="w-10 h-10 rounded-lg bg-muted/40 flex items-center justify-center text-lg text-primary shrink-0 group-hover:bg-primary/10 transition-colors">
              {p.icon}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-foreground">{p.name}</span>
                <span className="text-xs text-muted-foreground font-mono truncate">
                  {p.models.length} model{p.models.length === 1 ? '' : 's'}
                </span>
              </div>
              <p className="text-xs text-muted-foreground line-clamp-1">{p.description}</p>
            </div>
            <ArrowRight className="w-4 h-4 text-muted-foreground shrink-0 group-hover:text-primary group-hover:translate-x-0.5 transition-all" />
          </button>
        ))}

        {/* Add custom */}
        <button
          onClick={pickCustom}
          className="group flex items-center gap-3 p-3 rounded-xl border border-dashed border-border bg-transparent hover:border-primary/40 hover:bg-card/40 transition-colors text-left"
        >
          <div className="w-10 h-10 rounded-lg bg-muted/30 flex items-center justify-center shrink-0 group-hover:bg-primary/10 transition-colors">
            <Plus className="w-4 h-4 text-muted-foreground group-hover:text-primary" />
          </div>
          <div className="flex-1">
            <div className="text-sm font-semibold text-foreground">Add Custom Provider</div>
            <p className="text-xs text-muted-foreground">Any OpenAI-compatible base URL</p>
          </div>
        </button>
      </div>

      <div className="flex items-center justify-between pt-1">
        <Button variant="ghost" size="sm" className="text-xs text-muted-foreground" onClick={() => setStep(0)}>
          <ArrowLeft className="w-3 h-3 mr-1" /> Back
        </Button>
        <Button variant="ghost" size="sm" className="text-xs text-muted-foreground" onClick={() => setStep(2)}>
          Skip for now <ArrowRight className="w-3 h-3 ml-1" />
        </Button>
      </div>
    </motion.div>
  );

  // ── Step 1b: Configure chosen provider ──
  const ProviderConfigureStep = (
    <motion.div
      key="provider-configure"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      className="space-y-5"
    >
      <div className="flex items-center gap-3">
        <button
          onClick={() => setProviderStep('choose')}
          className="w-7 h-7 rounded-lg border border-border flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-accent/40 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
        </button>
        <div className="flex items-center gap-2.5 flex-1 min-w-0">
          <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center text-lg text-primary shrink-0">
            {selected?.icon || <Plus className="w-4 h-4" />}
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-foreground truncate">
              {isCustom ? 'Custom Provider' : selected?.name}
            </div>
            {selected && (
              <a
                href={selected.docsUrl}
                target="_blank"
                rel="noreferrer"
                className="text-xs text-muted-foreground hover:text-primary flex items-center gap-1"
              >
                Docs <ExternalLink className="w-2.5 h-2.5" />
              </a>
            )}
          </div>
        </div>
      </div>

      <div className="space-y-3 text-left">
        <div>
          <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Display Name</label>
          <Input
            placeholder="My Provider"
            className="h-10 bg-muted/50 border-border"
            value={providerName}
            onChange={(e) => setProviderName(e.target.value)}
          />
        </div>
        <div>
          <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Base URL</label>
          <Input
            placeholder="https://api.openai.com/v1"
            className="h-10 bg-muted/50 border-border font-mono text-xs"
            value={providerUrl}
            onChange={(e) => setProviderUrl(e.target.value)}
          />
        </div>
        <div>
          <label className="text-xs font-medium text-muted-foreground mb-1.5 block">API Key</label>
          <Input
            type="password"
            placeholder="sk-..."
            className="h-10 bg-muted/50 border-border font-mono text-xs"
            value={providerKey}
            onChange={(e) => setProviderKey(e.target.value)}
          />
        </div>
        <div>
          <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Model</label>
          {selected && !isCustom && selected.models.length > 1 ? (
            <div className="flex flex-wrap gap-1.5">
              {selected.models.map((m) => (
                <button
                  key={m}
                  onClick={() => setProviderModel(m)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-mono border transition-colors ${
                    providerModel === m
                      ? 'bg-primary/15 text-primary border-primary/40'
                      : 'bg-muted/30 text-muted-foreground border-border hover:border-primary/20'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          ) : (
            <Input
              placeholder="gpt-4o"
              className="h-10 bg-muted/50 border-border font-mono text-xs"
              value={providerModel}
              onChange={(e) => setProviderModel(e.target.value)}
            />
          )}
        </div>

        <Button
          className="w-full bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl h-10 gap-2"
          onClick={() => setStep(2)}
          disabled={!canSubmit}
        >
          <Check className="w-4 h-4" /> Add Provider
        </Button>
      </div>
    </motion.div>
  );

  // ── Step 2: Project / Finish ──
  const ProjectStep = (
    <motion.div
      key="project"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      className="text-center space-y-6"
    >
      <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto">
        <FolderOpen className="w-8 h-8 text-primary" />
      </div>
      <div>
        <h2 className="text-2xl font-bold text-foreground mb-2">Open a Project</h2>
        <p className="text-muted-foreground max-w-md mx-auto">
          Select a project directory to start working with AgoraAI.
        </p>
      </div>
      <div className="max-w-sm mx-auto space-y-3">
        <Button
          variant="outline"
          className="w-full rounded-xl h-10 gap-2 border-dashed"
          onClick={onComplete}
        >
          <FolderOpen className="w-4 h-4" /> Browse Directory
        </Button>
        <Button
          className="w-full bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl h-10 gap-2"
          onClick={onComplete}
        >
          <Check className="w-4 h-4" /> Start Using AgoraAI
        </Button>
      </div>
      <div className="pt-4 text-xs text-muted-foreground inline-flex items-center gap-1.5 justify-center">
        Tip: press{' '}
        <kbd className="px-1.5 py-0.5 rounded-md border border-border bg-muted/60 text-xs font-mono">
          Ctrl
        </kbd>
        <span>+</span>
        <kbd className="px-1.5 py-0.5 rounded-md border border-border bg-muted/60 text-xs font-mono">
          /
        </kbd>{' '}
        anywhere to see all keyboard shortcuts.
      </div>
    </motion.div>
  );

  let current: React.ReactNode = WelcomeStep;
  if (step === 1) current = providerStep === 'choose' ? ProviderChooseStep : ProviderConfigureStep;
  if (step === 2) current = ProjectStep;

  return (
    <div className="h-screen w-screen flex items-center justify-center bg-background">
      <div className="w-full max-w-lg px-6 py-6">
        <div className="flex items-center justify-center gap-2 mb-8">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className={`h-1.5 rounded-full transition-all duration-300 ${
                i === step ? 'w-8 bg-primary' : i < step ? 'w-4 bg-primary/40' : 'w-4 bg-muted'
              }`}
            />
          ))}
        </div>
        <AnimatePresence mode="wait">{current}</AnimatePresence>
      </div>
    </div>
  );
}
