import React, { useMemo, useState } from 'react';
import type {
  LoyaltyProgram,
  LoyaltyProgramsQuickLaunchProps,
} from './types';

export const LoyaltyProgramsQuickLaunch: React.FC<
  LoyaltyProgramsQuickLaunchProps
> = ({
  programs = [],
  selectedRowIds = [],
  selectedPrograms,
  onToggleActiveStatus,
  onCloneProgramRules,
  onRecalculateConversions,
  isLoading = false,
  isPersistent = false,
  className = '',
  children,
}) => {
  const [isProcessing, setIsProcessing] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  const resolvedSelectedPrograms: LoyaltyProgram[] = useMemo(() => {
    if (selectedPrograms && selectedPrograms.length > 0) {
      return selectedPrograms;
    }
    if (selectedRowIds.length > 0) {
      return programs.filter((program) => selectedRowIds.includes(program.id));
    }
    return [];
  }, [programs, selectedPrograms, selectedRowIds]);

  const selectedCount = resolvedSelectedPrograms.length;
  const canToggleStatus = selectedCount > 0 && !isLoading && !isProcessing;
  const canCloneRules = selectedCount === 1 && !isLoading && !isProcessing;
  const canRecalculate = !isLoading && !isProcessing;

  const toggleHint =
    selectedCount === 0
      ? 'Select one or more programs in the table to toggle their active status.'
      : `Toggle active status for ${selectedCount} selected ${
          selectedCount === 1 ? 'program' : 'programs'
        }.`;

  const cloneHint =
    selectedCount !== 1
      ? 'Select exactly one program in the table to clone its rules.'
      : `Clone "${resolvedSelectedPrograms[0].name}" into a new loyalty program.`;

  const showTransientFeedback = (message: string) => {
    setFeedbackMessage(message);
    window.setTimeout(() => {
      setFeedbackMessage((current) => (current === message ? null : current));
    }, 4500);
  };

  const handleToggleActiveStatus = async () => {
    if (!canToggleStatus) return;
    setIsProcessing(true);
    try {
      const result = await onToggleActiveStatus?.(resolvedSelectedPrograms);
      if (typeof result === 'string' && result.trim().length > 0) {
        showTransientFeedback(result);
      } else if (!onToggleActiveStatus) {
        showTransientFeedback(
          `Toggled active status for ${selectedCount} ${
            selectedCount === 1 ? 'program' : 'programs'
          }.`,
        );
      }
    } catch (err) {
      showTransientFeedback(
        err instanceof Error
          ? err.message
          : 'Failed to toggle active status for selected programs.',
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const handleCloneProgramRules = () => {
    if (!canCloneRules) return;
    const target = resolvedSelectedPrograms[0];
    if (!target) return;
    onCloneProgramRules?.(target);
    if (!onCloneProgramRules) {
      showTransientFeedback(
        `Cloning rules from "${target.name}" into a new program.`,
      );
    }
  };

  const handleRecalculateConversions = () => {
    if (!canRecalculate) return;
    onRecalculateConversions?.();
    if (!onRecalculateConversions) {
      showTransientFeedback('Opened point conversion calculator.');
    }
  };

  const positionClass = isPersistent
    ? 'sticky bottom-12 sm:bottom-[46px] z-30'
    : 'relative';

  const selectionSummary =
    selectedCount > 0
      ? `${selectedCount} ${selectedCount === 1 ? 'program' : 'programs'} selected`
      : `${programs.length} ${programs.length === 1 ? 'program' : 'programs'} loaded`;

  return (
    <aside
      aria-label="Loyalty Programs Quick Launch Bar"
      data-testid="loyalty-programs-quick-launch"
      className={`${positionClass} w-full flex flex-col gap-2.5 ${className}`.trim()}
    >
      <div className="bg-[#2a2a2a] rounded-xl p-8 flex flex-col md:flex-row justify-between items-center gap-6">
        <div className="text-center md:text-left">
          <h3 className="!text-white font-bold text-lg font-sans tracking-wide">
            Loyalty Programs Quick Launch
          </h3>
          <p className="text-white/60 text-body-sm mt-1 max-w-md font-sans">
            Toggle program activation, clone an existing rule set, or simulate
            point conversions ({selectionSummary}).
          </p>
          {selectedCount === 0 && (
            <p
              data-testid="loyalty-programs-quick-launch-hint"
              className="text-amber-300/90 text-[11px] mt-1.5 font-sans"
            >
              Tip: Select row checkboxes above to enable status toggle (1+) or
              rule cloning (exactly 1).
            </p>
          )}
          {selectedCount > 1 && (
            <p
              data-testid="loyalty-programs-quick-launch-hint"
              className="text-amber-300/90 text-[11px] mt-1.5 font-sans"
            >
              Tip: Select exactly 1 program to clone rules ({selectedCount}{' '}
              currently selected).
            </p>
          )}
        </div>

        <div className="flex flex-wrap justify-center md:justify-end gap-3 items-center">
          <button
            type="button"
            disabled={!canToggleStatus}
            title={toggleHint}
            aria-label={toggleHint}
            onClick={() => void handleToggleActiveStatus()}
            data-testid="quick-launch-toggle-active-btn"
            className="quick-launch-btn px-5 py-2.5 bg-white text-[#1d1c17] font-bold text-label-caps border-b-4 border-[#ae001a] hover:text-[#ae001a] hover:border-[#ae001a] hover:-translate-y-0.5 transition-all duration-200 rounded flex items-center gap-2 cursor-pointer font-poppins disabled:opacity-45 disabled:cursor-not-allowed disabled:hover:translate-y-0 disabled:hover:text-[#1d1c17]"
          >
            <span
              aria-hidden="true"
              className="material-symbols-outlined text-[18px]"
            >
              toggle_on
            </span>
            <span>
              {isProcessing
                ? 'UPDATING STATUS...'
                : selectedCount > 0
                ? `TOGGLE ACTIVE STATUS (${selectedCount})`
                : 'TOGGLE ACTIVE STATUS'}
            </span>
          </button>

          <button
            type="button"
            disabled={!canCloneRules}
            title={cloneHint}
            aria-label={cloneHint}
            onClick={handleCloneProgramRules}
            data-testid="quick-launch-clone-rules-btn"
            className="quick-launch-btn px-5 py-2.5 bg-white text-[#1d1c17] font-bold text-label-caps border-b-4 border-[#ae001a] hover:text-[#ae001a] hover:border-[#ae001a] hover:-translate-y-0.5 transition-all duration-200 rounded flex items-center gap-2 cursor-pointer font-poppins disabled:opacity-45 disabled:cursor-not-allowed disabled:hover:translate-y-0 disabled:hover:text-[#1d1c17]"
          >
            <span
              aria-hidden="true"
              className="material-symbols-outlined text-[18px]"
            >
              content_copy
            </span>
            <span>CLONE PROGRAM RULES</span>
          </button>

          <button
            type="button"
            disabled={!canRecalculate}
            title="Open conversion calculator for all configured programs"
            onClick={handleRecalculateConversions}
            data-testid="quick-launch-recalculate-conversions-btn"
            className="quick-launch-btn px-5 py-2.5 bg-white text-[#1d1c17] font-bold text-label-caps border-b-4 border-[#ae001a] hover:text-[#ae001a] hover:border-[#ae001a] hover:-translate-y-0.5 transition-all duration-200 rounded flex items-center gap-2 cursor-pointer font-poppins disabled:opacity-45 disabled:cursor-not-allowed disabled:hover:translate-y-0 disabled:hover:text-[#1d1c17]"
          >
            <span
              aria-hidden="true"
              className="material-symbols-outlined text-[18px]"
            >
              calculate
            </span>
            <span>RE-CALCULATE CONVERSIONS</span>
          </button>
        </div>
      </div>

      {children}

      {feedbackMessage && (
        <div
          role="status"
          aria-live="polite"
          data-testid="loyalty-programs-quick-launch-status"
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
