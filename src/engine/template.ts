export interface TemplateContext {
  trigger: unknown;
  prev: unknown;
  steps: Record<string, unknown>;
}

/**
 * Safely reads a nested property using dot notation (e.g. "data.items.0.title").
 */
export function getByPath(source: unknown, path: string): unknown {
  if (!path) return source;
  const parts = path.split('.').filter(Boolean);
  let current: unknown = source;

  for (const part of parts) {
    if (current === null || current === undefined) return undefined;
    if (typeof current === 'object') {
      current = (current as Record<string, unknown>)[part];
    } else {
      return undefined;
    }
  }
  return current;
}

function formatValueForString(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function resolveExpression(expr: string, ctx: TemplateContext): unknown {
  const trimmed = expr.trim();
  if (trimmed === 'now.iso') return new Date().toISOString();
  if (trimmed === 'now.date') return new Date().toISOString().slice(0, 10);
  if (trimmed === 'now.timestamp') return Date.now();
  if (trimmed === 'uuid') {
    return typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `id-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  }

  if (trimmed === 'prev') return ctx.prev;
  if (trimmed.startsWith('prev.')) {
    return getByPath(ctx.prev, trimmed.slice(5));
  }
  if (trimmed === 'trigger') return ctx.trigger;
  if (trimmed.startsWith('trigger.')) {
    return getByPath(ctx.trigger, trimmed.slice(8));
  }
  if (trimmed.startsWith('steps.')) {
    return getByPath(ctx.steps, trimmed.slice(6));
  }
  return getByPath(ctx as unknown as Record<string, unknown>, trimmed);
}

/**
 * Resolves {{expression}} placeholders inside strings.
 * If the entire string is a single {{expression}} and preserveType is true, returns the raw resolved value.
 */
export function resolveTemplateString(
  template: string,
  ctx: TemplateContext,
  preserveType = false
): unknown {
  if (!template.includes('{{')) return template;

  const exactMatch = template.match(/^\{\{([^}]+)\}\}$/);
  if (exactMatch && preserveType) {
    return resolveExpression(exactMatch[1], ctx);
  }

  return template.replace(/\{\{([^}]+)\}\}/g, (_match, expr: string) => {
    const resolved = resolveExpression(expr, ctx);
    return formatValueForString(resolved);
  });
}

export function resolveTemplateText(template: string, ctx: TemplateContext): string {
  return formatValueForString(resolveTemplateString(template, ctx, false));
}

export type ConditionOperator =
  | 'equals'
  | 'not_equals'
  | 'contains'
  | 'not_contains'
  | 'regex'
  | 'gt'
  | 'lt'
  | 'is_empty'
  | 'is_not_empty';

export function evaluateCondition(
  leftRaw: unknown,
  operator: ConditionOperator,
  rightRaw: string
): boolean {
  const leftStr = formatValueForString(leftRaw);
  const rightStr = rightRaw ?? '';

  switch (operator) {
    case 'equals':
      return leftStr.trim() === rightStr.trim();
    case 'not_equals':
      return leftStr.trim() !== rightStr.trim();
    case 'contains':
      return leftStr.toLowerCase().includes(rightStr.toLowerCase());
    case 'not_contains':
      return !leftStr.toLowerCase().includes(rightStr.toLowerCase());
    case 'regex':
      try {
        return new RegExp(rightStr, 'i').test(leftStr);
      } catch {
        return false;
      }
    case 'gt': {
      const a = Number(leftStr);
      const b = Number(rightStr);
      return !Number.isNaN(a) && !Number.isNaN(b) && a > b;
    }
    case 'lt': {
      const a = Number(leftStr);
      const b = Number(rightStr);
      return !Number.isNaN(a) && !Number.isNaN(b) && a < b;
    }
    case 'is_empty':
      return leftStr.trim().length === 0;
    case 'is_not_empty':
      return leftStr.trim().length > 0;
    default:
      return false;
  }
}
