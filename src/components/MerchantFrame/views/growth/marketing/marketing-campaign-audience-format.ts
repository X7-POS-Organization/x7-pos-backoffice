import type {
  MarketingCampaignAudience,
  MarketingCampaignAudienceStatus,
} from './marketing-campaign-audience-types';

export interface AudienceStatusMeta {
  /** Etiqueta en mayúsculas (PENDING, SENT…), igual que en la historia. */
  label: string;
  icon: string;
  /** Punto de color de los chips del header. */
  dot: string;
  /** Píldora de estado del grid. */
  pill: string;
}

export const AUDIENCE_STATUS_META: Record<MarketingCampaignAudienceStatus, AudienceStatusMeta> = {
  pending: { label: 'PENDING', icon: 'schedule', dot: 'bg-zinc-400', pill: 'bg-zinc-200 text-zinc-700' },
  sent: { label: 'SENT', icon: 'send', dot: 'bg-sky-500', pill: 'bg-sky-100 text-sky-800' },
  delivered: {
    label: 'DELIVERED',
    icon: 'mark_email_read',
    dot: 'bg-emerald-500',
    pill: 'bg-emerald-100 text-emerald-800',
  },
  opened: { label: 'OPENED', icon: 'drafts', dot: 'bg-amber-500', pill: 'bg-amber-100 text-amber-800' },
  clicked: { label: 'CLICKED', icon: 'ads_click', dot: 'bg-violet-500', pill: 'bg-violet-100 text-violet-800' },
  failed: { label: 'FAILED', icon: 'error', dot: 'bg-red-600', pill: 'bg-red-100 text-red-800' },
  deleted: { label: 'DELETED', icon: 'delete', dot: 'bg-zinc-300', pill: 'bg-zinc-100 text-zinc-500' },
};

/** Fases de entrega del mensaje, en orden, con el campo de su timestamp en la fila. */
export const DELIVERY_PHASES = [
  { key: 'sent', field: 'sent_at', label: 'Sent' },
  { key: 'delivered', field: 'delivered_at', label: 'Delivered' },
  { key: 'opened', field: 'opened_at', label: 'Opened' },
  { key: 'clicked', field: 'clicked_at', label: 'Clicked' },
] as const satisfies readonly { key: string; field: keyof MarketingCampaignAudience; label: string }[];

export type DeliveryPhase = (typeof DELIVERY_PHASES)[number];
export type DeliveryPhaseKey = DeliveryPhase['key'];

/**
 * Estado de una fase en una fila:
 * - `reached`: la fase ocurrió (tiene timestamp o el estado de la fila ya la dejó atrás).
 * - `failed`: primera fase no alcanzada de una fila FAILED (donde se cortó la entrega).
 * - `pending`: la fase aún no ocurrió.
 */
export type DeliveryPhaseState = 'reached' | 'failed' | 'pending';

export interface DeliveryPhaseInfo {
  phase: DeliveryPhase;
  state: DeliveryPhaseState;
  /** Timestamp ISO de la fase (null si el back-end no lo registró). */
  at: string | null;
}

/** Fases que deja atrás cada estado (PENDING ninguna, CLICKED las cuatro; FAILED solo por timestamp). */
const PHASES_REACHED_BY_STATUS: Record<MarketingCampaignAudienceStatus, number> = {
  pending: 0,
  sent: 1,
  delivered: 2,
  opened: 3,
  clicked: 4,
  failed: 0,
  deleted: 0,
};

/** Indicador de cada fase de entrega (Sent, Delivered, Opened, Clicked) de una fila. */
export function deliveryPhases(row: MarketingCampaignAudience): DeliveryPhaseInfo[] {
  // PENDING = en cola de envío. Una fila reintentada (FAILED → PENDING) conserva el sent_at del
  // intento fallido porque la API no permite borrarlo: no cuenta como fase alcanzada.
  if (row.status === 'pending') {
    return DELIVERY_PHASES.map((phase): DeliveryPhaseInfo => ({ phase, state: 'pending', at: null }));
  }
  const reachedByStatus = PHASES_REACHED_BY_STATUS[row.status];
  let failureMarked = false;
  return DELIVERY_PHASES.map((phase, index): DeliveryPhaseInfo => {
    const at = row[phase.field];
    if (at || index < reachedByStatus) return { phase, state: 'reached', at };
    if (row.status === 'failed' && !failureMarked) {
      failureMarked = true;
      return { phase, state: 'failed', at: null };
    }
    return { phase, state: 'pending', at: null };
  });
}

/**
 * Fecha y hora por separado para las celdas de fase del grid (dos líneas): así las cuatro
 * columnas de fase caben a 1440 px sin scroll horizontal. null si el valor no es una fecha.
 */
export function audienceTimestampParts(value: string): { date: string; time: string } | null {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return {
    date: date.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: '2-digit' }),
    time: date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
  };
}

/** "Dec 01, 2026, 10:00 AM" (hora local) o "—". */
export function formatAudienceTimestamp(value: string | null): string {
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
