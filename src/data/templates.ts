import type { Workflow } from '../types/workflow';

const NOW = '2026-12-07T08:00:00.000Z';

export const STARTER_TEMPLATES: Workflow[] = [
  {
    id: 'tpl_daily_tech_digest',
    name: 'Hacker News → AI Digest → Notify',
    description: 'Fetches top Hacker News stories, summarizes them with BYOK AI, and sends a local Android notification.',
    enabled: true,
    scheduleMinutes: 0,
    createdAt: NOW,
    updatedAt: NOW,
    runCount: 0,
    nodes: [
      {
        id: 'n_1',
        kind: 'manual_trigger',
        title: 'Run Digest',
        x: 40,
        y: 80,
        config: { samplePayload: '{"topic":"AI & Open Source"}' }
      },
      {
        id: 'n_2',
        kind: 'http_request',
        title: 'Fetch HN Front Page',
        x: 280,
        y: 110,
        config: {
          method: 'GET',
          url: 'https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=3',
          headersJson: '{}',
          body: ''
        }
      },
      {
        id: 'n_3',
        kind: 'ai_prompt',
        title: 'Summarize Top 3',
        x: 520,
        y: 80,
        config: {
          provider: 'auto',
          model: '',
          systemPrompt: 'Summarize these Hacker News hits in 3 crisp bullet points.',
          userPrompt: '{{prev.text}}'
        }
      },
      {
        id: 'n_4',
        kind: 'android_notify',
        title: 'Show Summary',
        x: 760,
        y: 110,
        config: {
          title: 'Tech Digest Ready',
          body: '{{prev.text}}'
        }
      }
    ],
    edges: [
      { id: 'e_1', sourceId: 'n_1', targetId: 'n_2', branch: 'default' },
      { id: 'e_2', sourceId: 'n_2', targetId: 'n_3', branch: 'default' },
      { id: 'e_3', sourceId: 'n_3', targetId: 'n_4', branch: 'default' }
    ]
  },
  {
    id: 'tpl_live_quote_notify',
    name: 'Live API Quote → Transform → Notify',
    description: 'Works 100% free with zero API keys: fetches a live GitHub Zen quote, stamps the date, and notifies your phone.',
    enabled: true,
    scheduleMinutes: 0,
    createdAt: NOW,
    updatedAt: NOW,
    runCount: 0,
    nodes: [
      {
        id: 'n_1',
        kind: 'manual_trigger',
        title: 'Manual Start',
        x: 40,
        y: 80,
        config: { samplePayload: '{"source":"quick_tap"}' }
      },
      {
        id: 'n_2',
        kind: 'http_request',
        title: 'Fetch GitHub Zen',
        x: 280,
        y: 80,
        config: {
          method: 'GET',
          url: 'https://api.github.com/zen',
          headersJson: '{}',
          body: ''
        }
      },
      {
        id: 'n_3',
        kind: 'transform',
        title: 'Format Message',
        x: 520,
        y: 80,
        config: {
          template: '[{{now.date}}] Daily Spark: {{prev.text}}',
          parseJson: false
        }
      },
      {
        id: 'n_4',
        kind: 'android_notify',
        title: 'Android Notification',
        x: 760,
        y: 80,
        config: {
          title: 'FlowForge Spark',
          body: '{{prev.text}}'
        }
      }
    ],
    edges: [
      { id: 'e_1', sourceId: 'n_1', targetId: 'n_2', branch: 'default' },
      { id: 'e_2', sourceId: 'n_2', targetId: 'n_3', branch: 'default' },
      { id: 'e_3', sourceId: 'n_3', targetId: 'n_4', branch: 'default' }
    ]
  },
  {
    id: 'tpl_webhook_discord_branch',
    name: 'Webhook Alert → If Error → Discord',
    description: 'Routes incoming webhook payloads: posts urgent alerts to Discord or logs normal events to notification.',
    enabled: true,
    scheduleMinutes: 0,
    createdAt: NOW,
    updatedAt: NOW,
    runCount: 0,
    nodes: [
      {
        id: 'n_1',
        kind: 'webhook_trigger',
        title: 'Webhook Trigger',
        x: 40,
        y: 120,
        config: { samplePayload: '{"level":"error","text":"ERROR: Disk usage exceeded 90%"}' }
      },
      {
        id: 'n_2',
        kind: 'condition',
        title: 'Contains ERROR?',
        x: 280,
        y: 120,
        config: {
          leftValue: '{{prev.text}}',
          operator: 'contains',
          rightValue: 'error'
        }
      },
      {
        id: 'n_3',
        kind: 'discord_webhook',
        title: 'Alert Discord',
        x: 540,
        y: 50,
        config: {
          webhookUrl: '',
          username: 'FlowForge Monitor',
          content: '🚨 **Alert**: {{prev.text}}'
        }
      },
      {
        id: 'n_4',
        kind: 'android_notify',
        title: 'Info Notification',
        x: 540,
        y: 200,
        config: {
          title: 'FlowForge Info',
          body: '{{prev.text}}'
        }
      }
    ],
    edges: [
      { id: 'e_1', sourceId: 'n_1', targetId: 'n_2', branch: 'default' },
      { id: 'e_2', sourceId: 'n_2', targetId: 'n_3', branch: 'true' },
      { id: 'e_3', sourceId: 'n_2', targetId: 'n_4', branch: 'false' }
    ]
  },
  {
    id: 'tpl_telegram_sheets_logger',
    name: 'AI Reply → Telegram + Google Sheets',
    description: 'Drafts a response with AI, sends it to your Telegram chat, and logs a row to Google Sheets.',
    enabled: false,
    scheduleMinutes: 0,
    createdAt: NOW,
    updatedAt: NOW,
    runCount: 0,
    nodes: [
      {
        id: 'n_1',
        kind: 'manual_trigger',
        title: 'Lead Input',
        x: 40,
        y: 80,
        config: { samplePayload: '{"text":"New user asked about open-source self-hosting setup"}' }
      },
      {
        id: 'n_2',
        kind: 'ai_prompt',
        title: 'Draft Reply',
        x: 280,
        y: 80,
        config: {
          provider: 'auto',
          model: '',
          systemPrompt: 'Write a friendly 2-sentence reply.',
          userPrompt: '{{prev.text}}'
        }
      },
      {
        id: 'n_3',
        kind: 'telegram_send',
        title: 'Notify Telegram',
        x: 520,
        y: 80,
        config: {
          botToken: '',
          chatId: '',
          message: 'Suggested Reply:\n{{prev.text}}',
          parseMode: ''
        }
      },
      {
        id: 'n_4',
        kind: 'google_sheets',
        title: 'Log to Sheet',
        x: 760,
        y: 80,
        config: {
          webhookUrl: '',
          operation: 'append',
          sheetName: 'Logs',
          rowValuesJson: '["{{now.iso}}", "{{trigger.text}}", "{{prev.text}}"]'
        }
      }
    ],
    edges: [
      { id: 'e_1', sourceId: 'n_1', targetId: 'n_2', branch: 'default' },
      { id: 'e_2', sourceId: 'n_2', targetId: 'n_3', branch: 'default' },
      { id: 'e_3', sourceId: 'n_3', targetId: 'n_4', branch: 'default' }
    ]
  }
];
