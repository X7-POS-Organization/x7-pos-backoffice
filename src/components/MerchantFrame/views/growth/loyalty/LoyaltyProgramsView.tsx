import React, { useCallback, useEffect, useState } from 'react';
import {
  apiRequest,
  getWithFallback,
  unwrapList,
  type MaybeEnvelopedList,
} from '@/shared/api/http';
import {
  LoyaltyProgramStatusFilter,
  LoyaltySubModuleId,
  type LoyaltyProgram,
  type LoyaltyProgramSetupDrawerMode,
} from './types';
import { LOYALTY_NAV_TAB_TO_MERCHANT_VIEW } from './loyalty-customers-helpers';
import { isLoyaltyProgramActive } from './loyalty-programs-helpers';
import { LoyaltyProgramsHeader } from './LoyaltyProgramsHeader';
import { LoyaltyProgramsGrid } from './LoyaltyProgramsGrid';
import { LoyaltyProgramsQuickLaunch } from './LoyaltyProgramsQuickLaunch';
import { LoyaltyProgramSetupDrawer } from './LoyaltyProgramSetupDrawer';
import { ProgramConversionsModal } from './ProgramConversionsModal';
import { LoyaltyNavHub } from './LoyaltyNavHub';

export interface LoyaltyProgramsViewProps {
  onNavigate?: (view: string) => void;
}

