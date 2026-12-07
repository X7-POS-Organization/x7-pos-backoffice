import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeBackend, jsonResponse } from '@/test/fetch';
import { MarketingAutomationActionFormDrawer } from './MarketingAutomationActionFormDrawer';
import { ACTIONS, API_AUTOMATIONS, apiPage } from './marketing-automation-actions-fixtures';

function renderDrawer(onSubmit = vi.fn().mockResolvedValue(undefined)) {
  const onClose = vi.fn();
  render(<MarketingAutomationActionFormDrawer actions={ACTIONS} onSubmit={onSubmit} onClose={onClose} />);
  return { onSubmit, onClose };
}

async function pickAutomation(name: string) {
  await userEvent.click(screen.getByLabelText('Automation *'));
  await userEvent.click(await screen.findByRole('option', { name: new RegExp(name) }));
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('MarketingAutomationActionFormDrawer (Historia 8 — + ADD AUTOMATION ACTION)', () => {
  it('lists the parent automations with their trigger, state and current steps', async () => {
    vi.stubGlobal('fetch', fakeBackend({ '/marketing-automations': apiPage(API_AUTOMATIONS) }));
    renderDrawer();

    expect(screen.getByRole('dialog', { name: 'New Automation Action' })).toBeInTheDocument();
    await userEvent.click(screen.getByLabelText('Automation *'));

    const welcome = await screen.findByRole('option', { name: /Welcome Journey/ });
    expect(welcome).toHaveTextContent('ID 4 · On new customer · Active · 3 steps');
    expect(screen.getByRole('option', { name: /Win-back/ })).toHaveTextContent('Paused · 2 steps');
  });

  it('suggests the next free step of the chosen automation and warns about shared steps', async () => {
    vi.stubGlobal('fetch', fakeBackend({ '/marketing-automations': apiPage(API_AUTOMATIONS) }));
    renderDrawer();

    await pickAutomation('Welcome Journey');

    expect(screen.getByLabelText('Sequence *')).toHaveValue(4);
    expect(screen.getByText(/highest sequence 3\)\. Next free step: 4\./)).toBeInTheDocument();

    await userEvent.clear(screen.getByLabelText('Sequence *'));
    await userEvent.type(screen.getByLabelText('Sequence *'), '2');
    expect(screen.getByTestId('automation-action-shared-step')).toHaveTextContent('Step 2 already runs “Assign coupon”');
  });

  it('validates the create DTO rules before calling the backend', async () => {
    vi.stubGlobal('fetch', fakeBackend({ '/marketing-automations': apiPage(API_AUTOMATIONS) }));
    const { onSubmit } = renderDrawer();

    await userEvent.click(screen.getByRole('button', { name: 'Add Action' }));

    expect(screen.getByText('Select the automation this action belongs to.')).toBeInTheDocument();
    expect(screen.getByText('Sequence is required.')).toBeInTheDocument();
    expect(screen.getByText('Action type is required.')).toBeInTheDocument();

    await pickAutomation('Win-back');
    await userEvent.clear(screen.getByLabelText('Sequence *'));
    await userEvent.type(screen.getByLabelText('Sequence *'), '0');
    await userEvent.selectOptions(screen.getByLabelText('Action type *'), 'assign_coupon');
    await userEvent.type(screen.getByLabelText('Target ID'), '-3');
    await userEvent.type(screen.getByLabelText('Delay seconds'), '1.5');
    await userEvent.type(screen.getByLabelText('Payload (JSON)'), '{{"coupon": ');
    await userEvent.click(screen.getByRole('button', { name: 'Add Action' }));

    expect(screen.getByText('Sequence must be a whole number greater than 0.')).toBeInTheDocument();
    expect(screen.getByText('Target ID must be a whole number greater than 0.')).toBeInTheDocument();
    expect(
      screen.getByText('Delay seconds must be a whole number greater than or equal to 0.'),
    ).toBeInTheDocument();
    expect(screen.getByText(/Payload must be valid JSON/)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('sends the camelCase payload with only the filled optional fields and compact JSON', async () => {
    vi.stubGlobal('fetch', fakeBackend({ '/marketing-automations': apiPage(API_AUTOMATIONS) }));
    const { onSubmit } = renderDrawer();

    await pickAutomation('Birthday Treat');
    await userEvent.selectOptions(screen.getByLabelText('Action type *'), 'assign_coupon');
    expect(screen.getByText('Coupon ID the action applies to.')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Target ID'), '15');
    await userEvent.type(screen.getByLabelText('Delay seconds'), '0');
    await userEvent.type(screen.getByLabelText('Payload (JSON)'), '{{ "coupon_code": "BDAY20" }');
    await userEvent.click(screen.getByRole('button', { name: 'Add Action' }));

    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({
        automationId: 9,
        sequence: 3,
        actionType: 'assign_coupon',
        targetId: 15,
        delaySeconds: 0,
        payload: '{"coupon_code":"BDAY20"}',
      }),
    );
  });

  it('omits empty optional fields (target, delay, payload)', async () => {
    vi.stubGlobal('fetch', fakeBackend({ '/marketing-automations': apiPage(API_AUTOMATIONS) }));
    const { onSubmit } = renderDrawer();

    await pickAutomation('Win-back');
    await userEvent.selectOptions(screen.getByLabelText('Action type *'), 'notify_manager');
    await userEvent.click(screen.getByRole('button', { name: 'Add Action' }));

    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({ automationId: 7, sequence: 3, actionType: 'notify_manager' }),
    );
  });

  it('keeps the drawer open with the backend error', async () => {
    vi.stubGlobal('fetch', fakeBackend({ '/marketing-automations': apiPage(API_AUTOMATIONS) }));
    const onSubmit = vi.fn().mockRejectedValue(new Error('Marketing automation not found or you do not have access to it'));
    renderDrawer(onSubmit);

    await pickAutomation('Welcome Journey');
    await userEvent.selectOptions(screen.getByLabelText('Action type *'), 'send_email');
    await userEvent.click(screen.getByRole('button', { name: 'Add Action' }));

    const dialog = screen.getByRole('dialog');
    expect(await within(dialog).findByText('Marketing automation not found or you do not have access to it')).toBeInTheDocument();
  });

  it('previews the delay in human-readable form (Historia 6)', async () => {
    vi.stubGlobal('fetch', fakeBackend({ '/marketing-automations': apiPage(API_AUTOMATIONS) }));
    renderDrawer();

    const preview = screen.getByTestId('automation-action-delay-preview');
    expect(preview).toHaveTextContent('Empty or 0 runs it immediately.');
    await userEvent.type(screen.getByLabelText('Delay seconds'), '3600');
    expect(preview).toHaveTextContent('Waits 1 hour before this step runs.');
    await userEvent.clear(screen.getByLabelText('Delay seconds'));
    await userEvent.type(screen.getByLabelText('Delay seconds'), '90');
    expect(preview).toHaveTextContent('Waits 1 min 30 s before this step runs.');
  });

  it('explains that an automation is needed first and links to the Automations screen', async () => {
    vi.stubGlobal('fetch', fakeBackend({ '/marketing-automations': apiPage([]) }));
    const onCreateAutomation = vi.fn();
    render(
      <MarketingAutomationActionFormDrawer
        actions={[]}
        onSubmit={vi.fn()}
        onClose={vi.fn()}
        onCreateAutomation={onCreateAutomation}
      />,
    );

    const notice = await screen.findByTestId('automation-action-no-automations');
    expect(notice).toHaveTextContent('this merchant has none yet');
    await userEvent.click(within(notice).getByRole('button', { name: 'Create automation' }));
    expect(onCreateAutomation).toHaveBeenCalledTimes(1);
  });

  it('does not show the no-automations notice while there are automations to pick', async () => {
    vi.stubGlobal('fetch', fakeBackend({ '/marketing-automations': apiPage(API_AUTOMATIONS) }));
    renderDrawer();
    await userEvent.click(screen.getByLabelText('Automation *'));
    await screen.findByRole('option', { name: /Welcome Journey/ });
    expect(screen.queryByTestId('automation-action-no-automations')).not.toBeInTheDocument();
  });

  it('explains when the automations cannot be loaded', async () => {
    vi.stubGlobal(
      'fetch',
      fakeBackend({ '/marketing-automations': () => jsonResponse({ message: 'Forbidden resource' }, 403) }),
    );
    renderDrawer();

    await userEvent.click(screen.getByLabelText('Automation *'));

    expect(await screen.findByText('Forbidden resource')).toBeInTheDocument();
  });
});
