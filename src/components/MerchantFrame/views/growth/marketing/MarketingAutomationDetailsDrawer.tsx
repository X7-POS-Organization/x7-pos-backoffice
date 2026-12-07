import React from 'react';
import { SideDrawer } from '@/shared/components/SideDrawer';
import { AppModal, ModalFormFooter } from '@/shared/components/AppModal';
import type { MarketingAutomation } from './marketing-automations-types';
import { automationLabel, formatActionPayload, formatAutomationDate } from './marketing-automations-helpers';
import { ActionTag, AutomationStatusBadge, TriggerTag } from './MarketingAutomationBadges';

interface MarketingAutomationDetailsDrawerProps {
  automation: MarketingAutomation;
  onClose: () => void;
  /** Abre el editor (PUT) de la automatización. */
  onEdit: (automation: MarketingAutomation) => void;
  /** Pide confirmar la baja lógica (DELETE). */
  onDelete: (automation: MarketingAutomation) => void;
}

const Field: React.FC<{ label: string; children: React.ReactNode; wide?: boolean }> = ({ label, children, wide }) => (
  <div className={`min-w-0 ${wide ? 'col-span-2' : ''}`}>
    <p className="text-[10.5px] font-bold text-[#8c857b] uppercase tracking-wider font-poppins">{label}</p>
    <div className="mt-0.5 text-sm text-[#1d1c17] font-poppins break-words">{children}</div>
  </div>
);

/**
 * Drawer de detalle de una automatización (Historia 10): muestra todos los campos enlazados
 * (id, merchant_id, name, trigger, action, action_payload como JSON con sangría, active, status,
 * created_at y updated_at) y da paso al editor o a la baja lógica. Las automatizaciones dadas de
 * baja son de solo lectura (el back-end responde 404 a cualquier cambio).
 */
export const MarketingAutomationDetailsDrawer: React.FC<MarketingAutomationDetailsDrawerProps> = ({
  automation,
  onClose,
  onEdit,
  onDelete,
}) => {
  const payload = formatActionPayload(automation.action_payload);
  const deleted = automation.status === 'deleted';

  return (
    <SideDrawer title={automationLabel(automation)} subtitle="AUTOMATION DETAILS" onClose={onClose} maxWidth={560}>
      <div
        className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-5 bg-[#faf8f5] font-poppins"
        data-testid="automation-details"
      >
        <section className="bg-white p-5 rounded-xl border border-[#e8e2d8] shadow-xs grid grid-cols-2 gap-4">
          <Field label="ID">
            <span className="font-mono" data-testid="automation-detail-id">
              #{automation.id}
            </span>
          </Field>
          <Field label="Merchant ID">
            <span className="font-mono" data-testid="automation-detail-merchant">
              #{automation.merchant_id}
            </span>
          </Field>
          <Field label="Name" wide>
            <span className="font-semibold" data-testid="automation-detail-name">
              {automation.name}
            </span>
          </Field>
          <Field label="Trigger">
            <TriggerTag trigger={automation.trigger} testId="automation-detail-trigger" />
          </Field>
          <Field label="Action">
            <ActionTag action={automation.action} testId="automation-detail-action" />
          </Field>
          <Field label="Active">
            <span
              data-testid="automation-detail-active"
              className={`inline-flex items-center gap-1.5 font-semibold ${
                automation.active ? 'text-emerald-700' : 'text-[#5f5e5e]'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${automation.active ? 'bg-emerald-500' : 'bg-[#cbd5e1]'}`}
                aria-hidden="true"
              />
              {automation.active ? 'On (running)' : 'Off (paused)'}
            </span>
          </Field>
          <Field label="Status">
            <AutomationStatusBadge status={automation.status} testId="automation-detail-status" />
          </Field>
          <Field label="Created At">
            <span data-testid="automation-detail-created">{formatAutomationDate(automation.created_at)}</span>
          </Field>
          <Field label="Updated At">
            <span data-testid="automation-detail-updated">{formatAutomationDate(automation.updated_at)}</span>
          </Field>
        </section>

        <section className="bg-white p-5 rounded-xl border border-[#e8e2d8] shadow-xs">
          <h3 className="text-xs font-bold text-[#8c857b] uppercase tracking-wider border-b border-[#f2ede5] pb-2 mb-3 font-poppins">
            Action payload
          </h3>
          {payload ? (
            <pre
              data-testid="automation-detail-payload"
              className="max-h-80 overflow-auto rounded-lg bg-[#222222] text-[#f1ece4] p-3 text-[12px] leading-relaxed font-mono whitespace-pre-wrap break-all"
            >
              {payload}
            </pre>
          ) : (
            <p className="text-sm italic text-[#8c857b]" data-testid="automation-detail-payload-empty">
              No payload configured for this action.
            </p>
          )}
        </section>
      </div>

      <div className="p-4 border-t border-[#e8e2d8] bg-white flex flex-wrap justify-end gap-3 shrink-0 font-poppins">
        {deleted ? (
          <p className="mr-auto self-center text-[11px] text-[#8c857b]" data-testid="automation-detail-readonly">
            Deleted automations are kept for audit purposes and can no longer be modified.
          </p>
        ) : (
          <>
            <button
              type="button"
              onClick={() => onDelete(automation)}
              className="px-4 py-2 rounded border border-red-200 text-red-700 hover:bg-red-50 text-[11px] font-bold uppercase tracking-widest transition-colors cursor-pointer"
            >
              Delete
            </button>
            <button
              type="button"
              onClick={() => onEdit(automation)}
              className="px-5 py-2 rounded bg-[#ae001a] hover:bg-[#930015] text-white text-[11px] font-bold uppercase tracking-widest transition-colors cursor-pointer inline-flex items-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                edit
              </span>
              Edit Automation
            </button>
          </>
        )}
      </div>
    </SideDrawer>
  );
};

interface ConfirmDeleteAutomationDialogProps {
  automation: MarketingAutomation;
  submitting: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

/**
 * Confirmación de la baja lógica (DELETE /marketing-automations/:id): el back-end pone status
 * deleted, deja de ejecutarla y la saca del listado; el registro se conserva para auditoría.
 */
export const ConfirmDeleteAutomationDialog: React.FC<ConfirmDeleteAutomationDialogProps> = ({
  automation,
  submitting,
  onConfirm,
  onClose,
}) => (
  <AppModal
    title="Delete automation"
    subtitle="MARKETING AUTOMATIONS"
    onClose={onClose}
    closeDisabled={submitting}
    size="md"
  >
    <div className="p-6 space-y-4 font-poppins">
      <div className="flex items-start gap-3">
        <span className="material-symbols-outlined text-red-700 text-[28px]" aria-hidden="true">
          delete
        </span>
        <div className="space-y-2 text-sm text-[#1d1c17]">
          <p>
            Delete <strong>{automationLabel(automation)}</strong>?
          </p>
          <p className="text-[12.5px] text-[#5f5e5e]">
            The automation stops firing and its status changes to DELETED. The record is kept for audit purposes but
            leaves the automations list and can no longer be edited.
          </p>
        </div>
      </div>
      <ModalFormFooter
        onCancel={onClose}
        submitType="button"
        onSubmit={onConfirm}
        isSubmitting={submitting}
        destructive
        submitLabel={submitting ? 'Deleting…' : 'DELETE AUTOMATION'}
      />
    </div>
  </AppModal>
);

export default MarketingAutomationDetailsDrawer;
