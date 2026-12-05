import React from 'react';
import type {
  LoyaltyNavHubItem,
  LoyaltyNavHubProps,
  LoyaltySubModuleId,
} from './types';
import {
  DEFAULT_LOYALTY_NAV_ITEMS,
  resolveActiveLoyaltyTab,
} from './loyalty-customers-helpers';

export const LoyaltyNavHub: React.FC<LoyaltyNavHubProps> = ({
  activeTab,
  currentRoute = '/growth/loyalty/customers',
  onNavigate,
  onTabChange,
  onBack,
  backLabel = 'Return to Growth Hub',
  title = 'LOYALTY HUB',
  showBadge = true,
  isPersistent = true,
  className = '',
  items = DEFAULT_LOYALTY_NAV_ITEMS,
}) => {
  const activeSubModule: LoyaltySubModuleId = resolveActiveLoyaltyTab(
    activeTab,
    currentRoute,
  );
  const activeItem = items.find((item) => item.id === activeSubModule);
  const resolvedRoute = activeItem?.path ?? currentRoute;

  const handleTabClick = (item: LoyaltyNavHubItem, e: React.MouseEvent) => {
    e.preventDefault();
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, left: 0 });
    }
    onNavigate?.(item.id, item.path);
    onTabChange?.(item.id);
  };

  return (
    <nav
      aria-label="Loyalty Navigation Hub"
      data-testid="loyalty-nav-hub"
      data-current-route={resolvedRoute}
      data-active-tab={activeSubModule}
      className={`w-full z-40 bg-[#222222] border-t-2 border-[#ae001a] text-white shadow-2xl font-['Poppins',sans-serif] select-none transition-all duration-200 ${
        isPersistent ? 'fixed bottom-0 left-0 right-0' : 'relative'
      } ${className}`}
    >
      <div className="max-w-7xl mx-auto px-3 sm:px-6 flex items-center justify-between gap-3 min-h-[50px] overflow-x-auto no-scrollbar">
        {/* Left Section: Optional Back Action & Hub Identity */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              aria-label={backLabel}
              title={backLabel}
              data-testid="loyalty-nav-back-btn"
              className="flex items-center justify-center w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-zinc-800 hover:bg-[#ae001a] text-zinc-300 hover:text-white border border-zinc-700 hover:border-[#ae001a] transition-all duration-200 cursor-pointer shadow-xs"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                arrow_back
              </span>
            </button>
          )}

          {showBadge && (
            <div className="hidden lg:flex items-center gap-2 pr-3 border-r border-zinc-800 shrink-0">
              <span
                className="material-symbols-outlined text-[#ae001a] text-xl"
                aria-hidden="true"
              >
                loyalty
              </span>
              <div className="leading-tight">
                <span className="text-[10px] font-bold tracking-wider text-zinc-400 uppercase block">
                  Growth
                </span>
                <span className="text-xs font-bold text-white tracking-wide block">
                  {title}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Center Section: 8 Direct Loyalty Sub-Module Links */}
        <div
          role="tablist"
          aria-label="Loyalty sub-modules"
          className="flex items-center justify-start gap-1 sm:gap-1.5 flex-1 overflow-x-auto no-scrollbar py-0.5"
        >
          {items.map((item) => {
            const isActive = activeSubModule === item.id;

            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-current={isActive ? 'page' : undefined}
                data-testid={`loyalty-nav-tab-${item.id}`}
                data-path={item.path}
                data-active={isActive ? 'true' : 'false'}
                onClick={(e) => handleTabClick(item, e)}
                title={`Navigate to ${item.label} (${item.path})`}
                className={`relative flex items-center gap-1.5 px-2.5 sm:px-3.5 py-2.5 text-[11px] tracking-wider uppercase transition-all duration-200 cursor-pointer whitespace-nowrap shrink-0 group rounded-md ${
                  isActive
                    ? 'text-white font-bold bg-zinc-800/60'
                    : 'text-zinc-400 font-medium hover:text-white hover:bg-zinc-800/30'
                }`}
              >
                <span
                  className={`material-symbols-outlined text-[17px] transition-colors duration-200 ${
                    isActive
                      ? 'text-[#ae001a]'
                      : 'text-zinc-400 group-hover:text-[#ae001a]'
                  }`}
                  aria-hidden="true"
                >
                  {item.icon}
                </span>

                <span className="tracking-wide">{item.label}</span>

                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-0 left-2 right-2 h-0.5 bg-[#ae001a] rounded-full"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </nav>
  );
};
