import React, { useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Play,
  Trash2,
  Webhook,
  XCircle
} from 'lucide-react';
import type { ExecutionRun, Workflow } from '../types/workflow';

interface LogsTabProps {
  runs: ExecutionRun[];
  workflows: Workflow[];
  onClearRuns: () => void;
  onSimulateWebhook: (workflowId: string, payloadText: string) => void;
}

export const LogsTab: React.FC<LogsTabProps> = ({
  runs,
  workflows,
  onClearRuns,
  onSimulateWebhook
}) => {
  const [expandedRunId, setExpandedRunId] = useState<string | null>(runs[0]?.id ?? null);
  const [selectedWfId, setSelectedWfId] = useState<string>(workflows[0]?.id ?? '');
  const [webhookPayload, setWebhookPayload] = useState(
    '{"event":"webhook","text":"ERROR: Sample webhook alert payload"}'
  );

  const targetWfId = workflows.some((w) => w.id === selectedWfId)
    ? selectedWfId
    : workflows[0]?.id ?? '';
  const deepLinkUri = targetWfId
    ? `flowforge://run/${targetWfId}?text=${encodeURIComponent('Triggered from deep link')}`
    : '';

  return (
    <div className="space-y-4 pb-24">
      {/* Deep Link & Webhook Simulator */}
      <div className="rounded-2xl border border-cyan-500/30 bg-slate-900/90 p-3.5 space-y-2.5">
        <div className="flex items-center gap-2">
          <Webhook className="w-4 h-4 text-cyan-400" />
          <h2 className="text-sm font-bold text-white">Webhook & Deep Link Trigger</h2>
        </div>

        <p className="text-[11px] text-slate-400">
          Trigger any workflow via Android deep link URI or test a webhook JSON payload directly:
        </p>

        <select
          value={targetWfId}
          onChange={(e) => setSelectedWfId(e.target.value)}
          className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
        >
          {workflows.map((wf) => (
            <option key={wf.id} value={wf.id}>
              {wf.name}
            </option>
          ))}
        </select>

        {deepLinkUri && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950 px-2.5 py-2">
            <code className="text-[10px] font-mono text-cyan-300 truncate">{deepLinkUri}</code>
            <button
              onClick={() => navigator.clipboard?.writeText(deepLinkUri)}
              className="shrink-0 rounded-lg bg-slate-800 p-1.5 text-slate-300"
              title="Copy deep link URI"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <textarea
          rows={2}
          value={webhookPayload}
          onChange={(e) => setWebhookPayload(e.target.value)}
          className="w-full rounded-xl border border-slate-700 bg-slate-950 p-2.5 text-xs font-mono text-slate-200 focus:border-cyan-500 focus:outline-none"
        />

        <button
          disabled={!targetWfId}
          onClick={() => onSimulateWebhook(targetWfId, webhookPayload)}
          className="w-full flex items-center justify-center gap-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 py-2 text-xs font-semibold text-white"
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          Fire Test Webhook Payload
        </button>
      </div>

      {/* Execution History */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Execution Logs ({runs.length})
          </h3>
          {runs.length > 0 && (
            <button
              onClick={onClearRuns}
              className="flex items-center gap-1 text-[11px] text-rose-400 hover:text-rose-300"
            >
              <Trash2 className="w-3 h-3" />
              Clear
            </button>
          )}
        </div>

        {runs.length === 0 ? (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 text-center text-xs text-slate-400">
            No workflow runs yet. Tap <strong>Run</strong> on any workflow to see step-by-step traces here.
          </div>
        ) : (
          runs.map((run) => {
            const expanded = expandedRunId === run.id;
            return (
              <div
                key={run.id}
                className="rounded-2xl border border-slate-800 bg-slate-900/85 overflow-hidden"
              >
                <button
                  onClick={() => setExpandedRunId(expanded ? null : run.id)}
                  className="w-full flex items-center justify-between gap-2 p-3 text-left"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {run.status === 'success' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    ) : (
                      <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white truncate">
                        {run.workflowName}
                      </div>
                      <div className="flex items-center gap-2 text-[10px] text-slate-400">
                        <span className="uppercase">{run.triggerSource}</span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-0.5">
                          <Clock className="w-2.5 h-2.5" />
                          {run.durationMs}ms
                        </span>
                        <span>·</span>
                        <span>{new Date(run.startedAt).toLocaleTimeString()}</span>
                      </div>
                    </div>
                  </div>
                  {expanded ? (
                    <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                  )}
                </button>

                {expanded && (
                  <div className="border-t border-slate-800 bg-slate-950/70 p-3 space-y-2">
                    {run.steps.map((step, idx) => (
                      <div
                        key={`${step.nodeId}_${idx}`}
                        className="rounded-xl border border-slate-800 bg-slate-900/90 p-2.5 space-y-1"
                      >
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-semibold text-slate-200">
                            {idx + 1}. {step.nodeTitle}
                          </span>
                          <span
                            className={
                              step.status === 'success' ? 'text-emerald-400' : 'text-rose-400'
                            }
                          >
                            {step.status.toUpperCase()} · {step.durationMs}ms
                          </span>
                        </div>
                        {step.error ? (
                          <p className="text-[11px] font-mono text-rose-300">{step.error}</p>
                        ) : (
                          <pre className="max-h-32 overflow-auto text-[10px] font-mono text-slate-300 whitespace-pre-wrap break-all">
                            {typeof step.output === 'string'
                              ? step.output
                              : JSON.stringify(step.output, null, 2)}
                          </pre>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
