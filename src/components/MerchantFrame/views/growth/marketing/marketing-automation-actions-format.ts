import type { MarketingAutomationActionType } from './marketing-automation-actions-types';

// Presentación de Marketing Automation Actions: etiqueta, icono y color de cada action_type.

export const ACTION_TYPE_LABELS: Record<MarketingAutomationActionType, string> = {
  send_email: 'Send email',
  send_sms: 'Send SMS',
  send_push: 'Send push',
  assign_coupon: 'Assign coupon',
  remove_coupon: 'Remove coupon',
  add_to_segment: 'Add to segment',
  remove_from_segment: 'Remove from segment',
  add_loyalty_points: 'Add loyalty points',
  notify_manager: 'Notify manager',
  webhook: 'Webhook',
};

export const ACTION_TYPE_ICONS: Record<MarketingAutomationActionType, string> = {
  send_email: 'mail',
  send_sms: 'sms',
  send_push: 'notifications_active',
  assign_coupon: 'confirmation_number',
  remove_coupon: 'remove_circle',
  add_to_segment: 'group_add',
  remove_from_segment: 'group_remove',
  add_loyalty_points: 'loyalty',
  notify_manager: 'support_agent',
  webhook: 'webhook',
};

// Familias de color: mensajería (sky), cupones (amber), segmentos (violet), fidelización
// (emerald), aviso interno (rojo corporativo) e integración (zinc).
const MESSAGING = 'bg-sky-50 text-sky-800 border-sky-200';
const COUPONS = 'bg-amber-50 text-amber-800 border-amber-200';
const SEGMENTS = 'bg-violet-50 text-violet-800 border-violet-200';

export const ACTION_TYPE_BADGE: Record<MarketingAutomationActionType, string> = {
  send_email: MESSAGING,
  send_sms: MESSAGING,
  send_push: MESSAGING,
  assign_coupon: COUPONS,
  remove_coupon: COUPONS,
  add_to_segment: SEGMENTS,
  remove_from_segment: SEGMENTS,
  add_loyalty_points: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  notify_manager: 'bg-[#ae001a]/10 text-[#ae001a] border-[#ae001a]/20',
  webhook: 'bg-zinc-100 text-zinc-700 border-zinc-200',
};

const FALLBACK_BADGE = 'bg-zinc-100 text-zinc-700 border-zinc-200';

const isKnownType = (type: string): type is MarketingAutomationActionType =>
  Object.prototype.hasOwnProperty.call(ACTION_TYPE_LABELS, type);

/** "add_to_segment" → "Add to segment"; un tipo fuera del enum se humaniza igual. */
export function actionTypeLabel(type: string): string {
  if (isKnownType(type)) return ACTION_TYPE_LABELS[type];
  const text = type.replace(/_/g, ' ').trim();
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : 'Unknown';
}

export function actionTypeIcon(type: string): string {
  return isKnownType(type) ? ACTION_TYPE_ICONS[type] : 'bolt';
}

export function actionTypeBadge(type: string): string {
  return isKnownType(type) ? ACTION_TYPE_BADGE[type] : FALLBACK_BADGE;
}

// ---- Grid (Historia 6) ----

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/**
 * delay_seconds en lenguaje natural: 3600 → "1 hour", 90 → "1 min 30 s", 86400 → "1 day",
 * 5400 → "1 hour 30 min". 0, null o negativo → "Immediate" (la acción no espera).
 */
export function formatDelaySeconds(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds) || seconds <= 0) return 'Immediate';
  let rest = Math.round(seconds);
  const days = Math.floor(rest / 86_400);
  rest %= 86_400;
  const hours = Math.floor(rest / 3_600);
  rest %= 3_600;
  const minutes = Math.floor(rest / 60);
  const secs = rest % 60;
  const parts: string[] = [];
  if (days) parts.push(plural(days, 'day', 'days'));
  if (hours) parts.push(plural(hours, 'hour', 'hours'));
  if (minutes) parts.push(`${minutes} min`);
  if (secs) parts.push(`${secs} s`);
  return parts.length > 0 ? parts.join(' ') : 'Immediate';
}

/** Segundos tal cual, con separador de miles ("3,600 s"); null → "not set". */
export function formatRawSeconds(seconds: number | null | undefined): string {
  return seconds === null || seconds === undefined ? 'not set' : `${seconds.toLocaleString('en-US')} s`;
}

/**
 * Orden del grid: sequence ascendente; a igual paso, automation_id ascendente y después id.
 * Es determinista (el back-end solo ordena por sequence, sin desempate).
 */
export function compareAutomationActions(
  a: { sequence: number; automation_id: number; id: number },
  b: { sequence: number; automation_id: number; id: number },
): number {
  return a.sequence - b.sequence || a.automation_id - b.automation_id || a.id - b.id;
}

export function sortAutomationActions<T extends { sequence: number; automation_id: number; id: number }>(
  rows: readonly T[],
): T[] {
  return [...rows].sort(compareAutomationActions);
}

/** Fecha corta legible ("Nov 21, 2026, 09:30 AM"); la cadena original si no se puede leer. */
export function formatActionDate(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function parsePayload(payload: string): unknown {
  try {
    return JSON.parse(payload);
  } catch {
    return undefined;
  }
}

/** Payload legible para el detalle: JSON indentado o el texto tal cual si no es JSON. */
export function formatPayload(payload: string | null | undefined): string | null {
  if (!payload || !payload.trim()) return null;
  const parsed = parsePayload(payload);
  return parsed === undefined ? payload : JSON.stringify(parsed, null, 2);
}

/** Resumen corto del payload para la fila ("template_id: 1 · subject: Welcome!"). */
export function summarizePayload(payload: string | null | undefined, maxLength = 48): string {
  if (!payload || !payload.trim()) return '';
  const parsed = parsePayload(payload);
  const text =
    parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? Object.entries(parsed as Record<string, unknown>)
          .map(([key, value]) => `${key}: ${value !== null && typeof value === 'object' ? JSON.stringify(value) : String(value)}`)
          .join(' · ')
      : parsed === undefined
        ? payload
        : JSON.stringify(parsed);
  return text.length > maxLength ? `${text.slice(0, maxLength - 1)}…` : text;
}

/** A qué apunta target_id según el tipo de acción (cupón o segmento); null si es genérico. */
export function targetKind(type: string): string | null {
  if (type === 'assign_coupon' || type === 'remove_coupon') return 'Coupon';
  if (type === 'add_to_segment' || type === 'remove_from_segment') return 'Segment';
  return null;
}
