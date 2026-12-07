import React, { useState } from 'react';
import { ArrowRight, Loader2, Play, Sparkles, Wand2 } from 'lucide-react';
import { hasConfiguredAiKey } from '../engine/aiClient';
import { generateWorkflowFromPrompt, type MagicBuildResult } from '../engine/magicBuilder';
import type { VaultSettings, Workflow } from '../types/workflow';

interface MagicTabProps {
  vault: VaultSettings;
  onSaveAndEdit: (wf: Workflow) => void;
  onSaveAndRun: (wf: Workflow) => void;
}

const EXAMPLE_PROMPTS = [
  'Fetch top tech news every morning, summarize with AI, and send to Telegram',
  'When webhook receives an alert, if it contains error post to Discord else notify phone',
  'Fetch live Bitcoin price from API and show an Android notification',
  'Summarize incoming text with AI, log a row to Google Sheets, and open WhatsApp share'
];

export const MagicTab: React.FC<MagicTabProps> = ({ vault, onSaveAndEdit, onSaveAndRun }) => {
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<MagicBuildResult | null>(null);

  const aiReady = hasConfiguredAiKey(vault);

  const handleGenerate = async () => {
    if (!prompt.trim()) return;
    setLoading(true);
    setError('');
    try {
      const built = await generateWorkflowFromPrompt(prompt, vault);
      setResult(built);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to build workflow');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4 pb-24">
      <div className="rounded-2xl border border-violet-500/30 bg-gradient-to-br from-violet-900/30 via-slate-900 to-slate-950 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="rounded-xl bg-violet-600/20 p-2 text-violet-300 border border-violet-500/30">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">AI Magic Builder</h2>
              <p className="text-xs text-slate-400">
                Describe any workflow in plain language — unlimited & free.
              </p>
            </div>
          </div>
          <span
            className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold border ${
              aiReady
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                : 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
            }`}
          >
            {aiReady ? `BYOK ${vault.aiProvider.toUpperCase()}` : 'Offline Smart Mode'}
          </span>
        </div>

        <textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          rows={4}
          placeholder="Example: Every 15 minutes fetch crypto prices, summarize changes with AI, and notify me on Telegram..."
          className="w-full rounded-xl border border-slate-700 bg-slate-950/90 p-3 text-xs text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none"
        />

        {error && <p className="text-xs text-rose-400">{error}</p>}

        <button
          onClick={handleGenerate}
          disabled={loading || !prompt.trim()}
          className="w-full flex items-center justify-center gap-2 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-50 py-2.5 text-xs font-semibold text-white shadow-lg shadow-violet-600/25"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Generating Workflow…
            </>
          ) : (
            <>
              <Wand2 className="w-4 h-4" />
              Build Workflow
            </>
          )}
        </button>
      </div>

      {/* Quick Prompts */}
      <div className="space-y-2">
        <span className="px-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Try a prompt
        </span>
        <div className="grid gap-2">
          {EXAMPLE_PROMPTS.map((ex) => (
            <button
              key={ex}
              onClick={() => setPrompt(ex)}
              className="text-left rounded-xl border border-slate-800 bg-slate-900/70 hover:border-violet-500/40 px-3 py-2 text-xs text-slate-300"
            >
              “{ex}”
            </button>
          ))}
        </div>
      </div>

      {/* Preview Generated Workflow */}
      {result && (
        <div className="rounded-2xl border border-emerald-500/30 bg-slate-900/95 p-4 space-y-3">
          <div>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-400">
              {result.mode === 'ai' ? 'AI Generated Workflow' : 'Offline Smart Workflow'}
            </span>
            <h3 className="mt-0.5 text-sm font-bold text-white">{result.workflow.name}</h3>
            <p className="mt-1 text-xs text-slate-400">{result.note}</p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {result.workflow.nodes.map((node, i) => (
              <React.Fragment key={node.id}>
                <span className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-[11px] font-medium text-slate-200">
                  {i + 1}. {node.title}
                </span>
                {i < result.workflow.nodes.length - 1 && (
                  <ArrowRight className="w-3 h-3 text-slate-500" />
                )}
              </React.Fragment>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              onClick={() => onSaveAndEdit(result.workflow)}
              className="rounded-xl border border-slate-700 bg-slate-800 py-2 text-xs font-semibold text-white"
            >
              Open in Builder
            </button>
            <button
              onClick={() => onSaveAndRun(result.workflow)}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2 text-xs font-semibold text-white"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Save & Run
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
