import React from 'react';
import { NavHubBar } from '@/shared/components/NavHubBar';
import {
  MARKETING_FEATURE_LINKS,
  MARKETING_HUB_ID,
  MARKETING_HUB_LABEL,
} from './marketing-navigation';

export interface MarketingNavHubProps {
  /** featureId de la pantalla abierta: su opción queda resaltada como activa. */
  activeFeatureId: string;
  /** Navegación SPA de MerchantFrame (featureId de destino o el id del Command Hub). */
  onNavigate: (featureId: string) => void;
}

/**
 * Barra inferior persistente del Marketing System. La monta MerchantFrame en todas las pantallas
 * de marketing (también en las que aún están en desarrollo), así el contexto se conserva al
 * moverse entre ellas. Cada opción es un enlace directo a su pantalla y la activa se distingue
 * con el rojo corporativo, subrayado y aria-current="page".
 */
export const MarketingNavHub: React.FC<MarketingNavHubProps> = ({ activeFeatureId, onNavigate }) => (
  <nav
    aria-label="Marketing System module navigation"
    data-testid="marketing-nav-hub"
    data-active-feature={activeFeatureId}
  >
    <NavHubBar
      title="Marketing System"
      titleIcon="campaign"
      onBackToDashboard={() => onNavigate(MARKETING_HUB_ID)}
      backToDashboardLabel={MARKETING_HUB_LABEL}
      items={MARKETING_FEATURE_LINKS.map((feature) => ({
        id: feature.featureId,
        label: feature.label,
        icon: feature.icon,
        href: feature.path,
        keepLabel: true,
        active: feature.featureId === activeFeatureId,
        onClick: () => onNavigate(feature.featureId),
      }))}
    />
  </nav>
);

export default MarketingNavHub;
