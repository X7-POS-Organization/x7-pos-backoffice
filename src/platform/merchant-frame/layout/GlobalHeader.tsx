import React, { useEffect, useState } from 'react';
import type { UserProfile, SystemNotification } from '@/modules/platform-saas/client-backoffice/api/restaurant-service';
import { apiRequest } from '@/shared/api/http';
import { getStoredUser } from '@/platform/auth/lib/auth-storage';
import { navHubById, navHubForFeature } from '@/platform/navigation/module-nav-hubs';
import type { NavCategory } from '@/platform/navigation/navigationService';
import logoX7 from '@/assets/logo-x7.png';
import { platformSaasTabTitle } from '@/modules/platform-saas/companies/lib/platform-saas-routes';

interface GlobalHeaderProps {
  activeTab: string;
  activeCategory: string;
  refreshTrigger: number;
  navCategories: NavCategory[];
  notifications: SystemNotification[];
  showNotifications: boolean;
  setShowNotifications: (show: boolean) => void;
  isSidebarCollapsed: boolean;
  onToggleSidebar: () => void;
  onLogoClick: () => void;
  onSelectFeature?: (featureId: string, categoryId?: string) => void;
  onMenuSearchChange?: (query: string) => void;
}

export const GlobalHeader: React.FC<GlobalHeaderProps> = ({
  activeTab,
  activeCategory,
  refreshTrigger,
  navCategories,
  notifications,
  showNotifications,
  setShowNotifications,
  isSidebarCollapsed,
  onToggleSidebar,
  onLogoClick,
  onSelectFeature,
  onMenuSearchChange,
}) => {
  const [profile, setProfile] = useState<UserProfile | null>(() => {
    const stored = getStoredUser();
    if (!stored) return null;
    return {
      name: stored.email || 'User',
      role: stored.role ?? '',
      portraitUrl: '',
      Plan_id: 0,
    };
  });

  // State for expandable search magnifying glass in sidebar / header
  const [isMenuSearchOpen, setIsMenuSearchOpen] = useState<boolean>(false);
  const [menuSearchQuery, setMenuSearchQuery] = useState<string>('');


  useEffect(() => {
    if (isSidebarCollapsed) {
      void Promise.resolve().then(() => {
        setIsMenuSearchOpen(false);
        setMenuSearchQuery('');
        onMenuSearchChange?.('');
      });
    }
  }, [isSidebarCollapsed, onMenuSearchChange]);

  // Standardized list of all backoffice features for quick search
  const ALL_BACKOFFICE_FEATURES: Array<{ id: string; name: string; categoryId: string; categoryName: string }> = [
    { id: 'products', name: 'Products Catalog', categoryId: 'products', categoryName: 'Products' },
    { id: 'categories', name: 'Product Categories', categoryId: 'products', categoryName: 'Products' },
    { id: 'modifiers', name: 'Product Modifiers', categoryId: 'products', categoryName: 'Products' },
    { id: 'variants', name: 'Product Variants', categoryId: 'products', categoryName: 'Products' },
    { id: 'raw-materials', name: 'Raw Materials Workspace', categoryId: 'raw-materials', categoryName: 'Raw Materials' },
    { id: 'raw-material-categories', name: 'Raw Material Categories', categoryId: 'raw-materials', categoryName: 'Raw Materials' },
    { id: 'recipes', name: 'Product Recipes (BOM)', categoryId: 'raw-materials', categoryName: 'Raw Materials' },
    { id: 'purchase-orders', name: 'Purchase Orders', categoryId: 'raw-materials', categoryName: 'Raw Materials' },
    { id: 'locations', name: 'Inventory Locations', categoryId: 'raw-materials', categoryName: 'Raw Materials' },
    { id: 'stock-inventory', name: 'Stock & Balance', categoryId: 'raw-materials', categoryName: 'Raw Materials' },
    { id: 'stock-balance', name: 'Stock & Balance', categoryId: 'raw-materials', categoryName: 'Raw Materials' },
    { id: 'stock-movements', name: 'Stock Movements', categoryId: 'raw-materials', categoryName: 'Raw Materials' },
    { id: 'movements', name: 'Inventory Movements Log', categoryId: 'raw-materials', categoryName: 'Raw Materials' },
    { id: 'orders', name: 'Orders Management', categoryId: 'restaurant-operations', categoryName: 'Restaurant Operations' },
    { id: 'order-items', name: 'Order Line Items', categoryId: 'restaurant-operations', categoryName: 'Restaurant Operations' },
    { id: 'order-item-modifiers', name: 'Order Item Modifiers', categoryId: 'restaurant-operations', categoryName: 'Restaurant Operations' },
    { id: 'order-discounts', name: 'Order Discounts & Promotions', categoryId: 'restaurant-operations', categoryName: 'Restaurant Operations' },
    { id: 'order-taxes', name: 'Order Taxes & Fiscal Rules', categoryId: 'restaurant-operations', categoryName: 'Restaurant Operations' },
    { id: 'order-payments', name: 'Order Payments & Settlements', categoryId: 'restaurant-operations', categoryName: 'Restaurant Operations' },
    { id: 'kitchen-stations', name: 'Kitchen Stations routing', categoryId: 'restaurant-operations', categoryName: 'Restaurant Operations' },
    { id: 'kitchen-display-devices', name: 'KDS Display Devices Inventory', categoryId: 'restaurant-operations', categoryName: 'Restaurant Operations' },
    { id: 'kitchen-orders', name: 'Kitchen Orders Queue', categoryId: 'restaurant-operations', categoryName: 'Restaurant Operations' },
    { id: 'kitchen-order-items', name: 'Kitchen Order Items', categoryId: 'restaurant-operations', categoryName: 'Restaurant Operations' },
    { id: 'kitchen-event-log', name: 'KDS Event Log & Audit', categoryId: 'restaurant-operations', categoryName: 'Restaurant Operations' },
    { id: 'kitchen-performance', name: 'Kitchen Performance & Analytics', categoryId: 'restaurant-operations', categoryName: 'Restaurant Operations' },
    { id: 'kitchen-analytics', name: 'Kitchen Performance & Analytics', categoryId: 'restaurant-operations', categoryName: 'Restaurant Operations' },
    { id: 'floor-plans', name: 'Floor Plans Workspace', categoryId: 'restaurant-operations', categoryName: 'Restaurant Operations' },
    { id: 'table-zones', name: 'Floor Zones', categoryId: 'restaurant-operations', categoryName: 'Restaurant Operations' },
    { id: 'tables', name: 'Dining Tables', categoryId: 'restaurant-operations', categoryName: 'Restaurant Operations' },
    { id: 'table-assignments', name: 'Table Assignments', categoryId: 'restaurant-operations', categoryName: 'Restaurant Operations' },
    { id: 'cash-drawers', name: 'Cash Drawers', categoryId: 'restaurant-operations', categoryName: 'Restaurant Operations' },
    { id: 'cash-shifts', name: 'Cash Shifts', categoryId: 'restaurant-operations', categoryName: 'Restaurant Operations' },
    { id: 'cash-movements', name: 'Cash Movements', categoryId: 'restaurant-operations', categoryName: 'Restaurant Operations' },
    { id: 'cash-transactions', name: 'Cash Transactions Log', categoryId: 'restaurant-operations', categoryName: 'Restaurant Operations' },
    { id: 'tips-cash-movements', name: 'Cash Tip Movements Directory', categoryId: 'restaurant-operations', categoryName: 'Restaurant Operations' },
    { id: 'tips-settlements', name: 'Tip Settlements Engine', categoryId: 'restaurant-operations', categoryName: 'Restaurant Operations' },
    { id: 'tips-ledger', name: 'Tips Ledger Core', categoryId: 'restaurant-operations', categoryName: 'Restaurant Operations' },
    { id: 'ledger-accounts', name: 'Chart of Accounts (Ledger)', categoryId: 'financial-engine', categoryName: 'Financial Engine' },
    { id: 'journal-entries', name: 'General Journal Entries', categoryId: 'financial-engine', categoryName: 'Financial Engine' },
    { id: 'journal-entries-lines', name: 'Posting Journal Lines', categoryId: 'financial-engine', categoryName: 'Financial Engine' },
    { id: 'merchant-tax-rules', name: 'Tax Rules Configuration', categoryId: 'configurations', categoryName: 'Merchant Configuration' },
    { id: 'merchant-tips-rules', name: 'Tips Management Rules', categoryId: 'configurations', categoryName: 'Merchant Configuration' },
    { id: 'merchant-overtime-rules', name: 'Overtime Rules', categoryId: 'configurations', categoryName: 'Merchant Configuration' },
    { id: 'merchant-payroll-rules', name: 'Payroll Rules', categoryId: 'configurations', categoryName: 'Merchant Configuration' },
    { id: 'suppliers', name: 'Master Suppliers', categoryId: 'accounts-payable', categoryName: 'Accounts Payable' },
    { id: 'supplier-invoices', name: 'Supplier Invoices', categoryId: 'accounts-payable', categoryName: 'Accounts Payable' },
    { id: 'supplier-credit-notes', name: 'Supplier Credit Notes', categoryId: 'accounts-payable', categoryName: 'Accounts Payable' },
    { id: 'supplier-payments', name: 'Supplier Payments', categoryId: 'accounts-payable', categoryName: 'Accounts Payable' },
    { id: 'merchant-directory', name: 'Merchant Directory', categoryId: 'saas', categoryName: 'Platform SaaS' },
    { id: 'user-management', name: 'User Management', categoryId: 'saas', categoryName: 'Platform SaaS' },
    { id: 'company-profile', name: 'Company Profile', categoryId: 'saas', categoryName: 'Platform SaaS' },
    { id: 'company-configurations', name: 'Company Configurations', categoryId: 'saas', categoryName: 'Platform SaaS' },
    { id: 'subscription-system-hub', name: 'Subscription System Command Hub', categoryId: 'saas', categoryName: 'Platform SaaS' },
    { id: 'sub-plans-core', name: 'Subscription Plans', categoryId: 'saas', categoryName: 'Platform SaaS' },
    { id: 'apps-config', name: 'Applications Configuration', categoryId: 'saas', categoryName: 'Platform SaaS' },
    { id: 'features-control', name: 'Features Configuration', categoryId: 'saas', categoryName: 'Platform SaaS' },
    { id: 'plan-apps-rules', name: 'Plan Applications Rules', categoryId: 'saas', categoryName: 'Platform SaaS' },
    { id: 'plan-features-mapping', name: 'Plan Features Mapping', categoryId: 'saas', categoryName: 'Platform SaaS' },
    { id: 'merchant-subs-link', name: 'Merchant Subscriptions', categoryId: 'saas', categoryName: 'Platform SaaS' },
    { id: 'company-subscriptions', name: 'Company Subscriptions', categoryId: 'saas', categoryName: 'Platform SaaS' },
    { id: 'sub-payments-billing', name: 'Subscription Payments', categoryId: 'saas', categoryName: 'Platform SaaS' },
    { id: 'sub-apps-mapping', name: 'Subscription Applications', categoryId: 'saas', categoryName: 'Platform SaaS' },
    { id: 'online-stores', name: 'Online Stores Workspace', categoryId: 'commerce', categoryName: 'Commerce' },
    { id: 'online-menus', name: 'Online Menus Workspace', categoryId: 'commerce', categoryName: 'Commerce' },
    { id: 'online-menu-categories', name: 'Menu Categories Directory', categoryId: 'commerce', categoryName: 'Commerce' },
    { id: 'online-menu-items', name: 'Online Menu Items Catalog', categoryId: 'commerce', categoryName: 'Commerce' },
    { id: 'online-orders', name: 'Online Orders Dispatch', categoryId: 'commerce', categoryName: 'Commerce' },
  ];

  const menuSearchResults = menuSearchQuery.trim() === '' ? [] : ALL_BACKOFFICE_FEATURES.filter(item =>
    item.name.toLowerCase().includes(menuSearchQuery.toLowerCase()) ||
    item.id.toLowerCase().includes(menuSearchQuery.toLowerCase()) ||
    item.categoryName.toLowerCase().includes(menuSearchQuery.toLowerCase())
  );

  useEffect(() => {
    let ignore = false;
    const fetchHeaderData = async () => {
      for (let attempt = 1; attempt <= 3; attempt++) {
        try {
          // El backend devuelve la entidad User (username/email/role), no un UserProfile.
          const user = await apiRequest<{ username?: string; email?: string; role?: string }>(
            '/auth/profile',
            { method: 'GET' },
            'Failed to load profile',
          );
          if (!ignore) {
            setProfile({
              name: user.username || user.email || 'User',
              role: user.role ?? '',
              portraitUrl: '',
              Plan_id: 0,
            });
          }
          return;
        } catch (err) {
          const status =
            typeof err === 'object' && err !== null && 'status' in err
              ? (err as { status?: number }).status
              : undefined;
          const isTransient = status === 502 || status === 503 || status === 504 || err instanceof TypeError;
          if (!isTransient || attempt === 3) {
            console.error('Error fetching header data:', err);
            return;
          }
          await new Promise((resolve) => setTimeout(resolve, attempt * 700));
        }
      }
    };

    void Promise.resolve().then(() => {
      void fetchHeaderData();
    });
    return () => {
      ignore = true;
    };
  }, [refreshTrigger]);

  // Resolve breadcrumbs and titles reactively and dynamically from navCategories
  let categoryName = '';
  let activeFeatureName = '';

  // 1. Attempt to resolve categoryName and activeFeatureName dynamically from navCategories searching by activeTab
  if (navCategories.length > 0) {
    for (const cat of navCategories) {
      for (const app of cat.applications) {
        const feat = app.features.find(f => f.id === activeTab);
        if (feat) {
          categoryName = cat.name;
          activeFeatureName = feat.name;
          break;
        }
        if (app.id === activeTab) {
          categoryName = cat.name;
          activeFeatureName = app.name;
          break;
        }
      }
      if (categoryName) break;
    }
  }

  // Module Command Hubs (`<appId>-hub`) are not in the feature catalog; resolve them
  // from module-nav-hubs.ts so the header doesn't fall back to "SYSTEM / RESERVATIONS HUB".
  // Top Global Header title stays concise (strips "Command Hub") to avoid wrapping onto 2 lines.
  const commandHub = navHubById(activeTab);
  if (commandHub && !commandHub.items.some((item) => item.featureId === activeTab)) {
    categoryName = commandHub.category;
    activeFeatureName = commandHub.title;
  }

  // Pestañas con contexto de company/merchant (/platform-saas/...): no están en el catálogo.
  const platformSaasTitle = platformSaasTabTitle(activeTab);
  if (platformSaasTitle) {
    categoryName = 'Platform SaaS';
    activeFeatureName = platformSaasTitle;
  }

  // 2. If activeTab is a feature inside a module hub, resolve its category and label
  const featureHub = navHubForFeature(activeTab);
  if (featureHub) {
    if (!categoryName) {
      categoryName = featureHub.category;
    }
    const matchingItem = featureHub.items.find((item) => item.featureId === activeTab);
    if (matchingItem && (!activeFeatureName || activeFeatureName === activeTab.replace(/-/g, ' ').toUpperCase())) {
      activeFeatureName = matchingItem.label;
    }
  }

  // Domain tabs list to map Breadcrumbs accurately and immune to accordion clicks
  const restaurantOpsTabs = [
    'kitchen-stations',
    'kitchen-display-devices',
    'kitchen-orders',
    'kitchen-order-items',
    'kitchen-event-log',
    'kitchen-analytics',
    'kitchen-performance',
    'kitchen-kds-hub',
    'kds-dashboard',
    'floor-plans',
    'table-zones',
    'tables',
    'table-assignments',
    'cash-drawers',
    'cash-shifts',
    'cash-movements',
    'cash-transactions',
    'tips',
    'tips-ledger',
    'tips-pools',
    'tips-pool-members',
    'tips-allocations',
    'tips-settlements',
    'tips-cash-movements',
    'cash-tip-movements',
  ];

  const productsCatalogTabs = [
    'products',
    'categories',
    'variants',
    'modifiers',
    'inventory-dashboard',
    'products-inventory-hub',
  ];

  const rawMaterialsTabs = [
    'raw-materials',
    'raw-material-categories',
    'recipes',
    'purchase-orders',
    'locations',
    'stock-inventory',
    'stock-balance',
    'stock-movements',
    'movements',
    'raw-materials-dashboard',
    'raw-materials-hub',
  ];

  const accountsPayableTabs = [
    'suppliers',
    'supplier-invoices',
    'supplier-invoice-items',
    'supplier-credit-notes',
    'supplier-payments',
    'supplier-payment-items',
    'supplier-payments-allocation',
  ];

  const financialEngineTabs = [
    'ledger-accounts',
    'journal-entries',
    'journal-entries-lines',
  ];

  const ruleConfigTabs = [
    'merchant-tax-rules',
    'merchant-tips-rules',
    'merchant-overtime-rules',
    'merchant-payroll-rules',
  ];

  const saasTabs = [
    'saas-dashboard',
    'companies-registry',
    'company-registry',
    'merchants-provisioning',
    'global-merchants-directory',
    'users-auth-profiles',
    'global-users-directory',
    'apps-config',
    'features-control',
    'company-subscriptions',
    'subscription-applications-inquiry',
    'company-applications-inquiry',
    'merchant-subs-link',
    'plan-apps-rules',
    'plan-applications-association',
    'plan-apps-association',
    'plan-features-mapping',
    'plan-features-association',
    'plan-features-mapping-association',
    'sub-plans-core',
    'sub-apps-mapping',
    'sub-payments-billing',
    'subscription-system-hub',
    'subscription-hub',
    'subscription',
    'subscription-system',
    'subscription-applications',
    'subscription-features',
    'subscription-payments',
    'subscription-live-installs',
    'subscription-plan-applications',
    'subscription-plan-features',
    'companies',
    'merchants',
    'orders-registry',
    'merchant-settlements',
  ];

  const merchantPortalTabs = [
    'dashboard',
    'reports',
    'merchant-directory',
    'user-management',
    'company-profile',
    'company-configurations',
  ];

  const onlineOrderingTabs = [
    'online-ordering-hub',
    'online-ordering-dashboard',
    'online-stores',
    'online-payments',
    'online-menus',
    'online-menu-categories',
    'online-menu-items',
    'online-orders',
    'online-order-items',
    'online-delivery-info',
  ];

  const qrCodeTabs = [
    'qr-code-locations',
    'qr-code-menus',
    'qr-code-menu-sections',
    'qr-code-menu-items',
    'qr-code-deployments',
    'qr-code-orders',
    'qr-order-items',
  ];

  // Specific domain mappings according to catalog architecture
  if (productsCatalogTabs.includes(activeTab)) {
    categoryName = 'Inventory';
    if (activeTab === 'products') activeFeatureName = 'Products';
    else if (activeTab === 'categories') activeFeatureName = 'Categories';
    else if (activeTab === 'variants') activeFeatureName = 'Variants';
    else if (activeTab === 'modifiers') activeFeatureName = 'Modifiers';
    else if (activeTab === 'inventory-dashboard' || activeTab === 'products-inventory-hub') activeFeatureName = 'Products';
  } else if (rawMaterialsTabs.includes(activeTab)) {
    categoryName = 'Inventory';
    if (activeTab === 'raw-materials') activeFeatureName = 'Raw Materials Workspace';
    else if (activeTab === 'raw-material-categories') activeFeatureName = 'Raw Material Categories';
    else if (activeTab === 'recipes') activeFeatureName = 'Recipes';
    else if (activeTab === 'purchase-orders') activeFeatureName = 'Purchase Orders';
    else if (activeTab === 'locations') activeFeatureName = 'Locations';
    else if (activeTab === 'stock-inventory' || activeTab === 'stock-balance') activeFeatureName = 'Stock & Balance';
    else if (activeTab === 'stock-movements') activeFeatureName = 'Stock Movements';
    else if (activeTab === 'movements') activeFeatureName = 'Movements Log';
    else if (activeTab === 'raw-materials-dashboard' || activeTab === 'raw-materials-hub') activeFeatureName = 'Raw Materials';
  } else if (restaurantOpsTabs.includes(activeTab)) {
    categoryName = 'Restaurant Operations';
  } else if (accountsPayableTabs.includes(activeTab)) {
    if (activeTab === 'suppliers') {
      categoryName = 'CORE';
      activeFeatureName = 'Master Suppliers';
    } else {
      categoryName = 'Finance & HR';
    }
  } else if (financialEngineTabs.includes(activeTab)) {
    categoryName = 'CORE';
  } else if (ruleConfigTabs.includes(activeTab)) {
    categoryName = 'CORE';
  } else if (saasTabs.includes(activeTab)) {
    categoryName = 'Platform SaaS';
    if (activeTab === 'subscription-system-hub' || activeTab === 'subscription-hub') {
      activeFeatureName = 'Subscription System Command Hub';
    } else if (activeTab === 'sub-plans-core' || activeTab === 'subscription') {
      activeFeatureName = 'Subscription Plans';
    } else if (activeTab === 'apps-config' || activeTab === 'subscription-applications') {
      activeFeatureName = 'Apps Config';
    } else if (activeTab === 'features-control' || activeTab === 'subscription-features') {
      activeFeatureName = 'Features Control';
    } else if (
      activeTab === 'plan-apps-rules' ||
      activeTab === 'subscription-plan-applications' ||
      activeTab === 'plan-applications-association' ||
      activeTab === 'plan-apps-association'
    ) {
      activeFeatureName = 'Plan Apps Rules';
    } else if (
      activeTab === 'plan-features-mapping' ||
      activeTab === 'subscription-plan-features' ||
      activeTab === 'plan-features-association' ||
      activeTab === 'plan-features-mapping-association'
    ) {
      activeFeatureName = 'Plan Features Mapping';
    } else if (
      activeTab === 'company-subscriptions' ||
      activeTab === 'subscription-company-subscriptions'
    ) {
      activeFeatureName = 'Company Subscriptions';
    } else if (
      activeTab === 'subscription-applications-inquiry' ||
      activeTab === 'company-applications-inquiry'
    ) {
      activeFeatureName = 'Subscription Applications Inquiry';
    } else if (
      activeTab === 'merchant-subs-link' ||
      activeTab === 'merchant-subscriptions' ||
      activeTab === 'subscription-merchant-subscriptions'
    ) {
      activeFeatureName = 'Merchant Subscriptions';
    } else if (activeTab === 'sub-payments-billing' || activeTab === 'subscription-payments') {
      activeFeatureName = 'Subscription Payments';
    } else if (activeTab === 'sub-apps-mapping' || activeTab === 'subscription-live-installs') {
      activeFeatureName = 'Subscription Applications';
    } else if (activeTab === 'companies') {
      activeFeatureName = 'Companies Registry';
    } else if (activeTab === 'merchants') {
      activeFeatureName = 'Merchants Registry';
    } else if (activeTab === 'orders-registry') {
      activeFeatureName = 'Orders Registry';
    } else if (activeTab === 'merchant-settlements') {
      activeFeatureName = 'Merchant Settlements';
    }
  } else if (merchantPortalTabs.includes(activeTab)) {
    categoryName = 'Merchant Portal';
    if (activeTab === 'dashboard') {
      activeFeatureName = 'Merchant Dashboard';
    }
  } else if (onlineOrderingTabs.includes(activeTab)) {
    categoryName = 'Commerce';
    if (activeTab === 'online-ordering-hub' || activeTab === 'online-ordering-dashboard') activeFeatureName = 'Online Ordering';
    else if (activeTab === 'online-stores') activeFeatureName = 'Online Stores';
    else if (activeTab === 'online-payments') activeFeatureName = 'Online Payments';
    else if (activeTab === 'online-menus') activeFeatureName = 'Menus';
    else if (activeTab === 'online-menu-categories') activeFeatureName = 'Categories';
    else if (activeTab === 'online-menu-items') activeFeatureName = 'Menu Items';
    else if (activeTab === 'online-orders') activeFeatureName = 'Online Orders';
    else if (activeTab === 'online-order-items') activeFeatureName = 'Order Items';
    else if (activeTab === 'online-delivery-info') activeFeatureName = 'Delivery Info';
  } else if (qrCodeTabs.includes(activeTab)) {
    categoryName = 'Commerce';
    if (activeTab === 'qr-code-locations') activeFeatureName = 'QR Code Locations';
    else if (activeTab === 'qr-code-menus') activeFeatureName = 'QR Code Menus';
    else if (activeTab === 'qr-code-menu-sections') activeFeatureName = 'QR Menu Sections';
    else if (activeTab === 'qr-code-menu-items') activeFeatureName = 'QR Menu Items';
    else if (activeTab === 'qr-code-deployments') activeFeatureName = 'QR Deployments';
    else if (activeTab === 'qr-code-orders') activeFeatureName = 'QR Code Orders';
    else if (activeTab === 'qr-order-items') activeFeatureName = 'QR Order Items';
  }

  // Fallbacks
  if (!categoryName) {
    if (activeCategory === 'platformsaas' || activeCategory === 'saas') {
      categoryName = 'Platform SaaS';
    } else {
      categoryName = 'SYSTEM';
    }
  }
  if (!activeFeatureName) activeFeatureName = activeTab.replace(/-/g, ' ').toUpperCase();

  // Breadcrumb: Only first (L1 Category) and third (Active L3 Feature), skipping intermediate application
  const rawBreadcrumbItems: string[] = [];
  if (categoryName) rawBreadcrumbItems.push(categoryName);
  const cleanFeatureBreadcrumb = activeFeatureName.replace(/\s+(Command\s+)?Hub$/i, '').trim();
  if (cleanFeatureBreadcrumb) rawBreadcrumbItems.push(cleanFeatureBreadcrumb);

  // Filter out any consecutive duplicates (case-insensitive)
  const breadcrumbItems = rawBreadcrumbItems.filter((item, index, arr) => {
    if (index === 0) return true;
    return item.trim().toLowerCase() !== arr[index - 1].trim().toLowerCase();
  });




  // Friendly title for Headline h2
  let friendlyTitle = activeFeatureName;
  if (friendlyTitle && friendlyTitle === friendlyTitle.toUpperCase() && friendlyTitle.length > 2) {
    friendlyTitle = friendlyTitle
      .toLowerCase()
      .split(' ')
      .map((w) => {
        if (['pos', 'kds', 'qr', 'vat', 'sla', 'id', 'emv', 'sms', 'gps', 'eta'].includes(w)) {
          return w.toUpperCase();
        }
        return w.charAt(0).toUpperCase() + w.slice(1);
      })
      .join(' ');
  }

  if (activeTab === 'dashboard') {
    friendlyTitle = 'Merchant Dashboard';
  } else if (activeTab === 'saas-dashboard') {
    friendlyTitle = 'Platform SaaS / Overview';
  } else if (activeTab === 'inventory-dashboard' || activeTab === 'products-inventory-hub') {
    friendlyTitle = 'Products';
  } else if (activeTab === 'raw-materials-dashboard' || activeTab === 'raw-materials-hub') {
    friendlyTitle = 'Raw Materials';
  } else if (activeTab === 'online-ordering-hub' || activeTab === 'online-ordering-dashboard') {
    friendlyTitle = 'Online Ordering';
  } else if (activeTab === 'merchant-tips-rules') {
    friendlyTitle = 'Tips Management Rules';
  } else if (activeTab === 'merchant-tax-rules') {
    friendlyTitle = 'Merchant Tax Rules';
  } else if (activeTab === 'merchant-overtime-rules') {
    friendlyTitle = 'Overtime Calculation Rules';
  } else if (activeTab === 'merchant-payroll-rules') {
    friendlyTitle = 'Payroll Processing Rules';
  } else if (activeTab === 'customers') {
    friendlyTitle = 'Customers Directory';
  } else if (activeTab === 'suppliers') {
    friendlyTitle = 'Suppliers Directory';
  } else if (activeTab === 'journal-entries') {
    friendlyTitle = 'Journal Entries';
  } else if (activeTab === 'journal-entries-lines') {
    friendlyTitle = 'Journal Entries Lines';
  } else if (activeTab === 'ledger-accounts') {
    friendlyTitle = 'Ledger Accounts';
  } else if (activeTab === 'receipt-orders') {
    friendlyTitle = 'Customer Sales Receipts';
  } else if (activeTab === 'receipt-items') {
    friendlyTitle = 'Receipt Items';
  } else if (activeTab === 'receipt-taxes') {
    friendlyTitle = 'Receipts Taxes';
  } else if (activeTab === 'categories') {
    friendlyTitle = 'Categories';
  } else if (activeTab === 'products') {
    friendlyTitle = 'Products';
  } else if (activeTab === 'stock-inventory' || activeTab === 'stock-balance') {
    friendlyTitle = 'Stock & Balance Workspace';
  } else if (activeTab === 'stock-movements') {
    friendlyTitle = 'Stock Movements Management';
  } else if (activeTab === 'movements') {
    friendlyTitle = 'Stock Movements Log';
  } else if (activeTab === 'locations') {
    friendlyTitle = 'Inventory Locations';
  } else if (activeTab === 'orders' || activeTab === 'pos-orders') {
    friendlyTitle = 'Orders Management';
  } else if (activeTab === 'order-items' || activeTab === 'pos-order-items') {
    friendlyTitle = 'Order Line Items';
  } else if (activeTab === 'order-item-modifiers' || activeTab === 'pos-order-item-modifiers') {
    friendlyTitle = 'Order Item Modifiers';
  } else if (activeTab === 'order-discounts' || activeTab === 'pos-order-discounts') {
    friendlyTitle = 'Order Discounts & Promotions';
  } else if (activeTab === 'order-taxes' || activeTab === 'pos-order-taxes') {
    friendlyTitle = 'Order Taxes & Fiscal Rules';
  } else if (activeTab === 'order-payments') {
    friendlyTitle = 'Order Payments & Settlements';
  } else if (activeTab === 'kitchen-stations') {
    friendlyTitle = 'Kitchen Stations Directory';
  } else if (activeTab === 'kitchen-display-devices') {
    friendlyTitle = 'KDS Display Devices';
  } else if (activeTab === 'kitchen-orders') {
    friendlyTitle = 'Kitchen Orders Queue';
  } else if (activeTab === 'kitchen-order-items') {
    friendlyTitle = 'Kitchen Order Items';
  } else if (activeTab === 'kitchen-event-log') {
    friendlyTitle = 'KDS System Event Log';
  } else if (activeTab === 'kitchen-performance' || activeTab === 'kitchen-analytics') {
    friendlyTitle = 'Kitchen Performance';
  } else if (activeTab === 'purchase-orders') {
    friendlyTitle = 'Purchase Orders';
  } else if (activeTab === 'merchant-directory') {
    friendlyTitle = 'Merchant Directory';
  } else if (activeTab === 'user-management') {
    friendlyTitle = 'User Management';
  } else if (activeTab === 'company-profile') {
    friendlyTitle = 'Company Profile';
  } else if (activeTab === 'company-configurations') {
    friendlyTitle = 'Company Configurations';
  } else if (activeTab === 'subscription-system-hub' || activeTab === 'subscription-hub') {
    friendlyTitle = 'Subscription System Command Hub';
  } else if (activeTab === 'sub-plans-core' || activeTab === 'subscription') {
    friendlyTitle = 'Subscription Plans';
  } else if (activeTab === 'apps-config' || activeTab === 'subscription-applications') {
    friendlyTitle = 'Apps Config';
  } else if (activeTab === 'features-control' || activeTab === 'subscription-features') {
    friendlyTitle = 'Features Control';
  } else if (
    activeTab === 'plan-apps-rules' ||
    activeTab === 'subscription-plan-applications' ||
    activeTab === 'plan-applications-association' ||
    activeTab === 'plan-apps-association'
  ) {
    friendlyTitle = 'Plan Apps Rules';
  } else if (
    activeTab === 'plan-features-mapping' ||
    activeTab === 'subscription-plan-features' ||
    activeTab === 'plan-features-association' ||
    activeTab === 'plan-features-mapping-association'
  ) {
    friendlyTitle = 'Plan Features Mapping';
  } else if (
    activeTab === 'company-subscriptions' ||
    activeTab === 'subscription-company-subscriptions'
  ) {
    friendlyTitle = 'Company Subscriptions';
  } else if (
    activeTab === 'subscription-applications-inquiry' ||
    activeTab === 'company-applications-inquiry'
  ) {
    friendlyTitle = 'Subscription Applications Inquiry';
  } else if (
    activeTab === 'merchant-subs-link' ||
    activeTab === 'merchant-subscriptions' ||
    activeTab === 'subscription-merchant-subscriptions'
  ) {
    friendlyTitle = 'Merchant Subscriptions';
  } else if (activeTab === 'sub-payments-billing' || activeTab === 'subscription-payments') {
    friendlyTitle = 'Subscription Payments';
  } else if (activeTab === 'sub-apps-mapping' || activeTab === 'subscription-live-installs') {
    friendlyTitle = 'Subscription Applications';
  } else if (activeTab === 'qr-order-items') {
    friendlyTitle = 'QR Order Items';
  } else if (activeTab === 'qr-code-orders') {
    friendlyTitle = 'QR Code Orders';
  } else if (activeTab === 'qr-code-locations') {
    friendlyTitle = 'QR Code Locations';
  } else if (activeTab === 'qr-code-menus') {
    friendlyTitle = 'QR Code Menus';
  } else if (activeTab === 'qr-code-menu-sections') {
    friendlyTitle = 'QR Menu Sections';
  } else if (activeTab === 'qr-code-menu-items') {
    friendlyTitle = 'QR Menu Items';
  } else if (activeTab === 'qr-code-deployments') {
    friendlyTitle = 'QR Deployments';
  } else if (
    profile?.role === 'SaaS Owner' ||
    profile?.role === 'portal_admin' ||
    profile?.role === 'portal_user'
  ) {
    if (activeTab === 'subscription') {
      friendlyTitle = 'Subscription System';
    } else if (activeTab === 'companies') {
      friendlyTitle = 'Companies Registry';
    } else if (activeTab === 'merchants') {
      friendlyTitle = 'Merchants Registry';
    } else if (activeTab === 'users') {
      friendlyTitle = 'Users List';
    } else if (activeTab === 'reports') {
      friendlyTitle = 'System Reports';
    }
  }

  // Top Global Header should always have concise titles without redundant "Command Hub" suffix
  if (activeTab !== 'subscription-system-hub' && activeTab !== 'subscription-hub') {
    friendlyTitle = friendlyTitle.replace(/\s+(Command\s+)?Hub$/i, '').trim();
  }

  // Initials fallback for user avatar when portraitUrl is missing
  const getInitials = (name?: string | null) => {
    return (name || 'U')
      .split(' ')
      .filter(Boolean)
      .map(n => n[0])
      .join('')
      .toUpperCase();
  };

  return (
    <header className="fixed top-0 left-0 right-0 h-header-height z-50 flex border-b border-[#e8e2d8] select-none font-sans overflow-hidden">
      {/* Logo section with your name, with its black background (#222222) */}
      <div className="w-64 h-full bg-[#222222] flex items-center justify-between px-3 shrink-0 border-r border-white/10 relative">
        {!isMenuSearchOpen ? (
          <>
            {/* Fixed Left Group: Hamburger + Logo (without shift) */}
            <div className="flex items-center gap-2.5 min-w-0">
              {/* Hamburger Button */}
              <button 
                onClick={onToggleSidebar}
                className="p-1 hover:bg-white/10 active:scale-95 transition-all text-white rounded flex items-center justify-center cursor-pointer shrink-0"
                title={isSidebarCollapsed ? "Show menu" : "Hide menu"}
              >
                <span className="material-symbols-outlined text-[24px]">menu</span>
              </button>

              {/* Logo / Complete Backoffice Branding */}
              <div 
                onClick={onLogoClick}
                className="flex items-center gap-2 cursor-pointer hover:opacity-90 active:scale-98 transition-all select-none min-w-0"
              >
                <img 
                  alt="X7 Point of Sale" 
                  className="w-auto object-contain h-[30px] shrink-0" 
                  src={logoX7} 
                />
                <div className="text-left flex flex-col justify-center min-w-0">
                  <span 
                    style={{ color: '#ffffff', display: 'block', fontSize: '11px', fontWeight: 'bold', lineHeight: '1.2', letterSpacing: '0.08em', textTransform: 'uppercase' }}
                  >
                    POINT OF SALE
                  </span>
                  <span 
                    style={{ color: '#d51f2c', display: 'block', fontSize: '9px', fontWeight: 'bold', lineHeight: '1.2', letterSpacing: '0.1em', textTransform: 'uppercase', marginTop: '1px' }}
                  >
                    Backoffice
                  </span>
                </div>
              </div>
            </div>

            {/* Magnifying glass on the right (fixed space reserved to avoid logo jumps) */}
            <button
              type="button"
              onClick={() => setIsMenuSearchOpen(true)}
              className={`p-1.5 text-white/70 hover:text-white hover:bg-white/10 rounded transition-all cursor-pointer shrink-0 ml-auto ${
                isSidebarCollapsed ? 'invisible pointer-events-none' : 'visible opacity-100'
              }`}
              title="Search sidebar menu"
              aria-label="Search sidebar menu"
            >
              <span className="material-symbols-outlined text-[20px]">search</span>
            </button>
          </>
        ) : (
          <>
            {/* Full size original logo (X7 icon only + search) */}
            <div 
              onClick={onLogoClick}
              className="flex items-center cursor-pointer hover:opacity-90 transition-all select-none shrink-0"
              title="X7 POS Home"
            >
              <img 
                alt="X7 POS" 
                className="w-auto object-contain h-[30px] shrink-0" 
                src={logoX7} 
              />
            </div>

            {/* Expanded search field */}
            <div className="flex-1 relative flex items-center min-w-0 ml-1">
              <input
                type="text"
                autoFocus
                value={menuSearchQuery}
                onChange={(e) => {
                  setMenuSearchQuery(e.target.value);
                  onMenuSearchChange?.(e.target.value);
                }}
                placeholder="Search menu..."
                className="w-full bg-white/10 border border-white/20 text-white placeholder-white/50 text-xs pl-2 pr-7 py-1 rounded outline-none focus:border-[#d51f2c] transition-all font-sans"
              />
              <button
                type="button"
                onClick={() => {
                  setIsMenuSearchOpen(false);
                  setMenuSearchQuery('');
                  onMenuSearchChange?.('');
                }}
                className="absolute right-1 text-white/60 hover:text-white transition-colors cursor-pointer"
                title="Close search"
              >
                <span className="material-symbols-outlined text-[16px]">close</span>
              </button>
            </div>
          </>
        )}

        {/* Live search results dropdown */}
        {isMenuSearchOpen && menuSearchQuery.trim() !== '' && (
          <div className="absolute top-16 left-0 w-64 bg-[#2a2a2a] text-white shadow-2xl rounded-b border-b border-x border-white/10 z-[10000] p-2 max-h-80 overflow-y-auto text-left font-sans animate-fade-in">
            <div className="text-[10px] font-bold uppercase tracking-wider text-white/50 px-2 py-1 border-b border-white/10 mb-1 flex justify-between items-center">
              <span>Menu Search ({menuSearchResults.length})</span>
              <span className="text-[9px] text-white/40">Click to navigate</span>
            </div>
            {menuSearchResults.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-white/60">
                No matching menu items found
              </div>
            ) : (
              menuSearchResults.map((item) => (
                <div
                  key={item.id}
                  onClick={() => {
                    onSelectFeature?.(item.id, item.categoryId);
                    setIsMenuSearchOpen(false);
                    setMenuSearchQuery('');
                    onMenuSearchChange?.('');
                  }}
                  className="px-2.5 py-2 hover:bg-white/10 rounded cursor-pointer transition-colors flex items-center justify-between text-xs group"
                >
                  <div className="flex flex-col min-w-0 pr-2">
                    <span className="font-semibold text-white group-hover:text-[#d51f2c] transition-colors truncate">
                      {item.name}
                    </span>
                    <span className="text-[10px] text-white/50 truncate">
                      {item.categoryName}
                    </span>
                  </div>
                  <span className="material-symbols-outlined text-white/40 group-hover:text-white text-[16px] shrink-0">
                    chevron_right
                  </span>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Main Header content with light background */}
      <div className="flex-1 h-full bg-surface flex justify-between items-center px-xl">
        {/* Left Side: Breadcrumbs & Titles */}
        <div className="flex items-center gap-4 min-w-0">
          <div className="flex flex-col text-left min-w-0">
            {/* Breadcrumb location tracking */}
            <nav className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[#5f5e5e] mb-0.5 truncate whitespace-nowrap">
              {breadcrumbItems.map((item, idx) => (
                <React.Fragment key={idx}>
                  {idx > 0 && (
                    <span className="material-symbols-outlined text-[10px] text-text/40" style={{ fontVariationSettings: "'wght' 700" }}>
                      chevron_right
                    </span>
                  )}
                  <span className={idx === breadcrumbItems.length - 1 ? 'text-primary font-bold' : ''}>
                    {item}
                  </span>
                </React.Fragment>
              ))}
            </nav>
            
            {/* Main Headline */}
            <h2 className="text-lg font-bold text-primary leading-tight truncate whitespace-nowrap">
              {friendlyTitle}
            </h2>
          </div>
        </div>

        {/* Lado Derecho: Utilidades (Notificaciones, Help, Settings) & User Profile */}
        <div className="flex items-center gap-6">
          {/* Quick Utility Tools */}
          <div className="flex items-center gap-3 text-primary">
            {/* Notifications Utility */}
            <div className="relative">
              <button
                onClick={() => setShowNotifications(!showNotifications)}
                className="p-2 text-primary hover:bg-surface-container-low rounded transition-colors duration-200 relative flex items-center justify-center"
                title="Notifications"
              >
                <span className="material-symbols-outlined">notifications</span>
                {/* Conditional Unread Indicator bound to the notification count */}
                {notifications.length > 0 && (
                  <span className="absolute top-2 right-2 w-2 h-2 bg-primary rounded-full border border-surface"></span>
                )}
              </button>

              {/* Notification Dropdown */}
              {showNotifications && (
                <div className="absolute right-0 mt-2 w-80 bg-white border border-[#e8e2d8] shadow-2xl z-50 text-left rounded-sm">
                  <div className="p-3 bg-[#222222] text-white text-xs font-bold uppercase rounded-t-sm flex justify-between items-center">
                    <span>Notifications Queue</span>
                    <span className="bg-primary px-1.5 py-0.5 text-[9px] rounded text-white font-bold">
                      {notifications.length} Unread
                    </span>
                  </div>
                  <div className="divide-y divide-[#e8e2d8] max-h-60 overflow-y-auto custom-scrollbar">
                    {notifications.length === 0 ? (
                      <p className="p-4 text-xs text-secondary italic text-center">No notifications found.</p>
                    ) : (
                      notifications.map((n) => (
                        <div key={n.id} className="p-3 hover:bg-[#f9f7f4] transition-colors duration-200">
                          <p className="text-xs font-bold text-[#222222]">{n.title}</p>
                          <p className="text-[11px] text-[#666666] mt-0.5">{n.message}</p>
                          <span className="text-[9px] text-secondary mt-1 block text-right">{n.time}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Time Clock Terminal Utility */}
            <button
              onClick={() => {
                window.dispatchEvent(new CustomEvent('open-time-clock-kiosk'));
              }}
              className="px-2.5 py-1 bg-[#d51f2c] hover:bg-[#b01a24] text-white rounded font-bold text-xs uppercase flex items-center gap-1 transition-colors duration-200 shadow-sm"
              title="Time Clock Terminal"
            >
              <span className="material-symbols-outlined text-base">punch_clock</span>
              <span className="hidden lg:inline text-[11px]">Time Clock</span>
            </button>

            {/* Help Center Utility */}
            <a
              href="/support/help-center"
              onClick={(e) => {
                e.preventDefault();
                alert('Provisional Help Center directory: /support/help-center');
              }}
              className="p-2 text-primary hover:bg-surface-container-low rounded transition-colors duration-200 flex items-center justify-center"
              title="Help Center"
            >
              <span className="material-symbols-outlined">help</span>
            </a>

            {/* Settings Utility */}
            <a
              href="/settings/account"
              onClick={(e) => {
                e.preventDefault();
                alert('Provisional Account settings layout: /settings/account');
              }}
              className="p-2 text-primary hover:bg-surface-container-low rounded transition-colors duration-200 flex items-center justify-center"
              title="Settings"
            >
              <span className="material-symbols-outlined">settings</span>
            </a>
            
            <div className="h-8 w-px bg-[#e8e2d8] mx-2"></div>
          </div>

          {/* User Profile Identity Block */}
          {profile && (
            <div 
              onClick={() => alert(`Profile of ${profile.name} (${profile.role})`)}
              className="flex items-center gap-3 p-1.5 rounded-lg hover:bg-surface-container-low transition-colors duration-200 cursor-pointer"
            >
              <div className="text-right">
                <p className="text-body-sm font-semibold text-[#222222] leading-none">
                  {profile.name}
                </p>
                <p className="text-[11px] text-secondary">
                  {profile.role}
                </p>
              </div>
              
              {profile.portraitUrl ? (
                <img
                  alt="Profile Portrait"
                  className="w-9 h-9 rounded-full object-cover border border-[#e8e2d8] shadow-sm hover:opacity-95 transition-opacity duration-200"
                  src={profile.portraitUrl}
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                    const fallbackAvatar = e.currentTarget.nextElementSibling as HTMLElement;
                    if (fallbackAvatar) fallbackAvatar.style.display = 'flex';
                  }}
                />
              ) : null}
              
              <div 
                style={{ display: profile.portraitUrl ? 'none' : 'flex' }}
                className="w-9 h-9 rounded-full bg-primary text-white flex items-center justify-center font-bold text-sm select-none border border-[#e8e2d8] shadow-sm"
              >
                {getInitials(profile.name)}
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
