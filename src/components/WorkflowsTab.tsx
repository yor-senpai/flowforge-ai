import React, { useState } from 'react';
import {
  Clock,
  Copy,
  Download,
  FileUp,
  Layers,
  Play,
  Plus,
  Sparkles,
  Trash2,
  Workflow as WorkflowIcon
} from 'lucide-react';
import { STARTER_TEMPLATES } from '../data/templates';
import { exportWorkflowJson, importWorkflowJson } from '../storage/store';
import type { Workflow } from '../types/workflow';

interface WorkflowsTabProps {
  workflows: Workflow[];
  activeWorkflowId: string;
  runningWorkflowId: string | null;
  onSelectWorkflow: (id: string) => void;
  onRunWorkflow: (wf: Workflow) => void;
  onToggleEnabled: (id: string) => void;
  onCreateBlank: () => void;
  onImportWorkflow: (wf: Workflow) => void;
  onDeleteWorkflow: (id: string) => void;
  onOpenMagic: () => void;
}

export const WorkflowsTab: React.FC<WorkflowsTabProps> = ({
  workflows,
  activeWorkflowId,
  runningWorkflowId,
  onSelectWorkflow,
  onRunWorkflow,
  onToggleEnabled,
  onCreateBlank,
  onImportWorkflow,
  onDeleteWorkflow,
  onOpenMagic
}) => {
  const [showTemplates, setShowTemplates] = useState(false);
  const [importText, setImportText] = useState('');
  const [showImportModal, setShowImportModal] = useState(false);
  const [exportTarget, setExportTarget] = useState<Workflow | null>(null);
  const [importError, setImportError] = useState('');

  const handleImport = () => {
    try {
      const wf = importWorkflowJson(importText);
      onImportWorkflow(wf);
      setImportText('');
      setImportError('');
      setShowImportModal(false);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Invalid JSON');
    }
  };

  return (
    <div className="space-y-4 pb-24">
      {/* Open-source hero banner */}
      <div className="rounded-2xl border border-violet-500/30 bg-gradient-to-br from-violet-600/20 via-slate-900 to-cyan-500/10 p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300 border border-emerald-500/30">
              <span>MIT Open Source · 100% Free</span>
            </div>
            <h2 className="mt-2 text-lg font-bold text-white">FlowForge AI Studio</h2>
            <p className="mt-0.5 text-xs text-slate-300 leading-relaxed">
              Unlimited local workflows, BYOK AI agents, native Android intents, and background schedules — zero subscriptions.
            </p>
          </div>
          <button
            onClick={onOpenMagic}
            className="shrink-0 flex items-center gap-1.5 rounded-xl bg-violet-600 px-3 py-2 text-xs font-semibold text-white shadow-lg shadow-violet-600/25 active:scale-95 transition"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Magic AI
          </button>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <button
            onClick={onCreateBlank}
            className="flex items-center gap-1.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-100"
          >
            <Plus className="w-3.5 h-3.5 text-emerald-400" />
            New Blank Flow
          </button>
          <button
            onClick={() => setShowTemplates((v) => !v)}
            className="flex items-center gap-1.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-100"
          >
            <Layers className="w-3.5 h-3.5 text-violet-400" />
            {showTemplates ? 'Hide Templates' : 'Starter Templates'}
          </button>
          <button
            onClick={() => setShowImportModal(true)}
            className="flex items-center gap-1.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-100"
          >
            <FileUp className="w-3.5 h-3.5 text-cyan-400" />
            Import JSON
          </button>
        </div>
      </div>

      {/* Starter templates drawer */}
      {showTemplates && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Open-Source Starter Templates
            </h3>
            <span className="text-[11px] text-slate-500">Tap to clone</span>
          </div>
          <div className="grid gap-2">
            {STARTER_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                onClick={() => {
                  const cloned: Workflow = {
                    ...structuredClone(tpl),
                    id: `wf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                    createdAt: new Date().toISOString(),
                    updatedAt: new Date().toISOString()
                  };
                  onImportWorkflow(cloned);
                  setShowTemplates(false);
                }}
                className="text-left rounded-xl border border-slate-800 bg-slate-950/70 hover:border-violet-500/40 p-3 transition"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-white">{tpl.name}</span>
                  <span className="text-[11px] rounded-md bg-violet-500/15 text-violet-300 px-2 py-0.5">
                    {tpl.nodes.length} nodes
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-400">{tpl.description}</p>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Workflow Cards */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Your Workflows ({workflows.length})
          </h3>
        </div>

        {workflows.map((wf) => {
          const isRunning = runningWorkflowId === wf.id;
          const isSelected = activeWorkflowId === wf.id;
          const scheduleNode = wf.nodes.find((n) => n.kind === 'schedule_trigger');
          const interval = Number(scheduleNode?.config.intervalMinutes ?? wf.scheduleMinutes ?? 0);

          return (
            <div
              key={wf.id}
              className={`rounded-2xl border p-3.5 transition ${
                isSelected
                  ? 'border-violet-500/50 bg-slate-900/95 shadow-lg shadow-violet-950/20'
                  : 'border-slate-800 bg-slate-900/70'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <button
                  onClick={() => onSelectWorkflow(wf.id)}
                  className="text-left flex-1 min-w-0"
                >
                  <div className="flex items-center gap-2">
                    <WorkflowIcon className="w-4 h-4 text-violet-400 shrink-0" />
                    <span className="text-sm font-semibold text-white truncate">{wf.name}</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-400 line-clamp-2">{wf.description}</p>
                </button>

                <button
                  onClick={() => onToggleEnabled(wf.id)}
                  aria-label="Toggle workflow active"
                  className={`shrink-0 h-6 w-11 rounded-full p-0.5 transition ${
                    wf.enabled ? 'bg-emerald-500' : 'bg-slate-700'
                  }`}
                >
                  <span
                    className={`block h-5 w-5 rounded-full bg-white transition-transform ${
                      wf.enabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-800/80">
                <div className="flex items-center gap-2 text-[11px] text-slate-400">
                  <span className="rounded-md bg-slate-800 px-2 py-0.5">
                    {wf.nodes.length} steps
                  </span>
                  <span>{wf.runCount} runs</span>
                  {interval > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-cyan-500/15 text-cyan-300 px-2 py-0.5">
                      <Clock className="w-3 h-3" />
                      {interval}m
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => setExportTarget(wf)}
                    title="Export JSON"
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => onDeleteWorkflow(wf.id)}
                    title="Delete workflow"
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => onSelectWorkflow(wf.id)}
                    className="rounded-xl border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => onRunWorkflow(wf)}
                    disabled={isRunning}
                    className="flex items-center gap-1 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    {isRunning ? 'Running…' : 'Run'}
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Import JSON Modal */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-4 space-y-3">
            <h3 className="text-sm font-bold text-white">Import Workflow JSON</h3>
            <textarea
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              rows={7}
              placeholder='Paste FlowForge workflow JSON here...'
              className="w-full rounded-xl border border-slate-700 bg-slate-950 p-2.5 text-xs font-mono text-slate-200 focus:border-violet-500 focus:outline-none"
            />
            {importError && <p className="text-xs text-rose-400">{importError}</p>}
            <div className="flex justify-end gap-2">
              <button
                onClick={() => {
                  setShowImportModal(false);
                  setImportError('');
                }}
                className="rounded-xl bg-slate-800 px-3 py-2 text-xs text-slate-300"
              >
                Cancel
              </button>
              <button
                onClick={handleImport}
                className="rounded-xl bg-violet-600 px-3.5 py-2 text-xs font-semibold text-white"
              >
                Import Workflow
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Export JSON Modal */}
      {exportTarget && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Export: {exportTarget.name}</h3>
              <button
                onClick={() => navigator.clipboard?.writeText(exportWorkflowJson(exportTarget))}
                className="flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-xs text-cyan-300"
              >
                <Copy className="w-3 h-3" />
                Copy
              </button>
            </div>
            <pre className="max-h-64 overflow-auto rounded-xl border border-slate-800 bg-slate-950 p-2.5 text-[11px] font-mono text-slate-300">
              {exportWorkflowJson(exportTarget)}
            </pre>
            <div className="flex justify-end">
              <button
                onClick={() => setExportTarget(null)}
                className="rounded-xl bg-slate-800 px-3.5 py-2 text-xs text-slate-200"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
