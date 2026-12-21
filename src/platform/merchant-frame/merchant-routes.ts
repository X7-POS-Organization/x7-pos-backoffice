import { featureIdForDeliveryPath } from '@/modules/commerce/delivery-management/lib/delivery-navigation';
import { featureIdForReservationPath } from '@/modules/restaurant-operations/reservations/lib/reservation-navigation';
import {
  PLATFORM_SAAS_CATEGORY,
  matchPlatformSaasRoute,
} from '@/modules/platform-saas/companies/lib/platform-saas-routes';
import {
  MARKETING_CATEGORY,
  MARKETING_FEATURE_LINKS,
} from '@/components/MerchantFrame/views/growth/marketing/marketing-navigation';

/**
 * Rutas del backoffice del merchant. Todas renderizan MerchantFrame; la URL solo decide qué
 * categoría y pestaña se abren. App.tsx registra las rutas a partir de esta misma tabla, así que
 * una URL nueva se añade aquí y nada más.
 */

export interface RouteNav {
  category: string;
  tab: string;
  planId?: string | number;
  companyId?: string | number;
}

export interface NavigationLocationState {
  activeTab?: string;
  activeCategory?: string;
  merchantId?: string | number;
  companyId?: string | number;
}

const OPS = 'restaurant-operations';

function routes(category: string, tab: string, ...paths: string[]): Array<[string, RouteNav]> {
  return paths.map((path) => [path, { category, tab }]);
}

