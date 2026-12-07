import type { NodeKind, VaultSettings, Workflow, WorkflowEdge, WorkflowNode } from '../types/workflow';
import { callAiProvider, hasConfiguredAiKey } from './aiClient';

export interface MagicBuildResult {
  workflow: Workflow;
  mode: 'ai' | 'offline-smart';
  note: string;
}

function uid(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}`;
}

function makeWorkflowShell(
  name: string,
  description: string,
  nodes: WorkflowNode[],
  edges: WorkflowEdge[],
  scheduleMinutes = 0
): Workflow {
  const now = new Date().toISOString();
  return {
    id: uid('wf'),
    name,
    description,
    enabled: true,
    scheduleMinutes,
    nodes,
    edges,
    createdAt: now,
    updatedAt: now,
    runCount: 0
  };
}

/**
 * Deterministic natural-language workflow synthesizer that works 100% offline
 * even when no BYOK AI API key is configured.
 */
export function buildSmartLocalWorkflow(prompt: string): Workflow {
  const lower = prompt.toLowerCase();
  const nodes: WorkflowNode[] = [];
  const edges: WorkflowEdge[] = [];

  const pushNode = (
    kind: NodeKind,
    title: string,
    config: Record<string, string | number | boolean>,
    branch: 'default' | 'true' | 'false' = 'default'
  ): WorkflowNode => {
    const idx = nodes.length;
    const node: WorkflowNode = {
      id: `n_${idx + 1}`,
      kind,
      title,
      x: 40 + idx * 240,
      y: 80 + (idx % 2) * 30,
      config
    };
    if (nodes.length > 0) {
      const prev = nodes[nodes.length - 1];
      edges.push({
        id: `e_${edges.length + 1}`,
        sourceId: prev.id,
        targetId: node.id,
        branch
      });
    }
    nodes.push(node);
    return node;
  };

  // 1. Trigger
  let scheduleMinutes = 0;
  if (lower.includes('webhook') || lower.includes('incoming')) {
    pushNode('webhook_trigger', 'Incoming Webhook', {
      samplePayload: '{"event":"alert","text":"New event received"}'
    });
  } else if (
    lower.includes('schedule') ||
    lower.includes('every') ||
    lower.includes('daily') ||
    lower.includes('hourly')
  ) {
    scheduleMinutes = lower.includes('daily') ? 1440 : lower.includes('hourly') ? 60 : 15;
    pushNode('schedule_trigger', `Every ${scheduleMinutes} min`, {
      intervalMinutes: scheduleMinutes,
      samplePayload: `{"topic":"${prompt.slice(0, 48).replace(/"/g, "'")}"}`
    });
  } else {
    pushNode('manual_trigger', 'Manual Run', {
      samplePayload: JSON.stringify({ text: prompt })
    });
  }

  // 2. HTTP fetch if mentioned
  if (
    lower.includes('fetch') ||
    lower.includes('api') ||
    lower.includes('http') ||
    lower.includes('weather') ||
    lower.includes('news') ||
    lower.includes('crypto') ||
    lower.includes('price')
  ) {
    const url = lower.includes('weather')
      ? 'https://wttr.in/?format=j1'
      : lower.includes('crypto') || lower.includes('bitcoin')
        ? 'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum&vs_currencies=usd'
        : 'https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=3';

    pushNode('http_request', 'Fetch Data API', {
      method: 'GET',
      url,
      headersJson: '{}',
      body: ''
    });
  }

  // 3. AI Step if requested or general automation
  if (
    lower.includes('ai') ||
    lower.includes('summar') ||
    lower.includes('draft') ||
    lower.includes('write') ||
    lower.includes('analy') ||
    lower.includes('translate') ||
    lower.includes('classif')
  ) {
    pushNode('ai_prompt', 'AI Process Step', {
      provider: 'auto',
      systemPrompt: 'You are a concise, accurate workflow automation assistant.',
      userPrompt: `Task: ${prompt}\n\nInput data:\n{{prev.text}}`
    });
  }

  // 4. Condition branch if requested
  let hasCondition = false;
  if (lower.includes('if ') || lower.includes('condition') || lower.includes('filter')) {
    hasCondition = true;
    pushNode('condition', 'Check Condition', {
      leftValue: '{{prev.text}}',
      operator: 'is_not_empty',
      rightValue: ''
    });
  }

  const branchForNext = hasCondition ? 'true' : 'default';

  // 5. Integrations / Android actions
  let addedDestination = false;
  if (lower.includes('telegram')) {
    pushNode(
      'telegram_send',
      'Send Telegram Message',
      {
        botToken: '',
        chatId: '',
        message: '{{prev.text}}',
        parseMode: ''
      },
      addedDestination ? 'default' : branchForNext
    );
    addedDestination = true;
  }
  if (lower.includes('discord')) {
    pushNode(
      'discord_webhook',
      'Post to Discord',
      {
        webhookUrl: '',
        username: 'FlowForge AI',
        content: '{{prev.text}}'
      },
      addedDestination ? 'default' : branchForNext
    );
    addedDestination = true;
  }
  if (lower.includes('sheet') || lower.includes('spreadsheet') || lower.includes('log row')) {
    pushNode(
      'google_sheets',
      'Append Google Sheet',
      {
        webhookUrl: '',
        operation: 'append',
        sheetName: 'WorkflowLogs',
        rowValuesJson: '["{{now.iso}}", "{{prev.text}}"]'
      },
      addedDestination ? 'default' : branchForNext
    );
    addedDestination = true;
  }
  if (lower.includes('whatsapp')) {
    pushNode(
      'android_intent',
      'Open WhatsApp Intent',
      {
        action: 'whatsapp',
        phone: '',
        text: '{{prev.text}}',
        url: ''
      },
      addedDestination ? 'default' : branchForNext
    );
    addedDestination = true;
  }
  if (lower.includes('share') || lower.includes('clipboard')) {
    pushNode(
      'android_intent',
      lower.includes('clipboard') ? 'Copy to Clipboard' : 'Android Share Sheet',
      {
        action: lower.includes('clipboard') ? 'copy_clipboard' : 'share',
        text: '{{prev.text}}',
        url: '',
        phone: ''
      },
      addedDestination ? 'default' : branchForNext
    );
    addedDestination = true;
  }

  if (!addedDestination || lower.includes('notif')) {
    pushNode(
      'android_notify',
      'Android Notification',
      {
        title: 'FlowForge AI Result',
        body: '{{prev.text}}'
      },
      addedDestination ? 'default' : branchForNext
    );
  }

  const title = prompt.trim().slice(0, 44) || 'Custom Automation';
  return makeWorkflowShell(
    title.charAt(0).toUpperCase() + title.slice(1),
    `Generated locally from prompt: "${prompt.trim()}"`,
    nodes,
    edges,
    scheduleMinutes
  );
}

