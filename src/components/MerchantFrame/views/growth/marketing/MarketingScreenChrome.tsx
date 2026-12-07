import React from 'react';
import { MARKETING_HUB_LABEL } from './marketing-navigation';

/**
 * Piezas comunes de las pantallas del Marketing System (Campaigns, Automations, Automation Actions
 * y Campaign Audience) para que las cuatro se vean igual: enlace de regreso al hub y ruta sobre
 * el título de la cabecera, y la barra Quick Launch fija encima de la MarketingNavHub.
 */

/** Regreso al MARKETING SYSTEM COMMAND HUB sobre el título (como el header de Billing). */
export const MarketingBackToHubButton: React.FC<{ onClick: () => void }> = ({ onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className="inline-flex items-center gap-1.5 px-2.5 py-1 -ml-1 mb-3 rounded text-[10.5px] font-bold uppercase tracking-widest text-[#ae001a] hover:bg-[#ae001a] hover:text-white transition-colors duration-200 cursor-pointer font-poppins text-left"
  >
    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
      arrow_back
    </span>
    {MARKETING_HUB_LABEL}
  </button>
);

/** Ruta "Growth / Marketing / <pantalla>" con el icono de la pantalla. */
export const MarketingBreadcrumb: React.FC<{ icon: string; screen: string }> = ({ icon, screen }) => (
  <div
    className="flex items-center gap-2 text-[11px] font-bold text-[#ae001a] tracking-wider uppercase font-poppins"
    data-testid="marketing-breadcrumb"
  >
    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
      {icon}
    </span>
    <span>Growth / Marketing / {screen}</span>
  </div>
);

export const QUICK_LAUNCH_BUTTON_CLASS =
  'quick-launch-btn shrink-0 whitespace-nowrap px-4 py-2 bg-white text-[#1d1c17] font-bold text-label-caps border-b-4 border-[#ae001a] hover:text-[#ae001a] hover:-translate-y-0.5 transition-colors duration-200 rounded flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';

export interface MarketingQuickLaunchBarProps {
  /** Nombre accesible de la barra (role="toolbar"). */
  label: string;
  testId: string;
  /** Línea bajo QUICK LAUNCH: qué hacen las acciones o sobre qué filas actúan. */
  description: React.ReactNode;
  descriptionTestId?: string;
  /** Botones de la barra (usar QUICK_LAUNCH_BUTTON_CLASS). */
  children: React.ReactNode;
}

/**
 * Barra Quick Launch: sticky justo encima de la MarketingNavHub mientras la vista se desplaza. El
 * desplazamiento sticky se mide desde el padding de <main> (p-4 / md:p-8) y la NavHub mide 48 px:
 * bottom-10 / md:bottom-6 deja la barra 8 px por encima de ella en ambos casos, sin que el
 * contenido asome entre las dos. En pantallas anchas los botones van a la derecha del texto (el texto tiene una base
 * de 16rem y se parte en líneas antes que empujar los botones abajo). En un teléfono la barra se
 * compacta para no tapar la vista: la descripción ocupa una sola línea (recortada) y los botones
 * van en una fila con desplazamiento horizontal en vez de apilarse.
 */
export const MarketingQuickLaunchBar: React.FC<MarketingQuickLaunchBarProps> = ({
  label,
  testId,
  description,
  descriptionTestId,
  children,
}) => (
  <div
    role="toolbar"
    aria-label={label}
    data-testid={testId}
    className="sticky bottom-10 md:bottom-6 z-30 bg-[#2a2a2a] rounded-xl shadow-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 font-poppins"
  >
    <div className="min-w-0 flex-1 basis-64">
      <h3 className="!text-white font-bold text-sm tracking-wide uppercase">Quick Launch</h3>
      <p
        className="text-white/60 text-xs max-sm:truncate"
        data-testid={descriptionTestId}
        title={typeof description === 'string' ? description : undefined}
      >
        {description}
      </p>
    </div>
    <div className="flex gap-2 sm:flex-wrap max-sm:w-full max-sm:overflow-x-auto max-sm:pb-1">{children}</div>
  </div>
);
