import React, { useState } from 'react';
import {
  QuickLaunchPanel,
  type QuickLaunchAction,
} from '@/shared/components/QuickLaunchPanel';
import type { LoyaltyRewardsRedemptionsQuickLaunchProps } from './types';
import { downloadLoyaltyRewardsRedemptionsCsv } from './loyalty-rewards-redemptions-helpers';

export const LoyaltyRewardsRedemptionsQuickLaunch: React.FC<
  LoyaltyRewardsRedemptionsQuickLaunchProps
> = ({
  redemptions = [],
  filteredRedemptions,
  onReconcileWithPos,
  onExportRedemptionsCsv,
  onOpenSummaryReport,
  isLoading = false,
  exportFilename,
  isPersistent = false,
  className = '',
  children,
}) => {
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  const exportTargets = filteredRedemptions ?? redemptions;

  const showTransientFeedback = (message: string) => {
    setFeedbackMessage(message);
    window.setTimeout(() => {
      setFeedbackMessage((current) => (current === message ? null : current));
    }, 4500);
  };

  const handleReconcileWithPos = () => {
    if (isLoading) return;
    onReconcileWithPos?.();
    if (!onReconcileWithPos) {
      showTransientFeedback('POS order reconciliation triggered.');
    }
  };

  const handleExportCsv = () => {
    if (isLoading) return;
    const csvContent = downloadLoyaltyRewardsRedemptionsCsv(
      exportTargets,
      exportFilename,
    );
    onExportRedemptionsCsv?.(csvContent, exportTargets);
    showTransientFeedback(
      `Exported ${exportTargets.length} ${
        exportTargets.length === 1
          ? 'reward redemption'
          : 'reward redemptions'
      } to CSV.`,
    );
  };

  const handleOpenSummaryReport = () => {
    if (isLoading) return;
    onOpenSummaryReport?.();
    if (!onOpenSummaryReport) {
      showTransientFeedback('Summary report modal triggered.');
    }
  };

  const actions: QuickLaunchAction[] = [
    {
      label: 'RECONCILE WITH POS',
      icon: 'fact_check',
      onClick: handleReconcileWithPos,
    },
    {
      label: 'EXPORT REDEMPTIONS CSV',
      icon: 'download',
      onClick: handleExportCsv,
    },
    {
      label: 'VIEW SUMMARY REPORT',
      icon: 'summarize',
      onClick: handleOpenSummaryReport,
    },
  ];

  const positionClass = isPersistent
    ? 'sticky bottom-12 sm:bottom-[46px] z-30'
    : 'relative';

  return (
    <aside
      aria-label="Loyalty Rewards Redemptions Quick Launch Bar"
      data-testid="loyalty-rewards-redemptions-quick-launch"
      className={`${positionClass} w-full flex flex-col gap-2.5 ${className}`.trim()}
    >
      <QuickLaunchPanel
        title="Rewards Redemptions Quick Launch"
        description={`Verify redemption liabilities against live POS orders, export the filtered ledger, or inspect summary breakdowns (${exportTargets.length} ${
          exportTargets.length === 1 ? 'record' : 'records'
        } in view).`}
        actions={actions}
      />

      {children}

      {feedbackMessage && (
        <div
          role="status"
          aria-live="polite"
          data-testid="loyalty-rewards-redemptions-quick-launch-status"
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
