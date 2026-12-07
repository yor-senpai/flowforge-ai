import { nativeHttpRequest } from '../native/bridge';
import type { AiProvider, VaultSettings } from '../types/workflow';

export interface AiCallOptions {
  providerOverride?: AiProvider | 'auto';
  systemPrompt?: string;
  userPrompt: string;
  modelOverride?: string;
  temperature?: number;
  jsonMode?: boolean;
}

export interface AiCallResult {
  text: string;
  providerUsed: AiProvider;
  modelUsed: string;
}

export function resolveActiveProvider(
  vault: VaultSettings,
  override?: AiProvider | 'auto'
): AiProvider {
  if (override && override !== 'auto') return override;
  if (vault.aiProvider === 'gemini' && vault.geminiApiKey.trim()) return 'gemini';
  if (vault.aiProvider === 'openai' && vault.openaiApiKey.trim()) return 'openai';
  if (vault.aiProvider === 'custom' && vault.customBaseUrl.trim()) return 'custom';
  if (vault.geminiApiKey.trim()) return 'gemini';
  if (vault.openaiApiKey.trim()) return 'openai';
  if (vault.customBaseUrl.trim()) return 'custom';
  return vault.aiProvider;
}

export function hasConfiguredAiKey(vault: VaultSettings): boolean {
  return Boolean(
    vault.geminiApiKey.trim() || vault.openaiApiKey.trim() || vault.customBaseUrl.trim()
  );
}

export async function callAiProvider(
  vault: VaultSettings,
  opts: AiCallOptions
): Promise<AiCallResult> {
  const provider = resolveActiveProvider(vault, opts.providerOverride);

  if (provider === 'gemini') {
    const apiKey = vault.geminiApiKey.trim();
    if (!apiKey) {
      throw new Error('Gemini API key not configured. Add your free Gemini key in Vault.');
    }
    const model = (opts.modelOverride || vault.geminiModel || 'gemini-2.5-flash').trim();
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const payload: Record<string, unknown> = {
      contents: [{ role: 'user', parts: [{ text: opts.userPrompt }] }],
      generationConfig: {
        temperature: opts.temperature ?? 0.4,
        ...(opts.jsonMode ? { responseMimeType: 'application/json' } : {})
      }
    };
    if (opts.systemPrompt?.trim()) {
      payload.systemInstruction = { parts: [{ text: opts.systemPrompt.trim() }] };
    }

    const res = await nativeHttpRequest({
      method: 'POST',
      url,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      timeoutMs: 45000
    });

    if (!res.ok) {
      throw new Error(`Gemini API HTTP ${res.status}: ${res.body.slice(0, 300)}`);
    }
    const parsed = JSON.parse(res.body) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text =
      parsed.candidates?.[0]?.content?.parts
        ?.map((p) => p.text ?? '')
        .join('')
        .trim() ?? '';
    if (!text) {
      throw new Error('Gemini API returned an empty response.');
    }
    return { text, providerUsed: 'gemini', modelUsed: model };
  }

  const isCustom = provider === 'custom';
  const baseUrl = isCustom
    ? vault.customBaseUrl.trim().replace(/\/+$/, '')
    : 'https://api.openai.com/v1';
  const apiKey = isCustom ? vault.customApiKey.trim() : vault.openaiApiKey.trim();
  const model = (
    opts.modelOverride ||
    (isCustom ? vault.customModel : vault.openaiModel) ||
    'gpt-4o-mini'
  ).trim();

  if (!isCustom && !apiKey) {
    throw new Error('OpenAI API key not configured. Add your key in Vault.');
  }
  if (isCustom && !baseUrl) {
    throw new Error('Custom AI Base URL not configured. Set it in Vault.');
  }

  const endpoint = baseUrl.endsWith('/chat/completions')
    ? baseUrl
    : `${baseUrl}/chat/completions`;

  const messages: Array<{ role: string; content: string }> = [];
  if (opts.systemPrompt?.trim()) {
    messages.push({ role: 'system', content: opts.systemPrompt.trim() });
  }
  messages.push({ role: 'user', content: opts.userPrompt });

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (apiKey) {
    headers['Authorization'] = `Bearer ${apiKey}`;
  }

  const res = await nativeHttpRequest({
    method: 'POST',
    url: endpoint,
    headers,
    body: JSON.stringify({
      model,
      messages,
      temperature: opts.temperature ?? 0.4,
      ...(opts.jsonMode && !isCustom ? { response_format: { type: 'json_object' } } : {})
    }),
    timeoutMs: 45000
  });

  if (!res.ok) {
    throw new Error(`${provider.toUpperCase()} API HTTP ${res.status}: ${res.body.slice(0, 300)}`);
  }

  const parsed = JSON.parse(res.body) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = parsed.choices?.[0]?.message?.content?.trim() ?? '';
  if (!text) {
    throw new Error(`${provider.toUpperCase()} returned an empty response.`);
  }
  return { text, providerUsed: provider, modelUsed: model };
}
