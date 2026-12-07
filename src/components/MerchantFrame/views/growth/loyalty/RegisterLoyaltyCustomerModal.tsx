import React, { useEffect, useMemo, useState } from 'react';
import {
  apiRequest,
  unwrapList,
  type MaybeEnvelopedList,
} from '@/shared/api/http';
import { SideDrawer } from '@/shared/components/SideDrawer';

interface CustomerOption {
  id: number;
  name?: string | null;
  email?: string | null;
}

interface ProgramOption {
  id: number;
  name?: string | null;
  is_active?: boolean;
}

interface TierOption {
  id: number;
  name?: string | null;
  level?: number;
  min_points?: number;
  loyalty_program_id?: number;
  loyaltyProgram?: { id: number; name?: string | null } | null;
}

export interface RegisterLoyaltyCustomerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

export const RegisterLoyaltyCustomerModal: React.FC<
  RegisterLoyaltyCustomerModalProps
> = ({ isOpen, onClose, onSuccess }) => {
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [programs, setPrograms] = useState<ProgramOption[]>([]);
  const [tiers, setTiers] = useState<TierOption[]>([]);
  const [loadingOptions, setLoadingOptions] = useState(false);

  const [customerId, setCustomerId] = useState('');
  const [programId, setProgramId] = useState('');
  const [tierId, setTierId] = useState('');
  const [currentPoints, setCurrentPoints] = useState('0');
  const [lifetimePoints, setLifetimePoints] = useState('0');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    let cancelled = false;
    setError(null);
    setCustomerId('');
    setProgramId('');
    setTierId('');
    setCurrentPoints('0');
    setLifetimePoints('0');

    const loadCatalogs = async () => {
      setLoadingOptions(true);
      try {
        const [custRes, progRes, tierRes] = await Promise.allSettled([
          apiRequest<MaybeEnvelopedList<CustomerOption>>(
            '/customers?limit=100',
            { method: 'GET' },
            'Failed to load customers.',
          ),
          apiRequest<MaybeEnvelopedList<ProgramOption>>(
            '/loyalty-programs?limit=100',
            { method: 'GET' },
            'Failed to load loyalty programs.',
          ),
          apiRequest<MaybeEnvelopedList<TierOption>>(
            '/loyalty-tiers?limit=100',
            { method: 'GET' },
            'Failed to load loyalty tiers.',
          ),
        ]);

        if (cancelled) return;

        if (custRes.status === 'fulfilled') {
          setCustomers(unwrapList(custRes.value));
        }
        if (progRes.status === 'fulfilled') {
          const list = unwrapList(progRes.value);
          setPrograms(list);
          if (list.length === 1) {
            setProgramId(String(list[0].id));
          }
        }
        if (tierRes.status === 'fulfilled') {
          setTiers(unwrapList(tierRes.value));
        }
      } finally {
        if (!cancelled) setLoadingOptions(false);
      }
    };

    void loadCatalogs();
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  const filteredTiers = useMemo(() => {
    if (!programId) return tiers;
    const pid = Number(programId);
    return tiers.filter((t) => {
      const tProgramId = t.loyaltyProgram?.id ?? t.loyalty_program_id;
      return tProgramId === undefined || Number(tProgramId) === pid;
    });
  }, [tiers, programId]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsedCustomerId = Number(customerId);
    if (!customerId || !Number.isInteger(parsedCustomerId) || parsedCustomerId <= 0) {
      setError('Please select a customer to enroll.');
      return;
    }

    const parsedCurrent = Number(currentPoints || '0');
    const parsedLifetime = Number(lifetimePoints || '0');

    if (!Number.isInteger(parsedCurrent) || parsedCurrent < 0) {
      setError('Current points must be a non-negative integer.');
      return;
    }
    if (!Number.isInteger(parsedLifetime) || parsedLifetime < 0) {
      setError('Lifetime points must be a non-negative integer.');
      return;
    }

    const payload: Record<string, number> = {
      customer_id: parsedCustomerId,
      current_points: parsedCurrent,
      lifetime_points: Math.max(parsedLifetime, parsedCurrent),
    };

    if (programId) {
      payload.loyalty_program_id = Number(programId);
    }
    if (tierId) {
      payload.loyalty_tier_id = Number(tierId);
    }

    setSubmitting(true);
    try {
      await apiRequest<unknown>(
        '/loyalty-customers',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        },
        'Failed to register loyalty customer.',
      );
      onSuccess('Loyalty customer enrolled successfully.');
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to register loyalty customer. Please verify that an active Loyalty Program exists.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SideDrawer
      title="Register Loyalty Customer"
      subtitle="Enroll an existing customer into a loyalty program"
      maxWidth={540}
      onClose={() => !submitting && onClose()}
      closeDisabled={submitting}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="flex-1 flex flex-col min-h-0 font-sans"
      >
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {error && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-[#ba1a1a] font-semibold flex items-start gap-2"
            >
              <span className="material-symbols-outlined text-[18px] shrink-0">
                error
              </span>
              <span>{error}</span>
            </div>
          )}

          {!loadingOptions && customers.length === 0 && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 font-medium flex items-start gap-2">
              <span className="material-symbols-outlined text-[18px] text-amber-600 shrink-0">
                warning
              </span>
              <span>
                No customers were found for this merchant yet. Create a customer in
                Business Partners → Customers first, then enroll them here.
              </span>
            </div>
          )}

          {!loadingOptions && programs.length === 0 && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 font-medium flex items-start gap-2">
              <span className="material-symbols-outlined text-[18px] text-amber-600 shrink-0">
                warning
              </span>
              <span>
                No active loyalty programs were found for this merchant. Create an
                active Loyalty Program before enrolling members.
              </span>
            </div>
          )}

          {/* Customer Selector */}
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="register-loyalty-customer-select"
              className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider"
            >
              Customer *
            </label>
            <select
              id="register-loyalty-customer-select"
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              disabled={loadingOptions || submitting}
              required
              className="bg-[#fcfcfb] text-[#1d1c17] px-3 py-2 border border-[#d5cfc4] rounded-lg text-xs focus:border-[#ae001a] focus:outline-none w-full"
            >
              <option value="">
                {loadingOptions ? 'Loading customers...' : 'Select a customer...'}
              </option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name || 'Unnamed Customer'}
                  {c.email ? ` (${c.email})` : ''}
                </option>
              ))}
            </select>
          </div>

          {/* Program & Tier Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="register-loyalty-program-select"
                className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider"
              >
                Loyalty Program
              </label>
              <select
                id="register-loyalty-program-select"
                value={programId}
                onChange={(e) => {
                  setProgramId(e.target.value);
                  setTierId('');
                }}
                disabled={loadingOptions || submitting}
                className="bg-[#fcfcfb] text-[#1d1c17] px-3 py-2 border border-[#d5cfc4] rounded-lg text-xs focus:border-[#ae001a] focus:outline-none w-full"
              >
                <option value="">Auto-assign active program</option>
                {programs.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name || 'Loyalty Program'}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="register-loyalty-tier-select"
                className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider"
              >
                Loyalty Tier
              </label>
              <select
                id="register-loyalty-tier-select"
                value={tierId}
                onChange={(e) => setTierId(e.target.value)}
                disabled={loadingOptions || submitting}
                className="bg-[#fcfcfb] text-[#1d1c17] px-3 py-2 border border-[#d5cfc4] rounded-lg text-xs focus:border-[#ae001a] focus:outline-none w-full"
              >
                <option value="">Auto-assign base tier</option>
                {filteredTiers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name || `Tier #${t.id}`}
                    {t.min_points !== undefined ? ` (${t.min_points} pts min)` : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Initial Points Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="register-current-points"
                className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider"
              >
                Initial Current Points
              </label>
              <input
                id="register-current-points"
                type="number"
                min={0}
                step={1}
                value={currentPoints}
                onChange={(e) => setCurrentPoints(e.target.value)}
                disabled={submitting}
                className="bg-[#fcfcfb] text-[#1d1c17] px-3 py-2 border border-[#d5cfc4] rounded-lg text-xs font-mono focus:border-[#ae001a] focus:outline-none w-full"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="register-lifetime-points"
                className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider"
              >
                Initial Lifetime Points
              </label>
              <input
                id="register-lifetime-points"
                type="number"
                min={0}
                step={1}
                value={lifetimePoints}
                onChange={(e) => setLifetimePoints(e.target.value)}
                disabled={submitting}
                className="bg-[#fcfcfb] text-[#1d1c17] px-3 py-2 border border-[#d5cfc4] rounded-lg text-xs font-mono focus:border-[#ae001a] focus:outline-none w-full"
              />
            </div>
          </div>
        </div>

        <div className="px-6 py-4 bg-[#fefbf6] border-t border-[#e8e2d8] flex items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="px-4 py-2 text-xs font-bold uppercase tracking-wider bg-white border border-[#d5cfc4] text-[#1d1c17] rounded-lg hover:bg-[#f8f3eb] transition-colors cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting || loadingOptions}
            className="px-4 py-2 text-xs font-bold uppercase tracking-wider bg-[#ae001a] hover:bg-[#930015] text-white rounded-lg transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
          >
            <span className="material-symbols-outlined text-[16px]">person_add</span>
            <span>{submitting ? 'Registering...' : 'Register Customer'}</span>
          </button>
        </div>
      </form>
    </SideDrawer>
  );
};
