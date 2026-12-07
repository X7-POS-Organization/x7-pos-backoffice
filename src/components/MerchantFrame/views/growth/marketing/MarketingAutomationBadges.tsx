import React from 'react';
import {
  ACTION_ICONS,
  ACTION_TAG_CLASS,
  TRIGGER_ICONS,
  TRIGGER_TAG_CLASS,
  actionLabel,
  statusBadge,
  triggerLabel,
} from './marketing-automations-helpers';
import type { MarketingAutomationAction, MarketingAutomationTrigger } from './marketing-automations-types';

const TAG_BASE =
  'inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10.5px] font-semibold whitespace-nowrap font-poppins';

/** Tag del trigger con su etiqueta legible ("On Order Paid"); conserva el valor crudo en data-value. */
export const TriggerTag: React.FC<{ trigger: MarketingAutomationTrigger; testId?: string }> = ({
  trigger,
  testId,
}) => (
  <span data-testid={testId} data-value={trigger} className={`${TAG_BASE} ${TRIGGER_TAG_CLASS}`}>
    <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
      {TRIGGER_ICONS[trigger] ?? 'bolt'}
    </span>
    {triggerLabel(trigger)}
  </span>
);

/** Tag de la acción con su etiqueta legible ("Send Email"). */
export const ActionTag: React.FC<{ action: MarketingAutomationAction; testId?: string }> = ({ action, testId }) => (
  <span data-testid={testId} data-value={action} className={`${TAG_BASE} ${ACTION_TAG_CLASS}`}>
    <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
      {ACTION_ICONS[action] ?? 'play_arrow'}
    </span>
    {actionLabel(action)}
  </span>
);

/** Badge de color del status del registro: ACTIVE (verde) / DELETED (rojo). */
export const AutomationStatusBadge: React.FC<{ status: string; testId?: string }> = ({ status, testId }) => {
  const badge = statusBadge(status);
  return (
    <span
      data-testid={testId}
      data-status={status}
      className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider font-poppins ${badge.className}`}
    >
      {badge.label}
    </span>
  );
};

interface ActiveSwitchProps {
  checked: boolean;
  /** Nombre accesible: "Active: <nombre>". */
  label: string;
  onChange: (next: boolean) => void;
  busy?: boolean;
  disabled?: boolean;
  /** Motivo por el que está deshabilitado (tooltip). */
  disabledReason?: string;
  testId?: string;
}

/** Interruptor booleano del campo `active` (role="switch"); ON en verde, OFF en gris. */
export const ActiveSwitch: React.FC<ActiveSwitchProps> = ({
  checked,
  label,
  onChange,
  busy = false,
  disabled = false,
  disabledReason,
  testId,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    aria-busy={busy || undefined}
    data-testid={testId}
    disabled={disabled || busy}
    title={disabled ? disabledReason : checked ? 'Active: click to pause' : 'Paused: click to activate'}
    onClick={(event) => {
      event.stopPropagation();
      onChange(!checked);
    }}
    className="inline-flex items-center gap-2 text-[10.5px] font-bold uppercase tracking-wider text-[#5f5e5e] hover:text-[#ae001a] transition-colors duration-200 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed font-poppins"
  >
    <span
      className={`relative w-9 h-5 rounded-full shrink-0 transition-colors duration-200 ${
        checked ? 'bg-emerald-500' : 'bg-[#cbd5e1]'
      }`}
      aria-hidden="true"
    >
      <span
        className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-all duration-200 ${
          checked ? 'left-[18px]' : 'left-0.5'
        }`}
      />
    </span>
    <span aria-hidden="true" className="w-7 text-left">
      {busy ? '…' : checked ? 'On' : 'Off'}
    </span>
  </button>
);
