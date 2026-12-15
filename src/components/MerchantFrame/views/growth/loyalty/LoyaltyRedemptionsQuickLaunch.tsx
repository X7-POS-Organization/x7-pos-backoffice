import React, { useState } from 'react';
import {
  QuickLaunchPanel,
  type QuickLaunchAction,
} from '@/shared/components/QuickLaunchPanel';
import type { LoyaltyRedemptionsQuickLaunchProps } from './types';
import { downloadLoyaltyRedemptionsCsv } from './loyalty-redemptions-helpers';

export const LoyaltyRedemptionsQuickLaunch: React.FC<
  LoyaltyRedemptionsQuickLaunchProps
> = ({
  redemptions = [],
  filteredRedemptions,
  activeCashierFilter = 'ALL',
  onExportAuditLogCsv,
  onOpenCashierFilter,
  onOpenComplianceSummary,
  isLoading = false,
  exportFilename,
  isPersistent = false,
  className = '',
  children,
}) => {
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  const exportTargets = filteredRedemptions ?? redemptions;
  const hasCashierFilter =
    Boolean(activeCashierFilter) && activeCashierFilter !== 'ALL';

  const showTransientFeedback = (message: string) => {
    setFeedbackMessage(message);
    window.setTimeout(() => {
      setFeedbackMessage((current) => (current === message ? null : current));
    }, 4500);
  };

  const handleExportCsv = () => {
    if (isLoading) return;
    const csvContent = downloadLoyaltyRedemptionsCsv(
      exportTargets,
      exportFilename,
    );
    onExportAuditLogCsv?.(csvContent, exportTargets);
    showTransientFeedback(
      `Exported ${exportTargets.length} ${
        exportTargets.length === 1 ? 'redemption record' : 'redemption records'
      } to CSV.`,
    );
  };

  const handleOpenCashierFilter = () => {
    if (isLoading) return;
    onOpenCashierFilter?.();
    if (!onOpenCashierFilter) {
      showTransientFeedback('Cashier filter modal triggered.');
    }
  };

  const handleOpenComplianceSummary = () => {
    if (isLoading) return;
    onOpenComplianceSummary?.();
    if (!onOpenComplianceSummary) {
      showTransientFeedback('Compliance summary modal triggered.');
    }
  };

  const actions: QuickLaunchAction[] = [
    {
      label: 'EXPORT AUDIT LOG CSV',
      icon: 'download',
      onClick: handleExportCsv,
    },
    {
      label: hasCashierFilter
        ? `FILTER BY CASHIER (#${activeCashierFilter})`
        : 'FILTER BY CASHIER',
      icon: 'badge',
      onClick: handleOpenCashierFilter,
    },
    {
      label: 'COMPLIANCE SUMMARY',
      icon: 'verified_user',
      onClick: handleOpenComplianceSummary,
    },
  ];

  const positionClass = isPersistent
    ? 'sticky bottom-12 sm:bottom-[46px] z-30'
    : 'relative';

  return (
    <aside
      aria-label="Loyalty Redemptions Quick Launch Bar"
      data-testid="loyalty-redemptions-quick-launch"
      className={`${positionClass} w-full flex flex-col gap-2.5 ${className}`.trim()}
    >
      <QuickLaunchPanel
        title="Redemptions Audit Quick Launch"
        description={`Export the filtered redemption audit log, isolate activity by authorizing cashier, or review compliance totals (${exportTargets.length} ${
          exportTargets.length === 1 ? 'record' : 'records'
        } in view).`}
        actions={actions}
      />

      {children}

      {feedbackMessage && (
        <div
          role="status"
          aria-live="polite"
          data-testid="loyalty-redemptions-quick-launch-status"
          className="text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-2.5 flex items-center gap-2 font-sans"
        >
          <span
            className="material-symbols-outlined text-[16px]"
            aria-hidden="true"
          >
            check_circle
          </span>
          <span>{feedbackMessage}</span>
        </div>
      )}
    </aside>
  );
};
