import React, { useEffect, useMemo, useState } from 'react';
import {
  apiRequest,
  getWithFallback,
  unwrapItem,
  unwrapList,
  type MaybeEnvelopedItem,
  type MaybeEnvelopedList,
} from '@/shared/api/http';
import { SideDrawer } from '@/shared/components/SideDrawer';
import type {
  LoyaltyProgram,
  LoyaltyReward,
  LoyaltyRewardPayload,
  LoyaltyRewardProductSummary,
  LoyaltyRewardSetupDrawerMode,
  LoyaltyRewardSetupDrawerProps,
} from './types';
import {
  LOYALTY_REWARD_FORM_TYPE_LABELS,
  LOYALTY_REWARD_FORM_TYPE_OPTIONS,
  formatRewardCurrency,
  getRewardCashbackValue,
  getRewardCostPoints,
  getRewardDiscountValue,
  getRewardFreeProductId,
  getRewardProgramId,
  getRewardTypeLabel,
  isLoyaltyRewardActive,
  toApiRewardType,
  type ApiRewardType,
} from './loyalty-rewards-helpers';
import { formatPoints } from './loyalty-customers-helpers';

const MAX_REWARD_NAME_LENGTH = 100;

export const LoyaltyRewardSetupDrawer: React.FC<
  LoyaltyRewardSetupDrawerProps
> = ({ isOpen, mode, initialReward, programs, products, onClose, onSuccess }) => {
  if (!isOpen) return null;

  return (
    <LoyaltyRewardSetupDrawerContent
      key={`${mode}-${initialReward?.id ?? 'new'}`}
      mode={mode}
      initialReward={initialReward}
      propPrograms={programs}
      propProducts={products}
      onClose={onClose}
      onSuccess={onSuccess}
    />
  );
};

interface DrawerContentProps {
  mode: LoyaltyRewardSetupDrawerMode;
  initialReward?: LoyaltyReward | null;
  propPrograms?: LoyaltyProgram[];
  propProducts?: LoyaltyRewardProductSummary[];
  onClose: () => void;
  onSuccess: (message: string, saved?: LoyaltyReward) => void;
}

