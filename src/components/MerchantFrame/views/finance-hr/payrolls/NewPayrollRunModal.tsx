import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { PayrollRun, PayrollRunStatus } from './types';
import { normalizePayrollRunRecord } from './payroll-entries-helpers';
import { apiRequest, unwrapList, type MaybeEnvelopedList } from '@/shared/api/http';

export interface NewPayrollRunModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave?: (createdRun: PayrollRun) => void;
  defaultCompanyId?: string | number;
  defaultMerchantId?: string | number;
}

interface CompanyOption {
  id: number | string;
  name?: string;
  legal_name?: string;
}

interface MerchantOption {
  id: number | string;
  name?: string;
  company_id?: number | string;
}

const getDefaultPayPeriod = (): { start: string; end: string } => {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const day = now.getDate();

  const pad = (n: number) => String(n).padStart(2, '0');
  const monthStr = pad(month + 1);

  if (day <= 15) {
    return {
      start: `${year}-${monthStr}-01`,
      end: `${year}-${monthStr}-15`,
    };
  }

  const lastDay = new Date(year, month + 1, 0).getDate();
  return {
    start: `${year}-${monthStr}-16`,
    end: `${year}-${monthStr}-${pad(lastDay)}`,
  };
};

export const NewPayrollRunModal: React.FC<NewPayrollRunModalProps> = ({
  isOpen,
  onClose,
  onSave,
  defaultCompanyId,
  defaultMerchantId,
}) => {
  const defaultPeriod = getDefaultPayPeriod();

  const [companyId, setCompanyId] = useState<string>(
    defaultCompanyId !== undefined ? String(defaultCompanyId) : '1',
  );
  const [merchantId, setMerchantId] = useState<string>(
    defaultMerchantId !== undefined ? String(defaultMerchantId) : '1',
  );
  const [periodStart, setPeriodStart] = useState<string>(defaultPeriod.start);
  const [periodEnd, setPeriodEnd] = useState<string>(defaultPeriod.end);
  const [status, setStatus] = useState<'DRAFT' | 'CALCULATED'>('DRAFT');
  const [companies, setCompanies] = useState<CompanyOption[]>([]);
  const [merchants, setMerchants] = useState<MerchantOption[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Reset form and fetch companies/merchants when opened
  useEffect(() => {
    if (!isOpen) return;

    const nextPeriod = getDefaultPayPeriod();
    setPeriodStart(nextPeriod.start);
    setPeriodEnd(nextPeriod.end);
    setStatus('DRAFT');
    setCompanyId(defaultCompanyId !== undefined ? String(defaultCompanyId) : '1');
    setMerchantId(defaultMerchantId !== undefined ? String(defaultMerchantId) : '1');
    setErrorMessage(null);
    setIsSubmitting(false);

    const loadContextOptions = async () => {
      try {
        const [compRes, merchRes] = await Promise.allSettled([
          apiRequest<MaybeEnvelopedList<CompanyOption>>(
            '/companies?limit=100',
            { method: 'GET' },
            'Failed to load companies',
          ),
          apiRequest<MaybeEnvelopedList<MerchantOption>>(
            '/merchants?limit=100',
            { method: 'GET' },
            'Failed to load merchants',
          ),
        ]);

        if (compRes.status === 'fulfilled') {
          const compList = unwrapList(compRes.value);
          setCompanies(compList);
          if (defaultCompanyId === undefined && compList.length > 0) {
            setCompanyId(String(compList[0].id));
          }
        }

        if (merchRes.status === 'fulfilled') {
          const merchList = unwrapList(merchRes.value);
          setMerchants(merchList);
          if (defaultMerchantId === undefined && merchList.length > 0) {
            setMerchantId(String(merchList[0].id));
          }
        }
      } catch {
        // Offline / isolated test fallback
      }
    };

    void loadContextOptions();
  }, [isOpen, defaultCompanyId, defaultMerchantId]);

  if (!isOpen) return null;

  const filteredMerchants = merchants.filter(
    (m) => !m.company_id || String(m.company_id) === String(companyId),
  );
  const merchantOptions = filteredMerchants.length > 0 ? filteredMerchants : merchants;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const parsedCompanyId = Number(companyId);
    const parsedMerchantId = Number(merchantId);

    if (!parsedCompanyId || parsedCompanyId <= 0) {
      setErrorMessage('Please select or enter a valid Company ID.');
      return;
    }

    if (!parsedMerchantId || parsedMerchantId <= 0) {
      setErrorMessage('Please select or enter a valid Merchant ID.');
      return;
    }

    if (!periodStart || !periodEnd) {
      setErrorMessage('Please specify both Period Start and Period End dates.');
      return;
    }

    if (periodEnd < periodStart) {
      setErrorMessage('Period End date must be on or after Period Start date.');
      return;
    }

    setIsSubmitting(true);

    const payload = {
      company_id: parsedCompanyId,
      merchant_id: parsedMerchantId,
      period_start: periodStart,
      period_end: periodEnd,
      status: status.toLowerCase(),
    };

    try {
      const res = await apiRequest<{ data?: PayrollRun } | PayrollRun>(
        '/payroll-runs',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        },
        'Failed to create payroll run on server.',
      );

      const rawRun = (
        res && typeof res === 'object' && 'data' in res && res.data ? res.data : res
      ) as Partial<PayrollRun> | undefined;

      const matchedCompany = companies.find((c) => String(c.id) === String(parsedCompanyId));
      const matchedMerchant = merchants.find((m) => String(m.id) === String(parsedMerchantId));

      const createdRun: PayrollRun = normalizePayrollRunRecord({
        ...rawRun,
        id: rawRun?.id ?? Date.now(),
        company_id: rawRun?.company_id ?? parsedCompanyId,
        merchant_id: rawRun?.merchant_id ?? parsedMerchantId,
        company_name:
          rawRun?.company_name ??
          matchedCompany?.name ??
          matchedCompany?.legal_name ??
          `Company #${parsedCompanyId}`,
        merchant_name:
          rawRun?.merchant_name ?? matchedMerchant?.name ?? `Merchant #${parsedMerchantId}`,
        period_start: rawRun?.period_start ?? periodStart,
        period_end: rawRun?.period_end ?? periodEnd,
        status: (rawRun?.status ?? status) as PayrollRunStatus,
        created_at: rawRun?.created_at ?? new Date().toISOString(),
      });

      onSave?.(createdRun);
      onClose();
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'An error occurred while creating the payroll cycle.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-payroll-run-title"
      data-testid="new-payroll-run-modal"
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4 sm:p-6 bg-black/60 backdrop-blur-sm font-['Poppins',sans-serif] animate-in fade-in duration-200 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="relative w-full max-w-[580px] bg-white border border-[#e8e2d8] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh] my-auto shrink-0"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 bg-[#fcfaf7] border-b border-[#e8e2d8] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#ae001a] text-white flex items-center justify-center shrink-0 shadow-xs">
              <span className="material-symbols-outlined text-xl" aria-hidden="true">
                play_circle
              </span>
            </div>
            <div>
              <h2
                id="new-payroll-run-title"
                className="text-base font-black text-[#1d1c17] uppercase tracking-tight"
              >
                Execute New Payroll Run
              </h2>
              <p className="text-[11px] text-[#5f5e5e]">
                Create and persist a new payroll calculation cycle for a pay period.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            data-testid="close-new-payroll-run-modal-btn"
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-zinc-400 hover:text-[#1d1c17] hover:bg-zinc-200 transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-lg" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5 overflow-y-auto">
          {errorMessage && (
            <div
              role="alert"
              data-testid="new-payroll-run-error"
              className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium rounded-lg flex items-center gap-2"
            >
              <span className="material-symbols-outlined text-base text-rose-600" aria-hidden="true">
                error
              </span>
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Company & Merchant Selectors */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="new-run-company"
                className="block text-[11px] font-bold uppercase tracking-wider text-[#5f5e5e] mb-1.5"
              >
                Company *
              </label>
              {companies.length > 0 ? (
                <select
                  id="new-run-company"
                  value={companyId}
                  onChange={(e) => setCompanyId(e.target.value)}
                  data-testid="new-run-company-select"
                  className="w-full px-3 py-2 bg-[#fcfaf7] border border-[#e8e2d8] rounded-lg text-xs font-semibold text-[#1d1c17] focus:outline-none focus:border-[#ae001a] focus:bg-white"
                >
                  {companies.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      {c.name || c.legal_name || `Company #${c.id}`} (ID #{c.id})
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id="new-run-company"
                  type="number"
                  min={1}
                  required
                  value={companyId}
                  onChange={(e) => setCompanyId(e.target.value)}
                  data-testid="new-run-company-input"
                  className="w-full px-3 py-2 bg-[#fcfaf7] border border-[#e8e2d8] rounded-lg text-xs font-mono font-bold text-[#1d1c17] focus:outline-none focus:border-[#ae001a] focus:bg-white"
                />
              )}
            </div>

            <div>
              <label
                htmlFor="new-run-merchant"
                className="block text-[11px] font-bold uppercase tracking-wider text-[#5f5e5e] mb-1.5"
              >
                Merchant / Branch *
              </label>
              {merchantOptions.length > 0 ? (
                <select
                  id="new-run-merchant"
                  value={merchantId}
                  onChange={(e) => setMerchantId(e.target.value)}
                  data-testid="new-run-merchant-select"
                  className="w-full px-3 py-2 bg-[#fcfaf7] border border-[#e8e2d8] rounded-lg text-xs font-semibold text-[#1d1c17] focus:outline-none focus:border-[#ae001a] focus:bg-white"
                >
                  {merchantOptions.map((m) => (
                    <option key={m.id} value={String(m.id)}>
                      {m.name || `Merchant #${m.id}`} (ID #{m.id})
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id="new-run-merchant"
                  type="number"
                  min={1}
                  required
                  value={merchantId}
                  onChange={(e) => setMerchantId(e.target.value)}
                  data-testid="new-run-merchant-input"
                  className="w-full px-3 py-2 bg-[#fcfaf7] border border-[#e8e2d8] rounded-lg text-xs font-mono font-bold text-[#1d1c17] focus:outline-none focus:border-[#ae001a] focus:bg-white"
                />
              )}
            </div>
          </div>

          {/* Pay Period Date Boundaries */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="new-run-period-start"
                className="block text-[11px] font-bold uppercase tracking-wider text-[#5f5e5e] mb-1.5"
              >
                Period Start *
              </label>
              <input
                id="new-run-period-start"
                type="date"
                required
                value={periodStart}
                onChange={(e) => setPeriodStart(e.target.value)}
                data-testid="new-run-period-start-input"
                className="w-full px-3 py-2 bg-[#fcfaf7] border border-[#e8e2d8] rounded-lg text-xs font-mono font-semibold text-[#1d1c17] focus:outline-none focus:border-[#ae001a] focus:bg-white"
              />
            </div>

            <div>
              <label
                htmlFor="new-run-period-end"
                className="block text-[11px] font-bold uppercase tracking-wider text-[#5f5e5e] mb-1.5"
              >
                Period End *
              </label>
              <input
                id="new-run-period-end"
                type="date"
                required
                value={periodEnd}
                onChange={(e) => setPeriodEnd(e.target.value)}
                data-testid="new-run-period-end-input"
                className="w-full px-3 py-2 bg-[#fcfaf7] border border-[#e8e2d8] rounded-lg text-xs font-mono font-semibold text-[#1d1c17] focus:outline-none focus:border-[#ae001a] focus:bg-white"
              />
            </div>
          </div>

          {/* Initial Cycle Status */}
          <div>
            <span className="block text-[11px] font-bold uppercase tracking-wider text-[#5f5e5e] mb-2">
              Initial Workflow Status
            </span>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setStatus('DRAFT')}
                data-testid="new-run-status-draft"
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  status === 'DRAFT'
                    ? 'bg-amber-50 border-amber-400 ring-1 ring-amber-300 text-amber-900'
                    : 'bg-zinc-50 border-[#e8e2d8] text-zinc-600 hover:bg-zinc-100'
                }`}
              >
                <div className="text-xs font-black uppercase">DRAFT</div>
                <div className="text-[11px] opacity-80 mt-0.5">
                  Open cycle for time & tip review before calculating.
                </div>
              </button>

              <button
                type="button"
                onClick={() => setStatus('CALCULATED')}
                data-testid="new-run-status-calculated"
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  status === 'CALCULATED'
                    ? 'bg-blue-50 border-blue-400 ring-1 ring-blue-300 text-blue-900'
                    : 'bg-zinc-50 border-[#e8e2d8] text-zinc-600 hover:bg-zinc-100'
                }`}
              >
                <div className="text-xs font-black uppercase">CALCULATED</div>
                <div className="text-[11px] opacity-80 mt-0.5">
                  Ready for executive approval and disbursement.
                </div>
              </button>
            </div>
          </div>

          {/* Footer Actions */}
          <div className="pt-4 border-t border-[#e8e2d8] flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              data-testid="cancel-new-payroll-run-btn"
              className="px-4 py-2.5 rounded-lg text-xs font-bold uppercase tracking-wider text-[#5f5e5e] bg-zinc-100 hover:bg-zinc-200 transition-colors cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              data-testid="submit-new-payroll-run-btn"
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg text-xs font-bold uppercase tracking-wider bg-[#ae001a] hover:bg-[#8e0015] active:bg-[#720011] text-white shadow-sm transition-all cursor-pointer disabled:opacity-60"
            >
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                {isSubmitting ? 'sync' : 'add'}
              </span>
              <span>{isSubmitting ? 'Creating Cycle…' : 'Create Payroll Run'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};
