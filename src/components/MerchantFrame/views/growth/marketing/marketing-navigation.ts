// Navegación del Marketing System (Growth): las 9 pantallas que enlaza la barra inferior
// MarketingNavHub, en el orden de la épica, con su URL directa (/app/marketing-system/<featureId>).

export const MARKETING_APP_ID = 'marketing-system';
export const MARKETING_HUB_ID = 'marketing-system-hub';
export const MARKETING_HUB_LABEL = 'MARKETING SYSTEM COMMAND HUB';
/** Categoría del menú lateral a la que pertenecen las pantallas de marketing. */
export const MARKETING_CATEGORY = 'growth';

export type MarketingFeatureId =
  | 'marketing-automation'
  | 'marketing-automation-action'
  | 'marketing-campaign'
  | 'marketing-campaign-audience'
  | 'marketing-coupon'
  | 'marketing-coupon-redemption'
  | 'marketing-message-log'
  | 'marketing-segment'
  | 'marketing-segment-rule';

/** Pantalla Automations: destino del aviso "sin automatizaciones" de Automation Actions. */
export const MARKETING_AUTOMATIONS_FEATURE_ID: MarketingFeatureId = 'marketing-automation';

export interface MarketingFeatureLink {
  featureId: MarketingFeatureId;
  /** Texto de la opción en la barra inferior. */
  label: string;
  icon: string;
  /** URL directa de la pantalla (deep link registrado en merchant-routes.ts). */
  path: string;
}

const link = (featureId: MarketingFeatureId, label: string, icon: string): MarketingFeatureLink => ({
  featureId,
  label,
  icon,
  path: `/app/${MARKETING_APP_ID}/${featureId}`,
});

/** Las 9 pantallas del Marketing System, en el orden en que las muestra la NavHub. */
export const MARKETING_FEATURE_LINKS: readonly MarketingFeatureLink[] = [
  link('marketing-automation', 'Automations', 'smart_toy'),
  link('marketing-automation-action', 'Automation Actions', 'play_arrow'),
  link('marketing-campaign', 'Campaigns', 'campaign'),
  link('marketing-campaign-audience', 'Campaign Audience', 'groups'),
  link('marketing-coupon', 'Coupons', 'confirmation_number'),
  link('marketing-coupon-redemption', 'Coupon Redemptions', 'redeem'),
  link('marketing-message-log', 'Message Logs', 'forum'),
  link('marketing-segment', 'Segments', 'pie_chart'),
  link('marketing-segment-rule', 'Segment Rules', 'rule'),
];

export const isMarketingFeature = (featureId: string): featureId is MarketingFeatureId =>
  MARKETING_FEATURE_LINKS.some((feature) => feature.featureId === featureId);

/** URL del MARKETING SYSTEM COMMAND HUB (la misma que usa el menú lateral). */
export const MARKETING_HUB_PATH = `/app/${MARKETING_APP_ID}`;

/**
 * URL propia de una pantalla del Marketing System o de su hub; null para cualquier otra.
 * La navegación SPA (hub, NavHub) lleva a esta URL en vez de a /dashboard: así la barra de
 * direcciones coincide con el href de los enlaces y la pantalla se puede recargar o compartir.
 */
export function marketingPathForFeature(featureId: string): string | null {
  if (featureId === MARKETING_HUB_ID) return MARKETING_HUB_PATH;
  return MARKETING_FEATURE_LINKS.find((feature) => feature.featureId === featureId)?.path ?? null;
}
