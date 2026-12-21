import React from 'react';
import { QuickLaunchPanel, type QuickLaunchAction } from '@/shared/components/QuickLaunchPanel';

export type PosQuickLaunchModule =
  | 'orders'
  | 'order-items'
  | 'order-item-modifiers'
  | 'order-discounts'
  | 'order-taxes'
  | 'order-payments'
  | 'payment-gateway-configs'
  | 'payment-terminals';

export interface PosQuickLaunchProps {
  activeModule: PosQuickLaunchModule;
  onNavigate?: (view: string) => void;
  /** Includes a direct Cash Drawers shortcut for checkout & settlement workspaces. */
  includeCashDrawers?: boolean;
}

const POS_QUICK_LAUNCH_ANCHORS: Array<{
  key: PosQuickLaunchModule;
  label: string;
  icon: string;
}> = [
  { key: 'orders', label: 'ORDERS', icon: 'receipt' },
  { key: 'order-items', label: 'ORDER ITEMS', icon: 'restaurant_menu' },
  { key: 'order-item-modifiers', label: 'MODIFIERS', icon: 'tune' },
  { key: 'order-discounts', label: 'DISCOUNTS', icon: 'sell' },
  { key: 'order-taxes', label: 'TAXES', icon: 'percent' },
  { key: 'order-payments', label: 'PAYMENTS', icon: 'credit_card' },
  { key: 'payment-gateway-configs', label: 'GATEWAYS', icon: 'account_balance' },
  { key: 'payment-terminals', label: 'TERMINALS', icon: 'contactless' },
];

export const PosQuickLaunch: React.FC<PosQuickLaunchProps> = ({
  activeModule,
  onNavigate,
  includeCashDrawers = false,
}) => {
  const actions: QuickLaunchAction[] = [
    ...POS_QUICK_LAUNCH_ANCHORS.map((anchor) => ({
      id: anchor.key,
      label: anchor.label,
      icon: anchor.icon,
      active: anchor.key === activeModule,
      onClick: () => onNavigate?.(anchor.key),
    })),
    ...(includeCashDrawers
      ? [
          {
            id: 'cash-drawers',
            label: 'CASH DRAWERS',
            icon: 'point_of_sale',
            active: false,
            onClick: () => onNavigate?.('cash-drawers'),
          },
        ]
      : []),
  ];

  return (
    <nav aria-label="Related POS shortcuts" data-testid="pos-quick-launch">
      <QuickLaunchPanel
        title="POS Quick Launch"
        description="Jump directly to Order Items, Modifiers, Discounts, Taxes, Card Payments, Gateways, or Counter Terminals without leaving Point of Sale."
        actions={actions}
      />
    </nav>
  );
};

export default PosQuickLaunch;
