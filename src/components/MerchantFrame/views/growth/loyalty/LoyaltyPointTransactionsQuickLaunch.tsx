import React, { useMemo, useState } from 'react';
import {
  QuickLaunchPanel,
  type QuickLaunchAction,
} from '@/shared/components/QuickLaunchPanel';
import type {
  LoyaltyPointTransaction,
  LoyaltyPointTransactionsQuickLaunchProps,
} from './types';
import { getPointTransactionPaymentId } from './loyalty-point-transactions-helpers';

export const LoyaltyPointTransactionsQuickLaunch: React.FC<
  LoyaltyPointTransactionsQuickLaunchProps
> = ({
  transactions = [],
  selectedRowIds = [],
  selectedTransactions,
  onManualAdjustment,
  onOpenReversalTool,
  onResyncWithPosCash,
  isLoading = false,
  isPersistent = true,
  className = '',
  children,
}) => {
  const [isProcessing, setIsProcessing] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  const resolvedSelectedTransactions: LoyaltyPointTransaction[] = useMemo(() => {
    if (selectedTransactions && selectedTransactions.length > 0) {
      return selectedTransactions;
    }
    if (selectedRowIds.length > 0) {
      return transactions.filter((tx) => selectedRowIds.includes(tx.id));
    }
    return [];
  }, [transactions, selectedTransactions, selectedRowIds]);

  const primarySelectedTransaction = resolvedSelectedTransactions[0] ?? null;
  const hasSelection = resolvedSelectedTransactions.length > 0;
  const scopeCount = hasSelection
    ? resolvedSelectedTransactions.length
    : transactions.length;

  const showTransientFeedback = (message: string) => {
    setFeedbackMessage(message);
    window.setTimeout(() => {
      setFeedbackMessage((current) => (current === message ? null : current));
    }, 4500);
  };

  const handleManualAdjustment = () => {
    if (isLoading || isProcessing) return;
    onManualAdjustment?.();
    if (!onManualAdjustment) {
      showTransientFeedback('Manual point adjustment drawer triggered.');
    }
  };

  const handleOpenReversalTool = () => {
    if (isLoading || isProcessing) return;
    onOpenReversalTool?.(primarySelectedTransaction);
    if (!onOpenReversalTool) {
      showTransientFeedback('Point reversal tool triggered.');
    }
  };

  const handleResyncWithPosCash = async () => {
    if (isLoading || isProcessing) return;
    setIsProcessing(true);
    try {
      const result = await onResyncWithPosCash?.();
      if (typeof result === 'string' && result.trim().length > 0) {
        showTransientFeedback(result);
      } else if (!onResyncWithPosCash) {
        const linkedCount = transactions.filter(
          (tx) => getPointTransactionPaymentId(tx) !== null,
        ).length;
        const unlinkedCount = transactions.length - linkedCount;
        showTransientFeedback(
          `POS cash check complete: ${linkedCount} linked to a payment, ${unlinkedCount} without a payment link.`,
        );
      }
    } catch {
      showTransientFeedback('Failed to re-sync point transactions with POS cash.');
    } finally {
      setIsProcessing(false);
    }
  };

  const actions: QuickLaunchAction[] = [
    {
      label: 'MANUAL POINT ADJUSTMENT',
      icon: 'tune',
      onClick: handleManualAdjustment,
    },
    {
      label: primarySelectedTransaction
        ? `REVERSAL TOOL (#${primarySelectedTransaction.id})`
        : 'REVERSAL TOOL',
      icon: 'undo',
      onClick: handleOpenReversalTool,
    },
    {
      label: isProcessing ? 'RE-SYNCING POS CASH...' : 'RE-SYNC WITH POS CASH',
      icon: 'sync',
      onClick: () => void handleResyncWithPosCash(),
    },
  ];

  const positionClass = isPersistent
    ? 'sticky bottom-12 sm:bottom-[46px] z-30'
    : 'relative';

  return (
    <aside
      aria-label="Loyalty Point Transactions Quick Launch Bar"
      data-testid="loyalty-point-transactions-quick-launch"
      className={`${positionClass} w-full flex flex-col gap-2.5 ${className}`.trim()}
    >
      <QuickLaunchPanel
        title="Point Transactions Quick Launch"
        description={`Post manual point adjustments, reverse existing ledger entries, or re-sync transactions with POS cash payments (${scopeCount} ${
          hasSelection ? 'selected' : 'transactions'
        }).`}
        actions={actions}
      />

      {children}

      {feedbackMessage && (
        <div
          role="status"
          aria-live="polite"
          data-testid="loyalty-point-transactions-quick-launch-status"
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
