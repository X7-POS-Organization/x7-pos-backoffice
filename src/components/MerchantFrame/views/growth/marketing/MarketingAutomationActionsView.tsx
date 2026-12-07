import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Toast, type ToastState } from '@/shared/components/Toast';
import { AppModal, ModalFormFooter } from '@/shared/components/AppModal';
import {
  createMarketingAutomationAction,
  deleteMarketingAutomationAction,
  listAllMarketingAutomationActions,
} from './marketing-automation-actions-api';
import type {
  CreateMarketingAutomationActionPayload,
  MarketingAutomationAction,
} from './marketing-automation-actions-types';
import { actionTypeLabel } from './marketing-automation-actions-format';
import { MarketingAutomationActionsHeader } from './MarketingAutomationActionsHeader';
import { MarketingAutomationActionsGrid } from './MarketingAutomationActionsGrid';
import { MarketingAutomationActionFormDrawer } from './MarketingAutomationActionFormDrawer';
import { MARKETING_AUTOMATIONS_FEATURE_ID, MARKETING_HUB_ID } from './marketing-navigation';

export interface MarketingAutomationActionsViewProps {
  /** Navegación SPA de MerchantFrame (featureId de destino). */
  onNavigate?: (featureId: string) => void;
}

/**
 * Workspace de Marketing Automation Actions (/app/marketing-system/marketing-automation-action).
 * Carga una vez todas las acciones activas del merchant (todas las páginas de
 * GET /marketing-automation-actions) y con ese conjunto alimenta el header (Historia 8) y el
 * grid (Historia 6). + ADD AUTOMATION ACTION abre el panel de alta; tras el POST se recargan.
 *
 * El listado del back-end excluye siempre las acciones borradas (no admite filtro de estado),
 * así que una acción dada de baja aquí (DELETE, baja lógica) se conserva en el grid durante la
 * sesión con su badge "Deleted"; el header solo cuenta las activas.
 * La barra inferior MarketingNavHub, con AUTOMATION ACTIONS activa, la monta MerchantFrame:
 * el padding inferior evita que tape las últimas filas.
 */
export const MarketingAutomationActionsView: React.FC<MarketingAutomationActionsViewProps> = ({ onNavigate }) => {
  const [actions, setActions] = useState<MarketingAutomationAction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const requestSeq = useRef(0);

  // Acciones borradas en esta sesión (el listado ya no las devuelve).
  const [deletedActions, setDeletedActions] = useState<MarketingAutomationAction[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<MarketingAutomationAction | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const showToast = useCallback((message: string, type: ToastState['type'] = 'success') => {
    setToast({ message, type });
    window.setTimeout(() => setToast(null), 3500);
  }, []);

  useEffect(() => {
    const seq = ++requestSeq.current;
    setLoading(true);
    setError(null);
    listAllMarketingAutomationActions()
      .then((rows) => {
        if (seq === requestSeq.current) setActions(rows);
      })
      .catch((err: unknown) => {
        if (seq !== requestSeq.current) return;
        setActions([]);
        setError(err instanceof Error ? err.message : 'Failed to load the automation actions.');
      })
      .finally(() => {
        if (seq === requestSeq.current) setLoading(false);
      });
  }, [reloadKey]);

  const reload = () => setReloadKey((key) => key + 1);

  const gridActions = useMemo(() => {
    if (deletedActions.length === 0) return actions;
    const deletedIds = new Set(deletedActions.map((action) => action.id));
    return [...actions.filter((action) => !deletedIds.has(action.id)), ...deletedActions];
  }, [actions, deletedActions]);

  const handleCreate = async (payload: CreateMarketingAutomationActionPayload) => {
    const created = await createMarketingAutomationAction(payload);
    showToast(
      `${actionTypeLabel(created.action_type)} added as step ${created.sequence} of ${
        created.automation_name ?? `automation ${created.automation_id}`
      }.`,
    );
    setFormOpen(false);
    reload();
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const deleted = await deleteMarketingAutomationAction(deleteTarget.id);
      const row: MarketingAutomationAction = { ...(deleted ?? deleteTarget), status: 'deleted' };
      setDeletedActions((prev) => [...prev.filter((action) => action.id !== row.id), row]);
      setActions((prev) => prev.filter((action) => action.id !== row.id));
      showToast(`Action #${row.id} deleted.`);
      setDeleteTarget(null);
      reload();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'The automation action could not be deleted.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      className="flex flex-col gap-6 w-full min-w-0 animate-fade-in text-left font-poppins pb-[72px]"
      data-testid="marketing-automation-actions-view"
    >
      <MarketingAutomationActionsHeader
        actions={actions}
        loading={loading}
        error={error}
        onAddAction={() => setFormOpen(true)}
        onRefresh={reload}
        onBackToHub={onNavigate ? () => onNavigate(MARKETING_HUB_ID) : undefined}
      />

      <MarketingAutomationActionsGrid
        actions={gridActions}
        loading={loading}
        error={error}
        onRetry={reload}
        onAddAction={() => setFormOpen(true)}
        onDelete={setDeleteTarget}
      />

      {formOpen && (
        <MarketingAutomationActionFormDrawer
          actions={actions}
          onSubmit={handleCreate}
          onClose={() => setFormOpen(false)}
          onCreateAutomation={onNavigate ? () => onNavigate(MARKETING_AUTOMATIONS_FEATURE_ID) : undefined}
        />
      )}

      {deleteTarget && (
        <AppModal
          title={`Delete action #${deleteTarget.id}`}
          subtitle="DELETE AUTOMATION ACTION"
          size="md"
          onClose={() => setDeleteTarget(null)}
          closeDisabled={deleting}
        >
          <div className="p-6 space-y-5 font-poppins">
            <p className="text-sm text-[#1d1c17] leading-relaxed">
              Step {deleteTarget.sequence} ({actionTypeLabel(deleteTarget.action_type)}) of{' '}
              {deleteTarget.automation_name ?? `automation ${deleteTarget.automation_id}`} will stop running. This is a
              logical deletion: the record is kept with status deleted and leaves the active list.
            </p>
            <ModalFormFooter
              onCancel={() => setDeleteTarget(null)}
              submitLabel={deleting ? 'Deleting…' : 'Delete action'}
              submitType="button"
              onSubmit={confirmDelete}
              isSubmitting={deleting}
              destructive
            />
          </div>
        </AppModal>
      )}

      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
};

export default MarketingAutomationActionsView;
