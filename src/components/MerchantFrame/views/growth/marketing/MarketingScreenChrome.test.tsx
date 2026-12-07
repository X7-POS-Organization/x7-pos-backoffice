import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  MarketingBackToHubButton,
  MarketingBreadcrumb,
  MarketingQuickLaunchBar,
  QUICK_LAUNCH_BUTTON_CLASS,
} from './MarketingScreenChrome';

afterEach(cleanup);

describe('MarketingScreenChrome — piezas comunes de las pantallas del Marketing System', () => {
  it('the back link returns to the MARKETING SYSTEM COMMAND HUB', () => {
    const onClick = vi.fn();
    render(<MarketingBackToHubButton onClick={onClick} />);
    fireEvent.click(screen.getByRole('button', { name: 'MARKETING SYSTEM COMMAND HUB' }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('the breadcrumb reads Growth / Marketing / <screen>', () => {
    render(<MarketingBreadcrumb icon="campaign" screen="Campaigns" />);
    expect(screen.getByTestId('marketing-breadcrumb')).toHaveTextContent('Growth / Marketing / Campaigns');
  });

  it('the quick launch bar is a sticky toolbar above the NavHub that stays compact on phones', () => {
    render(
      <MarketingQuickLaunchBar
        label="Demo quick launch"
        testId="demo-quick-launch"
        description="Acting on all 3 rows"
        descriptionTestId="demo-scope"
      >
        <button type="button" className={QUICK_LAUNCH_BUTTON_CLASS}>
          RUN
        </button>
      </MarketingQuickLaunchBar>,
    );
    const bar = screen.getByRole('toolbar', { name: 'Demo quick launch' });
    expect(bar).toHaveAttribute('data-testid', 'demo-quick-launch');
    expect(bar).toHaveClass('sticky', 'bottom-10', 'md:bottom-6');
    expect(screen.getByRole('heading', { name: 'Quick Launch' })).toBeInTheDocument();
    const scope = screen.getByTestId('demo-scope');
    expect(scope).toHaveTextContent('Acting on all 3 rows');
    expect(scope).toHaveClass('max-sm:truncate');
    expect(scope).toHaveAttribute('title', 'Acting on all 3 rows');
    const button = screen.getByRole('button', { name: 'RUN' });
    expect(button).toHaveClass('shrink-0', 'whitespace-nowrap');
    expect(button.parentElement).toHaveClass('max-sm:overflow-x-auto', 'sm:flex-wrap');
  });
});
