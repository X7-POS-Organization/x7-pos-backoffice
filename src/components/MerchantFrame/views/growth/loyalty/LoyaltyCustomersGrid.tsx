import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  apiRequest,
  getWithFallback,
  unwrapList,
  type MaybeEnvelopedList,
} from '@/shared/api/http';
import { HeaderQuickTabs } from '@/shared/components/HeaderQuickTabs';
import {
  DEFAULT_PAGE_SIZE,
  NoColumnsEmptyState,
  TableEmptyState,
  TableOptionsMenu,
  TablePaginationFooter,
  type ColumnOption,
  type TableDensity,
} from '@/shared/components/TableOptionsMenu';
import { useTablePagination } from '@/shared/components/tableOptionsHelpers';
import { SideDrawer } from '@/shared/components/SideDrawer';
import { AppModal } from '@/shared/components/AppModal';
import {
  LoyaltyCustomerStatusFilter,
  type LoyaltyCustomer,
  type LoyaltyCustomersGridProps,
} from './types';
import {
  filterLoyaltyCustomers,
  formatJoinedDate,
  formatPoints,
  getLoyaltyCustomerCurrentPoints,
  getLoyaltyCustomerDisplayName,
  getLoyaltyCustomerIdValue,
  getLoyaltyCustomerJoinedAt,
  getLoyaltyCustomerLifetimePoints,
  getLoyaltyProgramName,
  getLoyaltyTierName,
  isLoyaltyCustomerActive,
} from './loyalty-customers-helpers';

const CUSTOMER_GRID_COLUMNS: ColumnOption[] = [
  { key: 'customer', label: 'Customer' },
  { key: 'program', label: 'Program' },
  { key: 'tier', label: 'Tier' },
  { key: 'currentPoints', label: 'Current Points' },
  { key: 'lifetimePoints', label: 'Lifetime Points' },
  { key: 'joinedAt', label: 'Joined Date' },
  { key: 'status', label: 'Status' },
  { key: 'actions', label: 'Actions' },
];

