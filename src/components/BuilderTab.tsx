import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Columns3,
  Link2,
  Loader2,
  Play,
  Plus,
  Rows3,
  SlidersHorizontal,
  Trash2,
  X,
  XCircle,
  ZoomIn,
  ZoomOut
} from 'lucide-react';
import { CATEGORY_META, NODE_CATALOG, getCatalogEntry } from '../data/nodeCatalog';
import type {
  BranchType,
  ExecutionRun,
  NodeKind,
  Workflow,
  WorkflowEdge,
  WorkflowNode
} from '../types/workflow';
import { NodeIcon } from './NodeIcon';

interface BuilderTabProps {
  workflow: Workflow;
  stepStates: Record<string, 'running' | 'success' | 'error'>;
  isRunning: boolean;
  lastRun: ExecutionRun | null;
  onUpdateWorkflow: (updated: Workflow) => void;
  onRunWorkflow: (wf: Workflow) => void;
}

const TEMPLATE_CHIPS = [
  '{{prev.text}}',
  '{{trigger.payload}}',
  '{{now.date}}',
  '{{now.iso}}'
];

export const BuilderTab: React.FC<BuilderTabProps> = ({
  workflow,
  stepStates,
  isRunning,
  lastRun,
  onUpdateWorkflow,
  onRunWorkflow
}) => {
  const [layoutMode, setLayoutMode] = useState<'vertical' | 'canvas'>('vertical');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [showAddPicker, setShowAddPicker] = useState(false);
  const [connectAfterNodeId, setConnectAfterNodeId] = useState<string | null>(null);
  const [connectBranch, setConnectBranch] = useState<BranchType>('default');

  // Canvas pan/zoom + node drag state
  const [pan, setPan] = useState({ x: 16, y: 24 });
  const [zoom, setZoom] = useState(0.92);
  const dragRef = useRef<
    | { type: 'pan'; startX: number; startY: number; origX: number; origY: number }
    | { type: 'node'; nodeId: string; startX: number; startY: number; origX: number; origY: number }
    | null
  >(null);

  const selectedNode = useMemo(
    () => workflow.nodes.find((n) => n.id === selectedNodeId) ?? null,
    [workflow.nodes, selectedNodeId]
  );

  const updateMeta = (patch: Partial<Workflow>) => {
    onUpdateWorkflow({
      ...workflow,
      ...patch,
      updatedAt: new Date().toISOString()
    });
  };

  const addNode = (kind: NodeKind) => {
    const entry = getCatalogEntry(kind);
    const id = `n_${Date.now().toString(36).slice(-4)}_${Math.random().toString(36).slice(2, 4)}`;
    const anchor =
      workflow.nodes.find((n) => n.id === connectAfterNodeId) ??
      workflow.nodes[workflow.nodes.length - 1];

    const newNode: WorkflowNode = {
      id,
      kind,
      title: entry.label,
      x: anchor ? anchor.x + 240 : 40,
      y: anchor ? anchor.y + (connectBranch === 'false' ? 140 : 0) : 80,
      config: { ...entry.defaultConfig }
    };

    const nextEdges = [...workflow.edges];
    if (anchor) {
      nextEdges.push({
        id: `e_${Date.now().toString(36)}`,
        sourceId: anchor.id,
        targetId: newNode.id,
        branch: connectBranch
      });
    }

    onUpdateWorkflow({
      ...workflow,
      nodes: [...workflow.nodes, newNode],
      edges: nextEdges,
      updatedAt: new Date().toISOString()
    });
    setShowAddPicker(false);
    setConnectAfterNodeId(null);
    setConnectBranch('default');
    setSelectedNodeId(newNode.id);
  };

  const updateNode = (nodeId: string, patch: Partial<WorkflowNode>) => {
    onUpdateWorkflow({
      ...workflow,
      nodes: workflow.nodes.map((n) => (n.id === nodeId ? { ...n, ...patch } : n)),
      updatedAt: new Date().toISOString()
    });
  };

  const updateNodeConfig = (nodeId: string, key: string, value: string | number | boolean) => {
    const target = workflow.nodes.find((n) => n.id === nodeId);
    if (!target) return;
    const nextConfig = { ...target.config, [key]: value };
    const nextSchedule =
      target.kind === 'schedule_trigger' && key === 'intervalMinutes'
        ? Number(value) || 15
        : workflow.scheduleMinutes;

    onUpdateWorkflow({
      ...workflow,
      scheduleMinutes: nextSchedule,
      nodes: workflow.nodes.map((n) => (n.id === nodeId ? { ...n, config: nextConfig } : n)),
      updatedAt: new Date().toISOString()
    });
  };

  const deleteNode = (nodeId: string) => {
    if (workflow.nodes.length <= 1) return;
    onUpdateWorkflow({
      ...workflow,
      nodes: workflow.nodes.filter((n) => n.id !== nodeId),
      edges: workflow.edges.filter((e) => e.sourceId !== nodeId && e.targetId !== nodeId),
      updatedAt: new Date().toISOString()
    });
    if (selectedNodeId === nodeId) setSelectedNodeId(null);
  };

  const moveNodeOrder = (index: number, delta: -1 | 1) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= workflow.nodes.length) return;
    const reordered = [...workflow.nodes];
    const [item] = reordered.splice(index, 1);
    reordered.splice(nextIdx, 0, item);
    // Rewire linear chain when in simple sequential flows if no branching
    const hasBranching = workflow.edges.some((e) => e.branch !== 'default');
    const nextEdges: WorkflowEdge[] = hasBranching
      ? workflow.edges
      : reordered.slice(0, -1).map((n, i) => ({
          id: `e_${i + 1}`,
          sourceId: n.id,
          targetId: reordered[i + 1].id,
          branch: 'default'
        }));
    onUpdateWorkflow({
      ...workflow,
      nodes: reordered,
      edges: nextEdges,
      updatedAt: new Date().toISOString()
    });
  };

  const setOutgoingTarget = (sourceId: string, branch: BranchType, targetId: string) => {
    const filtered = workflow.edges.filter(
      (e) => !(e.sourceId === sourceId && e.branch === branch)
    );
    if (targetId) {
      filtered.push({
        id: `e_${Date.now().toString(36)}_${branch}`,
        sourceId,
        targetId,
        branch
      });
    }
    onUpdateWorkflow({
      ...workflow,
      edges: filtered,
      updatedAt: new Date().toISOString()
    });
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    dragRef.current = {
      type: 'pan',
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y
    };
  };

  const handleNodePointerDown = (e: React.PointerEvent<HTMLDivElement>, node: WorkflowNode) => {
    e.stopPropagation();
    dragRef.current = {
      type: 'node',
      nodeId: node.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: node.x,
      origY: node.y
    };
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    if (drag.type === 'pan') {
      setPan({
        x: drag.origX + (e.clientX - drag.startX),
        y: drag.origY + (e.clientY - drag.startY)
      });
    } else {
      const dx = (e.clientX - drag.startX) / zoom;
      const dy = (e.clientY - drag.startY) / zoom;
      updateNode(drag.nodeId, {
        x: Math.max(0, Math.round(drag.origX + dx)),
        y: Math.max(0, Math.round(drag.origY + dy))
      });
    }
  };

  const handleCanvasPointerUp = () => {
    dragRef.current = null;
  };

  const renderStatusBadge = (nodeId: string) => {
    const st = stepStates[nodeId];
    if (st === 'running') {
      return <Loader2 className="w-4 h-4 text-violet-400 animate-spin" />;
    }
    if (st === 'success') {
      return <CheckCircle2 className="w-4 h-4 text-emerald-400" />;
    }
    if (st === 'error') {
      return <XCircle className="w-4 h-4 text-rose-400" />;
    }
    return null;
  };

  return (
    <div className="space-y-3 pb-24">
      {/* Top Toolbar */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-3 space-y-2.5">
        <div className="flex items-center gap-2">
          <input
            value={workflow.name}
            onChange={(e) => updateMeta({ name: e.target.value })}
            aria-label="Workflow name"
            className="flex-1 min-w-0 bg-transparent text-sm font-bold text-white border-b border-transparent focus:border-violet-500 focus:outline-none pb-0.5"
          />
          <button
            onClick={() => onRunWorkflow(workflow)}
            disabled={isRunning}
            className="shrink-0 flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 px-3 py-1.5 text-xs font-semibold text-white shadow-md shadow-emerald-950/30"
          >
            {isRunning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5 fill-current" />}
            {isRunning ? 'Running' : 'Test Run'}
          </button>
        </div>

        <div className="flex items-center justify-between gap-2">
          {/* Vertical vs Horizontal Canvas toggle */}
          <div className="inline-flex rounded-xl bg-slate-950 p-0.5 border border-slate-800">
            <button
              onClick={() => setLayoutMode('vertical')}
              className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                layoutMode === 'vertical'
                  ? 'bg-violet-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Rows3 className="w-3.5 h-3.5" />
              Vertical
            </button>
            <button
              onClick={() => setLayoutMode('canvas')}
              className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                layoutMode === 'canvas'
                  ? 'bg-violet-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Columns3 className="w-3.5 h-3.5" />
              Canvas
            </button>
          </div>

          <button
            onClick={() => {
              setConnectAfterNodeId(workflow.nodes[workflow.nodes.length - 1]?.id ?? null);
              setConnectBranch('default');
              setShowAddPicker(true);
            }}
            className="flex items-center gap-1 rounded-xl border border-violet-500/40 bg-violet-500/15 px-3 py-1.5 text-xs font-semibold text-violet-200"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Node
          </button>
        </div>
      </div>

      {/* Latest Run Output Strip */}
      {lastRun && lastRun.workflowId === workflow.id && (
        <div
          className={`rounded-xl border px-3 py-2 text-xs ${
            lastRun.status === 'success'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
              : 'border-rose-500/30 bg-rose-500/10 text-rose-200'
          }`}
        >
          <div className="flex items-center justify-between font-semibold">
            <span>
              Last run: {lastRun.status.toUpperCase()} ({lastRun.steps.length} steps ·{' '}
              {lastRun.durationMs}ms)
            </span>
          </div>
          <p className="mt-1 text-[11px] opacity-90 line-clamp-2 font-mono">
            {typeof lastRun.finalOutput === 'string'
              ? lastRun.finalOutput
              : JSON.stringify(lastRun.finalOutput)}
          </p>
        </div>
      )}

      {/* VERTICAL MOBILE STACK VIEW */}
      {layoutMode === 'vertical' ? (
        <div className="space-y-2">
          {workflow.nodes.map((node, idx) => {
            const meta = getCatalogEntry(node.kind);
            const cat = CATEGORY_META[meta.category];
            const outgoing = workflow.edges.filter((e) => e.sourceId === node.id);

            return (
              <React.Fragment key={node.id}>
                <div
                  className={`rounded-2xl border bg-slate-900/90 p-3.5 transition ${
                    selectedNodeId === node.id ? 'border-violet-500 ring-1 ring-violet-500/40' : cat.borderClass
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      onClick={() => setSelectedNodeId(node.id)}
                      className="flex items-start gap-2.5 text-left flex-1 min-w-0"
                    >
                      <div className={`mt-0.5 rounded-xl border p-2 ${cat.badgeClass}`}>
                        <NodeIcon kind={node.kind} className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                            {idx + 1}. {cat.label}
                          </span>
                          {renderStatusBadge(node.id)}
                        </div>
                        <h4 className="text-sm font-semibold text-white truncate">{node.title}</h4>
                        <p className="text-[11px] text-slate-400 truncate">{meta.shortDesc}</p>
                      </div>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => moveNodeOrder(idx, -1)}
                        disabled={idx === 0}
                        className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 disabled:opacity-30"
                        title="Move up"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => moveNodeOrder(idx, 1)}
                        disabled={idx === workflow.nodes.length - 1}
                        className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 disabled:opacity-30"
                        title="Move down"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => setSelectedNodeId(node.id)}
                        className="rounded-lg bg-slate-800 p-1.5 text-slate-200"
                        title="Configure node"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Branch badges */}
                  {outgoing.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-slate-800/80 pt-2">
                      {outgoing.map((edge) => {
                        const target = workflow.nodes.find((n) => n.id === edge.targetId);
                        return (
                          <span
                            key={edge.id}
                            className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-medium ${
                              edge.branch === 'true'
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : edge.branch === 'false'
                                  ? 'bg-rose-500/15 text-rose-300'
                                  : 'bg-slate-800 text-slate-300'
                            }`}
                          >
                            <Link2 className="w-2.5 h-2.5" />
                            {edge.branch !== 'default' ? `${edge.branch.toUpperCase()} → ` : 'Next → '}
                            {target?.title ?? edge.targetId}
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Connector & inline add */}
                <div className="flex items-center justify-center">
                  <button
                    onClick={() => {
                      setConnectAfterNodeId(node.id);
                      setConnectBranch(node.kind === 'condition' ? 'true' : 'default');
                      setShowAddPicker(true);
                    }}
                    className="inline-flex items-center gap-1 rounded-full border border-slate-800 bg-slate-900/90 px-2.5 py-0.5 text-[11px] text-slate-400 hover:border-violet-500/50 hover:text-violet-300"
                  >
                    <Plus className="w-3 h-3" />
                    Add step after
                  </button>
                </div>
              </React.Fragment>
            );
          })}
        </div>
      ) : (
        /* HORIZONTAL 2D PAN/ZOOM NODE GRAPH CANVAS */
        <div className="relative h-[430px] overflow-hidden rounded-2xl border border-slate-800 bg-[#070A12] canvas-grid">
          <div className="absolute right-2.5 top-2.5 z-20 flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-900/90 p-1">
            <button
              onClick={() => setZoom((z) => Math.max(0.55, +(z - 0.12).toFixed(2)))}
              className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800"
              title="Zoom out"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="px-1.5 text-[11px] font-mono text-slate-300">
              {Math.round(zoom * 100)}%
            </span>
            <button
              onClick={() => setZoom((z) => Math.min(1.4, +(z + 0.12).toFixed(2)))}
              className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800"
              title="Zoom in"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>

          <div
            onPointerDown={handleCanvasPointerDown}
            onPointerMove={handleCanvasPointerMove}
            onPointerUp={handleCanvasPointerUp}
            onPointerCancel={handleCanvasPointerUp}
            className="h-full w-full touch-none select-none cursor-grab active:cursor-grabbing"
          >
            <div
              style={{
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                transformOrigin: '0 0'
              }}
              className="relative h-[1200px] w-[2000px]"
            >
              {/* SVG Edges */}
              <svg className="pointer-events-none absolute inset-0 h-full w-full">
                {workflow.edges.map((edge) => {
                  const src = workflow.nodes.find((n) => n.id === edge.sourceId);
                  const dst = workflow.nodes.find((n) => n.id === edge.targetId);
                  if (!src || !dst) return null;
                  const x1 = src.x + 190;
                  const y1 = src.y + 42;
                  const x2 = dst.x;
                  const y2 = dst.y + 42;
                  const cx = (x1 + x2) / 2;
                  const stroke =
                    edge.branch === 'true'
                      ? '#10b981'
                      : edge.branch === 'false'
                        ? '#f43f5e'
                        : '#8b5cf6';
                  return (
                    <g key={edge.id}>
                      <path
                        d={`M ${x1} ${y1} C ${cx} ${y1}, ${cx} ${y2}, ${x2} ${y2}`}
                        fill="none"
                        stroke={stroke}
                        strokeWidth={2.5}
                        strokeOpacity={0.85}
                      />
                      {edge.branch !== 'default' && (
                        <text
                          x={cx}
                          y={(y1 + y2) / 2 - 6}
                          fill={stroke}
                          fontSize="11"
                          fontWeight="bold"
                          textAnchor="middle"
                        >
                          {edge.branch.toUpperCase()}
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>

              {/* Draggable Nodes */}
              {workflow.nodes.map((node) => {
                const meta = getCatalogEntry(node.kind);
                const cat = CATEGORY_META[meta.category];
                return (
                  <div
                    key={node.id}
                    onPointerDown={(e) => handleNodePointerDown(e, node)}
                    onClick={() => setSelectedNodeId(node.id)}
                    style={{ left: node.x, top: node.y, width: 190 }}
                    className={`absolute rounded-2xl border bg-slate-900/95 p-2.5 shadow-xl touch-none ${
                      selectedNodeId === node.id
                        ? 'border-violet-400 ring-2 ring-violet-500/40'
                        : cat.borderClass
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${cat.badgeClass}`}>
                        <NodeIcon kind={node.kind} className="w-3 h-3" />
                        {cat.label}
                      </span>
                      {renderStatusBadge(node.id)}
                    </div>
                    <div className="mt-1.5 text-xs font-bold text-white truncate">{node.title}</div>
                    <div className="mt-0.5 text-[10px] text-slate-400 truncate">{meta.label}</div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="pointer-events-none absolute bottom-2 left-3 text-[10px] text-slate-500">
            Drag background to pan · Drag nodes to arrange · Tap node to edit
          </div>
        </div>
      )}

      {/* ADD NODE PICKER MODAL */}
      {showAddPicker && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-3">
          <div className="max-h-[82vh] w-full max-w-md overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-white">Add Workflow Node</h3>
                <p className="text-[11px] text-slate-400">All 13 node types unlocked & free</p>
              </div>
              <button
                onClick={() => setShowAddPicker(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {connectAfterNodeId &&
              workflow.nodes.find((n) => n.id === connectAfterNodeId)?.kind === 'condition' && (
                <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-2 text-xs">
                  <span className="text-amber-200">Branch:</span>
                  {(['true', 'false'] as BranchType[]).map((b) => (
                    <button
                      key={b}
                      onClick={() => setConnectBranch(b)}
                      className={`rounded-lg px-2.5 py-1 font-semibold uppercase ${
                        connectBranch === b
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {b}
                    </button>
                  ))}
                </div>
              )}

            <div className="grid gap-2">
              {NODE_CATALOG.map((entry) => {
                const cat = CATEGORY_META[entry.category];
                return (
                  <button
                    key={entry.kind}
                    onClick={() => addNode(entry.kind)}
                    className="flex items-center gap-3 rounded-xl border border-slate-800 bg-slate-950/70 hover:border-violet-500/50 p-2.5 text-left transition"
                  >
                    <div className={`rounded-xl border p-2 ${cat.badgeClass}`}>
                      <NodeIcon kind={entry.kind} className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-white">{entry.label}</span>
                        <span className="text-[10px] text-slate-500">{cat.label}</span>
                      </div>
                      <p className="text-[11px] text-slate-400 truncate">{entry.shortDesc}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* NODE INSPECTOR DRAWER */}
      {selectedNode && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-3">
          <div className="max-h-[86vh] w-full max-w-md overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className={`rounded-lg border p-1.5 ${
                    CATEGORY_META[getCatalogEntry(selectedNode.kind).category].badgeClass
                  }`}
                >
                  <NodeIcon kind={selectedNode.kind} className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-white">Configure Step</h3>
                  <p className="text-[11px] text-slate-400">
                    {getCatalogEntry(selectedNode.kind).label}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                {workflow.nodes.length > 1 && (
                  <button
                    onClick={() => deleteNode(selectedNode.id)}
                    className="rounded-lg p-1.5 text-rose-400 hover:bg-rose-500/15"
                    title="Delete node"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
                <button
                  onClick={() => setSelectedNodeId(null)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                Step Title
              </label>
              <input
                value={selectedNode.title}
                onChange={(e) => updateNode(selectedNode.id, { title: e.target.value })}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-violet-500 focus:outline-none"
              />
            </div>

            {/* Template Variable Chips */}
            <div className="space-y-1">
              <span className="text-[10px] uppercase tracking-wider text-slate-400">
                Data Variables (tap to copy)
              </span>
              <div className="flex flex-wrap gap-1.5">
                {TEMPLATE_CHIPS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => navigator.clipboard?.writeText(chip)}
                    className="rounded-lg border border-violet-500/30 bg-violet-500/10 px-2 py-0.5 text-[11px] font-mono text-violet-200 active:scale-95"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </div>

            {/* Dynamic Node Fields */}
            {getCatalogEntry(selectedNode.kind).fields.map((field) => {
              const val = selectedNode.config[field.key] ?? '';
              return (
                <div key={field.key}>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    {field.label}
                  </label>
                  {field.type === 'select' ? (
                    <select
                      value={String(val)}
                      onChange={(e) => updateNodeConfig(selectedNode.id, field.key, e.target.value)}
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-violet-500 focus:outline-none"
                    >
                      {field.options?.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  ) : field.type === 'textarea' ? (
                    <textarea
                      rows={3}
                      value={String(val)}
                      placeholder={field.placeholder}
                      onChange={(e) => updateNodeConfig(selectedNode.id, field.key, e.target.value)}
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-mono text-slate-100 focus:border-violet-500 focus:outline-none"
                    />
                  ) : field.type === 'boolean' ? (
                    <label className="inline-flex items-center gap-2 text-xs text-slate-200">
                      <input
                        type="checkbox"
                        checked={Boolean(val)}
                        onChange={(e) =>
                          updateNodeConfig(selectedNode.id, field.key, e.target.checked)
                        }
                        className="rounded border-slate-600 bg-slate-950 text-violet-600"
                      />
                      Enable
                    </label>
                  ) : (
                    <input
                      type={field.type === 'number' ? 'number' : 'text'}
                      value={String(val)}
                      placeholder={field.placeholder}
                      onChange={(e) =>
                        updateNodeConfig(
                          selectedNode.id,
                          field.key,
                          field.type === 'number' ? Number(e.target.value) : e.target.value
                        )
                      }
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-violet-500 focus:outline-none"
                    />
                  )}
                </div>
              );
            })}

            {/* Outgoing Edge Routing */}
            <div className="border-t border-slate-800 pt-3 space-y-2">
              <span className="block text-[11px] font-semibold text-slate-300">
                Next Step Routing
              </span>
              {(selectedNode.kind === 'condition'
                ? (['true', 'false'] as BranchType[])
                : (['default'] as BranchType[])
              ).map((branch) => {
                const currentTarget =
                  workflow.edges.find(
                    (e) => e.sourceId === selectedNode.id && e.branch === branch
                  )?.targetId ?? '';
                return (
                  <div key={branch} className="flex items-center gap-2">
                    <span className="w-16 text-[11px] font-semibold uppercase text-slate-400">
                      {branch === 'default' ? 'Next' : branch}
                    </span>
                    <select
                      value={currentTarget}
                      onChange={(e) => setOutgoingTarget(selectedNode.id, branch, e.target.value)}
                      className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                    >
                      <option value="">(End workflow)</option>
                      {workflow.nodes
                        .filter((n) => n.id !== selectedNode.id)
                        .map((n) => (
                          <option key={n.id} value={n.id}>
                            {n.title}
                          </option>
                        ))}
                    </select>
                  </div>
                );
              })}
            </div>

            <button
              onClick={() => setSelectedNodeId(null)}
              className="w-full rounded-xl bg-violet-600 py-2.5 text-xs font-semibold text-white"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
