import React, { useCallback, useEffect, useState } from 'react';
import {
  apiRequest,
  getWithFallback,
  unwrapList,
  type MaybeEnvelopedList,
} from '@/shared/api/http';
import {
  LoyaltyPointsSourceFilter,
  LoyaltyPointTransactionStatusFilter,
  LoyaltySubModuleId,
  type LoyaltyCustomer,
  type LoyaltyPointTransaction,
  type LoyaltyPointTransactionReferenceTarget,
} from './types';
import { LOYALTY_NAV_TAB_TO_MERCHANT_VIEW } from './loyalty-customers-helpers';
import {
  getPointTransactionCustomerSummary,
  getPointTransactionLoyaltyCustomerId,
  getPointTransactionPaymentId,
} from './loyalty-point-transactions-helpers';
import { LoyaltyPointTransactionsHeader } from './LoyaltyPointTransactionsHeader';
import { LoyaltyPointTransactionsGrid } from './LoyaltyPointTransactionsGrid';
import { LoyaltyPointTransactionsQuickLaunch } from './LoyaltyPointTransactionsQuickLaunch';
import { LoyaltyNavHub } from './LoyaltyNavHub';
import { ManualPointAdjustmentModal } from './ManualPointAdjustmentModal';
import { PointReversalModal } from './PointReversalModal';
import { LoyaltyPointTransactionReferenceDrawer } from './LoyaltyPointTransactionReferenceDrawer';

export interface LoyaltyPointTransactionsViewProps {
  onNavigate?: (view: string) => void;
}

export const LoyaltyPointTransactionsView: React.FC<
  LoyaltyPointTransactionsViewProps