const INITIAL_VISIBLE_COLUMNS: Record<string, boolean> = {
  customer: true,
  program: true,
  tier: true,
  currentPoints: true,
  lifetimePoints: true,
  joinedAt: true,
  status: true,
  actions: true,
};

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export const LoyaltyCustomersGrid: React.FC<LoyaltyCustomersGridProps> = ({
  customers: propCustomers,
  dataset: propDataset,
  searchQuery = '',
  statusFilter = LoyaltyCustomerStatusFilter.ALL,
  programFilter = 'ALL',
  groupByProgram = true,
  selectedRowIds,
  onSelectionChange,
  onInspectCustomer,
  onDeleteCustomer,
  onCustomersChange,
  onRefresh,
  isLoading: propIsLoading,
  title = 'LOYALTY CUSTOMERS LEDGER',
  initialPageSize = DEFAULT_PAGE_SIZE,
  className = '',
}) => {
  const controlledData = propCustomers ?? propDataset;

  const [internalCustomers, setInternalCustomers] = useState<LoyaltyCustomer[]>(
    controlledData ?? [],
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [visibleColumns, setVisibleColumns] = useState<Record<string, boolean>>(
    INITIAL_VISIBLE_COLUMNS,
  );
  const [rowDensity, setRowDensity] = useState<TableDensity>('comfortable');
  const [collapsedPrograms, setCollapsedPrograms] = useState<Set<string>>(
    () => new Set(),
  );

  // Detail inspection drawer state
  const [inspectedCustomer, setInspectedCustomer] =
    useState<LoyaltyCustomer | null>(null);

  // Soft-delete confirmation state
  const [customerToDeactivate, setCustomerToDeactivate] =
    useState<LoyaltyCustomer | null>(null);
  const [isDeactivating, setIsDeactivating] = useState(false);
  const [deactivateError, setDeactivateError] = useState<string | null>(null);

  useEffect(() => {
    if (controlledData !== undefined) {
      setInternalCustomers(controlledData);
    }
  }, [controlledData]);

  const fetchCustomers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await getWithFallback<MaybeEnvelopedList<LoyaltyCustomer>>(
        ['/loyalty-customers'],
        'Failed to retrieve loyalty customers.',
      );
      const list = unwrapList(response);
      setInternalCustomers(list);
      onCustomersChange?.(list);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load loyalty customers. Please try again.',
      );
    } finally {
      setLoading(false);
    }
  }, [onCustomersChange]);

  useEffect(() => {
    if (controlledData === undefined) {
      void fetchCustomers();
    }
  }, [controlledData, fetchCustomers]);

  const handleReload = () => {
    if (onRefresh) {
      onRefresh();
    } else {
      void fetchCustomers();
    }
  };

  const filteredCustomers = useMemo(
    () =>
      filterLoyaltyCustomers(
        internalCustomers,
        searchQuery,
        statusFilter,
        programFilter,
      ),
    [internalCustomers, searchQuery, statusFilter, programFilter],
  );

  const {
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    totalPages,
    totalItems,
    paginatedItems,
  } = useTablePagination(filteredCustomers, initialPageSize);

  const programGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        programName: string;
        members: LoyaltyCustomer[];
        activeCount: number;
        totalCurrentPoints: number;
        totalLifetimePoints: number;
      }
    >();

    for (const member of paginatedItems) {
      const programName = getLoyaltyProgramName(member);
      let grp = map.get(programName);
      if (!grp) {
        grp = {
          programName,
          members: [],
          activeCount: 0,
          totalCurrentPoints: 0,
          totalLifetimePoints: 0,
        };
        map.set(programName, grp);
      }
      grp.members.push(member);
      if (isLoyaltyCustomerActive(member)) {
        grp.activeCount += 1;
        grp.totalCurrentPoints += getLoyaltyCustomerCurrentPoints(member);
        grp.totalLifetimePoints += getLoyaltyCustomerLifetimePoints(member);
      }
    }

    return Array.from(map.values()).sort((a, b) =>
      a.programName.localeCompare(b.programName),
    );
  }, [paginatedItems]);

  const toggleProgramGroup = (programName: string) => {
    setCollapsedPrograms((prev) => {
      const next = new Set(prev);
      if (next.has(programName)) next.delete(programName);
      else next.add(programName);
      return next;
    });
  };

  const expandAllPrograms = () => setCollapsedPrograms(new Set());
  const collapseAllPrograms = () =>
    setCollapsedPrograms(new Set(programGroups.map((g) => g.programName)));

  const handleToggleProgramSelection = (members: LoyaltyCustomer[]) => {
    if (!onSelectionChange) return;
    const current = selectedRowIds ?? [];
    const groupIds = members.map((m) => m.id);
    const allGroupSelected =
      groupIds.length > 0 && groupIds.every((id) => current.includes(id));

    if (allGroupSelected) {
      onSelectionChange(current.filter((id) => !groupIds.includes(id)));
    } else {
      onSelectionChange(Array.from(new Set([...current, ...groupIds])));
    }
  };

  const activeLoading = propIsLoading ?? loading;
  const cellPadding =
    rowDensity === 'compact'
      ? 'py-2 px-3'
      : rowDensity === 'spacious'
      ? 'py-4 px-3'
      : 'py-3 px-3';

  const visibleColumnCount = useMemo(() => {
    const baseCount = CUSTOMER_GRID_COLUMNS.filter(
      (col) => visibleColumns[col.key] !== false,
    ).length;
    return onSelectionChange ? baseCount + 1 : baseCount;
  }, [visibleColumns, onSelectionChange]);

  const handleToggleColumn = (key: string) => {
    setVisibleColumns((prev) => ({
      ...prev,
      [key]: prev[key] === false,
    }));
  };

  const handleToggleRowSelection = (id: number | string) => {
    if (!onSelectionChange) return;
    const current = selectedRowIds ?? [];
    const exists = current.includes(id);
    const next = exists ? current.filter((item) => item !== id) : [...current, id];
    onSelectionChange(next);
  };

  const handleToggleSelectAllVisible = () => {
    if (!onSelectionChange) return;
    const current = selectedRowIds ?? [];
    const visibleIds = paginatedItems.map((item) => item.id);
    const allSelected =
      visibleIds.length > 0 && visibleIds.every((id) => current.includes(id));

    if (allSelected) {
      onSelectionChange(current.filter((id) => !visibleIds.includes(id)));
    } else {
      const merged = Array.from(new Set([...current, ...visibleIds]));
      onSelectionChange(merged);
    }
  };

  const handleInspect = (customer: LoyaltyCustomer) => {
    setInspectedCustomer(customer);
    onInspectCustomer?.(customer);
  };

  const handleOpenDeactivateDialog = (
    e: React.MouseEvent,
    customer: LoyaltyCustomer,
  ) => {
    e.stopPropagation();
    setDeactivateError(null);
    setCustomerToDeactivate(customer);
  };

  const handleConfirmDeactivate = async () => {
    if (!customerToDeactivate) return;
    setIsDeactivating(true);
    setDeactivateError(null);

    try {
      if (onDeleteCustomer) {
        await onDeleteCustomer(customerToDeactivate);
      } else {
        await apiRequest<void>(
          `/loyalty-customers/${encodeURIComponent(customerToDeactivate.id)}`,
          { method: 'DELETE' },
          'Failed to deactivate loyalty customer.',
        );
      }

      const updated = internalCustomers.map((item) =>
        item.id === customerToDeactivate.id
          ? { ...item, is_active: false, isActive: false }
          : item,
      );
      setInternalCustomers(updated);
      onCustomersChange?.(updated);

      if (inspectedCustomer?.id === customerToDeactivate.id) {
        setInspectedCustomer({
          ...customerToDeactivate,
          is_active: false,
          isActive: false,
        });
      }

      setCustomerToDeactivate(null);
    } catch (err) {
      setDeactivateError(
        err instanceof Error
          ? err.message
          : 'Failed to deactivate loyalty customer. Please try again.',
      );
    } finally {
      setIsDeactivating(false);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'ID',
      'Customer ID',
      'Customer Name',
      'Program',
      'Tier',
      'Current Points',
      'Lifetime Points',
      'Joined Date',
      'Status',
    ];
    const rows = filteredCustomers.map((record) => [
      escapeCsvCell(record.id),
      escapeCsvCell(getLoyaltyCustomerIdValue(record)),
      escapeCsvCell(getLoyaltyCustomerDisplayName(record)),
      escapeCsvCell(getLoyaltyProgramName(record)),
      escapeCsvCell(getLoyaltyTierName(record)),
      escapeCsvCell(getLoyaltyCustomerCurrentPoints(record)),
      escapeCsvCell(getLoyaltyCustomerLifetimePoints(record)),
      escapeCsvCell(formatJoinedDate(getLoyaltyCustomerJoinedAt(record))),
      escapeCsvCell(isLoyaltyCustomerActive(record) ? 'Active' : 'Inactive'),
    ]);

    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `loyalty_customers_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleCopySummary = () => {
    const activeCount = filteredCustomers.filter(isLoyaltyCustomerActive).length;
    const totalCurrent = filteredCustomers.reduce(
      (sum, item) => sum + getLoyaltyCustomerCurrentPoints(item),
      0,
    );
    const totalLifetime = filteredCustomers.reduce(
      (sum, item) => sum + getLoyaltyCustomerLifetimePoints(item),
      0,
    );
    const summary = `Loyalty Customers: ${filteredCustomers.length} (${activeCount} active) | Current Points: ${formatPoints(totalCurrent)} | Lifetime Points: ${formatPoints(totalLifetime)}`;
    void navigator.clipboard?.writeText(summary);
  };

  const allVisibleSelected =
    Boolean(onSelectionChange) &&
    paginatedItems.length > 0 &&
    paginatedItems.every((item) => (selectedRowIds ?? []).includes(item.id));

  return (
    <section
      aria-label="Loyalty Customers Data Grid"
      data-testid="loyalty-customers-grid"
      className={`w-full overflow-hidden bg-white border border-[#e8e2d8] rounded-xl shadow-xs font-['Poppins',sans-serif] ${className}`}
    >
      <HeaderQuickTabs
        title={title}
        badgeCount={`${totalItems} ${totalItems === 1 ? 'MEMBER' : 'MEMBERS'}${
          groupByProgram && programGroups.length > 0
            ? ` · ${programGroups.length} ${
                programGroups.length === 1 ? 'PROGRAM' : 'PROGRAMS'
              }`
            : ''
        }`}
        tabs={[]}
        rightElement={
          <div className="flex items-center gap-2">
            {groupByProgram && programGroups.length > 1 && (
              <div className="hidden sm:flex items-center gap-1">
                <button
                  type="button"
                  onClick={expandAllPrograms}
                  className="px-2 py-1 rounded border border-zinc-700 bg-zinc-800/80 hover:border-[#ae001a] text-zinc-200 hover:text-white text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 transition-colors cursor-pointer"
                  title="Expand all programs"
                >
                  <span className="material-symbols-outlined text-[14px]">
                    unfold_more
                  </span>
                  <span>Expand</span>
                </button>
                <button
                  type="button"
                  onClick={collapseAllPrograms}
                  className="px-2 py-1 rounded border border-zinc-700 bg-zinc-800/80 hover:border-[#ae001a] text-zinc-200 hover:text-white text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 transition-colors cursor-pointer"
                  title="Collapse all programs"
                >
                  <span className="material-symbols-outlined text-[14px]">
                    unfold_less
                  </span>
                  <span>Collapse</span>
                </button>
              </div>
            )}

            <TableOptionsMenu
              onExportCSV={handleExportCsv}
              exportCSVLabel="Export Customers to CSV"
              onPrint={() => window.print()}
              printLabel="Print Customer Ledger"
              onCopySummary={handleCopySummary}
              copySummaryLabel="Copy Loyalty Summary"
              onReload={handleReload}
              columns={CUSTOMER_GRID_COLUMNS}
              visibleColumns={visibleColumns}
              onToggleColumn={handleToggleColumn}
              rowDensity={rowDensity}
              onChangeDensity={setRowDensity}
              totalItems={totalItems}
              pageSize={pageSize}
              onChangePageSize={(size) => {
                setPageSize(size);
                setCurrentPage(1);
              }}
              currentPage={currentPage}
              onPageChange={setCurrentPage}
              totalPages={totalPages}
            />
          </div>
        }
      />

      {error && (
        <div
          role="alert"
          className="p-4 bg-red-50 border-b border-red-200 flex flex-wrap items-center justify-between gap-3 text-xs text-[#ba1a1a]"
        >
          <div className="flex items-center gap-2 font-semibold">
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              error
            </span>
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={handleReload}
            className="px-3 py-1.5 bg-white border border-red-300 rounded font-bold uppercase tracking-wider text-[11px] hover:bg-red-100 transition-colors cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      <div className="w-full">
        <table className="w-full table-fixed border-collapse text-left">
          <colgroup>
            {onSelectionChange && <col className="w-10" />}
            {visibleColumns.customer !== false && <col className="w-[23%]" />}
            {visibleColumns.program !== false && <col className="w-[15%]" />}
            {visibleColumns.tier !== false && <col className="w-[12%]" />}
            {visibleColumns.currentPoints !== false && (
              <col className="w-[11%]" />
            )}
            {visibleColumns.lifetimePoints !== false && (
              <col className="w-[11%]" />
            )}
            {visibleColumns.joinedAt !== false && <col className="w-[11%]" />}
            {visibleColumns.status !== false && <col className="w-[9%]" />}
            {visibleColumns.actions !== false && <col className="w-[8%]" />}
          </colgroup>
          <thead>
            <tr className="bg-[#ece8e0] border-b border-[#e8e2d8] text-[11px] font-bold uppercase tracking-wider text-[#5f5e5e]">
              {onSelectionChange && (
                <th className="py-3 px-3 w-10 align-middle">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={handleToggleSelectAllVisible}
                    aria-label="Select all visible loyalty customers"
                    className="rounded border-[#c5beb2] text-[#ae001a] focus:ring-[#ae001a] cursor-pointer"
                  />
                </th>
              )}
              {visibleColumns.customer !== false && (
                <th className="py-3 px-3 align-middle">Customer</th>
              )}
              {visibleColumns.program !== false && (
                <th className="py-3 px-3 align-middle">Program</th>
              )}
              {visibleColumns.tier !== false && (
                <th className="py-3 px-3 align-middle">Tier</th>
              )}
              {visibleColumns.currentPoints !== false && (
                <th className="py-3 px-3 align-middle text-right">
                  Current Points
                </th>
              )}
              {visibleColumns.lifetimePoints !== false && (
                <th className="py-3 px-3 align-middle text-right">
                  Lifetime Points
                </th>
              )}
              {visibleColumns.joinedAt !== false && (
                <th className="py-3 px-3 align-middle">Joined Date</th>
              )}
              {visibleColumns.status !== false && (
                <th className="py-3 px-3 align-middle text-center">Status</th>
              )}
              {visibleColumns.actions !== false && (
                <th className="py-3 px-3 align-middle text-center">Actions</th>
              )}
            </tr>
          </thead>

          <tbody className="divide-y divide-[#e8e2d8] text-xs text-[#1d1c17]">
            {visibleColumnCount === (onSelectionChange ? 1 : 0) ? (
              <NoColumnsEmptyState colSpan={Math.max(1, visibleColumnCount)} />
            ) : activeLoading ? (
              Array.from({ length: 4 }).map((_, idx) => (
                <tr key={`skeleton-${idx}`} className="bg-white">
                  <td
                    colSpan={Math.max(1, visibleColumnCount)}
                    className="py-4 px-4"
                  >
                    <div className="h-5 w-full bg-[#f2ede5] rounded animate-pulse" />
                  </td>
                </tr>
              ))
            ) : paginatedItems.length === 0 ? (
              <TableEmptyState
                icon={searchQuery.trim() ? 'search_off' : 'loyalty'}
                title={
                  searchQuery.trim()
                    ? 'No Matching Loyalty Customers'
                    : 'No Loyalty Customers Enrolled'
                }
                description={
                  searchQuery.trim()
                    ? 'Try adjusting your search criteria or status filter to locate members.'
                    : 'Register customers into a loyalty program to track their points and tier status here.'
                }
                colSpan={Math.max(1, visibleColumnCount)}
              />
            ) : groupByProgram ? (
              programGroups.map((group) => {
                const isExpanded = !collapsedPrograms.has(group.programName);
                const allGroupSelected =
                  Boolean(onSelectionChange) &&
                  group.members.length > 0 &&
                  group.members.every((m) =>
                    (selectedRowIds ?? []).includes(m.id),
                  );

                return (
                  <React.Fragment key={group.programName}>
                    {/* Program Group Header Row (kdsEventLog collapsible style) */}
                    <tr
                      onClick={() => toggleProgramGroup(group.programName)}
                      data-testid={`loyalty-program-group-${group.programName}`}
                      className={`group transition-colors duration-150 cursor-pointer border-t-2 border-[#e8e2d8] ${
                        isExpanded
                          ? 'bg-[#fef9f1]'
                          : 'bg-white hover:bg-[#f8f3eb]'
                      }`}
                    >
                      {onSelectionChange && (
                        <td
                          className="py-3 px-3 align-middle"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            checked={allGroupSelected}
                            onChange={() =>
                              handleToggleProgramSelection(group.members)
                            }
                            aria-label={`Select all members in ${group.programName}`}
                            className="rounded border-[#c5beb2] text-[#ae001a] focus:ring-[#ae001a] cursor-pointer"
                          />
                        </td>
                      )}

                      {visibleColumns.customer !== false && (
                        <td className={`${cellPadding} align-middle break-words`}>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`material-symbols-outlined text-[18px] text-[#5f5e5e] shrink-0 transition-transform duration-200 ${
                                isExpanded ? 'rotate-90 text-[#ae001a]' : ''
                              }`}
                              aria-hidden="true"
                            >
                              chevron_right
                            </span>
                            <span
                              className="material-symbols-outlined text-[18px] text-[#ae001a] shrink-0"
                              aria-hidden="true"
                            >
                              loyalty
                            </span>
                            <span className="font-extrabold text-[#1d1c17] text-xs sm:text-sm tracking-wide break-words">
                              {group.programName}
                            </span>
                            <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-[#e8e2d8]/70 text-[#5f5e5e]">
                              {group.members.length}{' '}
                              {group.members.length === 1 ? 'member' : 'members'}
                            </span>
                          </div>
                        </td>
                      )}

                      {visibleColumns.program !== false && (
                        <td className={`${cellPadding} align-middle break-words text-[11px] font-semibold text-[#5f5e5e]`}>
                          Program Group
                        </td>
                      )}

                      {visibleColumns.tier !== false && (
                        <td className={`${cellPadding} align-middle break-words text-[11px] text-[#5f5e5e]`}>
                          —
                        </td>
                      )}

                      {visibleColumns.currentPoints !== false && (
                        <td className={`${cellPadding} align-middle break-words text-right font-mono font-bold text-[#ae001a] tabular-nums`}>
                          {formatPoints(group.totalCurrentPoints)}
                        </td>
                      )}

                      {visibleColumns.lifetimePoints !== false && (
                        <td className={`${cellPadding} align-middle break-words text-right font-mono font-bold text-[#1d1c17] tabular-nums`}>
                          {formatPoints(group.totalLifetimePoints)}
                        </td>
                      )}

                      {visibleColumns.joinedAt !== false && (
                        <td className={`${cellPadding} align-middle break-words text-[11px] text-[#5f5e5e]`}>
                          —
                        </td>
                      )}

                      {visibleColumns.status !== false && (
                        <td className={`${cellPadding} align-middle break-words text-center`}>
                          <span className="inline-block px-2 py-0.5 text-[10px] font-bold rounded uppercase bg-emerald-100 text-emerald-700">
                            {group.activeCount} Active
                          </span>
                        </td>
                      )}

                      {visibleColumns.actions !== false && (
                        <td className={`${cellPadding} align-middle break-words text-center text-[11px] font-semibold text-[#5f5e5e]`}>
                          {isExpanded ? 'Hide' : 'Show'}
                        </td>
                      )}
                    </tr>

                    {/* Member Sub-Rows belonging to this Program */}
                    {isExpanded &&
                      group.members.map((record) => {
                        const active = isLoyaltyCustomerActive(record);
                        const isSelected = (selectedRowIds ?? []).includes(
                          record.id,
                        );
                        const currentPts =
                          getLoyaltyCustomerCurrentPoints(record);
                        const lifetimePts =
                          getLoyaltyCustomerLifetimePoints(record);

                        return (
                          <tr
                            key={record.id}
                            onClick={() => handleInspect(record)}
                            data-testid={`loyalty-customer-row-${record.id}`}
                            className={`transition-colors duration-150 cursor-pointer border-l-2 border-l-[#ae001a]/40 ${
                              isSelected
                                ? 'bg-[#ae001a]/5 hover:bg-[#ae001a]/10'
                                : 'bg-white hover:bg-[#f8f3eb]'
                            }`}
                          >
                            {onSelectionChange && (
                              <td
                                className="py-3 px-3 align-middle"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={() =>
                                    handleToggleRowSelection(record.id)
                                  }
                                  aria-label={`Select ${getLoyaltyCustomerDisplayName(record)}`}
                                  className="rounded border-[#c5beb2] text-[#ae001a] focus:ring-[#ae001a] cursor-pointer"
                                />
                              </td>
                            )}

                            {visibleColumns.customer !== false && (
                              <td
                                className={`${cellPadding} pl-6 align-middle break-words`}
                              >
                                <div className="flex flex-col">
                                  <span className="font-bold text-[#1d1c17] break-words">
                                    {getLoyaltyCustomerDisplayName(record)}
                                  </span>
                                  {record.customer?.email && (
                                    <span className="text-[11px] text-[#5f5e5e] break-all">
                                      {record.customer.email}
                                    </span>
                                  )}
                                </div>
                              </td>
                            )}

                            {visibleColumns.program !== false && (
                              <td className={`${cellPadding} align-middle break-words`}>
                                <span className="text-[#5f5e5e] font-medium break-words">
                                  {getLoyaltyProgramName(record)}
                                </span>
                              </td>
                            )}

                            {visibleColumns.tier !== false && (
                              <td className={`${cellPadding} align-middle break-words`}>
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#f2ede5] border border-[#e8e2d8] text-[11px] font-bold text-[#1d1c17] max-w-full">
                                  <span
                                    className="material-symbols-outlined text-[14px] text-amber-600 shrink-0"
                                    aria-hidden="true"
                                  >
                                    military_tech
                                  </span>
                                  <span className="break-words">
                                    {getLoyaltyTierName(record)}
                                  </span>
                                </span>
                              </td>
                            )}

                            {visibleColumns.currentPoints !== false && (
                              <td
                                className={`${cellPadding} align-middle break-words text-right font-mono font-bold text-[#ae001a] tabular-nums`}
                              >
                                {formatPoints(currentPts)}
                              </td>
                            )}

                            {visibleColumns.lifetimePoints !== false && (
                              <td
                                className={`${cellPadding} align-middle break-words text-right font-mono font-semibold text-[#1d1c17] tabular-nums`}
                              >
                                {formatPoints(lifetimePts)}
                              </td>
                            )}

                            {visibleColumns.joinedAt !== false && (
                              <td
                                className={`${cellPadding} align-middle break-words text-[#5f5e5e]`}
                              >
                                {formatJoinedDate(
                                  getLoyaltyCustomerJoinedAt(record),
                                )}
                              </td>
                            )}

                            {visibleColumns.status !== false && (
                              <td
                                className={`${cellPadding} align-middle break-words text-center`}
                              >
                                <span
                                  data-testid={`loyalty-customer-status-${record.id}`}
                                  className={`inline-block px-2 py-0.5 text-[10px] font-bold rounded uppercase tracking-wider ${
                                    active
                                      ? 'bg-emerald-100 text-emerald-700'
                                      : 'bg-zinc-200 text-zinc-700'
                                  }`}
                                >
                                  {active ? 'Active' : 'Inactive'}
                                </span>
                              </td>
                            )}

                            {visibleColumns.actions !== false && (
                              <td
                                className={`${cellPadding} align-middle text-center`}
                                onClick={(e) => e.stopPropagation()}
                              >
                                <div className="flex flex-wrap justify-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleInspect(record)}
                                    title="Inspect Loyalty Member Details"
                                    aria-label={`Inspect ${getLoyaltyCustomerDisplayName(record)}`}
                                    data-testid={`inspect-customer-btn-${record.id}`}
                                    className="p-1 text-[#5f5e5e] hover:text-[#ae001a] transition-colors cursor-pointer"
                                  >
                                    <span
                                      className="material-symbols-outlined text-[20px]"
                                      aria-hidden="true"
                                    >
                                      visibility
                                    </span>
                                  </button>

                                  <button
                                    type="button"
                                    disabled={!active}
                                    onClick={(e) =>
                                      handleOpenDeactivateDialog(e, record)
                                    }
                                    title={
                                      active
                                        ? 'Deactivate Loyalty Customer'
                                        : 'Customer Already Inactive'
                                    }
                                    aria-label={`Deactivate ${getLoyaltyCustomerDisplayName(record)}`}
                                    data-testid={`delete-customer-btn-${record.id}`}
                                    className="p-1 text-[#5f5e5e] hover:text-[#ae001a] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                                  >
                                    <span
                                      className="material-symbols-outlined text-[20px]"
                                      aria-hidden="true"
                                    >
                                      block
                                    </span>
                                  </button>
                                </div>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                  </React.Fragment>
                );
              })
            ) : (
              paginatedItems.map((record) => {
                const active = isLoyaltyCustomerActive(record);
                const isSelected = (selectedRowIds ?? []).includes(record.id);
                const currentPts = getLoyaltyCustomerCurrentPoints(record);
                const lifetimePts = getLoyaltyCustomerLifetimePoints(record);

                return (
                  <tr
                    key={record.id}
                    onClick={() => handleInspect(record)}
                    data-testid={`loyalty-customer-row-${record.id}`}
                    className={`transition-colors duration-150 cursor-pointer ${
                      isSelected
                        ? 'bg-[#ae001a]/5 hover:bg-[#ae001a]/10'
                        : 'bg-white hover:bg-[#f8f3eb]'
                    }`}
                  >
                    {onSelectionChange && (
                      <td
                        className="py-3 px-3 align-middle"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleRowSelection(record.id)}
                          aria-label={`Select ${getLoyaltyCustomerDisplayName(record)}`}
                          className="rounded border-[#c5beb2] text-[#ae001a] focus:ring-[#ae001a] cursor-pointer"
                        />
                      </td>
                    )}

                    {visibleColumns.customer !== false && (
                      <td className={`${cellPadding} align-middle break-words`}>
                        <div className="flex flex-col">
                          <span className="font-bold text-[#1d1c17] break-words">
                            {getLoyaltyCustomerDisplayName(record)}
                          </span>
                          {record.customer?.email && (
                            <span className="text-[11px] text-[#5f5e5e] break-all">
                              {record.customer.email}
                            </span>
                          )}
                        </div>
                      </td>
                    )}

                    {visibleColumns.program !== false && (
                      <td className={`${cellPadding} align-middle break-words`}>
                        <span className="font-semibold text-[#1d1c17] break-words">
                          {getLoyaltyProgramName(record)}
                        </span>
                      </td>
                    )}

                    {visibleColumns.tier !== false && (
                      <td className={`${cellPadding} align-middle break-words`}>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#f2ede5] border border-[#e8e2d8] text-[11px] font-bold text-[#1d1c17] max-w-full">
                          <span
                            className="material-symbols-outlined text-[14px] text-amber-600 shrink-0"
                            aria-hidden="true"
                          >
                            military_tech
                          </span>
                          <span className="break-words">
                            {getLoyaltyTierName(record)}
                          </span>
                        </span>
                      </td>
                    )}

                    {visibleColumns.currentPoints !== false && (
                      <td
                        className={`${cellPadding} align-middle break-words text-right font-mono font-bold text-[#ae001a] tabular-nums`}
                      >
                        {formatPoints(currentPts)}
                      </td>
                    )}

                    {visibleColumns.lifetimePoints !== false && (
                      <td
                        className={`${cellPadding} align-middle break-words text-right font-mono font-semibold text-[#1d1c17] tabular-nums`}
                      >
                        {formatPoints(lifetimePts)}
                      </td>
                    )}

                    {visibleColumns.joinedAt !== false && (
                      <td
                        className={`${cellPadding} align-middle break-words text-[#5f5e5e]`}
                      >
                        {formatJoinedDate(getLoyaltyCustomerJoinedAt(record))}
                      </td>
                    )}

                    {visibleColumns.status !== false && (
                      <td
                        className={`${cellPadding} align-middle break-words text-center`}
                      >
                        <span
                          data-testid={`loyalty-customer-status-${record.id}`}
                          className={`inline-block px-2 py-0.5 text-[10px] font-bold rounded uppercase tracking-wider ${
                            active
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-zinc-200 text-zinc-700'
                          }`}
                        >
                          {active ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                    )}

                    {visibleColumns.actions !== false && (
                      <td
                        className={`${cellPadding} align-middle text-center`}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex flex-wrap justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleInspect(record)}
                            title="Inspect Loyalty Member Details"
                            aria-label={`Inspect ${getLoyaltyCustomerDisplayName(record)}`}
                            data-testid={`inspect-customer-btn-${record.id}`}
                            className="p-1 text-[#5f5e5e] hover:text-[#ae001a] transition-colors cursor-pointer"
                          >
                            <span
                              className="material-symbols-outlined text-[20px]"
                              aria-hidden="true"
                            >
                              visibility
                            </span>
                          </button>

                          <button
                            type="button"
                            disabled={!active}
                            onClick={(e) => handleOpenDeactivateDialog(e, record)}
                            title={
                              active
                                ? 'Deactivate Loyalty Customer'
                                : 'Customer Already Inactive'
                            }
                            aria-label={`Deactivate ${getLoyaltyCustomerDisplayName(record)}`}
                            data-testid={`delete-customer-btn-${record.id}`}
                            className="p-1 text-[#5f5e5e] hover:text-[#ae001a] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                          >
                            <span
                              className="material-symbols-outlined text-[20px]"
                              aria-hidden="true"
                            >
                              block
                            </span>
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <TablePaginationFooter
        currentPage={currentPage}
        totalItems={totalItems}
        pageSize={pageSize}
        totalPages={totalPages}
        onPageChange={setCurrentPage}
      />

      {/* ── Customer Detail Side Drawer ──────────────────────────────────── */}
      {inspectedCustomer && (
        <SideDrawer
          title={getLoyaltyCustomerDisplayName(inspectedCustomer)}
          subtitle={getLoyaltyProgramName(inspectedCustomer)}
          onClose={() => setInspectedCustomer(null)}
          maxWidth={520}
        >
          <div className="p-6 flex flex-col gap-5 text-sm text-[#1d1c17]">
            <div className="flex items-center justify-between border-b border-[#e8e2d8] pb-4">
              <span className="text-xs font-bold uppercase tracking-wider text-[#5f5e5e]">
                Membership Status
              </span>
              <span
                className={`px-2.5 py-1 text-[11px] font-bold rounded uppercase ${
                  isLoyaltyCustomerActive(inspectedCustomer)
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-zinc-200 text-zinc-700'
                }`}
              >
                {isLoyaltyCustomerActive(inspectedCustomer) ? 'Active' : 'Inactive'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="bg-[#f8f3eb] border border-[#e8e2d8] rounded-lg p-4">
                <span className="text-[11px] font-bold uppercase text-[#5f5e5e] block">
                  Current Points
                </span>
                <p className="text-xl font-extrabold font-mono text-[#ae001a] mt-1">
                  {formatPoints(getLoyaltyCustomerCurrentPoints(inspectedCustomer))}
                </p>
              </div>
              <div className="bg-[#f8f3eb] border border-[#e8e2d8] rounded-lg p-4">
                <span className="text-[11px] font-bold uppercase text-[#5f5e5e] block">
                  Lifetime Points
                </span>
                <p className="text-xl font-extrabold font-mono text-[#1d1c17] mt-1">
                  {formatPoints(getLoyaltyCustomerLifetimePoints(inspectedCustomer))}
                </p>
              </div>
            </div>

            <dl className="divide-y divide-[#e8e2d8] border border-[#e8e2d8] rounded-lg overflow-hidden text-xs">
              <div className="flex justify-between px-4 py-3 bg-white">
                <dt className="font-bold text-[#5f5e5e] uppercase">Program</dt>
                <dd className="font-semibold text-[#1d1c17]">
                  {getLoyaltyProgramName(inspectedCustomer)}
                </dd>
              </div>
              <div className="flex justify-between px-4 py-3 bg-[#f8f3eb]/40">
                <dt className="font-bold text-[#5f5e5e] uppercase">Tier</dt>
                <dd className="font-semibold text-[#1d1c17]">
                  {getLoyaltyTierName(inspectedCustomer)}
                </dd>
              </div>
              <div className="flex justify-between px-4 py-3 bg-white">
                <dt className="font-bold text-[#5f5e5e] uppercase">Joined Date</dt>
                <dd className="font-semibold text-[#1d1c17]">
                  {formatJoinedDate(getLoyaltyCustomerJoinedAt(inspectedCustomer))}
                </dd>
              </div>
              {inspectedCustomer.customer?.email && (
                <div className="flex justify-between px-4 py-3 bg-[#f8f3eb]/40">
                  <dt className="font-bold text-[#5f5e5e] uppercase">Email</dt>
                  <dd className="font-semibold text-[#1d1c17]">
                    {inspectedCustomer.customer.email}
                  </dd>
                </div>
              )}
            </dl>
          </div>
        </SideDrawer>
      )}

      {/* ── Soft-Delete Confirmation Modal ───────────────────────────────── */}
      {customerToDeactivate && (
        <AppModal
          title="Deactivate Loyalty Customer"
          subtitle="Soft-delete confirmation"
          size="md"
          onClose={() => !isDeactivating && setCustomerToDeactivate(null)}
          closeDisabled={isDeactivating}
        >
          <div className="p-6 flex flex-col gap-4 font-['Poppins',sans-serif]">
            <p className="text-sm text-[#1d1c17] leading-relaxed">
              Are you sure you want to deactivate{' '}
              <span className="font-bold">
                {getLoyaltyCustomerDisplayName(customerToDeactivate)}
              </span>
              ? This sets{' '}
              <code className="text-xs bg-[#f2ede5] px-1.5 py-0.5 rounded font-mono">
                is_active = false
              </code>{' '}
              while preserving historical point ledgers.
            </p>

            {deactivateError && (
              <div className="p-3 rounded bg-red-50 border border-red-200 text-xs text-[#ba1a1a] font-semibold">
                {deactivateError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#e8e2d8]">
              <button
                type="button"
                disabled={isDeactivating}
                onClick={() => setCustomerToDeactivate(null)}
                className="px-4 py-2 text-xs font-bold uppercase tracking-wider bg-white border border-[#e8e2d8] text-[#1d1c17] rounded-lg hover:bg-[#f8f3eb] transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeactivating}
                onClick={() => void handleConfirmDeactivate()}
                data-testid="confirm-deactivate-customer-btn"
                className="px-4 py-2 text-xs font-bold uppercase tracking-wider bg-[#ba1a1a] hover:bg-[#930015] text-white rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                {isDeactivating ? 'Deactivating...' : 'Confirm Deactivate'}
              </button>
            </div>
          </div>
        </AppModal>
      )}
    </section>
  );
};
