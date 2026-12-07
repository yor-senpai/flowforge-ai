import { STARTER_TEMPLATES } from '../data/templates';
import type { ExecutionRun, VaultSettings, Workflow } from '../types/workflow';

const KEYS = {
  workflows: 'flowforge.workflows.v1',
  runs: 'flowforge.runs.v1',
  vault: 'flowforge.vault.v1'
};

export const DEFAULT_VAULT: VaultSettings = {
  aiProvider: 'gemini',
  geminiApiKey: '',
  geminiModel: 'gemini-2.5-flash',
  openaiApiKey: '',
  openaiModel: 'gpt-4o-mini',
  customBaseUrl: '',
  customApiKey: '',
  customModel: 'llama-3.3-70b-versatile',
  telegramBotToken: '',
  telegramDefaultChatId: '',
  discordDefaultWebhook: '',
  googleSheetsWebhookUrl: ''
};

export function loadWorkflows(): Workflow[] {
  try {
    const raw = localStorage.getItem(KEYS.workflows);
    if (!raw) {
      const seeded = STARTER_TEMPLATES.slice(0, 3).map((w) => structuredClone(w));
      saveWorkflows(seeded);
      return seeded;
    }
    const parsed = JSON.parse(raw) as Workflow[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return STARTER_TEMPLATES.slice(0, 2).map((w) => structuredClone(w));
  }
}

export function saveWorkflows(workflows: Workflow[]): void {
  try {
    localStorage.setItem(KEYS.workflows, JSON.stringify(workflows));
  } catch {
    // Ignore storage quota issues in restricted browsers
  }
}

export function loadRuns(): ExecutionRun[] {
  try {
    const raw = localStorage.getItem(KEYS.runs);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ExecutionRun[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveRuns(runs: ExecutionRun[]): void {
  try {
    localStorage.setItem(KEYS.runs, JSON.stringify(runs.slice(0, 100)));
  } catch {
    // Ignore storage quota issues
  }
}

export function loadVault(): VaultSettings {
  try {
    const raw = localStorage.getItem(KEYS.vault);
    if (!raw) return { ...DEFAULT_VAULT };
    return { ...DEFAULT_VAULT, ...(JSON.parse(raw) as Partial<VaultSettings>) };
  } catch {
    return { ...DEFAULT_VAULT };
  }
}

export function saveVault(vault: VaultSettings): void {
  try {
    localStorage.setItem(KEYS.vault, JSON.stringify(vault));
  } catch {
    // Ignore storage quota issues
  }
}

export function exportWorkflowJson(workflow: Workflow): string {
  return JSON.stringify(workflow, null, 2);
}

export function importWorkflowJson(raw: string): Workflow {
  const parsed = JSON.parse(raw) as Partial<Workflow>;
  if (!parsed || !Array.isArray(parsed.nodes) || parsed.nodes.length === 0) {
    throw new Error('Invalid workflow JSON: missing nodes array.');
  }
  const now = new Date().toISOString();
  return {
    id: `wf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: parsed.name || 'Imported Workflow',
    description: parsed.description || 'Imported JSON workflow',
    enabled: parsed.enabled ?? true,
    scheduleMinutes: Number(parsed.scheduleMinutes ?? 0),
    nodes: parsed.nodes,
    edges: Array.isArray(parsed.edges) ? parsed.edges : [],
    createdAt: now,
    updatedAt: now,
    runCount: 0
  };
}
