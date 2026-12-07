import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConfirmDeleteAutomationDialog, MarketingAutomationDetailsDrawer } from './MarketingAutomationDetailsDrawer';
import { backendAutomation, thankYouSms, toAutomation, welcomeEmail } from './marketing-automations-test-utils';

afterEach(cleanup);

describe('MarketingAutomationDetailsDrawer — Historia 10: detalle de la automatización', () => {
  it('muestra todos los campos enlazados, con action_payload como JSON con sangría', () => {
    render(
      <MarketingAutomationDetailsDrawer
        automation={toAutomation(welcomeEmail)}
        onClose={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />,
    );
    const dialog = screen.getByRole('dialog', { name: 'Welcome Email' });
    expect(within(dialog).getByText('AUTOMATION DETAILS')).toBeInTheDocument();
    expect(within(dialog).getByTestId('automation-detail-id')).toHaveTextContent('#1');
    expect(within(dialog).getByTestId('automation-detail-merchant')).toHaveTextContent('#7');
    expect(within(dialog).getByTestId('automation-detail-name')).toHaveTextContent('Welcome Email');
    expect(within(dialog).getByTestId('automation-detail-trigger')).toHaveTextContent('On New Customer');
    expect(within(dialog).getByTestId('automation-detail-action')).toHaveTextContent('Send Email');
    expect(within(dialog).getByTestId('automation-detail-active')).toHaveTextContent('On (running)');
    expect(within(dialog).getByTestId('automation-detail-status')).toHaveTextContent('ACTIVE');
    expect(within(dialog).getByTestId('automation-detail-created')).toHaveTextContent('Nov 01, 2026');
    expect(within(dialog).getByTestId('automation-detail-updated')).toHaveTextContent('Nov 02, 2026');
    expect(within(dialog).getByTestId('automation-detail-payload').textContent).toBe(
      '{\n  "template_id": 1,\n  "subject": "Welcome!"\n}',
    );
  });

  it('sin payload muestra el aviso; una automatización pausada indica Off', () => {
    render(
      <MarketingAutomationDetailsDrawer
        automation={toAutomation({ ...thankYouSms, active: false })}
        onClose={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />,
    );
    expect(screen.getByTestId('automation-detail-payload-empty')).toBeInTheDocument();
    expect(screen.getByTestId('automation-detail-active')).toHaveTextContent('Off (paused)');
  });

  it('da paso al editor, a la baja lógica y se cierra', async () => {
    const automation = toAutomation(welcomeEmail);
    const onEdit = vi.fn();
    const onDelete = vi.fn();
    const onClose = vi.fn();
    render(
      <MarketingAutomationDetailsDrawer automation={automation} onClose={onClose} onEdit={onEdit} onDelete={onDelete} />,
    );
    await userEvent.click(screen.getByRole('button', { name: /edit automation/i }));
    expect(onEdit).toHaveBeenCalledWith(automation);
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(onDelete).toHaveBeenCalledWith(automation);
    await userEvent.click(screen.getByRole('button', { name: 'Close drawer' }));
    expect(onClose).toHaveBeenCalled();
  });

  it('una automatización DELETED es de solo lectura', () => {
    render(
      <MarketingAutomationDetailsDrawer
        automation={toAutomation(backendAutomation({ status: 'deleted' }))}
        onClose={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />,
    );
    expect(screen.getByTestId('automation-detail-status')).toHaveTextContent('DELETED');
    expect(screen.getByTestId('automation-detail-readonly')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /edit automation/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
  });
});

describe('ConfirmDeleteAutomationDialog — Historia 10: confirmación de la baja lógica', () => {
  it('confirma o cancela', async () => {
    const onConfirm = vi.fn();
    const onClose = vi.fn();
    render(
      <ConfirmDeleteAutomationDialog
        automation={toAutomation(welcomeEmail)}
        submitting={false}
        onConfirm={onConfirm}
        onClose={onClose}
      />,
    );
    const dialog = screen.getByRole('dialog', { name: 'Delete automation' });
    expect(dialog).toHaveTextContent('Welcome Email');
    await userEvent.click(within(dialog).getByRole('button', { name: 'DELETE AUTOMATION' }));
    expect(onConfirm).toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalled();
  });
});
