import {
  MARKETING_AUTOMATION_ACTIONS,
  MARKETING_AUTOMATION_TRIGGERS,
  type MarketingAutomation,
  type MarketingAutomationAction,
  type MarketingAutomationStatus,
  type MarketingAutomationTrigger,
} from './marketing-automations-types';

/** Longitud máxima del nombre (MaxLength del DTO y varchar(255) de la entidad). */
export const AUTOMATION_NAME_MAX_LENGTH = 255;

/** Valor de enum snake_case → etiqueta legible genérica: "on_order_paid" → "On Order Paid". */
export function formatEnumLabel(value: string | null | undefined): string {
  if (!value) return '—';
  return value
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
}

export const TRIGGER_LABELS: Record<MarketingAutomationTrigger, string> = {
  on_order_paid: 'On Order Paid',
  on_new_customer: 'On New Customer',
  inactivity: 'Inactivity',
  birthday: 'Birthday',
};

export const ACTION_LABELS: Record<MarketingAutomationAction, string> = {
  send_email: 'Send Email',
  send_sms: 'Send SMS',
  assign_coupon: 'Assign Coupon',
  move_segment: 'Move Segment',
};

export const TRIGGER_ICONS: Record<MarketingAutomationTrigger, string> = {
  on_order_paid: 'payments',
  on_new_customer: 'person_add',
  inactivity: 'hourglass_empty',
  birthday: 'cake',
};

export const ACTION_ICONS: Record<MarketingAutomationAction, string> = {
  send_email: 'mail',
  send_sms: 'sms',
  assign_coupon: 'confirmation_number',
  move_segment: 'move_up',
};

/** Etiqueta del trigger ("On Order Paid"); valores desconocidos con el formato genérico. */
export const triggerLabel = (trigger: string): string =>
  TRIGGER_LABELS[trigger as MarketingAutomationTrigger] ?? formatEnumLabel(trigger);

/** Etiqueta de la acción ("Send Email"); valores desconocidos con el formato genérico. */
export const actionLabel = (action: string): string =>
  ACTION_LABELS[action as MarketingAutomationAction] ?? formatEnumLabel(action);

export const TRIGGER_OPTIONS = MARKETING_AUTOMATION_TRIGGERS.map((value) => ({ value, label: TRIGGER_LABELS[value] }));
export const ACTION_OPTIONS = MARKETING_AUTOMATION_ACTIONS.map((value) => ({ value, label: ACTION_LABELS[value] }));

/** Tags de enum: el trigger con el acento corporativo y la acción en neutro (mismo patrón que Billing). */
export const TRIGGER_TAG_CLASS = 'bg-[#ae001a]/10 text-[#ae001a] border-[#ae001a]/20';
export const ACTION_TAG_CLASS = 'bg-zinc-100 text-zinc-700 border-zinc-200';

/** Badges de status con color: ACTIVE (verde) y DELETED (rojo). */
export const STATUS_BADGE: Record<MarketingAutomationStatus, { label: string; className: string }> = {
  active: { label: 'ACTIVE', className: 'bg-emerald-100 text-emerald-800' },
  deleted: { label: 'DELETED', className: 'bg-red-100 text-red-800' },
};

export function statusBadge(status: string): { label: string; className: string } {
  return (
    STATUS_BADGE[status as MarketingAutomationStatus] ?? {
      label: String(status || 'unknown').toUpperCase(),
      className: 'bg-zinc-200 text-zinc-700',
    }
  );
}

/** Nombre visible de una automatización (con respaldo al ID si no tiene nombre). */
export const automationLabel = (automation: Pick<MarketingAutomation, 'id' | 'name'>): string =>
  automation.name?.trim() || `Automation #${automation.id}`;

/** Fecha corta legible; la cadena original si no se puede interpretar. */
export function formatAutomationDate(value?: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** action_payload (texto JSON) con sangría de 2 espacios; texto no-JSON tal cual; '' si no hay. */
export function formatActionPayload(raw: string | null | undefined): string {
  if (raw === null || raw === undefined || !raw.trim()) return '';
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

/**
 * Valida el payload escrito en el editor. Vacío → null (el PUT lo borra); JSON válido → texto
 * compacto (el back-end solo acepta strings que sean JSON válido).
 */
export function parseActionPayloadInput(text: string): { value: string | null } | { error: string } {
  if (!text.trim()) return { value: null };
  try {
    return { value: JSON.stringify(JSON.parse(text)) };
  } catch {
    return { error: 'Action payload must be valid JSON (e.g. {"template_id": 1}).' };
  }
}

/** Compara dos payloads por contenido JSON (ignora espacios y saltos de línea). */
export function samePayload(a: string | null | undefined, b: string | null | undefined): boolean {
  const canonical = (raw: string | null | undefined) => {
    if (raw === null || raw === undefined || !raw.trim()) return null;
    try {
      return JSON.stringify(JSON.parse(raw));
    } catch {
      return raw.trim();
    }
  };
  return canonical(a) === canonical(b);
}

// ── Quick Launch (Historia 9) ───────────────────────────────────────────────

/** Automatizaciones que se están ejecutando: active = true y sin baja lógica. */
export const isRunning = (automation: MarketingAutomation): boolean =>
  automation.active && automation.status === 'active';

export interface TriggerTestResult {
  trigger: MarketingAutomationTrigger;
  /** Automatizaciones que se dispararían (activas y con ese trigger), por ID. */
  firing: MarketingAutomation[];
  /** Con ese trigger pero pausadas (active = false): no se disparan. */
  paused: MarketingAutomation[];
}

/**
 * RUN TRIGGER TEST en seco: qué automatizaciones reaccionarían al trigger elegido y con qué acción
 * y payload. No ejecuta nada (el back-end no expone un endpoint de prueba de triggers).
 */
export function simulateTrigger(
  automations: MarketingAutomation[],
  trigger: MarketingAutomationTrigger,
): TriggerTestResult {
  const matching = automations
    .filter((automation) => automation.trigger === trigger && automation.status !== 'deleted')
    .sort((a, b) => a.id - b.id);
  return {
    trigger,
    firing: matching.filter((automation) => automation.active),
    paused: matching.filter((automation) => !automation.active),
  };
}

/** Columnas del CSV de configuración: los campos enlazados de MarketingAutomation. */
export const AUTOMATION_CONFIG_CSV_COLUMNS = [
  'id',
  'merchant_id',
  'name',
  'trigger',
  'action',
  'action_payload',
  'active',
  'status',
  'created_at',
  'updated_at',
] as const;

/**
 * Celda CSV (RFC 4180): entre comillas si lleva coma, comillas o salto de línea. Los textos que
 * empiezan por = + - @ se prefijan con ' para que una hoja de cálculo no los ejecute como fórmula.
 */
export function csvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return '';
  let text = String(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** CSV con la configuración de las automatizaciones (cabecera + una fila por automatización). */
export function buildAutomationsConfigCsv(automations: MarketingAutomation[]): string {
  const rows = automations.map((automation) =>
    AUTOMATION_CONFIG_CSV_COLUMNS.map((column) => csvCell(automation[column])).join(','),
  );
  return [AUTOMATION_CONFIG_CSV_COLUMNS.join(','), ...rows].join('\r\n');
}

/** Nombre del fichero exportado: marketing-automations-config-YYYY-MM-DD.csv (fecha local). */
export function automationsConfigFilename(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `marketing-automations-config-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.csv`;
}

/** Descarga un CSV en el navegador (UTF-8 con BOM para que Excel respete acentos). */
export function downloadCsv(filename: string, content: string): void {
  const blob = new Blob(['﻿', content], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}
