import type {
  MarketingCampaignAudience,
  MarketingCampaignAudienceStatus,
} from './marketing-campaign-audience-types';

/** Estados de seguimiento que resume el header, en el orden del embudo (FAILED al final). */
export const AUDIENCE_TRACKING_STATES = ['pending', 'sent', 'delivered', 'opened', 'clicked', 'failed'] as const;

export type AudienceTrackingState = (typeof AUDIENCE_TRACKING_STATES)[number];

export const isTrackingState = (status: MarketingCampaignAudienceStatus): status is AudienceTrackingState =>
  (AUDIENCE_TRACKING_STATES as readonly string[]).includes(status);

/**
 * Métricas de engagement de la audiencia. Fórmulas (los estados son excluyentes y el embudo es
 * PENDING → SENT → DELIVERED → OPENED → CLICKED; FAILED es un envío que no llegó):
 *
 * - total         = filas de audiencia (sin las dadas de baja, `deleted`).
 * - attempted     = filas despachadas = SENT + DELIVERED + OPENED + CLICKED + FAILED
 *                   (todo lo que salió de PENDING, incluidos los fallos).
 * - delivered     = filas que llegaron al cliente = DELIVERED + OPENED + CLICKED
 *                   (abrir o hacer clic implica que el mensaje se entregó).
 * - opened        = OPENED + CLICKED (un clic implica una apertura).
 * - clicked       = CLICKED.
 * - deliverySuccessRate = delivered ÷ attempted × 100
 * - openRate            = opened ÷ delivered × 100
 * - clickThroughRate    = clicked ÷ delivered × 100
 *
 * Una tasa cuyo denominador es 0 vale `null` (no hay base para calcularla; la UI muestra "—").
 */
export interface AudienceMetrics {
  total: number;
  counts: Record<AudienceTrackingState, number>;
  attempted: number;
  delivered: number;
  opened: number;
  clicked: number;
  deliverySuccessRate: number | null;
  openRate: number | null;
  clickThroughRate: number | null;
}

const emptyCounts = (): Record<AudienceTrackingState, number> => ({
  pending: 0,
  sent: 0,
  delivered: 0,
  opened: 0,
  clicked: 0,
  failed: 0,
});

/** Porcentaje (0–100) o null si el denominador es 0. */
export const percentage = (part: number, whole: number): number | null =>
  whole > 0 ? (part / whole) * 100 : null;

export function computeAudienceMetrics(rows: readonly MarketingCampaignAudience[]): AudienceMetrics {
  const counts = emptyCounts();
  for (const row of rows) {
    if (isTrackingState(row.status)) counts[row.status] += 1;
  }

  const total = AUDIENCE_TRACKING_STATES.reduce((sum, state) => sum + counts[state], 0);
  const attempted = total - counts.pending;
  const delivered = counts.delivered + counts.opened + counts.clicked;
  const opened = counts.opened + counts.clicked;
  const clicked = counts.clicked;

  return {
    total,
    counts,
    attempted,
    delivered,
    opened,
    clicked,
    deliverySuccessRate: percentage(delivered, attempted),
    openRate: percentage(opened, delivered),
    clickThroughRate: percentage(clicked, delivered),
  };
}

const RATE_FORMAT = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });

/** "66.7%", "100%"… o "—" cuando la tasa no se puede calcular (denominador 0). */
export const formatRate = (rate: number | null): string => (rate === null ? '—' : `${RATE_FORMAT.format(rate)}%`);

export interface AudienceFilters {
  /** Texto libre: un ID de cliente (exacto, admite "#42") o el nombre de un estado ("fail"). */
  search: string;
  /** Estado de seguimiento elegido en el header ('' = todos). */
  status: AudienceTrackingState | '';
}

export const hasAudienceFilters = (filters: AudienceFilters): boolean =>
  Boolean(filters.search.trim() || filters.status);

/**
 * Filtro del grid (Historia 13: búsqueda por ID de cliente o estado). Un texto numérico busca el
 * ID de cliente exacto ("42" no trae al 142); un texto alfabético busca estados por prefijo
 * ("fail" → FAILED, "deliv" → DELIVERED). Se combina (Y) con el estado elegido en los chips.
 */
export function filterAudienceRows(
  rows: readonly MarketingCampaignAudience[],
  filters: AudienceFilters,
): MarketingCampaignAudience[] {
  const query = filters.search.trim().toLowerCase().replace(/^#/, '');
  const numeric = /^\d+$/.test(query);
  return rows.filter((row) => {
    if (filters.status && row.status !== filters.status) return false;
    if (!query) return true;
    if (numeric) return row.customer_id === Number(query);
    return row.status.startsWith(query);
  });
}