const EXACT_ROUTES: Record<string, RouteNav> = Object.fromEntries([
  ...routes('legal', 'privacy-policy', '/legal/privacy-policy'),
  ...routes('legal', 'terms-of-service', '/legal/terms-of-service'),
  ...routes('support', 'help-center', '/support/help-center'),

  ...routes('platformsaas', 'merchant-directory', '/dashboard/merchants'),
  ...routes('platformsaas', 'user-management', '/dashboard/users'),
  ...routes('platformsaas', 'company-profile', '/dashboard/company-profile'),
  ...routes('platformsaas', 'company-configurations', '/dashboard/company-configurations'),
  ...routes('platformsaas', 'subscription-system-hub', '/platform-saas/subscription/hub', '/subscription/hub'),
  ...routes('platformsaas', 'sub-plans-core', '/platform-saas/subscription/plans', '/subscription/plans'),
  ...routes('platformsaas', 'apps-config', '/platform-saas/subscription/applications', '/subscription/applications'),
  ...routes('platformsaas', 'features-control', '/platform-saas/subscription/features', '/subscription/features'),
  ...routes('platformsaas', 'plan-apps-rules', '/platform-saas/subscription/plan-applications', '/subscription/plan-applications'),
  ...routes('platformsaas', 'plan-applications-association', '/platform-saas/subscription/plan-applications-association', '/subscription/plan-applications-association'),
  ...routes('platformsaas', 'plan-features-mapping', '/platform-saas/subscription/plan-features', '/subscription/plan-features'),
  ...routes('platformsaas', 'plan-features-association', '/platform-saas/subscription/plan-features-association', '/subscription/plan-features-association'),
  ...routes('platformsaas', 'company-subscriptions', '/platform-saas/subscription/company-subscriptions', '/subscription/company-subscriptions'),
  ...routes('platformsaas', 'company-subscription-detail', '/platform-saas/subscription/company-subscription', '/platform-saas/companies/subscription'),
  ...routes('platformsaas', 'subscription-applications-inquiry', '/platform-saas/subscription/company-applications', '/subscription/company-applications'),
  ...routes('platformsaas', 'merchant-subs-link', '/platform-saas/subscription/merchant-subscriptions', '/subscription/merchant-subscriptions'),
  ...routes('platformsaas', 'sub-payments-billing', '/platform-saas/subscription/payments', '/subscription/payments'),
  ...routes('platformsaas', 'sub-apps-mapping', '/platform-saas/subscription/subscription-applications', '/subscription/subscription-applications'),
  ...routes('platformsaas', 'subscription-audit-logs', '/platform-saas/subscription/audit-logs', '/subscription/audit-logs'),
  ...routes('merchant-portal', 'merchant-directory', '/dashboard/merchants'),
  ...routes('merchant-portal', 'user-management', '/dashboard/users'),
  ...routes('merchant-portal', 'company-profile', '/dashboard/company-profile'),
  ...routes('merchant-portal', 'company-configurations', '/dashboard/company-configurations'),

  ...routes('core', 'customers', '/customers', '/core/customers', '/dashboard/customers', '/business-partners/customers'),
  ...routes('core', 'suppliers', '/suppliers', '/core/suppliers', '/dashboard/suppliers', '/business-partners/suppliers'),
  ...routes('core', 'journal-entries', '/inventory/journal-entries'),
  ...routes('core', 'billing-financial-sync', '/app/billing-transactions/billing-financial-sync'),
  ...routes('core', 'receipt-taxes', '/app/billing-transactions/receipt-taxes'),
  ...routes('core', 'receipt-items', '/app/billing-transactions/receipt-items'),
  ...routes('core', 'billing-partner-sync', '/app/billing-transactions/billing-partner-sync', '/billing/partner-sync'),
  ...routes('core', 'billing-inventory-sync', '/billing/inventory-sync', '/app/billing-transactions/billing-inventory-sync'),
  ...routes('core', 'receipt-orders', '/app/billing-transactions/receipt-orders', '/billing/receipts'),
  ...routes('core', 'billing-reports', '/app/billing-transactions/billing-reports'),

  // Growth - Marketing System: URL directa de cada pantalla (/app/marketing-system/<featureId>)
  ...MARKETING_FEATURE_LINKS.flatMap((feature) =>
    routes(MARKETING_CATEGORY, feature.featureId, feature.path),
  ),

  // Personal: turnos y asistencia
  ...routes(OPS, 'staff-roster', '/staff-management/schedule/roster'),
  ...routes(OPS, 'shift-assignment', '/staff-management/schedule/assignments'),
  ...routes(OPS, 'daily-timeline', '/staff-management/schedule/daily', '/staff-management/schedule/timeline'),
  ...routes(OPS, 'shifts', '/staff-management/schedule/shifts', '/staff-management/schedule/scheduler'),
  ...routes(OPS, 'staff-swaps', '/staff-management/schedule/swaps'),
  ...routes(OPS, 'open-shifts', '/staff-management/schedule/marketplace', '/staff-management/schedule/open-shifts'),
  ...routes(OPS, 'labor-forecasting', '/staff-management/schedule/labor-forecasting', '/staff-management/schedule/forecasting'),
  ...routes(OPS, 'my-schedule', '/staff-management/schedule/me'),
  ...routes(OPS, 'collaborators-time-entries', '/staff-management/attendance/ledger'),
  ...routes(OPS, 'time-clock-kiosk', '/staff-management/attendance/kiosk'),

  // Propinas y caja
  ...routes(OPS, 'tips-ledger', '/store-operations/tips-ledger', '/tips/ledger'),
  ...routes(OPS, 'tips-allocations', '/store-operations/tips-allocations', '/tips/allocations'),
  ...routes(OPS, 'tips-pools', '/store-operations/tips-pools', '/store-operations/tip-pools', '/tips/pools'),
  ...routes(OPS, 'tips-pool-members', '/store-operations/tips-pool-members', '/store-operations/tip-pool-members', '/tips/pool-members'),
  ...routes(OPS, 'tips-settlements', '/store-operations/tips-settlements', '/store-operations/tip-settlements', '/tips/settlements'),
  ...routes(OPS, 'tips-cash-movements', '/tips/cash-movements', '/store-operations/tips-cash-movements', '/store-operations/cash-tip-movements'),
  ...routes(OPS, 'cash-movements', '/store-operations/cash-movements'),

  // Productos e inventario
  ...routes('inventory', 'products', '/dashboard/products'),
  ...routes('inventory', 'categories', '/dashboard/categories'),
  ...routes('inventory', 'raw-materials', '/dashboard/raw-materials', '/inventory/raw-materials'),
  ...routes('inventory', 'raw-material-categories', '/dashboard/raw-material-categories'),
  ...routes('inventory', 'recipes', '/dashboard/recipes', '/inventory/recipes'),
  ...routes('inventory', 'stock-inventory', '/dashboard/stock-inventory', '/inventory/stocks', '/inventory/stock-balance', '/inventory/stock-inventory'),
  ...routes('inventory', 'stock-movements', '/dashboard/stock-movements', '/inventory/stock-movements'),
  ...routes('inventory', 'movements', '/inventory/movements'),
  ...routes('inventory', 'locations', '/dashboard/locations', '/inventory/locations'),
  ...routes('inventory', 'purchase-orders', '/dashboard/purchase-orders', '/inventory/purchase-orders'),
  ...routes('inventory', 'inventory-dashboard', '/inventory/dashboard', '/inventory/hub', '/dashboard/inventory'),
  ...routes('inventory', 'raw-materials-dashboard', '/inventory/raw-materials-dashboard', '/inventory/raw-materials/dashboard', '/dashboard/raw-materials-hub'),

  // Commerce
  ...routes('commerce', 'qr-code-locations', '/qr-code/locations', '/dashboard/qr-locations', '/qr-code-locations'),
  ...routes('commerce', 'qr-code-menus', '/qr-code/menus', '/dashboard/qr-menus', '/qr-code-menus'),
  ...routes('commerce', 'qr-code-menu-sections', '/qr-code/menu-sections'),
  ...routes('commerce', 'qr-code-menu-items', '/qr-code/menu-items'),
  ...routes('commerce', 'qr-code-deployments', '/qr-code/deployments'),
  ...routes('commerce', 'qr-code-orders', '/qr-code/orders'),
  ...routes('commerce', 'qr-order-items', '/qr-code/order-items'),
  ...routes('commerce', 'online-ordering-hub', '/online-ordering', '/online-ordering/hub', '/online-ordering/dashboard', '/dashboard/online-ordering'),
  ...routes('commerce', 'online-stores', '/commerce/online-stores', '/dashboard/online-stores', '/online-stores', '/online-ordering/stores'),
  ...routes('commerce', 'online-menus', '/commerce/online-menus', '/dashboard/online-menus', '/online-menus', '/online-ordering/menus'),
  ...routes('commerce', 'online-payments', '/online-ordering/payments'),
  ...routes('commerce', 'online-menu-categories', '/online-ordering/categories'),
  ...routes('commerce', 'online-menu-items', '/online-ordering/items'),
  ...routes('commerce', 'online-orders', '/online-ordering/orders'),
  ...routes('commerce', 'online-order-items', '/online-ordering/order-items'),
  ...routes('commerce', 'online-delivery-info', '/online-ordering/delivery', '/online-ordering/delivery-info'),

  // POS: pedidos, líneas de pedido, modificadores, descuentos, impuestos, cobros con tarjeta, pasarelas y terminales
  ...routes(OPS, 'orders', '/app/pos/orders', '/pos/orders', '/restaurant-operations/pos/orders'),
  ...routes(OPS, 'order-items', '/app/pos/order-items', '/pos/order-items', '/restaurant-operations/pos/order-items'),
  ...routes(OPS, 'order-item-modifiers', '/app/pos/order-item-modifiers', '/pos/order-item-modifiers', '/restaurant-operations/pos/order-item-modifiers'),
  ...routes(OPS, 'order-discounts', '/app/pos/order-discounts', '/pos/order-discounts', '/restaurant-operations/pos/order-discounts'),
  ...routes(OPS, 'order-taxes', '/app/pos/order-taxes', '/pos/order-taxes', '/restaurant-operations/pos/order-taxes'),
  ...routes(OPS, 'order-payments', '/app/pos/order-payments', '/pos/order-payments', '/restaurant-operations/pos/order-payments'),
  ...routes(OPS, 'payment-gateway-configs', '/app/pos/payment-gateway-configs', '/pos/payment-gateway-configs'),
  ...routes(OPS, 'payment-terminals', '/app/pos/payment-terminals', '/pos/payment-terminals'),

  // Cocina (KDS)
  ...routes(OPS, 'kitchen-kds-hub', '/kitchen-kds-hub', '/kds', '/app/kitchen-display-system', '/app/kitchen-display-system/hub'),
  ...routes(OPS, 'kitchen-stations', '/kitchen-stations', '/kds/stations', '/app/kitchen-display-system/kitchen-stations'),
  ...routes(OPS, 'kitchen-display-devices', '/kitchen-display-devices', '/kds/devices', '/app/kitchen-display-system/kitchen-display-devices'),
  ...routes(OPS, 'kitchen-orders', '/kitchen-orders', '/kds/orders', '/app/kitchen-display-system/kitchen-orders'),
  ...routes(OPS, 'kitchen-order-items', '/kitchen-order-items', '/kds/order-items', '/app/kitchen-display-system/kitchen-order-items'),
  ...routes(OPS, 'kitchen-event-log', '/kitchen-event-log', '/kds/event-log', '/app/kitchen-display-system/kitchen-event-log'),
  ...routes(OPS, 'kitchen-performance', '/kitchen-analytics', '/kitchen-performance', '/kds/analytics', '/app/kitchen-display-system/kitchen-performance', '/app/kitchen-display-system/kitchen-analytics'),

  // Finance & HR - Payrolls
  ...routes('finance-hr', 'payroll-runs', '/finance-hr/payrolls/runs', '/dashboard/payroll-runs', '/payrolls/runs', '/finance-hr/payrolls/calculation-runs'),
  ...routes('finance-hr', 'payroll-entries', '/finance-hr/payrolls/entries', '/dashboard/payroll-entries', '/payrolls/entries'),
  ...routes('finance-hr', 'payroll-time-sync', '/finance-hr/payrolls/time-sync', '/dashboard/payroll-time-sync', '/payrolls/time-sync', '/finance-hr/payrolls/time-entries'),
  ...routes('finance-hr', 'payroll-tips', '/finance-hr/payrolls/tips', '/dashboard/payroll-tips', '/payrolls/tips', '/finance-hr/payrolls/tip-pool', '/finance-hr/payrolls/tips-integration'),
  ...routes('finance-hr', 'payroll-adjustments', '/finance-hr/payrolls/adjustments', '/dashboard/payroll-adjustments', '/payrolls/adjustments'),
  ...routes('finance-hr', 'payroll-tax-detail', '/finance-hr/payrolls/tax-detail', '/dashboard/payroll-tax-detail', '/payrolls/tax-detail', '/finance-hr/payrolls/tax'),
  ...routes('finance-hr', 'payroll-disbursements', '/finance-hr/payrolls/disbursements', '/dashboard/payroll-disbursements', '/payrolls/disbursements', '/finance-hr/payrolls/bank-disbursements', '/finance-hr/payrolls/ach'),
]);

