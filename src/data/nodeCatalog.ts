import type { NodeCatalogEntry, NodeCategory, NodeKind } from '../types/workflow';

export const CATEGORY_META: Record<
  NodeCategory,
  { label: string; badgeClass: string; borderClass: string; accentHex: string }
> = {
  trigger: {
    label: 'Trigger',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    borderClass: 'border-emerald-500/40',
    accentHex: '#10b981'
  },
  ai: {
    label: 'AI Agent',
    badgeClass: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
    borderClass: 'border-violet-500/40',
    accentHex: '#8b5cf6'
  },
  network: {
    label: 'Network',
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    borderClass: 'border-sky-500/40',
    accentHex: '#0ea5e9'
  },
  logic: {
    label: 'Logic',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    borderClass: 'border-amber-500/40',
    accentHex: '#f59e0b'
  },
  integration: {
    label: 'Integration',
    badgeClass: 'bg-pink-500/15 text-pink-300 border-pink-500/30',
    borderClass: 'border-pink-500/40',
    accentHex: '#ec4899'
  },
  android: {
    label: 'Android',
    badgeClass: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
    borderClass: 'border-cyan-500/40',
    accentHex: '#06b6d4'
  }
};

export const NODE_CATALOG: NodeCatalogEntry[] = [
  {
    kind: 'manual_trigger',
    category: 'trigger',
    label: 'Manual Trigger',
    shortDesc: 'Run on tap with optional JSON test input',
    defaultConfig: {
      samplePayload: '{"text":"Summarize today\'s top tech updates"}'
    },
    fields: [
      {
        key: 'samplePayload',
        label: 'Test Input JSON or Text',
        type: 'textarea',
        placeholder: '{"text": "Hello FlowForge"}'
      }
    ]
  },
  {
    kind: 'schedule_trigger',
    category: 'trigger',
    label: 'Schedule Trigger',
    shortDesc: 'Android WorkManager periodic background run',
    defaultConfig: {
      intervalMinutes: 15,
      samplePayload: '{"event":"scheduled_tick"}'
    },
    fields: [
      {
        key: 'intervalMinutes',
        label: 'Interval (minutes, min 15 on Android)',
        type: 'number',
        placeholder: '15'
      },
      {
        key: 'samplePayload',
        label: 'Default Payload',
        type: 'textarea',
        placeholder: '{"event":"scheduled_tick"}'
      }
    ]
  },
  {
    kind: 'webhook_trigger',
    category: 'trigger',
    label: 'Webhook / Deep Link',
    shortDesc: 'Trigger via flowforge://run/<id> or webhook payload',
    defaultConfig: {
      samplePayload: '{"event":"webhook","text":"Server health check OK"}'
    },
    fields: [
      {
        key: 'samplePayload',
        label: 'Sample Webhook Payload',
        type: 'textarea',
        placeholder: '{"event":"webhook","text":"Alert!"}'
      }
    ]
  },
  {
    kind: 'ai_prompt',
    category: 'ai',
    label: 'AI Prompt (BYOK)',
    shortDesc: 'Call Gemini, OpenAI, or custom LLM endpoint',
    defaultConfig: {
      provider: 'auto',
      model: '',
      systemPrompt: 'You are a helpful mobile automation assistant. Keep output concise.',
      userPrompt: '{{prev.text}}'
    },
    fields: [
      {
        key: 'provider',
        label: 'Provider',
        type: 'select',
        options: [
          { value: 'auto', label: 'Auto (use Vault default)' },
          { value: 'gemini', label: 'Google Gemini' },
          { value: 'openai', label: 'OpenAI' },
          { value: 'custom', label: 'Custom / Ollama / Groq' }
        ]
      },
      {
        key: 'model',
        label: 'Model Override (optional)',
        type: 'text',
        placeholder: 'Leave blank to use Vault default'
      },
      {
        key: 'systemPrompt',
        label: 'System Prompt',
        type: 'textarea',
        supportsTemplates: true
      },
      {
        key: 'userPrompt',
        label: 'User Prompt',
        type: 'textarea',
        supportsTemplates: true
      }
    ]
  },
  {
    kind: 'http_request',
    category: 'network',
    label: 'HTTP Request',
    shortDesc: 'Native GET/POST/PUT/DELETE without CORS limits',
    defaultConfig: {
      method: 'GET',
      url: 'https://api.github.com/zen',
      headersJson: '{}',
      body: ''
    },
    fields: [
      {
        key: 'method',
        label: 'HTTP Method',
        type: 'select',
        options: [
          { value: 'GET', label: 'GET' },
          { value: 'POST', label: 'POST' },
          { value: 'PUT', label: 'PUT' },
          { value: 'PATCH', label: 'PATCH' },
          { value: 'DELETE', label: 'DELETE' }
        ]
      },
      {
        key: 'url',
        label: 'URL',
        type: 'text',
        placeholder: 'https://api.example.com/v1/data',
        supportsTemplates: true
      },
      {
        key: 'headersJson',
        label: 'Headers (JSON)',
        type: 'textarea',
        placeholder: '{"Authorization": "Bearer ..."}',
        supportsTemplates: true
      },
      {
        key: 'body',
        label: 'Request Body (POST/PUT/PATCH)',
        type: 'textarea',
        placeholder: '{"text": "{{prev.text}}"}',
        supportsTemplates: true
      }
    ]
  },
  {
    kind: 'condition',
    category: 'logic',
    label: 'If / Else Condition',
    shortDesc: 'Branch workflow based on text, regex, or numbers',
    defaultConfig: {
      leftValue: '{{prev.text}}',
      operator: 'contains',
      rightValue: 'error'
    },
    fields: [
      {
        key: 'leftValue',
        label: 'Value to Check',
        type: 'text',
        supportsTemplates: true
      },
      {
        key: 'operator',
        label: 'Operator',
        type: 'select',
        options: [
          { value: 'contains', label: 'Contains' },
          { value: 'not_contains', label: 'Does not contain' },
          { value: 'equals', label: 'Equals' },
          { value: 'not_equals', label: 'Not equals' },
          { value: 'regex', label: 'Matches Regex' },
          { value: 'gt', label: 'Greater than (>)' },
          { value: 'lt', label: 'Less than (<)' },
          { value: 'is_empty', label: 'Is empty' },
          { value: 'is_not_empty', label: 'Is not empty' }
        ]
      },
      {
        key: 'rightValue',
        label: 'Compare To',
        type: 'text',
        supportsTemplates: true
      }
    ]
  },
  {
    kind: 'transform',
    category: 'logic',
    label: 'Transform / Template',
    shortDesc: 'Format text or JSON using {{prev.*}} variables',
    defaultConfig: {
      template: '[{{now.date}}] {{prev.text}}',
      parseJson: false
    },
    fields: [
      {
        key: 'template',
        label: 'Output Template',
        type: 'textarea',
        supportsTemplates: true
      },
      {
        key: 'parseJson',
        label: 'Parse result as JSON object',
        type: 'boolean'
      }
    ]
  },
  {
    kind: 'delay',
    category: 'logic',
    label: 'Delay / Wait',
    shortDesc: 'Pause execution for 1–30 seconds',
    defaultConfig: {
      seconds: 2
    },
    fields: [
      {
        key: 'seconds',
        label: 'Seconds (0–30)',
        type: 'number'
      }
    ]
  },
  {
    kind: 'telegram_send',
    category: 'integration',
    label: 'Telegram Bot',
    shortDesc: 'Send message to a Telegram chat or channel',
    defaultConfig: {
      botToken: '',
      chatId: '',
      message: '{{prev.text}}',
      parseMode: ''
    },
    fields: [
      {
        key: 'botToken',
        label: 'Bot Token (optional if set in Vault)',
        type: 'text',
        placeholder: '123456:ABC-DEF...'
      },
      {
        key: 'chatId',
        label: 'Chat ID (optional if set in Vault)',
        type: 'text',
        placeholder: '@channel or numeric ID'
      },
      {
        key: 'message',
        label: 'Message Text',
        type: 'textarea',
        supportsTemplates: true
      },
      {
        key: 'parseMode',
        label: 'Parse Mode',
        type: 'select',
        options: [
          { value: '', label: 'Plain Text' },
          { value: 'Markdown', label: 'Markdown' },
          { value: 'HTML', label: 'HTML' }
        ]
      }
    ]
  },
  {
    kind: 'discord_webhook',
    category: 'integration',
    label: 'Discord Webhook',
    shortDesc: 'Post message directly to a Discord channel',
    defaultConfig: {
      webhookUrl: '',
      username: 'FlowForge AI',
      content: '{{prev.text}}'
    },
    fields: [
      {
        key: 'webhookUrl',
        label: 'Webhook URL (optional if set in Vault)',
        type: 'text',
        placeholder: 'https://discord.com/api/webhooks/...'
      },
      {
        key: 'username',
        label: 'Bot Display Name',
        type: 'text'
      },
      {
        key: 'content',
        label: 'Message Content',
        type: 'textarea',
        supportsTemplates: true
      }
    ]
  },
  {
    kind: 'google_sheets',
    category: 'integration',
    label: 'Google Sheets',
    shortDesc: 'Append a row via Apps Script Web App URL',
    defaultConfig: {
      webhookUrl: '',
      operation: 'append',
      sheetName: 'Sheet1',
      rowValuesJson: '["{{now.iso}}", "{{prev.text}}"]'
    },
    fields: [
      {
        key: 'webhookUrl',
        label: 'Apps Script Web App URL (optional if in Vault)',
        type: 'text',
        placeholder: 'https://script.google.com/macros/s/.../exec'
      },
      {
        key: 'sheetName',
        label: 'Sheet Tab Name',
        type: 'text'
      },
      {
        key: 'rowValuesJson',
        label: 'Row Values (JSON Array)',
        type: 'textarea',
        supportsTemplates: true
      }
    ]
  },
  {
    kind: 'android_intent',
    category: 'android',
    label: 'Android Intent',
    shortDesc: 'Share sheet, WhatsApp, Telegram, URL, or Clipboard',
    defaultConfig: {
      action: 'share',
      text: '{{prev.text}}',
      url: '',
      phone: ''
    },
    fields: [
      {
        key: 'action',
        label: 'Intent Action',
        type: 'select',
        options: [
          { value: 'share', label: 'Android Share Sheet' },
          { value: 'whatsapp', label: 'Open WhatsApp Message' },
          { value: 'telegram', label: 'Open Telegram Share' },
          { value: 'open_url', label: 'Open URL in Browser/App' },
          { value: 'copy_clipboard', label: 'Copy to Clipboard' }
        ]
      },
      {
        key: 'text',
        label: 'Text / Message',
        type: 'textarea',
        supportsTemplates: true
      },
      {
        key: 'phone',
        label: 'Phone Number (for WhatsApp, optional)',
        type: 'text',
        placeholder: 'e.g. 15551234567'
      },
      {
        key: 'url',
        label: 'Target URL (for Open URL)',
        type: 'text',
        supportsTemplates: true
      }
    ]
  },
  {
    kind: 'android_notify',
    category: 'android',
    label: 'Local Notification',
    shortDesc: 'Display a native Android status-bar notification',
    defaultConfig: {
      title: 'FlowForge AI',
      body: '{{prev.text}}'
    },
    fields: [
      {
        key: 'title',
        label: 'Notification Title',
        type: 'text',
        supportsTemplates: true
      },
      {
        key: 'body',
        label: 'Notification Body',
        type: 'textarea',
        supportsTemplates: true
      }
    ]
  }
];

export function getCatalogEntry(kind: NodeKind): NodeCatalogEntry {
  return NODE_CATALOG.find((c) => c.kind === kind) ?? NODE_CATALOG[0];
}