export const LoyaltyProgramsView: React.FC<LoyaltyProgramsViewProps> = ({
  onNavigate,
}) => {
  const [programs, setPrograms] = useState<LoyaltyProgram[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] =
    useState<LoyaltyProgramStatusFilter>(LoyaltyProgramStatusFilter.ALL);
  const [selectedRowIds, setSelectedRowIds] = useState<(number | string)[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);

  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [drawerMode, setDrawerMode] =
    useState<LoyaltyProgramSetupDrawerMode>('create');
  const [drawerProgram, setDrawerProgram] = useState<LoyaltyProgram | null>(
    null,
  );
  const [isConversionsModalOpen, setIsConversionsModalOpen] = useState(false);

  const showNotice = useCallback((message: string) => {
    setErrorNotice(null);
    setStatusNotice(message);
    window.setTimeout(() => {
      setStatusNotice((current) => (current === message ? null : current));
    }, 5000);
  }, []);

  const showError = useCallback((message: string) => {
    setStatusNotice(null);
    setErrorNotice(message);
    window.setTimeout(() => {
      setErrorNotice((current) => (current === message ? null : current));
    }, 6000);
  }, []);

  const hydratePrograms = useCallback(async (): Promise<LoyaltyProgram[]> => {
    setIsLoading(true);
    try {
      const response = await getWithFallback<
        MaybeEnvelopedList<LoyaltyProgram>
      >(
        ['/loyalty-programs?limit=100&is_active=all'],
        'Failed to load loyalty programs.',
      );
      const list = unwrapList(response);
      setPrograms(list);
      return list;
    } catch {
      // Grid displays empty/error feedback gracefully if endpoint is unreachable
      return [];
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void hydratePrograms();
  }, [hydratePrograms]);

  const handleNavHubChange = (id: LoyaltySubModuleId) => {
    const viewKey = LOYALTY_NAV_TAB_TO_MERCHANT_VIEW[id];
    onNavigate?.(viewKey);
  };

  const handleOpenCreateDrawer = () => {
    setDrawerMode('create');
    setDrawerProgram(null);
    setIsDrawerOpen(true);
  };

  const handleOpenEditDrawer = (program: LoyaltyProgram) => {
    setDrawerMode('edit');
    setDrawerProgram(program);
    setIsDrawerOpen(true);
  };

  const handleOpenCloneDrawer = (program: LoyaltyProgram) => {
    setDrawerMode('clone');
    setDrawerProgram(program);
    setIsDrawerOpen(true);
  };

  const handleToggleSingleProgramActive = async (program: LoyaltyProgram) => {
    const nextActive = !isLoyaltyProgramActive(program);
    await apiRequest<unknown>(
      `/loyalty-programs/${encodeURIComponent(String(program.id))}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ is_active: nextActive }),
      },
      `Failed to update active status for "${program.name}".`,
    );
    await hydratePrograms();
    showNotice(
      `Loyalty program "${program.name}" (#${program.id}) is now ${
        nextActive ? 'Active' : 'Inactive'
      }.`,
    );
  };

  const handleDeactivateProgram = async (program: LoyaltyProgram) => {
    await apiRequest<unknown>(
      `/loyalty-programs/${encodeURIComponent(String(program.id))}`,
      { method: 'DELETE' },
      `Failed to deactivate loyalty program "${program.name}".`,
    );
    setSelectedRowIds((prev) => prev.filter((id) => id !== program.id));
    await hydratePrograms();
    showNotice(
      `Loyalty program "${program.name}" (#${program.id}) was deactivated.`,
    );
  };

  const handleBulkToggleActiveStatus = async (
    targets: LoyaltyProgram[],
  ): Promise<string> => {
    if (targets.length === 0) return '';

    const results = await Promise.allSettled(
      targets.map((program) => {
        const nextActive = !isLoyaltyProgramActive(program);
        return apiRequest<unknown>(
          `/loyalty-programs/${encodeURIComponent(String(program.id))}`,
          {
            method: 'PATCH',
            body: JSON.stringify({ is_active: nextActive }),
          },
          `Failed to toggle status for "${program.name}".`,
        );
      }),
    );

    const succeeded = results.filter((r) => r.status === 'fulfilled').length;
    const failed = results.length - succeeded;

    setSelectedRowIds([]);
    await hydratePrograms();

    if (failed > 0 && succeeded === 0) {
      const firstRejected = results.find(
        (r): r is PromiseRejectedResult => r.status === 'rejected',
      );
      const errMsg =
        firstRejected?.reason instanceof Error
          ? firstRejected.reason.message
          : 'Failed to update status for selected programs.';
      showError(errMsg);
      throw new Error(errMsg);
    }

    const message =
      failed > 0
        ? `Updated active status for ${succeeded} of ${targets.length} programs (${failed} failed).`
        : `Toggled active status for ${succeeded} ${
            succeeded === 1 ? 'loyalty program' : 'loyalty programs'
          }.`;
    showNotice(message);
    return message;
  };

  return (
    <div
      className="w-full space-y-6 font-sans pb-24"
      data-testid="loyalty-programs-view"
    >
      {statusNotice && (
        <div
          role="status"
          aria-live="polite"
          data-testid="loyalty-programs-status-notice"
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

      {errorNotice && (
        <div
          role="alert"
          data-testid="loyalty-programs-error-notice"
          className="p-3 bg-red-50 border border-red-200 text-[#ba1a1a] text-xs font-semibold rounded-lg flex items-center gap-2"
        >
          <span
            className="material-symbols-outlined text-base"
            aria-hidden="true"
          >
            error
          </span>
          <span>{errorNotice}</span>
        </div>
      )}

      <LoyaltyProgramsHeader
        programs={programs}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        statusFilter={statusFilter}
        onStatusFilterChange={setStatusFilter}
        onCreateProgramClick={handleOpenCreateDrawer}
        onRefresh={() => void hydratePrograms()}
        onNavigate={onNavigate}
        isLoading={isLoading}
      />

      <LoyaltyProgramsGrid
        programs={programs}
        searchQuery={searchQuery}
        statusFilter={statusFilter}
        selectedRowIds={selectedRowIds}
        onSelectionChange={setSelectedRowIds}
        onEditProgram={handleOpenEditDrawer}
        onToggleProgramActive={handleToggleSingleProgramActive}
        onDeactivateProgram={handleDeactivateProgram}
        onProgramsChange={setPrograms}
        onRefresh={() => void hydratePrograms()}
        isLoading={isLoading}
      />

      <LoyaltyProgramsQuickLaunch
        programs={programs}
        selectedRowIds={selectedRowIds}
        onToggleActiveStatus={handleBulkToggleActiveStatus}
        onCloneProgramRules={handleOpenCloneDrawer}
        onRecalculateConversions={() => setIsConversionsModalOpen(true)}
        isLoading={isLoading}
        isPersistent={false}
      />

      <LoyaltyNavHub
        activeTab={LoyaltySubModuleId.PROGRAMS}
        currentRoute="/growth/loyalty/programs"
        onNavigate={handleNavHubChange}
        onBack={() => onNavigate?.('loyalty-system-hub')}
      />

      <LoyaltyProgramSetupDrawer
        isOpen={isDrawerOpen}
        mode={drawerMode}
        initialProgram={drawerProgram}
        onClose={() => setIsDrawerOpen(false)}
        onSuccess={(message) => {
          setSelectedRowIds([]);
          showNotice(message);
          void hydratePrograms();
        }}
      />

      <ProgramConversionsModal
        isOpen={isConversionsModalOpen}
        programs={programs}
        onClose={() => setIsConversionsModalOpen(false)}
      />
    </div>
  );
};