/** Secciones cuyas sub-URLs abren MerchantFrame aunque no estén en la tabla. */
const SECTION_PREFIXES = [
  '/finance-hr',
  '/staff-management',
  '/store-operations',
  '/tips',
  '/online-ordering',
  '/reservations',
  '/delivery',
  '/kds',
  '/app',
  '/hub',
  // Companies / merchants / users de Platform SaaS con ids en la URL (platform-saas-routes.ts).
  '/platform-saas',
];

/** Rutas que App.tsx registra para MerchantFrame. */
export const MERCHANT_ROUTE_PATHS: string[] = [
  '/dashboard',
  ...Object.keys(EXACT_ROUTES),
  ...SECTION_PREFIXES.map((prefix) => `${prefix}/*`),
];

/** Categoría y pestaña que abre una URL, o null si la URL no fija ninguna. */
export function getNavFromPath(
  path: string,
  locationState?: NavigationLocationState | null,
  profileRole?: string,
): RouteNav | null {
  const exact = EXACT_ROUTES[path];
  if (exact) return exact;

  const planAppsMatch = path.match(/^\/(?:platform-saas\/)?subscription\/plans\/([^/]+)\/applications\/?$/);
  if (planAppsMatch) {
    return {
      category: 'platformsaas',
      tab: 'plan-applications-association',
      planId: planAppsMatch[1],
    };
  }

  const planFeaturesMatch = path.match(/^\/(?:platform-saas\/)?subscription\/plans\/([^/]+)\/features\/?$/);
  if (planFeaturesMatch) {
    return {
      category: 'platformsaas',
      tab: 'plan-features-association',
      planId: planFeaturesMatch[1],
    };
  }

  const companyAppsMatch = path.match(/^\/(?:platform-saas\/)?subscription\/company\/([^/]+)\/applications\/?$/);
  if (companyAppsMatch) {
    return {
      category: 'platformsaas',
      tab: 'subscription-applications-inquiry',
      companyId: companyAppsMatch[1],
    };
  }

  if (path.startsWith('/app/') || path.startsWith('/hub/')) {
    const appCode = path.replace(/^\/(app|hub)\//, '').split('/')[0];
    return {
      category: locationState?.activeCategory || 'core',
      tab: `${appCode}-hub`,
    };
  }

  const saasRoute = matchPlatformSaasRoute(path);
  if (saasRoute) {
    return { category: PLATFORM_SAAS_CATEGORY, tab: saasRoute.tab };
  }

  if (path.startsWith('/reservations/')) {
    return { category: OPS, tab: featureIdForReservationPath(path) };
  }
  if (path === '/delivery' || path.startsWith('/delivery/')) {
    return { category: 'commerce', tab: featureIdForDeliveryPath(path) };
  }
  if (path === '/dashboard') {
    const fallback: RouteNav =
      profileRole === 'SaaS Owner' ||
      profileRole === 'portal_admin' ||
      profileRole === 'portal_user'
        ? { category: 'platform-saas', tab: 'saas-dashboard' }
        : { category: 'merchant-portal', tab: 'dashboard' };
    return {
      category: locationState?.activeCategory || fallback.category,
      tab: locationState?.activeTab || fallback.tab,
    };
  }
  return null;
}

/** A dónde lleva un enlace interno de las vistas de personal y propinas. */
export interface StaffTarget {
  tab: string;
  path: string;
  /** Solo las de propinas fijan la categoría; el resto la hereda de la URL. */
  category?: string;
}

// Las vistas de personal/propinas navegan con ids de pestaña, alias cortos o URLs indistintamente.
const STAFF_TARGETS: Array<[string[], StaffTarget]> = [
  [['/staff-management/schedule/me', 'my-schedule', 'personal-schedule'],
    { tab: 'my-schedule', path: '/staff-management/schedule/me' }],
  [['/staff-management/schedule/roster', 'staff-roster', 'roster'],
    { tab: 'staff-roster', path: '/staff-management/schedule/roster' }],
  [['/staff-management/schedule/assignments', 'shift-assignment', 'assignments'],
    { tab: 'shift-assignment', path: '/staff-management/schedule/assignments' }],
  [['/staff-management/schedule/daily', '/staff-management/schedule/timeline', 'daily-timeline', 'daily'],
    { tab: 'daily-timeline', path: '/staff-management/schedule/daily' }],
  [['/staff-management/schedule/shifts', '/staff-management/schedule/scheduler', 'shifts', 'scheduler'],
    { tab: 'shifts', path: '/staff-management/schedule/shifts' }],
  [['/staff-management/schedule/swaps', 'staff-swaps', 'swaps'],
    { tab: 'staff-swaps', path: '/staff-management/schedule/swaps' }],
  [['/staff-management/schedule/marketplace', '/staff-management/schedule/open-shifts', 'open-shifts', 'marketplace'],
    { tab: 'open-shifts', path: '/staff-management/schedule/marketplace' }],
  [['/staff-management/schedule/labor-forecasting', 'labor-forecasting', 'forecasting'],
    { tab: 'labor-forecasting', path: '/staff-management/schedule/labor-forecasting' }],
  [['/staff-management/attendance/ledger', 'collaborators-time-entries', 'time-entries', 'ledger'],
    { tab: 'collaborators-time-entries', path: '/staff-management/attendance/ledger' }],
  [['/staff-management/attendance/kiosk', 'time-clock', 'time-clock-kiosk', 'kiosk'],
    { tab: 'time-clock-kiosk', path: '/staff-management/attendance/kiosk' }],
  [['/store-operations/tips-ledger', '/tips/ledger', 'tips-ledger', 'tips'],
    { tab: 'tips-ledger', path: '/store-operations/tips-ledger', category: OPS }],
  [['/store-operations/tips-allocations', '/tips/allocations', 'tips-allocations', 'tip-allocations'],
    { tab: 'tips-allocations', path: '/tips/allocations', category: OPS }],
  [['/tips/pools', 'tips-pools', '/store-operations/tips-pools', '/store-operations/tip-pools'],
    { tab: 'tips-pools', path: '/tips/pools', category: OPS }],
  [['/tips/pool-members', 'tips-pool-members', 'pool-members', '/store-operations/tips-pool-members', '/store-operations/tip-pool-members'],
    { tab: 'tips-pool-members', path: '/tips/pool-members', category: OPS }],
  [['/store-operations/tips-settlements', '/store-operations/tip-settlements', '/tips/settlements', 'tips-settlements', 'tip-settlements'],
    { tab: 'tips-settlements', path: '/tips/settlements', category: OPS }],
  [['/tips/cash-movements', 'tips-cash-movements', 'cash-tip-movements'],
    { tab: 'tips-cash-movements', path: '/tips/cash-movements', category: OPS }],
];

export function resolveStaffTarget(target: string): StaffTarget | null {
  return STAFF_TARGETS.find(([aliases]) => aliases.includes(target))?.[1] ?? null;
}
