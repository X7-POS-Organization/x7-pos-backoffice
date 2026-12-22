import React, { useMemo, useState } from 'react';
import type { LoyaltyReward, LoyaltyRewardsQuickLaunchProps } from './types';
import { downloadLoyaltyRewardsCsv } from './loyalty-rewards-helpers';

export const LoyaltyRewardsQuickLaunch: React.FC<
  LoyaltyRewardsQuickLaunchProps
> = ({
  rewards = [],
  filteredRewards,
  productNameById,
  selectedRowIds = [],
  selectedRewards,
  onOpenBulkUpdateCost,
  onOpenToggleStatus,
  onExportCatalogCsv,
  isLoading = false,
  exportFilename,
  isPersistent = false,
  className = '',
  children,
}) => {
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  const exportTargets: LoyaltyReward[] = useMemo(
    () => filteredRewards ?? rewards,
    [filteredRewards, rewards],
  );

  const selectedCount = useMemo(() => {
    if (selectedRewards && selectedRewards.length > 0) {
      return selectedRewards.length;
    }
    return selectedRowIds.length;
  }, [selectedRewards, selectedRowIds]);

  const showTransientFeedback = (message: string) => {
    setFeedbackMessage(message);
    window.setTimeout(() => {
      setFeedbackMessage((current) => (current === message ? null : current));
    }, 4500);
  };

  const handleBulkUpdateCost = () => {
    if (isLoading) return;
    onOpenBulkUpdateCost?.();
    if (!onOpenBulkUpdateCost) {
      showTransientFeedback('Bulk point cost update dialog opened.');
    }
  };

  const handleToggleRewardStatus = () => {
    if (isLoading) return;
    onOpenToggleStatus?.();
    if (!onOpenToggleStatus) {
      showTransientFeedback('Toggle reward status dialog opened.');
    }
  };

  const handleExportCatalog = () => {
    if (isLoading) return;
    const csvContent = downloadLoyaltyRewardsCsv(
      exportTargets,
      productNameById,
      exportFilename,
    );
    onExportCatalogCsv?.(csvContent, exportTargets);
    showTransientFeedback(
      `Exported ${exportTargets.length} ${
        exportTargets.length === 1 ? 'loyalty reward' : 'loyalty rewards'
      } to CSV.`,
    );
  };

  const positionClass = isPersistent
    ? 'sticky bottom-12 sm:bottom-[46px] z-30'
    : 'relative';

  const summaryText =
    selectedCount > 0
      ? `${selectedCount} ${selectedCount === 1 ? 'reward' : 'rewards'} selected`
      : `${exportTargets.length} ${
          exportTargets.length === 1 ? 'reward' : 'rewards'
        } in catalog`;

  return (
    <aside
      aria-label="Loyalty Rewards Quick Launch Bar"
      data-testid="loyalty-rewards-quick-launch"
      className={`${positionClass} w-full flex flex-col gap-2.5 ${className}`.trim()}
    >
      <div className="bg-[#2a2a2a] rounded-xl p-8 flex flex-col md:flex-row justify-between items-center gap-6">
        <div className="text-center md:text-left">
          <h3 className="!text-white font-bold text-lg font-sans tracking-wide">
            Loyalty Rewards Quick Launch
          </h3>
          <p className="text-white/60 text-body-sm mt-1 max-w-md font-sans">
            Batch adjust reward point costs, toggle reward catalog availability,
            or export the catalog to CSV ({summaryText}).
          </p>
        </div>

        <div className="flex flex-wrap justify-center md:justify-end gap-3 items-center">
          <button
            type="button"
            disabled={isLoading || rewards.length === 0}
            onClick={handleBulkUpdateCost}
            data-testid="quick-launch-bulk-update-cost-btn"
            className="quick-launch-btn px-5 py-2.5 bg-white text-[#1d1c17] font-bold text-label-caps border-b-4 border-[#ae001a] hover:text-[#ae001a] hover:border-[#ae001a] hover:-translate-y-0.5 transition-all duration-200 rounded flex items-center gap-2 cursor-pointer font-poppins disabled:opacity-45 disabled:cursor-not-allowed disabled:hover:translate-y-0 disabled:hover:text-[#1d1c17]"
          >
            <span
              aria-hidden="true"
              className="material-symbols-outlined text-[18px]"
            >
              toll
            </span>
            <span>BULK UPDATE POINT COST</span>
          </button>

          <button
            type="button"
            disabled={isLoading || rewards.length === 0}
            onClick={handleToggleRewardStatus}
            data-testid="quick-launch-toggle-reward-status-btn"
            className="quick-launch-btn px-5 py-2.5 bg-white text-[#1d1c17] font-bold text-label-caps border-b-4 border-[#ae001a] hover:text-[#ae001a] hover:border-[#ae001a] hover:-translate-y-0.5 transition-all duration-200 rounded flex items-center gap-2 cursor-pointer font-poppins disabled:opacity-45 disabled:cursor-not-allowed disabled:hover:translate-y-0 disabled:hover:text-[#1d1c17]"
          >
            <span
              aria-hidden="true"
              className="material-symbols-outlined text-[18px]"
            >
              toggle_on
            </span>
            <span>TOGGLE REWARD STATUS</span>
          </button>

          <button
            type="button"
            disabled={isLoading}
            onClick={handleExportCatalog}
            data-testid="quick-launch-export-rewards-csv-btn"
            className="quick-launch-btn px-5 py-2.5 bg-white text-[#1d1c17] font-bold text-label-caps border-b-4 border-[#ae001a] hover:text-[#ae001a] hover:border-[#ae001a] hover:-translate-y-0.5 transition-all duration-200 rounded flex items-center gap-2 cursor-pointer font-poppins disabled:opacity-45 disabled:cursor-not-allowed disabled:hover:translate-y-0 disabled:hover:text-[#1d1c17]"
          >
            <span
              aria-hidden="true"
              className="material-symbols-outlined text-[18px]"
            >
              download
            </span>
            <span>EXPORT REWARDS CATALOG</span>
          </button>
        </div>
      </div>

      {children}

      {feedbackMessage && (
        <div
          role="status"
          aria-live="polite"
          data-testid="loyalty-rewards-quick-launch-status"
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
