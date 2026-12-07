import { isValidElement } from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MarketingNavHub } from './MarketingNavHub';
import {
  MARKETING_FEATURE_LINKS,
  MARKETING_HUB_ID,
  MARKETING_HUB_PATH,
  marketingPathForFeature,
} from './marketing-navigation';
import { MarketingCampaignsView } from './MarketingCampaignsView';
import { MarketingAutomationActionsView } from './MarketingAutomationActionsView';
import { MarketingAutomationsView } from './MarketingAutomationsView';
import { MarketingCampaignAudienceView } from './MarketingCampaignAudienceView';
import { navHubForFeature } from '@/platform/navigation/module-nav-hubs';
import { getNavFromPath } from '@/platform/merchant-frame/merchant-routes';
import {
  renderMerchantView,
  type MerchantViewContext,
} from '@/platform/merchant-frame/merchant-view-registry';

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const renderHub = (activeFeatureId: string, onNavigate = vi.fn()) => {
  render(<MarketingNavHub activeFeatureId={activeFeatureId} onNavigate={onNavigate} />);
  return {
    onNavigate,
    nav: screen.getByRole('navigation', { name: 'Marketing System module navigation' }),
  };
};

/** Verifica que solo `label` esté resaltada: fondo #ae001a, subrayado y aria-current. */
const expectOnlyActive = (nav: HTMLElement, label: string) => {
  const active = within(nav).getByRole('link', { name: label });
  expect(active).toHaveAttribute('aria-current', 'page');
  expect(active).toHaveClass('bg-[#ae001a]', 'text-white', 'font-bold');
  const underline = active.querySelector('[data-active-indicator="underline"]');
  expect(underline).not.toBeNull();
  expect(underline).toHaveClass('underline', 'decoration-2');

  const others = within(nav)
    .getAllByRole('link')
    .filter((anchor) => anchor !== active);
  expect(others).toHaveLength(MARKETING_FEATURE_LINKS.length - 1);
  for (const other of others) {
    expect(other).not.toHaveAttribute('aria-current');
    expect(other).not.toHaveClass('bg-[#ae001a]');
    expect(other.querySelector('[data-active-indicator]')).toBeNull();
  }
};

const viewContext = () =>
  ({ navigateToFeature: vi.fn(), onNavigate: vi.fn() }) as unknown as MerchantViewContext;

