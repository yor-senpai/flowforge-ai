import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildSmartLocalWorkflow, generateWorkflowFromPrompt } from '../src/engine/magicBuilder';
import { runWorkflow } from '../src/engine/runner';
import {
  evaluateCondition,
  getByPath,
  resolveTemplateString,
  resolveTemplateText
} from '../src/engine/template';
import { DEFAULT_VAULT } from '../src/storage/store';
import type { Workflow } from '../src/types/workflow';

describe('Template & Condition Engine', () => {
  it('reads nested dot paths safely', () => {
    const obj = { data: { items: [{ title: 'Alpha' }, { title: 'Beta' }] } };
    expect(getByPath(obj, 'data.items.1.title')).toBe('Beta');
    expect(getByPath(obj, 'data.missing.0')).toBeUndefined();
  });

  it('interpolates {{prev.text}}, {{trigger.*}}, and {{steps.*}} placeholders', () => {
    const ctx = {
      trigger: { event: 'push', user: 'yor' },
      prev: { text: 'Deploy succeeded', count: 42 },
      steps: { n_1: { output: 'first' } }
    };
    expect(resolveTemplateText('Event {{trigger.event}} by {{trigger.user}}: {{prev.text}}', ctx)).toBe(
      'Event push by yor: Deploy succeeded'
    );
    expect(resolveTemplateString('{{prev.count}}', ctx, true)).toBe(42);
  });

  it('evaluates condition operators accurately', () => {
    expect(evaluateCondition('ERROR: timeout', 'contains', 'error')).toBe(true);
    expect(evaluateCondition('250', 'gt', '100')).toBe(true);
    expect(evaluateCondition('12', 'lt', '5')).toBe(false);
    expect(evaluateCondition('   ', 'is_empty', '')).toBe(true);
    expect(evaluateCondition('order-981', 'regex', '^order-\\d+$')).toBe(true);
  });
});

