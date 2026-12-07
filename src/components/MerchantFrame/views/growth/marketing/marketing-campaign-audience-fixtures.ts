// Datos de prueba de Campaign Audience (solo los usan los tests).
import type { MarketingCampaignAudience, MarketingCampaignAudienceStatus } from './marketing-campaign-audience-types';

/** Fila interna (snake_case) con valores por defecto. */
export function audienceRow(overrides: Partial<MarketingCampaignAudience> = {}): MarketingCampaignAudience {
  return {
    id: 1,
    marketing_campaign_id: 7,
    customer_id: 42,
    status: 'pending',
    sent_at: null,
    delivered_at: null,
    opened_at: null,
    clicked_at: null,
    error_message: null,
    campaign_name: 'Summer Sale',
    campaign_channel: 'email',
    customer_name: 'Ana Pérez',
    customer_email: 'ana@example.com',
    created_at: '2026-11-30T12:00:00.000Z',
    updated_at: '2026-11-30T12:00:00.000Z',
    ...overrides,
  };
}

/** Filas con un estado dado (ids consecutivos desde `firstId`). */
export function rowsWithStatus(
  status: MarketingCampaignAudienceStatus,
  count: number,
  firstId: number,
  overrides: Partial<MarketingCampaignAudience> = {},
): MarketingCampaignAudience[] {
  return Array.from({ length: count }, (_, i) =>
    audienceRow({ id: firstId + i, customer_id: firstId + i, status, ...overrides }),
  );
}

/** Entrada tal como la responde el back-end (formatMarketingCampaignAudienceResponse, camelCase). */
export function rawAudience(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 1,
    marketingCampaignId: 7,
    marketingCampaign: { id: 7, name: 'Summer Sale', channel: 'email' },
    customerId: 42,
    customer: { id: 42, name: 'Ana Pérez', email: 'ana@example.com' },
    status: 'pending',
    sentAt: null,
    deliveredAt: null,
    openedAt: null,
    clickedAt: null,
    errorMessage: null,
    createdAt: '2026-11-30T12:00:00.000Z',
    updatedAt: '2026-11-30T12:00:00.000Z',
    ...overrides,
  };
}

/** Sobre paginado de GET /marketing-campaign-audience. */
export function audiencePage(
  data: Record<string, unknown>[],
  meta: Partial<{ page: number; limit: number; total: number; totalPages: number }> = {},
) {
  const page = meta.page ?? 1;
  const limit = meta.limit ?? 100;
  const total = meta.total ?? data.length;
  const totalPages = meta.totalPages ?? Math.ceil(total / limit);
  return {
    statusCode: 200,
    message: 'Marketing campaign audience entries retrieved successfully',
    data,
    paginationMeta: { page, limit, total, totalPages, hasNext: page < totalPages, hasPrev: page > 1 },
  };
}
