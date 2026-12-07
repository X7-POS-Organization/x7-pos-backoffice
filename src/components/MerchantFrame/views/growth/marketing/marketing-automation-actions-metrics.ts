import {
  MARKETING_AUTOMATION_ACTION_TYPES,
  type MarketingAutomationAction,
  type MarketingAutomationActionType,
} from './marketing-automation-actions-types';

// Métricas del header de Automation Actions (Historia 8), calculadas sobre TODAS las acciones
// activas del merchant (todas las páginas del listado), no solo sobre la página visible.

export interface ActionTypeCount {
  type: MarketingAutomationActionType;
  count: number;
}

export interface DeepestWorkflow {
  automationId: number;
  automationName: string | null;
  depth: number;
}

export interface AutomationActionMetrics {
  /** Acciones activas (las borradas no cuentan). */
  totalActions: number;
  /** Conteo por action_type: los 10 tipos del enum en su orden, también los que están a 0. */
  byType: ActionTypeCount[];
  /** Automatizaciones con al menos una acción activa. */
  automationCount: number;
  /**
   * Profundidad media de la secuencia de ejecución: para cada automatización con acciones
   * activas, su profundidad es el `sequence` más alto (el último paso que ejecuta); la métrica
   * es la media de esas profundidades entre automatizaciones. Ej.: A con pasos 1, 2, 3 y B con
   * el paso 1 → (3 + 1) / 2 = 2. 0 si no hay acciones.
   */
  averageSequenceDepth: number;
  /** Automatización con la secuencia más profunda (empate: el ID más bajo). */
  deepest: DeepestWorkflow | null;
  /** Tipos con al menos una acción. */
  typesInUse: number;
  /** Tipo más usado (empate: el primero en el orden del enum). */
  topType: ActionTypeCount | null;
  /** Acciones con delay_seconds > 0 (diferidas) y con 0 / null (inmediatas). */
  delayedActions: number;
  immediateActions: number;
}

export function computeAutomationActionMetrics(actions: readonly MarketingAutomationAction[]): AutomationActionMetrics {
  const active = actions.filter((action) => action.status !== 'deleted');

  const counts = new Map<string, number>();
  const depthByAutomation = new Map<number, DeepestWorkflow>();
  let delayedActions = 0;

  for (const action of active) {
    counts.set(action.action_type, (counts.get(action.action_type) ?? 0) + 1);
    if ((action.delay_seconds ?? 0) > 0) delayedActions += 1;

    const current = depthByAutomation.get(action.automation_id);
    if (!current || action.sequence > current.depth) {
      depthByAutomation.set(action.automation_id, {
        automationId: action.automation_id,
        automationName: action.automation_name ?? current?.automationName ?? null,
        depth: action.sequence,
      });
    } else if (!current.automationName && action.automation_name) {
      current.automationName = action.automation_name;
    }
  }

  const byType: ActionTypeCount[] = MARKETING_AUTOMATION_ACTION_TYPES.map((type) => ({
    type,
    count: counts.get(type) ?? 0,
  }));

  const workflows = [...depthByAutomation.values()];
  const depthSum = workflows.reduce((sum, workflow) => sum + workflow.depth, 0);
  const deepest = workflows.reduce<DeepestWorkflow | null>(
    (best, workflow) =>
      !best ||
      workflow.depth > best.depth ||
      (workflow.depth === best.depth && workflow.automationId < best.automationId)
        ? workflow
        : best,
    null,
  );
  const topType = byType.reduce<ActionTypeCount | null>(
    (best, entry) => (entry.count > 0 && (!best || entry.count > best.count) ? entry : best),
    null,
  );

  return {
    totalActions: active.length,
    byType,
    automationCount: workflows.length,
    averageSequenceDepth: workflows.length > 0 ? depthSum / workflows.length : 0,
    deepest: deepest ? { ...deepest } : null,
    typesInUse: byType.filter((entry) => entry.count > 0).length,
    topType,
    delayedActions,
    immediateActions: active.length - delayedActions,
  };
}

/** Profundidad media con un decimal: 2 → "2.0", 2.3333 → "2.3". */
export function formatSequenceDepth(value: number): string {
  return value.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}
