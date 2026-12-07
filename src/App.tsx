import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Blocks,
  KeyRound,
  Layers,
  Sparkles,
  Zap
} from 'lucide-react';
import { BuilderTab } from './components/BuilderTab';
import { LogsTab } from './components/LogsTab';
import { MagicTab } from './components/MagicTab';
import { VaultTab } from './components/VaultTab';
import { WorkflowsTab } from './components/WorkflowsTab';
import { runWorkflow } from './engine/runner';
import {
  isNativeAndroid,
  nativeConsumePendingTrigger,
  nativeScheduleWorkflow
} from './native/bridge';
import {
  loadRuns,
  loadVault,
  loadWorkflows,
  saveRuns,
  saveVault,
  saveWorkflows
} from './storage/store';
import type {
  ExecutionRun,
  TriggerSource,
  VaultSettings,
  Workflow
} from './types/workflow';

type AppTab = 'flows' | 'builder' | 'magic' | 'logs' | 'vault';

export function App() {
  const [tab, setTab] = useState<AppTab>('flows');
  const [workflows, setWorkflows] = useState<Workflow[]>(() => loadWorkflows());
  const [activeWorkflowId, setActiveWorkflowId] = useState<string>(
    () => loadWorkflows()[0]?.id ?? ''
  );
  const [runs, setRuns] = useState<ExecutionRun[]>(() => loadRuns());
  const [vault, setVault] = useState<VaultSettings>(() => loadVault());
  const [runningWorkflowId, setRunningWorkflowId] = useState<string | null>(null);
  const [stepStates, setStepStates] = useState<Record<string, 'running' | 'success' | 'error'>>(
    {}
  );

  const activeWorkflow = useMemo(
    () => workflows.find((w) => w.id === activeWorkflowId) ?? workflows[0] ?? null,
    [workflows, activeWorkflowId]
  );

  const syncSchedule = useCallback((wf: Workflow) => {
    const scheduleNode = wf.nodes.find((n) => n.kind === 'schedule_trigger');
    const intervalMinutes = Number(scheduleNode?.config.intervalMinutes ?? wf.scheduleMinutes ?? 0);
    if (scheduleNode || wf.scheduleMinutes > 0) {
      void nativeScheduleWorkflow({
        workflowId: wf.id,
        workflowName: wf.name,
        intervalMinutes: Math.max(15, intervalMinutes || 15),
        enabled: wf.enabled
      });
    }
  }, []);

  const persistWorkflows = useCallback((next: Workflow[]) => {
    setWorkflows(next);
    saveWorkflows(next);
  }, []);

  const handleRunWorkflow = useCallback(
    async (wf: Workflow, triggerSource: TriggerSource = 'manual', initialPayload?: unknown) => {
      if (runningWorkflowId) return;
      setRunningWorkflowId(wf.id);
      setStepStates({});

      const run = await runWorkflow(wf, vault, {
        triggerSource,
        initialPayload,
        onStepUpdate: (nodeId, status) => {
          setStepStates((prev) => ({ ...prev, [nodeId]: status }));
        }
      });

      setRuns((prev) => {
        const next = [run, ...prev].slice(0, 100);
        saveRuns(next);
        return next;
      });

      setWorkflows((prev) => {
        const next = prev.map((item) =>
          item.id === wf.id
            ? { ...item, runCount: item.runCount + 1, updatedAt: new Date().toISOString() }
            : item
        );
        saveWorkflows(next);
        return next;
      });

      setRunningWorkflowId(null);
    },
    [runningWorkflowId, vault]
  );

  // Check for pending deep link or WorkManager trigger when app opens / resumes
  useEffect(() => {
    const checkPending = async () => {
      const pending = await nativeConsumePendingTrigger();
      if (!pending.hasPending || !pending.workflowId) return;
      const target = workflows.find((w) => w.id === pending.workflowId);
      if (!target) return;
      let payload: unknown = pending.payload ?? '';
      if (typeof pending.payload === 'string' && pending.payload.trim().startsWith('{')) {
        try {
          payload = JSON.parse(pending.payload);
        } catch {
          payload = { text: pending.payload };
        }
      } else if (pending.payload) {
        payload = { text: pending.payload };
      }
      await handleRunWorkflow(
        target,
        pending.source === 'schedule' ? 'schedule' : 'deeplink',
        payload
      );
      setTab('logs');
    };

    void checkPending();
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        void checkPending();
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [workflows, handleRunWorkflow]);

  const handleUpdateWorkflow = (updated: Workflow) => {
    const next = workflows.map((w) => (w.id === updated.id ? updated : w));
    persistWorkflows(next);
    syncSchedule(updated);
  };

  const handleToggleEnabled = (id: string) => {
    const next = workflows.map((w) => (w.id === id ? { ...w, enabled: !w.enabled } : w));
    persistWorkflows(next);
    const toggled = next.find((w) => w.id === id);
    if (toggled) syncSchedule(toggled);
  };

  const handleCreateBlank = () => {
    const now = new Date().toISOString();
    const blank: Workflow = {
      id: `wf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: `New Workflow ${workflows.length + 1}`,
      description: 'Custom open-source automation flow',
      enabled: true,
      scheduleMinutes: 0,
      createdAt: now,
      updatedAt: now,
      runCount: 0,
      nodes: [
        {
          id: 'n_1',
          kind: 'manual_trigger',
          title: 'Manual Trigger',
          x: 40,
          y: 80,
          config: { samplePayload: '{"text":"Hello from FlowForge AI"}' }
        },
        {
          id: 'n_2',
          kind: 'android_notify',
          title: 'Android Notification',
          x: 280,
          y: 80,
          config: { title: 'FlowForge AI', body: '{{prev.text}}' }
        }
      ],
      edges: [{ id: 'e_1', sourceId: 'n_1', targetId: 'n_2', branch: 'default' }]
    };
    persistWorkflows([blank, ...workflows]);
    setActiveWorkflowId(blank.id);
    setTab('builder');
  };

  const handleImportWorkflow = (wf: Workflow) => {
    persistWorkflows([wf, ...workflows]);
    syncSchedule(wf);
    setActiveWorkflowId(wf.id);
    setTab('builder');
  };

  const handleDeleteWorkflow = (id: string) => {
    const next = workflows.filter((w) => w.id !== id);
    persistWorkflows(next);
    if (activeWorkflowId === id) {
      setActiveWorkflowId(next[0]?.id ?? '');
    }
  };

  const handleSimulateWebhook = (workflowId: string, payloadText: string) => {
    const wf = workflows.find((w) => w.id === workflowId);
    if (!wf) return;
    let payload: unknown = { text: payloadText };
    try {
      payload = JSON.parse(payloadText);
    } catch {
      payload = { text: payloadText };
    }
    void handleRunWorkflow(wf, 'webhook', payload);
  };

  const handleUpdateVault = (next: VaultSettings) => {
    setVault(next);
    saveVault(next);
  };

  const navItems: Array<{ id: AppTab; label: string; icon: React.ReactNode }> = [
    { id: 'flows', label: 'Flows', icon: <Layers className="w-4 h-4" /> },
    { id: 'builder', label: 'Builder', icon: <Blocks className="w-4 h-4" /> },
    { id: 'magic', label: 'Magic AI', icon: <Sparkles className="w-4 h-4" /> },
    { id: 'logs', label: 'Logs', icon: <Activity className="w-4 h-4" /> },
    { id: 'vault', label: 'Vault', icon: <KeyRound className="w-4 h-4" /> }
  ];

  return (
    <div className="min-h-screen bg-[#0B0F1A] text-slate-100 flex flex-col">
      {/* Sticky Header */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#0B0F1A]/90 backdrop-blur-md safe-top">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-cyan-500 text-white shadow-md shadow-violet-600/30">
              <Zap className="w-4 h-4 fill-current" />
            </div>
            <div>
              <h1 className="text-sm font-bold tracking-tight text-white leading-none">
                FlowForge AI
              </h1>
              <span className="text-[10px] text-emerald-400 font-medium">
                {isNativeAndroid() ? 'Android Native Bridge' : 'Open-Source Edition'} · Free
              </span>
            </div>
          </div>

          <span className="rounded-full border border-slate-800 bg-slate-900 px-2.5 py-1 text-[10px] font-semibold text-slate-300">
            v1.0.0 · MIT
          </span>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-2xl flex-1 px-3.5 pt-3.5">
        {tab === 'flows' && (
          <WorkflowsTab
            workflows={workflows}
            activeWorkflowId={activeWorkflowId}
            runningWorkflowId={runningWorkflowId}
            onSelectWorkflow={(id) => {
              setActiveWorkflowId(id);
              setTab('builder');
            }}
            onRunWorkflow={(wf) => {
              void handleRunWorkflow(wf, 'manual');
            }}
            onToggleEnabled={handleToggleEnabled}
            onCreateBlank={handleCreateBlank}
            onImportWorkflow={handleImportWorkflow}
            onDeleteWorkflow={handleDeleteWorkflow}
            onOpenMagic={() => setTab('magic')}
          />
        )}

        {tab === 'builder' && activeWorkflow && (
          <BuilderTab
            workflow={activeWorkflow}
            stepStates={stepStates}
            isRunning={runningWorkflowId === activeWorkflow.id}
            lastRun={runs[0] ?? null}
            onUpdateWorkflow={handleUpdateWorkflow}
            onRunWorkflow={(wf) => {
              void handleRunWorkflow(wf, 'manual');
            }}
          />
        )}

        {tab === 'builder' && !activeWorkflow && (
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 text-center space-y-3">
            <p className="text-sm text-slate-300">No workflow selected yet.</p>
            <button
              onClick={handleCreateBlank}
              className="rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white"
            >
              Create New Workflow
            </button>
          </div>
        )}

        {tab === 'magic' && (
          <MagicTab
            vault={vault}
            onSaveAndEdit={(wf) => {
              handleImportWorkflow(wf);
            }}
            onSaveAndRun={(wf) => {
              handleImportWorkflow(wf);
              void handleRunWorkflow(wf, 'manual');
              setTab('logs');
            }}
          />
        )}

        {tab === 'logs' && (
          <LogsTab
            runs={runs}
            workflows={workflows}
            onClearRuns={() => {
              setRuns([]);
              saveRuns([]);
            }}
            onSimulateWebhook={handleSimulateWebhook}
          />
        )}

        {tab === 'vault' && <VaultTab vault={vault} onUpdateVault={handleUpdateVault} />}
      </main>

      {/* Bottom Tab Navigation */}
      <nav className="fixed bottom-0 inset-x-0 z-40 border-t border-slate-800/90 bg-[#0B0F1A]/95 backdrop-blur-md safe-bottom">
        <div className="mx-auto grid max-w-2xl grid-cols-5">
          {navItems.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`flex flex-col items-center justify-center gap-1 py-2.5 text-[10px] font-semibold transition ${
                  active ? 'text-violet-400' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

export default App;
