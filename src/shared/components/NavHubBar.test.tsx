//src/components/shared/NavHubBar.test.tsx
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NavHubBar } from '@/shared/components/NavHubBar';

describe('NavHubBar — scroll reset timers', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  // Regression: the deferred scroll reset outlived the component and, in CI, fired after
  // jsdom was torn down ("document is not defined"), failing the whole test run.
  it('cancels the pending scroll reset when it unmounts', () => {
    const onClick = vi.fn();
    const { unmount } = render(
      <NavHubBar items={[{ id: 'orders', label: 'ORDERS', onClick }]} isSidebarCollapsed />,
    );

    fireEvent.click(screen.getByRole('button', { name: /orders/i }));
    expect(onClick).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBeGreaterThan(0);

    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('keeps a single pending reset when items are clicked repeatedly', () => {
    render(
      <NavHubBar items={[{ id: 'orders', label: 'ORDERS', onClick: vi.fn() }]} isSidebarCollapsed />,
    );
    const button = screen.getByRole('button', { name: /orders/i });
    fireEvent.click(button);
    const afterFirstClick = vi.getTimerCount();

    fireEvent.click(button);
    fireEvent.click(button);

    expect(vi.getTimerCount()).toBe(afterFirstClick);
  });
});

describe('NavHubBar — labels', () => {
  afterEach(() => cleanup());

  it('abbreviates labels by default and keeps them verbatim with keepLabel', () => {
    render(
      <NavHubBar
        isSidebarCollapsed
        items={[
          { id: 'a', label: 'COMPANY PROFILE', onClick: vi.fn() },
          { id: 'b', label: 'Company Profile', keepLabel: true, onClick: vi.fn() },
        ]}
      />,
    );
    expect(screen.getByRole('button', { name: 'Profile' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Company Profile' })).toBeInTheDocument();
  });
});

describe('NavHubBar — opciones que no caben en pantallas estrechas', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  const items = ['one', 'two', 'three', 'four'].map((id) => ({
    id,
    label: id.toUpperCase(),
    keepLabel: true,
    active: id === 'four',
    onClick: vi.fn(),
  }));

  it('centres safely so the first options are never clipped out of the scroll area', () => {
    render(<NavHubBar items={items} isSidebarCollapsed />);
    const scroller = screen.getByRole('button', { name: 'ONE' }).parentElement!;
    expect(scroller).toHaveClass('justify-center-safe', 'overflow-x-auto');
    expect(scroller).not.toHaveClass('justify-center');
  });

  it('scrolls the active option into view when it is outside the visible area', () => {
    const rect = (left: number, width: number) =>
      ({ left, width, right: left + width, top: 0, bottom: 30, height: 30, x: left, y: 0, toJSON: () => ({}) }) as DOMRect;
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      if (this.getAttribute('aria-current') === 'page') return rect(700, 100); // centro en 750
      if (this.classList.contains('justify-center-safe')) return rect(100, 400); // centro en 300
      return rect(0, 0);
    });

    render(<NavHubBar items={items} isSidebarCollapsed />);
    const scroller = screen.getByRole('button', { name: 'ONE' }).parentElement!;
    expect(scroller.scrollLeft).toBe(450);
  });
});
