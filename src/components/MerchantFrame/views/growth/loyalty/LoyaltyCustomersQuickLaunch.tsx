import React, { useMemo, useState } from 'react';
import {
  QuickLaunchPanel,
  type QuickLaunchAction,
} from '@/shared/components/QuickLaunchPanel';
import type {
  LoyaltyCustomer,
  LoyaltyCustomersQuickLaunchProps,
} from './types';
import {
  calculateLoyaltyCustomerMetrics,
  downloadLoyaltyCustomersCsv,
  formatPoints,
} from './loyalty-customers-helpers';

export const LoyaltyCustomersQuickLaunch: React.FC<
  LoyaltyCustomersQuickLaunchProps
> = ({
  customers = [],
  selectedRowIds = [],
  selectedCustomers,
  onBulkAdjustPoints,
  onReEvaluateTiers,
  onExportCustomerLedgerCsv,
  onAuditReport,
  isLoading = false,
  exportFilename,
  isPersistent = false,
  className = '',
  children,
}) => {
  const [isProcessing, setIsProcessing] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  const targetCustomers: LoyaltyCustomer[] = useMemo(() => {
    if (selectedCustomers && selectedCustomers.length > 0) {
      return selectedCustomers;
    }
    if (selectedRowIds.length > 0) {
      return customers.filter((c) => selectedRowIds.includes(c.id));
    }
    return customers;
  }, [customers, selectedCustomers, selectedRowIds]);

  const hasSelection =
    (selectedCustomers?.length ?? 0) > 0 || selectedRowIds.length > 0;
  const scopeCount = targetCustomers.length;

  const showTransientFeedback = (message: string) => {
    setFeedbackMessage(message);
    window.setTimeout(() => {
      setFeedbackMessage((current) => (current === message ? null : current));
    }, 4000);
  };

  const handleBulkAdjustPoints = () => {
    if (isLoading || isProcessing) return;
    onBulkAdjustPoints?.(targetCustomers);
    if (!onBulkAdjustPoints) {
      showTransientFeedback(
        `Bulk point adjustment ready for ${scopeCount} ${
          scopeCount === 1 ? 'member' : 'members'
        }.`,
      );
    }
  };

  const handleReEvaluateTiers = async () => {
    if (isLoading || isProcessing) return;
    setIsProcessing(true);
    try {
      await onReEvaluateTiers?.(targetCustomers);
      showTransientFeedback(
        `Tier re-evaluation triggered for ${scopeCount} ${
          scopeCount === 1 ? 'member' : 'members'
        }.`,
      );
    } catch {
      showTransientFeedback('Failed to re-evaluate loyalty tiers.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleExportCsv = () => {
    if (isLoading || isProcessing) return;
    setIsProcessing(true);
    try {
      const filename =
        exportFilename ??
        `loyalty_customer_ledger_${new Date().toISOString().slice(0, 10)}.csv`;
      const csvContent = downloadLoyaltyCustomersCsv(targetCustomers, filename);
      onExportCustomerLedgerCsv?.(csvContent, targetCustomers);
      showTransientFeedback(
        `Exported ${targetCustomers.length} loyalty customer ${
          targetCustomers.length === 1 ? 'record' : 'records'
        } to ${filename}.`,
      );
    } catch {
      showTransientFeedback('Failed to export loyalty customer ledger CSV.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleAuditReport = () => {
    if (isLoading || isProcessing) return;
    if (onAuditReport) {
      onAuditReport(targetCustomers);
      return;
    }
    const summary = calculateLoyaltyCustomerMetrics(targetCustomers);
    showTransientFeedback(
      `Audit Summary — Active: ${formatPoints(
        summary.totalActiveCustomers,
      )} | Current: ${formatPoints(
        summary.totalCurrentRedeemablePoints,
      )} pts | Lifetime: ${formatPoints(summary.lifetimePointsAccumulated)} pts`,
    );
  };

  const actions: QuickLaunchAction[] = [
    {
      label: 'BULK ADJUST POINTS',
      icon: 'tune',
      onClick: handleBulkAdjustPoints,
    },
    {
      label: 'RE-EVALUATE TIERS',
      icon: 'military_tech',
      onClick: () => void handleReEvaluateTiers(),
    },
    {
      label: 'EXPORT CUSTOMER LEDGER CSV',
      icon: 'download',
      onClick: handleExportCsv,
    },
    {
      label: 'AUDIT REPORT',
      icon: 'fact_check',
      onClick: handleAuditReport,
    },
  ];

  const positionClass = isPersistent
    ? 'sticky bottom-12 sm:bottom-[46px] z-30'
    : 'relative';

  return (
    <aside
      aria-label="Loyalty Customers Quick Launch Bar"
      data-testid="loyalty-customers-quick-launch"
      className={`${positionClass} w-full flex flex-col gap-2.5 ${className}`.trim()}
    >
      <QuickLaunchPanel
        title="Loyalty Customers Quick Launch"
        description={`Execute bulk point adjustments, re-evaluate member tiers, export customer ledgers, or run an audit report (${scopeCount} ${
          hasSelection ? 'selected' : 'members'
        }).`}
        actions={actions}
      />

      {children}

      {feedbackMessage && (
        <div
          role="status"
          aria-live="polite"
          data-testid="loyalty-customers-quick-launch-status"
          className="text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-2.5 flex items-center gap-2 font-sans"
        >
          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
            check_circle
          </span>
          <span>{feedbackMessage}</span>
        </div>
      )}
    </aside>
  );
};
