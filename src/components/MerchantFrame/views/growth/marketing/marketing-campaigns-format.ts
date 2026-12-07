import type {
  MarketingCampaignChannel,
  MarketingCampaignStatus,
  MarketingCampaignVisibleStatus,
} from './marketing-campaigns-types';

// Etiquetas, estilos, fechas y validaciones compartidas por el header, el grid y los paneles
// de Marketing Campaigns.

/** Etiqueta de cada estado tal como la enumera la historia (Draft, Scheduled, Sent, Cancelled). */
export const CAMPAIGN_STATUS_LABELS: Record<MarketingCampaignStatus, string> = {
  draft: 'Draft',
  scheduled: 'Scheduled',
  sent: 'Sent',
  cancelled: 'Cancelled',
  deleted: 'Deleted',
};

/** Etiqueta en mayúsculas de cada estado para los indicadores del header. */
export const CAMPAIGN_STATUS_KPI_LABELS: Record<MarketingCampaignVisibleStatus, string> = {
  draft: 'DRAFT',
  scheduled: 'SCHEDULED',
  sent: 'SENT',
  cancelled: 'CANCELLED',
};

export const CAMPAIGN_STATUS_ICONS: Record<MarketingCampaignStatus, string> = {
  draft: 'edit_note',
  scheduled: 'schedule',
  sent: 'task_alt',
  cancelled: 'cancel',
  deleted: 'delete',
};

/** Etiqueta en mayúsculas de cada canal (valores del enum del back-end). */
export const CAMPAIGN_CHANNEL_LABELS: Record<MarketingCampaignChannel, string> = {
  email: 'EMAIL',
  sms: 'SMS',
  push: 'PUSH',
  inapp: 'INAPP',
  popup: 'POPUP',
};

/** Nombre legible del canal (opciones del formulario). */
export const CAMPAIGN_CHANNEL_NAMES: Record<MarketingCampaignChannel, string> = {
  email: 'Email',
  sms: 'SMS',
  push: 'Push notification',
  inapp: 'In-app message',
  popup: 'Pop-up',
};

export const CAMPAIGN_CHANNEL_ICONS: Record<MarketingCampaignChannel, string> = {
  email: 'mail',
  sms: 'sms',
  push: 'notifications_active',
  inapp: 'smartphone',
  popup: 'web_asset',
};

/** Etiqueta del canal; un valor desconocido se muestra tal cual en mayúsculas. */
export const channelLabel = (channel: string): string =>
  CAMPAIGN_CHANNEL_LABELS[channel as MarketingCampaignChannel] ?? channel.toUpperCase();