> = ({ onNavigate }) => {
  const [transactions, setTransactions] = useState<LoyaltyPointTransaction[]>(
    [],
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState<LoyaltyPointsSourceFilter>(
    LoyaltyPointsSourceFilter.ALL,
  );
  const [statusFilter, setStatusFilter] =
    useState<LoyaltyPointTransactionStatusFilter>(
      LoyaltyPointTransactionStatusFilter.ALL,
    );
  const [selectedRowIds, setSelectedRowIds] = useState<(number | string)[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const [isManualAdjustModalOpen, setIsManualAdjustModalOpen] = useState(false);
  const [isReversalModalOpen, setIsReversalModalOpen] = useState(false);
  const [reversalInitialTxId, setReversalInitialTxId] = useState<
    number | string | null
  >(null);
  const [referenceDrawerTarget, setReferenceDrawerTarget] =
    useState<LoyaltyPointTransactionReferenceTarget | null>(null);

  const showNotice = useCallback((message: string) => {
    setStatusNotice(message);
    window.setTimeout(() => {
      setStatusNotice((current) => (current === message ? null : current));
    }, 5000);
  }, []);

  const hydrateTransactions = useCallback(async (): Promise<
    LoyaltyPointTransaction[]
  > => {
    setIsLoading(true);
    try {
      const [transactionsRes, membersRes] = await Promise.allSettled([
        getWithFallback<MaybeEnvelopedList<LoyaltyPointTransaction>>(
          ['/loyalty-points-transactions?limit=100'],
          'Failed to load loyalty point transactions.',
        ),
        getWithFallback<MaybeEnvelopedList<LoyaltyCustomer>>(
          ['/loyalty-customers?limit=100'],
          'Failed to load loyalty members.',
        ),
      ]);

      const members =
        membersRes.status === 'fulfilled' ? unwrapList(membersRes.value) : [];
      const memberById = new Map<string, LoyaltyCustomer>();
      for (const member of members) {
        memberById.set(String(member.id), member);
      }

      if (transactionsRes.status === 'fulfilled') {
        const rawList = unwrapList(transactionsRes.value);
        const enriched = rawList.map((tx) => {
          const lcId = getPointTransactionLoyaltyCustomerId(tx);
          const matched =
            lcId !== null ? memberById.get(String(lcId)) : undefined;
          if (!matched) return tx;

          const existingSummary = getPointTransactionCustomerSummary(tx);
          return {
            ...tx,
            loyaltyCustomer: {
              id: matched.id,
              current_points:
                existingSummary?.current_points ??
                existingSummary?.currentPoints ??
                matched.current_points ??
                matched.currentPoints ??
                null,
              lifetime_points:
                existingSummary?.lifetime_points ??
                existingSummary?.lifetimePoints ??
                matched.lifetime_points ??
                matched.lifetimePoints ??
                null,
              customerId: matched.customer?.id ?? matched.customerId ?? null,
              customer: matched.customer ?? null,
            },
          };
        });
        setTransactions(enriched);
        return enriched;
      }

      return [];
    } catch {
      // Grid displays empty/error feedback gracefully if endpoint is unreachable
      return [];
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void hydrateTransactions();
  }, [hydrateTransactions]);

  const handleNavHubChange = (id: LoyaltySubModuleId) => {
    const viewKey = LOYALTY_NAV_TAB_TO_MERCHANT_VIEW[id];
    onNavigate?.(viewKey);
  };

  const handleDeleteTransaction = async (tx: LoyaltyPointTransaction) => {
    await apiRequest<unknown>(
      `/loyalty-points-transactions/${encodeURIComponent(String(tx.id))}`,
      { method: 'DELETE' },
      `Failed to soft-delete point transaction #${tx.id}.`,
    );
    setSelectedRowIds((prev) => prev.filter((id) => id !== tx.id));
    await hydrateTransactions();
    showNotice(
      `Point transaction #${tx.id} was soft-deleted and customer points were reverted.`,
    );
  };

  const handleOpenReversalTool = (
    selectedTransaction: LoyaltyPointTransaction | null,
  ) => {
    setReversalInitialTxId(selectedTransaction?.id ?? null);
    setIsReversalModalOpen(true);
  };

  const handleResyncWithPosCash = async (): Promise<string> => {
    const latest = await hydrateTransactions();
    const withPaymentCount = latest.filter(
      (tx) => getPointTransactionPaymentId(tx) !== null,
    ).length;
    const withoutPaymentCount = latest.length - withPaymentCount;
    const message = `Re-synced with POS Cash: ${latest.length} ${
      latest.length === 1 ? 'transaction' : 'transactions'
    } audited — ${withPaymentCount} linked to a payment, ${withoutPaymentCount} without a payment link.`;
    showNotice(message);
    return message;
  };

  return (
    <div
      className="w-full space-y-6 font-sans pb-24"
      data-testid="loyalty-point-transactions-view"
    >
      {statusNotice && (
        <div
          role="status"
          aria-live="polite"
          data-testid="loyalty-point-transactions-status-notice"
          className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold rounded-lg flex items-center gap-2"
        >
          <span
            className="material-symbols-outlined text-base"
            aria-hidden="true"
          >
            check_circle
          </span>
          <span>{statusNotice}</span>
        </div>
      )}

      <LoyaltyPointTransactionsHeader
        transactions={transactions}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        sourceFilter={sourceFilter}
        onSourceFilterChange={setSourceFilter}
        statusFilter={statusFilter}
        onStatusFilterChange={setStatusFilter}
        onManualAdjustmentClick={() => setIsManualAdjustModalOpen(true)}
        onRefresh={() => void hydrateTransactions()}
        onNavigate={onNavigate}
        isLoading={isLoading}
      />

      <LoyaltyPointTransactionsGrid
        transactions={transactions}
        searchQuery={searchQuery}
        sourceFilter={sourceFilter}
        statusFilter={statusFilter}
        selectedRowIds={selectedRowIds}
        onSelectionChange={setSelectedRowIds}
        onTransactionsChange={setTransactions}
        onDeleteTransaction={handleDeleteTransaction}
        onOpenOrder={(orderId, tx) =>
          setReferenceDrawerTarget({
            kind: 'order',
            id: orderId,
            fallback: tx.order ?? { id: orderId },
            transactionId: tx.id,
          })
        }
        onOpenPayment={(paymentId, tx) =>
          setReferenceDrawerTarget({
            kind: 'payment',
            id: paymentId,
            fallback: tx.payment ?? { id: paymentId },
            transactionId: tx.id,
          })
        }
        onRefresh={() => void hydrateTransactions()}
        isLoading={isLoading}
      />

      <LoyaltyPointTransactionsQuickLaunch
        transactions={transactions}
        selectedRowIds={selectedRowIds}
        onManualAdjustment={() => setIsManualAdjustModalOpen(true)}
        onOpenReversalTool={handleOpenReversalTool}
        onResyncWithPosCash={handleResyncWithPosCash}
        isLoading={isLoading}
        isPersistent={false}
      />

      <LoyaltyNavHub
        activeTab={LoyaltySubModuleId.POINT_TRANSACTIONS}
        currentRoute="/growth/loyalty/point-transactions"
        onNavigate={handleNavHubChange}
        onBack={() => onNavigate?.('loyalty-system-hub')}
      />

      <ManualPointAdjustmentModal
        isOpen={isManualAdjustModalOpen}
        onClose={() => setIsManualAdjustModalOpen(false)}
        onSuccess={(message) => {
          showNotice(message);
          void hydrateTransactions();
        }}
      />

      <PointReversalModal
        isOpen={isReversalModalOpen}
        transactions={transactions}
        initialTransactionId={reversalInitialTxId}
        onClose={() => setIsReversalModalOpen(false)}
        onSuccess={(message) => {
          setSelectedRowIds([]);
          showNotice(message);
          void hydrateTransactions();
        }}
      />

      <LoyaltyPointTransactionReferenceDrawer
        target={referenceDrawerTarget}
        onClose={() => setReferenceDrawerTarget(null)}
      />
    </div>
  );
};