const LoyaltyRewardSetupDrawerContent: React.FC<DrawerContentProps> = ({
  mode,
  initialReward,
  propPrograms,
  propProducts,
  onClose,
  onSuccess,
}) => {
  const isEdit = mode === 'edit' && Boolean(initialReward);

  const [loadedPrograms, setLoadedPrograms] = useState<LoyaltyProgram[]>(
    propPrograms ?? [],
  );
  const [loadedProducts, setLoadedProducts] = useState<
    LoyaltyRewardProductSummary[]
  >(propProducts ?? []);
  const [loadingOptions, setLoadingOptions] = useState(false);

  useEffect(() => {
    if (propPrograms && propPrograms.length > 0) {
      setLoadedPrograms(propPrograms);
    }
  }, [propPrograms]);

  useEffect(() => {
    if (propProducts && propProducts.length > 0) {
      setLoadedProducts(propProducts);
    }
  }, [propProducts]);

  useEffect(() => {
    const needsPrograms = !propPrograms || propPrograms.length === 0;
    const needsProducts = !propProducts || propProducts.length === 0;
    if (!needsPrograms && !needsProducts) return;

    let cancelled = false;
    setLoadingOptions(true);

    const loadDependencies = async () => {
      try {
        const [programsRes, productsRes] = await Promise.allSettled([
          needsPrograms
            ? getWithFallback<MaybeEnvelopedList<LoyaltyProgram>>(
                ['/loyalty-programs?limit=100'],
                'Failed to load loyalty programs.',
              )
            : Promise.resolve(null),
          needsProducts
            ? getWithFallback<MaybeEnvelopedList<LoyaltyRewardProductSummary>>(
                ['/products?limit=100'],
                'Failed to load products.',
              )
            : Promise.resolve(null),
        ]);

        if (cancelled) return;
        if (programsRes.status === 'fulfilled' && programsRes.value) {
          setLoadedPrograms(unwrapList(programsRes.value));
        }
        if (productsRes.status === 'fulfilled' && productsRes.value) {
          setLoadedProducts(unwrapList(productsRes.value));
        }
      } finally {
        if (!cancelled) setLoadingOptions(false);
      }
    };

    void loadDependencies();
    return () => {
      cancelled = true;
    };
  }, [propPrograms, propProducts]);

  const initialValues = useMemo(() => {
    if (!initialReward) {
      return {
        loyaltyProgramId: '',
        type: 'CASHBACK' as ApiRewardType,
        name: '',
        description: '',
        costPoints: '100',
        discountValue: '',
        cashbackValue: '',
        freeProductId: '',
        isActive: true,
      };
    }

    const discount = getRewardDiscountValue(initialReward);
    const cashback = getRewardCashbackValue(initialReward);
    const freeProdId = getRewardFreeProductId(initialReward);
    const progId = getRewardProgramId(initialReward);

    return {
      loyaltyProgramId: progId !== null ? String(progId) : '',
      type: toApiRewardType(initialReward.type),
      name: initialReward.name ?? '',
      description: initialReward.description?.trim() ?? '',
      costPoints: String(getRewardCostPoints(initialReward)),
      discountValue: discount !== null ? String(discount) : '',
      cashbackValue: cashback !== null ? String(cashback) : '',
      freeProductId: freeProdId !== null ? String(freeProdId) : '',
      isActive: isLoyaltyRewardActive(initialReward),
    };
  }, [initialReward]);

  const [loyaltyProgramId, setLoyaltyProgramId] = useState(
    initialValues.loyaltyProgramId,
  );
  const [type, setType] = useState<ApiRewardType>(initialValues.type);
  const [name, setName] = useState(initialValues.name);
  const [description, setDescription] = useState(initialValues.description);
  const [costPoints, setCostPoints] = useState(initialValues.costPoints);
  const [discountValue, setDiscountValue] = useState(
    initialValues.discountValue,
  );
  const [cashbackValue, setCashbackValue] = useState(
    initialValues.cashbackValue,
  );
  const [freeProductId, setFreeProductId] = useState(
    initialValues.freeProductId,
  );
  const [isActive, setIsActive] = useState(initialValues.isActive);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isEdit && !loyaltyProgramId && loadedPrograms.length === 1) {
      setLoyaltyProgramId(String(loadedPrograms[0].id));
    }
  }, [isEdit, loyaltyProgramId, loadedPrograms]);

  const selectedProgram = useMemo(
    () =>
      loadedPrograms.find(
        (program) => String(program.id) === String(loyaltyProgramId),
      ),
    [loadedPrograms, loyaltyProgramId],
  );

  const livePreviewSummary = useMemo(() => {
    const parsedPoints = Number(costPoints);
    const safePoints =
      Number.isFinite(parsedPoints) && parsedPoints >= 0
        ? Math.trunc(parsedPoints)
        : 0;

    if (type === 'DISCOUNT') {
      const val = Number(discountValue);
      const formatted =
        discountValue.trim() !== '' && Number.isFinite(val)
          ? formatRewardCurrency(val)
          : '$0.00';
      return `${formatPoints(safePoints)} pts → ${formatted} order discount`;
    }

    if (type === 'CASHBACK') {
      const val = Number(cashbackValue);
      const formatted =
        cashbackValue.trim() !== '' && Number.isFinite(val)
          ? formatRewardCurrency(val)
          : '$0.00';
      return `${formatPoints(safePoints)} pts → ${formatted} cashback credit`;
    }

    if (type === 'FREE_ITEM') {
      const selectedProduct = loadedProducts.find(
        (prod) => String(prod.id) === String(freeProductId),
      );
      const prodLabel = selectedProduct?.name?.trim()
        ? selectedProduct.name.trim()
        : freeProductId
        ? `Product #${freeProductId}`
        : 'select a product';
      return `${formatPoints(safePoints)} pts → Free ${prodLabel}`;
    }

    return `${formatPoints(safePoints)} pts → Store credit reward`;
  }, [
    costPoints,
    type,
    discountValue,
    cashbackValue,
    freeProductId,
    loadedProducts,
  ]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsedProgramId = Number(loyaltyProgramId);
    if (
      !loyaltyProgramId.trim() ||
      !Number.isInteger(parsedProgramId) ||
      parsedProgramId <= 0
    ) {
      setError('Please select a loyalty program.');
      return;
    }

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Reward name is required.');
      return;
    }
    if (trimmedName.length > MAX_REWARD_NAME_LENGTH) {
      setError(
        `Reward name cannot exceed ${MAX_REWARD_NAME_LENGTH} characters.`,
      );
      return;
    }

    const trimmedDescription = description.trim();
    if (!trimmedDescription) {
      setError('Description is required.');
      return;
    }

    const trimmedCost = costPoints.trim();
    const parsedCost = Number(trimmedCost);
    if (
      trimmedCost === '' ||
      !Number.isInteger(parsedCost) ||
      parsedCost < 0
    ) {
      setError('Cost points must be an integer greater than or equal to 0.');
      return;
    }

    let parsedDiscount: number | null = null;
    if (type === 'DISCOUNT') {
      const trimmedDiscount = discountValue.trim();
      const numDiscount = Number(trimmedDiscount);
      if (
        trimmedDiscount === '' ||
        !Number.isFinite(numDiscount) ||
        numDiscount <= 0
      ) {
        setError('Discount value must be a number greater than 0 for DISCOUNT rewards.');
        return;
      }
      parsedDiscount = numDiscount;
    }

    let parsedCashback: number | null = null;
    if (type === 'CASHBACK') {
      const trimmedCashback = cashbackValue.trim();
      const numCashback = Number(trimmedCashback);
      if (
        trimmedCashback === '' ||
        !Number.isFinite(numCashback) ||
        numCashback <= 0
      ) {
        setError('Cashback value must be a number greater than 0 for CASHBACK rewards.');
        return;
      }
      parsedCashback = numCashback;
    }

    let parsedFreeProductId: number | null = null;
    if (type === 'FREE_ITEM') {
      const numProdId = Number(freeProductId);
      if (
        !freeProductId.trim() ||
        !Number.isInteger(numProdId) ||
        numProdId <= 0
      ) {
        setError('Free product is required for FREE_PRODUCT rewards.');
        return;
      }
      parsedFreeProductId = numProdId;
    }

    setSubmitting(true);
    try {
      if (isEdit && initialReward) {
        const patchPayload: LoyaltyRewardPayload = {};

        const initialProgId = getRewardProgramId(initialReward);
        if (String(parsedProgramId) !== String(initialProgId ?? '')) {
          patchPayload.loyalty_program_id = parsedProgramId;
        }

        if (type !== toApiRewardType(initialReward.type)) {
          patchPayload.type = type;
        }

        if (trimmedName !== initialReward.name.trim()) {
          patchPayload.name = trimmedName;
        }

        if (trimmedDescription !== (initialReward.description?.trim() ?? '')) {
          patchPayload.description = trimmedDescription;
        }

        if (parsedCost !== getRewardCostPoints(initialReward)) {
          patchPayload.cost_points = parsedCost;
        }

        const initialDiscount = getRewardDiscountValue(initialReward);
        if (type === 'DISCOUNT') {
          if (parsedDiscount !== initialDiscount) {
            patchPayload.discount_value = parsedDiscount;
          }
        } else if (initialDiscount !== null) {
          patchPayload.discount_value = null;
        }

        const initialCashback = getRewardCashbackValue(initialReward);
        if (type === 'CASHBACK') {
          if (parsedCashback !== initialCashback) {
            patchPayload.cashback_value = parsedCashback;
          }
        } else if (initialCashback !== null) {
          patchPayload.cashback_value = null;
        }

        const initialFreeProdId = getRewardFreeProductId(initialReward);
        if (type === 'FREE_ITEM') {
          if (String(parsedFreeProductId) !== String(initialFreeProdId ?? '')) {
            patchPayload.free_product_id = parsedFreeProductId;
          }
        } else if (initialFreeProdId !== null) {
          patchPayload.free_product_id = null;
        }

        if (isActive !== isLoyaltyRewardActive(initialReward)) {
          patchPayload.is_active = isActive;
        }

        if (Object.keys(patchPayload).length === 0) {
          setError('No changes detected. Update at least one field before saving.');
          setSubmitting(false);
          return;
        }

        const response = await apiRequest<MaybeEnvelopedItem<LoyaltyReward>>(
          `/loyalty-rewards/${encodeURIComponent(String(initialReward.id))}`,
          {
            method: 'PATCH',
            body: JSON.stringify(patchPayload),
          },
          `Failed to update loyalty reward "${trimmedName}".`,
        );

        const saved = response ? unwrapItem(response) : undefined;
        onSuccess(
          `Loyalty reward "${trimmedName}" (#${initialReward.id}) was updated.`,
          saved,
        );
        onClose();
      } else {
        const createPayload: LoyaltyRewardPayload = {
          loyalty_program_id: parsedProgramId,
          type,
          name: trimmedName,
          description: trimmedDescription,
          cost_points: parsedCost,
          is_active: isActive,
        };

        if (parsedDiscount !== null) {
          createPayload.discount_value = parsedDiscount;
        }
        if (parsedCashback !== null) {
          createPayload.cashback_value = parsedCashback;
        }
        if (parsedFreeProductId !== null) {
          createPayload.free_product_id = parsedFreeProductId;
        }

        const response = await apiRequest<MaybeEnvelopedItem<LoyaltyReward>>(
          '/loyalty-rewards',
          {
            method: 'POST',
            body: JSON.stringify(createPayload),
          },
          `Failed to create loyalty reward "${trimmedName}".`,
        );

        const saved = response ? unwrapItem(response) : undefined;
        onSuccess(`Loyalty reward "${trimmedName}" was created.`, saved);
        onClose();
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to save loyalty reward. Please check your inputs and try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const drawerTitle = isEdit
    ? `Edit Loyalty Reward #${initialReward?.id}`
    : 'Create Reward Item';
  const drawerSubtitle = isEdit
    ? 'Update reward catalog details, point cost, and benefit value'
    : 'Configure a redeemable loyalty reward item for your catalog';
  const submitLabel = submitting
    ? 'Saving...'
    : isEdit
    ? 'Save Changes'
    : 'Create Reward Item';

  return (
    <SideDrawer
      title={drawerTitle}
      subtitle={drawerSubtitle}
      maxWidth={560}
      onClose={() => !submitting && onClose()}
      closeDisabled={submitting}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        data-testid="loyalty-reward-setup-form"
        className="flex-1 flex flex-col min-h-0 bg-[#faf8f5] font-sans"
      >
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {error && (
            <div
              role="alert"
              data-testid="loyalty-reward-form-error"
              className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-[#ba1a1a] font-semibold flex items-start gap-2"
            >
              <span
                className="material-symbols-outlined text-[18px] shrink-0"
                aria-hidden="true"
              >
                error
              </span>
              <span>{error}</span>
            </div>
          )}

          {/* Live Reward Summary Preview */}
          <div
            data-testid="loyalty-reward-live-preview"
            className="bg-[#f8f3eb] border border-[#e8e2d8] rounded-xl p-4 flex items-start gap-3"
          >
            <div className="w-9 h-9 rounded-lg bg-[#ae001a]/10 text-[#ae001a] flex items-center justify-center shrink-0">
              <span
                className="material-symbols-outlined text-[20px]"
                aria-hidden="true"
              >
                card_giftcard
              </span>
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#5f5e5e]">
                Live Reward Preview ({getRewardTypeLabel(type)})
              </div>
              <p className="text-xs font-bold text-[#1d1c17] mt-0.5 tabular-nums break-words">
                {livePreviewSummary}
              </p>
            </div>
          </div>

          {/* Program & Type Configuration */}
          <div className="bg-white p-4 rounded-xl border border-[#e8e2d8] shadow-xs space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <label
                  htmlFor="reward-program"
                  className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider"
                >
                  Loyalty Program <span className="text-[#ae001a]">*</span>
                </label>
                <select
                  id="reward-program"
                  required
                  value={loyaltyProgramId}
                  onChange={(e) => setLoyaltyProgramId(e.target.value)}
                  disabled={submitting || loadingOptions}
                  title={selectedProgram?.name || undefined}
                  data-testid="reward-program-select"
                  className="bg-[#fcfcfb] text-[#1d1c17] px-3 py-2 border border-[#d5cfc4] rounded-lg text-xs font-semibold focus:border-[#ae001a] focus:outline-none w-full cursor-pointer"
                >
                  <option value="">
                    {loadingOptions
                      ? 'Loading programs...'
                      : 'Select a loyalty program'}
                  </option>
                  {loadedPrograms.map((program) => (
                    <option key={program.id} value={String(program.id)}>
                      {program.name} (#{program.id})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="reward-type"
                  className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider"
                >
                  Reward Type <span className="text-[#ae001a]">*</span>
                </label>
                <select
                  id="reward-type"
                  required
                  value={type}
                  onChange={(e) => setType(e.target.value as ApiRewardType)}
                  disabled={submitting}
                  data-testid="reward-type-select"
                  className="bg-[#fcfcfb] text-[#1d1c17] px-3 py-2 border border-[#d5cfc4] rounded-lg text-xs font-semibold focus:border-[#ae001a] focus:outline-none w-full cursor-pointer"
                >
                  {LOYALTY_REWARD_FORM_TYPE_OPTIONS.map((option) => (
                    <option key={option} value={option}>
                      {LOYALTY_REWARD_FORM_TYPE_LABELS[option]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="reward-name"
                  className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider"
                >
                  Reward Name <span className="text-[#ae001a]">*</span>
                </label>
                <span className="text-[10px] font-mono text-[#8c857b]">
                  {name.length} / {MAX_REWARD_NAME_LENGTH}
                </span>
              </div>
              <input
                id="reward-name"
                type="text"
                required
                maxLength={MAX_REWARD_NAME_LENGTH}
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={submitting}
                placeholder="e.g., Free Large Coffee or $10 Off Check"
                data-testid="reward-name-input"
                className="bg-[#fcfcfb] text-[#1d1c17] px-3 py-2 border border-[#d5cfc4] rounded-lg text-xs font-medium focus:border-[#ae001a] focus:outline-none w-full"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="reward-description"
                className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider"
              >
                Description <span className="text-[#ae001a]">*</span>
              </label>
              <textarea
                id="reward-description"
                rows={3}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                disabled={submitting}
                placeholder="Describe eligibility, redemption terms, and customer benefit..."
                data-testid="reward-description-input"
                className="bg-[#fcfcfb] text-[#1d1c17] px-3 py-2 border border-[#d5cfc4] rounded-lg text-xs focus:border-[#ae001a] focus:outline-none w-full resize-none"
              />
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-[#f0ede6]">
              <div>
                <span className="block text-[11px] font-bold text-[#1d1c17] uppercase tracking-wider">
                  Reward Status
                </span>
                <span className="block text-[11px] text-[#5f5e5e]">
                  {isActive
                    ? 'Active — visible and redeemable in the loyalty catalog'
                    : 'Inactive — hidden from new redemptions'}
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={isActive}
                aria-label="Toggle reward active status"
                disabled={submitting}
                onClick={() => setIsActive((prev) => !prev)}
                data-testid="reward-is-active-toggle"
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-50 ${
                  isActive ? 'bg-emerald-600' : 'bg-zinc-300'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                    isActive ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Point Cost & Type-Specific Benefit */}
          <div className="bg-white p-4 rounded-xl border border-[#e8e2d8] shadow-xs space-y-4">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#1d1c17]">
              Point Cost &amp; Benefit Value
            </h4>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="reward-cost-points"
                className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider"
              >
                Cost Points <span className="text-[#ae001a]">*</span>
              </label>
              <input
                id="reward-cost-points"
                type="number"
                min={0}
                step={1}
                required
                value={costPoints}
                onChange={(e) => setCostPoints(e.target.value)}
                disabled={submitting}
                placeholder="e.g., 250"
                data-testid="reward-cost-points-input"
                className="bg-[#fcfcfb] text-[#1d1c17] px-3 py-2 border border-[#d5cfc4] rounded-lg text-xs font-mono focus:border-[#ae001a] focus:outline-none w-full"
              />
              <p className="text-[11px] text-[#5f5e5e]">
                Integer number of loyalty points deducted when redeemed.
              </p>
            </div>

            {type === 'DISCOUNT' && (
              <div className="flex flex-col gap-1.5 pt-2 border-t border-[#f0ede6]">
                <label
                  htmlFor="reward-discount-value"
                  className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider"
                >
                  Discount Value ($) <span className="text-[#ae001a]">*</span>
                </label>
                <input
                  id="reward-discount-value"
                  type="number"
                  min={0.01}
                  step="0.01"
                  required
                  value={discountValue}
                  onChange={(e) => setDiscountValue(e.target.value)}
                  disabled={submitting}
                  placeholder="e.g., 10.50"
                  data-testid="reward-discount-value-input"
                  className="bg-[#fcfcfb] text-[#1d1c17] px-3 py-2 border border-[#d5cfc4] rounded-lg text-xs font-mono focus:border-[#ae001a] focus:outline-none w-full"
                />
                <p className="text-[11px] text-[#5f5e5e]">
                  Fixed monetary discount applied to the POS order.
                </p>
              </div>
            )}

            {type === 'CASHBACK' && (
              <div className="flex flex-col gap-1.5 pt-2 border-t border-[#f0ede6]">
                <label
                  htmlFor="reward-cashback-value"
                  className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider"
                >
                  Cashback Value ($) <span className="text-[#ae001a]">*</span>
                </label>
                <input
                  id="reward-cashback-value"
                  type="number"
                  min={0.01}
                  step="0.01"
                  required
                  value={cashbackValue}
                  onChange={(e) => setCashbackValue(e.target.value)}
                  disabled={submitting}
                  placeholder="e.g., 5.00"
                  data-testid="reward-cashback-value-input"
                  className="bg-[#fcfcfb] text-[#1d1c17] px-3 py-2 border border-[#d5cfc4] rounded-lg text-xs font-mono focus:border-[#ae001a] focus:outline-none w-full"
                />
                <p className="text-[11px] text-[#5f5e5e]">
                  Cashback monetary credit granted upon redemption.
                </p>
              </div>
            )}

            {type === 'FREE_ITEM' && (
              <div className="flex flex-col gap-1.5 pt-2 border-t border-[#f0ede6]">
                <label
                  htmlFor="reward-free-product"
                  className="text-[11px] font-bold text-[#5f5e5e] uppercase tracking-wider"
                >
                  Free Product <span className="text-[#ae001a]">*</span>
                </label>
                <select
                  id="reward-free-product"
                  required
                  value={freeProductId}
                  onChange={(e) => setFreeProductId(e.target.value)}
                  disabled={submitting || loadingOptions}
                  data-testid="reward-free-product-select"
                  className="bg-[#fcfcfb] text-[#1d1c17] px-3 py-2 border border-[#d5cfc4] rounded-lg text-xs font-semibold focus:border-[#ae001a] focus:outline-none w-full cursor-pointer"
                >
                  <option value="">
                    {loadingOptions
                      ? 'Loading products...'
                      : 'Select a catalog product'}
                  </option>
                  {loadedProducts.map((product) => (
                    <option key={product.id} value={String(product.id)}>
                      {product.name ?? `Product #${product.id}`} (#{product.id})
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-[#5f5e5e]">
                  POS catalog product awarded free when redeeming this reward.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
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
            disabled={submitting}
            data-testid="submit-loyalty-reward-btn"
            className="px-5 py-2 text-xs font-bold uppercase tracking-wider bg-[#ae001a] hover:bg-[#930015] text-white rounded-lg transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
          >
            <span
              className="material-symbols-outlined text-[16px]"
              aria-hidden="true"
            >
              {isEdit ? 'check' : 'add'}
            </span>
            <span>{submitLabel}</span>
          </button>
        </div>
      </form>
    </SideDrawer>
  );
};