/** Fecha y hora legibles (en-US); '—' si no hay valor. */
export function formatCampaignDate(value?: string | null): string {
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

const pad = (n: number) => String(n).padStart(2, '0');

/** Valor de un `<input type="datetime-local">` (hora local, sin segundos) para una fecha. */
export function toDateTimeLocalValue(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(
    date.getMinutes(),
  )}`;
}

/** Convierte el valor de un datetime-local (hora local) a ISO 8601 UTC; null si no es válido. */
export function dateTimeLocalToIso(value: string): string | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** Longitud máxima del nombre (VARCHAR(255) y MaxLength(255) del DTO). */
export const CAMPAIGN_NAME_MAX_LENGTH = 255;

export interface CampaignFormValues {
  name: string;
  channel: string;
  content: string;
  /** Valor del datetime-local ('' = sin programar). */
  scheduledAt: string;
}

export type CampaignFormErrors = Partial<Record<keyof CampaignFormValues, string>>;

const CHANNEL_VALUES = Object.keys(CAMPAIGN_CHANNEL_LABELS);

/** Valida una fecha de envío: obligatoria si `required`, válida y en el futuro. */
export function validateSendDate(value: string, now: Date = new Date(), required = false): string | undefined {
  if (!value) return required ? 'Pick the send date and time.' : undefined;
  const iso = dateTimeLocalToIso(value);
  if (!iso) return 'Enter a valid date and time.';
  if (new Date(iso).getTime() <= now.getTime()) return 'The send date must be in the future.';
  return undefined;
}

/**
 * Reglas de CreateMarketingCampaignDto y del servicio: nombre obligatorio (sin espacios) de hasta
 * 255 caracteres, canal del enum, contenido obligatorio y fecha ISO opcional (aquí, además, futura).
 */
export function validateCampaignForm(values: CampaignFormValues, now: Date = new Date()): CampaignFormErrors {
  const errors: CampaignFormErrors = {};
  const name = values.name.trim();
  if (!name) errors.name = 'Name cannot be empty.';
  else if (name.length > CAMPAIGN_NAME_MAX_LENGTH)
    errors.name = `Name cannot exceed ${CAMPAIGN_NAME_MAX_LENGTH} characters.`;
  if (!CHANNEL_VALUES.includes(values.channel)) errors.channel = 'Select a channel.';
  if (!values.content.trim()) errors.content = 'Content cannot be empty.';
  const dateError = validateSendDate(values.scheduledAt, now);
  if (dateError) errors.scheduledAt = dateError;
  return errors;
}

/** Porcentaje entero de `part` sobre `total` (0 si no hay total). */
export const percentOf = (part: number, total: number): number =>
  total > 0 ? Math.round((part / total) * 100) : 0;

/** Estilo de la pill de cada estado (mismo color que su tarjeta KPI del header). */
export const CAMPAIGN_STATUS_PILL: Record<MarketingCampaignStatus, string> = {
  draft: 'bg-sky-50 text-sky-800 border-sky-200',
  scheduled: 'bg-amber-50 text-amber-800 border-amber-200',
  sent: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  cancelled: 'bg-zinc-100 text-zinc-600 border-zinc-300',
  deleted: 'bg-red-50 text-red-700 border-red-200',
};

/** Longitud del extracto de contenido que muestra el grid. */
export const CONTENT_EXCERPT_LENGTH = 60;

/** Contenido en una línea (espacios y saltos de línea colapsados). */
export const singleLine = (text: string): string => text.replace(/\s+/g, ' ').trim();

/**
 * Extracto del contenido: una línea de hasta `max` caracteres, cortada en el último espacio
 * cercano y terminada en "…". `truncated` indica si se recortó (el grid ofrece entonces el
 * texto completo en un tooltip).
 */
export function contentExcerpt(
  content: string,
  max: number = CONTENT_EXCERPT_LENGTH,
): { text: string; truncated: boolean } {
  const line = singleLine(content);
  if (line.length <= max) return { text: line, truncated: false };
  let cut = line.slice(0, max);
  const lastSpace = cut.lastIndexOf(' ');
  if (lastSpace >= max - 15) cut = cut.slice(0, lastSpace);
  return { text: `${cut.replace(/[\s.,;:!?-]+$/, '')}…`, truncated: true };
}

/**
 * Transiciones de estado que ofrece el grid: SENT es final, una campaña cancelada solo se
 * reabre como DRAFT y SCHEDULED exige una fecha de envío futura.
 */
const STATUS_TRANSITIONS: Record<MarketingCampaignStatus, readonly MarketingCampaignStatus[]> = {
  draft: ['scheduled', 'sent', 'cancelled'],
  scheduled: ['draft', 'sent', 'cancelled'],
  sent: [],
  cancelled: ['draft'],
  deleted: [],
};

/** Motivo por el que una campaña no puede pasar a `target` (null si la transición está permitida). */
export function statusChangeBlockReason(
  campaign: { status: MarketingCampaignStatus; scheduled_at: string | null },
  target: MarketingCampaignStatus,
  now: number = Date.now(),
): string | null {
  if (campaign.status === target) return 'Current status.';
  if (campaign.status === 'sent') return 'Sent campaigns are final.';
  if (!STATUS_TRANSITIONS[campaign.status].includes(target)) return 'Cancelled campaigns can only be reopened as draft.';
  if (target === 'scheduled') {
    if (!campaign.scheduled_at) return 'Scheduling needs a send date.';
    if (Date.parse(campaign.scheduled_at) <= now) return 'The send date has already passed.';
  }
  return null;
}
