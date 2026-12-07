import {
  nativeExecuteIntent,
  nativeHttpRequest,
  nativeShowNotification
} from '../native/bridge';
import type {
  AiProvider,
  ExecutionRun,
  ExecutionStepLog,
  TriggerSource,
  VaultSettings,
  Workflow,
  WorkflowNode
} from '../types/workflow';
import { callAiProvider } from './aiClient';
import {
  type ConditionOperator,
  type TemplateContext,
  evaluateCondition,
  getByPath,
  resolveTemplateText
} from './template';

export interface RunWorkflowOptions {
  triggerSource?: TriggerSource;
  initialPayload?: unknown;
  onStepUpdate?: (nodeId: string, status: 'running' | 'success' | 'error') => void;
}

const MAX_STEPS_PER_RUN = 50;

function makeRunId(): string {
  return `run_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function summarizeInput(input: unknown): string {
  if (input === undefined || input === null) return '(empty)';
  const str = typeof input === 'string' ? input : JSON.stringify(input);
  return str.length > 180 ? `${str.slice(0, 180)}…` : str;
}

function parseJsonSafe(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

function findStartNode(workflow: Workflow): WorkflowNode | undefined {
  const triggerNode = workflow.nodes.find((n) => n.kind.endsWith('_trigger'));
  if (triggerNode) return triggerNode;

  const targetIds = new Set(workflow.edges.map((e) => e.targetId));
  return workflow.nodes.find((n) => !targetIds.has(n.id)) ?? workflow.nodes[0];
}

async function executeNode(
  node: WorkflowNode,
  ctx: TemplateContext,
  vault: VaultSettings,
  triggerSource: TriggerSource
): Promise<{ output: unknown; branch?: 'true' | 'false' }> {
  const cfg = node.config;

  switch (node.kind) {
    case 'manual_trigger':
    case 'schedule_trigger':
    case 'webhook_trigger': {
      const sampleRaw = String(cfg.samplePayload ?? '').trim();
      const hasExplicitTrigger =
        ctx.trigger !== undefined &&
        ctx.trigger !== null &&
        !(typeof ctx.trigger === 'object' && Object.keys(ctx.trigger as object).length === 0);

      const payload = hasExplicitTrigger
        ? ctx.trigger
        : sampleRaw
          ? parseJsonSafe(sampleRaw)
          : { triggeredAt: new Date().toISOString(), source: triggerSource };

      return {
        output: {
          source: triggerSource,
          nodeId: node.id,
          payload,
          text:
            typeof payload === 'string'
              ? payload
              : (getByPath(payload, 'text') ?? JSON.stringify(payload))
        }
      };
    }

    case 'http_request': {
      const url = resolveTemplateText(String(cfg.url ?? ''), ctx).trim();
      if (!url) throw new Error('HTTP Request node requires a URL.');
      const method = String(cfg.method ?? 'GET').toUpperCase();
      const headersRaw = resolveTemplateText(String(cfg.headersJson ?? '{}'), ctx).trim();
      let headers: Record<string, string> = {};
      if (headersRaw) {
        const parsedHeaders = parseJsonSafe(headersRaw);
        if (parsedHeaders && typeof parsedHeaders === 'object') {
          headers = Object.fromEntries(
            Object.entries(parsedHeaders as Record<string, unknown>).map(([k, v]) => [
              k,
              String(v)
            ])
          );
        }
      }
      const bodyTemplate = String(cfg.body ?? '');
      const body = bodyTemplate ? resolveTemplateText(bodyTemplate, ctx) : undefined;
      if (body && !headers['Content-Type'] && !headers['content-type']) {
        headers['Content-Type'] = 'application/json';
      }

      const res = await nativeHttpRequest({ method, url, headers, body, timeoutMs: 25000 });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}: ${res.body.slice(0, 250)}`);
      }
      const parsedBody = parseJsonSafe(res.body);
      return {
        output: {
          status: res.status,
          data: parsedBody,
          text: typeof parsedBody === 'string' ? parsedBody : JSON.stringify(parsedBody)
        }
      };
    }

    case 'ai_prompt': {
      const systemPrompt = resolveTemplateText(String(cfg.systemPrompt ?? ''), ctx);
      const userPrompt = resolveTemplateText(String(cfg.userPrompt ?? '{{prev.text}}'), ctx);
      if (!userPrompt.trim()) {
        throw new Error('AI Prompt node has an empty user prompt.');
      }
      const providerOverride = (String(cfg.provider ?? 'auto') as AiProvider | 'auto') || 'auto';
      const modelOverride = String(cfg.model ?? '').trim() || undefined;
      const result = await callAiProvider(vault, {
        providerOverride,
        systemPrompt,
        userPrompt,
        modelOverride
      });
      return {
        output: {
          text: result.text,
          provider: result.providerUsed,
          model: result.modelUsed
        }
      };
    }

    case 'condition': {
      const leftExpr = String(cfg.leftValue ?? '{{prev.text}}');
      const leftResolved = resolveTemplateText(leftExpr, ctx);
      const operator = (String(cfg.operator ?? 'contains') as ConditionOperator) || 'contains';
      const rightResolved = resolveTemplateText(String(cfg.rightValue ?? ''), ctx);
      const matched = evaluateCondition(leftResolved, operator, rightResolved);
      return {
        branch: matched ? 'true' : 'false',
        output: {
          matched,
          left: leftResolved,
          operator,
          right: rightResolved,
          text: leftResolved
        }
      };
    }

    case 'transform': {
      const template = String(cfg.template ?? '{{prev.text}}');
      const outputText = resolveTemplateText(template, ctx);
      const parseAsJson = Boolean(cfg.parseJson);
      const data = parseAsJson ? parseJsonSafe(outputText) : outputText;
      return {
        output: {
          text: outputText,
          data
        }
      };
    }

    case 'delay': {
      const seconds = Math.min(30, Math.max(0, Number(cfg.seconds ?? 1)));
      await new Promise((resolve) => setTimeout(resolve, seconds * 1000));
      return {
        output: {
          delayedSeconds: seconds,
          text: typeof ctx.prev === 'object' && ctx.prev !== null && 'text' in ctx.prev
            ? String((ctx.prev as Record<string, unknown>).text ?? '')
            : summarizeInput(ctx.prev)
        }
      };
    }

    case 'telegram_send': {
      const token = (
        resolveTemplateText(String(cfg.botToken ?? ''), ctx).trim() ||
        vault.telegramBotToken.trim()
      );
      const chatId = (
        resolveTemplateText(String(cfg.chatId ?? ''), ctx).trim() ||
        vault.telegramDefaultChatId.trim()
      );
      const message = resolveTemplateText(String(cfg.message ?? '{{prev.text}}'), ctx).trim();
      if (!token) throw new Error('Telegram Bot Token is missing (set in node or Vault).');
      if (!chatId) throw new Error('Telegram Chat ID is missing (set in node or Vault).');
      if (!message) throw new Error('Telegram message text is empty.');

      const res = await nativeHttpRequest({
        method: 'POST',
        url: `https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text: message,
          parse_mode: String(cfg.parseMode ?? '').trim() || undefined
        })
      });
      if (!res.ok) {
        throw new Error(`Telegram API HTTP ${res.status}: ${res.body.slice(0, 220)}`);
      }
      return {
        output: {
          sent: true,
          chatId,
          text: message,
          response: parseJsonSafe(res.body)
        }
      };
    }

    case 'discord_webhook': {
      const webhookUrl = (
        resolveTemplateText(String(cfg.webhookUrl ?? ''), ctx).trim() ||
        vault.discordDefaultWebhook.trim()
      );
      const content = resolveTemplateText(String(cfg.content ?? '{{prev.text}}'), ctx).trim();
      const username = resolveTemplateText(String(cfg.username ?? 'FlowForge AI'), ctx).trim();
      if (!webhookUrl) throw new Error('Discord Webhook URL is missing (set in node or Vault).');
      if (!content) throw new Error('Discord message content is empty.');

      const res = await nativeHttpRequest({
        method: 'POST',
        url: webhookUrl,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: username || 'FlowForge AI',
          content: content.slice(0, 2000)
        })
      });
      if (!res.ok) {
        throw new Error(`Discord Webhook HTTP ${res.status}: ${res.body.slice(0, 220)}`);
      }
      return {
        output: {
          sent: true,
          status: res.status,
          text: content
        }
      };
    }

    case 'google_sheets': {
      const endpoint = (
        resolveTemplateText(String(cfg.webhookUrl ?? ''), ctx).trim() ||
        vault.googleSheetsWebhookUrl.trim()
      );
      const sheetName = resolveTemplateText(String(cfg.sheetName ?? 'Sheet1'), ctx).trim();
      const rowValuesRaw = resolveTemplateText(String(cfg.rowValuesJson ?? '["{{now.iso}}", "{{prev.text}}"]'), ctx);
      if (!endpoint) {
        throw new Error('Google Sheets Apps Script Web App URL is missing (set in node or Vault).');
      }
      const values = parseJsonSafe(rowValuesRaw);
      const res = await nativeHttpRequest({
        method: 'POST',
        url: endpoint,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: String(cfg.operation ?? 'append'),
          sheetName,
          values: Array.isArray(values) ? values : [rowValuesRaw]
        })
      });
      if (!res.ok) {
        throw new Error(`Google Sheets endpoint HTTP ${res.status}: ${res.body.slice(0, 220)}`);
      }
      return {
        output: {
          synced: true,
          sheetName,
          values,
          response: parseJsonSafe(res.body),
          text: `Appended row to ${sheetName}`
        }
      };
    }

    case 'android_intent': {
      const action = (String(cfg.action ?? 'share') as
        | 'share'
        | 'open_url'
        | 'whatsapp'
        | 'telegram'
        | 'copy_clipboard');
      const text = resolveTemplateText(String(cfg.text ?? '{{prev.text}}'), ctx);
      const url = resolveTemplateText(String(cfg.url ?? ''), ctx);
      const phone = resolveTemplateText(String(cfg.phone ?? ''), ctx);
      const result = await nativeExecuteIntent({
        action,
        text,
        url,
        phone,
        title: node.title
      });
      return {
        output: {
          ...result,
          action,
          text
        }
      };
    }

    case 'android_notify': {
      const title = resolveTemplateText(String(cfg.title ?? 'FlowForge AI'), ctx) || 'FlowForge AI';
      const body = resolveTemplateText(String(cfg.body ?? '{{prev.text}}'), ctx) || 'Workflow completed.';
      const result = await nativeShowNotification({ title, body });
      return {
        output: {
          shown: result.shown,
          title,
          text: body
        }
      };
    }
  }
}

export async function runWorkflow(
  workflow: Workflow,
  vault: VaultSettings,
  options: RunWorkflowOptions = {}
): Promise<ExecutionRun> {
  const triggerSource = options.triggerSource ?? 'manual';
  const startedAt = new Date().toISOString();
  const startMs = Date.now();
  const steps: ExecutionStepLog[] = [];

  const nodeMap = new Map(workflow.nodes.map((n) => [n.id, n]));
  const startNode = findStartNode(workflow);

  if (!startNode) {
    return {
      id: makeRunId(),
      workflowId: workflow.id,
      workflowName: workflow.name,
      triggerSource,
      status: 'error',
      startedAt,
      durationMs: Date.now() - startMs,
      steps: [],
      finalOutput: { error: 'Workflow has no nodes.' }
    };
  }

  const ctx: TemplateContext = {
    trigger: options.initialPayload ?? {},
    prev: options.initialPayload ?? {},
    steps: {}
  };

  let currentNode: WorkflowNode | undefined = startNode;
  let runStatus: 'success' | 'error' = 'success';
  let stepCounter = 0;

  while (currentNode && stepCounter < MAX_STEPS_PER_RUN) {
    const activeNode: WorkflowNode = currentNode;
    stepCounter += 1;
    const stepStart = Date.now();
    options.onStepUpdate?.(activeNode.id, 'running');
    const inputPreview = summarizeInput(ctx.prev);

    try {
      const result = await executeNode(activeNode, ctx, vault, triggerSource);
      ctx.steps[activeNode.id] = result.output;
      ctx.prev = result.output;
      if (activeNode.kind.endsWith('_trigger')) {
        ctx.trigger = result.output;
      }

      steps.push({
        nodeId: activeNode.id,
        nodeTitle: activeNode.title,
        kind: activeNode.kind,
        status: 'success',
        durationMs: Date.now() - stepStart,
        inputPreview,
        output: result.output
      });
      options.onStepUpdate?.(activeNode.id, 'success');

      const outgoing = workflow.edges.filter((e) => e.sourceId === activeNode.id);
      const chosenEdge = result.branch
        ? outgoing.find((e) => e.branch === result.branch) ??
          outgoing.find((e) => e.branch === 'default')
        : outgoing[0];

      currentNode = chosenEdge ? nodeMap.get(chosenEdge.targetId) : undefined;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      runStatus = 'error';
      steps.push({
        nodeId: activeNode.id,
        nodeTitle: activeNode.title,
        kind: activeNode.kind,
        status: 'error',
        durationMs: Date.now() - stepStart,
        inputPreview,
        output: null,
        error: message
      });
      options.onStepUpdate?.(activeNode.id, 'error');
      break;
    }
  }

  return {
    id: makeRunId(),
    workflowId: workflow.id,
    workflowName: workflow.name,
    triggerSource,
    status: runStatus,
    startedAt,
    durationMs: Date.now() - startMs,
    steps,
    finalOutput: ctx.prev
  };
}