describe('MarketingNavHub — Marketing Campaigns (Historia 1)', () => {
  it('highlights the Campaigns tab as the active state', () => {
    const { nav } = renderHub('marketing-campaign');
    expect(nav).toHaveAttribute('data-active-feature', 'marketing-campaign');
    expectOnlyActive(nav, 'Campaigns');
  });

  it('is a persistent footer anchored to the bottom of the screen', () => {
    const { nav } = renderHub('marketing-campaign');
    expect(nav.firstElementChild).toHaveClass('fixed', 'bottom-0');
  });

  it('navigates across marketing sub-modules without reloading the page', () => {
    const { nav, onNavigate } = renderHub('marketing-campaign');

    const automations = within(nav).getByRole('link', { name: 'Automations' });
    const notPrevented = fireEvent.click(automations);
    expect(notPrevented).toBe(false); // preventDefault: SPA, sin recarga
    expect(onNavigate).toHaveBeenCalledWith('marketing-automation');

    fireEvent.click(within(nav).getByRole('button', { name: 'MARKETING SYSTEM COMMAND HUB' }));
    expect(onNavigate).toHaveBeenLastCalledWith(MARKETING_HUB_ID);
  });

  it('lets the browser open a tab in a new window with Ctrl/Cmd + click', () => {
    const { nav, onNavigate } = renderHub('marketing-campaign');
    const segments = within(nav).getByRole('link', { name: 'Segments' });
    expect(fireEvent.click(segments, { ctrlKey: true })).toBe(true);
    expect(fireEvent.click(segments, { metaKey: true })).toBe(true);
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it('Marketing Campaigns is a live option of the Marketing System hub with its own view', () => {
    const hub = navHubForFeature('marketing-campaign');
    expect(hub?.appId).toBe('marketing-system');
    expect(hub?.items.find((item) => item.featureId === 'marketing-campaign')?.live).toBe(true);

    const node = renderMerchantView('marketing-campaign', viewContext());
    expect(isValidElement(node) && node.type).toBe(MarketingCampaignsView);
  });

  it('opens the Campaigns screen from its deep link', () => {
    expect(getNavFromPath('/app/marketing-system/marketing-campaign')).toEqual({
      category: 'growth',
      tab: 'marketing-campaign',
    });
  });
});

describe('MarketingNavHub — Automation Actions (Historia 5)', () => {
  it('correctly styles the Automation Actions tab with the active indicator', () => {
    const { nav } = renderHub('marketing-automation-action');
    expect(nav).toHaveAttribute('data-active-feature', 'marketing-automation-action');
    expectOnlyActive(nav, 'Automation Actions');
  });

  it('keeps every marketing module one click away from Automation Actions', () => {
    const { nav, onNavigate } = renderHub('marketing-automation-action');
    fireEvent.click(within(nav).getByRole('link', { name: 'Campaigns' }));
    expect(onNavigate).toHaveBeenCalledWith('marketing-campaign');
  });

  it('Automation Actions is a live option of the Marketing System hub with its own view', () => {
    const hub = navHubForFeature('marketing-automation-action');
    expect(hub?.appId).toBe('marketing-system');
    expect(hub?.items.find((item) => item.featureId === 'marketing-automation-action')?.live).toBe(true);

    const node = renderMerchantView('marketing-automation-action', viewContext());
    expect(isValidElement(node) && node.type).toBe(MarketingAutomationActionsView);
    expect(getNavFromPath('/app/marketing-system/marketing-automation-action')).toEqual({
      category: 'growth',
      tab: 'marketing-automation-action',
    });
  });
});

describe('MarketingNavHub — Marketing Automations (Historia 7)', () => {
  // Las 9 pantallas del Marketing System, en el orden de la épica.
  const EXPECTED = [
    ['Automations', 'marketing-automation'],
    ['Automation Actions', 'marketing-automation-action'],
    ['Campaigns', 'marketing-campaign'],
    ['Campaign Audience', 'marketing-campaign-audience'],
    ['Coupons', 'marketing-coupon'],
    ['Coupon Redemptions', 'marketing-coupon-redemption'],
    ['Message Logs', 'marketing-message-log'],
    ['Segments', 'marketing-segment'],
    ['Segment Rules', 'marketing-segment-rule'],
  ] as const;

  it('renders direct anchor links to all 9 marketing features', () => {
    const { nav } = renderHub('marketing-automation');
    const links = within(nav).getAllByRole('link');

    expect(links.map((anchor) => anchor.textContent?.replace(/^[a-z_]+/, '').trim())).toEqual(
      EXPECTED.map(([label]) => label),
    );
    links.forEach((anchor, index) => {
      expect(anchor).toHaveAttribute('href', `/app/marketing-system/${EXPECTED[index][1]}`);
    });
  });

  it('every anchor link opens its screen (deep link) and navigates within the SPA', () => {
    const { nav, onNavigate } = renderHub('marketing-automation');
    for (const [label, featureId] of EXPECTED) {
      expect(getNavFromPath(`/app/marketing-system/${featureId}`)).toEqual({
        category: 'growth',
        tab: featureId,
      });
      fireEvent.click(within(nav).getByRole('link', { name: label }));
      expect(onNavigate).toHaveBeenLastCalledWith(featureId);
    }
  });

  it('SPA navigation keeps each screen URL equal to its anchor href (not /dashboard)', () => {
    for (const [, featureId] of EXPECTED) {
      expect(marketingPathForFeature(featureId)).toBe(`/app/marketing-system/${featureId}`);
    }
    expect(marketingPathForFeature(MARKETING_HUB_ID)).toBe(MARKETING_HUB_PATH);
    expect(MARKETING_HUB_PATH).toBe('/app/marketing-system');
    expect(marketingPathForFeature('receipt-orders')).toBeNull();
  });

  it('visually distinguishes Marketing Automation as the active screen', () => {
    const { nav } = renderHub('marketing-automation');
    expect(nav).toHaveAttribute('data-active-feature', 'marketing-automation');
    expectOnlyActive(nav, 'Automations');
  });

  it('the hub lists the 9 features in the same order and Automations is live with its own view', () => {
    const hub = navHubForFeature('marketing-automation');
    expect(hub?.appId).toBe('marketing-system');
    expect(hub?.items.map((item) => item.featureId)).toEqual(EXPECTED.map(([, featureId]) => featureId));
    expect(hub?.items.find((item) => item.featureId === 'marketing-automation')?.live).toBe(true);
    expect(MARKETING_FEATURE_LINKS).toHaveLength(9);

    const node = renderMerchantView('marketing-automation', viewContext());
    expect(isValidElement(node) && node.type).toBe(MarketingAutomationsView);
  });
});

describe('MarketingNavHub — Campaign Audience (Historia 16)', () => {
  it('correctly styles the Campaign Audience tab as the active state', () => {
    const { nav } = renderHub('marketing-campaign-audience');
    expect(nav).toHaveAttribute('data-active-feature', 'marketing-campaign-audience');
    expectOnlyActive(nav, 'Campaign Audience');
  });

  it('navigates from Campaign Audience to the other marketing modules', () => {
    const { nav, onNavigate } = renderHub('marketing-campaign-audience');
    fireEvent.click(within(nav).getByRole('link', { name: 'Message Logs' }));
    expect(onNavigate).toHaveBeenCalledWith('marketing-message-log');
  });

  it('Campaign Audience is a live option of the Marketing System hub with its own view', () => {
    const hub = navHubForFeature('marketing-campaign-audience');
    expect(hub?.appId).toBe('marketing-system');
    expect(hub?.items.find((item) => item.featureId === 'marketing-campaign-audience')?.live).toBe(true);

    const node = renderMerchantView('marketing-campaign-audience', viewContext());
    expect(isValidElement(node) && node.type).toBe(MarketingCampaignAudienceView);
  });
});