const VALID_KINDS = new Set<NodeKind>([
  'manual_trigger',
  'schedule_trigger',
  'webhook_trigger',
  'ai_prompt',
  'http_request',
  'condition',
  'transform',
  'delay',
  'telegram_send',
  'discord_webhook',
  'google_sheets',
  'android_intent',
  'android_notify'
]);

function extractJsonBlock(raw: string): string {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) return fenced[1].trim();
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start !== -1 && end > start) return raw.slice(start, end + 1);
  return raw;
}

export async function generateWorkflowFromPrompt(
  prompt: string,
  vault: VaultSettings
): Promise<MagicBuildResult> {
  const cleanPrompt = prompt.trim();
  if (!cleanPrompt) {
    throw new Error('Describe what workflow you want to automate.');
  }

  if (!hasConfiguredAiKey(vault)) {
    return {
      workflow: buildSmartLocalWorkflow(cleanPrompt),
      mode: 'offline-smart',
      note: 'Built with Offline Smart Builder (add a free Gemini or OpenAI key in Vault anytime for LLM-generated flows).'
    };
  }

  const systemPrompt = `You are FlowForge AI Magic Builder. Convert the user's request into a valid JSON workflow.
Return ONLY JSON matching this exact structure:
{
  "name": "Short workflow name",
  "description": "1 sentence summary",
  "scheduleMinutes": 0,
  "nodes": [
    {
      "id": "n_1",
      "kind": "manual_trigger | schedule_trigger | webhook_trigger | http_request | ai_prompt | condition | transform | delay | telegram_send | discord_webhook | google_sheets | android_intent | android_notify",
      "title": "Human readable step title",
      "config": { ... }
    }
  ],
  "edges": [
    { "id": "e_1", "sourceId": "n_1", "targetId": "n_2", "branch": "default | true | false" }
  ]
}
Use {{prev.text}} or {{trigger.payload}} to connect data between steps. Keep 3 to 6 practical nodes.`;

  try {
    const res = await callAiProvider(vault, {
      systemPrompt,
      userPrompt: cleanPrompt,
      temperature: 0.3,
      jsonMode: true
    });

    const parsed = JSON.parse(extractJsonBlock(res.text)) as {
      name?: string;
      description?: string;
      scheduleMinutes?: number;
      nodes?: Array<{
        id?: string;
        kind?: string;
        title?: string;
        config?: Record<string, string | number | boolean>;
      }>;
      edges?: Array<{
        id?: string;
        sourceId?: string;
        targetId?: string;
        branch?: string;
      }>;
    };

    if (!Array.isArray(parsed.nodes) || parsed.nodes.length === 0) {
      throw new Error('AI returned no nodes');
    }

    const sanitizedNodes: WorkflowNode[] = parsed.nodes.map((n, idx) => {
      const kind: NodeKind = VALID_KINDS.has(n.kind as NodeKind)
        ? (n.kind as NodeKind)
        : idx === 0
          ? 'manual_trigger'
          : 'transform';
      return {
        id: n.id || `n_${idx + 1}`,
        kind,
        title: n.title || kind,
        x: 40 + idx * 240,
        y: 80 + (idx % 2) * 35,
        config: n.config && typeof n.config === 'object' ? n.config : {}
      };
    });

    const validIds = new Set(sanitizedNodes.map((n) => n.id));
    let sanitizedEdges: WorkflowEdge[] = Array.isArray(parsed.edges)
      ? parsed.edges
          .filter((e) => e.sourceId && e.targetId && validIds.has(e.sourceId) && validIds.has(e.targetId))
          .map((e, idx) => ({
            id: e.id || `e_${idx + 1}`,
            sourceId: e.sourceId!,
            targetId: e.targetId!,
            branch: e.branch === 'true' || e.branch === 'false' ? e.branch : 'default'
          }))
      : [];

    if (sanitizedEdges.length === 0 && sanitizedNodes.length > 1) {
      sanitizedEdges = sanitizedNodes.slice(0, -1).map((n, idx) => ({
        id: `e_${idx + 1}`,
        sourceId: n.id,
        targetId: sanitizedNodes[idx + 1].id,
        branch: 'default'
      }));
    }

    return {
      workflow: makeWorkflowShell(
        parsed.name || cleanPrompt.slice(0, 42),
        parsed.description || 'AI-generated workflow',
        sanitizedNodes,
        sanitizedEdges,
        Number(parsed.scheduleMinutes ?? 0)
      ),
      mode: 'ai',
      note: `Generated via ${res.providerUsed.toUpperCase()} (${res.modelUsed}).`
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      workflow: buildSmartLocalWorkflow(cleanPrompt),
      mode: 'offline-smart',
      note: `AI call failed (${msg}); fell back to Offline Smart Builder.`
    };
  }
}
