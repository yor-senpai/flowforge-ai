import { Capacitor, registerPlugin } from '@capacitor/core';

export interface NativeHttpRequest {
  method: string;
  url: string;
  headers?: Record<string, string>;
  body?: string;
  timeoutMs?: number;
}

export interface NativeHttpResponse {
  status: number;
  ok: boolean;
  body: string;
  headers: Record<string, string>;
}

export interface NativeIntentOptions {
  action: 'share' | 'open_url' | 'whatsapp' | 'telegram' | 'copy_clipboard';
  text?: string;
  url?: string;
  phone?: string;
  title?: string;
}

export interface NativeNotifyOptions {
  title: string;
  body: string;
  id?: number;
}

export interface NativeScheduleOptions {
  workflowId: string;
  workflowName: string;
  intervalMinutes: number;
  enabled: boolean;
}

export interface PendingTriggerResult {
  hasPending: boolean;
  workflowId?: string;
  source?: string;
  payload?: string;
}

interface FlowForgeNativePlugin {
  httpRequest(options: NativeHttpRequest): Promise<NativeHttpResponse>;
  executeIntent(options: NativeIntentOptions): Promise<{ launched: boolean; detail: string }>;
  showNotification(options: NativeNotifyOptions): Promise<{ shown: boolean }>;
  scheduleWorkflow(options: NativeScheduleOptions): Promise<{ scheduled: boolean; intervalMinutes: number }>;
  consumePendingTrigger(): Promise<PendingTriggerResult>;
}

const FlowForgeNative = registerPlugin<FlowForgeNativePlugin>('FlowForgeNative');

export function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

/**
 * Executes an HTTP request through the native Android bridge when running in the APK
 * (completely avoiding WebView CORS limits), or falls back to fetch() in browser/test mode.
 */
export async function nativeHttpRequest(req: NativeHttpRequest): Promise<NativeHttpResponse> {
  if (isNativeAndroid()) {
    return FlowForgeNative.httpRequest(req);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), req.timeoutMs ?? 20000);
  try {
    const method = req.method.toUpperCase();
    const res = await fetch(req.url, {
      method,
      headers: req.headers,
      body: ['GET', 'HEAD'].includes(method) ? undefined : req.body,
      signal: controller.signal
    });
    const text = await res.text();
    const headers: Record<string, string> = {};
    res.headers.forEach((v, k) => {
      headers[k] = v;
    });
    return {
      status: res.status,
      ok: res.ok,
      body: text,
      headers
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function nativeExecuteIntent(
  opts: NativeIntentOptions
): Promise<{ launched: boolean; detail: string }> {
  if (isNativeAndroid()) {
    return FlowForgeNative.executeIntent(opts);
  }

  if (opts.action === 'copy_clipboard' && typeof navigator !== 'undefined' && navigator.clipboard) {
    await navigator.clipboard.writeText(opts.text ?? opts.url ?? '');
    return { launched: true, detail: 'Copied to browser clipboard' };
  }
  if (opts.action === 'share' && typeof navigator !== 'undefined' && 'share' in navigator) {
    await navigator.share({ title: opts.title ?? 'FlowForge AI', text: opts.text, url: opts.url });
    return { launched: true, detail: 'Shared via Web Share API' };
  }
  const targetUrl =
    opts.action === 'whatsapp'
      ? `https://wa.me/${(opts.phone ?? '').replace(/[^0-9]/g, '')}?text=${encodeURIComponent(opts.text ?? '')}`
      : opts.action === 'telegram'
        ? `https://t.me/share/url?url=${encodeURIComponent(opts.url ?? '')}&text=${encodeURIComponent(opts.text ?? '')}`
        : opts.url;

  if (targetUrl && typeof window !== 'undefined') {
    window.open(targetUrl, '_blank', 'noopener,noreferrer');
    return { launched: true, detail: `Opened ${targetUrl}` };
  }
  return { launched: true, detail: `Simulated Android intent (${opts.action}) in preview mode` };
}

export async function nativeShowNotification(opts: NativeNotifyOptions): Promise<{ shown: boolean }> {
  if (isNativeAndroid()) {
    return FlowForgeNative.showNotification(opts);
  }
  if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
    new Notification(opts.title, { body: opts.body });
    return { shown: true };
  }
  return { shown: false };
}

export async function nativeScheduleWorkflow(
  opts: NativeScheduleOptions
): Promise<{ scheduled: boolean; intervalMinutes: number }> {
  if (isNativeAndroid()) {
    return FlowForgeNative.scheduleWorkflow(opts);
  }
  return { scheduled: opts.enabled, intervalMinutes: opts.intervalMinutes };
}

export async function nativeConsumePendingTrigger(): Promise<PendingTriggerResult> {
  if (isNativeAndroid()) {
    try {
      return await FlowForgeNative.consumePendingTrigger();
    } catch {
      return { hasPending: false };
    }
  }
  return { hasPending: false };
}
