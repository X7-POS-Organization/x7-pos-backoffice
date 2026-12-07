import React, { useCallback, useEffect, useState } from 'react';
import {
  apiRequest,
  getWithFallback,
  unwrapList,
  type MaybeEnvelopedList,
} from '@/shared/api/http';
import {
  LoyaltyCouponStatus,
  LoyaltyCouponStatusFilter,
  LoyaltySubModuleId,
  type LoyaltyCoupon,
  type LoyaltyCustomer,
} from './types';
import { LoyaltyCouponsHeader } from './LoyaltyCouponsHeader';
import { LoyaltyCouponsGrid } from './LoyaltyCouponsGrid';
import { LoyaltyCouponsQuickLaunch } from './LoyaltyCouponsQuickLaunch';
import { LoyaltyNavHub } from './LoyaltyNavHub';
import { GenerateLoyaltyCouponModal } from './GenerateLoyaltyCouponModal';
import { IssueBatchCouponsModal } from './IssueBatchCouponsModal';

const NAV_TAB_TO_MERCHANT_VIEW: Record<LoyaltySubModuleId, string> = {
  [LoyaltySubModuleId.CUSTOMERS]: 'loyalty-customers',
  [LoyaltySubModuleId.COUPONS]: 'loyalty-coupons',
  [LoyaltySubModuleId.POINT_TRANSACTIONS]: 'loyalty-point-transactions',
  [LoyaltySubModuleId.REDEMPTIONS]: 'loyalty-rewards-redemptions',
  [LoyaltySubModuleId.PROGRAMS]: 'loyalty-programs',
  [LoyaltySubModuleId.REWARDS]: 'loyalty-rewards',
  [LoyaltySubModuleId.TIERS]: 'loyalty-tiers',
  [LoyaltySubModuleId.ANALYTICS]: 'loyalty-system-hub',
};

export interface LoyaltyCouponsViewProps {
  onNavigate?: (view: string) => void;
}

export const LoyaltyCouponsView: React.FC<LoyaltyCouponsViewProps> = ({
  onNavigate,
}) => {
  const [coupons, setCoupons] = useState<LoyaltyCoupon[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<LoyaltyCouponStatusFilter>(
    LoyaltyCouponStatusFilter.ALL,
  );
  const [selectedRowIds, setSelectedRowIds] = useState<(number | string)[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const [isGenerateModalOpen, setIsGenerateModalOpen] = useState(false);
  const [isBatchModalOpen, setIsBatchModalOpen] = useState(false);

  const showNotice = useCallback((message: string) => {
    setStatusNotice(message);
    window.setTimeout(() => {
      setStatusNotice((current) => (current === message ? null : current));
    }, 4500);
  }, []);

  const hydrateCoupons = useCallback(async () => {
    setIsLoading(true);
    try {
      const [couponsRes, membersRes] = await Promise.allSettled([
        getWithFallback<MaybeEnvelopedList<LoyaltyCoupon>>(
          ['/v1/loyalty-coupons', '/loyalty-coupons'],
          'Failed to load loyalty coupons.',
        ),
        getWithFallback<MaybeEnvelopedList<LoyaltyCustomer>>(
          ['/v1/loyalty-customers?limit=100', '/loyalty-customers?limit=100'],
          'Failed to load loyalty members.',
        ),
      ]);

      const members =
        membersRes.status === 'fulfilled' ? unwrapList(membersRes.value) : [];
      const memberById = new Map<string, LoyaltyCustomer>();
      for (const m of members) {
        memberById.set(String(m.id), m);
      }

      if (couponsRes.status === 'fulfilled') {
        const rawCoupons = unwrapList(couponsRes.value);
        const enriched = rawCoupons.map((coupon) => {
          const lcId =
            coupon.loyaltyCustomer?.id ??
            coupon.loyaltyCustomerId ??
            coupon.loyalty_customer_id;
          const matched = lcId !== undefined && lcId !== null
            ? memberById.get(String(lcId))
            : undefined;
          if (!matched) return coupon;
          return {
            ...coupon,
            loyaltyCustomer: {
              id: matched.id,
              customerId: matched.customer?.id ?? matched.customerId,
              customer: matched.customer ?? null,
            },
          };
        });
        setCoupons(enriched);
      }
    } catch {
      // Grid displays empty/error feedback gracefully if endpoint is unreachable
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void hydrateCoupons();
  }, [hydrateCoupons]);

  const handleNavHubChange = (id: LoyaltySubModuleId) => {
    const viewKey = NAV_TAB_TO_MERCHANT_VIEW[id];
    onNavigate?.(viewKey);
  };

  const handleExpireOutdated = async (outdatedCoupons: LoyaltyCoupon[]) => {
    if (outdatedCoupons.length === 0) return;
    for (const coupon of outdatedCoupons) {
      await apiRequest<unknown>(
        `/loyalty-coupons/${encodeURIComponent(coupon.id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status: LoyaltyCouponStatus.EXPIRED }),
        },
        `Failed to expire coupon ${coupon.code}.`,
      );
    }
    await hydrateCoupons();
    showNotice(
      `Expired ${outdatedCoupons.length} outdated active ${
        outdatedCoupons.length === 1 ? 'coupon' : 'coupons'
      }.`,
    );
  };

  return (
    <div
      className="w-full space-y-6 font-sans pb-24"
      data-testid="loyalty-coupons-view"
    >
      {statusNotice && (
        <div
          role="status"
          aria-live="polite"
          className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold rounded-lg flex items-center gap-2"
        >
          <span className="material-symbols-outlined text-base" aria-hidden="true">
            check_circle
          </span>
          <span>{statusNotice}</span>
        </div>
      )}

      <LoyaltyCouponsHeader
        coupons={coupons}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        statusFilter={statusFilter}
        onStatusFilterChange={setStatusFilter}
        onGenerateCouponClick={() => setIsGenerateModalOpen(true)}
        onRefresh={() => void hydrateCoupons()}
        isLoading={isLoading}
      />

      <LoyaltyCouponsGrid
        coupons={coupons}
        searchQuery={searchQuery}
        statusFilter={statusFilter}
        selectedRowIds={selectedRowIds}
        onSelectionChange={setSelectedRowIds}
        onCouponsChange={setCoupons}
        onOpenOrder={(orderId) => {
          onNavigate?.('orders');
          showNotice(`Opening POS transaction view for Order #${orderId}.`);
        }}
        onRefresh={() => void hydrateCoupons()}
        isLoading={isLoading}
      />

      <LoyaltyCouponsQuickLaunch
        coupons={coupons}
        selectedRowIds={selectedRowIds}
        onIssueBatchCoupons={() => setIsBatchModalOpen(true)}
        onExpireOutdated={handleExpireOutdated}
        onCouponsChange={setCoupons}
        isLoading={isLoading}
      />

      <LoyaltyNavHub
        activeTab={LoyaltySubModuleId.COUPONS}
        currentRoute="/growth/loyalty/coupons"
        onNavigate={handleNavHubChange}
        onBack={() => onNavigate?.('loyalty-system-hub')}
      />

      <GenerateLoyaltyCouponModal
        isOpen={isGenerateModalOpen}
        onClose={() => setIsGenerateModalOpen(false)}
        onSuccess={(message) => {
          showNotice(message);
          void hydrateCoupons();
        }}
      />

      <IssueBatchCouponsModal
        isOpen={isBatchModalOpen}
        onClose={() => setIsBatchModalOpen(false)}
        onSuccess={(message) => {
          setSelectedRowIds([]);
          showNotice(message);
          void hydrateCoupons();
        }}
      />
    </div>
  );
};
