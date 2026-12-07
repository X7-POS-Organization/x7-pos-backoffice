import React, { useMemo, useState } from 'react';
import {
  QuickLaunchPanel,
  type QuickLaunchAction,
} from '@/shared/components/QuickLaunchPanel';
import {
  LoyaltyCouponStatus,
  type LoyaltyCoupon,
  type LoyaltyCouponsQuickLaunchProps,
} from './types';
import {
  downloadLoyaltyCouponsCsv,
  findOutdatedActiveCoupons,
} from './loyalty-coupons-helpers';

export const LoyaltyCouponsQuickLaunch: React.FC<
  LoyaltyCouponsQuickLaunchProps
> = ({
  coupons = [],
  selectedRowIds = [],
  selectedCoupons,
  onIssueBatchCoupons,
  onExpireOutdated,
  onExportDiscountReport,
  onCouponsChange,
  isLoading = false,
  exportFilename,
  isPersistent = false,
  className = '',
  children,
}) => {
  const [isProcessing, setIsProcessing] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  const targetCoupons: LoyaltyCoupon[] = useMemo(() => {
    if (selectedCoupons && selectedCoupons.length > 0) {
      return selectedCoupons;
    }
    if (selectedRowIds.length > 0) {
      return coupons.filter((c) => selectedRowIds.includes(c.id));
    }
    return coupons;
  }, [coupons, selectedCoupons, selectedRowIds]);

  const hasSelection =
    (selectedCoupons?.length ?? 0) > 0 || selectedRowIds.length > 0;
  const scopeCount = targetCoupons.length;

  const outdatedCount = useMemo(
    () => findOutdatedActiveCoupons(targetCoupons).length,
    [targetCoupons],
  );

  const showTransientFeedback = (message: string) => {
    setFeedbackMessage(message);
    window.setTimeout(() => {
      setFeedbackMessage((current) => (current === message ? null : current));
    }, 4000);
  };

  const handleIssueBatch = () => {
    if (isLoading || isProcessing) return;
    onIssueBatchCoupons?.(targetCoupons);
    if (!onIssueBatchCoupons) {
      showTransientFeedback('Batch coupon issuance workflow triggered.');
    }
  };

  const handleExpireOutdated = async () => {
    if (isLoading || isProcessing) return;
    setIsProcessing(true);
    try {
      const outdated = findOutdatedActiveCoupons(targetCoupons);
      await onExpireOutdated?.(outdated);

      if (outdated.length === 0) {
        showTransientFeedback('No outdated active coupons detected.');
        return;
      }

      if (onCouponsChange) {
        const outdatedIds = new Set(outdated.map((c) => c.id));
        const next = coupons.map((c) =>
          outdatedIds.has(c.id)
            ? { ...c, status: LoyaltyCouponStatus.EXPIRED }
            : c,
        );
        onCouponsChange(next);
      }

      showTransientFeedback(
        `Processed ${outdated.length} outdated active ${
          outdated.length === 1 ? 'coupon' : 'coupons'
        } as EXPIRED.`,
      );
    } catch {
      showTransientFeedback('Failed to expire outdated coupons.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleExportReport = () => {
    if (isLoading || isProcessing) return;
    setIsProcessing(true);
    try {
      const filename =
        exportFilename ??
        `loyalty_discount_report_${new Date().toISOString().slice(0, 10)}.csv`;
      const csvContent = downloadLoyaltyCouponsCsv(targetCoupons, filename);
      onExportDiscountReport?.(csvContent, targetCoupons);
      showTransientFeedback(
        `Exported ${targetCoupons.length} coupon ${
          targetCoupons.length === 1 ? 'record' : 'records'
        } to ${filename}.`,
      );
    } catch {
      showTransientFeedback('Failed to export loyalty discount report CSV.');
    } finally {
      setIsProcessing(false);
    }
  };

  const actions: QuickLaunchAction[] = [
    {
      label: 'ISSUE BATCH COUPONS',
      icon: 'library_add',
      onClick: handleIssueBatch,
    },
    {
      label:
        outdatedCount > 0
          ? `EXPIRE OUTDATED (${outdatedCount})`
          : 'EXPIRE OUTDATED',
      icon: 'event_busy',
      onClick: () => void handleExpireOutdated(),
    },
    {
      label: 'EXPORT DISCOUNT REPORT',
      icon: 'download',
      onClick: handleExportReport,
    },
  ];

  const positionClass = isPersistent
    ? 'sticky bottom-12 sm:bottom-[46px] z-30'
    : 'relative';

  return (
    <aside
      aria-label="Loyalty Coupons Quick Launch Bar"
      data-testid="loyalty-coupons-quick-launch"
      className={`${positionClass} w-full flex flex-col gap-2.5 ${className}`.trim()}
    >
      <QuickLaunchPanel
        title="Loyalty Coupons Quick Launch"
        description={`Issue batch coupons, revoke outdated active vouchers, or export promotional discount reports (${scopeCount} ${
          hasSelection ? 'selected' : 'coupons'
        }).`}
        actions={actions}
      />

      {children}

      {feedbackMessage && (
        <div
          role="status"
          aria-live="polite"
          data-testid="loyalty-coupons-quick-launch-status"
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