describe('Workflow Execution Runner', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('executes conditional branching (true vs false) and transforms', async () => {
    const wf: Workflow = {
      id: 'wf_test_branch',
      name: 'Branch Test',
      description: 'Test true/false routing',
      enabled: true,
      scheduleMinutes: 0,
      createdAt: '2026-12-07T00:00:00Z',
      updatedAt: '2026-12-07T00:00:00Z',
      runCount: 0,
      nodes: [
        {
          id: 'n_1',
          kind: 'webhook_trigger',
          title: 'Trigger',
          x: 0,
          y: 0,
          config: { samplePayload: '{"text":"CRITICAL: CPU high"}' }
        },
        {
          id: 'n_2',
          kind: 'condition',
          title: 'Check Critical',
          x: 200,
          y: 0,
          config: { leftValue: '{{prev.text}}', operator: 'contains', rightValue: 'CRITICAL' }
        },
        {
          id: 'n_3',
          kind: 'transform',
          title: 'Alert Branch',
          x: 400,
          y: 0,
          config: { template: 'URGENT -> {{prev.text}}', parseJson: false }
        },
        {
          id: 'n_4',
          kind: 'transform',
          title: 'Normal Branch',
          x: 400,
          y: 120,
          config: { template: 'OK -> {{prev.text}}', parseJson: false }
        }
      ],
      edges: [
        { id: 'e_1', sourceId: 'n_1', targetId: 'n_2', branch: 'default' },
        { id: 'e_2', sourceId: 'n_2', targetId: 'n_3', branch: 'true' },
        { id: 'e_3', sourceId: 'n_2', targetId: 'n_4', branch: 'false' }
      ]
    };

    const runTrue = await runWorkflow(wf, DEFAULT_VAULT);
    expect(runTrue.status).toBe('success');
    expect(runTrue.steps.map((s) => s.nodeId)).toEqual(['n_1', 'n_2', 'n_3']);
    expect((runTrue.finalOutput as { text: string }).text).toBe('URGENT -> CRITICAL: CPU high');

    const runFalse = await runWorkflow(wf, DEFAULT_VAULT, {
      triggerSource: 'webhook',
      initialPayload: { text: 'Healthy status' }
    });
    expect(runFalse.status).toBe('success');
    expect(runFalse.steps.map((s) => s.nodeId)).toEqual(['n_1', 'n_2', 'n_4']);
    expect((runFalse.finalOutput as { text: string }).text).toBe('OK -> Healthy status');
  });

  it('executes HTTP + Gemini AI + Telegram nodes when mocked', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('generativelanguage.googleapis.com')) {
        return new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: 'AI Summary: Zen quote ready' }] } }]
          }),
          { status: 200 }
        );
      }
      if (url.includes('api.telegram.org')) {
        return new Response(JSON.stringify({ ok: true, result: { message_id: 99 } }), {
          status: 200
        });
      }
      return new Response('Keep it simple', { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const wf: Workflow = {
      id: 'wf_e2e',
      name: 'HTTP AI Telegram',
      description: 'E2E mock',
      enabled: true,
      scheduleMinutes: 0,
      createdAt: '2026-12-07T00:00:00Z',
      updatedAt: '2026-12-07T00:00:00Z',
      runCount: 0,
      nodes: [
        { id: 'n_1', kind: 'manual_trigger', title: 'Start', x: 0, y: 0, config: {} },
        {
          id: 'n_2',
          kind: 'http_request',
          title: 'HTTP',
          x: 200,
          y: 0,
          config: { method: 'GET', url: 'https://api.github.com/zen', headersJson: '{}', body: '' }
        },
        {
          id: 'n_3',
          kind: 'ai_prompt',
          title: 'Gemini',
          x: 400,
          y: 0,
          config: { provider: 'gemini', systemPrompt: 'Summarize', userPrompt: '{{prev.text}}' }
        },
        {
          id: 'n_4',
          kind: 'telegram_send',
          title: 'Telegram',
          x: 600,
          y: 0,
          config: { botToken: '', chatId: '', message: '{{prev.text}}' }
        }
      ],
      edges: [
        { id: 'e_1', sourceId: 'n_1', targetId: 'n_2', branch: 'default' },
        { id: 'e_2', sourceId: 'n_2', targetId: 'n_3', branch: 'default' },
        { id: 'e_3', sourceId: 'n_3', targetId: 'n_4', branch: 'default' }
      ]
    };

    const run = await runWorkflow(wf, {
      ...DEFAULT_VAULT,
      geminiApiKey: 'test-key',
      telegramBotToken: '123:abc',
      telegramDefaultChatId: '@testchat'
    });

    expect(run.status).toBe('success');
    expect(run.steps).toHaveLength(4);
    expect((run.finalOutput as { sent: boolean; text: string }).sent).toBe(true);
    expect((run.finalOutput as { text: string }).text).toBe('AI Summary: Zen quote ready');
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});

describe('AI Magic Builder (Offline & Fallback)', () => {
  it('builds a connected multi-node workflow offline with zero API keys', async () => {
    const result = await generateWorkflowFromPrompt(
      'Every morning fetch weather, summarize with AI, and post to Telegram and Google Sheets',
      DEFAULT_VAULT
    );

    expect(result.mode).toBe('offline-smart');
    const kinds = result.workflow.nodes.map((n) => n.kind);
    expect(kinds).toContain('schedule_trigger');
    expect(kinds).toContain('http_request');
    expect(kinds).toContain('ai_prompt');
    expect(kinds).toContain('telegram_send');
    expect(kinds).toContain('google_sheets');
    expect(result.workflow.edges.length).toBe(result.workflow.nodes.length - 1);
  });

  it('supports webhook + discord + condition keywords locally', () => {
    const wf = buildSmartLocalWorkflow(
      'On incoming webhook if alert filter matches post to Discord'
    );
    const kinds = wf.nodes.map((n) => n.kind);
    expect(kinds[0]).toBe('webhook_trigger');
    expect(kinds).toContain('condition');
    expect(kinds).toContain('discord_webhook');
  });
});
