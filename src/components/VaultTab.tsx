import React, { useState } from 'react';
import { Check, KeyRound, ShieldCheck } from 'lucide-react';
import type { AiProvider, VaultSettings } from '../types/workflow';

interface VaultTabProps {
  vault: VaultSettings;
  onUpdateVault: (next: VaultSettings) => void;
}

const APPS_SCRIPT_SNIPPET = `function doPost(e) {
  const data = JSON.parse(e.postData.contents);
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(data.sheetName || "Sheet1") || ss.getSheets()[0];
  sheet.appendRow(data.values || []);
  return ContentService.createTextOutput(JSON.stringify({ ok: true }))
    .setMimeType(ContentService.MimeType.JSON);
}`;

export const VaultTab: React.FC<VaultTabProps> = ({ vault, onUpdateVault }) => {
  const [savedToast, setSavedToast] = useState(false);

  const setField = <K extends keyof VaultSettings>(key: K, val: VaultSettings[K]) => {
    onUpdateVault({ ...vault, [key]: val });
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 1200);
  };

  return (
    <div className="space-y-4 pb-24">
      <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 flex items-start gap-2.5">
        <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
        <div>
          <h2 className="text-sm font-bold text-white">Local BYOK Vault (Zero Subscriptions)</h2>
          <p className="mt-0.5 text-xs text-emerald-100/80">
            All keys and tokens stay 100% on your device. FlowForge AI has no backend server, no account wall, and no credit limits.
          </p>
        </div>
      </div>

      {savedToast && (
        <div className="fixed top-4 right-4 z-50 flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-lg">
          <Check className="w-3.5 h-3.5" />
          Saved locally
        </div>
      )}

      {/* AI Provider Config */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4 space-y-3">
        <div className="flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-violet-400" />
          <h3 className="text-sm font-bold text-white">AI Provider (BYOK)</h3>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {(['gemini', 'openai', 'custom'] as AiProvider[]).map((p) => (
            <button
              key={p}
              onClick={() => setField('aiProvider', p)}
              className={`rounded-xl py-2 text-xs font-semibold uppercase transition ${
                vault.aiProvider === p
                  ? 'bg-violet-600 text-white'
                  : 'bg-slate-950 text-slate-400 border border-slate-800'
              }`}
            >
              {p}
            </button>
          ))}
        </div>

        {vault.aiProvider === 'gemini' && (
          <div className="space-y-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                Google Gemini API Key
              </label>
              <input
                type="password"
                value={vault.geminiApiKey}
                onChange={(e) => setField('geminiApiKey', e.target.value)}
                placeholder="AIza..."
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                Gemini Model
              </label>
              <input
                value={vault.geminiModel}
                onChange={(e) => setField('geminiModel', e.target.value)}
                placeholder="gemini-2.5-flash"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              />
            </div>
          </div>
        )}

        {vault.aiProvider === 'openai' && (
          <div className="space-y-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                OpenAI API Key
              </label>
              <input
                type="password"
                value={vault.openaiApiKey}
                onChange={(e) => setField('openaiApiKey', e.target.value)}
                placeholder="sk-..."
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                OpenAI Model
              </label>
              <input
                value={vault.openaiModel}
                onChange={(e) => setField('openaiModel', e.target.value)}
                placeholder="gpt-4o-mini"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              />
            </div>
          </div>
        )}

        {vault.aiProvider === 'custom' && (
          <div className="space-y-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                OpenAI-Compatible Base URL (Groq, OpenRouter, Ollama, LM Studio)
              </label>
              <input
                value={vault.customBaseUrl}
                onChange={(e) => setField('customBaseUrl', e.target.value)}
                placeholder="https://api.groq.com/openai/v1"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                API Key (optional for local Ollama)
              </label>
              <input
                type="password"
                value={vault.customApiKey}
                onChange={(e) => setField('customApiKey', e.target.value)}
                placeholder="gsk_... or leave blank"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                Model Name
              </label>
              <input
                value={vault.customModel}
                onChange={(e) => setField('customModel', e.target.value)}
                placeholder="llama-3.3-70b-versatile"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              />
            </div>
          </div>
        )}
      </div>

      {/* Messaging & Sheets Integration Defaults */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4 space-y-3">
        <h3 className="text-sm font-bold text-white">Default Integration Credentials</h3>

        <div>
          <label className="block text-[11px] font-semibold text-slate-300 mb-1">
            Telegram Bot Token
          </label>
          <input
            type="password"
            value={vault.telegramBotToken}
            onChange={(e) => setField('telegramBotToken', e.target.value)}
            placeholder="123456:ABC-DEF..."
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
          />
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-300 mb-1">
            Telegram Default Chat ID
          </label>
          <input
            value={vault.telegramDefaultChatId}
            onChange={(e) => setField('telegramDefaultChatId', e.target.value)}
            placeholder="@mychannel or 123456789"
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
          />
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-300 mb-1">
            Discord Default Webhook URL
          </label>
          <input
            type="password"
            value={vault.discordDefaultWebhook}
            onChange={(e) => setField('discordDefaultWebhook', e.target.value)}
            placeholder="https://discord.com/api/webhooks/..."
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
          />
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-300 mb-1">
            Google Sheets Apps Script Web App URL
          </label>
          <input
            value={vault.googleSheetsWebhookUrl}
            onChange={(e) => setField('googleSheetsWebhookUrl', e.target.value)}
            placeholder="https://script.google.com/macros/s/.../exec"
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
          />
        </div>

        <details className="rounded-xl border border-slate-800 bg-slate-950 p-2.5">
          <summary className="cursor-pointer text-[11px] font-semibold text-cyan-300">
            Free Google Sheets Apps Script Setup (copy & deploy in 1 min)
          </summary>
          <pre className="mt-2 overflow-auto text-[10px] font-mono text-slate-300">
            {APPS_SCRIPT_SNIPPET}
          </pre>
        </details>
      </div>
    </div>
  );
};
