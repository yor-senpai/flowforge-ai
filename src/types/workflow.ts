export type NodeCategory = 'trigger' | 'ai' | 'network' | 'logic' | 'integration' | 'android';

export type NodeKind =
  | 'manual_trigger'
  | 'schedule_trigger'
  | 'webhook_trigger'
  | 'ai_prompt'
  | 'http_request'
  | 'condition'
  | 'transform'
  | 'delay'
  | 'telegram_send'
  | 'discord_webhook'
  | 'google_sheets'
  | 'android_intent'
  | 'android_notify';

export type BranchType = 'default' | 'true' | 'false';

export interface WorkflowNode {
  id: string;
  kind: NodeKind;
  title: string;
  x: number;
  y: number;
  config: Record<string, string | number | boolean>;
}

export interface WorkflowEdge {
  id: string;
  sourceId: string;
  targetId: string;
  branch: BranchType;
}

export interface Workflow {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  scheduleMinutes: number;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  createdAt: string;
  updatedAt: string;
  runCount: number;
}

export type StepStatus = 'success' | 'error' | 'skipped';

export interface ExecutionStepLog {
  nodeId: string;
  nodeTitle: string;
  kind: NodeKind;
  status: StepStatus;
  durationMs: number;
  inputPreview: string;
  output: unknown;
  error?: string;
}

export type TriggerSource = 'manual' | 'schedule' | 'webhook' | 'deeplink';

export interface ExecutionRun {
  id: string;
  workflowId: string;
  workflowName: string;
  triggerSource: TriggerSource;
  status: 'success' | 'error';
  startedAt: string;
  durationMs: number;
  steps: ExecutionStepLog[];
  finalOutput: unknown;
}

export type AiProvider = 'gemini' | 'openai' | 'custom';

export interface VaultSettings {
  aiProvider: AiProvider;
  geminiApiKey: string;
  geminiModel: string;
  openaiApiKey: string;
  openaiModel: string;
  customBaseUrl: string;
  customApiKey: string;
  customModel: string;
  telegramBotToken: string;
  telegramDefaultChatId: string;
  discordDefaultWebhook: string;
  googleSheetsWebhookUrl: string;
}

export interface NodeFieldSchema {
  key: string;
  label: string;
  type: 'text' | 'textarea' | 'number' | 'select' | 'boolean';
  placeholder?: string;
  options?: { value: string; label: string }[];
  supportsTemplates?: boolean;
  hint?: string;
}

export interface NodeCatalogEntry {
  kind: NodeKind;
  category: NodeCategory;
  label: string;
  shortDesc: string;
  defaultConfig: Record<string, string | number | boolean>;
  fields: NodeFieldSchema[];
}
